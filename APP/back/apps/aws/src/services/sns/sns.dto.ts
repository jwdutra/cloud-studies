import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateTopicDto {
  @ApiProperty({ example: "pedidos", description: "Nome do tópico, como em aws sns create-topic." })
  name: string;
}

export class SubscribeDto {
  @ApiProperty({
    example: "lambda",
    description: "Protocolo da inscrição. Neste exemplo: lambda ou sqs.",
  })
  protocol: string;

  @ApiProperty({
    example: "consumir-sns",
    description: "Nome da função, quando o protocolo é lambda, ou nome da fila, quando o protocolo é sqs.",
  })
  endpoint: string;
}

export class PublishDto {
  @ApiProperty({
    example: '{"evento":"pedido.criado"}',
    description: "Texto publicado, como o --message do aws sns publish.",
  })
  message: string;
}

export class UnsubscribeDto {
  @ApiProperty({
    description: "ARN da inscrição, como em aws sns unsubscribe.",
    example: "arn:aws:sns:us-east-1:000000000000:pedidos:882e012c-66d9-476a-9c50-c1b62291b4b9",
  })
  subscriptionArn: string;
}

export class TopicItemDto {
  @ApiProperty({ example: "pedidos" })
  name: string;

  @ApiProperty({ example: "arn:aws:sns:us-east-1:000000000000:pedidos" })
  arn: string;
}

export class TopicListDto {
  @ApiProperty({ type: [TopicItemDto] })
  topics: TopicItemDto[];
}

export class TopicCreatedDto {
  @ApiProperty({ example: "pedidos" })
  name: string;

  @ApiProperty({ example: "arn:aws:sns:us-east-1:000000000000:pedidos" })
  arn: string;
}

export class SubscriptionItemDto {
  @ApiProperty({ example: "arn:aws:sns:us-east-1:000000000000:pedidos:882e012c-66d9-476a-9c50-c1b62291b4b9" })
  arn: string;

  @ApiProperty({ example: "lambda" })
  protocol: string;

  @ApiProperty({ example: "arn:aws:lambda:us-east-1:000000000000:function:consumir-sns" })
  endpoint: string;
}

export class TopicDetailDto {
  @ApiProperty({ example: "pedidos" })
  name: string;

  @ApiProperty({ example: "arn:aws:sns:us-east-1:000000000000:pedidos" })
  arn: string;

  @ApiProperty({ example: 1 })
  confirmed: number;

  @ApiProperty({ type: [SubscriptionItemDto] })
  subscriptions: SubscriptionItemDto[];
}

export class SubscribedDto {
  @ApiProperty({ example: "pedidos" })
  topic: string;

  @ApiProperty({ example: "lambda" })
  protocol: string;

  @ApiProperty({ example: "arn:aws:lambda:us-east-1:000000000000:function:consumir-sns" })
  endpoint: string;

  @ApiProperty({ example: "arn:aws:sns:us-east-1:000000000000:pedidos:aeb22af7-9047-4230-a77e-37ab5662d190" })
  subscriptionArn: string;

  @ApiPropertyOptional({ example: "consumir-sns" })
  functionName?: string;
}

export class PublishedDto {
  @ApiProperty({ example: "pedidos" })
  topic: string;

  @ApiProperty({ example: "ba96ccc3-3910-42e6-84f4-a8d244c40b26" })
  messageId: string;
}

export class ConsumptionItemDto {
  @ApiProperty({ example: 1798059824197 })
  timestamp: number;

  @ApiProperty({ example: '{"evento":"pedido.criado"}' })
  mensagem: string;

  @ApiProperty({ example: "arn:aws:sns:us-east-1:000000000000:pedidos", nullable: true })
  topico: string | null;

  @ApiProperty({ example: "2026/12/23/[$LATEST]b453aa7a" })
  stream: string;
}

export class ConsumptionDto {
  @ApiProperty({ example: "consumir-sns" })
  functionName: string;

  @ApiProperty({ type: [ConsumptionItemDto] })
  eventos: ConsumptionItemDto[];

  @ApiPropertyOptional({ example: "Inscreva a função consumir-sns e publique no tópico." })
  aviso?: string;
}

export class DeletedDto {
  @ApiProperty({ example: true })
  deleted: boolean;
}
