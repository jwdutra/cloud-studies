import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CreatePolicyDto,
  CreateUserDto,
  DeletedDto,
  PolicyArnDto,
  PolicyDetailDto,
  PolicyListDto,
  UserDetailDto,
  UserListDto,
} from "./iam.dto";
import { IamService } from "./iam.service";

@ApiTags("iam")
@Controller("iam")
export class IamController {
  constructor(private readonly iam: IamService) {}

  @Get("users")
  @ApiOperation({ summary: "Lista os usuários. Equivale a aws iam list-users." })
  @ApiOkResponse({ type: UserListDto })
  async listUsers(): Promise<UserListDto> {
    return { users: await this.iam.listUsers() };
  }

  @Post("users")
  @HttpCode(201)
  @ApiOperation({ summary: "Cria o usuário. Equivale a aws iam create-user." })
  @ApiOkResponse({ type: UserDetailDto })
  createUser(@Body() body: CreateUserDto): Promise<UserDetailDto> {
    return this.iam.createUser(body?.name ?? "");
  }

  @Get("users/:name")
  @ApiOperation({ summary: "Mostra o usuário e o ARN. Equivale a aws iam get-user." })
  @ApiOkResponse({ type: UserDetailDto })
  getUser(@Param("name") name: string): Promise<UserDetailDto> {
    return this.iam.getUser(name);
  }

  @Delete("users/:name")
  @ApiOperation({ summary: "Apaga o usuário. As policies anexadas precisam ser removidas antes." })
  @ApiOkResponse({ type: DeletedDto })
  async deleteUser(@Param("name") name: string): Promise<DeletedDto> {
    await this.iam.deleteUser(name);
    return { deleted: true };
  }

  @Get("users/:name/policies")
  @ApiOperation({ summary: "Lista as policies anexadas ao usuário. Equivale a aws iam list-attached-user-policies." })
  @ApiOkResponse({ type: PolicyListDto })
  async listAttached(@Param("name") name: string): Promise<PolicyListDto> {
    return { policies: await this.iam.listAttached(name) };
  }

  @Post("users/:name/policies")
  @HttpCode(200)
  @ApiOperation({ summary: "Anexa a policy ao usuário. Equivale a aws iam attach-user-policy." })
  @ApiOkResponse({ type: PolicyListDto })
  async attach(@Param("name") name: string, @Body() body: PolicyArnDto): Promise<PolicyListDto> {
    return { policies: await this.iam.attach(name, body?.arn ?? "") };
  }

  @Delete("users/:name/policies")
  @ApiOperation({ summary: "Remove a policy do usuário. A policy continua existindo." })
  @ApiOkResponse({ type: PolicyListDto })
  async detach(@Param("name") name: string, @Body() body: PolicyArnDto): Promise<PolicyListDto> {
    return { policies: await this.iam.detach(name, body?.arn ?? "") };
  }

  @Get("policies")
  @ApiOperation({ summary: "Lista as policies criadas aqui. Equivale a aws iam list-policies --scope Local." })
  @ApiOkResponse({ type: PolicyListDto })
  async listPolicies(): Promise<PolicyListDto> {
    return { policies: await this.iam.listPolicies() };
  }

  @Post("policies")
  @HttpCode(201)
  @ApiOperation({ summary: "Cria a policy e devolve o ARN. Equivale a aws iam create-policy." })
  @ApiOkResponse({ type: PolicyDetailDto })
  createPolicy(@Body() body: CreatePolicyDto): Promise<PolicyDetailDto> {
    return this.iam.createPolicy(body ?? { name: "", action: "", resource: "" });
  }

  @Get("policy")
  @ApiOperation({ summary: "Mostra a policy e o ARN. Equivale a aws iam get-policy." })
  @ApiOkResponse({ type: PolicyDetailDto })
  getPolicy(@Query("arn") arn?: string | string[]): Promise<PolicyDetailDto> {
    const value = Array.isArray(arn) ? arn[0] : arn;
    return this.iam.getPolicy(value ?? "");
  }

  @Delete("policy")
  @ApiOperation({ summary: "Apaga a policy. Ela não pode estar anexada." })
  @ApiOkResponse({ type: DeletedDto })
  async deletePolicy(@Body() body: PolicyArnDto): Promise<DeletedDto> {
    await this.iam.deletePolicy(body?.arn ?? "");
    return { deleted: true };
  }
}
