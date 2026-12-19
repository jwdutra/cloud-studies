import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import { TerraformFileDto, TerraformRunDto, TerraformStatusDto } from "./terraform.dto";

const FILE_NAME = /^[A-Za-z0-9._-]+\.tf$/;
const MAX_FILE = 64_000;
const MAX_FILES = 20;
const MAX_OUTPUT = 200_000;
const TIMEOUT_MS = 180_000;
const CONTAINER = "cloud-studies-terraform";
const ACTIONS = new Set(["start", "stop", "status", "init", "fmt", "validate", "plan", "apply", "destroy", "show", "state"]);

@Injectable()
export class TerraformService {
  async status(): Promise<TerraformStatusDto> {
    const running = await this.containerRunning();
    return {
      running,
      stateLabel: running ? "em execução" : "parado",
      floci: await this.flociReady(),
      workdir: "TERRAFORM",
      files: this.fileNames(),
    };
  }

  listFiles(): TerraformFileDto[] {
    return this.fileNames().map((name) => this.getFile(name));
  }

  getFile(name: string): TerraformFileDto {
    const file = this.fileName(name);
    const path = join(this.workspace(), file);
    if (!existsSync(path)) throw new NotFoundException("Esse arquivo não existe.");
    return { name: file, content: readFileSync(path, "utf8") };
  }

  saveFiles(files: TerraformFileDto[]): TerraformFileDto[] {
    if (!Array.isArray(files) || files.length === 0) {
      throw new BadRequestException("Envie ao menos um arquivo .tf.");
    }
    if (files.length > MAX_FILES) {
      throw new BadRequestException(`A pasta aceita até ${MAX_FILES} arquivos .tf.`);
    }
    const workspace = this.workspace();
    mkdirSync(workspace, { recursive: true });
    const saved: TerraformFileDto[] = [];
    const seen = new Set<string>();
    for (const item of files) {
      const name = this.fileName(item?.name ?? "");
      if (seen.has(name)) throw new BadRequestException("O mesmo arquivo apareceu duas vezes.");
      seen.add(name);
      const content = this.fileContent(item?.content);
      writeFileSync(join(workspace, name), content, "utf8");
      saved.push({ name, content });
    }
    return saved.sort((left, right) => left.name.localeCompare(right.name));
  }

  deleteFile(name: string): void {
    const file = this.fileName(name);
    const path = join(this.workspace(), file);
    if (!existsSync(path)) throw new NotFoundException("Esse arquivo não existe.");
    unlinkSync(path);
  }

  async run(action: string, argument?: string): Promise<TerraformRunDto> {
    const chosen = this.action(action);
    const args = this.arguments(chosen, argument);
    const command = ["./start-terraform.sh", ...args].join(" ");
    const result = await this.spawnScript(args);
    return { command, action: chosen, ...result };
  }

  private workspace(): string {
    return join(this.projectRoot(), "TERRAFORM");
  }

  private projectRoot(): string {
    let dir = process.cwd();
    for (let attempt = 0; attempt < 6; attempt += 1) {
      if (existsSync(join(dir, "start-terraform.sh"))) return dir;
      const parent = dirname(dir);
      if (parent === dir) break;
      dir = parent;
    }
    throw new ServiceUnavailableException("Não encontrei o script start-terraform.sh.");
  }

  private fileNames(): string[] {
    const workspace = this.workspace();
    if (!existsSync(workspace)) return [];
    return readdirSync(workspace)
      .filter((name) => FILE_NAME.test(name))
      .sort((left, right) => left.localeCompare(right));
  }

  private fileName(name: string): string {
    if (typeof name !== "string") throw new BadRequestException("O nome do arquivo precisa ser texto.");
    const file = name.trim();
    if (!FILE_NAME.test(file)) {
      throw new BadRequestException("O arquivo usa letras, números, ponto, hífen e sublinhado, e termina em .tf.");
    }
    return file;
  }

  private fileContent(content: string | undefined): string {
    if (typeof content !== "string") throw new BadRequestException("O código do arquivo precisa ser texto.");
    if (content.length > MAX_FILE) {
      throw new BadRequestException(`O arquivo é um texto de até ${MAX_FILE} caracteres.`);
    }
    return content;
  }

