import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateApiDto {
  @ApiProperty({ example: "ola-http", description: "Nome da HTTP API, como em aws apigatewayv2 create-api." })
  name: string;

  @ApiPropertyOptional({
    example: "ola-http",
    description: "Função que consome a mensagem. Em branco usa ola-http e cria a função se precisar.",
  })
  functionName?: string;
}

export class SendMessageDto {
  @ApiProperty({
    example: '{"mensagem":"pedido.criado"}',
    description: "Texto enviado no corpo. A Lambda lê mensagem no JSON, como no POST do estudo.",
  })
  message: string;
}

export class ApiItemDto {
  @ApiProperty({ example: "ola-http" })
  name: string;

  @ApiProperty({ example: "9cc103b2b6" })
  apiId: string;

  @ApiProperty({ example: "HTTP" })
  protocol: string;

  @ApiProperty({ example: "http://9cc103b2b6.execute-api.localhost.floci.io:4566/" })
  invokeUrl: string;
}

export class ApiListDto {
  @ApiProperty({ type: [ApiItemDto] })
  apis: ApiItemDto[];
}

export class ApiCreatedDto {
  @ApiProperty({ example: "ola-http" })
  name: string;

  @ApiProperty({ example: "9cc103b2b6" })
  apiId: string;

  @ApiProperty({ example: "ola-http" })
  functionName: string;

  @ApiProperty({ example: "arn:aws:lambda:us-east-1:000000000000:function:ola-http" })
  functionArn: string;

  @ApiProperty({ example: "http://9cc103b2b6.execute-api.localhost.floci.io:4566/" })
  invokeUrl: string;
}

export class ApiDetailDto {
  @ApiProperty({ example: "ola-http" })
  name: string;

  @ApiProperty({ example: "9cc103b2b6" })
  apiId: string;

  @ApiProperty({ example: "HTTP" })
  protocol: string;

  @ApiProperty({ example: "https://9cc103b2b6.execute-api.us-east-1.amazonaws.com" })
  apiEndpoint: string;

  @ApiProperty({ example: "http://9cc103b2b6.execute-api.localhost.floci.io:4566/" })
  invokeUrl: string;

  @ApiProperty({ example: "ola-http", nullable: true })
  functionName: string | null;

  @ApiProperty({ example: "arn:aws:lambda:us-east-1:000000000000:function:ola-http", nullable: true })
  functionArn: string | null;

  @ApiProperty({ example: "$default", nullable: true })
  routeKey: string | null;
}

export class MessageConsumedDto {
  @ApiProperty({ example: "ola-http" })
  api: string;

  @ApiProperty({ example: "ola-http" })
  functionName: string;

  @ApiProperty({ example: 200 })
  statusCode: number;

  @ApiProperty({ example: '{"mensagem":"pedido.criado"}' })
  message: string;

  @ApiProperty({ example: '{"mensagem":"pedido.criado","consumida":true}' })
  response: string;

  @ApiProperty({ example: "http://9cc103b2b6.execute-api.localhost.floci.io:4566/" })
  invokeUrl: string;
}

export class ConsumptionItemDto {
  @ApiProperty({ example: 1798059824197 })
  timestamp: number;

  @ApiProperty({ example: "pedido.criado" })
  mensagem: string;

  @ApiProperty({ example: "/", nullable: true })
  rota: string | null;

  @ApiProperty({ example: "2026/12/23/[$LATEST]b453aa7a" })
  stream: string;
}

export class ConsumptionDto {
  @ApiProperty({ example: "ola-http" })
  functionName: string;

  @ApiProperty({ type: [ConsumptionItemDto] })
  eventos: ConsumptionItemDto[];

  @ApiPropertyOptional({ example: "Envie uma mensagem pela URL da API." })
  aviso?: string;
}

export class DeletedDto {
  @ApiProperty({ example: true })
  deleted: boolean;
}
