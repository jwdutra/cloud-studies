import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiQuery, ApiTags } from "@nestjs/swagger";
import {
  BucketCreatedDto,
  BucketListDto,
  CreateBucketDto,
  DeletedDto,
  ObjectContentDto,
  ObjectListDto,
  ObjectWrittenDto,
  PutObjectDto,
} from "./s3.dto";
import { S3Service } from "./s3.service";

@ApiTags("s3")
@Controller("s3")
export class S3Controller {
  constructor(private readonly s3: S3Service) {}

  @Get("buckets")
  @ApiOperation({ summary: "Lista os buckets. Equivale a aws s3 ls." })
  @ApiOkResponse({ type: BucketListDto })
  async listBuckets(): Promise<BucketListDto> {
    return { buckets: await this.s3.listBuckets() };
  }

  @Post("buckets")
  @HttpCode(201)
  @ApiOperation({ summary: "Cria um bucket. Equivale a aws s3 mb." })
  @ApiOkResponse({ type: BucketCreatedDto })
  createBucket(@Body() body: CreateBucketDto): Promise<BucketCreatedDto> {
    return this.s3.createBucket(body?.name ?? "");
  }

  @Delete("buckets/:bucket")
  @ApiOperation({ summary: "Apaga um bucket. Equivale a aws s3 rb. Com force, apaga os objetos antes." })
  @ApiQuery({ name: "force", required: false, example: "true" })
  @ApiOkResponse({ type: DeletedDto })
  async deleteBucket(@Param("bucket") bucket: string, @Query("force") force?: string): Promise<DeletedDto> {
    await this.s3.deleteBucket(bucket, force === "true");
    return { deleted: true };
  }

  @Get("buckets/:bucket/objects")
  @ApiOperation({ summary: "Lista as chaves de um bucket. Equivale a aws s3 ls s3://bucket." })
  @ApiQuery({ name: "prefix", required: false, example: "notas/" })
  @ApiOkResponse({ type: ObjectListDto })
  async listObjects(
    @Param("bucket") bucket: string,
    @Query("prefix") prefix = "",
  ): Promise<ObjectListDto> {
    return { bucket, prefix, objects: await this.s3.listObjects(bucket, prefix) };
  }

  @Put("buckets/:bucket/objects")
  @ApiOperation({ summary: "Grava um objeto de texto. Equivale a aws s3 cp - s3://bucket/chave." })
  @ApiOkResponse({ type: ObjectWrittenDto })
  putObject(@Param("bucket") bucket: string, @Body() body: PutObjectDto): Promise<ObjectWrittenDto> {
    return this.s3.putObject(bucket, body?.key ?? "", body?.content ?? "");
  }

  @Get("buckets/:bucket/object")
  @ApiOperation({ summary: "Lê o texto de um objeto. Equivale a aws s3 cp s3://bucket/chave -." })
  @ApiQuery({ name: "key", required: true, example: "ola.txt" })
  @ApiOkResponse({ type: ObjectContentDto })
  getObject(@Param("bucket") bucket: string, @Query("key") key = ""): Promise<ObjectContentDto> {
    return this.s3.getObject(bucket, key);
  }

  @Delete("buckets/:bucket/object")
  @ApiOperation({ summary: "Apaga um objeto. Equivale a aws s3 rm." })
  @ApiQuery({ name: "key", required: true, example: "ola.txt" })
  @ApiOkResponse({ type: DeletedDto })
  async deleteObject(@Param("bucket") bucket: string, @Query("key") key = ""): Promise<DeletedDto> {
    await this.s3.deleteObject(bucket, key);
    return { deleted: true };
  }
}
