import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  CreateFunctionCommand,
  DeleteFunctionCommand,
  FunctionConfiguration,
  GetFunctionCommand,
  InvokeCommand,
  LambdaClient,
  ListFunctionsCommand,
  UpdateFunctionConfigurationCommand,
} from "@aws-sdk/client-lambda";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { TargetService } from "../../../../../libs/floci/src/target.service";
import { FunctionDetailDto, FunctionItemDto, InvokeFunctionDto, InvokeResultDto } from "./lambda.dto";
import {
  EXAMPLE_ENV,
  ExampleId,
  NODE_RUNTIME,
  PACKAGES,
  PYTHON_RUNTIME,
  StudyPackage,
  exampleOf,
  isExampleId,
  packageOf,
} from "./lambda.examples";
import { zipStore } from "./zip";

const FUNCTION_NAME = /^[A-Za-z0-9-_]{1,64}$/;
const MAX_TEXT = 400;
const ROLE = "arn:aws:iam::000000000000:role/lambda";

const STATE_LABEL: Record<string, string> = {
  Active: "ativa",
  Pending: "pendente",
  Inactive: "inativa",
  Failed: "falhou",
};

@Injectable()
export class LambdaService {
  private cached: LambdaClient | null = null;
  private signature = "";

  constructor(private readonly targets: TargetService) {
    this.writeStudyFiles();
  }

