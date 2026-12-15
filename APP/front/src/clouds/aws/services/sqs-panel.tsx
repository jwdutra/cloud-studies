"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { cautionLink, fieldClass, livePill, primaryButton, quietPill, secondaryButton, textLink } from "@/lib/ui";
import { CommandJournal, ExampleTabs, SQS_REFERENCE, remember, shellQuote, type CommandEntry } from "./command-journal";

interface QueueItem {
  name: string;
  url: string;
}

interface QueueDetail {
  name: string;
  url: string;
  visibilityTimeout: number;
  retentionPeriod: number;
  deliveryDelay: number;
  maximumMessageSizeKb: number;
  receiveWaitTime: number;
  visible: number;
  inFlight: number;
  delayed: number;
}

interface MessageItem {
  messageId: string;
  body: string;
  receiptHandle: string;
}

interface SettingsForm {
  visibilityTimeout: string;
  retentionPeriod: string;
  deliveryDelay: string;
  maximumMessageSizeKb: string;
  receiveWaitTime: string;
}

interface Counts {
  visible: number;
  inFlight: number;
  delayed: number;
}

interface Consumption {
  id: string;
  body: string;
  receivedAt: string;
  consumedAt: string | null;
}

const aws = cloudById("aws");
const api = aws ? `${aws.apiUrl}/sqs` : "";
const EMPTY_COUNTS: Counts = { visible: 0, inFlight: 0, delayed: 0 };
const DEFAULTS: SettingsForm = {
  visibilityTimeout: "30",
  retentionPeriod: "345600",
  deliveryDelay: "0",
  maximumMessageSizeKb: "1024",
  receiveWaitTime: "0",
};

const SETTING_FIELDS: { key: keyof SettingsForm; label: string; hint: string; min: number; max: number; unit: string }[] = [
  {
    key: "visibilityTimeout",
    label: "Tempo de invisibilidade",
    hint: "Segundos em que a mensagem recebida fica oculta (0–43200). Padrão 30.",
    min: 0,
    max: 43200,
    unit: "segundos",
  },
  {
    key: "retentionPeriod",
    label: "Retenção",
    hint: "Segundos que a mensagem permanece na fila (60–1209600). Padrão 345600 (4 dias).",
    min: 60,
    max: 1209600,
    unit: "segundos",
  },
  {
    key: "deliveryDelay",
    label: "Atraso de entrega",
    hint: "Atraso para todas as mensagens enviadas (0–900 segundos). Padrão 0.",
    min: 0,
    max: 900,
    unit: "segundos",
  },
  {
    key: "maximumMessageSizeKb",
    label: "Tamanho máximo (KB)",
    hint: "Tamanho máximo da mensagem em KB (1–1024). Padrão 1024.",
    min: 1,
    max: 1024,
    unit: "KB",
  },
  {
    key: "receiveWaitTime",
    label: "Espera ao receber",
    hint: "Espera do ReceiveMessage (0–20 segundos). Padrão 0.",
    min: 0,
    max: 20,
    unit: "segundos",
  },
];

function formFrom(detail: QueueDetail): SettingsForm {
  return {
    visibilityTimeout: String(detail.visibilityTimeout),
    retentionPeriod: String(detail.retentionPeriod),
    deliveryDelay: String(detail.deliveryDelay),
    maximumMessageSizeKb: String(detail.maximumMessageSizeKb),
    receiveWaitTime: String(detail.receiveWaitTime),
  };
}

function parseSettings(form: SettingsForm): Record<keyof SettingsForm, number> {
  const value = {} as Record<keyof SettingsForm, number>;
  for (const field of SETTING_FIELDS) {
    const raw = form[field.key].trim();
    if (!/^\d+$/.test(raw)) {
      throw new Error(`${field.label}: informe um inteiro de ${field.min} a ${field.max} ${field.unit}.`);
    }
    const number = Number(raw);
    if (number < field.min || number > field.max) {
      throw new Error(`${field.label}: informe um inteiro de ${field.min} a ${field.max} ${field.unit}.`);
    }
    value[field.key] = number;
  }
  return value;
}

