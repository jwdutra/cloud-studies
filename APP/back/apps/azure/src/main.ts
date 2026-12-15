import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "./app.module";

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.enableCors({ origin: ["http://localhost:3000", "http://127.0.0.1:3000"] });

  const config = new DocumentBuilder()
    .setTitle("Floci Azure")
    .setDescription("Microserviço de estudo do Azure. Cada serviço entra depois como um módulo em src/services.")
    .setVersion("1.0")
    .build();
  SwaggerModule.setup("api", app, () => SwaggerModule.createDocument(app, config));

  const port = Number(process.env.PORT ?? 4011);
  await app.listen(port);
  console.log(`Azure em http://localhost:${port}  Swagger em http://localhost:${port}/api`);
}

void bootstrap();
