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

resource "aws_sqs_queue_policy" "pedidos" {
  queue_url = aws_sqs_queue.pedidos.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect    = "Allow"
        Principal = { Service = "sns.amazonaws.com" }
        Action    = "sqs:SendMessage"
        Resource  = aws_sqs_queue.pedidos.arn
        Condition = {
          ArnEquals = { "aws:SourceArn" = aws_sns_topic.pedidos.arn }
        }
      }
    ]
  })
}

resource "aws_sns_topic_subscription" "sqs" {
  topic_arn = aws_sns_topic.pedidos.arn
  protocol  = "sqs"
  endpoint  = aws_sqs_queue.pedidos.arn
}
