import { ApiProperty } from "@nestjs/swagger";

export class ServiceStateDto {
  @ApiProperty({ example: "s3" })
  name: string;

  @ApiProperty({ example: "running", description: "running ou available, como o Floci informa." })
  state: string;

  @ApiProperty({ example: false, description: "True quando já existe um módulo de exemplo para o serviço." })
  implemented: boolean;
}

export class HealthResponseDto {
  @ApiProperty({ example: "aws" })
  cloud: string;

  @ApiProperty({ enum: ["up", "down"] })
  status: "up" | "down";

  @ApiProperty({ nullable: true, type: String, example: "2.6.0" })
  version: string | null;

  @ApiProperty({ nullable: true, type: String })
  edition: string | null;

  @ApiProperty({ example: "http://localhost:4566" })
  emulatorUrl: string;

  @ApiProperty({ enum: ["local", "cloud"], example: "local" })
  targetMode: "local" | "cloud";

  @ApiProperty({ example: "http://localhost:4566", description: "Endereço em uso agora." })
  targetUrl: string;

  @ApiProperty({ nullable: true, type: String })
  detail: string | null;

  @ApiProperty({ example: 137 })
  serviceCount: number;

  @ApiProperty({ type: [ServiceStateDto] })
  services: ServiceStateDto[];
}

export class ServiceResponseDto {
  @ApiProperty({ example: "aws" })
  cloud: string;

  @ApiProperty({ example: "s3" })
  name: string;

  @ApiProperty({ example: "running" })
  state: string;

  @ApiProperty({
    description: "Fica false até existir um módulo Nest para este serviço.",
    example: false,
  })
  implemented: boolean;
}
