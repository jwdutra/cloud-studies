import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { CommandResultDto, RunCommandDto } from "./cli.dto";
import { CliService } from "./cli.service";

@ApiTags("cli")
@Controller("cli")
export class CliController {
  constructor(private readonly cli: CliService) {}

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary: "Executa uma linha da AWS CLI no destino atual. O ambiente é o do painel: Floci local ou o endereço gravado.",
  })
  @ApiOkResponse({ type: CommandResultDto })
  run(@Body() body: RunCommandDto): Promise<CommandResultDto> {
    return this.cli.run(body?.command ?? "");
  }
}
