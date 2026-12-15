import {
  AttributeValue,
  CreateTableCommand,
  DeleteItemCommand,
  DeleteTableCommand,
  DescribeTableCommand,
  DynamoDBClient,
  GetItemCommand,
  ListTablesCommand,
  PutItemCommand,
  ScanCommand,
  TableDescription,
} from "@aws-sdk/client-dynamodb";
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
import { ItemDto, PutItemDto, TableDetailDto, TableItemDto } from "./dynamodb.dto";

const TABLE_NAME = /^[A-Za-z0-9_.-]{3,255}$/;
const MAX_TEXT = 400;

const STATUS_LABEL: Record<string, string> = {
  ACTIVE: "ativa",
  CREATING: "criando",
  UPDATING: "atualizando",
  DELETING: "apagando",
  ARCHIVING: "arquivando",
  ARCHIVED: "arquivada",
  INACCESSIBLE_ENCRYPTION_CREDENTIALS: "sem acesso à chave",
};

const KEY_TYPE_LABEL: Record<string, string> = {
  S: "texto",
  N: "número",
  B: "binário",
};

const BILLING_LABEL: Record<string, string> = {
  PAY_PER_REQUEST: "sob demanda",
  PROVISIONED: "provisionada",
};

@Injectable()
export class DynamodbService {
  private cached: DynamoDBClient | null = null;
  private signature = "";

  constructor(private readonly targets: TargetService) {}

  private client(): DynamoDBClient {
    const target = this.targets.current();
    const signature = [target.endpoint, target.region, target.accessKeyId, target.secretAccessKey].join("\n");
    if (this.cached && this.signature === signature) return this.cached;
    this.cached?.destroy();
    this.signature = signature;
    this.cached = new DynamoDBClient({
      region: target.region,
      endpoint: target.endpoint,
      credentials: {
        accessKeyId: target.accessKeyId,
        secretAccessKey: target.secretAccessKey,
      },
    });
    return this.cached;
  }

  async listTables(): Promise<TableItemDto[]> {
    const names: string[] = [];
    let start: string | undefined;
    do {
      const page = await this.run(() =>
        this.client().send(new ListTablesCommand({ ExclusiveStartTableName: start, Limit: 100 })),
      );
      names.push(...(page.TableNames ?? []));
      start = page.LastEvaluatedTableName;
    } while (start);
    return names.sort((left, right) => left.localeCompare(right)).map((name) => ({ name }));
  }

  async getTable(name: string): Promise<TableDetailDto> {
    return this.toDetail(await this.table(name));
  }

  async createTable(name: string): Promise<TableDetailDto> {
    const table = this.tableName(name);
    const existing = await this.findTable(table);
    if (existing) {
      throw new ConflictException("Essa tabela já existe.");
    }
    await this.run(() =>
      this.client().send(
        new CreateTableCommand({
          TableName: table,
          AttributeDefinitions: [{ AttributeName: "id", AttributeType: "S" }],
          KeySchema: [{ AttributeName: "id", KeyType: "HASH" }],
          BillingMode: "PAY_PER_REQUEST",
        }),
      ),
    );
    return this.toDetail(await this.waitUntilReady(table));
  }

  async deleteTable(name: string): Promise<void> {
    const table = await this.table(name);
    await this.run(() => this.client().send(new DeleteTableCommand({ TableName: table.TableName ?? name })));
  }

  async listItems(name: string): Promise<ItemDto[]> {
    const table = await this.readyTable(name);
    const items: ItemDto[] = [];
    let start: Record<string, AttributeValue> | undefined;
    do {
      const page = await this.run(() =>
        this.client().send(
          new ScanCommand({
            TableName: table.TableName,
            ExclusiveStartKey: start,
            Limit: 50,
          }),
        ),
      );
      for (const item of page.Items ?? []) items.push(this.toItem(item));
      start = page.LastEvaluatedKey;
    } while (start && items.length < 100);
    return items.sort((left, right) => left.id.localeCompare(right.id));
  }

  async getItem(name: string, id: string): Promise<ItemDto> {
    const table = await this.readyTable(name);
    const key = this.itemId(id);
    const output = await this.run(() =>
      this.client().send(
        new GetItemCommand({
          TableName: table.TableName,
          Key: { id: { S: key } },
        }),
      ),
    );
    if (!output.Item) throw new NotFoundException("Esse item não existe.");
    return this.toItem(output.Item);
  }

  async putItem(name: string, body: PutItemDto): Promise<ItemDto> {
    const table = await this.readyTable(name);
    const item = { id: this.itemId(body?.id ?? ""), nome: this.itemName(body?.nome ?? "") };
    await this.run(() =>
      this.client().send(
        new PutItemCommand({
          TableName: table.TableName,
          Item: { id: { S: item.id }, nome: { S: item.nome } },
        }),
      ),
    );
    return item;
  }

