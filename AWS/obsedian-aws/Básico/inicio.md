# Preparação

O Floci é um emulador da AWS que roda nesta máquina. O script sobe o container e o `eval` aponta a AWS CLI para ele, com uma chave fictícia. Numa empresa, o time desenvolve e testa o sistema nesse ambiente local antes de repetir os mesmos comandos na conta real.

## Checklist

- [x] Instalar o Floci
- [x] Subir o emulador AWS
- [x] Abrir o console
- [x] Instalar a AWS CLI
- [x] Aplicar o ambiente no terminal
- [x] Confirmar a identidade

## Comandos

```bash
brew install floci-io/floci/floci
```

```bash
./start-aws.sh start
```

O `start` pede para iniciar. O script cria `AWS/data` se precisar e sobe o container na porta 4566. O estado fica nessa pasta.

Console: http://localhost:4500/console/aws

```bash
brew install awscli
```

```bash
eval "$(floci env)"
aws sts get-caller-identity
```

`floci env` só imprime as variáveis. O `eval` aplica neste terminal:

- `AWS_ENDPOINT_URL` aponta para `http://localhost.floci.io:4566`
- `AWS_ACCESS_KEY_ID` e `AWS_SECRET_ACCESS_KEY` ficam `test`
- `AWS_DEFAULT_REGION` fica `us-east-1`

Sem o `eval`, a AWS CLI tenta a conta real.

`aws sts get-caller-identity` pergunta quem está autenticado. Não cria recurso. A conta `000000000000` e o ARN `arn:aws:iam::000000000000:root` confirmam que o comando chegou no Floci.

## Referência

Estes são os comandos de uso diário para abrir e conferir a sessão.

### ./start-aws.sh start

Sobe o emulador AWS e grava o estado em `AWS/data`.

```bash
./start-aws.sh start
```

### ./start-aws.sh stop

Para o container do emulador. Os arquivos em `AWS/data` permanecem.

```bash
./start-aws.sh stop
```

### eval "$(floci env)"

Aplica neste terminal o endpoint, a região e a chave `test`.

```bash
eval "$(floci env)"
```

### floci aws status

Mostra se o container está no ar e em qual porta.

```bash
floci aws status
```

### aws sts get-caller-identity

Devolve a conta e o ARN desta sessão. A conta `000000000000` confirma que a CLI falou com o Floci.

```bash
aws sts get-caller-identity
```
