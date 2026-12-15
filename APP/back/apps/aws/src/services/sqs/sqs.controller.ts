import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CreateQueueDto,
  DeletedDto,
  DeleteMessageDto,
  MessageListDto,
  MessageSentDto,
  QueueCreatedDto,
  QueueDetailDto,
  QueueListDto,
  SendMessageDto,
  UpdateQueueDto,
} from "./sqs.dto";
import { SqsService } from "./sqs.service";

@ApiTags("sqs")
@Controller("sqs")
export class SqsController {
  constructor(private readonly sqs: SqsService) {}

  @Get("queues")
  @ApiOperation({ summary: "Lista as filas. Equivale a aws sqs list-queues." })
  @ApiOkResponse({ type: QueueListDto })
  async listQueues(): Promise<QueueListDto> {
    return { queues: await this.sqs.listQueues() };
  }

  @Post("queues")
  @HttpCode(201)
  @ApiOperation({ summary: "Cria uma fila padrão e grava as configurações. Equivale a aws sqs create-queue." })
  @ApiOkResponse({ type: QueueCreatedDto })
  createQueue(@Body() body: CreateQueueDto): Promise<QueueCreatedDto> {
    return this.sqs.createQueue(body ?? { name: "" });
  }

  @Get("queues/:name")
  @ApiOperation({ summary: "Mostra a URL, as configurações e as contagens. Equivale a aws sqs get-queue-attributes." })
  @ApiOkResponse({ type: QueueDetailDto })
  getQueue(@Param("name") name: string): Promise<QueueDetailDto> {
    return this.sqs.getQueue(name);
  }

  @Put("queues/:name")
  @ApiOperation({ summary: "Grava as configurações da fila. Equivale a aws sqs set-queue-attributes." })
  @ApiOkResponse({ type: QueueDetailDto })
  updateQueue(@Param("name") name: string, @Body() body: UpdateQueueDto): Promise<QueueDetailDto> {
    return this.sqs.updateQueue(name, body ?? {});
  }

  @Delete("queues/:name")
  @ApiOperation({ summary: "Apaga a fila. Equivale a aws sqs delete-queue." })
  @ApiOkResponse({ type: DeletedDto })
  async deleteQueue(@Param("name") name: string): Promise<DeletedDto> {
    await this.sqs.deleteQueue(name);
    return { deleted: true };
  }

  @Post("queues/:name/messages")
  @ApiOperation({ summary: "Envia uma mensagem. Equivale a aws sqs send-message." })
  @ApiOkResponse({ type: MessageSentDto })
  sendMessage(@Param("name") name: string, @Body() body: SendMessageDto): Promise<MessageSentDto> {
    return this.sqs.sendMessage(name, body?.body ?? "");
  }

  @Get("queues/:name/messages")
  @ApiOperation({
    summary: "Recebe mensagens visíveis. Sem wait, usa a espera configurada na fila. Equivale a aws sqs receive-message.",
  })
  @ApiOkResponse({ type: MessageListDto })
  async receiveMessages(@Param("name") name: string, @Query("wait") wait?: string | string[]): Promise<MessageListDto> {
    const value = Array.isArray(wait) ? wait[0] : wait;
    return { queue: name, messages: await this.sqs.receiveMessages(name, value) };
  }

  @Delete("queues/:name/messages")
  @ApiOperation({ summary: "Apaga a mensagem lida. Equivale a aws sqs delete-message." })
  @ApiOkResponse({ type: DeletedDto })
  async deleteMessage(@Param("name") name: string, @Body() body: DeleteMessageDto): Promise<DeletedDto> {
    await this.sqs.deleteMessage(name, body?.receiptHandle ?? "");
    return { deleted: true };
  }
}
