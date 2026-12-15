import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class TargetViewDto {
  @ApiProperty({ enum: ["local", "cloud"], example: "local" })
  mode: "local" | "cloud";

  @ApiProperty({ example: "http://localhost:4566", description: "Endereço fixo do Floci desta nuvem." })
  localUrl: string;

  @ApiProperty({ example: "https://s3.us-east-1.amazonaws.com", description: "Endereço gravado para o modo nuvem." })
  endpoint: string;

  @ApiProperty({ example: "us-east-1" })
  region: string;

  @ApiProperty({ example: "test", description: "Chave de acesso. A chave secreta não sai do JSON." })
  accessKeyId: string;

  @ApiProperty({ example: true })
  hasSecret: boolean;

  @ApiProperty({ example: "http://localhost:4566", description: "Endereço que as operações usam agora." })
  activeUrl: string;

  @ApiProperty({ example: "data/targets/aws.json", description: "Arquivo local administrado pelo painel." })
  file: string;
}

export class UpdateTargetDto {
  @ApiProperty({ enum: ["local", "cloud"], example: "cloud" })
  mode: "local" | "cloud";

  @ApiPropertyOptional({ example: "https://s3.us-east-1.amazonaws.com" })
  endpoint?: string;

  @ApiPropertyOptional({ example: "us-east-1" })
  region?: string;

  @ApiPropertyOptional({ example: "test" })
  accessKeyId?: string;

  @ApiPropertyOptional({ description: "Em branco mantém a chave secreta já gravada no JSON." })
  secretAccessKey?: string;
}
