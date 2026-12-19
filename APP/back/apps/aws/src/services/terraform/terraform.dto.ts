import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class TerraformFileDto {
  @ApiProperty({ example: "main.tf" })
  name: string;

  @ApiProperty({ example: 'resource "aws_s3_bucket" "estudos" {\n  bucket = "estudos-terraform"\n}\n' })
  content: string;
}

export class TerraformFileListDto {
  @ApiProperty({ type: [TerraformFileDto] })
  files: TerraformFileDto[];
}

export class SaveTerraformFilesDto {
  @ApiProperty({ type: [TerraformFileDto] })
  files: TerraformFileDto[];
}

export class TerraformStatusDto {
  @ApiProperty({ example: true })
  running: boolean;

  @ApiProperty({ example: "em execução" })
  stateLabel: string;

  @ApiProperty({ example: true })
  floci: boolean;

  @ApiProperty({ example: "TERRAFORM" })
  workdir: string;

  @ApiProperty({ type: [String], example: ["main.tf", "provider.tf"] })
  files: string[];
}

export class RunTerraformDto {
  @ApiProperty({
    example: "apply",
    description: "start, stop, status, init, fmt, validate, plan, apply, destroy, show ou state.",
  })
  action: string;

  @ApiPropertyOptional({ example: "list", description: "Complemento de state, como list." })
  argument?: string;
}

export class TerraformRunDto {
  @ApiProperty({ example: "./start-terraform.sh apply" })
  command: string;

  @ApiProperty({ example: "apply" })
  action: string;

  @ApiProperty({ example: 0, nullable: true })
  exitCode: number | null;

  @ApiProperty({ example: "Apply complete! Resources: 0 added, 0 changed, 0 destroyed." })
  stdout: string;

  @ApiProperty({ example: "" })
  stderr: string;

  @ApiProperty({ example: false })
  timedOut: boolean;

  @ApiProperty({ example: false })
  truncated: boolean;
}

export class DeletedTerraformFileDto {
  @ApiProperty({ example: true })
  deleted: boolean;
}
