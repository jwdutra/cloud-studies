import {
  ApiGatewayV2Client,
  CreateApiCommand,
  DeleteApiCommand,
  GetApiCommand,
  GetApisCommand,
  GetIntegrationsCommand,
  GetRoutesCommand,
} from "@aws-sdk/client-apigatewayv2";
import {
  CloudWatchLogsClient,
  FilterLogEventsCommand,
} from "@aws-sdk/client-cloudwatch-logs";
import {
  AddPermissionCommand,
  CreateFunctionCommand,
  GetFunctionCommand,
  LambdaClient,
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
import { EXAMPLE_ENV, HTTP_FUNCTION, HTTP_SOURCE, NODE_RUNTIME } from "../lambda/lambda.examples";
import { zipStore } from "../lambda/zip";
import {
  ApiCreatedDto,
  ApiDetailDto,
  ApiItemDto,
  ConsumptionDto,
  ConsumptionItemDto,
  MessageConsumedDto,
} from "./apigateway.dto";

const API_NAME = /^[A-Za-z0-9._-]{1,128}$/;
const FUNCTION_NAME = /^[A-Za-z0-9-_]{1,64}$/;
const MAX_MESSAGE = 64_000;
const ROLE = "arn:aws:iam::000000000000:role/lambda";

@Injectable()
export class ApigatewayService {
  private apisCached: ApiGatewayV2Client | null = null;
  private lambdaCached: LambdaClient | null = null;
  private logsCached: CloudWatchLogsClient | null = null;
  private signature = "";

  constructor(private readonly targets: TargetService) {}

  async listApis(): Promise<ApiItemDto[]> {
    const apis: ApiItemDto[] = [];
    let token: string | undefined;
    do {
      const page = await this.run(() => this.apis().send(new GetApisCommand({ NextToken: token })));
      for (const item of page.Items ?? []) {
        if (!item.ApiId || !item.Name) continue;
        apis.push({
          name: item.Name,
          apiId: item.ApiId,
          protocol: item.ProtocolType ?? "HTTP",
          invokeUrl: this.invokeUrl(item.ApiId),
        });
      }
      token = page.NextToken;
    } while (token);
    return apis.sort((left, right) => left.name.localeCompare(right.name));
  }

  async createApi(name: string, functionName?: string): Promise<ApiCreatedDto> {
    const apiName = this.apiName(name);
    if (await this.findApi(apiName)) throw new ConflictException("Essa API já existe.");
    const chosen = this.functionName(functionName?.trim() ? functionName : HTTP_FUNCTION);
    await this.ensureFunction(chosen);
    const functionArn = await this.functionArn(chosen);
    const created = await this.run(() =>
      this.apis().send(
        new CreateApiCommand({
          Name: apiName,
          ProtocolType: "HTTP",
          Target: functionArn,
        }),
      ),
    );
    const apiId = created.ApiId ?? "";
    if (!apiId) throw new ServiceUnavailableException("O destino do API Gateway não devolveu o id da API.");
    await this.allowApi(chosen, apiName, apiId);
    return {
      name: apiName,
      apiId,
      functionName: chosen,
      functionArn,
      invokeUrl: this.invokeUrl(apiId),
    };
  }

  async getApi(name: string): Promise<ApiDetailDto> {
    const api = await this.requireApi(name);
    const detail = await this.run(() => this.apis().send(new GetApiCommand({ ApiId: api.apiId })));
    const integration = await this.lambdaIntegration(api.apiId);
    const routes = await this.run(() => this.apis().send(new GetRoutesCommand({ ApiId: api.apiId })));
    const routeKey = routes.Items?.[0]?.RouteKey ?? null;
    return {
      name: api.name,
      apiId: api.apiId,
      protocol: detail.ProtocolType ?? api.protocol,
      apiEndpoint: detail.ApiEndpoint ?? "",
      invokeUrl: api.invokeUrl,
      functionName: integration?.functionName ?? null,
      functionArn: integration?.functionArn ?? null,
      routeKey,
    };
  }

  async deleteApi(name: string): Promise<void> {
    const api = await this.requireApi(name);
    await this.run(() => this.apis().send(new DeleteApiCommand({ ApiId: api.apiId })));
  }

  async sendMessage(name: string, message: string): Promise<MessageConsumedDto> {
    const api = await this.requireApi(name);
    const text = this.messageBody(message);
    const detail = await this.getApi(api.name);
    const functionName = detail.functionName ?? HTTP_FUNCTION;
    const payload = this.httpPayload(text);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(api.invokeUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: payload,
        signal: controller.signal,
      });
      const body = await response.text();
      if (!response.ok) {
        throw new BadRequestException(body || "O API Gateway recusou a mensagem.");
      }
      return {
        api: api.name,
        functionName,
        statusCode: response.status,
        message: text,
        response: body,
        invokeUrl: api.invokeUrl,
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw this.toHttpError(error);
    } finally {
      clearTimeout(timer);
    }
  }

  async consumption(name: string): Promise<ConsumptionDto> {
    const detail = await this.getApi(name);
    const functionName = detail.functionName ?? HTTP_FUNCTION;
    if (!detail.functionName) {
      return {
        functionName,
        eventos: [],
        aviso: "Esta API ainda não aponta para uma Lambda. Crie a API com --target na função ola-http.",
      };
    }
    const eventos = await this.readLogs(functionName);
    if (eventos.length === 0) {
      return {
        functionName,
        eventos,
        aviso: "A função ainda não registrou uma mensagem desta API. Envie o texto pela URL local.",
      };
    }
    return { functionName, eventos };
  }

  private async ensureFunction(name: string): Promise<void> {
    if (await this.findFunction(name)) return;
    if (name !== HTTP_FUNCTION) {
      throw new NotFoundException("Essa função não existe. Neste exemplo a API chama ola-http.");
    }
    const zip = zipStore("index.js", Buffer.from(HTTP_SOURCE, "utf8"));
    await this.run(() =>
      this.lambda().send(
        new CreateFunctionCommand({
          FunctionName: HTTP_FUNCTION,
          Runtime: NODE_RUNTIME,
          Handler: "index.handler",
          Role: ROLE,
          Timeout: 15,
          Environment: { Variables: { [EXAMPLE_ENV]: "http" } },
          Code: { ZipFile: zip },
        }),
      ),
    );
    await this.waitUntilReady(HTTP_FUNCTION);
  }

  private async allowApi(functionName: string, apiName: string, apiId: string): Promise<void> {
    const region = this.targets.current().region;
    try {
      await this.lambda().send(
        new AddPermissionCommand({
          FunctionName: functionName,
          StatementId: this.statementId(apiName),
          Action: "lambda:InvokeFunction",
          Principal: "apigateway.amazonaws.com",
          SourceArn: `arn:aws:execute-api:${region}:000000000000:${apiId}/*/*`,
        }),
      );
    } catch (error) {
      if (this.isConflict(error)) return;
      throw this.toHttpError(error);
    }
  }

  private async lambdaIntegration(
    apiId: string,
  ): Promise<{ functionName: string; functionArn: string } | null> {
    const page = await this.run(() => this.apis().send(new GetIntegrationsCommand({ ApiId: apiId })));
    for (const item of page.Items ?? []) {
      const uri = item.IntegrationUri ?? "";
      const functionName = this.functionFromUri(uri);
      if (functionName) {
        return {
          functionName,
          functionArn: uri.includes("arn:aws:lambda:")
            ? uri.slice(uri.indexOf("arn:aws:lambda:")).replace(/\/invocations$/, "")
            : `arn:aws:lambda:${this.targets.current().region}:000000000000:function:${functionName}`,
        };
      }
    }
    return null;
  }

  private async readLogs(functionName: string): Promise<ConsumptionItemDto[]> {
    try {
      const output = await this.logs().send(
        new FilterLogEventsCommand({
          logGroupName: `/aws/lambda/${functionName}`,
          filterPattern: "mensagem",
          limit: 20,
        }),
      );
      return (output.events ?? [])
        .flatMap((event) => {
          const parsed = this.parseLog(event.message ?? "");
          if (!parsed) return [];
          return [
            {
              timestamp: event.timestamp ?? 0,
              mensagem: parsed.mensagem,
              rota: parsed.rota,
              stream: event.logStreamName ?? "",
            },
          ];
        })
        .sort((left, right) => right.timestamp - left.timestamp)
        .slice(0, 10);
    } catch (error) {
      if (this.isMissingLog(error)) return [];
      throw this.toHttpError(error);
    }
  }

  private parseLog(message: string): { mensagem: string; rota: string | null } | null {
    const start = message.indexOf("{");
    if (start < 0) return null;
    try {
      const body = JSON.parse(message.slice(start)) as { mensagem?: unknown; rota?: unknown };
      if (typeof body.mensagem !== "string" || !body.mensagem) return null;
      return {
        mensagem: body.mensagem,
        rota: typeof body.rota === "string" ? body.rota : null,
      };
    } catch {
      return null;
    }
  }

  private async requireApi(name: string): Promise<ApiItemDto> {
    const api = await this.findApi(this.apiName(name));
    if (!api) throw new NotFoundException("Essa API não existe.");
    return api;
  }

  private async findApi(name: string): Promise<ApiItemDto | null> {
    const apis = await this.listApis();
    return apis.find((item) => item.name === name) ?? null;
  }

  private async functionArn(name: string): Promise<string> {
    const found = await this.findFunction(name);
    if (!found?.FunctionArn) throw new NotFoundException("Essa função não existe.");
    return found.FunctionArn;
  }

  private async findFunction(name: string) {
    try {
      const output = await this.lambda().send(new GetFunctionCommand({ FunctionName: name }));
      return output.Configuration ?? null;
    } catch (error) {
      if (this.isMissingFunction(error)) return null;
      throw this.toHttpError(error);
    }
  }

  private async waitUntilReady(name: string): Promise<void> {
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const latest = await this.findFunction(name);
      if (latest && latest.State !== "Pending" && latest.LastUpdateStatus !== "InProgress") return;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
  }

  private invokeUrl(apiId: string): string {
    const target = this.targets.current();
    try {
      const endpoint = new URL(target.endpoint);
      const port = endpoint.port || (endpoint.protocol === "https:" ? "443" : "80");
      return `http://${apiId}.execute-api.localhost.floci.io:${port}/`;
    } catch {
      return `http://${apiId}.execute-api.localhost.floci.io:4566/`;
    }
  }

  private httpPayload(message: string): string {
    try {
      const parsed = JSON.parse(message) as { mensagem?: unknown };
      if (parsed && typeof parsed === "object") return message;
    } catch {
      // texto simples vira JSON com o campo mensagem
    }
    return JSON.stringify({ mensagem: message });
  }

  private functionFromUri(uri: string): string | null {
    const marker = ":function:";
    const index = uri.indexOf(marker);
    if (index < 0) return null;
    const rest = uri.slice(index + marker.length);
    const name = rest.split("/")[0] ?? "";
    return FUNCTION_NAME.test(name) ? name : null;
  }

  private apiName(name: string): string {
    if (typeof name !== "string") throw new BadRequestException("O nome da API precisa ser texto.");
    const api = name.trim();
    if (!API_NAME.test(api)) {
      throw new BadRequestException(
        "O nome da API usa letras, números, ponto, hífen e sublinhado, até 128 caracteres.",
      );
    }
    return api;
  }

  private functionName(name: string): string {
    if (typeof name !== "string") throw new BadRequestException("O nome da função precisa ser texto.");
    const value = name.trim();
    const fromArn = value.includes(":function:") ? (value.split(":function:")[1] ?? "") : value;
    if (!FUNCTION_NAME.test(fromArn)) {
      throw new BadRequestException("O nome da função usa letras, números, hífen e sublinhado, de 1 a 64 caracteres.");
    }
    return fromArn;
  }

  private messageBody(body: string): string {
    if (typeof body !== "string" || body.length === 0) {
      throw new BadRequestException("A mensagem enviada precisa ser texto.");
    }
    if (body.length > MAX_MESSAGE) {
      throw new BadRequestException("Neste exemplo a mensagem fica em até 64 mil caracteres.");
    }
    return body;
  }

  private statementId(api: string): string {
    const id = `apigw-${api}`.replace(/[^A-Za-z0-9-_]/g, "-");
    return id.slice(0, 100);
  }

  private clientSignature(): string {
    const target = this.targets.current();
    return [target.endpoint, target.region, target.accessKeyId, target.secretAccessKey].join("\n");
  }

  private refreshClients(): void {
    const signature = this.clientSignature();
    if (this.signature === signature && this.apisCached) return;
    this.apisCached?.destroy();
    this.lambdaCached?.destroy();
    this.logsCached?.destroy();
    this.signature = signature;
    const target = this.targets.current();
    const credentials = { accessKeyId: target.accessKeyId, secretAccessKey: target.secretAccessKey };
    const config = { region: target.region, endpoint: target.endpoint, credentials };
    this.apisCached = new ApiGatewayV2Client(config);
    this.lambdaCached = new LambdaClient(config);
    this.logsCached = new CloudWatchLogsClient(config);
  }

  private apis(): ApiGatewayV2Client {
    this.refreshClients();
    return this.apisCached as ApiGatewayV2Client;
  }

  private lambda(): LambdaClient {
    this.refreshClients();
    return this.lambdaCached as LambdaClient;
  }

  private logs(): CloudWatchLogsClient {
    this.refreshClients();
    return this.logsCached as CloudWatchLogsClient;
  }

  private isMissingFunction(error: unknown): boolean {
    return error instanceof Error && error.name === "ResourceNotFoundException";
  }

  private isMissingLog(error: unknown): boolean {
    return error instanceof Error && error.name === "ResourceNotFoundException";
  }

  private isConflict(error: unknown): boolean {
    return error instanceof Error && error.name === "ResourceConflictException";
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
    if (!(error instanceof Error)) {
      return new ServiceUnavailableException("O destino do API Gateway não está respondendo.");
    }
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (
      error.name === "TimeoutError" ||
      error.name === "AbortError" ||
      /ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|socket hang up/i.test(`${code} ${error.message}`)
    ) {
      return new ServiceUnavailableException("O destino do API Gateway não está respondendo.");
    }
    if (error.name === "NotFoundException" || error.name === "NotFound") {
      return new NotFoundException("Essa API não existe.");
    }
    if (
      error.name === "InvalidAccessKeyId" ||
      error.name === "SignatureDoesNotMatch" ||
      error.name === "UnrecognizedClientException"
    ) {
      return new UnauthorizedException("A chave de acesso foi recusada.");
    }
    if (error.name === "AccessDeniedException" || error.name === "AccessDenied" || error.name === "AuthorizationError") {
      return new ForbiddenException("A chave não tem permissão para esta operação.");
    }
    if (
      error.name === "BadRequestException" ||
      error.name === "ValidationException" ||
      error.name === "InvalidParameterException"
    ) {
      return new BadRequestException("O destino recusou o nome, a função ou a mensagem.");
    }
    return new BadRequestException(error.message);
  }
}