  async deleteItem(name: string, id: string): Promise<void> {
    const table = await this.readyTable(name);
    const key = this.itemId(id);
    await this.run(() =>
      this.client().send(
        new DeleteItemCommand({
          TableName: table.TableName,
          Key: { id: { S: key } },
        }),
      ),
    );
  }

  private async readyTable(name: string): Promise<TableDescription> {
    const table = await this.table(name);
    this.exampleKey(table);
    if (table.TableStatus === "CREATING") {
      throw new ConflictException("A tabela ainda está sendo criada.");
    }
    if (table.TableStatus === "DELETING" || table.TableStatus === "ARCHIVING" || table.TableStatus === "ARCHIVED") {
      throw new ConflictException("A tabela não aceita itens neste estado.");
    }
    return table;
  }

  private exampleKey(table: TableDescription): void {
    const key = table.KeySchema?.find((item) => item.KeyType === "HASH");
    const attribute = table.AttributeDefinitions?.find((item) => item.AttributeName === key?.AttributeName);
    if (key?.AttributeName !== "id" || attribute?.AttributeType !== "S" || (table.KeySchema?.length ?? 0) > 1) {
      throw new BadRequestException("Neste exemplo a chave da tabela é o atributo id, do tipo texto.");
    }
  }

  private async table(name: string): Promise<TableDescription> {
    const table = this.tableName(name);
    const found = await this.findTable(table);
    if (!found) throw new NotFoundException("Essa tabela não existe.");
    return found;
  }

  private async findTable(name: string): Promise<TableDescription | null> {
    try {
      const output = await this.client().send(new DescribeTableCommand({ TableName: name }));
      return output.Table ?? null;
    } catch (error) {
      if (this.isMissing(error)) return null;
      throw this.toHttpError(error);
    }
  }

  private async waitUntilReady(name: string): Promise<TableDescription> {
    let latest: TableDescription | null = null;
    for (let attempt = 0; attempt < 20; attempt += 1) {
      latest = await this.findTable(name);
      if (!latest) throw new NotFoundException("Essa tabela não existe.");
      if (latest.TableStatus !== "CREATING") return latest;
      await new Promise((resolve) => setTimeout(resolve, 250));
    }
    if (!latest) throw new NotFoundException("Essa tabela não existe.");
    return latest;
  }

  private toDetail(table: TableDescription): TableDetailDto {
    const status = table.TableStatus ?? "UNKNOWN";
    const key = table.KeySchema?.find((item) => item.KeyType === "HASH");
    const keyAttribute = key?.AttributeName ?? "";
    const keyType = table.AttributeDefinitions?.find((item) => item.AttributeName === keyAttribute)?.AttributeType ?? "";
    const billingMode = table.BillingModeSummary?.BillingMode ?? "";
    return {
      name: table.TableName ?? "",
      status,
      statusLabel: STATUS_LABEL[status] ?? "desconhecida",
      keyAttribute,
      keyType,
      keyTypeLabel: KEY_TYPE_LABEL[keyType] ?? "desconhecido",
      billingMode,
      billingLabel: BILLING_LABEL[billingMode] ?? "não informada",
      itemCount: table.ItemCount ?? 0,
    };
  }

  private toItem(item: Record<string, AttributeValue>): ItemDto {
    return { id: this.text(item.id), nome: this.text(item.nome) };
  }

  private text(value: AttributeValue | undefined): string {
    if (!value) return "";
    if (value.S !== undefined) return value.S;
    if (value.N !== undefined) return value.N;
    if (value.BOOL !== undefined) return value.BOOL ? "true" : "false";
    if (value.NULL) return "";
    return JSON.stringify(value);
  }

  private tableName(name: string): string {
    const table = name.trim();
    if (!TABLE_NAME.test(table)) {
      throw new BadRequestException(
        "O nome da tabela usa letras, números, ponto, hífen e sublinhado, de 3 a 255 caracteres.",
      );
    }
    return table;
  }

  private itemId(id: string): string {
    return this.bounded(id, "A chave id");
  }

  private itemName(nome: string): string {
    return this.bounded(nome, "O nome");
  }

  private bounded(value: string, label: string): string {
    if (typeof value !== "string") {
      throw new BadRequestException(`${label} precisa ser texto.`);
    }
    const text = value.trim();
    if (!text || text.length > MAX_TEXT) {
      throw new BadRequestException(`${label} é um texto de 1 a ${MAX_TEXT} caracteres.`);
    }
    return text;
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
    if (!(error instanceof Error)) {
      return new ServiceUnavailableException("O destino do DynamoDB não está respondendo.");
    }
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (
      error.name === "TimeoutError" ||
      /ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|socket hang up/i.test(`${code} ${error.message}`)
    ) {
      return new ServiceUnavailableException("O destino do DynamoDB não está respondendo.");
    }
    if (this.isMissing(error)) return new NotFoundException("Essa tabela não existe.");
    if (error.name === "ResourceInUseException") {
      return new ConflictException("Essa tabela já existe ou ainda está em uso.");
    }
    if (error.name === "ValidationException") {
      return new BadRequestException("O destino recusou os dados da tabela.");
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
