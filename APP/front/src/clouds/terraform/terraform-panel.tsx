"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { cautionLink, fieldClass, livePill, primaryButton, quietPill, secondaryButton, textLink } from "@/lib/ui";
import {
  CommandJournal,
  ExampleTabs,
  TERRAFORM_REFERENCE,
  remember,
  type CommandEntry,
} from "@/clouds/aws/services/command-journal";

interface TerraformFile {
  name: string;
  content: string;
}

interface TerraformStatus {
  running: boolean;
  stateLabel: string;
  floci: boolean;
  workdir: string;
  files: string[];
}

interface TerraformRun {
  command: string;
  action: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  truncated: boolean;
}

const aws = cloudById("aws");
const api = aws ? `${aws.apiUrl}/terraform` : "";

const ACTIONS: { action: string; argument?: string; label: string; tone: "primary" | "secondary" | "caution" }[] = [
  { action: "start", label: "Iniciar", tone: "secondary" },
  { action: "init", label: "Init", tone: "secondary" },
  { action: "fmt", label: "Fmt", tone: "secondary" },
  { action: "validate", label: "Validate", tone: "secondary" },
  { action: "plan", label: "Plan", tone: "secondary" },
  { action: "apply", label: "Apply", tone: "primary" },
  { action: "state", argument: "list", label: "State list", tone: "secondary" },
  { action: "show", label: "Show", tone: "secondary" },
  { action: "destroy", label: "Destroy", tone: "caution" },
  { action: "stop", label: "Parar", tone: "caution" },
];

async function readError(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (typeof body.message === "string") return body.message;
    if (Array.isArray(body.message)) return body.message.join(" ");
  } catch {
    return "A operação falhou.";
  }
  return "A operação falhou.";
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as T;
}

function commandOf(action: string, argument?: string): string {
  return argument ? `./start-terraform.sh ${action} ${argument}` : `./start-terraform.sh ${action}`;
}

function outputOf(result: TerraformRun): string {
  const parts = [result.stdout, result.stderr].map((part) => part.trim()).filter(Boolean);
  if (result.timedOut) parts.push("O comando passou de 180 segundos e foi interrompido.");
  if (result.truncated) parts.push("A saída foi cortada.");
  if (parts.length === 0) return result.exitCode === 0 ? "Sem saída." : `Saiu com código ${result.exitCode}.`;
  return parts.join("\n");
}

function noteOf(result: TerraformRun): string {
  if (result.timedOut) return "O comando passou do tempo e foi interrompido.";
  if (result.exitCode === 0) return `O comando ${result.action} terminou.`;
  return `O comando ${result.action} saiu com código ${result.exitCode}.`;
}

