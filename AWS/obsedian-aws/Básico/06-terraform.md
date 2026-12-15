# 6. Terraform

O Terraform cria e altera a infraestrutura a partir de arquivos de texto. Ele compara esses arquivos com o state, o registro do que já existe, e aplica só a diferença. Numa empresa, o mesmo arquivo descreve o bucket, a fila e a tabela, e o time o aplica no ambiente de desenvolvimento e no de produção.

Instale o Terraform só nesta sequência.

Pré-requisito: [[inicio|preparação]] feita neste terminal. Crie a pasta `terraform` dentro de `Básico` e rode os comandos dentro dela.

## Checklist

- [ ] Instalar o Terraform
- [ ] Escrever o provider apontando para o Floci
- [ ] Declarar bucket, fila e tabela
- [ ] Inicializar
- [ ] Aplicar
- [ ] Ver os três recursos no console
- [ ] Destruir
- [ ] Aplicar de novo

## Comandos

```bash
brew install terraform
mkdir -p terraform
cd terraform
```

`provider.tf`:

```hcl
terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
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
    s3       = "http://localhost:4566"
    sqs      = "http://localhost:4566"
    dynamodb = "http://localhost:4566"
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

```bash
terraform init
terraform apply
terraform destroy
terraform apply
```

`plan` mostra o que mudaria. `apply` cria. `destroy` apaga o que está no state. O state fica em `terraform.tfstate`, nesta pasta, não no S3.

## Referência

Estes são os comandos de uso diário do Terraform. Rode-os dentro da pasta `terraform`. Import, workspace e backend remoto ficam de fora.

### terraform init

Baixa o provider e prepara a pasta. Rode de novo quando `provider.tf` mudar.

```bash
terraform init
```

### terraform fmt

Ajusta a indentação dos arquivos `.tf`.

```bash
terraform fmt
```

### terraform validate

Confere a sintaxe e as referências, sem criar recurso.

```bash
terraform validate
```

### terraform plan

Mostra o que seria criado, alterado ou apagado.

```bash
terraform plan
```

### terraform apply

Aplica as mudanças e grava o state em `terraform.tfstate`.

```bash
terraform apply
```

### terraform destroy

Apaga os recursos que estão no state.

```bash
terraform destroy
```

### terraform state list

Lista os endereços dos recursos registrados no state.

```bash
terraform state list
```

### terraform show

Mostra o state atual, ou o detalhe de um plano salvo.

```bash
terraform show
```
