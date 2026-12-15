# 3. DynamoDB

O DynamoDB é um banco de itens. Cada item é um conjunto de atributos encontrado pela chave, neste estudo o `id`. A leitura pede essa chave e devolve o item, sem percorrer a tabela. Numa empresa, guarda o carrinho, a sessão do usuário e o cadastro que a aplicação consulta o tempo todo por um identificador.

Pré-requisito: [[inicio|preparação]] feita neste terminal.

## Checklist

- [ ] Criar a tabela
- [ ] Gravar um item
- [ ] Ler o item pela chave
- [ ] Listar os itens
- [ ] Apagar o item
- [ ] Apagar a tabela
- [ ] Ver a tabela no console

## Comandos

```bash
aws dynamodb create-table \
  --table-name Usuarios \
  --attribute-definitions AttributeName=id,AttributeType=S \
  --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST

aws dynamodb put-item \
  --table-name Usuarios \
  --item '{"id":{"S":"1"},"nome":{"S":"Ana"}}'

aws dynamodb get-item \
  --table-name Usuarios \
  --key '{"id":{"S":"1"}}'

aws dynamodb scan --table-name Usuarios

aws dynamodb delete-item \
  --table-name Usuarios \
  --key '{"id":{"S":"1"}}'

aws dynamodb delete-table --table-name Usuarios
```

No item, `S` significa string. `PAY_PER_REQUEST` evita escolher capacidade de leitura e escrita neste exercício.

## Referência

Estes são os comandos de uso diário do `aws dynamodb`. Backup, tabela global e stream ficam de fora.

### aws dynamodb list-tables

Lista os nomes das tabelas.

```bash
aws dynamodb list-tables
```

### aws dynamodb create-table

Cria a tabela. `HASH` é a chave de partição. `S` é string.

```bash
aws dynamodb create-table \
  --table-name Usuarios \
  --attribute-definitions AttributeName=id,AttributeType=S \
  --key-schema AttributeName=id,KeyType=HASH \
  --billing-mode PAY_PER_REQUEST
```

### aws dynamodb describe-table

Mostra o estado da tabela, a chave e a contagem aproximada de itens.

```bash
aws dynamodb describe-table --table-name Usuarios
```

### aws dynamodb put-item

Grava um item. Se a chave já existe, o item inteiro é substituído.

```bash
aws dynamodb put-item \
  --table-name Usuarios \
  --item '{"id":{"S":"1"},"nome":{"S":"Ana"}}'
```

### aws dynamodb get-item

Lê um item pela chave.

```bash
aws dynamodb get-item \
  --table-name Usuarios \
  --key '{"id":{"S":"1"}}'
```

### aws dynamodb update-item

Altera atributos sem substituir o item inteiro.

```bash
aws dynamodb update-item \
  --table-name Usuarios \
  --key '{"id":{"S":"1"}}' \
  --update-expression "SET nome = :nome" \
  --expression-attribute-values '{":nome":{"S":"Ana"}}'
```

### aws dynamodb query

Busca pela chave de partição. Não percorre a tabela toda.

```bash
aws dynamodb query \
  --table-name Usuarios \
  --key-condition-expression "id = :id" \
  --expression-attribute-values '{":id":{"S":"1"}}'
```

### aws dynamodb scan

Lê todos os itens. Serve para uma tabela pequena de estudo.

```bash
aws dynamodb scan --table-name Usuarios
```

### aws dynamodb delete-item

Apaga um item pela chave.

```bash
aws dynamodb delete-item \
  --table-name Usuarios \
  --key '{"id":{"S":"1"}}'
```

### aws dynamodb delete-table

Apaga a tabela e os itens.

```bash
aws dynamodb delete-table --table-name Usuarios
```
