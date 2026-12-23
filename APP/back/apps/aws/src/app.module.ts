import { Module } from "@nestjs/common";
import { FlociModule } from "../../../libs/floci/src";
import { ApigatewayModule } from "./services/apigateway/apigateway.module";
import { CliModule } from "./services/cli/cli.module";
import { DynamodbModule } from "./services/dynamodb/dynamodb.module";
import { IamModule } from "./services/iam/iam.module";
import { LambdaModule } from "./services/lambda/lambda.module";
import { S3Module } from "./services/s3/s3.module";
import { SnsModule } from "./services/sns/sns.module";
import { SqsModule } from "./services/sqs/sqs.module";
import { TerraformModule } from "./services/terraform/terraform.module";

@Module({
  imports: [
    FlociModule.forRoot({
      cloud: "aws",
      title: "Floci AWS",
      emulatorUrl: process.env.FLOCI_AWS_URL ?? "http://localhost:4566",
      implementedServices: ["s3", "sqs", "dynamodb", "iam", "lambda", "sns", "apigatewayv2"],
    }),
    S3Module,
    SqsModule,
    DynamodbModule,
    IamModule,
    LambdaModule,
    SnsModule,
    ApigatewayModule,
    TerraformModule,
    CliModule,
  ],
})
export class AppModule {}