function describeQueue(detail: QueueDetail): string {
  return `Invisibilidade ${detail.visibilityTimeout} s, retenção ${detail.retentionPeriod} s, atraso ${detail.deliveryDelay} s, tamanho ${detail.maximumMessageSizeKb} KB e espera ${detail.receiveWaitTime} s. Visíveis ${detail.visible}, em consumo ${detail.inFlight}, atrasadas ${detail.delayed}.`;
}

function openQueueCommand(detail: QueueDetail): string {
  return [
    `aws sqs get-queue-url --queue-name ${shellQuote(detail.name)} --query QueueUrl --output text`,
    `aws sqs get-queue-attributes --queue-url ${shellQuote(detail.url)} --attribute-names All`,
  ].join("\n");
}

function attributeCli(form: SettingsForm): string {
  const size = Number(form.maximumMessageSizeKb);
  const bytes = Number.isInteger(size) ? String(size * 1024) : form.maximumMessageSizeKb.trim();
  return [
    `VisibilityTimeout=${form.visibilityTimeout.trim()}`,
    `MessageRetentionPeriod=${form.retentionPeriod.trim()}`,
    `DelaySeconds=${form.deliveryDelay.trim()}`,
    `MaximumMessageSize=${bytes}`,
    `ReceiveMessageWaitTimeSeconds=${form.receiveWaitTime.trim()}`,
  ].join(",");
}

