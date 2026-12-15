import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { BadRequestException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import { TargetService, type ActiveTarget } from "../../../../../libs/floci/src/target.service";
import { CommandResultDto } from "./cli.dto";

const MAX_COMMAND = 4000;
const MAX_OUTPUT = 200_000;
const TIMEOUT_MS = 45_000;

@Injectable()
export class CliService {
  constructor(private readonly targets: TargetService) {}

  run(raw: string): Promise<CommandResultDto> {
    const command = this.command(raw);
    const target = this.targets.current();
    const work = join(process.cwd(), "data", "cli");
    mkdirSync(work, { recursive: true });
    this.writeFiles(work, target);
    return this.spawnCommand(command, work, target);
  }

  private command(raw: string): string {
    if (typeof raw !== "string") throw new BadRequestException("Escreva um comando.");
    const command = raw.trim();
    if (!command) throw new BadRequestException("Escreva um comando.");
    if (command.length > MAX_COMMAND) throw new BadRequestException("O comando passa de 4000 caracteres.");
    if (/[\r\n\0]/.test(command)) throw new BadRequestException("O comando fica em uma linha.");
    return command;
  }

  private writeFiles(work: string, target: ActiveTarget): void {
    const config = [
      "[default]",
      `region = ${target.region}`,
      "output = json",
      "cli_pager =",
      ...(target.forcePathStyle ? ["s3 =", "    addressing_style = path"] : []),
      "",
    ].join("\n");
    const credentials = [
      "[default]",
      `aws_access_key_id = ${target.accessKeyId}`,
      `aws_secret_access_key = ${target.secretAccessKey}`,
      "",
    ].join("\n");
    writeFileSync(join(work, "config"), config, { mode: 0o600 });
    writeFileSync(join(work, "credentials"), credentials, { mode: 0o600 });
  }

  private environment(work: string, target: ActiveTarget): NodeJS.ProcessEnv {
    const path = ["/opt/homebrew/bin", "/usr/local/bin", process.env.PATH, "/usr/bin", "/bin"]
      .filter((entry): entry is string => Boolean(entry))
      .join(":");
    return {
      PATH: path,
      HOME: work,
      LANG: "C.UTF-8",
      TMPDIR: process.env.TMPDIR ?? "/tmp",
      AWS_CONFIG_FILE: join(work, "config"),
      AWS_SHARED_CREDENTIALS_FILE: join(work, "credentials"),
      AWS_ACCESS_KEY_ID: target.accessKeyId,
      AWS_SECRET_ACCESS_KEY: target.secretAccessKey,
      AWS_DEFAULT_REGION: target.region,
      AWS_ENDPOINT_URL: target.endpoint,
      AWS_PAGER: "",
      AWS_CLI_AUTO_PROMPT: "off",
      AWS_EC2_METADATA_DISABLED: "true",
    };
  }

  private spawnCommand(command: string, work: string, target: ActiveTarget): Promise<CommandResultDto> {
    return new Promise((resolve, reject) => {
      let stdout = "";
      let stderr = "";
      let truncated = false;
      let timedOut = false;
      let settled = false;

      const child = spawn("/bin/bash", ["-c", command], {
        cwd: work,
        env: this.environment(work, target),
      });

      const finish = (exitCode: number | null) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({
          command,
          exitCode,
          stdout,
          stderr,
          timedOut,
          truncated,
          endpoint: target.endpoint,
          region: target.region,
          workdir: "data/cli",
        });
      };

      const timer = setTimeout(() => {
        timedOut = true;
        stderr = this.append(stderr, "O comando passou de 45 segundos e foi interrompido.");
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
        reject(new ServiceUnavailableException("O terminal não conseguiu executar o comando."));
      });
      child.on("close", (code) => finish(code));
    });
  }

  private append(current: string, line: string): string {
    if (!current) return line;
    return current.endsWith("\n") ? `${current}${line}` : `${current}\n${line}`;
  }
}
