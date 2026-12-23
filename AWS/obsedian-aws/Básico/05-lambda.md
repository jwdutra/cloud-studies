# 5. Lambda

A Lambda executa uma função quando um evento chega e encerra quando a resposta sai. O handler é o ponto de entrada do código; o invoke entrega o evento e devolve o resultado. Numa empresa, a função gera o PDF da nota quando o pedido é criado e reduz a foto quando ela entra no bucket.

Rode os comandos nesta pasta, `Básico`, para o zip ficar junto desta sequência.

Pré-requisito: [[inicio|preparação]] feita neste terminal.

## Checklist

- [ ] Escrever o handler
- [ ] Empacotar o zip
- [ ] Criar a função
- [ ] Invocar a função
- [ ] Ler a resposta
- [ ] Ver a função no console
- [ ] Ligar o bucket para chamar a função quando um objeto entra
- [ ] Ligar a fila para chamar a função quando uma mensagem chega
- [ ] Ligar o tópico para chamar a função quando uma mensagem é publicada
- [ ] Ligar a HTTP API para chamar a função quando a mensagem chega
- [ ] Confirmar o disparo no log da função

## Comandos

```bash
mkdir -p lambda
cat > lambda/handler.py << 'EOF'
def handler(event, context):
    nome = event.get("nome", "mundo")
    return {"mensagem": f"ola, {nome}"}
EOF

cd lambda
zip function.zip handler.py

aws lambda create-function \
  --function-name ola \
  --runtime python3.12 \
  --handler handler.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --zip-file fileb://function.zip

aws lambda invoke \
  --function-name ola \
  --payload '{"nome":"floci"}' \
  --cli-binary-format raw-in-base64-out \
  response.json

cat response.json
```

`handler.handler` significa o arquivo `handler.py` e a função `handler`. O papel no ARN é um identificador local; o Floci não exige a role de uma conta real. `--cli-binary-format raw-in-base64-out` manda o JSON do payload como texto.

## Node.js

O mesmo exemplo em Node.js usa `index.js`, o runtime `nodejs22.x` e o handler `index.handler`.

```bash
mkdir -p lambda-node
cat > lambda-node/index.js << 'EOF'
exports.handler = async (event) => {
  const nome = event.nome ?? "mundo";
  return { mensagem: `ola, ${nome}` };
};
EOF

cd lambda-node
zip function-node.zip index.js

aws lambda create-function \
  --function-name ola-node \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --zip-file fileb://function-node.zip

aws lambda invoke \
  --function-name ola-node \
  --payload '{"nome":"floci"}' \
  --cli-binary-format raw-in-base64-out \
  response.json

cat response.json
```

`index.handler` significa o arquivo `index.js` e o `exports.handler`. No painel, a escolha **Node.js** cria `ola-node` com este código.

## S3, SQS e DynamoDB

O runtime `nodejs22.x` já traz o AWS SDK. O zip continua só com `index.js`. No Floci, a função recebe `AWS_ENDPOINT_URL` e a chave da role, então o cliente aponta para o emulador. No S3, `forcePathStyle: true` pede o bucket no caminho da URL.

Estas funções usam os recursos dos exemplos anteriores: o objeto `ola.txt` no bucket `estudos-bucket`, a fila `pedidos`, o item `1` da tabela `Usuarios` e o tópico `pedidos`. Crie esses recursos antes de invocar.

### Ler o S3

```bash
mkdir -p lambda-s3
cat > lambda-s3/index.js << 'EOF'
const { S3Client, GetObjectCommand } = require("@aws-sdk/client-s3");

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
EOF

cd lambda-s3
zip function-s3.zip index.js

aws lambda create-function \
  --function-name ler-s3 \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --timeout 15 \
  --zip-file fileb://function-s3.zip

aws lambda invoke \
  --function-name ler-s3 \
  --payload '{"chave":"ola.txt"}' \
  --cli-binary-format raw-in-base64-out \
  response.json

cat response.json
```

### Consumir o SQS

A função lê uma mensagem da fila `pedidos` e apaga com o `ReceiptHandle`. Envie a mensagem no exemplo de SQS antes de invocar.