  async listFunctions(): Promise<FunctionItemDto[]> {
    this.writeStudyFiles();
    const functions: FunctionConfiguration[] = [];
    let marker: string | undefined;
    do {
      const page = await this.run(() => this.client().send(new ListFunctionsCommand({ Marker: marker, MaxItems: 50 })));
      functions.push(...(page.Functions ?? []));
      marker = page.NextMarker;
    } while (marker);
    return functions
      .map((item) => ({
        name: item.FunctionName ?? "",
        arn: item.FunctionArn ?? "",
        runtime: item.Runtime ?? "",
        handler: item.Handler ?? "",
        example: this.exampleOf(item),
      }))
      .filter((item) => item.name)
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async createFunction(name: string, runtime?: string, example?: string): Promise<FunctionDetailDto> {
    const functionName = this.functionName(name);
    const pack = this.studyPackage(runtime, example);
    if (await this.findFunction(functionName)) throw new ConflictException("Essa função já existe.");
    const zip = this.studyZip(pack);
    await this.run(() =>
      this.client().send(
        new CreateFunctionCommand({
          FunctionName: functionName,
          Runtime: pack.runtime,
          Handler: pack.handler,
          Role: ROLE,
          Timeout: pack.timeout,
          Environment: { Variables: { [EXAMPLE_ENV]: pack.example } },
          Code: { ZipFile: zip },
        }),
      ),
    );
    return this.toDetail(await this.waitUntilReady(functionName));
  }

  async getFunction(name: string): Promise<FunctionDetailDto> {
    return this.toDetail(await this.configuration(name));
  }

  async updateTimeout(name: string, timeout: number): Promise<FunctionDetailDto> {
    const functionName = this.functionName(name);
    await this.configuration(functionName);
    const seconds = this.timeout(timeout);
    await this.run(() =>
      this.client().send(new UpdateFunctionConfigurationCommand({ FunctionName: functionName, Timeout: seconds })),
    );
    return this.toDetail(await this.waitUntilReady(functionName));
  }

  async invoke(name: string, input: InvokeFunctionDto): Promise<InvokeResultDto> {
    const current = await this.configuration(name);
    if (current.State === "Pending") throw new ConflictException("A função ainda está sendo criada.");
    if (current.State === "Failed" || current.State === "Inactive") {
      throw new ConflictException("A função não aceita invoke neste estado.");
    }
    const payload = this.payload(this.exampleOf(current), input);
    const output = await this.run(() =>
      this.client().send(
        new InvokeCommand({
          FunctionName: current.FunctionName,
          InvocationType: "RequestResponse",
          Payload: Buffer.from(JSON.stringify(payload)),
        }),
      ),
    );
    const response = output.Payload ? Buffer.from(output.Payload).toString("utf8") : "";
    if (output.FunctionError) {
      throw new BadRequestException(this.functionError(response));
    }
    return {
      name: current.FunctionName ?? name,
      payload,
      response,
      statusCode: output.StatusCode ?? 200,
    };
  }

  async deleteFunction(name: string): Promise<void> {
    const current = await this.configuration(name);
    await this.run(() => this.client().send(new DeleteFunctionCommand({ FunctionName: current.FunctionName })));
  }

  private client(): LambdaClient {
    const target = this.targets.current();
    const signature = [target.endpoint, target.region, target.accessKeyId, target.secretAccessKey].join("\n");
    if (this.cached && this.signature === signature) return this.cached;
    this.cached?.destroy();
    this.signature = signature;
    this.cached = new LambdaClient({
      region: target.region,
      endpoint: target.endpoint,
      credentials: {
        accessKeyId: target.accessKeyId,
        secretAccessKey: target.secretAccessKey,
      },
    });
    return this.cached;
  }

  private studyPackage(runtime?: string, example?: string): StudyPackage {
    const chosenExample = this.exampleInput(example);
    const chosenRuntime = this.runtimeInput(runtime, chosenExample);
    const pack = packageOf(chosenExample, chosenRuntime);
    if (!pack) {
      throw new BadRequestException("Os exemplos de S3, SQS, DynamoDB, SNS e HTTP usam nodejs22.x.");
    }
    return pack;
  }

  private exampleInput(example?: string): ExampleId {
    if (example === undefined || example === null || example === "") return "ola";
    if (typeof example !== "string") throw new BadRequestException("O exemplo precisa ser texto.");
    const value = example.trim();
    if (!isExampleId(value)) {
      throw new BadRequestException("Neste exemplo a função é ola, s3, sqs, dynamodb, sns ou http.");
    }
    return value;
  }

  private runtimeInput(runtime: string | undefined, example: ExampleId): string {
    if (runtime === undefined || runtime === null || runtime === "") {
      return example === "ola" ? PYTHON_RUNTIME : NODE_RUNTIME;
    }
    if (typeof runtime !== "string") throw new BadRequestException("O runtime precisa ser texto.");
    const value = runtime.trim();
    if (value !== PYTHON_RUNTIME && value !== NODE_RUNTIME) {
      throw new BadRequestException("Neste exemplo o runtime é python3.12 ou nodejs22.x.");
    }
    return value;
  }

  private studyZip(pack: StudyPackage): Buffer {
    this.writeStudyFiles();
    return zipStore(pack.filename, Buffer.from(pack.source, "utf8"));
  }

  private writeStudyFiles(): void {
    const work = join(process.cwd(), "data", "cli");
    mkdirSync(work, { recursive: true });
    for (const pack of Object.values(PACKAGES)) {
      const source = Buffer.from(pack.source, "utf8");
      const zip = zipStore(pack.filename, source);
      if (pack.folder) {
        const folder = join(work, pack.folder);
        mkdirSync(folder, { recursive: true });
        writeFileSync(join(folder, pack.filename), source);
      } else {
        writeFileSync(join(work, pack.filename), source);
      }
      writeFileSync(join(work, pack.zipName), zip);
    }
  }

  private exampleOf(item: FunctionConfiguration): ExampleId {
    return exampleOf(item.FunctionName ?? "", item.Runtime ?? "", item.Environment?.Variables?.[EXAMPLE_ENV]);
  }

  private sourceFor(item: FunctionConfiguration): string {
    const pack = packageOf(this.exampleOf(item), item.Runtime ?? "");
    if (pack && (!item.Handler || item.Handler === pack.handler)) return pack.source;
    return "";
  }

  private async configuration(name: string): Promise<FunctionConfiguration> {
    const found = await this.findFunction(this.functionName(name));
    if (!found) throw new NotFoundException("Essa função não existe.");
    return found;
  }

  private async findFunction(name: string): Promise<FunctionConfiguration | null> {
    try {
      const output = await this.client().send(new GetFunctionCommand({ FunctionName: name }));
      return output.Configuration ?? null;
    } catch (error) {
      if (this.isMissing(error)) return null;
      throw this.toHttpError(error);
    }
  }

  private async waitUntilReady(name: string): Promise<FunctionConfiguration> {
    let latest: FunctionConfiguration | null = null;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      latest = await this.findFunction(name);
      if (!latest) throw new NotFoundException("Essa função não existe.");
      if (latest.State !== "Pending" && latest.LastUpdateStatus !== "InProgress") return latest;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!latest) throw new NotFoundException("Essa função não existe.");
    return latest;
  }

