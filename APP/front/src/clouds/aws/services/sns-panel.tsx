"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { cautionLink, fieldClass, livePill, primaryButton, quietPill, secondaryButton, textLink } from "@/lib/ui";
import { CommandJournal, ExampleTabs, SNS_REFERENCE, remember, shellQuote, type CommandEntry } from "./command-journal";

interface TopicItem {
  name: string;
  arn: string;
}

interface SubscriptionItem {
  arn: string;
  protocol: string;
  endpoint: string;
}

interface TopicDetail {
  name: string;
  arn: string;
  confirmed: number;
  subscriptions: SubscriptionItem[];
}

interface ConsumptionItem {
  timestamp: number;
  mensagem: string;
  topico: string | null;
  stream: string;
}

interface Consumption {
  functionName: string;
  eventos: ConsumptionItem[];
  aviso?: string;
}

const aws = cloudById("aws");
const api = aws ? `${aws.apiUrl}/sns` : "";
const LAMBDA_NAME = "consumir-sns";
const QUEUE_NAME = "pedidos";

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

function namesOf(items: TopicItem[]): string {
  if (items.length === 0) return "Nenhum tópico.";
  if (items.length <= 5) return `Encontrou ${items.map((item) => item.name).join(", ")}.`;
  return `Encontrou ${items.length} tópicos.`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function Field({
  label,
  hint,
  value,
  onChange,
  readOnly = false,
}: {
  label: string;
  hint: string;
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
}) {
  return (
    <label className="block text-sm text-primary-800 dark:text-primary-100">
      {label}
      <input
        value={value}
        readOnly={readOnly}
        onChange={(event) => onChange?.(event.target.value)}
        className={`mt-1 w-full font-mono ${fieldClass}`}
      />
      <span className="mt-1 block text-xs leading-5 text-primary-500">{hint}</span>
    </label>
  );
}

export function SnsPanel() {
  const [state, setState] = useState("…");
  const [topics, setTopics] = useState<TopicItem[]>([]);
  const [topicName, setTopicName] = useState("pedidos");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<TopicDetail | null>(null);
  const [message, setMessage] = useState('{"evento":"pedido.criado"}');
  const [consumo, setConsumo] = useState<Consumption | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [tab, setTab] = useState<"painel" | "comandos">("painel");
  const [ready, setReady] = useState(false);
  const selectedRef = useRef<string | null>(null);

  const record = useCallback((action: string, command: string, note: string) => {
    setCommands((current) => remember(current, { action, command, note }));
  }, []);

  const loadTopics = useCallback(async () => {
    const body = await request<{ topics: TopicItem[] }>("/topics");
    setTopics(body.topics);
    return body.topics;
  }, []);

  const loadDetail = useCallback(async (name: string) => {
    const next = await request<TopicDetail>(`/topics/${encodeURIComponent(name)}`);
    if (selectedRef.current !== name) return next;
    setDetail(next);
    return next;
  }, []);

  const loadConsumo = useCallback(async (name: string) => {
    const next = await request<Consumption>(`/topics/${encodeURIComponent(name)}/consumo`);
    if (selectedRef.current !== name) return next;
    setConsumo(next);
    return next;
  }, []);

  useEffect(() => {
    if (!aws) return;
    let ignore = false;
    fetch(`${aws.apiUrl}/services/sns`)
      .then((response) => response.json())
      .then((body: { state?: string }) => {
        if (!ignore && body.state) setState(stateLabel(body.state));
      })
      .catch(() => {
        if (!ignore) setState("parado");
      });
    loadTopics()
      .then(async (items) => {
        if (ignore) return;
        const preferred = items.find((topic) => topic.name === "pedidos") ?? items[0];
        if (!preferred) return;
        selectedRef.current = preferred.name;
        setSelected(preferred.name);
        await loadDetail(preferred.name);
        await loadConsumo(preferred.name);
      })
      .catch((reason: Error) => {
        if (!ignore) setError(reason.message);
      })
      .finally(() => {
        if (!ignore) setReady(true);
      });
    return () => {
      ignore = true;
    };
  }, [loadConsumo, loadDetail, loadTopics]);

  useEffect(() => {
    if (!ready || tab !== "comandos" || commands.length > 0) return;
    let seeded = remember([], {
      action: "Listar tópicos",
      command: "aws sns list-topics",
      note: namesOf(topics),
    });
    if (selected && detail) {
      seeded = remember(seeded, {
        action: "Ler o tópico",
        command: `aws sns get-topic-attributes --topic-arn ${shellQuote(detail.arn)}\naws sns list-subscriptions-by-topic --topic-arn ${shellQuote(detail.arn)}`,
        note: `O tópico ${detail.name} está em ${detail.arn}. Inscrições confirmadas: ${detail.confirmed}.`,
      });
    }
    setCommands(seeded);
  }, [commands.length, detail, ready, selected, tab, topics]);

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

  function choose(name: string | null) {
    selectedRef.current = name;
    setSelected(name);
    setDetail(null);
    setConsumo(null);
    setError(null);
    if (!name) {
      setTopicName("pedidos");
      return;
    }
    void run(async () => {
      const next = await loadDetail(name);
      record(
        "Ler o tópico",
        `aws sns get-topic-attributes --topic-arn ${shellQuote(next.arn)}\naws sns list-subscriptions-by-topic --topic-arn ${shellQuote(next.arn)}`,
        `O tópico ${next.name} está em ${next.arn}. Inscrições confirmadas: ${next.confirmed}.`,
      );
      await loadConsumo(name);
    });
  }

  const lambdaSub = detail?.subscriptions.find((item) => item.protocol === "lambda");
  const queueSub = detail?.subscriptions.find((item) => item.protocol === "sqs");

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
          <h1 className="font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">sns</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            O tópico publica o aviso e entrega a quem se inscreveu. Quem publica não espera o tratamento. Neste exemplo o
            tópico <span className="font-mono">pedidos</span> chama a função{" "}
            <span className="font-mono">consumir-sns</span> e pode entregar também na fila{" "}
            <span className="font-mono">pedidos</span>. Estado no emulador:{" "}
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

      {tab === "comandos" ? <CommandJournal history={commands} reference={SNS_REFERENCE} /> : null}

      <div className={`mt-8 grid gap-8 lg:grid-cols-2 ${tab === "comandos" ? "hidden" : ""}`}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Tópicos</h2>
            <button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  const items = await loadTopics();
                  record("Listar tópicos", "aws sns list-topics", namesOf(items));
                  if (selectedRef.current && items.some((topic) => topic.name === selectedRef.current)) {
                    const next = await loadDetail(selectedRef.current);
                    record(
                      "Ler o tópico",
                      `aws sns get-topic-attributes --topic-arn ${shellQuote(next.arn)}`,
                      `O tópico ${next.name} está em ${next.arn}.`,
                    );
                    await loadConsumo(selectedRef.current);
                    return;
                  }
                  if (selectedRef.current) choose(null);
                });
              }}
            >
              Atualizar
            </button>
          </div>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
          <ul className="mt-3 flex flex-col gap-1">
            {topics.map((topic) => {
              const active = topic.name === selected;
              return (
                <li key={topic.arn}>
                  <button
                    type="button"
                    onClick={() => choose(topic.name)}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${
                      active
                        ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                        : "text-primary-800 hover:bg-primary-100 dark:text-primary-100 dark:hover:bg-primary-800"
                    }`}
                  >
                    {topic.name}
                  </button>
                </li>
              );
            })}
          </ul>
          {topics.length === 0 ? <p className="mt-3 text-sm text-primary-500">Nenhum tópico ainda.</p> : null}
          {selected ? (
            <button type="button" className={`mt-3 ${secondaryButton}`} onClick={() => choose(null)}>
              Novo tópico
            </button>
          ) : null}

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (selected) return;
              const name = topicName;
              void run(async () => {
                const created = await request<TopicItem>("/topics", {
                  method: "POST",
                  body: JSON.stringify({ name }),
                });
                record("Criar tópico", `aws sns create-topic --name ${shellQuote(created.name)}`, `Criou ${created.name}. O ARN é ${created.arn}.`);
                await loadTopics();
                selectedRef.current = created.name;
                setSelected(created.name);
                await loadDetail(created.name);
                setConsumo(null);
              });
            }}
          >
            <h3 className="text-sm font-medium text-primary-800 dark:text-primary-100">
              {selected ? selected : "Novo tópico"}
            </h3>
            <div className="mt-3">
              <Field
                label="Nome do tópico"
                hint="Letras, números, hífen e sublinhado, até 256 caracteres."
                value={selected ?? topicName}
                readOnly={Boolean(selected)}
                onChange={setTopicName}
              />
            </div>
            {detail && selected ? (
              <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">{detail.arn}</p>
            ) : (
              <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">
                aws sns create-topic --name {topicName.trim() || "pedidos"}
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              {selected ? (
                <button
                  type="button"
                  className={cautionLink}
                  disabled={busy}
                  onClick={() => {
                    const name = selected;
                    const arn = detail?.arn ?? "";
                    void run(async () => {
                      await request(`/topics/${encodeURIComponent(name)}`, { method: "DELETE" });
                      record("Apagar tópico", `aws sns delete-topic --topic-arn ${shellQuote(arn)}`, `Apagou o tópico ${name}.`);
                      selectedRef.current = null;
                      setSelected(null);
                      setDetail(null);
                      setConsumo(null);
                      await loadTopics();
                    });
                  }}
                >
                  Apagar tópico
                </button>
              ) : (
                <button type="submit" className={primaryButton} disabled={busy}>
                  Criar
                </button>
              )}
            </div>
          </form>
        </div>

        <div>
          <h2 className="text-sm font-medium uppercase tracking-wide text-secondary-800 dark:text-secondary-200">
            Inscrição e consumo
          </h2>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
          {selected && detail ? (
            <>
              <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
                A Lambda só aceita o tópico depois de <span className="font-mono">add-permission</span>. A fila só aceita
                depois da policy. O painel faz esses dois passos ao inscrever.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button
                  type="button"
                  className={primaryButton}
                  disabled={busy || Boolean(lambdaSub)}
                  onClick={() => {
                    const name = selected;
                    const arn = detail.arn;
                    void run(async () => {
                      const subscribed = await request<{ subscriptionArn: string; endpoint: string }>(
                        `/topics/${encodeURIComponent(name)}/subscriptions`,
                        { method: "POST", body: JSON.stringify({ protocol: "lambda", endpoint: LAMBDA_NAME }) },
                      );
                      record(
                        "Inscrever Lambda",
                        [
                          `aws lambda add-permission --function-name ${LAMBDA_NAME} --statement-id sns-${name} --action lambda:InvokeFunction --principal sns.amazonaws.com --source-arn ${arn}`,
                          `aws sns subscribe --topic-arn ${arn} --protocol lambda --notification-endpoint ${subscribed.endpoint}`,
                        ].join("\n"),
                        `A função ${LAMBDA_NAME} recebe o aviso de ${name}.`,
                      );
                      await loadDetail(name);
                    });
                  }}
                >
                  {lambdaSub ? "Lambda inscrita" : "Inscrever Lambda"}
                </button>
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={busy || Boolean(queueSub)}
                  onClick={() => {
                    const name = selected;
                    const arn = detail.arn;
                    void run(async () => {
                      const subscribed = await request<{ subscriptionArn: string; endpoint: string }>(
                        `/topics/${encodeURIComponent(name)}/subscriptions`,
                        { method: "POST", body: JSON.stringify({ protocol: "sqs", endpoint: QUEUE_NAME }) },
                      );
                      record(
                        "Inscrever fila",
                        `aws sns subscribe --topic-arn ${arn} --protocol sqs --notification-endpoint ${subscribed.endpoint}`,
                        `A fila ${QUEUE_NAME} recebe o aviso de ${name}.`,
                      );
                      await loadDetail(name);
                    });
                  }}
                >
                  {queueSub ? "Fila inscrita" : "Inscrever fila"}
                </button>
              </div>
              <ul className="mt-4 flex flex-col gap-2">
                {detail.subscriptions.map((item) => (
                  <li
                    key={item.arn}
                    className="rounded-md border border-primary-100 bg-white px-2 py-2 dark:border-primary-800 dark:bg-primary-950"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={quietPill()}>{item.protocol}</span>
                      <button
                        type="button"
                        className={cautionLink}
                        disabled={busy}
                        onClick={() => {
                          const name = selected;
                          void run(async () => {
                            await request(`/topics/${encodeURIComponent(name)}/subscriptions`, {
                              method: "DELETE",
                              body: JSON.stringify({ subscriptionArn: item.arn }),
                            });
                            record(
                              "Remover inscrição",
                              `aws sns unsubscribe --subscription-arn ${shellQuote(item.arn)}`,
                              `Removeu a inscrição ${item.protocol}.`,
                            );
                            await loadDetail(name);
                            await loadConsumo(name);
                          });
                        }}
                      >
                        Remover
                      </button>
                    </div>
                    <p className="mt-1 break-all font-mono text-xs text-primary-800 dark:text-primary-100">{item.endpoint}</p>
                  </li>
                ))}
              </ul>
              {detail.subscriptions.length === 0 ? (
                <p className="mt-3 text-sm text-primary-500">Nenhuma inscrição neste tópico.</p>
              ) : null}

              <form
                className="mt-6 flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = selected;
                  const arn = detail.arn;
                  const text = message;
                  void run(async () => {
                    const published = await request<{ messageId: string }>(`/topics/${encodeURIComponent(name)}/messages`, {
                      method: "POST",
                      body: JSON.stringify({ message: text }),
                    });
                    record(
                      "Publicar",
                      `aws sns publish --topic-arn ${shellQuote(arn)} --message ${shellQuote(text)}`,
                      `Publicou em ${name}. MessageId ${published.messageId}.`,
                    );
                    let consumed: Consumption | null = null;
                    for (let attempt = 0; attempt < 8; attempt += 1) {
                      await sleep(400);
                      consumed = await loadConsumo(name);
                      if (consumed.eventos.some((item) => item.mensagem === text)) break;
                    }
                    const functionName = consumed?.functionName ?? LAMBDA_NAME;
                    record(
                      "Ler o consumo",
                      `aws logs filter-log-events --log-group-name /aws/lambda/${functionName} --filter-pattern mensagem`,
                      "O log da função mostra o texto que o tópico entregou.",
                    );
                  });
                }}
              >
                <label className="block text-sm text-primary-800 dark:text-primary-100">
                  Mensagem
                  <textarea
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    aria-label="Mensagem publicada"
                    rows={4}
                    className={`mt-1 font-mono ${fieldClass}`}
                  />
                </label>
                <p className="font-mono text-xs text-secondary-700 dark:text-secondary-300">
                  aws sns publish --topic-arn ARN --message texto
                </p>
                <div>
                  <button type="submit" className={primaryButton} disabled={busy}>
                    Publicar
                  </button>
                </div>
              </form>

              <h3 className="mt-6 text-sm font-medium text-primary-800 dark:text-primary-100">
                Consumo da Lambda{consumo?.functionName ? ` ${consumo.functionName}` : ""}
              </h3>
              {consumo?.aviso ? <p className="mt-2 text-sm text-primary-500">{consumo.aviso}</p> : null}
              <ul className="mt-3 flex max-h-80 flex-col gap-2 overflow-auto">
                {(consumo?.eventos ?? []).map((item) => (
                  <li
                    key={`${item.timestamp}-${item.stream}`}
                    className="rounded-md border border-secondary-300 bg-secondary-50 px-2 py-2 dark:border-secondary-700 dark:bg-secondary-950"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={livePill()}>consumida</span>
                      <span className="font-mono text-xs text-primary-500">
                        {new Date(item.timestamp).toLocaleTimeString("pt-BR", {
                          hour: "2-digit",
                          minute: "2-digit",
                          second: "2-digit",
                        })}
                      </span>
                    </div>
                    <p className="mt-1 break-all font-mono text-sm text-primary-900 dark:text-primary-50">{item.mensagem}</p>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="mt-3 text-sm text-primary-500">Escolha um tópico para inscrever a Lambda e publicar.</p>
          )}
        </div>
      </div>
    </section>
  );
}