`get-queue-url` devolve `http://localhost:4566/000000000000/pedidos`. Dentro da função, `localhost` é o container. O handler troca o host pelo `AWS_ENDPOINT_URL` que o runtime recebeu, `http://localhost.floci.io:4566`.

```bash
mkdir -p lambda-sqs
cat > lambda-sqs/index.js << 'EOF'
const {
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
EOF

cd lambda-sqs
zip function-sqs.zip index.js

aws lambda create-function \
  --function-name consumir-sqs \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --timeout 15 \
  --zip-file fileb://function-sqs.zip

aws lambda invoke \
  --function-name consumir-sqs \
  --payload '{}' \
  --cli-binary-format raw-in-base64-out \
  response.json

cat response.json
```

### Ler o DynamoDB

```bash
mkdir -p lambda-dynamodb
cat > lambda-dynamodb/index.js << 'EOF'
const { DynamoDBClient, GetItemCommand } = require("@aws-sdk/client-dynamodb");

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
EOF

cd lambda-dynamodb
zip function-dynamodb.zip index.js

aws lambda create-function \
  --function-name ler-dynamodb \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --timeout 15 \
  --zip-file fileb://function-dynamodb.zip

aws lambda invoke \
  --function-name ler-dynamodb \
  --payload '{"id":"1"}' \
  --cli-binary-format raw-in-base64-out \
  response.json

cat response.json
```

No painel, **Node.js** abre estes três exemplos junto com o cumprimento.

## Disparo

Até aqui a função só roda com `invoke`. O disparo faz o serviço chamar a função sozinho: o objeto novo no bucket e a mensagem nova na fila. O handler recebe `Records`, a lista do que chegou.

Crie o bucket `estudos-bucket` e a fila `pedidos` antes. A função escreve o evento no log. A leitura desse log está em [[09-logs|9. CloudWatch Logs]].

### Objeto no S3

O S3 só chama a função depois de `add-permission`. Sem essa permissão, a notificação do bucket é recusada.

```bash
mkdir -p lambda-disparo-s3
cat > lambda-disparo-s3/index.js << 'EOF'
exports.handler = async (event) => {
  const chave = event.Records?.[0]?.s3?.object?.key ?? null;
  console.log(JSON.stringify({ chave, evento: event.Records?.[0]?.eventName ?? null }));
  return { chave };
};
EOF

cd lambda-disparo-s3
zip function-disparo-s3.zip index.js

aws lambda create-function \
  --function-name disparo-s3 \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --timeout 15 \
  --zip-file fileb://function-disparo-s3.zip

aws lambda add-permission \
  --function-name disparo-s3 \
  --statement-id s3invoke \
  --action lambda:InvokeFunction \
  --principal s3.amazonaws.com \
  --source-arn arn:aws:s3:::estudos-bucket

aws s3api put-bucket-notification-configuration \
  --bucket estudos-bucket \
  --notification-configuration '{"LambdaFunctionConfigurations":[{"LambdaFunctionArn":"arn:aws:lambda:us-east-1:000000000000:function:disparo-s3","Events":["s3:ObjectCreated:*"]}]}'

echo "ola floci" | aws s3 cp - s3://estudos-bucket/disparo.txt
```

`s3:ObjectCreated:*` cobre o `Put` deste exemplo. A chave chega em `Records[0].s3.object.key`.

### Mensagem no SQS

O mapeamento faz a Lambda ler a fila. Quando a função termina bem, a mensagem sai da fila.

```bash
mkdir -p lambda-disparo-sqs
cat > lambda-disparo-sqs/index.js << 'EOF'
exports.handler = async (event) => {
  const corpo = event.Records?.[0]?.body ?? null;
  console.log(JSON.stringify({ corpo, quantidade: event.Records?.length ?? 0 }));
  return { corpo };
};
EOF

cd lambda-disparo-sqs
zip function-disparo-sqs.zip index.js

aws lambda create-function \
  --function-name disparo-sqs \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --timeout 15 \
  --zip-file fileb://function-disparo-sqs.zip

aws lambda create-event-source-mapping \
  --function-name disparo-sqs \
  --event-source-arn arn:aws:sqs:us-east-1:000000000000:pedidos \
  --batch-size 1

QUEUE_URL=$(aws sqs get-queue-url --queue-name pedidos --query QueueUrl --output text)
aws sqs send-message --queue-url "$QUEUE_URL" --message-body '{"evento":"pedido.criado"}'
```

