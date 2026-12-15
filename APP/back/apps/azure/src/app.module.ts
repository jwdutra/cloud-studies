import { Module } from "@nestjs/common";
import { FlociModule } from "../../../libs/floci/src";

@Module({
  imports: [
    FlociModule.forRoot({
      cloud: "azure",
      title: "Floci Azure",
      emulatorUrl: process.env.FLOCI_AZURE_URL ?? "http://localhost:4577",
    }),
  ],
})
export class AppModule {}
