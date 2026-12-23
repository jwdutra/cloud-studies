import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CreateFunctionDto,
  DeletedDto,
  FunctionDetailDto,
  FunctionListDto,
  InvokeFunctionDto,
  InvokeResultDto,
  UpdateTimeoutDto,
} from "./lambda.dto";
import { LambdaService } from "./lambda.service";

@ApiTags("lambda")
@Controller("lambda")
export class LambdaController {
  constructor(private readonly lambda: LambdaService) {}

  @Get("functions")
  @ApiOperation({ summary: "Lista as funções. Equivale a aws lambda list-functions." })
  @ApiOkResponse({ type: FunctionListDto })
  async listFunctions(): Promise<FunctionListDto> {
    return { functions: await this.lambda.listFunctions() };
  }

  @Post("functions")
  @HttpCode(201)
  @ApiOperation({
    summary:
      "Cria a função com o handler de estudo em Python ou Node.js. Os exemplos s3, sqs, dynamodb, sns e http leem o bucket, a fila, a tabela, o aviso do tópico ou a mensagem HTTP. Equivale a empacotar o zip e a aws lambda create-function.",
  })
  @ApiOkResponse({ type: FunctionDetailDto })
  createFunction(@Body() body: CreateFunctionDto): Promise<FunctionDetailDto> {
    return this.lambda.createFunction(body?.name ?? "", body?.runtime, body?.example);
  }

  @Get("functions/:name")
  @ApiOperation({ summary: "Mostra a configuração da função. Equivale a aws lambda get-function." })
  @ApiOkResponse({ type: FunctionDetailDto })
  getFunction(@Param("name") name: string): Promise<FunctionDetailDto> {
    return this.lambda.getFunction(name);
  }

  @Put("functions/:name")
  @ApiOperation({
    summary: "Altera o timeout da função. Equivale a aws lambda update-function-configuration --timeout.",
  })
  @ApiOkResponse({ type: FunctionDetailDto })
  updateTimeout(@Param("name") name: string, @Body() body: UpdateTimeoutDto): Promise<FunctionDetailDto> {
    return this.lambda.updateTimeout(name, body?.timeout);
  }

  @Post("functions/:name/invoke")
  @HttpCode(200)
  @ApiOperation({ summary: "Invoca a função e devolve a resposta. Equivale a aws lambda invoke." })
  @ApiOkResponse({ type: InvokeResultDto })
  invoke(@Param("name") name: string, @Body() body: InvokeFunctionDto): Promise<InvokeResultDto> {
    return this.lambda.invoke(name, body ?? {});
  }

  @Delete("functions/:name")
  @ApiOperation({ summary: "Apaga a função. Equivale a aws lambda delete-function." })
  @ApiOkResponse({ type: DeletedDto })
  async deleteFunction(@Param("name") name: string): Promise<DeletedDto> {
    await this.lambda.deleteFunction(name);
    return { deleted: true };
  }
}
