import { Runtime } from "@aws-sdk/client-lambda";

export const PYTHON_RUNTIME = "python3.12";
export const NODE_RUNTIME = "nodejs22.x";
export const EXAMPLE_ENV = "CLOUD_STUDIES_EXAMPLE";

export type ExampleId = "ola" | "s3" | "sqs" | "dynamodb" | "sns" | "http";
export const SNS_FUNCTION = "consumir-sns";
export const HTTP_FUNCTION = "ola-http";

export interface StudyPackage {
  example: ExampleId;
  runtime: Runtime;
  handler: string;
  filename: string;
  zipName: string;
  folder: string | null;
  source: string;
  timeout: number;
  defaultName: string;
}

const PYTHON_SOURCE = `def handler(event, context):
    nome = event.get("nome", "mundo")
    return {"mensagem": f"ola, {nome}"}
`;

const NODE_SOURCE = `exports.handler = async (event) => {
  const nome = event.nome ?? "mundo";
  return { mensagem: \`ola, \${nome}\` };
};
`;

const S3_SOURCE = `const { S3Client, GetObjectCommand } = require("@aws-sdk/client-s3");

const s3 = new S3Client({ forcePathStyle: true });

exports.handler = async (event) => {
  const bucket = "estudos-bucket";
  const chave = event.chave ?? "ola.txt";
  try {
    const objeto = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: chave }));
    const texto = await objeto.Body.transformToString();
    return { bucket, chave, texto };
  } catch (erro) {
    if (erro.name === "NoSuchKey" || erro.name === "NoSuchBucket" || erro.name === "NotFound") {
      return { bucket, chave, texto: null, aviso: "Grave o objeto no exemplo de S3." };
    }
    throw erro;
  }
};
`;

const SQS_SOURCE = `const {
  SQSClient,
  GetQueueUrlCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
} = require("@aws-sdk/client-sqs");

const sqs = new SQSClient({});

function enderecoDaFila(queueUrl) {
  const endpoint = process.env.AWS_ENDPOINT_URL;
  if (!endpoint || !queueUrl) return queueUrl;
  const fila = new URL(queueUrl);
  const destino = new URL(endpoint);
  fila.protocol = destino.protocol;
  fila.host = destino.host;
  return fila.toString();
}

exports.handler = async () => {
  const fila = "pedidos";
  let queueUrl;
  try {
    const found = await sqs.send(new GetQueueUrlCommand({ QueueName: fila }));
    queueUrl = enderecoDaFila(found.QueueUrl);
  } catch (erro) {
    if (erro.name === "QueueDoesNotExist" || erro.name === "AWS.SimpleQueueService.NonExistentQueue") {
      return { fila, mensagem: null, aviso: "Crie a fila pedidos no exemplo de SQS." };
    }
    throw erro;
  }
  const lido = await sqs.send(
    new ReceiveMessageCommand({ QueueUrl: queueUrl, MaxNumberOfMessages: 1, WaitTimeSeconds: 1 }),
  );
  const mensagem = lido.Messages?.[0];
  if (!mensagem) {
    return { fila, mensagem: null, aviso: "A fila está vazia. Envie uma mensagem no exemplo de SQS." };
  }
  await sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: mensagem.ReceiptHandle }));
  return { fila, mensagem: mensagem.Body };
};
`;

export const SNS_SOURCE = `exports.handler = async (event) => {
  const aviso = event.Records?.[0]?.Sns;
  const mensagem = aviso?.Message ?? event.mensagem ?? null;
  const topico = aviso?.TopicArn ?? null;
  console.log(JSON.stringify({ mensagem, topico, quantidade: event.Records?.length ?? 0 }));
  if (!mensagem) {
    return { mensagem: null, topico, aviso: "Publique no tópico pedidos." };
  }
  return { mensagem, topico };
};
`;

