import { mkdirSync, readFileSync, writeFileSync } from "fs";
import { join } from "path";
import { BadRequestException, Inject, Injectable } from "@nestjs/common";
import { FLOCI_OPTIONS, FlociOptions } from "./floci.options";
import { TargetViewDto, UpdateTargetDto } from "./target.dto";

export interface ActiveTarget {
  mode: "local" | "cloud";
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

interface StoredTarget {
  mode: "local" | "cloud";
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
}

@Injectable()
export class TargetService {
  private state: StoredTarget;

  constructor(@Inject(FLOCI_OPTIONS) private readonly options: FlociOptions) {
    this.state = this.read();
  }

  view(): TargetViewDto {
    const active = this.current();
    return {
      mode: this.state.mode,
      localUrl: this.options.emulatorUrl,
      endpoint: this.state.endpoint,
      region: this.state.region,
      accessKeyId: this.state.accessKeyId,
      hasSecret: this.state.secretAccessKey.length > 0,
      activeUrl: active.endpoint,
      file: this.relativeFile(),
    };
  }

  current(): ActiveTarget {
    if (this.state.mode === "cloud" && this.acceptableEndpoint(this.state.endpoint)) {
      return {
        mode: "cloud",
        endpoint: this.state.endpoint,
        region: this.state.region,
        accessKeyId: this.state.accessKeyId,
        secretAccessKey: this.state.secretAccessKey,
        forcePathStyle: this.usesPathStyle(this.state.endpoint),
      };
    }
    return {
      mode: "local",
      endpoint: this.options.emulatorUrl,
      region: "us-east-1",
      accessKeyId: "test",
      secretAccessKey: "test",
      forcePathStyle: true,
    };
  }

  update(input: UpdateTargetDto): TargetViewDto {
    const mode = input?.mode;
    if (mode !== "local" && mode !== "cloud") {
      throw new BadRequestException("O apontamento é local ou nuvem.");
    }
    const endpoint = this.endpoint(input?.endpoint ?? this.state.endpoint, mode);
    const region = this.region(input?.region ?? this.state.region);
    const accessKeyId = this.accessKey(input?.accessKeyId ?? this.state.accessKeyId);
    const secretAccessKey = this.secret(input?.secretAccessKey, this.state.secretAccessKey);
    this.state = { mode, endpoint, region, accessKeyId, secretAccessKey };
    this.write();
    return this.view();
  }

  private read(): StoredTarget {
    const defaults = this.defaults();
    try {
      const parsed = JSON.parse(readFileSync(this.absoluteFile(), "utf8")) as Partial<StoredTarget>;
      const mode = parsed.mode === "cloud" ? "cloud" : "local";
      const endpoint = typeof parsed.endpoint === "string" ? parsed.endpoint.trim().replace(/\/$/, "") : "";
      const region =
        typeof parsed.region === "string" && /^[a-z0-9-]{1,32}$/.test(parsed.region) ? parsed.region : "us-east-1";
      const accessKeyId =
        typeof parsed.accessKeyId === "string" && parsed.accessKeyId.trim() ? parsed.accessKeyId.trim() : "test";
      const secretAccessKey =
        typeof parsed.secretAccessKey === "string" && parsed.secretAccessKey ? parsed.secretAccessKey : "test";
      if (mode === "cloud" && !this.acceptableEndpoint(endpoint)) return defaults;
      return { mode, endpoint, region, accessKeyId, secretAccessKey };
    } catch {
      return defaults;
    }
  }

  private write(): void {
    const file = this.absoluteFile();
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, `${JSON.stringify(this.state, null, 2)}\n`, { mode: 0o600 });
  }

  private defaults(): StoredTarget {
    return {
      mode: "local",
      endpoint: "",
      region: "us-east-1",
      accessKeyId: "test",
      secretAccessKey: "test",
    };
  }

  private endpoint(value: string, mode: "local" | "cloud"): string {
    const endpoint = value.trim().replace(/\/$/, "");
    if (!endpoint) {
      if (mode === "local") return "";
      throw new BadRequestException("Informe o endereço da nuvem.");
    }
    if (!this.acceptableEndpoint(endpoint)) {
      throw new BadRequestException("O endereço precisa ser uma URL http ou https, sem usuário e senha na URL.");
    }
    return endpoint;
  }

  private acceptableEndpoint(endpoint: string): boolean {
    if (!endpoint || endpoint.length > 300) return false;
    try {
      const url = new URL(endpoint);
      return (url.protocol === "http:" || url.protocol === "https:") && !url.username && !url.password;
    } catch {
      return false;
    }
  }

  private region(value: string): string {
    const region = value.trim() || "us-east-1";
    if (!/^[a-z0-9-]{1,32}$/.test(region)) {
      throw new BadRequestException("A região usa letras minúsculas, números e hífen, como us-east-1.");
    }
    return region;
  }

  private accessKey(value: string): string {
    const accessKeyId = value.trim() || "test";
    if (accessKeyId.length > 128 || /[\r\n]/.test(accessKeyId)) {
      throw new BadRequestException("A chave de acesso precisa ser um texto de até 128 caracteres.");
    }
    return accessKeyId;
  }

  private secret(value: string | undefined, current: string): string {
    if (typeof value !== "string" || !value.trim()) return current || "test";
    if (value.length > 256 || /[\r\n]/.test(value)) {
      throw new BadRequestException("A chave secreta precisa ser um texto de até 256 caracteres.");
    }
    return value;
  }

  private usesPathStyle(endpoint: string): boolean {
    try {
      const host = new URL(endpoint).hostname;
      return host !== "amazonaws.com" && !host.endsWith(".amazonaws.com");
    } catch {
      return true;
    }
  }

  private relativeFile(): string {
    return `data/targets/${this.options.cloud}.json`;
  }

  private absoluteFile(): string {
    return join(process.cwd(), "data", "targets", `${this.options.cloud}.json`);
  }
}
