import { ApiProperty } from "@nestjs/swagger";

export class CreateUserDto {
  @ApiProperty({ example: "estudo", description: "Nome do usuário, como em aws iam create-user." })
  name: string;
}

export class CreatePolicyDto {
  @ApiProperty({ example: "EstudoListarBucket", description: "Nome da policy, como em aws iam create-policy." })
  name: string;

  @ApiProperty({ example: "s3:ListBucket", description: "Ação permitida. Allow libera esta ação." })
  action: string;

  @ApiProperty({
    example: "arn:aws:s3:::estudos-bucket",
    description: "Recurso da policy. Neste exemplo é o ARN do bucket.",
  })
  resource: string;
}

export class PolicyArnDto {
  @ApiProperty({
    example: "arn:aws:iam::000000000000:policy/EstudoListarBucket",
    description: "ARN da policy, devolvido por create-policy e get-policy.",
  })
  arn: string;
}

export class UserItemDto {
  @ApiProperty({ example: "estudo" })
  name: string;

  @ApiProperty({ example: "arn:aws:iam::000000000000:user/estudo" })
  arn: string;
}

export class UserListDto {
  @ApiProperty({ type: [UserItemDto] })
  users: UserItemDto[];
}

export class UserDetailDto {
  @ApiProperty({ example: "estudo" })
  name: string;

  @ApiProperty({ example: "arn:aws:iam::000000000000:user/estudo" })
  arn: string;

  @ApiProperty({ example: "AIDAEXAMPLE" })
  id: string;

  @ApiProperty({ example: "2026-12-15T20:49:48.669Z", nullable: true })
  createdAt: string | null;
}

export class PolicyItemDto {
  @ApiProperty({ example: "EstudoListarBucket" })
  name: string;

  @ApiProperty({ example: "arn:aws:iam::000000000000:policy/EstudoListarBucket" })
  arn: string;
}

export class PolicyListDto {
  @ApiProperty({ type: [PolicyItemDto] })
  policies: PolicyItemDto[];
}

export class PolicyDetailDto {
  @ApiProperty({ example: "EstudoListarBucket" })
  name: string;

  @ApiProperty({ example: "arn:aws:iam::000000000000:policy/EstudoListarBucket" })
  arn: string;

  @ApiProperty({ example: 1 })
  attachmentCount: number;

  @ApiProperty({
    example:
      '{"Version":"2012-10-17","Statement":[{"Effect":"Allow","Action":"s3:ListBucket","Resource":"arn:aws:s3:::estudos-bucket"}]}',
  })
  document: string;

  @ApiProperty({ example: "Allow" })
  effect: string;

  @ApiProperty({ example: "s3:ListBucket" })
  action: string;

  @ApiProperty({ example: "arn:aws:s3:::estudos-bucket" })
  resource: string;
}

export class DeletedDto {
  @ApiProperty({ example: true })
  deleted: boolean;
}
