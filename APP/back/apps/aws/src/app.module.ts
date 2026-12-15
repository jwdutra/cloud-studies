import { Module } from "@nestjs/common";
import { FlociModule } from "../../../libs/floci/src";
import { CliModule } from "./services/cli/cli.module";
import { DynamodbModule } from "./services/dynamodb/dynamodb.module";
import { IamModule } from "./services/iam/iam.module";
import { S3Module } from "./services/s3/s3.module";
import { SqsModule } from "./services/sqs/sqs.module";

@Module({
  imports: [
    FlociModule.forRoot({
      cloud: "aws",
      title: "Floci AWS",
      emulatorUrl: process.env.FLOCI_AWS_URL ?? "http://localhost:4566",
      implementedServices: ["s3", "sqs", "dynamodb", "iam"],
    }),
    S3Module,
    SqsModule,
    DynamodbModule,
    IamModule,
    CliModule,
  ],
})
export class AppModule {}
