import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateBucketDto {
  @ApiProperty({ example: "estudos-bucket", description: "Nome do bucket, como em aws s3 mb." })
  name: string;
}

export class PutObjectDto {
  @ApiProperty({ example: "ola.txt", description: "Chave do objeto dentro do bucket." })
  key: string;

  @ApiProperty({ example: "ola floci", description: "Conteúdo em texto, como o eco enviado pelo aws s3 cp." })
  content: string;
}

export class BucketItemDto {
  @ApiProperty({ example: "estudos-bucket" })
  name: string;

  @ApiProperty({ nullable: true, type: String, example: "2026-12-15T16:00:00.000Z" })
  createdAt: string | null;
}

export class BucketListDto {
  @ApiProperty({ type: [BucketItemDto] })
  buckets: BucketItemDto[];
}

export class BucketCreatedDto {
  @ApiProperty({ example: "estudos-bucket" })
  name: string;
}

export class ObjectItemDto {
  @ApiProperty({ example: "ola.txt" })
  key: string;

  @ApiProperty({ example: 9 })
  size: number;

  @ApiProperty({ nullable: true, type: String })
  lastModified: string | null;
}

export class ObjectListDto {
  @ApiProperty({ example: "estudos-bucket" })
  bucket: string;

  @ApiPropertyOptional({ example: "notas/" })
  prefix: string;

  @ApiProperty({ type: [ObjectItemDto] })
  objects: ObjectItemDto[];
}

export class ObjectWrittenDto {
  @ApiProperty({ example: "estudos-bucket" })
  bucket: string;

  @ApiProperty({ example: "ola.txt" })
  key: string;

  @ApiProperty({ example: 9 })
  size: number;
}

export class ObjectContentDto {
  @ApiProperty({ example: "estudos-bucket" })
  bucket: string;

  @ApiProperty({ example: "ola.txt" })
  key: string;

  @ApiProperty({ example: "text/plain; charset=utf-8" })
  contentType: string;

  @ApiProperty({ example: "ola floci" })
  content: string;
}

export class DeletedDto {
  @ApiProperty({ example: true })
  deleted: boolean;
}
