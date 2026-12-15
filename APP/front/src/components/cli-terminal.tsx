"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { TARGET_CHANGED } from "@/components/target-panel";
import { cloudById } from "@/lib/clouds";
import type { TargetView } from "@/lib/types";

type Line = { id: number; kind: "in" | "out" | "err" | "note"; text: string };

type CommandResult = {
  command: string;
  exitCode: number | null;
  stdout: string;
  stderr: string;
  timedOut: boolean;
  truncated: boolean;
};

let nextId = 1;

export const CLI_COMMAND = "cloud-studies-cli-command";
const TERMINAL_PREF = "cloud-studies-terminal";

export function sendCommandToTerminal(command: string) {
  window.dispatchEvent(new CustomEvent(CLI_COMMAND, { detail: command }));
}

export function CliTerminal() {
  const pathname = usePathname();
  const aws = cloudById("aws");
  const onAws = pathname === "/aws" || pathname.startsWith("/aws/");
  const [visible, setVisible] = useState(true);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [target, setTarget] = useState<TargetView | null>(null);
  const [lines, setLines] = useState<Line[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [cursor, setCursor] = useState(-1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const focusAfterShow = useRef(false);

  useEffect(() => {
    if (sessionStorage.getItem(TERMINAL_PREF) === "hidden") setVisible(false);
  }, []);

  useEffect(() => {
    const receive = (event: Event) => {
      const command = (event as CustomEvent<string>).detail;
      if (!command) return;
      focusAfterShow.current = true;
      setVisible(true);
      sessionStorage.setItem(TERMINAL_PREF, "shown");
      setDraft(command);
      setCursor(-1);
    };
    window.addEventListener(CLI_COMMAND, receive);
    return () => window.removeEventListener(CLI_COMMAND, receive);
  }, []);

  useEffect(() => {
    if (!onAws || !aws) return;
    let ignore = false;
    const load = () => {
      fetch(`${aws.apiUrl}/target`)
        .then((response) => (response.ok ? (response.json() as Promise<TargetView>) : Promise.reject()))
        .then((body) => {
          if (!ignore) setTarget(body);
        })
        .catch(() => {
          if (!ignore) setTarget(null);
        });
    };
    load();
    window.addEventListener(TARGET_CHANGED, load);
    return () => {
      ignore = true;
      window.removeEventListener(TARGET_CHANGED, load);
    };
  }, [onAws, aws]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines, visible]);

  useEffect(() => {
    if (!visible || !focusAfterShow.current) return;
    focusAfterShow.current = false;
    inputRef.current?.focus();
  }, [visible, draft]);

  if (!onAws || !aws) return null;
  const apiUrl = aws.apiUrl;

  const destination = target
    ? `${target.mode === "local" ? "local" : "nuvem"} · ${target.activeUrl} · ${target.region}`
    : "destino da API";

  function push(kind: Line["kind"], text: string) {
    setLines((current) => [...current, { id: nextId++, kind, text }]);
  }

  async function execute(command: string) {
    setBusy(true);
    push("in", command);
    try {
      const response = await fetch(`${apiUrl}/cli`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ command }),
      });
      if (!response.ok) {
        push("err", await errorMessage(response));
        return;
      }
      const result = (await response.json()) as CommandResult;
      if (result.stdout) push("out", result.stdout.replace(/\s+$/, ""));
      if (result.stderr) push("err", result.stderr.replace(/\s+$/, ""));
      if (!result.stdout && !result.stderr) push("note", "Sem saída.");
      if (result.truncated) push("note", "A saída foi cortada.");
      if (result.timedOut) push("note", "O comando passou de 45 segundos e foi interrompido.");
      else if (result.exitCode !== 0 && result.exitCode !== null) push("note", `Saiu com código ${result.exitCode}.`);
    } catch {
      push("err", "A API da AWS não respondeu.");
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  function submit() {
    const command = draft.trim();
    if (!command || busy) return;
    setHistory((current) => [command, ...current].slice(0, 50));
    setCursor(-1);
    setDraft("");
    void execute(command);
  }

  function recall(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
      submit();
      return;
    }
    if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
    if (history.length === 0) return;
    event.preventDefault();
    const next = event.key === "ArrowUp" ? Math.min(cursor + 1, history.length - 1) : Math.max(cursor - 1, -1);
    setCursor(next);
    setDraft(next === -1 ? "" : history[next]);
  }

  function showTerminal(next: boolean) {
    setVisible(next);
    sessionStorage.setItem(TERMINAL_PREF, next ? "shown" : "hidden");
    if (next) setTimeout(() => inputRef.current?.focus(), 0);
  }

  if (!visible) {
    return (
      <div className="border-t border-primary-200 bg-primary-50 px-4 py-2 dark:border-primary-800 dark:bg-primary-950">
        <button type="button" className="text-sm text-primary-700 underline decoration-primary-300 underline-offset-4 dark:text-primary-200" onClick={() => showTerminal(true)}>
          Mostrar terminal
        </button>
      </div>
    );
  }

  return (
    <section className="border-t border-primary-800 bg-primary-950 text-primary-50">
      <div className="flex items-center gap-3 px-4 py-2">
        <p className="text-sm font-medium text-secondary-200">Terminal</p>
        <p className="min-w-0 flex-1 truncate font-mono text-xs text-primary-300">{destination}</p>
        <p className="hidden font-mono text-xs text-primary-400 sm:block">data/cli</p>
        <button type="button" className="text-sm text-primary-200 underline decoration-primary-600 underline-offset-4" onClick={() => showTerminal(false)}>
          Ocultar terminal
        </button>
      </div>
      <div className="px-4 pb-3">
          <div
            ref={scrollRef}
            className="h-44 overflow-auto rounded-md border-l-4 border-secondary-500 bg-primary-900/60 px-3 py-2 font-mono text-xs leading-5"
          >
            {lines.length === 0 ? (
              <p className="text-primary-300">
                A linha roda na API, com a chave e o endereço deste destino. Exemplo: aws s3 ls
              </p>
            ) : (
              lines.map((line) => (
                <pre
                  key={line.id}
                  className={`whitespace-pre-wrap break-all ${
                    line.kind === "in"
                      ? "text-secondary-200"
                      : line.kind === "err"
                        ? "text-secondary-100"
                        : line.kind === "note"
                          ? "text-primary-300"
                          : "text-primary-50"
                  }`}
                >
                  {line.kind === "in" ? `$ ${line.text}` : line.text}
                </pre>
              ))
            )}
          </div>
          <form
            className="mt-2 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            <span className="pt-1.5 font-mono text-sm text-secondary-300">$</span>
            <input
              ref={inputRef}
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                setCursor(-1);
              }}
              onKeyDown={recall}
              disabled={busy}
              placeholder="aws s3 ls"
              spellCheck={false}
              autoCapitalize="off"
              className="min-w-0 flex-1 bg-transparent font-mono text-sm text-primary-50 outline-none placeholder:text-primary-400 disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={busy || !draft.trim()}
              className="rounded-md bg-primary-600 px-3 py-1 text-sm text-primary-50 hover:bg-primary-500 disabled:opacity-50"
            >
              {busy ? "Executando" : "Executar"}
            </button>
          </form>
      </div>
    </section>
  );
}

async function errorMessage(response: Response): Promise<string> {
  try {
    const body = (await response.json()) as { message?: string | string[] };
    if (typeof body.message === "string") return body.message;
    if (Array.isArray(body.message)) return body.message.join(" ");
  } catch {
    return "O terminal não conseguiu executar o comando.";
  }
  return "O terminal não conseguiu executar o comando.";
}
