import { ApiProperty } from "@nestjs/swagger";

export class CreateTableDto {
  @ApiProperty({ example: "Usuarios", description: "Nome da tabela, como em aws dynamodb create-table." })
  name: string;
}

export class PutItemDto {
  @ApiProperty({ example: "1", description: "Valor da chave id. No item da CLI, o tipo S indica texto." })
  id: string;

  @ApiProperty({ example: "Ana", description: "Atributo nome, também texto." })
  nome: string;
}

export class DeleteItemDto {
  @ApiProperty({ example: "1", description: "Chave do item, como o --key do aws dynamodb delete-item." })
  id: string;
}

export class TableItemDto {
  @ApiProperty({ example: "Usuarios" })
  name: string;
}

export class TableListDto {
  @ApiProperty({ type: [TableItemDto] })
  tables: TableItemDto[];
}

export class TableDetailDto {
  @ApiProperty({ example: "Usuarios" })
  name: string;

  @ApiProperty({ example: "ACTIVE" })
  status: string;

  @ApiProperty({ example: "ativa" })
  statusLabel: string;

  @ApiProperty({ example: "id" })
  keyAttribute: string;

  @ApiProperty({ example: "S" })
  keyType: string;

  @ApiProperty({ example: "texto" })
  keyTypeLabel: string;

  @ApiProperty({ example: "PAY_PER_REQUEST" })
  billingMode: string;

  @ApiProperty({ example: "sob demanda" })
  billingLabel: string;

  @ApiProperty({ example: 1, description: "Contagem aproximada devolvida pelo describe-table." })
  itemCount: number;
}

export class ItemDto {
  @ApiProperty({ example: "1" })
  id: string;

  @ApiProperty({ example: "Ana" })
  nome: string;
}

export class ItemListDto {
  @ApiProperty({ example: "Usuarios" })
  table: string;

  @ApiProperty({ type: [ItemDto] })
  items: ItemDto[];
}

export class DeletedDto {
  @ApiProperty({ example: true })
  deleted: boolean;
}