  private action(action: string): string {
    if (typeof action !== "string") throw new BadRequestException("A ação precisa ser texto.");
    const value = action.trim();
    if (!ACTIONS.has(value)) {
      throw new BadRequestException("A ação é start, stop, status, init, fmt, validate, plan, apply, destroy, show ou state.");
    }
    return value;
  }

  private arguments(action: string, argument?: string): string[] {
    if (action !== "state") {
      if (argument !== undefined && argument !== null && String(argument).trim() !== "") {
        throw new BadRequestException("Só o comando state recebe um complemento.");
      }
      if (action === "apply" || action === "destroy") return [action, "-auto-approve"];
      return [action];
    }
    const extra = argument === undefined || argument === null || argument === "" ? "list" : String(argument).trim();
    if (extra !== "list") throw new BadRequestException("Neste exemplo o state aceita só list.");
    return ["state", "list"];
  }

  private spawnScript(args: string[]): Promise<Omit<TerraformRunDto, "command" | "action">> {
    const root = this.projectRoot();
    const script = join(root, "start-terraform.sh");
    return new Promise((resolve, reject) => {
      let stdout = "";
      let stderr = "";
      let truncated = false;
      let timedOut = false;
      let settled = false;

      const child = spawn("/bin/bash", [script, ...args], {
        cwd: root,
        env: {
          PATH: ["/opt/homebrew/bin", "/usr/local/bin", process.env.PATH, "/usr/bin", "/bin"]
            .filter((entry): entry is string => Boolean(entry))
            .join(":"),
          HOME: process.env.HOME ?? root,
          LANG: "C.UTF-8",
        },
      });

      const finish = (exitCode: number | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          exitCode,
          stdout: this.plain(stdout),
          stderr: this.plain(stderr),
          timedOut,
          truncated,
        });
      };

      const timer = setTimeout(() => {
        timedOut = true;
        stderr = this.append(stderr, "O comando passou de 180 segundos e foi interrompido.");
        child.kill("SIGKILL");
      }, TIMEOUT_MS);

      const take = (current: string, chunk: Buffer): string => {
        if (current.length >= MAX_OUTPUT) {
          truncated = true;
          return current;
        }
        const next = current + chunk.toString("utf8");
        if (next.length > MAX_OUTPUT) {
          truncated = true;
          return next.slice(0, MAX_OUTPUT);
        }
        return next;
      };

      child.stdout.on("data", (chunk: Buffer) => {
        stdout = take(stdout, chunk);
        if (truncated) child.kill("SIGKILL");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr = take(stderr, chunk);
        if (truncated) child.kill("SIGKILL");
      });
      child.on("error", () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(new ServiceUnavailableException("O script do Terraform não conseguiu executar."));
      });
      child.on("close", (code) => finish(code));
    });
  }

  private containerRunning(): Promise<boolean> {
    return this.probe("docker", ["inspect", "-f", "{{.State.Running}}", CONTAINER]).then((result) => result.stdout.trim() === "true");
  }

  private flociReady(): Promise<boolean> {
    return this.probe("curl", ["-fsS", "-o", "/dev/null", "--max-time", "2", "http://localhost:4566/_floci/health"]).then(
      (result) => result.exitCode === 0,
    );
  }

  private probe(command: string, args: string[]): Promise<{ exitCode: number | null; stdout: string }> {
    return new Promise((resolve) => {
      const child = spawn(command, args, {
        env: {
          PATH: ["/opt/homebrew/bin", "/usr/local/bin", process.env.PATH, "/usr/bin", "/bin"]
            .filter((entry): entry is string => Boolean(entry))
            .join(":"),
        },
      });
      let stdout = "";
      child.stdout.on("data", (chunk: Buffer) => {
        stdout += chunk.toString("utf8");
      });
      child.on("error", () => resolve({ exitCode: 1, stdout: "" }));
      child.on("close", (code) => resolve({ exitCode: code, stdout }));
    });
  }

  private plain(value: string): string {
    return value.replace(/\u001b\[[0-9;]*m/g, "");
  }

  private append(current: string, line: string): string {
    if (!current) return line;
    return current.endsWith("\n") ? `${current}${line}` : `${current}\n${line}`;
  }
}
