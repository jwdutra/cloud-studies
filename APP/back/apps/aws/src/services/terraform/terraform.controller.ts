import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  DeletedTerraformFileDto,
  RunTerraformDto,
  SaveTerraformFilesDto,
  TerraformFileDto,
  TerraformFileListDto,
  TerraformRunDto,
  TerraformStatusDto,
} from "./terraform.dto";
import { TerraformService } from "./terraform.service";

@ApiTags("terraform")
@Controller("terraform")
export class TerraformController {
  constructor(private readonly terraform: TerraformService) {}

  @Get()
  @ApiOperation({ summary: "Mostra se o container do Terraform está no ar e quais .tf estão na pasta TERRAFORM." })
  @ApiOkResponse({ type: TerraformStatusDto })
  status(): Promise<TerraformStatusDto> {
    return this.terraform.status();
  }

  @Get("files")
  @ApiOperation({ summary: "Lê os arquivos .tf da pasta TERRAFORM." })
  @ApiOkResponse({ type: TerraformFileListDto })
  listFiles(): TerraformFileListDto {
    return { files: this.terraform.listFiles() };
  }

  @Get("files/:name")
  @ApiOperation({ summary: "Lê um arquivo .tf da pasta TERRAFORM." })
  @ApiOkResponse({ type: TerraformFileDto })
  getFile(@Param("name") name: string): TerraformFileDto {
    return this.terraform.getFile(name);
  }

  @Put("files")
  @ApiOperation({ summary: "Grava os arquivos .tf na pasta TERRAFORM. O apply seguinte usa esse código." })
  @ApiOkResponse({ type: TerraformFileListDto })
  saveFiles(@Body() body: SaveTerraformFilesDto): TerraformFileListDto {
    return { files: this.terraform.saveFiles(body?.files ?? []) };
  }

  @Delete("files/:name")
  @ApiOperation({ summary: "Apaga um arquivo .tf da pasta TERRAFORM." })
  @ApiOkResponse({ type: DeletedTerraformFileDto })
  deleteFile(@Param("name") name: string): DeletedTerraformFileDto {
    this.terraform.deleteFile(name);
    return { deleted: true };
  }

  @Post("run")
  @HttpCode(200)
  @ApiOperation({
    summary: "Executa ./start-terraform.sh. Apply e destroy seguem sem confirmação, porque o painel não tem terminal interativo.",
  })
  @ApiOkResponse({ type: TerraformRunDto })
  run(@Body() body: RunTerraformDto): Promise<TerraformRunDto> {
    return this.terraform.run(body?.action ?? "", body?.argument);
  }
}
