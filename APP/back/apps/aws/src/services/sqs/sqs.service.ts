import {
  CreateQueueCommand,
  DeleteMessageCommand,
  DeleteQueueCommand,
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
  ListQueuesCommand,
  ReceiveMessageCommand,
  SendMessageCommand,
  SetQueueAttributesCommand,
  SQSClient,
} from "@aws-sdk/client-sqs";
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
import { CreateQueueDto, MessageItemDto, MessageSentDto, QueueCreatedDto, QueueDetailDto, QueueItemDto, QueueSettingsDto } from "./sqs.dto";

const QUEUE_NAME = /^[A-Za-z0-9_-]{1,80}$/;
const MAX_BODY = 64_000;
const READ_ATTRIBUTES = [
  "VisibilityTimeout",
  "MessageRetentionPeriod",
  "DelaySeconds",
  "MaximumMessageSize",
  "ReceiveMessageWaitTimeSeconds",
  "ApproximateNumberOfMessages",
  "ApproximateNumberOfMessagesNotVisible",
  "ApproximateNumberOfMessagesDelayed",
] as const;

interface QueueSettings {
  visibilityTimeout: number;
  retentionPeriod: number;
  deliveryDelay: number;
  maximumMessageSizeKb: number;
  receiveWaitTime: number;
}

@Injectable()
export class SqsService {
  private cached: SQSClient | null = null;
  private signature = "";

  constructor(private readonly targets: TargetService) {}

  private client(): SQSClient {
    const target = this.targets.current();
    const signature = [target.endpoint, target.region, target.accessKeyId, target.secretAccessKey].join("\n");
    if (this.cached && this.signature === signature) return this.cached;
    this.cached?.destroy();
    this.signature = signature;
    this.cached = new SQSClient({
      region: target.region,
      endpoint: target.endpoint,
      useQueueUrlAsEndpoint: false,
      credentials: {
        accessKeyId: target.accessKeyId,
        secretAccessKey: target.secretAccessKey,
      },
    });
    return this.cached;
  }

  async listQueues(): Promise<QueueItemDto[]> {
    const queues: QueueItemDto[] = [];
    let token: string | undefined;
    do {
      const page = await this.run(() =>
        this.client().send(new ListQueuesCommand({ NextToken: token, MaxResults: 1000 })),
      );
      for (const url of page.QueueUrls ?? []) {
        const name = this.nameFromUrl(url);
        if (name) queues.push({ name, url });
      }
      token = page.NextToken;
    } while (token);
    return queues.sort((left, right) => left.name.localeCompare(right.name));
  }

  async getQueue(name: string): Promise<QueueDetailDto> {
    const queue = this.queueName(name);
    const url = await this.queueUrl(queue);
    return this.toDetail(queue, url, await this.attributeMap(url));
  }

  async createQueue(body: CreateQueueDto): Promise<QueueCreatedDto> {
    const queue = this.queueName(body?.name ?? "");
    const existing = await this.findUrl(queue);
    if (existing) {
      throw new ConflictException("Essa fila já existe.");
    }
    const settings = this.readSettings(body, false);
    const output = await this.run(() =>
      this.client().send(
        new CreateQueueCommand({
          QueueName: queue,
          ...(settings ? { Attributes: this.toAttributes(settings) } : {}),
        }),
      ),
    );
    return { name: queue, url: output.QueueUrl ?? "" };
  }

  async updateQueue(name: string, body: QueueSettingsDto): Promise<QueueDetailDto> {
    const queue = this.queueName(name);
    const url = await this.queueUrl(queue);
    const settings = this.readSettings(body, true);
    if (!settings) {
      throw new BadRequestException("Informe as configurações da fila.");
    }
    await this.run(() =>
      this.client().send(new SetQueueAttributesCommand({ QueueUrl: url, Attributes: this.toAttributes(settings) })),
    );
    return this.toDetail(queue, url, await this.attributeMap(url));
  }

  async deleteQueue(name: string): Promise<void> {
    const url = await this.queueUrl(name);
    await this.run(() => this.client().send(new DeleteQueueCommand({ QueueUrl: url })));
  }

  async sendMessage(name: string, body: string): Promise<MessageSentDto> {
    const queue = this.queueName(name);
    const message = this.messageBody(body);
    const url = await this.queueUrl(queue);
    const output = await this.run(() =>
      this.client().send(new SendMessageCommand({ QueueUrl: url, MessageBody: message })),
    );
    return { queue, messageId: output.MessageId ?? "" };
  }