function clock(): string {
  return new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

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
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

function Field({
  label,
  hint,
  value,
  onChange,
  readOnly,
  numeric,
}: {
  label: string;
  hint: string;
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  numeric?: boolean;
}) {
  return (
    <label className="block text-xs text-primary-700 dark:text-primary-200">
      {label}
      <input
        value={value}
        readOnly={readOnly}
        onChange={(event) => onChange?.(event.target.value)}
        aria-label={label}
        inputMode={numeric ? "numeric" : "text"}
        className={`mt-1 w-full font-mono ${fieldClass} ${readOnly ? "bg-primary-100 dark:bg-primary-900" : ""}`}
      />
      <span className="mt-1 block leading-5 text-primary-500">{hint}</span>
    </label>
  );
}

export function SqsPanel() {
  const [state, setState] = useState("…");
  const [queues, setQueues] = useState<QueueItem[]>([]);
  const [queueName, setQueueName] = useState("pedidos");
  const [selected, setSelected] = useState<string | null>(null);
  const [settings, setSettings] = useState<SettingsForm>(DEFAULTS);
  const [queueUrl, setQueueUrl] = useState("");
  const [counts, setCounts] = useState<Counts>(EMPTY_COUNTS);
  const [serverWait, setServerWait] = useState(0);
  const [messageBody, setMessageBody] = useState('{"evento":"pedido.criado"}');
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [received, setReceived] = useState(false);
  const [log, setLog] = useState<Consumption[]>([]);
  const [watching, setWatching] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sending, setSending] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [consuming, setConsuming] = useState<string | null>(null);
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [tab, setTab] = useState<"painel" | "comandos">("painel");
  const [ready, setReady] = useState(false);
  const selectedRef = useRef<string | null>(null);
  const urlRef = useRef("");
  const watchGen = useRef(0);

  const record = useCallback((action: string, command: string, note: string) => {
    setCommands((current) => remember(current, { action, command, note }));
  }, []);

  const applyDetail = useCallback((name: string, detail: QueueDetail, fillForm: boolean) => {
    if (selectedRef.current !== name) return;
    urlRef.current = detail.url;
    setQueueUrl(detail.url);
    setCounts({ visible: detail.visible, inFlight: detail.inFlight, delayed: detail.delayed });
    setServerWait(detail.receiveWaitTime);
    if (fillForm) setSettings(formFrom(detail));
  }, []);

  const loadQueues = useCallback(async () => {
    const body = await request<{ queues: QueueItem[] }>("/queues");
    setQueues(body.queues);
    return body.queues;
  }, []);

  const loadDetail = useCallback(
    async (name: string, fillForm: boolean) => {
      const detail = await request<QueueDetail>(`/queues/${encodeURIComponent(name)}`);
      applyDetail(name, detail, fillForm);
      return detail;
    },
    [applyDetail],
  );

  useEffect(() => {
    if (!aws) return;
    let ignore = false;
    fetch(`${aws.apiUrl}/services/sqs`)
      .then((response) => response.json())
      .then((body: { state?: string }) => {
        if (!ignore && body.state) setState(stateLabel(body.state));
      })
      .catch(() => {
        if (!ignore) setState("parado");
      });
    loadQueues()
      .then((items) => {
        if (ignore) return;
        const preferred = items.find((queue) => queue.name === "pedidos") ?? items[0];
        if (!preferred) return;
        selectedRef.current = preferred.name;
        setSelected(preferred.name);
        return loadDetail(preferred.name, true);
      })
      .catch((reason: Error) => {
        if (!ignore) setError(reason.message);
      })
      .finally(() => {
        if (!ignore) setReady(true);
      });
    return () => {
      ignore = true;
      watchGen.current += 1;
    };
  }, [loadDetail, loadQueues]);

  useEffect(() => {
    if (!selected) return;
    let ignore = false;
    const timer = setInterval(() => {
      const name = selected;
      request<QueueDetail>(`/queues/${encodeURIComponent(name)}`)
        .then((detail) => {
          if (!ignore) applyDetail(name, detail, false);
        })
        .catch((reason: Error) => {
          if (ignore || selectedRef.current !== name) return;
            if (reason.message.includes("não existe")) {
            watchGen.current += 1;
            setWatching(false);
            selectedRef.current = null;
            urlRef.current = "";
            setSelected(null);
            setError("Essa fila não existe.");
            void loadQueues();
          }
        });
    }, 2000);
    return () => {
      ignore = true;
      clearInterval(timer);
    };
  }, [applyDetail, loadQueues, selected]);

  function choose(name: string | null) {
    watchGen.current += 1;
    setWatching(false);
    selectedRef.current = name;
    setSelected(name);
    setMessages([]);
    setReceived(false);
    setLog([]);
    setError(null);
    if (!name) {
      urlRef.current = "";
      setSettings(DEFAULTS);
      setQueueUrl("");
      setCounts(EMPTY_COUNTS);
      setServerWait(0);
      return;
    }
    void loadDetail(name, true)
      .then((detail) => {
        record("Abrir fila", openQueueCommand(detail), `A fila ${detail.name} está em ${detail.url}. ${describeQueue(detail)}`);
      })
      .catch((reason: Error) => setError(reason.message));
  }

  function startWatch(name: string) {
    const gen = ++watchGen.current;
    setWatching(true);
    setError(null);
    void (async () => {
      try {
        while (watchGen.current === gen) {
          const started = Date.now();
          const body = await request<{ messages: MessageItem[] }>(
            `/queues/${encodeURIComponent(name)}/messages?wait=1`,
          );
          if (watchGen.current !== gen) return;
          if (body.messages.length > 0) {
            const url = urlRef.current;
            const amount = body.messages.length === 1 ? "1 mensagem" : `${body.messages.length} mensagens`;
            record(
              "Receber",
              `aws sqs receive-message --queue-url ${shellQuote(url)} --max-number-of-messages 10 --wait-time-seconds 1`,
              `A leitura contínua recebeu ${amount}.`,
            );
          }
          for (const message of body.messages) {
            const id = `${message.messageId}-${message.receiptHandle.slice(-12)}`;
            setLog((current) => [{ id, body: message.body, receivedAt: clock(), consumedAt: null }, ...current].slice(0, 30));
            await sleep(450);
            await request(`/queues/${encodeURIComponent(name)}/messages`, {
              method: "DELETE",
              body: JSON.stringify({ receiptHandle: message.receiptHandle }),
            });
            setLog((current) => current.map((item) => (item.id === id ? { ...item, consumedAt: clock() } : item)));
            record(
              "Consumir",
              `aws sqs delete-message --queue-url ${shellQuote(urlRef.current)} --receipt-handle ${shellQuote(message.receiptHandle)}`,
              `Apagou a mensagem ${message.body}.`,
            );
            if (watchGen.current !== gen) return;
          }
          if (body.messages.length > 0 && selectedRef.current === name) {
            await loadDetail(name, false);
          }
          if (body.messages.length === 0 && Date.now() - started < 500) await sleep(500);
        }
      } catch (reason) {
        if (watchGen.current !== gen) return;
        setWatching(false);
        setError(reason instanceof Error ? reason.message : "A operação falhou.");
      }
    })();
  }

  const selectedQueue = queues.find((queue) => queue.name === selected) ?? null;
  const shownUrl = queueUrl || selectedQueue?.url || "";

  useEffect(() => {
    if (!ready || tab !== "comandos" || commands.length > 0) return;
    const names = queues.map((queue) => queue.name);
    const url = urlRef.current;
    let seeded = remember([], {
      action: "Listar filas",
      command: "aws sqs list-queues",
      note: names.length ? `Encontrou ${names.join(", ")}.` : "Nenhuma fila.",
    });
    if (selected && url) {
      seeded = remember(seeded, {
        action: "Abrir fila",
        command: `aws sqs get-queue-url --queue-name ${shellQuote(selected)} --query QueueUrl --output text\naws sqs get-queue-attributes --queue-url ${shellQuote(url)} --attribute-names All`,
        note: `A fila ${selected} está em ${url}. Invisibilidade ${settings.visibilityTimeout} s, retenção ${settings.retentionPeriod} s, atraso ${settings.deliveryDelay} s, tamanho ${settings.maximumMessageSizeKb} KB e espera ${settings.receiveWaitTime} s. Visíveis ${counts.visible}, em consumo ${counts.inFlight}, atrasadas ${counts.delayed}.`,
      });
    }
    setCommands(seeded);
  }, [commands.length, counts, queues, ready, selected, settings, tab]);

  return (
    <section className="max-w-6xl">
      <ToneBar className="mb-4 w-28" />
      <p className="text-sm">
        <Link href="/aws" className={textLink}>
          AWS
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">sqs</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            A fila guarda o texto até alguém ler e apagar. As configurações são as do console: invisibilidade, retenção,
            atraso, tamanho e espera. Estado no emulador:{" "}
            <span className={state === "em execução" ? livePill() : "font-mono"}>{state}</span>.
          </p>
        </div>
        <div className="flex gap-4">
          {aws ? (
            <a href={aws.consoleUrl} className={`text-sm ${textLink}`} target="_blank" rel="noreferrer">
              Console do Floci
            </a>
          ) : null}
          {aws ? (
            <a href={aws.swaggerUrl} className={`text-sm ${textLink}`} target="_blank" rel="noreferrer">
              Abrir Swagger
            </a>
          ) : null}
        </div>
      </div>

      <ExampleTabs value={tab} commandCount={commands.length} onChange={setTab} />

      {error ? <p className="mt-4 text-sm text-red-700 dark:text-red-400">{error}</p> : null}

      {tab === "comandos" ? <CommandJournal history={commands} reference={SQS_REFERENCE} /> : null}

      <div className={`mt-8 grid gap-8 lg:grid-cols-2 ${tab === "comandos" ? "hidden" : ""}`}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Filas</h2>
            <button
              type="button"
              className={secondaryButton}
              onClick={() => {
                void loadQueues()
                  .then(async (items) => {
                    record(
                      "Listar filas",
                      "aws sqs list-queues",
                      items.length ? `Encontrou ${items.map((queue) => queue.name).join(", ")}.` : "Nenhuma fila.",
                    );
                    if (selectedRef.current && items.some((queue) => queue.name === selectedRef.current)) {
                      const detail = await loadDetail(selectedRef.current, true);
                      record(
                        "Abrir fila",
                        openQueueCommand(detail),
                        `A fila ${detail.name} está em ${detail.url}. ${describeQueue(detail)}`,
                      );
                      return;
                    }
                    if (selectedRef.current) choose(null);
                  })
                  .catch((reason: Error) => setError(reason.message));
              }}
            >
              Atualizar
            </button>
          </div>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
          <ul className="mt-3 flex flex-col gap-1">
            {queues.map((queue) => {
              const active = queue.name === selected;
              return (
                <li key={queue.name}>
                  <button
                    type="button"
                    onClick={() => choose(queue.name)}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${
                      active
                        ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                        : "text-primary-800 hover:bg-primary-100 dark:text-primary-100 dark:hover:bg-primary-800"
                    }`}
                  >
                    {queue.name}
                  </button>
                </li>
              );
            })}
          </ul>
          {queues.length === 0 ? <p className="mt-3 text-sm text-primary-500">Nenhuma fila ainda.</p> : null}
          {selected ? (
            <button type="button" className={`mt-3 ${secondaryButton}`} onClick={() => choose(null)}>
              Nova fila
            </button>
          ) : null}

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (selected) {
                const name = selected;
                setSaving(true);
                setError(null);
                void (async () => {
                  try {
                    const next = parseSettings(settings);
                    const detail = await request<QueueDetail>(`/queues/${encodeURIComponent(name)}`, {
                      method: "PUT",
                      body: JSON.stringify(next),
                    });
                    applyDetail(name, detail, true);
                    record(
                      "Salvar configuração",
                      `aws sqs set-queue-attributes --queue-url ${shellQuote(detail.url)} --attributes ${attributeCli(formFrom(detail))}`,
                      describeQueue(detail),
                    );
                  } catch (reason) {
                    setError(reason instanceof Error ? reason.message : "A operação falhou.");
                  } finally {
                    setSaving(false);
                  }
                })();
                return;
              }
              setCreating(true);
              setError(null);
              void (async () => {
                try {
                  const next = parseSettings(settings);
                  const created = await request<QueueItem>("/queues", {
                    method: "POST",
                    body: JSON.stringify({ name: queueName, ...next }),
                  });
                  record(
                    "Criar fila",
                    `aws sqs create-queue --queue-name ${shellQuote(created.name)} --attributes ${attributeCli(settings)}`,
                    `Criou ${created.name}. A URL é ${created.url}.`,
                  );
                  await loadQueues();
                  selectedRef.current = created.name;
                  setSelected(created.name);
                  setMessages([]);
                  setReceived(false);
                  setLog([]);
                  await loadDetail(created.name, true);
                } catch (reason) {
                  setError(reason instanceof Error ? reason.message : "A operação falhou.");
                } finally {
                  setCreating(false);
                }
              })();
            }}
          >
            <h3 className="text-sm font-medium text-primary-800 dark:text-primary-100">
              {selected ? `Configuração de ${selected}` : "Nova fila"}
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field
                label="Nome da fila"
                hint="Letras, números, hífen e sublinhado, até 80 caracteres."
                value={selected ?? queueName}
                readOnly={Boolean(selected)}
                onChange={setQueueName}
              />
              {SETTING_FIELDS.map((field) => (
                <Field
                  key={field.key}
                  label={field.label}
                  hint={field.hint}
                  numeric
                  value={settings[field.key]}
                  onChange={(value) => setSettings((current) => ({ ...current, [field.key]: value }))}
                />
              ))}
            </div>
            <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">
              {selected
                ? `aws sqs set-queue-attributes --queue-url URL --attributes ${attributeCli(settings)}`
                : `aws sqs create-queue --queue-name ${queueName.trim() || "pedidos"} --attributes ${attributeCli(settings)}`}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {selected ? (
                <button type="submit" disabled={saving} className={primaryButton}>
                  Salvar
                </button>
              ) : (
                <button type="submit" disabled={creating} className={primaryButton}>
                  Criar
                </button>
              )}
              {selected ? (
                <button
                  type="button"
                  disabled={deleting}
                  className={secondaryButton}
                  onClick={() => {
                    const name = selected;
                    const url = urlRef.current;
                    setDeleting(true);
                    setError(null);
                    watchGen.current += 1;
                    setWatching(false);
                    void (async () => {
                      try {
                        await request(`/queues/${encodeURIComponent(name)}`, { method: "DELETE" });
                        record("Apagar fila", `aws sqs delete-queue --queue-url ${shellQuote(url)}`, `Apagou a fila ${name}.`);
                        selectedRef.current = null;
                        urlRef.current = "";
                        setSelected(null);
                        setSettings(DEFAULTS);
                        setQueueUrl("");
                        setCounts(EMPTY_COUNTS);
                        setMessages([]);
                        setLog([]);
                        setReceived(false);
                        await loadQueues();
                      } catch (reason) {
                        setError(reason instanceof Error ? reason.message : "A operação falhou.");
                      } finally {
                        setDeleting(false);
                      }
                    })();
                  }}
                >
                  Apagar fila
                </button>
              ) : null}
            </div>
          </form>

          {selected && shownUrl ? (
            <div className="mt-4">
              <p className="font-mono text-xs text-primary-500">aws sqs get-queue-url --queue-name {selected}</p>
              <p className="mt-1 break-all rounded-md bg-primary-100 px-2 py-1 font-mono text-xs text-primary-800 dark:bg-primary-800 dark:text-primary-50">
                {shownUrl}
              </p>
              <dl className="mt-3 grid grid-cols-3 gap-2">
                <div className="rounded-md bg-primary-100 px-2 py-2 dark:bg-primary-800">
                  <dt className="text-xs text-primary-600 dark:text-primary-200">Visíveis</dt>
                  <dd className="font-mono text-lg text-primary-900 dark:text-primary-50">{counts.visible}</dd>
                </div>
                <div className="rounded-md bg-secondary-100 px-2 py-2 dark:bg-secondary-900">
                  <dt className="text-xs text-secondary-700 dark:text-secondary-200">Em consumo</dt>
                  <dd className="font-mono text-lg text-secondary-800 dark:text-secondary-100">{counts.inFlight}</dd>
                </div>
                <div className="rounded-md bg-primary-50 px-2 py-2 dark:bg-primary-900">
                  <dt className="text-xs text-primary-600 dark:text-primary-200">Atrasadas</dt>
                  <dd className="font-mono text-lg text-primary-800 dark:text-primary-50">{counts.delayed}</dd>
                </div>
              </dl>
              <p className="mt-2 text-sm leading-6 text-primary-700 dark:text-primary-200">
                Receber move a mensagem de visíveis para em consumo. Consumir apaga. O atraso de entrega segura a mensagem
                em atrasadas até o prazo acabar.
              </p>
            </div>
          ) : null}
        </div>

        <div>
          <h2 className="text-sm font-medium uppercase tracking-wide text-secondary-800 dark:text-secondary-200">Consumo</h2>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
          {selected ? (
            <>
              <p className="mt-2 font-mono text-xs text-secondary-700 dark:text-secondary-300">
                aws sqs send-message --queue-url URL --message-body texto
              </p>
              <form
                className="mt-3 flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = selected;
                  const bodyText = messageBody;
                  const url = urlRef.current;
                  setSending(true);
                  setError(null);
                  void (async () => {
                    try {
                      await request(`/queues/${encodeURIComponent(name)}/messages`, {
                        method: "POST",
                        body: JSON.stringify({ body: bodyText }),
                      });
                      record(
                        "Enviar",
                        `aws sqs send-message --queue-url ${shellQuote(url)} --message-body ${shellQuote(bodyText)}`,
                        `Enviou o texto para ${name}.`,
                      );
                      if (selectedRef.current === name) await loadDetail(name, false);
                    } catch (reason) {
                      setError(reason instanceof Error ? reason.message : "A operação falhou.");
                    } finally {
                      setSending(false);
                    }
                  })();
                }}
              >
                <textarea
                  value={messageBody}
                  onChange={(event) => setMessageBody(event.target.value)}
                  aria-label="Corpo da mensagem"
                  rows={4}
                  className={`font-mono ${fieldClass}`}
                />
                <div className="flex flex-wrap gap-2">
                  <button type="submit" disabled={sending} className={primaryButton}>
                    Enviar
                  </button>
                  <button
                    type="button"
                    disabled={receiving || watching}
                    className={secondaryButton}
                    onClick={() => {
                      const name = selected;
                      const url = urlRef.current;
                      const wait = serverWait;
                      setReceiving(true);
                      setError(null);
                      void (async () => {
                        try {
                          const body = await request<{ messages: MessageItem[] }>(
                            `/queues/${encodeURIComponent(name)}/messages`,
                          );
                          if (selectedRef.current !== name) return;
                          setMessages(body.messages);
                          setReceived(true);
                          const amount =
                            body.messages.length === 0
                              ? "Nenhuma mensagem visível."
                              : body.messages.length === 1
                                ? "Recebeu 1 mensagem e o ReceiptHandle desta leitura."
                                : `Recebeu ${body.messages.length} mensagens e o ReceiptHandle de cada uma.`;
                          record(
                            "Receber",
                            `aws sqs receive-message --queue-url ${shellQuote(url)} --max-number-of-messages 10 --wait-time-seconds ${wait}`,
                            amount,
                          );
                          await loadDetail(name, false);
                        } catch (reason) {
                          setError(reason instanceof Error ? reason.message : "A operação falhou.");
                        } finally {
                          setReceiving(false);
                        }
                      })();
                    }}
                  >
                    {receiving ? "Recebendo…" : "Receber"}
                  </button>
                  <button
                    type="button"
                    aria-pressed={watching}
                    className={secondaryButton}
                    onClick={() => {
                      if (watching) {
                        watchGen.current += 1;
                        setWatching(false);
                        return;
                      }
                      startWatch(selected);
                    }}
                  >
                    {watching ? "Parar consumo" : "Acompanhar consumo"}
                  </button>
                </div>
              </form>
              <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
                Receber usa a espera da fila ({serverWait} s). Acompanhar consulta a cada segundo, mostra a mensagem e
                apaga com o ReceiptHandle. Sem apagar, ela volta quando acaba o tempo de invisibilidade.
              </p>
              {watching ? (
                <p className="mt-2 text-sm text-secondary-800 dark:text-secondary-200">
                  Aguardando mensagens em {selected}. Enviar daqui entra nesta leitura.
                </p>
              ) : null}
              <ul className="mt-3 flex max-h-80 flex-col gap-2 overflow-auto">
                {log.map((entry) => (
                  <li
                    key={entry.id}
                    className={`rounded-md border px-2 py-2 ${
                      entry.consumedAt
                        ? "border-secondary-300 bg-secondary-50 dark:border-secondary-700 dark:bg-secondary-950"
                        : "border-primary-200 bg-white dark:border-primary-700 dark:bg-primary-950"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={entry.consumedAt ? livePill() : quietPill()}>
                        {entry.consumedAt ? "consumida" : "recebida"}
                      </span>
                      <span className="font-mono text-xs text-primary-500">{entry.consumedAt ?? entry.receivedAt}</span>
                    </div>
                    <p className="mt-1 break-all font-mono text-sm text-primary-900 dark:text-primary-50">{entry.body}</p>
                  </li>
                ))}
              </ul>
              <ul className="mt-3 flex flex-col gap-2">
                {messages.map((message) => (
                  <li
                    key={message.receiptHandle}
                    className="rounded-md border border-primary-100 bg-white px-2 py-2 dark:border-primary-800 dark:bg-primary-950"
                  >
                    <p className="break-all font-mono text-sm text-primary-900 dark:text-primary-50">{message.body}</p>
                    <p
                      className="mt-1 truncate font-mono text-xs text-secondary-800 dark:text-secondary-200"
                      title={message.receiptHandle}
                    >
                      ReceiptHandle {message.receiptHandle.slice(0, 24)}…
                    </p>
                    <button
                      type="button"
                      disabled={consuming === message.receiptHandle}
                      className={`mt-2 ${cautionLink}`}
                      onClick={() => {
                        const name = selected;
                        const url = urlRef.current;
                        setConsuming(message.receiptHandle);
                        setError(null);
                        void (async () => {
                          try {
                            await request(`/queues/${encodeURIComponent(name)}/messages`, {
                              method: "DELETE",
                              body: JSON.stringify({ receiptHandle: message.receiptHandle }),
                            });
                            record(
                              "Consumir",
                              `aws sqs delete-message --queue-url ${shellQuote(url)} --receipt-handle ${shellQuote(message.receiptHandle)}`,
                              `Apagou a mensagem ${message.body}.`,
                            );
                            setMessages((current) => current.filter((item) => item.receiptHandle !== message.receiptHandle));
                            if (selectedRef.current === name) await loadDetail(name, false);
                          } catch (reason) {
                            setError(reason instanceof Error ? reason.message : "A operação falhou.");
                          } finally {
                            setConsuming(null);
                          }
                        })();
                      }}
                    >
                      Consumir
                    </button>
                  </li>
                ))}
              </ul>
              {received && messages.length === 0 ? (
                <p className="mt-3 text-sm text-primary-500">Nenhuma mensagem visível nesta fila.</p>
              ) : null}
              <p className="mt-2 font-mono text-xs text-secondary-700 dark:text-secondary-300">
                aws sqs receive-message / aws sqs delete-message --receipt-handle
              </p>
            </>
          ) : (
            <p className="mt-3 text-sm text-primary-500">Escolha uma fila para acompanhar o consumo.</p>
          )}
        </div>
      </div>
    </section>
  );
}
