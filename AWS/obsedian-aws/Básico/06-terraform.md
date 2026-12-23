# 6. Terraform

O Terraform cria e altera a infraestrutura a partir de arquivos de texto. Ele compara esses arquivos com o state, o registro do que já existe, e aplica só a diferença. Numa empresa, o mesmo arquivo descreve o bucket, a fila e a tabela, e o time o aplica no ambiente de desenvolvimento e no de produção.

O Terraform deste estudo roda em container. A pasta `TERRAFORM`, na raiz do projeto, é o workspace: os `.tf` incluídos nela são o código que o apply executa no Floci.

Pré-requisito: [[inicio|preparação]] feita neste terminal. O Floci AWS precisa estar em `http://localhost:4566`.

## Checklist

- [ ] Subir o container do Terraform
- [ ] Escrever o provider apontando para o Floci
- [ ] Declarar bucket, fila, tabela, tópico, a função que consome o tópico e a HTTP API que chama a função da mensagem
- [ ] Inicializar
- [ ] Aplicar
- [ ] Ver os recursos no console
- [ ] Publicar no tópico e ler o log da função
- [ ] Enviar a mensagem na HTTP API e ler o log da função
- [ ] Destruir
- [ ] Aplicar de novo

## Comandos

Na raiz do projeto:

```bash
./start-aws.sh start
./start-terraform.sh start
```

Dentro do container, `localhost` é o próprio container. O Floci publicado na porta 4566 aparece como `host.docker.internal`. Os arquivos abaixo já estão em `TERRAFORM`.

`provider.tf`:

```hcl
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
    archive = {
      source  = "hashicorp/archive"
      version = "~> 2.7"
    }
  }
}

provider "aws" {
  region     = "us-east-1"
  access_key = "test"
  secret_key = "test"

  skip_credentials_validation = true
  skip_metadata_api_check     = true
  skip_requesting_account_id  = true
  s3_use_path_style           = true

  endpoints {
    apigateway   = "http://host.docker.internal:4566"
    apigatewayv2 = "http://host.docker.internal:4566"
    dynamodb     = "http://host.docker.internal:4566"
    iam          = "http://host.docker.internal:4566"
    lambda       = "http://host.docker.internal:4566"
    s3           = "http://host.docker.internal:4566"
    sns          = "http://host.docker.internal:4566"
    sqs          = "http://host.docker.internal:4566"
    sts          = "http://host.docker.internal:4566"
  }
}
```

`main.tf`:

```hcl
resource "aws_s3_bucket" "estudos" {
  bucket = "estudos-terraform"
}

resource "aws_sqs_queue" "pedidos" {
  name = "pedidos-terraform"
}

resource "aws_dynamodb_table" "usuarios" {
  name         = "UsuariosTerraform"
  billing_mode = "PAY_PER_REQUEST"
  hash_key     = "id"

  attribute {
    name = "id"
    type = "S"
  }
}
```

`sns.tf` cria o tópico `pedidos-terraform` e a função `consumir-sns-terraform`. O `archive_file` empacota `consumir-sns.js` com o nome `index.js`. A permissão deixa o tópico chamar a função. A inscrição `lambda` entrega o aviso no handler. A inscrição `sqs` entrega o mesmo aviso na fila `pedidos-terraform`, depois da policy.

```hcl
data "archive_file" "consumir_sns" {
  type                    = "zip"
  source_content          = file("${path.module}/consumir-sns.js")
  source_content_filename = "index.js"
  output_path             = "${path.module}/consumir-sns.zip"
}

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

O handler lê `Records[0].Sns.Message`. O detalhe do tópico, da inscrição e do log está em [[07-sns|7. SNS]].

`api-gateway.tf` cria a função `ola-http-terraform` e a HTTP API `ola-http-terraform`. O `archive_file` empacota `ola-http.js` com o nome `index.js`. O `target` cria a integração, a rota padrão e o estágio. A permissão deixa o API Gateway chamar a função.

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

O handler lê a mensagem em `body` e em `queryStringParameters`. O detalhe da URL local e do log está em [[08-api-gateway|8. API Gateway]].

```bash
./start-terraform.sh init
./start-terraform.sh apply
./start-terraform.sh destroy
./start-terraform.sh apply
```

`plan` mostra o que mudaria. `apply` cria. `destroy` apaga o que está no state. O state fica em `TERRAFORM/terraform.tfstate`, não no S3. Depois do apply, publique no tópico `pedidos-terraform` e leia `/aws/lambda/consumir-sns-terraform`. Envie a mensagem na API `ola-http-terraform` e leia `/aws/lambda/ola-http-terraform`.

Para incluir outro código, grave os `.tf` em `TERRAFORM` e rode `init`, `plan` e `apply` de novo.

## No painel

Abra http://localhost:3000/terraform. O editor mostra os `.tf` da pasta `TERRAFORM`. **Enviar** grava o arquivo. Os botões **Iniciar**, **Init**, **Fmt**, **Validate**, **Plan**, **Apply**, **State list**, **Show**, **Destroy** e **Parar** chamam `./start-terraform.sh`. A saída do comando aparece na sessão. Apply e destroy seguem sem confirmação, porque o painel não tem terminal interativo. A aba **Comandos** registra o script de cada ação.

## Referência

Estes são os comandos de uso diário do Terraform neste estudo. Import, workspace e backend remoto ficam de fora.

### ./start-terraform.sh start

Sobe o container e monta `TERRAFORM` em `/workspace`.

```bash
./start-terraform.sh start
```

### terraform init

Baixa o provider e prepara a pasta. Rode de novo quando `provider.tf` mudar.

```bash
./start-terraform.sh init
```

### terraform fmt

Ajusta a indentação dos arquivos `.tf`.

```bash
./start-terraform.sh fmt
```

### terraform validate

Confere a sintaxe e as referências, sem criar recurso.

```bash
./start-terraform.sh validate
```

### terraform plan

Mostra o que seria criado, alterado ou apagado.

```bash
./start-terraform.sh plan
```

### terraform apply

Aplica as mudanças e grava o state em `terraform.tfstate`.

```bash
./start-terraform.sh apply
```

### terraform destroy

Apaga os recursos que estão no state.

```bash
./start-terraform.sh destroy
```

### terraform state list

Lista os endereços dos recursos registrados no state.

```bash
./start-terraform.sh state list
```

### terraform show

Mostra o state atual, ou o detalhe de um plano salvo.

```bash
./start-terraform.sh show
```

### ./start-terraform.sh stop

Para o container. Os arquivos em `TERRAFORM` permanecem.

```bash
./start-terraform.sh stop
```
