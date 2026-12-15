# 2. SQS

O SQS é uma fila de mensagens. Quem produz envia o texto e segue em frente; quem consome lê quando puder e apaga depois de tratar. A mensagem espera na fila se o consumidor estiver ocupado. Numa empresa, a loja publica o pedido e o estoque processa um por vez, no próprio ritmo.

`QUEUE_URL` é o endereço da fila nos comandos abaixo.

Pré-requisito: [[inicio|preparação]] feita neste terminal.

## Checklist

- [ ] Criar a fila
- [ ] Guardar a URL da fila
- [ ] Enviar uma mensagem
- [ ] Receber a mensagem
- [ ] Apagar a mensagem usando o `ReceiptHandle`
- [ ] Apagar a fila
- [ ] Ver a fila no console

## Comandos

```bash
aws sqs create-queue --queue-name pedidos
QUEUE_URL=$(aws sqs get-queue-url --queue-name pedidos --query QueueUrl --output text)
echo "$QUEUE_URL"
aws sqs send-message --queue-url "$QUEUE_URL" --message-body '{"evento":"pedido.criado"}'
aws sqs receive-message --queue-url "$QUEUE_URL"
```

A resposta do receive traz `ReceiptHandle`. Copie esse valor para apagar a mensagem:

```bash
aws sqs delete-message --queue-url "$QUEUE_URL" --receipt-handle "COLE_O_RECEIPT_HANDLE"
aws sqs delete-queue --queue-url "$QUEUE_URL"
```

`ReceiptHandle` não é o corpo da mensagem. É o comprovante de que esta leitura pode apagá-la. Enquanto a mensagem não é apagada, ela volta a ficar visível depois do visibility timeout.

## Referência

Estes são os comandos de uso diário do `aws sqs`. Os demais cobrem lote, tags e fila de mensagens mortas.

### aws sqs create-queue

Cria uma fila e devolve a URL dela.

```bash
aws sqs create-queue --queue-name pedidos
```

### aws sqs list-queues

Lista as filas. `--queue-name-prefix` filtra pelo começo do nome.

```bash
aws sqs list-queues
aws sqs list-queues --queue-name-prefix pedidos
```

### aws sqs get-queue-url

Devolve só a URL de uma fila que já existe.

```bash
aws sqs get-queue-url --queue-name pedidos --query QueueUrl --output text
```

### aws sqs get-queue-attributes

Lê atributos da fila, como o tempo em que a mensagem fica invisível depois de recebida.

```bash
aws sqs get-queue-attributes --queue-url "$QUEUE_URL" --attribute-names All
```

### aws sqs send-message

Envia uma mensagem. O corpo é texto.

```bash
aws sqs send-message --queue-url "$QUEUE_URL" --message-body '{"evento":"pedido.criado"}'
```

### aws sqs receive-message

Lê mensagens e devolve o `ReceiptHandle` de cada uma. Elas ficam invisíveis até o visibility timeout.

```bash
aws sqs receive-message --queue-url "$QUEUE_URL"
```

### aws sqs delete-message

Apaga a mensagem lida. Sem este comando, ela volta para a fila.

```bash
aws sqs delete-message --queue-url "$QUEUE_URL" --receipt-handle "COLE_O_RECEIPT_HANDLE"
```

### aws sqs purge-queue

Apaga todas as mensagens da fila e mantém a fila.

```bash
aws sqs purge-queue --queue-url "$QUEUE_URL"
```

### aws sqs delete-queue

Apaga a fila e as mensagens que ainda estavam nela.

```bash
aws sqs delete-queue --queue-url "$QUEUE_URL"
```