`--batch-size 1` entrega uma mensagem por invoke. O texto chega em `Records[0].body`.

### Aviso no SNS

O tópico chama a função inscrita. O texto publicado chega em `Records[0].Sns.Message`. A sequência completa está em [[07-sns|7. SNS]].

```bash
mkdir -p lambda-disparo-sns
cat > lambda-disparo-sns/index.js << 'EOF'
exports.handler = async (event) => {
  const aviso = event.Records?.[0]?.Sns;
  const mensagem = aviso?.Message ?? event.mensagem ?? null;
  const topico = aviso?.TopicArn ?? null;
  console.log(JSON.stringify({ mensagem, topico, quantidade: event.Records?.length ?? 0 }));
  if (!mensagem) {
    return { mensagem: null, topico, aviso: "Publique no tópico pedidos." };
  }
  return { mensagem, topico };
};
EOF

cd lambda-disparo-sns
zip function-disparo-sns.zip index.js

aws lambda create-function \
  --function-name consumir-sns \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --timeout 15 \
  --zip-file fileb://function-disparo-sns.zip
```

A inscrição, a permissão e a publicação estão no exemplo de SNS. Sem `add-permission`, o tópico não chama a função.

### Mensagem no API Gateway

A HTTP API chama a função `ola-http`. O handler lê `body` e `queryStringParameters`. A sequência completa está em [[08-api-gateway|8. API Gateway]].

```bash
aws apigatewayv2 create-api \
  --name ola-http \
  --protocol-type HTTP \
  --target arn:aws:lambda:us-east-1:000000000000:function:ola-http
```

O `--target` cria a rota, a integração e a publicação. A URL local usa o id da API em `execute-api.localhost.floci.io`.

## Referência

Estes são os comandos de uso diário do `aws lambda`. Alias, camada e concorrência provisionada ficam de fora.

### aws lambda list-functions

Lista as funções.

```bash
aws lambda list-functions
```

### aws lambda get-function

Mostra a configuração da função e o endereço do código.

```bash
aws lambda get-function --function-name ola
```

### aws lambda create-function

Publica a função a partir de um zip. `handler.handler` é arquivo e função de entrada.

```bash
aws lambda create-function \
  --function-name ola \
  --runtime python3.12 \
  --handler handler.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --zip-file fileb://function.zip
```

### aws lambda update-function-code

Troca o código da função que já existe.

```bash
aws lambda update-function-code \
  --function-name ola \
  --zip-file fileb://function.zip
```

### aws lambda update-function-configuration

Altera timeout, memória ou handler sem reenviar o zip.

```bash
aws lambda update-function-configuration --function-name ola --timeout 10
```

### aws lambda invoke

Executa a função e grava a resposta num arquivo. O payload vai como JSON.

```bash
aws lambda invoke \
  --function-name ola \
  --payload '{"nome":"floci"}' \
  --cli-binary-format raw-in-base64-out \
  response.json
```

### aws lambda delete-function

Apaga a função.

```bash
aws lambda delete-function --function-name ola
```

### aws lambda add-permission

Autoriza um serviço a chamar a função. O S3 usa `s3.amazonaws.com` e o ARN do bucket.

```bash
aws lambda add-permission \
  --function-name disparo-s3 \
  --statement-id s3invoke \
  --action lambda:InvokeFunction \
  --principal s3.amazonaws.com \
  --source-arn arn:aws:s3:::estudos-bucket
```

### aws lambda create-event-source-mapping

Liga a fila à função. A Lambda passa a ler as mensagens.

```bash
aws lambda create-event-source-mapping \
  --function-name disparo-sqs \
  --event-source-arn arn:aws:sqs:us-east-1:000000000000:pedidos \
  --batch-size 1
```

### aws lambda list-event-source-mappings

Lista os mapeamentos. `--function-name` restringe a uma função.

```bash
aws lambda list-event-source-mappings
aws lambda list-event-source-mappings --function-name disparo-sqs
```

### aws lambda delete-event-source-mapping

Desliga o mapeamento. O `UUID` sai do `list-event-source-mappings`.

```bash
aws lambda delete-event-source-mapping --uuid COLE_O_UUID
```
