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
