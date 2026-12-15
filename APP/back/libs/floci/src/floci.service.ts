import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { HealthResponseDto, ServiceResponseDto, ServiceStateDto } from "./floci.dto";
import { FLOCI_OPTIONS, FlociOptions } from "./floci.options";
import { ActiveTarget, TargetService } from "./target.service";

interface FlociHealthBody {
  status?: string;
  version?: string;
  edition?: string;
  services?: Record<string, string>;
}

@Injectable()
export class FlociService {
  constructor(
    @Inject(FLOCI_OPTIONS) private readonly options: FlociOptions,
    private readonly targets: TargetService,
  ) {}

  async getHealth(): Promise<HealthResponseDto> {
    const active = this.targets.current();
    if (active.mode === "cloud") return this.cloudHealth(active);
    return this.localHealth();
  }

  async getService(name: string): Promise<ServiceResponseDto> {
    const health = await this.getHealth();
    const found = health.services.find((service) => service.name === name);
    if (health.status === "up" && !found) {
      const message =
        health.targetMode === "cloud"
          ? `Serviço ${name} não entra no apontamento de nuvem. A lista completa aparece com o Floci local.`
          : `Serviço ${name} não existe nesta nuvem.`;
      throw new NotFoundException(message);
    }
    return {
      cloud: this.options.cloud,
      name,
      state: found?.state ?? "down",
      implemented: (this.options.implementedServices ?? []).includes(name),
    };
  }

  private async localHealth(): Promise<HealthResponseDto> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 2000);
    try {
      const response = await fetch(`${this.options.emulatorUrl}/_floci/health`, {
        signal: controller.signal,
      });
      if (!response.ok) return this.down("local", this.options.emulatorUrl, null);
      const body = (await response.json()) as FlociHealthBody;
      const implemented = new Set(this.options.implementedServices ?? []);
      const services = Object.entries(body.services ?? {})
        .map(
          ([name, state]): ServiceStateDto => ({
            name,
            state: String(state),
            implemented: implemented.has(name),
          }),
        )
        .sort((left, right) => left.name.localeCompare(right.name));
      return {
        cloud: this.options.cloud,
        status: "up",
        version: body.version ?? null,
        edition: body.edition ?? null,
        emulatorUrl: this.options.emulatorUrl,
        targetMode: "local",
        targetUrl: this.options.emulatorUrl,
        detail: null,
        serviceCount: services.length,
        services,
      };
    } catch {
      return this.down("local", this.options.emulatorUrl, null);
    } finally {
      clearTimeout(timer);
    }
  }

  private async cloudHealth(active: ActiveTarget): Promise<HealthResponseDto> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      await fetch(active.endpoint, { method: "GET", signal: controller.signal, redirect: "manual" });
      const services = (this.options.implementedServices ?? []).map(
        (name): ServiceStateDto => ({ name, state: "running", implemented: true }),
      );
      return {
        cloud: this.options.cloud,
        status: "up",
        version: null,
        edition: null,
        emulatorUrl: this.options.emulatorUrl,
        targetMode: "cloud",
        targetUrl: active.endpoint,
        detail: null,
        serviceCount: services.length,
        services,
      };
    } catch {
      return this.down("cloud", active.endpoint, "O endereço da nuvem não respondeu.");
    } finally {
      clearTimeout(timer);
    }
  }

  private down(mode: "local" | "cloud", targetUrl: string, detail: string | null): HealthResponseDto {
    return {
      cloud: this.options.cloud,
      status: "down",
      version: null,
      edition: null,
      emulatorUrl: this.options.emulatorUrl,
      targetMode: mode,
      targetUrl,
      detail,
      serviceCount: 0,
      services: [],
    };
  }
}
