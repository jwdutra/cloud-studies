import { Module } from "@nestjs/common";
import { FlociModule } from "../../../libs/floci/src";

@Module({
  imports: [
    FlociModule.forRoot({
      cloud: "gcp",
      title: "Floci GCP",
      emulatorUrl: process.env.FLOCI_GCP_URL ?? "http://localhost:4588",
    }),
  ],
})
export class AppModule {}
