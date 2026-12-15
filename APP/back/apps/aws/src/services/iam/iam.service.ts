import {
  AttachUserPolicyCommand,
  CreatePolicyCommand,
  CreateUserCommand,
  DeletePolicyCommand,
  DeleteUserCommand,
  DetachUserPolicyCommand,
  GetPolicyCommand,
  GetPolicyVersionCommand,
  GetUserCommand,
  IAMClient,
  ListAttachedUserPoliciesCommand,
  ListPoliciesCommand,
  ListUsersCommand,
  Policy,
  User,
} from "@aws-sdk/client-iam";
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
import { CreatePolicyDto, PolicyDetailDto, PolicyItemDto, UserDetailDto, UserItemDto } from "./iam.dto";

const USER_NAME = /^[\w+=,.@-]{1,64}$/;
const POLICY_NAME = /^[\w+=,.@-]{1,128}$/;
const ACTION = /^[a-z0-9*]+:[A-Za-z0-9*]{1,128}$/;

@Injectable()
export class IamService {
  private cached: IAMClient | null = null;
  private signature = "";

  constructor(private readonly targets: TargetService) {}

  private client(): IAMClient {
    const target = this.targets.current();
    const signature = [target.endpoint, target.region, target.accessKeyId, target.secretAccessKey].join("\n");
    if (this.cached && this.signature === signature) return this.cached;
    this.cached?.destroy();
    this.signature = signature;
    this.cached = new IAMClient({
      region: target.region,
      endpoint: target.endpoint,
      credentials: {
        accessKeyId: target.accessKeyId,
        secretAccessKey: target.secretAccessKey,
      },
    });
    return this.cached;
  }

