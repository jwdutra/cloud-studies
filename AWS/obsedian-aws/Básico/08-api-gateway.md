# 8. API Gateway

O API Gateway recebe o pedido HTTP e entrega o evento à Lambda. A aplicação chama uma URL; a função não precisa de `invoke`. Numa empresa, o site faz `POST /pedidos` e o gateway aciona a função que grava o pedido.

Neste estudo a API é HTTP, o tipo mais curto do API Gateway. O `--target` cria a rota, a integração com a Lambda e a publicação.

Pré-requisito: [[inicio|preparação]] feita neste terminal.

## Checklist

- [ ] Criar a função que lê o pedido HTTP
- [ ] Criar a API apontando para a função
- [ ] Guardar o id da API
- [ ] Chamar a URL local
- [ ] Ver a API no console

## Comandos

A função `ola` espera `event.nome`. O gateway entrega outro formato: a query fica em `queryStringParameters` e o corpo fica em `body`, como texto.

```bash
mkdir -p lambda-http
cat > lambda-http/index.js << 'EOF'
exports.handler = async (event) => {
  const query = event.queryStringParameters?.nome;
  let corpo;
  if (event.body) {
    try {
      corpo = JSON.parse(event.body).nome;
    } catch {
      corpo = undefined;
    }
  }
  const nome = query ?? corpo ?? "mundo";
  return {
    statusCode: 200,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ mensagem: `ola, ${nome}` }),
  };
};
EOF

cd lambda-http
zip function-http.zip index.js

aws lambda create-function \
  --function-name ola-http \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --zip-file fileb://function-http.zip
```

```bash
aws apigatewayv2 create-api \
  --name ola-http \
  --protocol-type HTTP \
  --target arn:aws:lambda:us-east-1:000000000000:function:ola-http

API_ID=$(aws apigatewayv2 get-apis --query "Items[?Name=='ola-http'].ApiId" --output text)
echo "$API_ID"
```

`create-api` devolve `ApiEndpoint` no formato da AWS, `https://ID.execute-api.us-east-1.amazonaws.com`. No Floci a chamada local usa o id nesse endereço:

```bash
curl "http://$API_ID.execute-api.localhost.floci.io:4566/?nome=floci"
curl -X POST "http://$API_ID.execute-api.localhost.floci.io:4566/" \
  -H 'content-type: application/json' \
  -d '{"nome":"floci"}'
```

A resposta esperada é `{"mensagem":"ola, floci"}`. Sem `nome`, a função devolve `ola, mundo`.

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

### aws apigatewayv2 delete-api

Apaga a API.

```bash
aws apigatewayv2 delete-api --api-id "$API_ID"
```
