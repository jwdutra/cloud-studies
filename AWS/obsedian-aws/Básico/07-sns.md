# 7. SNS

O SNS publica uma mensagem num tópico e entrega a quem se inscreveu. Quem publica não espera o tratamento. Numa empresa, o pedido confirmado sai num tópico; o estoque, o e-mail e a fila de nota fiscal recebem o mesmo aviso.

O SQS guarda a mensagem até alguém puxar. O SNS empurra. Neste estudo o tópico `pedidos` entrega na fila `pedidos` e chama a função `consumir-sns`.

Pré-requisito: [[inicio|preparação]] feita neste terminal. A fila `pedidos` do exemplo de SQS precisa existir. Rode os comandos da Lambda nesta pasta, `Básico`.

## Checklist

- [ ] Criar o tópico
- [ ] Ler o ARN do tópico
- [ ] Autorizar o tópico a enviar na fila
- [ ] Inscrever a fila no tópico
- [ ] Publicar uma mensagem
- [ ] Ler na fila o aviso que o tópico entregou
- [ ] Criar a função que consome o tópico
- [ ] Autorizar o tópico a chamar a função
- [ ] Inscrever a função no tópico
- [ ] Publicar de novo e ler o log da função
- [ ] Ver o tópico no console

## Comandos

```bash
aws sns create-topic --name pedidos
TOPIC_ARN=$(aws sns list-topics --query "Topics[?ends_with(TopicArn, ':pedidos')].TopicArn" --output text)
echo "$TOPIC_ARN"

QUEUE_URL=$(aws sqs get-queue-url --queue-name pedidos --query QueueUrl --output text)
QUEUE_ARN=$(aws sqs get-queue-attributes --queue-url "$QUEUE_URL" --attribute-names QueueArn --query Attributes.QueueArn --output text)
echo "$QUEUE_ARN"
```

O ARN do tópico tem a forma `arn:aws:sns:us-east-1:000000000000:pedidos`. O da fila tem a forma `arn:aws:sqs:us-east-1:000000000000:pedidos`.

A fila só aceita o envio do tópico depois da policy. `sns.amazonaws.com` é o serviço; `aws:SourceArn` restringe a este tópico.

```bash
aws sqs set-queue-attributes --queue-url "$QUEUE_URL" --attributes "{\"Policy\":\"{\\\"Version\\\":\\\"2012-10-17\\\",\\\"Statement\\\":[{\\\"Effect\\\":\\\"Allow\\\",\\\"Principal\\\":{\\\"Service\\\":\\\"sns.amazonaws.com\\\"},\\\"Action\\\":\\\"sqs:SendMessage\\\",\\\"Resource\\\":\\\"$QUEUE_ARN\\\",\\\"Condition\\\":{\\\"ArnEquals\\\":{\\\"aws:SourceArn\\\":\\\"$TOPIC_ARN\\\"}}}]}\"}"

aws sns subscribe \
  --topic-arn "$TOPIC_ARN" \
  --protocol sqs \
  --notification-endpoint "$QUEUE_ARN"

aws sns publish --topic-arn "$TOPIC_ARN" --message '{"evento":"pedido.criado"}'
aws sqs receive-message --queue-url "$QUEUE_URL"
```

O `Body` da fila traz o envelope do SNS. O texto publicado fica no campo `Message`. `Protocol` `sqs` e `Endpoint` com o ARN da fila confirmam a inscrição.

## Consumo pela Lambda

A Lambda recebe o aviso quando o tópico chama a função. O handler lê `Records`. O texto publicado fica em `Records[0].Sns.Message`.

A função só aceita a chamada depois de `add-permission`. Sem essa permissão, a inscrição Lambda é recusada.

```bash
mkdir -p consumir-sns
cat > consumir-sns/index.js << 'EOF'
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

cd consumir-sns
zip function-sns.zip index.js

aws lambda create-function \
  --function-name consumir-sns \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --timeout 15 \
  --zip-file fileb://function-sns.zip

aws lambda add-permission \
  --function-name consumir-sns \
  --statement-id sns-pedidos \
  --action lambda:InvokeFunction \
  --principal sns.amazonaws.com \
  --source-arn "$TOPIC_ARN"

aws sns subscribe \
  --topic-arn "$TOPIC_ARN" \
  --protocol lambda \
  --notification-endpoint arn:aws:lambda:us-east-1:000000000000:function:consumir-sns

aws sns publish --topic-arn "$TOPIC_ARN" --message '{"evento":"pedido.criado"}'
```

