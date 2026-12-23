import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateFunctionDto {
  @ApiProperty({ example: "ola", description: "Nome da função, como em aws lambda create-function." })
  name: string;

  @ApiPropertyOptional({
    example: "python3.12",
    description:
      "Runtime de estudo: python3.12 ou nodejs22.x. Em branco usa python3.12 no cumprimento e nodejs22.x nos exemplos de S3, SQS, DynamoDB, SNS e HTTP.",
  })
  runtime?: string;

  @ApiPropertyOptional({
    example: "ola",
    description: "Exemplo: ola, s3, sqs, dynamodb, sns ou http. S3, SQS, DynamoDB, SNS e HTTP usam nodejs22.x.",
  })
  example?: string;
}

export class InvokeFunctionDto {
  @ApiPropertyOptional({
    example: "floci",
    description: "Valor de nome no payload do cumprimento. Vazio deixa o handler usar mundo.",
  })
  nome?: string;

  @ApiPropertyOptional({
    example: "ola.txt",
    description: "Chave do objeto no exemplo de S3. Vazio usa ola.txt.",
  })
  chave?: string;

  @ApiPropertyOptional({
    example: "1",
    description: "Chave id no exemplo de DynamoDB. Vazio usa 1.",
  })
  id?: string;

  @ApiPropertyOptional({
    example: '{"evento":"pedido.criado"}',
    description:
      "Texto no invoke do exemplo de SNS ou HTTP. O tópico entrega o mesmo texto em Records[0].Sns.Message. O API Gateway entrega o corpo HTTP.",
  })
  mensagem?: string;
}

export class UpdateTimeoutDto {
  @ApiProperty({ example: 10, description: "Timeout em segundos, como em aws lambda update-function-configuration." })
  timeout: number;
}

export class FunctionItemDto {
  @ApiProperty({ example: "ola" })
  name: string;

  @ApiProperty({ example: "arn:aws:lambda:us-east-1:000000000000:function:ola" })
  arn: string;

  @ApiProperty({ example: "python3.12" })
  runtime: string;

  @ApiProperty({ example: "handler.handler" })
  handler: string;

  @ApiProperty({ example: "ola", description: "Exemplo de estudo: ola, s3, sqs, dynamodb, sns ou http." })
  example: string;
}

export class FunctionListDto {
  @ApiProperty({ type: [FunctionItemDto] })
  functions: FunctionItemDto[];
}

export class FunctionDetailDto {
  @ApiProperty({ example: "ola" })
  name: string;

  @ApiProperty({ example: "arn:aws:lambda:us-east-1:000000000000:function:ola" })
  arn: string;

  @ApiProperty({ example: "python3.12" })
  runtime: string;

  @ApiProperty({ example: "handler.handler" })
  handler: string;

  @ApiProperty({ example: "ola" })
  example: string;

  @ApiProperty({ example: "arn:aws:iam::000000000000:role/lambda" })
  role: string;

  @ApiProperty({ example: 3 })
  timeout: number;

  @ApiProperty({ example: 128 })
  memory: number;

  @ApiProperty({ example: "Active" })
  state: string;

  @ApiProperty({ example: "ativa" })
  stateLabel: string;

  @ApiProperty({ example: "2026-12-18T18:30:38.267Z", nullable: true })
  lastModified: string | null;

  @ApiProperty({
    example: 'def handler(event, context):\n    nome = event.get("nome", "mundo")\n    return {"mensagem": f"ola, {nome}"}\n',
    description: "Código do handler de estudo. Python em handler.py, Node.js em index.js.",
  })
  source: string;
}

export class InvokeResultDto {
  @ApiProperty({ example: "ola" })
  name: string;

  @ApiProperty({ example: { nome: "floci" } })
  payload: Record<string, string>;

  @ApiProperty({ example: '{"mensagem": "ola, floci"}' })
  response: string;

  @ApiProperty({ example: 200 })
  statusCode: number;
}

export class DeletedDto {
  @ApiProperty({ example: true })
  deleted: boolean;
}
