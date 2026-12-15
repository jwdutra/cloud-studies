import { Body, Controller, Get, Param, Put } from "@nestjs/common";
import { ApiOkResponse, ApiOperation, ApiTags } from "@nestjs/swagger";
import { HealthResponseDto, ServiceResponseDto } from "./floci.dto";
import { FlociService } from "./floci.service";
import { TargetViewDto, UpdateTargetDto } from "./target.dto";
import { TargetService } from "./target.service";

@ApiTags("floci")
@Controller()
export class FlociController {
  constructor(
    private readonly floci: FlociService,
    private readonly targets: TargetService,
  ) {}

  @Get("health")
  @ApiOperation({ summary: "Status do destino atual e lista de serviços" })
  @ApiOkResponse({ type: HealthResponseDto })
  getHealth(): Promise<HealthResponseDto> {
    return this.floci.getHealth();
  }

  @Get("target")
  @ApiOperation({ summary: "Apontamento gravado no JSON local. A chave secreta não é devolvida." })
  @ApiOkResponse({ type: TargetViewDto })
  getTarget(): TargetViewDto {
    return this.targets.view();
  }

  @Put("target")
  @ApiOperation({ summary: "Grava o apontamento no JSON local e passa a usá-lo nas operações." })
  @ApiOkResponse({ type: TargetViewDto })
  updateTarget(@Body() body: UpdateTargetDto): TargetViewDto {
    return this.targets.update(body);
  }

  @Get("services/:name")
  @ApiOperation({ summary: "Estado de um serviço. A operação ainda não está implementada." })
  @ApiOkResponse({ type: ServiceResponseDto })
  getService(@Param("name") name: string): Promise<ServiceResponseDto> {
    return this.floci.getService(name);
  }
}
