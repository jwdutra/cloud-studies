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