O invoke direto pode mandar `mensagem`. O disparo do tópico chega no envelope `Records`. A leitura do log está em [[09-logs|9. CloudWatch Logs]].

```bash
aws logs filter-log-events \
  --log-group-name /aws/lambda/consumir-sns \
  --filter-pattern mensagem
```

O evento traz a linha com `mensagem` e o ARN do tópico. `Protocol` `lambda` e `Endpoint` com o ARN da função confirmam a inscrição.

```bash
aws sns list-subscriptions-by-topic --topic-arn "$TOPIC_ARN"
```

## Terraform

O mesmo desenho cabe em arquivos `.tf`. A pasta `TERRAFORM`, na raiz do projeto, já declara o tópico `pedidos-terraform`, a função `consumir-sns-terraform` e as inscrições da função e da fila `pedidos-terraform`. O apply está em [[06-terraform|6. Terraform]].

`provider.tf` aponta o SNS e a Lambda para o Floci. `sns.tf` cria o tópico, empacota `consumir-sns.js`, autoriza a chamada e inscreve os dois destinos.

```hcl
resource "aws_sns_topic" "pedidos" {
  name = "pedidos-terraform"
}

resource "aws_lambda_function" "consumir_sns" {
  filename         = data.archive_file.consumir_sns.output_path
  function_name    = "consumir-sns-terraform"
  role             = "arn:aws:iam::000000000000:role/lambda"
  handler          = "index.handler"
  runtime          = "nodejs22.x"
  timeout          = 15
  source_code_hash = data.archive_file.consumir_sns.output_base64sha256
}

resource "aws_lambda_permission" "sns" {
  statement_id  = "sns-pedidos-terraform"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.consumir_sns.function_name
  principal     = "sns.amazonaws.com"
  source_arn    = aws_sns_topic.pedidos.arn
}

resource "aws_sns_topic_subscription" "lambda" {
  topic_arn = aws_sns_topic.pedidos.arn
  protocol  = "lambda"
  endpoint  = aws_lambda_function.consumir_sns.arn
}
```

A fila só entra depois da policy, como no comando da CLI. `aws_sqs_queue_policy` grava essa policy; `aws_sns_topic_subscription` com `protocol = "sqs"` faz a inscrição.

```bash
./start-terraform.sh start
./start-terraform.sh init
./start-terraform.sh apply
```

Depois do apply, publique no tópico do Terraform e leia o log da função:

```bash
TOPIC_ARN=$(aws sns list-topics --query "Topics[?contains(TopicArn, ':pedidos-terraform')].TopicArn" --output text)
aws sns publish --topic-arn "$TOPIC_ARN" --message '{"evento":"pedido.criado"}'
aws logs filter-log-events \
  --log-group-name /aws/lambda/consumir-sns-terraform \
  --filter-pattern mensagem
```

## Referência

Estes são os comandos de uso diário do `aws sns`. E-mail, SMS e filtro de inscrição ficam de fora.

### aws sns create-topic

Cria o tópico e devolve o ARN.

```bash
aws sns create-topic --name pedidos
```

### aws sns list-topics

Lista os tópicos.

```bash
aws sns list-topics
```

### aws sns get-topic-attributes

Mostra o ARN e a contagem de inscrições.

```bash
aws sns get-topic-attributes --topic-arn "$TOPIC_ARN"
```

### aws sns subscribe

Inscreve um destino no tópico. Com `sqs`, o endpoint é o ARN da fila. Com `lambda`, o endpoint é o ARN da função.

```bash
aws sns subscribe \
  --topic-arn "$TOPIC_ARN" \
  --protocol sqs \
  --notification-endpoint "$QUEUE_ARN"

aws sns subscribe \
  --topic-arn "$TOPIC_ARN" \
  --protocol lambda \
  --notification-endpoint arn:aws:lambda:us-east-1:000000000000:function:consumir-sns
```

### aws sns list-subscriptions-by-topic

Lista as inscrições de um tópico.

```bash
aws sns list-subscriptions-by-topic --topic-arn "$TOPIC_ARN"
```

### aws sns publish

Publica o texto. Cada inscrição recebe uma cópia.

```bash
aws sns publish --topic-arn "$TOPIC_ARN" --message '{"evento":"pedido.criado"}'
```

### aws sns unsubscribe

Remove a inscrição. O ARN sai do `list-subscriptions-by-topic`.

```bash
aws sns unsubscribe --subscription-arn "COLE_O_SUBSCRIPTION_ARN"
```

### aws sns delete-topic

Apaga o tópico e as inscrições dele.

```bash
aws sns delete-topic --topic-arn "$TOPIC_ARN"
```
