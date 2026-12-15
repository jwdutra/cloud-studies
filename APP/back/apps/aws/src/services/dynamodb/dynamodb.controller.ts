import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  CreateTableDto,
  DeletedDto,
  DeleteItemDto,
  ItemDto,
  ItemListDto,
  PutItemDto,
  TableDetailDto,
  TableListDto,
} from "./dynamodb.dto";
import { DynamodbService } from "./dynamodb.service";

@ApiTags("dynamodb")
@Controller("dynamodb")
export class DynamodbController {
  constructor(private readonly dynamodb: DynamodbService) {}

  @Get("tables")
  @ApiOperation({ summary: "Lista as tabelas. Equivale a aws dynamodb list-tables." })
  @ApiOkResponse({ type: TableListDto })
  async listTables(): Promise<TableListDto> {
    return { tables: await this.dynamodb.listTables() };
  }

  @Post("tables")
  @HttpCode(201)
  @ApiOperation({
    summary: "Cria a tabela com a chave id em texto e capacidade sob demanda. Equivale a aws dynamodb create-table.",
  })
  @ApiOkResponse({ type: TableDetailDto })
  createTable(@Body() body: CreateTableDto): Promise<TableDetailDto> {
    return this.dynamodb.createTable(body?.name ?? "");
  }

  @Get("tables/:name")
  @ApiOperation({ summary: "Mostra o estado, a chave e a contagem. Equivale a aws dynamodb describe-table." })
  @ApiOkResponse({ type: TableDetailDto })
  getTable(@Param("name") name: string): Promise<TableDetailDto> {
    return this.dynamodb.getTable(name);
  }

  @Delete("tables/:name")
  @ApiOperation({ summary: "Apaga a tabela e os itens. Equivale a aws dynamodb delete-table." })
  @ApiOkResponse({ type: DeletedDto })
  async deleteTable(@Param("name") name: string): Promise<DeletedDto> {
    await this.dynamodb.deleteTable(name);
    return { deleted: true };
  }

  @Get("tables/:name/items")
  @ApiOperation({ summary: "Lista os itens da tabela. Equivale a aws dynamodb scan." })
  @ApiOkResponse({ type: ItemListDto })
  async listItems(@Param("name") name: string): Promise<ItemListDto> {
    return { table: name, items: await this.dynamodb.listItems(name) };
  }

  @Put("tables/:name/items")
  @ApiOperation({ summary: "Grava o item. Se a chave já existe, substitui o item. Equivale a aws dynamodb put-item." })
  @ApiOkResponse({ type: ItemDto })
  putItem(@Param("name") name: string, @Body() body: PutItemDto): Promise<ItemDto> {
    return this.dynamodb.putItem(name, body ?? { id: "", nome: "" });
  }

  @Get("tables/:name/item")
  @ApiOperation({ summary: "Lê o item pela chave id. Equivale a aws dynamodb get-item." })
  @ApiOkResponse({ type: ItemDto })
  getItem(@Param("name") name: string, @Query("id") id?: string | string[]): Promise<ItemDto> {
    const value = Array.isArray(id) ? id[0] : id;
    return this.dynamodb.getItem(name, value ?? "");
  }

  @Delete("tables/:name/item")
  @ApiOperation({ summary: "Apaga o item pela chave id. Equivale a aws dynamodb delete-item." })
  @ApiOkResponse({ type: DeletedDto })
  async deleteItem(@Param("name") name: string, @Body() body: DeleteItemDto): Promise<DeletedDto> {
    await this.dynamodb.deleteItem(name, body?.id ?? "");
    return { deleted: true };
  }
}
