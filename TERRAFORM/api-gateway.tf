data "archive_file" "ola_http" {
  type                    = "zip"
  source_content          = file("${path.module}/ola-http.js")
  source_content_filename = "index.js"
  output_path             = "${path.module}/ola-http.zip"
}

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
