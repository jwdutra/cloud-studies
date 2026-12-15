import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class QueueSettingsDto {
  @ApiPropertyOptional({ example: 30, description: "Segundos em que a mensagem recebida fica oculta. De 0 a 43200." })
  visibilityTimeout?: number;

  @ApiPropertyOptional({
    example: 345600,
    description: "Segundos que a mensagem permanece na fila. De 60 a 1209600.",
  })
  retentionPeriod?: number;

  @ApiPropertyOptional({ example: 0, description: "Atraso de entrega, em segundos. De 0 a 900." })
  deliveryDelay?: number;

  @ApiPropertyOptional({
    example: 1024,
    description: "Tamanho máximo da mensagem em KB. De 1 a 1024. O SQS recebe o valor em bytes.",
  })
  maximumMessageSizeKb?: number;

  @ApiPropertyOptional({ example: 0, description: "Espera do ReceiveMessage, em segundos. De 0 a 20." })
  receiveWaitTime?: number;
}

export class CreateQueueDto extends QueueSettingsDto {
  @ApiProperty({ example: "pedidos", description: "Nome da fila, como em aws sqs create-queue." })
  name: string;
}

export class UpdateQueueDto extends QueueSettingsDto {}

export class SendMessageDto {
  @ApiProperty({
    example: '{"evento":"pedido.criado"}',
    description: "Corpo em texto, como o --message-body do aws sqs send-message.",
  })
  body: string;
}

export class DeleteMessageDto {
  @ApiProperty({
    description: "ReceiptHandle devolvido ao receber a mensagem. Não é o corpo.",
    example: "receipt-handle",
  })
  receiptHandle: string;
}

export class QueueItemDto {
  @ApiProperty({ example: "pedidos" })
  name: string;

  @ApiProperty({ example: "http://localhost:4566/000000000000/pedidos" })
  url: string;
}

export class QueueListDto {
  @ApiProperty({ type: [QueueItemDto] })
  queues: QueueItemDto[];
}

export class QueueCreatedDto {
  @ApiProperty({ example: "pedidos" })
  name: string;

  @ApiProperty({ example: "http://localhost:4566/000000000000/pedidos" })
  url: string;
}

export class QueueDetailDto {
  @ApiProperty({ example: "pedidos" })
  name: string;

  @ApiProperty({ example: "http://localhost:4566/000000000000/pedidos" })
  url: string;

  @ApiProperty({ example: 30 })
  visibilityTimeout: number;

  @ApiProperty({ example: 345600 })
  retentionPeriod: number;

  @ApiProperty({ example: 0 })
  deliveryDelay: number;

  @ApiProperty({ example: 1024 })
  maximumMessageSizeKb: number;

  @ApiProperty({ example: 0 })
  receiveWaitTime: number;

  @ApiProperty({ example: 0, description: "Mensagens disponíveis para leitura." })
  visible: number;

  @ApiProperty({ example: 0, description: "Mensagens recebidas e ainda não apagadas." })
  inFlight: number;

  @ApiProperty({ example: 0, description: "Mensagens aguardando o atraso de entrega." })
  delayed: number;
}

export class MessageSentDto {
  @ApiProperty({ example: "pedidos" })
  queue: string;

  @ApiProperty({ example: "a1b2c3" })
  messageId: string;
}

export class MessageItemDto {
  @ApiProperty({ example: "a1b2c3" })
  messageId: string;

  @ApiProperty({ example: '{"evento":"pedido.criado"}' })
  body: string;

  @ApiProperty({ description: "Comprovante desta leitura. Serve para apagar a mensagem." })
  receiptHandle: string;
}

export class MessageListDto {
  @ApiProperty({ example: "pedidos" })
  queue: string;

  @ApiProperty({ type: [MessageItemDto] })
  messages: MessageItemDto[];
}

export class DeletedDto {
  @ApiProperty({ example: true })
  deleted: boolean;
}
