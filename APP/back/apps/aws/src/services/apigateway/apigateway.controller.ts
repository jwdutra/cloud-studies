import { Body, Controller, Delete, Get, HttpCode, Param, Post } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  ApiCreatedDto,
  ApiDetailDto,
  ApiListDto,
  ConsumptionDto,
  CreateApiDto,
  DeletedDto,
  MessageConsumedDto,
  SendMessageDto,
} from "./apigateway.dto";
import { ApigatewayService } from "./apigateway.service";

@ApiTags("apigatewayv2")
@Controller("apigatewayv2")
export class ApigatewayController {
  constructor(private readonly apis: ApigatewayService) {}

  @Get("apis")
  @ApiOperation({ summary: "Lista as HTTP APIs. Equivale a aws apigatewayv2 get-apis." })
  @ApiOkResponse({ type: ApiListDto })
  async listApis(): Promise<ApiListDto> {
    return { apis: await this.apis.listApis() };
  }

  @Post("apis")
  @HttpCode(201)
  @ApiOperation({
    summary:
      "Cria a HTTP API apontando para a Lambda que consome a mensagem. Cria ola-http se precisar e autoriza o API Gateway. Equivale a aws apigatewayv2 create-api --target.",
  })
  @ApiOkResponse({ type: ApiCreatedDto })
  createApi(@Body() body: CreateApiDto): Promise<ApiCreatedDto> {
    return this.apis.createApi(body?.name ?? "", body?.functionName);
  }

  @Get("apis/:name")
  @ApiOperation({
    summary: "Mostra o id, a URL local e a função integrada. Equivale a aws apigatewayv2 get-api e get-integrations.",
  })
  @ApiOkResponse({ type: ApiDetailDto })
  getApi(@Param("name") name: string): Promise<ApiDetailDto> {
    return this.apis.getApi(name);
  }

  @Delete("apis/:name")
  @ApiOperation({ summary: "Apaga a API. Equivale a aws apigatewayv2 delete-api." })
  @ApiOkResponse({ type: DeletedDto })
  async deleteApi(@Param("name") name: string): Promise<DeletedDto> {
    await this.apis.deleteApi(name);
    return { deleted: true };
  }

  @Post("apis/:name/messages")
  @ApiOperation({
    summary: "Envia a mensagem na URL local da API. O gateway chama a Lambda, que consome o corpo. Equivale ao curl do estudo.",
  })
  @ApiOkResponse({ type: MessageConsumedDto })
  sendMessage(@Param("name") name: string, @Body() body: SendMessageDto): Promise<MessageConsumedDto> {
    return this.apis.sendMessage(name, body?.message ?? "");
  }

  @Get("apis/:name/consumo")
  @ApiOperation({
    summary: "Lê no log da função a mensagem que o API Gateway entregou. Equivale a aws logs filter-log-events.",
  })
  @ApiOkResponse({ type: ConsumptionDto })
  consumption(@Param("name") name: string): Promise<ConsumptionDto> {
    return this.apis.consumption(name);
  }
}
