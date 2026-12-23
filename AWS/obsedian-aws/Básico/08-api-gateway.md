# 8. API Gateway

O API Gateway recebe o pedido HTTP e entrega o evento à Lambda. A aplicação chama uma URL; a função não precisa de `invoke`. Numa empresa, o site faz `POST /pedidos` e o gateway aciona a função que consome a mensagem.

Neste estudo a API é HTTP, o tipo mais curto do API Gateway. O `--target` cria a rota, a integração com a Lambda e a publicação. A função `ola-http` lê a mensagem no corpo ou na query e registra o consumo no log.

Pré-requisito: [[inicio|preparação]] feita neste terminal. Rode os comandos da Lambda nesta pasta, `Básico`.

## Checklist

- [ ] Criar a função que consome a mensagem HTTP
- [ ] Criar a API apontando para a função
- [ ] Guardar o id da API
- [ ] Autorizar o API Gateway a chamar a função
- [ ] Enviar a mensagem na URL local
- [ ] Ler o consumo no log da função
- [ ] Ver a API no console

## Comandos

A função `ola` espera `event.nome`. O gateway entrega outro formato: a query fica em `queryStringParameters` e o corpo fica em `body`, como texto. O handler lê `mensagem` nesses dois lugares e escreve o consumo no log.

```bash
mkdir -p ola-http
cat > ola-http/index.js << 'EOF'
exports.handler = async (event) => {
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
EOF

cd ola-http
zip function-http.zip index.js

aws lambda create-function \
  --function-name ola-http \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --timeout 15 \
  --zip-file fileb://function-http.zip
```

```bash
aws apigatewayv2 create-api \
  --name ola-http \
  --protocol-type HTTP \
  --target arn:aws:lambda:us-east-1:000000000000:function:ola-http

API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='ola-http'].ApiId" --output text)
echo "$API_ID"

aws lambda add-permission \
  --function-name ola-http \
  --statement-id apigw-ola-http \
  --action lambda:InvokeFunction \
  --principal apigateway.amazonaws.com \
  --source-arn "arn:aws:execute-api:us-east-1:000000000000:${API_ID}/*/*"
```

`create-api` devolve `ApiEndpoint` no formato da AWS, `https://ID.execute-api.us-east-1.amazonaws.com`. No Floci a chamada local usa o id nesse endereço:

```bash
curl "http://$API_ID.execute-api.localhost.floci.io:4566/?mensagem=pedido.criado"
curl -X POST "http://$API_ID.execute-api.localhost.floci.io:4566/" \
  -H 'content-type: application/json' \
  -d '{"mensagem":"pedido.criado"}'
```

A resposta esperada é `{"mensagem":"pedido.criado","consumida":true}`. Sem `mensagem`, a função devolve `consumida: false`.

A leitura do log está em [[09-logs|9. CloudWatch Logs]].

```bash
aws logs filter-log-events \
  --log-group-name /aws/lambda/ola-http \
  --filter-pattern mensagem
```

O evento traz a linha com `mensagem` e a rota. `AWS_PROXY` e o ARN da função confirmam a integração.

```bash
aws apigatewayv2 get-integrations --api-id "$API_ID"
```

## Terraform

O mesmo desenho cabe em arquivos `.tf`. A pasta `TERRAFORM`, na raiz do projeto, já declara a API `ola-http-terraform` e a função `ola-http-terraform`. O apply está em [[06-terraform|6. Terraform]].

`provider.tf` aponta o API Gateway e a Lambda para o Floci. `api-gateway.tf` empacota `ola-http.js`, cria a função, cria a HTTP API com `target` e autoriza a chamada.

```hcl
resource "aws_lambda_function" "ola_http" {
  filename         = data.archive_file.ola_http.output_path
  function_name    = "ola-http-terraform"
  role             = "arn:aws:iam::000000000000:role/lambda"
  handler          = "index.handler"
  runtime          = "nodejs22.x"
  timeout          = 15
  source_code_hash = data.archive_file.ola_http.output_base64sha256
}

resource "aws_apigatewayv2_api" "ola_http" {
  name          = "ola-http-terraform"
  protocol_type = "HTTP"
  target        = aws_lambda_function.ola_http.arn
}

resource "aws_lambda_permission" "apigw" {
  statement_id  = "apigw-ola-http-terraform"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.ola_http.function_name
  principal     = "apigateway.amazonaws.com"
  source_arn    = "${aws_apigatewayv2_api.ola_http.execution_arn}/*/*"
}
```

O `target` faz o mesmo papel do `--target` da CLI: integração, rota padrão e estágio. O handler lê `body` e `queryStringParameters`.

```bash
./start-terraform.sh start
./start-terraform.sh init
./start-terraform.sh apply
```

Depois do apply, envie a mensagem na API do Terraform e leia o log da função:

```bash
API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='ola-http-terraform'].ApiId" --output text)
curl -X POST "http://$API_ID.execute-api.localhost.floci.io:4566/" \
  -H 'content-type: application/json' \
  -d '{"mensagem":"pedido.criado"}'
aws logs filter-log-events \
  --log-group-name /aws/lambda/ola-http-terraform \
  --filter-pattern mensagem
```

## Referência

Estes são os comandos de uso diário do HTTP API. A API REST, com recurso, método e estágio, fica de fora.

### aws apigatewayv2 create-api

Cria a HTTP API. Com `--target`, a rota padrão chama a Lambda.

```bash
aws apigatewayv2 create-api \
  --name ola-http \
  --protocol-type HTTP \
  --target arn:aws:lambda:us-east-1:000000000000:function:ola-http
```

### aws apigatewayv2 get-apis

Lista as APIs, com id, nome e endpoint.

```bash
aws apigatewayv2 get-apis
```

### aws apigatewayv2 get-api

Mostra uma API pelo id.

```bash
aws apigatewayv2 get-api --api-id "$API_ID"
```

### aws apigatewayv2 get-integrations

Mostra a integração da API. `AWS_PROXY` e o ARN da função confirmam o destino.

```bash
aws apigatewayv2 get-integrations --api-id "$API_ID"
```

### aws apigatewayv2 delete-api

Apaga a API.

```bash
aws apigatewayv2 delete-api --api-id "$API_ID"
```
