# 9. CloudWatch Logs

O CloudWatch Logs guarda o que a função escreve. O grupo tem o nome da função; o stream é uma execução do ambiente. Numa empresa, o erro da Lambda aparece aqui depois que o invoke já devolveu a falha.

O serviço na CLI é `logs`. O grupo da função `ola` é `/aws/lambda/ola`.

Pré-requisito: [[inicio|preparação]] feita neste terminal.

## Checklist

- [ ] Criar a função que escreve uma linha
- [ ] Invocar a função
- [ ] Listar o grupo de log
- [ ] Achar o stream mais recente
- [ ] Ler os eventos
- [ ] Ver o grupo no console

## Comandos

A função `ola` devolve a saudação e não escreve log. Neste exemplo o handler registra o nome recebido.

```bash
mkdir -p lambda-log
cat > lambda-log/index.js << 'EOF'
exports.handler = async (event) => {
  const nome = event.nome ?? "mundo";
  console.log(`ola, ${nome}`);
  return { mensagem: `ola, ${nome}` };
};
EOF

cd lambda-log
zip function-log.zip index.js

aws lambda create-function \
  --function-name registrar \
  --runtime nodejs22.x \
  --handler index.handler \
  --role arn:aws:iam::000000000000:role/lambda \
  --zip-file fileb://function-log.zip

aws lambda invoke \
  --function-name registrar \
  --payload '{"nome":"floci"}' \
  --cli-binary-format raw-in-base64-out \
  response.json

cat response.json
```

```bash
aws logs describe-log-groups --log-group-name-prefix /aws/lambda/registrar

STREAM=$(aws logs describe-log-streams \
  --log-group-name /aws/lambda/registrar \
  --order-by LastEventTime \
  --descending \
  --query 'logStreams[0].logStreamName' \
  --output text)
echo "$STREAM"

aws logs get-log-events \
  --log-group-name /aws/lambda/registrar \
  --log-stream-name "$STREAM"
```

O evento traz a linha `ola, floci`. `--order-by LastEventTime --descending` coloca o stream da invoke mais recente no topo.

## Referência

Estes são os comandos de uso diário do `aws logs` para ler a Lambda. Métrica, alarme e filtro de assinatura ficam de fora.

### aws logs describe-log-groups

Lista os grupos. `--log-group-name-prefix` restringe pelo começo do nome.

```bash
aws logs describe-log-groups
aws logs describe-log-groups --log-group-name-prefix /aws/lambda/registrar
```

### aws logs describe-log-streams

Lista os streams de um grupo.

```bash
aws logs describe-log-streams --log-group-name /aws/lambda/registrar
aws logs describe-log-streams \
  --log-group-name /aws/lambda/registrar \
  --order-by LastEventTime \
  --descending
```

### aws logs get-log-events

Lê os eventos de um stream.

```bash
aws logs get-log-events \
  --log-group-name /aws/lambda/registrar \
  --log-stream-name "$STREAM"
```

### aws logs filter-log-events

Procura um texto no grupo, sem escolher o stream.

```bash
aws logs filter-log-events \
  --log-group-name /aws/lambda/registrar \
  --filter-pattern ola
```

### aws logs delete-log-group

Apaga o grupo e os streams.

```bash
aws logs delete-log-group --log-group-name /aws/lambda/registrar
```