export const HTTP_SOURCE = `exports.handler = async (event) => {
  const query = event.queryStringParameters?.mensagem ?? event.queryStringParameters?.nome;
  let corpo = null;
  if (typeof event.body === "string" && event.body) {
    try {
      const parsed = JSON.parse(event.body);
      corpo = parsed.mensagem ?? parsed.nome ?? null;
    } catch {
      corpo = event.body;
    }
  }
  const mensagem = query ?? corpo ?? event.mensagem ?? event.nome ?? null;
  const rota = event.rawPath ?? event.requestContext?.http?.path ?? null;
  console.log(JSON.stringify({ mensagem, rota }));
  const resposta = mensagem
    ? { mensagem, consumida: true }
    : { mensagem: null, consumida: false, aviso: "Envie a mensagem no corpo ou na query." };
  if (event.requestContext || event.version === "2.0" || event.body !== undefined || event.queryStringParameters) {
    return {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(resposta),
    };
  }
  return resposta;
};
`;

const DYNAMODB_SOURCE = `const { DynamoDBClient, GetItemCommand } = require("@aws-sdk/client-dynamodb");

const dynamo = new DynamoDBClient({});

exports.handler = async (event) => {
  const tabela = "Usuarios";
  const id = event.id ?? "1";
  try {
    const lido = await dynamo.send(
      new GetItemCommand({
        TableName: tabela,
        Key: { id: { S: id } },
      }),
    );
    if (!lido.Item) {
      return { tabela, id, item: null, aviso: "Grave o item no exemplo de DynamoDB." };
    }
    return {
      tabela,
      id,
      item: { id: lido.Item.id?.S ?? id, nome: lido.Item.nome?.S ?? "" },
    };
  } catch (erro) {
    if (erro.name === "ResourceNotFoundException") {
      return { tabela, id, item: null, aviso: "Crie a tabela Usuarios no exemplo de DynamoDB." };
    }
    throw erro;
  }
};
`;

export const PACKAGES: Record<string, StudyPackage> = {
  [`ola:${PYTHON_RUNTIME}`]: {
    example: "ola",
    runtime: PYTHON_RUNTIME,
    handler: "handler.handler",
    filename: "handler.py",
    zipName: "function.zip",
    folder: null,
    source: PYTHON_SOURCE,
    timeout: 3,
    defaultName: "ola",
  },
  [`ola:${NODE_RUNTIME}`]: {
    example: "ola",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-node.zip",
    folder: null,
    source: NODE_SOURCE,
    timeout: 3,
    defaultName: "ola-node",
  },
  [`s3:${NODE_RUNTIME}`]: {
    example: "s3",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-s3.zip",
    folder: "ler-s3",
    source: S3_SOURCE,
    timeout: 15,
    defaultName: "ler-s3",
  },
  [`sqs:${NODE_RUNTIME}`]: {
    example: "sqs",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-sqs.zip",
    folder: "consumir-sqs",
    source: SQS_SOURCE,
    timeout: 15,
    defaultName: "consumir-sqs",
  },
  [`dynamodb:${NODE_RUNTIME}`]: {
    example: "dynamodb",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-dynamodb.zip",
    folder: "ler-dynamodb",
    source: DYNAMODB_SOURCE,
    timeout: 15,
    defaultName: "ler-dynamodb",
  },
  [`sns:${NODE_RUNTIME}`]: {
    example: "sns",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-sns.zip",
    folder: "consumir-sns",
    source: SNS_SOURCE,
    timeout: 15,
    defaultName: SNS_FUNCTION,
  },
  [`http:${NODE_RUNTIME}`]: {
    example: "http",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-http.zip",
    folder: "ola-http",
    source: HTTP_SOURCE,
    timeout: 15,
    defaultName: HTTP_FUNCTION,
  },
};

const NAME_EXAMPLE: Record<string, ExampleId> = {
  "ler-s3": "s3",
  "consumir-sqs": "sqs",
  "ler-dynamodb": "dynamodb",
  "consumir-sns": "sns",
  "ola-http": "http",
};

export function isExampleId(value: string): value is ExampleId {
  return value === "ola" || value === "s3" || value === "sqs" || value === "dynamodb" || value === "sns" || value === "http";
}

export function exampleOf(name: string, runtime: string, stored?: string): ExampleId {
  if (stored && isExampleId(stored)) return stored;
  if (NAME_EXAMPLE[name]) return NAME_EXAMPLE[name];
  return "ola";
}

export function packageOf(example: ExampleId, runtime: string): StudyPackage | undefined {
  return PACKAGES[`${example}:${runtime}`];
}