  async receiveMessages(name: string, wait: string | undefined): Promise<MessageItemDto[]> {
    const url = await this.queueUrl(name);
    const waitTime = await this.resolveWait(url, wait);
    const output = await this.run(() =>
      this.client().send(
        new ReceiveMessageCommand({
          QueueUrl: url,
          MaxNumberOfMessages: 10,
          WaitTimeSeconds: waitTime,
        }),
      ),
    );
    return (output.Messages ?? []).flatMap((message) =>
      message.ReceiptHandle
        ? [{ messageId: message.MessageId ?? "", body: message.Body ?? "", receiptHandle: message.ReceiptHandle }]
        : [],
    );
  }

  async deleteMessage(name: string, receiptHandle: string): Promise<void> {
    const handle = receiptHandle.trim();
    if (!handle) {
      throw new BadRequestException("O comprovante é o ReceiptHandle devolvido ao receber a mensagem.");
    }
    const url = await this.queueUrl(name);
    await this.run(() =>
      this.client().send(new DeleteMessageCommand({ QueueUrl: url, ReceiptHandle: handle })),
    );
  }

  private readSettings(body: QueueSettingsDto | undefined, required: boolean): QueueSettings | null {
    const hasAny = Boolean(
      body &&
        [
          body.visibilityTimeout,
          body.retentionPeriod,
          body.deliveryDelay,
          body.maximumMessageSizeKb,
          body.receiveWaitTime,
        ].some((value) => value !== undefined && value !== null),
    );
    if (!hasAny && !required) return null;
    const defaults: QueueSettings = {
      visibilityTimeout: 30,
      retentionPeriod: 345600,
      deliveryDelay: 0,
      maximumMessageSizeKb: 1024,
      receiveWaitTime: 0,
    };
    const source = body ?? {};
    return {
      visibilityTimeout: this.integer(
        source.visibilityTimeout ?? defaults.visibilityTimeout,
        "Tempo de invisibilidade",
        0,
        43200,
        "segundos",
      ),
      retentionPeriod: this.integer(source.retentionPeriod ?? defaults.retentionPeriod, "Retenção", 60, 1_209_600, "segundos"),
      deliveryDelay: this.integer(source.deliveryDelay ?? defaults.deliveryDelay, "Atraso de entrega", 0, 900, "segundos"),
      maximumMessageSizeKb: this.integer(
        source.maximumMessageSizeKb ?? defaults.maximumMessageSizeKb,
        "Tamanho máximo",
        1,
        1024,
        "KB",
      ),
      receiveWaitTime: this.integer(source.receiveWaitTime ?? defaults.receiveWaitTime, "Espera ao receber", 0, 20, "segundos"),
    };
  }

  private toAttributes(settings: QueueSettings): {
    VisibilityTimeout: string;
    MessageRetentionPeriod: string;
    DelaySeconds: string;
    MaximumMessageSize: string;
    ReceiveMessageWaitTimeSeconds: string;
  } {
    return {
      VisibilityTimeout: String(settings.visibilityTimeout),
      MessageRetentionPeriod: String(settings.retentionPeriod),
      DelaySeconds: String(settings.deliveryDelay),
      MaximumMessageSize: String(settings.maximumMessageSizeKb * 1024),
      ReceiveMessageWaitTimeSeconds: String(settings.receiveWaitTime),
    };
  }

  private async attributeMap(url: string): Promise<Record<string, string>> {
    const output = await this.run(() =>
      this.client().send(new GetQueueAttributesCommand({ QueueUrl: url, AttributeNames: [...READ_ATTRIBUTES] })),
    );
    return output.Attributes ?? {};
  }

  private toDetail(name: string, url: string, attributes: Record<string, string>): QueueDetailDto {
    const bytes = this.readNumber(attributes, "MaximumMessageSize", 1_048_576);
    return {
      name,
      url,
      visibilityTimeout: this.readNumber(attributes, "VisibilityTimeout", 30),
      retentionPeriod: this.readNumber(attributes, "MessageRetentionPeriod", 345600),
      deliveryDelay: this.readNumber(attributes, "DelaySeconds", 0),
      maximumMessageSizeKb: Math.max(1, Math.round(bytes / 1024)),
      receiveWaitTime: this.readNumber(attributes, "ReceiveMessageWaitTimeSeconds", 0),
      visible: this.readNumber(attributes, "ApproximateNumberOfMessages", 0),
      inFlight: this.readNumber(attributes, "ApproximateNumberOfMessagesNotVisible", 0),
      delayed: this.readNumber(attributes, "ApproximateNumberOfMessagesDelayed", 0),
    };
  }