export function TerraformPanel() {
  const [status, setStatus] = useState<TerraformStatus | null>(null);
  const [files, setFiles] = useState<TerraformFile[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("main.tf");
  const [draft, setDraft] = useState("");
  const [dirty, setDirty] = useState(false);
  const [output, setOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [tab, setTab] = useState<"painel" | "comandos">("painel");

  const current = useMemo(() => files.find((file) => file.name === selected) ?? null, [files, selected]);

  const record = useCallback((action: string, command: string, note: string) => {
    setCommands((history) => remember(history, { action, command, note }));
  }, []);

  const load = useCallback(async () => {
    const [nextStatus, listed] = await Promise.all([
      request<TerraformStatus>(""),
      request<{ files: TerraformFile[] }>("/files"),
    ]);
    setStatus(nextStatus);
    setFiles(listed.files);
    return listed.files;
  }, []);

  useEffect(() => {
    load()
      .then((listed) => {
        const preferred = listed.find((file) => file.name === "main.tf") ?? listed[0];
        if (!preferred) return;
        setSelected(preferred.name);
        setDraftName(preferred.name);
        setDraft(preferred.content);
        setDirty(false);
      })
      .catch((reason: Error) => setError(reason.message));
  }, [load]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "A operação falhou.");
    } finally {
      setBusy(false);
    }
  }

  function openFile(file: TerraformFile) {
    setSelected(file.name);
    setDraftName(file.name);
    setDraft(file.content);
    setDirty(false);
  }

  function startNewFile() {
    setSelected(null);
    setDraftName("novo.tf");
    setDraft("");
    setDirty(true);
  }

  return (
    <section className="max-w-6xl">
      <ToneBar className="mb-4 w-28" />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">terraform</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            O código fica em <span className="font-mono">TERRAFORM</span>. Enviar grava os <span className="font-mono">.tf</span>.
            Os botões chamam <span className="font-mono">./start-terraform.sh</span>, e o apply cria os recursos no Floci.
            Container:{" "}
            <span className={status?.running ? livePill() : quietPill()}>{status?.stateLabel ?? "…"}</span>
            {" · "}
            Floci: <span className={status?.floci ? livePill() : quietPill()}>{status?.floci ? "no ar" : "parado"}</span>
          </p>
        </div>
        {aws ? (
          <a href={aws.swaggerUrl} className={`text-sm ${textLink}`} target="_blank" rel="noreferrer">
            Abrir Swagger
          </a>
        ) : null}
      </div>

      <ExampleTabs value={tab} commandCount={commands.length} onChange={setTab} />

      {error ? <p className="mt-4 text-sm text-red-700 dark:text-red-400">{error}</p> : null}

      {tab === "comandos" ? (
        <CommandJournal
          history={commands}
          reference={TERRAFORM_REFERENCE}
          sessionHint="Cada ação do painel aparece aqui com o script e o que aconteceu. O mais recente fica no topo."
          copyToTerminal={false}
        />
      ) : null}

      <div className={`mt-8 grid gap-8 lg:grid-cols-2 ${tab === "comandos" ? "hidden" : ""}`}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Código</h2>
            <button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  const listed = await load();
                  record("Ler a pasta", "ls TERRAFORM/*.tf", listed.length === 0 ? "Nenhum arquivo .tf." : `Encontrou ${listed.map((file) => file.name).join(", ")}.`);
                  if (selected) {
                    const next = listed.find((file) => file.name === selected);
                    if (next) openFile(next);
                  }
                });
              }}
            >
              Atualizar
            </button>
          </div>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
          <ul className="mt-3 flex flex-col gap-1">
            {files.map((file) => {
              const active = file.name === selected;
              return (
                <li key={file.name}>
                  <button
                    type="button"
                    onClick={() => openFile(file)}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${
                      active
                        ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                        : "text-primary-800 hover:bg-primary-100 dark:text-primary-100 dark:hover:bg-primary-800"
                    }`}
                  >
                    {file.name}
                  </button>
                </li>
              );
            })}
          </ul>
          {files.length === 0 ? <p className="mt-3 text-sm text-primary-500">Nenhum arquivo .tf ainda.</p> : null}
          <button type="button" className={`mt-3 ${secondaryButton}`} onClick={startNewFile}>
            Novo arquivo
          </button>

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              const name = draftName.trim();
              const content = draft;
              void run(async () => {
                const saved = await request<{ files: TerraformFile[] }>("/files", {
                  method: "PUT",
                  body: JSON.stringify({ files: [{ name, content }] }),
                });
                const listed = await load();
                const next = listed.find((file) => file.name === name) ?? saved.files[0];
                if (next) openFile(next);
                record("Enviar código", `gravar TERRAFORM/${name}`, `Gravou ${name} na pasta TERRAFORM.`);
              });
            }}
          >
            <label className="block text-sm text-primary-800 dark:text-primary-100">
              Arquivo
              <input
                value={draftName}
                onChange={(event) => {
                  setDraftName(event.target.value);
                  setDirty(true);
                }}
                className={`mt-1 w-full font-mono ${fieldClass}`}
              />
              <span className="mt-1 block text-xs leading-5 text-primary-500">Termina em .tf. O apply lê todos os arquivos da pasta.</span>
            </label>
            <label className="mt-3 block text-sm text-primary-800 dark:text-primary-100">
              Conteúdo
              <textarea
                value={draft}
                onChange={(event) => {
                  setDraft(event.target.value);
                  setDirty(true);
                }}
                rows={18}
                className={`mt-1 w-full font-mono ${fieldClass}`}
              />
            </label>
            <div className="mt-4 flex flex-wrap gap-3">
              <button type="submit" className={primaryButton} disabled={busy}>
                Enviar
              </button>
              {current ? (
                <button
                  type="button"
                  className={cautionLink}
                  disabled={busy}
                  onClick={() => {
                    const name = current.name;
                    void run(async () => {
                      await request(`/files/${encodeURIComponent(name)}`, { method: "DELETE" });
                      record("Apagar arquivo", `apagar TERRAFORM/${name}`, `Apagou ${name}.`);
                      const listed = await load();
                      const next = listed[0];
                      if (next) openFile(next);
                      else startNewFile();
                    });
                  }}
                >
                  Apagar arquivo
                </button>
              ) : null}
            </div>
            {dirty ? <p className="mt-2 text-xs text-primary-500">Há alteração ainda não enviada.</p> : null}
          </form>
        </div>

        <div>
          <h2 className="text-sm font-medium uppercase tracking-wide text-secondary-800 dark:text-secondary-200">Comandos</h2>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
          <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
            Cada botão executa o script. Apply e destroy seguem sem pedir confirmação. Envie o código antes do apply.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {ACTIONS.map((item) => (
              <button
                key={item.label}
                type="button"
                className={item.tone === "primary" ? primaryButton : item.tone === "caution" ? cautionLink : secondaryButton}
                disabled={busy}
                onClick={() => {
                  void run(async () => {
                    const result = await request<TerraformRun>("/run", {
                      method: "POST",
                      body: JSON.stringify({ action: item.action, argument: item.argument }),
                    });
                    setOutput(outputOf(result));
                    record(item.label, result.command, noteOf(result));
                    await load();
                    if (result.exitCode !== 0) {
                      throw new Error(result.stderr.trim() || result.stdout.trim() || `O comando saiu com código ${result.exitCode}.`);
                    }
                  });
                }}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">{commandOf("apply")}</p>
          {output ? (
            <pre className="mt-4 overflow-x-auto whitespace-pre-wrap rounded-md border-l-4 border-secondary-500 bg-primary-50 p-3 font-mono text-xs leading-5 text-primary-900 dark:bg-primary-950 dark:text-primary-50">
              {output}
            </pre>
          ) : (
            <p className="mt-4 text-sm text-primary-500">A saída do Terraform aparece aqui.</p>
          )}
        </div>
      </div>
    </section>
  );
}
