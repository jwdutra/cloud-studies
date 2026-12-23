import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: ["http://localhost:3000", "http://127.0.0.1:3000"] });

  const config = new DocumentBuilder()
    .setTitle("Floci AWS")
    .setDescription(
      "Microserviço de estudo da AWS. O S3 está em src/services/s3, o SQS em src/services/sqs, o SNS em src/services/sns, o API Gateway em src/services/apigateway, o DynamoDB em src/services/dynamodb, o IAM em src/services/iam e a Lambda em src/services/lambda. A Lambda publica o cumprimento e as funções Node.js que leem o S3, consomem o SQS, leem o DynamoDB, consomem o SNS e consomem a mensagem HTTP. O Terraform em src/services/terraform grava os .tf em TERRAFORM e executa start-terraform.sh. Os sete serviços de nuvem chamam o destino com o SDK oficial. O terminal em src/services/cli executa a AWS CLI nesse mesmo destino.",
    )
    .setVersion("1.0")
    .build();
  SwaggerModule.setup("api", app, () => SwaggerModule.createDocument(app, config));

  const port = Number(process.env.PORT ?? 4010);
  await app.listen(port);
  console.log(`AWS em http://localhost:${port}  Swagger em http://localhost:${port}/api`);
}

void bootstrap();