  private async resolveWait(url: string, wait: string | undefined): Promise<number> {
    if (wait !== undefined && wait !== "") {
      return this.integer(wait, "Espera ao receber", 0, 20, "segundos");
    }
    try {
      const output = await this.client().send(
        new GetQueueAttributesCommand({
          QueueUrl: url,
          AttributeNames: ["ReceiveMessageWaitTimeSeconds"],
        }),
      );
      const value = this.readNumber(output.Attributes, "ReceiveMessageWaitTimeSeconds", 0);
      return Math.min(20, Math.max(0, value));
    } catch (error) {
      if (this.isMissingQueue(error)) throw this.toHttpError(error);
      return 0;
    }
  }

  private readNumber(attributes: Record<string, string> | undefined, key: string, fallback: number): number {
    const raw = attributes?.[key];
    if (raw === undefined) return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  }

  private integer(value: unknown, label: string, min: number, max: number, unit: string): number {
    if (typeof value === "string" && /^-?\d+$/.test(value.trim())) value = Number(value);
    if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max) {
      throw new BadRequestException(`${label}: informe um inteiro de ${min} a ${max} ${unit}.`);
    }
    return value;
  }

  private async queueUrl(name: string): Promise<string> {
    const queue = this.queueName(name);
    const url = await this.findUrl(queue);
    if (!url) throw new NotFoundException("Essa fila não existe.");
    return url;
  }

  private async findUrl(queue: string): Promise<string | null> {
    try {
      const output = await this.client().send(new GetQueueUrlCommand({ QueueName: queue }));
      return output.QueueUrl ?? null;
    } catch (error) {
      if (this.isMissingQueue(error)) return null;
      throw this.toHttpError(error);
    }
  }

  private queueName(name: string): string {
    const queue = name.trim();
    if (queue.endsWith(".fifo") || !QUEUE_NAME.test(queue)) {
      throw new BadRequestException(
        "Neste exemplo a fila é padrão. O nome usa letras, números, hífen e sublinhado, até 80 caracteres.",
      );
    }
    return queue;
  }

  private messageBody(body: string): string {
    if (typeof body !== "string" || body.length === 0) {
      throw new BadRequestException("O corpo da mensagem precisa ser texto.");
    }
    if (body.length > MAX_BODY) {
      throw new BadRequestException("Neste exemplo o corpo fica em até 64 mil caracteres.");
    }
    return body;
  }

  private nameFromUrl(url: string): string {
    try {
      const parts = new URL(url).pathname.split("/").filter(Boolean);
      return decodeURIComponent(parts[parts.length - 1] ?? "");
    } catch {
      const parts = url.split("/").filter(Boolean);
      return parts[parts.length - 1] ?? "";
    }
  }

  private isMissingQueue(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    return /QueueDoesNotExist|NonExistentQueue/i.test(`${error.name} ${error.message}`);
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
      return new ServiceUnavailableException("O destino do SQS não está respondendo.");
    }
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (
      error.name === "TimeoutError" ||
      /ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|socket hang up/i.test(`${code} ${error.message}`)
    ) {
      return new ServiceUnavailableException("O destino do SQS não está respondendo.");
    }
    if (this.isMissingQueue(error)) {
      return new NotFoundException("Essa fila não existe.");
    }

    const known: Record<string, string> = {
      QueueNameExists: "Essa fila já existe.",
      QueueAlreadyExists: "Essa fila já existe.",
      ReceiptHandleIsInvalid: "Esse comprovante não serve para apagar a mensagem.",
      InvalidAttributeValue: "O destino recusou uma configuração da fila.",
      InvalidAddress: "O endereço da fila não foi aceito.",
      InvalidAccessKeyId: "A chave de acesso foi recusada.",
      SignatureDoesNotMatch: "A chave secreta não confere com a chave de acesso.",
      AccessDenied: "A chave não tem permissão para esta operação.",
    };
    const message = known[error.name] ?? error.message;
    if (error.name === "QueueNameExists" || error.name === "QueueAlreadyExists") {
      return new ConflictException(message);
    }
    if (error.name === "InvalidAccessKeyId" || error.name === "SignatureDoesNotMatch") {
      return new UnauthorizedException(message);
    }
    if (error.name === "AccessDenied") {
      return new ForbiddenException(message);
    }
    return new BadRequestException(message);
  }
}
