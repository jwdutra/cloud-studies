# CLOUD STUDIES

Ambiente local para estudar AWS, Azure, GCP e OCI. O [Floci](https://floci.io) emula as quatro nuvens nesta máquina. O painel mostra o estado de cada uma e os exemplos de serviço. Cada nuvem tem um microserviço que chama o destino com o SDK oficial, do mesmo modo que uma aplicação chamaria a nuvem.

O navegador fala só com esses microserviços. Eles é que falam com o emulador, ou com um endereço de nuvem gravado no painel.

## Objetivo

- Praticar serviços e comandos de nuvem sem depender de uma conta real.
- Ver a mesma operação no painel, no Swagger e na linha de comando.
- Guardar o estado do emulador nesta máquina e retomar o estudo depois.
- Apontar um microserviço para um endereço externo quando o exercício for na nuvem de verdade.

O projeto vai sendo completado com o tempo, à medida que os estudos avançam. O caderno, a lista de serviços e os exemplos do painel crescem juntos: o que já foi estudado entra na aplicação, e o próximo assunto entra quando o estudo chega nele.

## O painel

As telas abaixo são o estado atual. A AWS está no ar, com S3, SQS, SNS, API Gateway, DynamoDB, IAM e Lambda em **Com exemplo**. Azure, GCP e OCI aparecem no dashboard e passam a **No ar** quando o emulador e o microserviço da nuvem estão ligados.

### Nuvens

Cada card é o microserviço da nuvem. O destino é o Floci local ou o endereço gravado no painel.

![Painel das quatro nuvens, com a AWS no ar](docs/imagens/nuvens.png)

### AWS

O dashboard lista os serviços do emulador. Os que já têm exemplo ficam no topo. O apontamento escolhe entre o Floci desta máquina e um endereço de nuvem.

![Dashboard da AWS, com DynamoDB, S3 e SQS em Com exemplo](docs/imagens/aws.png)

### SQS

O exemplo da fila `pedidos` mostra a configuração da console, o envio, o recebimento e o consumo. A aba **Comandos** registra a AWS CLI usada em cada ação. S3 e DynamoDB seguem o mesmo formato.

![Exemplo da fila pedidos no SQS](docs/imagens/sqs.png)

## O que contém

```text
.
├── start-aws.sh              Emulador AWS
├── start-azure.sh            Emulador Azure
├── start-gcp.sh              Emulador GCP
├── start-oci.sh              Emulador OCI
├── start-terraform.sh        Terraform em container
├── launcher.sh               Inicia ou para um emulador, ou os quatro
├── start-all-services.sh     Microserviços da API
├── stop-all-services.sh
├── start-front.sh            Painel Next.js
├── APP/front                 Painel (Next.js)
├── APP/back                  API (NestJS, um processo por nuvem)
├── AWS/data                  Estado persistido do emulador AWS
├── AZURE/data                Estado do emulador Azure
├── GCP/data                  Estado do emulador GCP
├── OCI/data                  Estado do emulador OCI
├── TERRAFORM                 Código, state e Compose do Terraform
├── AWS/obsedian-aws          Caderno de estudo (Obsidian)
└── docs/imagens              Telas de exemplo do painel
```

O caderno está em `AWS/obsedian-aws`, com os níveis Básico, Intermediário e Avançado. O Básico já tem preparação, S3, SQS, DynamoDB, IAM, Lambda, SNS, API Gateway, CloudWatch Logs e Terraform. Intermediário e Avançado recebem o material quando o estudo chega neles.

No painel, a AWS já tem exemplo de S3, SQS, SNS, API Gateway, DynamoDB, IAM e Lambda. Esses serviços aparecem em **Com exemplo**. Os demais serviços em execução aparecem em **Sem exemplo** e sobem de grupo quando ganham um exemplo. A sessão **Terraform** grava os `.tf` em `TERRAFORM` e chama `./start-terraform.sh`. Azure, GCP e OCI já têm dashboard, status e lista de serviços. Os exemplos dessas nuvens entram com o estudo de cada uma.

| Exemplo | O que o painel faz |
| --- | --- |
| S3 | Criar bucket, gravar e ler um texto, listar, apagar objeto e apagar bucket |
| SQS | Criar a fila `pedidos`, ajustar invisibilidade, retenção, atraso, tamanho e espera, enviar, receber e consumir |
| SNS | Criar o tópico `pedidos`, inscrever a função `consumir-sns` e a fila `pedidos`, publicar e ler o consumo no log da função |
| API Gateway | Criar a HTTP API `ola-http` apontando para a função `ola-http`, enviar a mensagem e ler o consumo no log da função |
| DynamoDB | Criar a tabela `Usuarios` com a chave `id` em texto e capacidade sob demanda, gravar, ler, listar e apagar |
| IAM | Criar o usuário `estudo`, ler o ARN, criar a policy que permite `s3:ListBucket` no bucket `estudos-bucket`, ler o ARN da policy, anexar e listar |
| Lambda | Criar `ola` em Python ou `ola-node` em Node.js, e as funções Node.js `ler-s3`, `consumir-sqs`, `ler-dynamodb`, `consumir-sns` e `ola-http`, ler a configuração, alterar o timeout, invocar e apagar |
| Terraform | Escrever e enviar os `.tf`, iniciar o container, init, plan, apply, destroy e ver a saída. O apply cria o bucket, a fila, a tabela, o tópico `pedidos-terraform`, a função `consumir-sns-terraform`, a API `ola-http-terraform` e a função `ola-http-terraform` |

Cada exemplo tem a aba **Comandos**, com o comando usado na ação, a forma de referência do estudo e o link para copiar. Nos serviços da AWS o comando é da AWS CLI e o link é **Copiar para o terminal**. Na sessão Terraform o comando é `./start-terraform.sh` e o link copia para a área de transferência. No painel, **Atualizar** relê os dados depois de um comando executado no terminal.

## Recursos necessários

- [Docker](https://www.docker.com/) em execução. O Floci sobe cada nuvem em um container.
- [Floci CLI](https://floci.io) 1.1.1 ou compatível.
- Node.js 22. O projeto foi feito com a 22.18.
- npm, que acompanha o Node.
- AWS CLI, para o terminal do painel e para repetir os comandos num terminal do sistema.
- Obsidian, se quiser abrir o caderno em `AWS/obsedian-aws`. O estudo também é Markdown puro.

No macOS, com Homebrew:

```bash
brew install floci-io/floci/floci
brew install awscli
```

## Instalação

Na raiz do projeto:

```bash
npm install --prefix APP/back
npm install --prefix APP/front
```

## Como subir

O Docker precisa estar aberto. Os comandos abaixo são da raiz.

Sobe o emulador da AWS e guarda o estado em `AWS/data`:

```bash
./start-aws.sh start
```

Os outros emuladores seguem o mesmo formato: `./start-azure.sh`, `./start-gcp.sh` e `./start-oci.sh`, com `start` ou `stop`. `./launcher.sh` abre um menu. `./launcher.sh start all` e `./launcher.sh stop all` valem para os quatro.

Sobe os quatro microserviços da API:

```bash
./start-all-services.sh
```

Sobe o Terraform em container. A pasta `TERRAFORM` é o workspace: os `.tf` incluídos nela são o código que o apply executa no Floci.

```bash
./start-terraform.sh start
./start-terraform.sh init
./start-terraform.sh apply
```

Sobe o painel:

```bash
./start-front.sh
```

Abra http://localhost:3000.

Para parar:

```bash
./start-front.sh stop
./stop-all-services.sh
./start-terraform.sh stop
./start-aws.sh stop
```

No Cursor, o painel Run tem as mesmas ações: emuladores, API e front.

## Portas

| Peça | Endereço |
| --- | --- |
| Painel | http://localhost:3000 |
| Sessão Terraform | http://localhost:3000/terraform |
| API AWS, Swagger em `/api` | http://localhost:4010 |
| API Azure | http://localhost:4011 |
| API GCP | http://localhost:4012 |
| API OCI | http://localhost:4013 |
| Console do Floci | http://localhost:4500/console/aws |
| Emulador AWS | http://localhost:4566 |
| Emulador Azure | http://localhost:4577 |
| Emulador GCP | http://localhost:4588 |
| Emulador OCI | http://localhost:4599 |

O console das outras nuvens troca o final da URL: `/console/azure`, `/console/gcp` e `/console/oci`.

A saúde do emulador AWS responde em http://localhost:4566/_floci/health. A saúde de cada microserviço responde em `/health`.

## Terminal

As páginas da AWS trazem um terminal na base da tela. Ele executa a AWS CLI no microserviço, com o mesmo destino do painel: o Floci local ou o endereço gravado em **Nuvem**. O cabeçalho mostra esse destino, a região e a pasta `data/cli`.

**Ocultar terminal** recolhe a área. **Mostrar terminal** traz de volta. A escolha vale nesta visita ao navegador.

A linha vai no campo e parte com Enter ou **Executar**. As setas para cima e para baixo recuperam as linhas desta visita. Um pipe cabe na mesma linha, como no exemplo do S3:

```bash
echo "ola floci" | aws s3 cp - s3://estudos-bucket/ola.txt
```

A execução espera até 45 segundos. A chave e o endereço saem do apontamento do painel e ficam em `APP/back/data/cli`, junto com o estado local da API.

![Terminal da AWS ao lado do exemplo de DynamoDB](docs/imagens/terminal.png)

### Exemplos na aplicação e no terminal

Cada exemplo de S3, SQS, SNS, API Gateway, DynamoDB, IAM e Lambda se faz no painel e se repete no terminal.

1. Faça a ação no **Painel**. A aba **Comandos** guarda a linha da AWS CLI e o que aconteceu.
2. Em **Comandos**, use **Copiar para o terminal**. A linha entra no campo e o terminal aparece, se estiver oculto.
3. Confira a linha e use **Executar**.
4. Volte ao **Painel** e use **Atualizar**. O exemplo relê buckets, filas, tabelas ou funções no destino.

O mesmo comando vale num terminal do sistema quando o destino é o Floci local. O `eval` vale só para o terminal em que ele foi executado. Ele aponta a AWS CLI para o Floci, com a chave fictícia `test` e a região `us-east-1`.

```bash
eval "$(floci env)"
aws sts get-caller-identity
```

A conta `000000000000` confirma que o comando chegou no emulador. A identidade esperada é `arn:aws:iam::000000000000:root`.

## Apontamento local ou nuvem

No dashboard de cada nuvem, **Local** usa o Floci desta máquina. **Nuvem** usa o endereço, a região e a chave gravados pelo painel. O arquivo fica em `APP/back/data/targets/<nuvem>.json` e permanece nesta máquina. A chave secreta volta ao painel só como indicativo de que existe.

## Depuração

`./start-all-services.sh --debug` recompila a API e abre um inspector por microserviço.

| Microserviço | Inspector |
| --- | --- |
| AWS | 9229 |
| Azure | 9230 |
| GCP | 9231 |
| OCI | 9232 |

Com os processos no ar, use **Attach All Microservices** no painel Run. Os logs ficam em `logs/`.

Um microserviço sozinho, a partir de `APP/back`:

```bash
npm run debug:aws
```

Os scripts `debug:azure`, `debug:gcp` e `debug:oci` seguem o mesmo formato.

## O que fica fora do Git

O `.gitignore` da raiz deixa de fora dependências, build, logs, o estado dos emuladores e o apontamento da API. `AWS/data`, `AZURE/data`, `GCP/data`, `OCI/data` e `APP/back/data` são locais. O último pode guardar uma chave de nuvem.
