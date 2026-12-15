import { DynamicModule, Module } from "@nestjs/common";
import { FlociController } from "./floci.controller";
import { FLOCI_OPTIONS, FlociOptions } from "./floci.options";
import { FlociService } from "./floci.service";
import { TargetService } from "./target.service";

@Module({})
export class FlociModule {
  static forRoot(options: FlociOptions): DynamicModule {
    return {
      module: FlociModule,
      global: true,
      controllers: [FlociController],
      providers: [{ provide: FLOCI_OPTIONS, useValue: options }, TargetService, FlociService],
      exports: [FlociService, TargetService, FLOCI_OPTIONS],
    };
  }
}
