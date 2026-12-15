import { ApiProperty } from "@nestjs/swagger";

export class RunCommandDto {
  @ApiProperty({ example: "aws s3 ls", description: "Uma linha da AWS CLI, com pipe se precisar." })
  command: string;
}

export class CommandResultDto {
  @ApiProperty({ example: "aws s3 ls" })
  command: string;

  @ApiProperty({ example: 0, nullable: true })
  exitCode: number | null;

  @ApiProperty({ example: "2026-12-15 16:00:00 estudos-bucket\n" })
  stdout: string;

  @ApiProperty({ example: "" })
  stderr: string;

  @ApiProperty({ example: false })
  timedOut: boolean;

  @ApiProperty({ example: false })
  truncated: boolean;

  @ApiProperty({ example: "http://localhost:4566" })
  endpoint: string;

  @ApiProperty({ example: "us-east-1" })
  region: string;

  @ApiProperty({ example: "data/cli", description: "Pasta de trabalho do comando, dentro da API." })
  workdir: string;
}
