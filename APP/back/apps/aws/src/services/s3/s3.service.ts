import {
  CreateBucketCommand,
  DeleteBucketCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  ListBucketsCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { TargetService } from "../../../../../libs/floci/src/target.service";
import { BucketItemDto, ObjectContentDto, ObjectItemDto, ObjectWrittenDto } from "./s3.dto";

const BUCKET_NAME = /^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$/;
const MAX_CONTENT = 64_000;

@Injectable()
export class S3Service {
  private cached: S3Client | null = null;
  private signature = "";

  constructor(private readonly targets: TargetService) {}

  private client(): S3Client {
    const target = this.targets.current();
    const signature = [
      target.endpoint,
      target.region,
      target.accessKeyId,
      target.secretAccessKey,
      String(target.forcePathStyle),
    ].join("\n");
    if (this.cached && this.signature === signature) return this.cached;
    this.cached?.destroy();
    this.signature = signature;
    this.cached = new S3Client({
      region: target.region,
      endpoint: target.endpoint,
      forcePathStyle: target.forcePathStyle,
      credentials: {
        accessKeyId: target.accessKeyId,
        secretAccessKey: target.secretAccessKey,
      },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
    return this.cached;
  }

  async listBuckets(): Promise<BucketItemDto[]> {
    const output = await this.run(() => this.client().send(new ListBucketsCommand({})));
    return (output.Buckets ?? [])
      .flatMap((bucket) =>
        bucket.Name ? [{ name: bucket.Name, createdAt: bucket.CreationDate?.toISOString() ?? null }] : [],
      )
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async createBucket(name: string): Promise<{ name: string }> {
    const bucket = this.bucketName(name);
    const region = this.targets.current().region;
    await this.run(() =>
      this.client().send(
        new CreateBucketCommand({
          Bucket: bucket,
          ...(region === "us-east-1"
            ? {}
            : { CreateBucketConfiguration: { LocationConstraint: region as "eu-west-1" } }),
        }),
      ),
    );
    return { name: bucket };
  }

  async deleteBucket(name: string, force: boolean): Promise<void> {
    const bucket = this.bucketName(name);
    if (force) {
      await this.emptyBucket(bucket);
    }
    await this.run(() => this.client().send(new DeleteBucketCommand({ Bucket: bucket })));
  }

  async listObjects(bucketName: string, prefix = ""): Promise<ObjectItemDto[]> {
    const bucket = this.bucketName(bucketName);
    const objects: ObjectItemDto[] = [];
    let token: string | undefined;
    do {
      const page = await this.run(() =>
        this.client().send(
          new ListObjectsV2Command({
            Bucket: bucket,
            Prefix: prefix || undefined,
            ContinuationToken: token,
          }),
        ),
      );
      for (const item of page.Contents ?? []) {
        if (!item.Key) continue;
        objects.push({
          key: item.Key,
          size: item.Size ?? 0,
          lastModified: item.LastModified?.toISOString() ?? null,
        });
      }
      token = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (token);
    return objects.sort((left, right) => left.key.localeCompare(right.key));
  }

  async putObject(bucketName: string, key: string, content: string): Promise<ObjectWrittenDto> {
    const bucket = this.bucketName(bucketName);
    const objectKey = this.objectKey(key);
    this.objectContent(content);
    await this.run(() =>
      this.client().send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: objectKey,
          Body: content,
          ContentType: "text/plain; charset=utf-8",
        }),
      ),
    );
    return { bucket, key: objectKey, size: Buffer.byteLength(content) };
  }

  async getObject(bucketName: string, key: string): Promise<ObjectContentDto> {
    const bucket = this.bucketName(bucketName);
    const objectKey = this.objectKey(key);
    const output = await this.run(() => this.client().send(new GetObjectCommand({ Bucket: bucket, Key: objectKey })));
    const content = output.Body ? await output.Body.transformToString("utf-8") : "";
    return {
      bucket,
      key: objectKey,
      contentType: output.ContentType ?? "text/plain",
      content,
    };
  }

  async deleteObject(bucketName: string, key: string): Promise<void> {
    const bucket = this.bucketName(bucketName);
    const objectKey = this.objectKey(key);
    await this.run(() => this.client().send(new DeleteObjectCommand({ Bucket: bucket, Key: objectKey })));
  }

  private async emptyBucket(bucket: string): Promise<void> {
    const objects = await this.listObjects(bucket);
    for (const object of objects) {
      await this.run(() => this.client().send(new DeleteObjectCommand({ Bucket: bucket, Key: object.key })));
    }
  }

  private bucketName(name: string): string {
    const bucket = name.trim();
    if (!BUCKET_NAME.test(bucket) || bucket.includes("..") || bucket.includes(".-") || bucket.includes("-.")) {
      throw new BadRequestException(
        "O nome do bucket usa letras minúsculas, números, ponto e hífen, com 3 a 63 caracteres.",
      );
    }
    return bucket;
  }

  private objectKey(key: string): string {
    const objectKey = key.trim();
    if (!objectKey || objectKey.startsWith("/") || objectKey.length > 1024) {
      throw new BadRequestException("A chave é o nome do objeto, como ola.txt ou notas/2026/marco.pdf.");
    }
    return objectKey;
  }

  private objectContent(content: string): void {
    if (typeof content !== "string") {
      throw new BadRequestException("O conteúdo do objeto precisa ser texto.");
    }
    if (content.length > MAX_CONTENT) {
      throw new BadRequestException("Neste exemplo o conteúdo fica em até 64 mil caracteres.");
    }
  }

  private async run<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  private toHttpError(error: unknown): Error {
    if (!(error instanceof Error)) {
      return new ServiceUnavailableException("O destino do S3 não está respondendo.");
    }
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (
      error.name === "TimeoutError" ||
      /ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|socket hang up/i.test(`${code} ${error.message}`)
    ) {
      return new ServiceUnavailableException("O destino do S3 não está respondendo.");
    }

    const known: Record<string, string> = {
      BucketAlreadyExists: "Esse bucket já existe.",
      BucketAlreadyOwnedByYou: "Esse bucket já existe.",
      NoSuchBucket: "Esse bucket não existe.",
      NoSuchKey: "Esse objeto não existe.",
      NotFound: "Esse recurso não existe.",
      BucketNotEmpty: "O bucket ainda tem objetos. Apague os objetos ou marque apagar os objetos junto.",
      InvalidAccessKeyId: "A chave de acesso foi recusada.",
      SignatureDoesNotMatch: "A chave secreta não confere com a chave de acesso.",
      AccessDenied: "A chave não tem permissão para esta operação.",
      AuthorizationHeaderMalformed: "A região não combina com o endereço informado.",
      PermanentRedirect: "A região não combina com o endereço informado.",
    };
    const message = known[error.name] ?? error.message;
    if (error.name === "InvalidAccessKeyId" || error.name === "SignatureDoesNotMatch") {
      return new UnauthorizedException(message);
    }
    if (error.name === "AccessDenied") {
      return new ForbiddenException(message);
    }
    if (error.name === "NoSuchBucket" || error.name === "NoSuchKey" || error.name === "NotFound") {
      return new NotFoundException(message);
    }
    if (
      error.name === "BucketAlreadyExists" ||
      error.name === "BucketAlreadyOwnedByYou" ||
      error.name === "BucketNotEmpty"
    ) {
      return new ConflictException(message);
    }
    return new BadRequestException(message);
  }
}
