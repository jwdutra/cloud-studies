import { Module } from "@nestjs/common";
import { FlociModule } from "../../../libs/floci/src";

@Module({
  imports: [
    FlociModule.forRoot({
      cloud: "oci",
      title: "Floci OCI",
      emulatorUrl: process.env.FLOCI_OCI_URL ?? "http://localhost:4599",
    }),
  ],
})
export class AppModule {}
