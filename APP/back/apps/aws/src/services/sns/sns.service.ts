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
  CreateTopicCommand,
  DeleteTopicCommand,
  GetTopicAttributesCommand,
  ListSubscriptionsByTopicCommand,
  ListTopicsCommand,
  PublishCommand,
  SNSClient,
  SubscribeCommand,
  UnsubscribeCommand,
} from "@aws-sdk/client-sns";
import {
  GetQueueAttributesCommand,
  GetQueueUrlCommand,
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
import { EXAMPLE_ENV, NODE_RUNTIME, SNS_FUNCTION, SNS_SOURCE } from "../lambda/lambda.examples";
import { zipStore } from "../lambda/zip";
import {
  ConsumptionDto,
  ConsumptionItemDto,
  PublishedDto,
  SubscribedDto,
  SubscriptionItemDto,
  TopicCreatedDto,
  TopicDetailDto,
  TopicItemDto,
} from "./sns.dto";

const TOPIC_NAME = /^[A-Za-z0-9_-]{1,256}$/;
const FUNCTION_NAME = /^[A-Za-z0-9-_]{1,64}$/;
const QUEUE_NAME = /^[A-Za-z0-9_-]{1,80}$/;
const MAX_MESSAGE = 64_000;
const ROLE = "arn:aws:iam::000000000000:role/lambda";

@Injectable()
export class SnsService {
  private snsCached: SNSClient | null = null;
  private sqsCached: SQSClient | null = null;
  private lambdaCached: LambdaClient | null = null;
  private logsCached: CloudWatchLogsClient | null = null;
  private signature = "";

  constructor(private readonly targets: TargetService) {}

  async listTopics(): Promise<TopicItemDto[]> {
    const topics: TopicItemDto[] = [];
    let token: string | undefined;
    do {
      const page = await this.run(() => this.sns().send(new ListTopicsCommand({ NextToken: token })));
      for (const topic of page.Topics ?? []) {
        const arn = topic.TopicArn ?? "";
        const name = this.nameFromArn(arn);
        if (name) topics.push({ name, arn });
      }
      token = page.NextToken;
    } while (token);
    return topics.sort((left, right) => left.name.localeCompare(right.name));
  }

  async createTopic(name: string): Promise<TopicCreatedDto> {
    const topic = this.topicName(name);
    if (await this.findArn(topic)) throw new ConflictException("Esse tópico já existe.");
    const output = await this.run(() => this.sns().send(new CreateTopicCommand({ Name: topic })));
    return { name: topic, arn: output.TopicArn ?? "" };
  }

  async getTopic(name: string): Promise<TopicDetailDto> {
    const topic = this.topicName(name);
    const arn = await this.topicArn(topic);
    const attributes = await this.run(() => this.sns().send(new GetTopicAttributesCommand({ TopicArn: arn })));
    return {
      name: topic,
      arn,
      confirmed: this.readNumber(attributes.Attributes, "SubscriptionsConfirmed", 0),
      subscriptions: await this.listSubscriptions(arn),
    };
  }

  async deleteTopic(name: string): Promise<void> {
    const arn = await this.topicArn(name);
    await this.run(() => this.sns().send(new DeleteTopicCommand({ TopicArn: arn })));
  }

  async subscribe(name: string, protocol: string, endpoint: string): Promise<SubscribedDto> {
    const topic = this.topicName(name);
    const arn = await this.topicArn(topic);
    const chosen = this.protocol(protocol);
    if (chosen === "lambda") return this.subscribeLambda(topic, arn, endpoint);
    return this.subscribeSqs(topic, arn, endpoint);
  }

  async unsubscribe(name: string, subscriptionArn: string): Promise<void> {
    const topic = this.topicName(name);
    const arn = await this.topicArn(topic);
    const subscription = subscriptionArn.trim();
    if (!subscription) {
      throw new BadRequestException("O ARN da inscrição sai do list-subscriptions-by-topic.");
    }
    const current = await this.listSubscriptions(arn);
    if (!current.some((item) => item.arn === subscription)) {
      throw new NotFoundException("Essa inscrição não existe neste tópico.");
    }
    await this.run(() => this.sns().send(new UnsubscribeCommand({ SubscriptionArn: subscription })));
  }

  async publish(name: string, message: string): Promise<PublishedDto> {
    const topic = this.topicName(name);
    const text = this.messageBody(message);
    const arn = await this.topicArn(topic);
    const output = await this.run(() => this.sns().send(new PublishCommand({ TopicArn: arn, Message: text })));
    return { topic, messageId: output.MessageId ?? "" };
  }

  async consumption(name: string): Promise<ConsumptionDto> {
    const topic = this.topicName(name);
    const arn = await this.topicArn(topic);
    const subscriptions = await this.listSubscriptions(arn);
    const lambdas = subscriptions.filter((item) => item.protocol === "lambda");
    const preferred =
      lambdas.find((item) => item.endpoint.endsWith(`:function:${SNS_FUNCTION}`)) ?? lambdas[0] ?? null;
    const functionName = preferred ? this.functionName(preferred.endpoint) : SNS_FUNCTION;
    if (!preferred) {
      return {
        functionName,
        eventos: [],
        aviso: "Inscreva a função consumir-sns neste tópico e publique uma mensagem.",
      };
    }
    const eventos = await this.readLogs(arn, functionName);
    if (eventos.length === 0) {
      return {
        functionName,
        eventos,
        aviso: "A função ainda não registrou um aviso deste tópico. Publique uma mensagem.",
      };
    }
    return { functionName, eventos };
  }

  private async subscribeLambda(topic: string, topicArn: string, endpoint: string): Promise<SubscribedDto> {
    const functionName = this.functionName(endpoint);
    await this.ensureFunction(functionName);
    const functionArn = await this.functionArn(functionName);
    await this.allowSns(functionName, topic, topicArn);
    const existing = (await this.listSubscriptions(topicArn)).find(
      (item) => item.protocol === "lambda" && item.endpoint === functionArn,
    );
    if (existing) {
      return {
        topic,
        protocol: "lambda",
        endpoint: functionArn,
        subscriptionArn: existing.arn,
        functionName,
      };
    }
    const output = await this.run(() =>
      this.sns().send(
        new SubscribeCommand({
          TopicArn: topicArn,
          Protocol: "lambda",
          Endpoint: functionArn,
          ReturnSubscriptionArn: true,
        }),
      ),
    );
    return {
      topic,
      protocol: "lambda",
      endpoint: functionArn,
      subscriptionArn: output.SubscriptionArn ?? "",
      functionName,
    };
  }

  private async subscribeSqs(topic: string, topicArn: string, endpoint: string): Promise<SubscribedDto> {
    const queue = this.queueName(endpoint);
    const queueUrl = await this.queueUrl(queue);
    const queueArn = await this.queueArn(queueUrl);
    await this.allowQueue(queueUrl, queueArn, topicArn);
    const existing = (await this.listSubscriptions(topicArn)).find(
      (item) => item.protocol === "sqs" && item.endpoint === queueArn,
    );
    if (existing) {
      return { topic, protocol: "sqs", endpoint: queueArn, subscriptionArn: existing.arn };
    }
    const output = await this.run(() =>
      this.sns().send(
        new SubscribeCommand({
          TopicArn: topicArn,
          Protocol: "sqs",
          Endpoint: queueArn,
          ReturnSubscriptionArn: true,
        }),
      ),
    );
    return {
      topic,
      protocol: "sqs",
      endpoint: queueArn,
      subscriptionArn: output.SubscriptionArn ?? "",
    };
  }

  private async ensureFunction(name: string): Promise<void> {
    if (await this.findFunction(name)) return;
    if (name !== SNS_FUNCTION) {
      throw new NotFoundException("Essa função não existe. Neste exemplo a inscrição usa consumir-sns.");
    }
    const zip = zipStore("index.js", Buffer.from(SNS_SOURCE, "utf8"));
    await this.run(() =>
      this.lambda().send(
        new CreateFunctionCommand({
          FunctionName: SNS_FUNCTION,
          Runtime: NODE_RUNTIME,
          Handler: "index.handler",
          Role: ROLE,
          Timeout: 15,
          Environment: { Variables: { [EXAMPLE_ENV]: "sns" } },
          Code: { ZipFile: zip },
        }),
      ),
    );
    await this.waitUntilReady(SNS_FUNCTION);
  }

  private async allowSns(functionName: string, topic: string, topicArn: string): Promise<void> {
    try {
      await this.lambda().send(
        new AddPermissionCommand({
          FunctionName: functionName,
          StatementId: this.statementId(topic),
          Action: "lambda:InvokeFunction",
          Principal: "sns.amazonaws.com",
          SourceArn: topicArn,
        }),
      );
    } catch (error) {
      if (this.isConflict(error)) return;
      throw this.toHttpError(error);
    }
  }

  private async allowQueue(queueUrl: string, queueArn: string, topicArn: string): Promise<void> {
    const policy = JSON.stringify({
      Version: "2012-10-17",
      Statement: [
        {
          Effect: "Allow",
          Principal: { Service: "sns.amazonaws.com" },
          Action: "sqs:SendMessage",
          Resource: queueArn,
          Condition: { ArnEquals: { "aws:SourceArn": topicArn } },
        },
      ],
    });
    await this.run(() =>
      this.sqs().send(new SetQueueAttributesCommand({ QueueUrl: queueUrl, Attributes: { Policy: policy } })),
    );
  }

  private async listSubscriptions(topicArn: string): Promise<SubscriptionItemDto[]> {
    const items: SubscriptionItemDto[] = [];
    let token: string | undefined;
    do {
      const page = await this.run(() =>
        this.sns().send(new ListSubscriptionsByTopicCommand({ TopicArn: topicArn, NextToken: token })),
      );
      for (const item of page.Subscriptions ?? []) {
        if (!item.SubscriptionArn || item.SubscriptionArn === "PendingConfirmation") continue;
        items.push({
          arn: item.SubscriptionArn,
          protocol: item.Protocol ?? "",
          endpoint: item.Endpoint ?? "",
        });
      }
      token = page.NextToken;
    } while (token);
    return items;
  }

  private async readLogs(topicArn: string, functionName: string): Promise<ConsumptionItemDto[]> {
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
          if (parsed.topico !== topicArn) return [];
          return [
            {
              timestamp: event.timestamp ?? 0,
              mensagem: parsed.mensagem,
              topico: parsed.topico,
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

  private parseLog(message: string): { mensagem: string; topico: string | null } | null {
    const start = message.indexOf("{");
    if (start < 0) return null;
    try {
      const body = JSON.parse(message.slice(start)) as { mensagem?: unknown; topico?: unknown };
      if (typeof body.mensagem !== "string" || !body.mensagem) return null;
      return {
        mensagem: body.mensagem,
        topico: typeof body.topico === "string" ? body.topico : null,
      };
    } catch {
      return null;
    }
  }

  private async topicArn(name: string): Promise<string> {
    const topic = this.topicName(name);
    const arn = await this.findArn(topic);
    if (!arn) throw new NotFoundException("Esse tópico não existe.");
    return arn;
  }

  private async findArn(name: string): Promise<string | null> {
    const topics = await this.listTopics();
    return topics.find((item) => item.name === name)?.arn ?? null;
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

  private async queueUrl(name: string): Promise<string> {
    try {
      const output = await this.sqs().send(new GetQueueUrlCommand({ QueueName: name }));
      if (!output.QueueUrl) throw new NotFoundException("Essa fila não existe. Crie a fila no exemplo de SQS.");
      return output.QueueUrl;
    } catch (error) {
      if (this.isMissingQueue(error)) {
        throw new NotFoundException("Essa fila não existe. Crie a fila no exemplo de SQS.");
      }
      throw this.toHttpError(error);
    }
  }

  private async queueArn(queueUrl: string): Promise<string> {
    const output = await this.run(() =>
      this.sqs().send(new GetQueueAttributesCommand({ QueueUrl: queueUrl, AttributeNames: ["QueueArn"] })),
    );
    const arn = output.Attributes?.QueueArn;
    if (!arn) throw new NotFoundException("Essa fila não existe. Crie a fila no exemplo de SQS.");
    return arn;
  }

  private topicName(name: string): string {
    if (typeof name !== "string") throw new BadRequestException("O nome do tópico precisa ser texto.");
    const topic = name.trim();
    if (topic.endsWith(".fifo") || !TOPIC_NAME.test(topic)) {
      throw new BadRequestException(
        "Neste exemplo o tópico é padrão. O nome usa letras, números, hífen e sublinhado, até 256 caracteres.",
      );
    }
    return topic;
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

  private queueName(name: string): string {
    if (typeof name !== "string") throw new BadRequestException("O nome da fila precisa ser texto.");
    const value = name.trim();
    const fromArn = value.includes(":") ? (value.split(":").pop() ?? "") : value;
    if (fromArn.endsWith(".fifo") || !QUEUE_NAME.test(fromArn)) {
      throw new BadRequestException(
        "Neste exemplo a fila é padrão. O nome usa letras, números, hífen e sublinhado, até 80 caracteres.",
      );
    }
    return fromArn;
  }

  private protocol(value: string): "lambda" | "sqs" {
    if (typeof value !== "string") throw new BadRequestException("O protocolo precisa ser texto.");
    const protocol = value.trim();
    if (protocol !== "lambda" && protocol !== "sqs") {
      throw new BadRequestException("Neste exemplo o protocolo é lambda ou sqs.");
    }
    return protocol;
  }

  private messageBody(body: string): string {
    if (typeof body !== "string" || body.length === 0) {
      throw new BadRequestException("A mensagem publicada precisa ser texto.");
    }
    if (body.length > MAX_MESSAGE) {
      throw new BadRequestException("Neste exemplo a mensagem fica em até 64 mil caracteres.");
    }
    return body;
  }

  private statementId(topic: string): string {
    const id = `sns-${topic}`.replace(/[^A-Za-z0-9-_]/g, "-");
    return id.slice(0, 100);
  }

  private nameFromArn(arn: string): string {
    const parts = arn.split(":");
    return parts[parts.length - 1] ?? "";
  }

  private readNumber(attributes: Record<string, string> | undefined, key: string, fallback: number): number {
    const raw = attributes?.[key];
    if (raw === undefined) return fallback;
    const value = Number(raw);
    return Number.isFinite(value) ? value : fallback;
  }

  private clientSignature(): string {
    const target = this.targets.current();
    return [target.endpoint, target.region, target.accessKeyId, target.secretAccessKey].join("\n");
  }

  private refreshClients(): void {
    const signature = this.clientSignature();
    if (this.signature === signature && this.snsCached) return;
    this.snsCached?.destroy();
    this.sqsCached?.destroy();
    this.lambdaCached?.destroy();
    this.logsCached?.destroy();
    this.signature = signature;
    const target = this.targets.current();
    const credentials = { accessKeyId: target.accessKeyId, secretAccessKey: target.secretAccessKey };
    const config = { region: target.region, endpoint: target.endpoint, credentials };
    this.snsCached = new SNSClient(config);
    this.sqsCached = new SQSClient({ ...config, useQueueUrlAsEndpoint: false });
    this.lambdaCached = new LambdaClient(config);
    this.logsCached = new CloudWatchLogsClient(config);
  }

  private sns(): SNSClient {
    this.refreshClients();
    return this.snsCached as SNSClient;
  }

  private sqs(): SQSClient {
    this.refreshClients();
    return this.sqsCached as SQSClient;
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

  private isMissingQueue(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    return /QueueDoesNotExist|NonExistentQueue/i.test(`${error.name} ${error.message}`);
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
    if (!(error instanceof Error)) return new ServiceUnavailableException("O destino do SNS não está respondendo.");
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (
      error.name === "TimeoutError" ||
      /ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|socket hang up/i.test(`${code} ${error.message}`)
    ) {
      return new ServiceUnavailableException("O destino do SNS não está respondendo.");
    }
    if (error.name === "NotFound" || error.name === "NotFoundException") {
      return new NotFoundException("Esse tópico não existe.");
    }
    if (error.name === "InvalidAccessKeyId" || error.name === "SignatureDoesNotMatch" || error.name === "UnrecognizedClientException") {
      return new UnauthorizedException("A chave de acesso foi recusada.");
    }
    if (error.name === "AccessDenied" || error.name === "AccessDeniedException" || error.name === "AuthorizationError") {
      return new ForbiddenException("A chave não tem permissão para esta operação.");
    }
    if (error.name === "InvalidParameter" || error.name === "InvalidParameterException" || error.name === "ValidationException") {
      return new BadRequestException("O destino recusou o nome, o protocolo ou a mensagem.");
    }
    return new BadRequestException(error.message);
  }
}