  private toDetail(item: FunctionConfiguration): FunctionDetailDto {
    const state = item.State ?? "Active";
    return {
      name: item.FunctionName ?? "",
      arn: item.FunctionArn ?? "",
      runtime: item.Runtime ?? "",
      handler: item.Handler ?? "",
      example: this.exampleOf(item),
      role: item.Role ?? "",
      timeout: item.Timeout ?? 3,
      memory: item.MemorySize ?? 128,
      state,
      stateLabel: STATE_LABEL[state] ?? "desconhecida",
      lastModified: this.instant(item.LastModified),
      source: this.sourceFor(item),
    };
  }

  private payload(example: ExampleId, input: InvokeFunctionDto): Record<string, string> {
    if (example === "s3") {
      const chave = this.optionalText(input?.chave, "A chave");
      return chave ? { chave } : {};
    }
    if (example === "dynamodb") {
      const id = this.optionalText(input?.id, "O id");
      return id ? { id } : {};
    }
    if (example === "sqs") return {};
    if (example === "sns" || example === "http") {
      const mensagem = this.optionalText(input?.mensagem, "A mensagem");
      return mensagem ? { mensagem } : {};
    }
    const nome = this.optionalText(input?.nome, "O nome");
    return nome ? { nome } : {};
  }

  private optionalText(value: string | undefined, label: string): string {
    if (value === undefined || value === null) return "";
    if (typeof value !== "string") throw new BadRequestException(`${label} precisa ser texto.`);
    const text = value.trim();
    if (text.length > MAX_TEXT) {
      throw new BadRequestException(`${label} é um texto de até ${MAX_TEXT} caracteres.`);
    }
    return text;
  }

  private timeout(value: number): number {
    const seconds = typeof value === "number" ? value : Number(value);
    if (!Number.isInteger(seconds) || seconds < 1 || seconds > 900) {
      throw new BadRequestException("O timeout é um número inteiro de 1 a 900 segundos.");
    }
    return seconds;
  }

  private functionName(name: string): string {
    if (typeof name !== "string") throw new BadRequestException("O nome da função precisa ser texto.");
    const text = name.trim();
    if (!FUNCTION_NAME.test(text)) {
      throw new BadRequestException("O nome da função usa letras, números, hífen e sublinhado, de 1 a 64 caracteres.");
    }
    return text;
  }

  private functionError(response: string): string {
    try {
      const body = JSON.parse(response) as { errorMessage?: string };
      if (typeof body.errorMessage === "string" && body.errorMessage) return body.errorMessage;
    } catch {
      return response || "A função devolveu um erro.";
    }
    return response || "A função devolveu um erro.";
  }

  private instant(value: string | undefined): string | null {
    if (!value) return null;
    const time = new Date(value);
    return Number.isNaN(time.getTime()) ? value : time.toISOString();
  }

  private isMissing(error: unknown): boolean {
    return error instanceof Error && error.name === "ResourceNotFoundException";
  }

  private async run<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  private toHttpError(error: unknown): Error {
    if (
      error instanceof BadRequestException ||
      error instanceof ConflictException ||
      error instanceof NotFoundException ||
      error instanceof UnauthorizedException ||
      error instanceof ForbiddenException
    ) {
      return error;
    }
    if (!(error instanceof Error)) return new ServiceUnavailableException("O destino da Lambda não está respondendo.");
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (
      error.name === "TimeoutError" ||
      /ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|socket hang up/i.test(`${code} ${error.message}`)
    ) {
      return new ServiceUnavailableException("O destino da Lambda não está respondendo.");
    }
    if (this.isMissing(error)) return new NotFoundException("Essa função não existe.");
    if (error.name === "ResourceConflictException") {
      return new ConflictException("Essa função já existe ou ainda está em atualização.");
    }
    if (error.name === "InvalidParameterValueException" || error.name === "ValidationException") {
      return new BadRequestException("O destino recusou o nome, o runtime ou o pacote.");
    }
    if (error.name === "InvalidZipFileException") {
      return new BadRequestException("O destino recusou o zip da função.");
    }
    if (error.name === "AccessDeniedException" || error.name === "AccessDenied") {
      return new ForbiddenException("A chave não tem permissão para esta operação.");
    }
    if (error.name === "UnrecognizedClientException" || error.name === "InvalidSignatureException") {
      return new UnauthorizedException("A chave de acesso foi recusada.");
    }
    return new BadRequestException(error.message);
  }
}