  async listUsers(): Promise<UserItemDto[]> {
    const users: User[] = [];
    let marker: string | undefined;
    do {
      const page = await this.run(() => this.client().send(new ListUsersCommand({ Marker: marker, MaxItems: 100 })));
      users.push(...(page.Users ?? []));
      marker = page.IsTruncated ? page.Marker : undefined;
    } while (marker);
    return users
      .map((user) => ({ name: user.UserName ?? "", arn: user.Arn ?? "" }))
      .filter((user) => user.name)
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async createUser(name: string): Promise<UserDetailDto> {
    const userName = this.userName(name);
    if (await this.findUser(userName)) throw new ConflictException("Esse usuário já existe.");
    const output = await this.run(() => this.client().send(new CreateUserCommand({ UserName: userName })));
    if (!output.User?.Arn) throw new BadRequestException("O destino não devolveu o ARN.");
    return this.toUser(output.User);
  }

  async getUser(name: string): Promise<UserDetailDto> {
    return this.toUser(await this.user(this.userName(name)));
  }

  async deleteUser(name: string): Promise<void> {
    const userName = this.userName(name);
    await this.user(userName);
    const attached = await this.listAttached(userName);
    if (attached.length > 0) {
      throw new ConflictException("As policies anexadas precisam ser removidas antes.");
    }
    await this.run(() => this.client().send(new DeleteUserCommand({ UserName: userName })));
  }

  async listPolicies(): Promise<PolicyItemDto[]> {
    const policies: Policy[] = [];
    let marker: string | undefined;
    do {
      const page = await this.run(() =>
        this.client().send(new ListPoliciesCommand({ Scope: "Local", Marker: marker, MaxItems: 100 })),
      );
      policies.push(...(page.Policies ?? []));
      marker = page.IsTruncated ? page.Marker : undefined;
    } while (marker);
    return policies
      .map((policy) => ({ name: policy.PolicyName ?? "", arn: policy.Arn ?? "" }))
      .filter((policy) => policy.name && policy.arn.includes(":policy/"))
      .sort((left, right) => left.name.localeCompare(right.name));
  }

  async createPolicy(input: CreatePolicyDto): Promise<PolicyDetailDto> {
    const name = this.policyName(input?.name ?? "");
    const action = this.action(input?.action ?? "");
    const resource = this.resource(input?.resource ?? "");
    const document = this.document(action, resource);
    const existing = (await this.listPolicies()).find((policy) => policy.name === name);
    if (existing) throw new ConflictException("Essa policy já existe.");
    const output = await this.run(() =>
      this.client().send(new CreatePolicyCommand({ PolicyName: name, PolicyDocument: document })),
    );
    if (!output.Policy?.Arn) throw new BadRequestException("O destino não devolveu o ARN.");
    return this.toPolicy(output.Policy, document);
  }

  async getPolicy(arn: string): Promise<PolicyDetailDto> {
    const policyArn = this.policyArn(arn);
    const output = await this.run(() => this.client().send(new GetPolicyCommand({ PolicyArn: policyArn })));
    const policy = output.Policy;
    if (!policy?.Arn) throw new NotFoundException("Essa policy não existe.");
    let document = "";
    if (policy.DefaultVersionId) {
      const version = await this.run(() =>
        this.client().send(
          new GetPolicyVersionCommand({ PolicyArn: policy.Arn, VersionId: policy.DefaultVersionId }),
        ),
      );
      document = this.documentText(version.PolicyVersion?.Document);
    }
    return this.toPolicy(policy, document);
  }

  async deletePolicy(arn: string): Promise<void> {
    const policy = await this.getPolicy(arn);
    if (policy.attachmentCount > 0) throw new ConflictException("A policy não pode estar anexada.");
    await this.run(() => this.client().send(new DeletePolicyCommand({ PolicyArn: policy.arn })));
  }

  async listAttached(name: string): Promise<PolicyItemDto[]> {
    const userName = this.userName(name);
    await this.user(userName);
    return this.attachedNames(userName);
  }

  async attach(name: string, arn: string): Promise<PolicyItemDto[]> {
    const userName = this.userName(name);
    await this.user(userName);
    const policy = await this.getPolicy(arn);
    const attached = await this.attachedNames(userName);
    if (attached.some((item) => item.arn === policy.arn)) {
      throw new ConflictException("Essa policy já está anexada a este usuário.");
    }
    await this.run(() =>
      this.client().send(new AttachUserPolicyCommand({ UserName: userName, PolicyArn: policy.arn })),
    );
    return this.attachedNames(userName);
  }

  async detach(name: string, arn: string): Promise<PolicyItemDto[]> {
    const userName = this.userName(name);
    await this.user(userName);
    const policyArn = this.policyArn(arn);
    const attached = await this.attachedNames(userName);
    if (!attached.some((item) => item.arn === policyArn)) {
      throw new NotFoundException("Essa policy não está anexada a este usuário.");
    }
    await this.run(() =>
      this.client().send(new DetachUserPolicyCommand({ UserName: userName, PolicyArn: policyArn })),
    );
    return this.attachedNames(userName);
  }

  private async attachedNames(userName: string): Promise<PolicyItemDto[]> {
    const policies: PolicyItemDto[] = [];
    let marker: string | undefined;
    do {
      const page = await this.run(() =>
        this.client().send(new ListAttachedUserPoliciesCommand({ UserName: userName, Marker: marker, MaxItems: 100 })),
      );
      for (const policy of page.AttachedPolicies ?? []) {
        if (!policy.PolicyName || !policy.PolicyArn) continue;
        policies.push({ name: policy.PolicyName, arn: policy.PolicyArn });
      }
      marker = page.IsTruncated ? page.Marker : undefined;
    } while (marker);
    return policies.sort((left, right) => left.name.localeCompare(right.name));
  }

  private async user(name: string): Promise<User> {
    const found = await this.findUser(name);
    if (!found) throw new NotFoundException("Esse usuário não existe.");
    return found;
  }

  private async findUser(name: string): Promise<User | null> {
    try {
      const output = await this.client().send(new GetUserCommand({ UserName: name }));
      return output.User ?? null;
    } catch (error) {
      if (this.isMissing(error)) return null;
      throw this.toHttpError(error);
    }
  }

  private toUser(user: User): UserDetailDto {
    return {
      name: user.UserName ?? "",
      arn: user.Arn ?? "",
      id: user.UserId ?? "",
      createdAt: this.instant(user.CreateDate),
    };
  }

  private toPolicy(policy: Policy, document: string): PolicyDetailDto {
    const statement = this.statement(document);
    return {
      name: policy.PolicyName ?? "",
      arn: policy.Arn ?? "",
      attachmentCount: policy.AttachmentCount ?? 0,
      document,
      effect: statement.effect,
      action: statement.action,
      resource: statement.resource,
    };
  }

  private statement(document: string): { effect: string; action: string; resource: string } {
    try {
      const body = JSON.parse(document) as {
        Statement?: { Effect?: string; Action?: string | string[]; Resource?: string | string[] }[];
      };
      const statement = body.Statement?.[0];
      return {
        effect: statement?.Effect ?? "",
        action: this.one(statement?.Action),
        resource: this.one(statement?.Resource),
      };
    } catch {
      return { effect: "", action: "", resource: "" };
    }
  }

  private one(value: string | string[] | undefined): string {
    if (Array.isArray(value)) return value.join(", ");
    return value ?? "";
  }

  private document(action: string, resource: string): string {
    return JSON.stringify({
      Version: "2012-10-17",
      Statement: [{ Effect: "Allow", Action: action, Resource: resource }],
    });
  }

  private documentText(value: string | undefined): string {
    if (!value) return "";
    if (!value.includes("%")) return value;
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }

  private instant(value: Date | undefined): string | null {
    if (!value) return null;
    const time = value instanceof Date ? value : new Date(value);
    return Number.isNaN(time.getTime()) ? null : time.toISOString();
  }

  private userName(name: string): string {
    const text = this.trimmed(name, "O nome do usuário");
    if (!USER_NAME.test(text)) {
      throw new BadRequestException("O nome do usuário usa letras, números e _+=,.@-, de 1 a 64 caracteres.");
    }
    return text;
  }

  private policyName(name: string): string {
    const text = this.trimmed(name, "O nome da policy");
    if (!POLICY_NAME.test(text)) {
      throw new BadRequestException("O nome da policy usa letras, números e _+=,.@-, de 1 a 128 caracteres.");
    }
    return text;
  }

  private action(value: string): string {
    const text = this.trimmed(value, "A ação");
    if (!ACTION.test(text)) {
      throw new BadRequestException("A ação tem o formato serviço:Operação, como s3:ListBucket.");
    }
    return text;
  }

  private resource(value: string): string {
    const text = this.trimmed(value, "O recurso");
    if (!text.startsWith("arn:") || text.length > 1024) {
      throw new BadRequestException("O recurso é um ARN, como arn:aws:s3:::estudos-bucket.");
    }
    return text;
  }

  private policyArn(value: string): string {
    const text = this.trimmed(value, "O ARN da policy");
    if (!text.startsWith("arn:aws:iam::") || !text.includes(":policy/") || text.length > 2048) {
      throw new BadRequestException("O ARN da policy identifica a policy criada.");
    }
    return text;
  }

  private trimmed(value: string, label: string): string {
    if (typeof value !== "string") throw new BadRequestException(`${label} precisa ser texto.`);
    const text = value.trim();
    if (!text) throw new BadRequestException(`${label} precisa ser texto.`);
    return text;
  }

  private isMissing(error: unknown): boolean {
    return error instanceof Error && error.name === "NoSuchEntityException";
  }

  private async run<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      throw this.toHttpError(error);
    }
  }

  private toHttpError(error: unknown): Error {
    if (
      error instanceof BadRequestException ||
      error instanceof ConflictException ||
      error instanceof NotFoundException ||
      error instanceof UnauthorizedException ||
      error instanceof ForbiddenException
    ) {
      return error;
    }
    if (!(error instanceof Error)) return new ServiceUnavailableException("O destino do IAM não está respondendo.");
    const code = "code" in error && typeof error.code === "string" ? error.code : "";
    if (
      error.name === "TimeoutError" ||
      /ECONNREFUSED|ENOTFOUND|ECONNRESET|fetch failed|socket hang up/i.test(`${code} ${error.message}`)
    ) {
      return new ServiceUnavailableException("O destino do IAM não está respondendo.");
    }
    if (this.isMissing(error)) return new NotFoundException("Esse usuário ou essa policy não existe.");
    if (error.name === "EntityAlreadyExistsException") {
      return new ConflictException(/policy/i.test(error.message) ? "Essa policy já existe." : "Esse usuário já existe.");
    }
    if (error.name === "DeleteConflictException") {
      return new ConflictException(
        /polic/i.test(error.message)
          ? "As policies anexadas precisam ser removidas antes."
          : "A policy não pode estar anexada.",
      );
    }
    if (error.name === "MalformedPolicyDocumentException") {
      return new BadRequestException("O destino recusou o documento da policy.");
    }
    if (error.name === "InvalidInputException" || error.name === "ValidationException") {
      return new BadRequestException("O destino recusou o nome ou o documento.");
    }
    if (error.name === "AccessDeniedException" || error.name === "AccessDenied") {
      return new ForbiddenException("A chave não tem permissão para esta operação.");
    }
    if (error.name === "UnrecognizedClientException" || error.name === "InvalidSignatureException") {
      return new UnauthorizedException("A chave de acesso foi recusada.");
    }
    return new BadRequestException(error.message);
  }
}
