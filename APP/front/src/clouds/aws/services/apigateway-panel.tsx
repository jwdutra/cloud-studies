"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { cautionLink, fieldClass, livePill, primaryButton, secondaryButton, textLink } from "@/lib/ui";
import {
  APIGATEWAY_REFERENCE,
  CommandJournal,
  ExampleTabs,
  remember,
  shellQuote,
  type CommandEntry,
} from "./command-journal";

interface ApiItem {
  name: string;
  apiId: string;
  protocol: string;
  invokeUrl: string;
}

interface ApiDetail {
  name: string;
  apiId: string;
  protocol: string;
  apiEndpoint: string;
  invokeUrl: string;
  functionName: string | null;
  functionArn: string | null;
  routeKey: string | null;
}

interface ConsumptionItem {
  timestamp: number;
  mensagem: string;
  rota: string | null;
  stream: string;
}

interface Consumption {
  functionName: string;
  eventos: ConsumptionItem[];
  aviso?: string;
}

interface Consumed {
  api: string;
  functionName: string;
  statusCode: number;
  message: string;
  response: string;
  invokeUrl: string;
}

const aws = cloudById("aws");
const api = aws ? `${aws.apiUrl}/apigatewayv2` : "";
const FUNCTION_NAME = "ola-http";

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

function namesOf(items: ApiItem[]): string {
  if (items.length === 0) return "Nenhuma API.";
  if (items.length <= 5) return `Encontrou ${items.map((item) => item.name).join(", ")}.`;
  return `Encontrou ${items.length} APIs.`;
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

export function ApigatewayPanel() {
  const [state, setState] = useState("…");
  const [apis, setApis] = useState<ApiItem[]>([]);
  const [apiName, setApiName] = useState("ola-http");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<ApiDetail | null>(null);
  const [message, setMessage] = useState('{"mensagem":"pedido.criado"}');
  const [consumed, setConsumed] = useState<Consumed | null>(null);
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

  const loadApis = useCallback(async () => {
    const body = await request<{ apis: ApiItem[] }>("/apis");
    setApis(body.apis);
    return body.apis;
  }, []);

  const loadDetail = useCallback(async (name: string) => {
    const next = await request<ApiDetail>(`/apis/${encodeURIComponent(name)}`);
    if (selectedRef.current !== name) return next;
    setDetail(next);
    return next;
  }, []);

  const loadConsumo = useCallback(async (name: string) => {
    const next = await request<Consumption>(`/apis/${encodeURIComponent(name)}/consumo`);
    if (selectedRef.current !== name) return next;
    setConsumo(next);
    return next;
  }, []);

  useEffect(() => {
    if (!aws) return;
    let ignore = false;
    fetch(`${aws.apiUrl}/services/apigatewayv2`)
      .then((response) => response.json())
      .then((body: { state?: string }) => {
        if (!ignore && body.state) setState(stateLabel(body.state));
      })
      .catch(() => {
        if (!ignore) setState("parado");
      });
    loadApis()
      .then(async (items) => {
        if (ignore) return;
        const preferred = items.find((item) => item.name === "ola-http") ?? items[0];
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
  }, [loadApis, loadConsumo, loadDetail]);

  useEffect(() => {
    if (!ready || tab !== "comandos" || commands.length > 0) return;
    let seeded = remember([], {
      action: "Listar APIs",
      command: "aws apigatewayv2 get-apis",
      note: namesOf(apis),
    });
    if (selected && detail) {
      seeded = remember(seeded, {
        action: "Ler a API",
        command: `aws apigatewayv2 get-api --api-id ${shellQuote(detail.apiId)}\naws apigatewayv2 get-integrations --api-id ${shellQuote(detail.apiId)}`,
        note: `A API ${detail.name} está em ${detail.invokeUrl}.`,
      });
    }
    setCommands(seeded);
  }, [apis, commands.length, detail, ready, selected, tab]);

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
    setConsumed(null);
    setConsumo(null);
    setError(null);
    if (!name) {
      setApiName("ola-http");
      return;
    }
    void run(async () => {
      const next = await loadDetail(name);
      record(
        "Ler a API",
        `aws apigatewayv2 get-api --api-id ${shellQuote(next.apiId)}\naws apigatewayv2 get-integrations --api-id ${shellQuote(next.apiId)}`,
        `A API ${next.name} chama ${next.functionName ?? "nenhuma função"}.`,
      );
      await loadConsumo(name);
    });
  }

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
          <h1 className="font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">apigatewayv2</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            O API Gateway recebe o pedido HTTP e entrega o evento à Lambda. A função{" "}
            <span className="font-mono">ola-http</span> consome a mensagem do corpo ou da query. Neste exemplo a API{" "}
            <span className="font-mono">ola-http</span> aponta para essa função. Estado no emulador:{" "}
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

      {tab === "comandos" ? <CommandJournal history={commands} reference={APIGATEWAY_REFERENCE} /> : null}

      <div className={`mt-8 grid gap-8 lg:grid-cols-2 ${tab === "comandos" ? "hidden" : ""}`}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">APIs</h2>
            <button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  const items = await loadApis();
                  record("Listar APIs", "aws apigatewayv2 get-apis", namesOf(items));
                  if (selectedRef.current && items.some((item) => item.name === selectedRef.current)) {
                    const next = await loadDetail(selectedRef.current);
                    record(
                      "Ler a API",
                      `aws apigatewayv2 get-api --api-id ${shellQuote(next.apiId)}`,
                      `A API ${next.name} está em ${next.invokeUrl}.`,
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
            {apis.map((item) => {
              const active = item.name === selected;
              return (
                <li key={item.apiId}>
                  <button
                    type="button"
                    onClick={() => choose(item.name)}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${
                      active
                        ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                        : "text-primary-800 hover:bg-primary-100 dark:text-primary-100 dark:hover:bg-primary-800"
                    }`}
                  >
                    {item.name}
                  </button>
                </li>
              );
            })}
          </ul>
          {apis.length === 0 ? <p className="mt-3 text-sm text-primary-500">Nenhuma API ainda.</p> : null}
          {selected ? (
            <button type="button" className={`mt-3 ${secondaryButton}`} onClick={() => choose(null)}>
              Nova API
            </button>
          ) : null}

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (selected) return;
              const name = apiName;
              void run(async () => {
                const created = await request<{
                  name: string;
                  apiId: string;
                  functionName: string;
                  functionArn: string;
                  invokeUrl: string;
                }>("/apis", {
                  method: "POST",
                  body: JSON.stringify({ name, functionName: FUNCTION_NAME }),
                });
                record(
                  "Criar API",
                  [
                    `aws lambda create-function --function-name ${FUNCTION_NAME} --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --timeout 15 --zip-file fileb://function-http.zip`,
                    `aws apigatewayv2 create-api --name ${shellQuote(created.name)} --protocol-type HTTP --target ${created.functionArn}`,
                    `aws lambda add-permission --function-name ${created.functionName} --statement-id apigw-${created.name} --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn arn:aws:execute-api:us-east-1:000000000000:${created.apiId}/*/*`,
                  ].join("\n"),
                  `Criou ${created.name}. A URL local é ${created.invokeUrl}.`,
                );
                await loadApis();
                selectedRef.current = created.name;
                setSelected(created.name);
                await loadDetail(created.name);
                setConsumed(null);
                setConsumo(null);
              });
            }}
          >
            <h3 className="text-sm font-medium text-primary-800 dark:text-primary-100">
              {selected ? selected : "Nova API"}
            </h3>
            <div className="mt-3">
              <Field
                label="Nome da API"
                hint="Letras, números, ponto, hífen e sublinhado, até 128 caracteres."
                value={selected ?? apiName}
                readOnly={Boolean(selected)}
                onChange={setApiName}
              />
            </div>
            {detail && selected ? (
              <p className="mt-3 break-all font-mono text-xs leading-5">
                <a href={detail.invokeUrl} className={`inline-block ${textLink}`} target="_blank" rel="noreferrer">
                  {detail.invokeUrl}
                </a>
              </p>
            ) : (
              <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">
                aws apigatewayv2 create-api --name {apiName.trim() || "ola-http"} --protocol-type HTTP --target ARN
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
                    const apiId = detail?.apiId ?? "";
                    void run(async () => {
                      await request(`/apis/${encodeURIComponent(name)}`, { method: "DELETE" });
                      record(
                        "Apagar API",
                        `aws apigatewayv2 delete-api --api-id ${shellQuote(apiId)}`,
                        `Apagou a API ${name}.`,
                      );
                      selectedRef.current = null;
                      setSelected(null);
                      setDetail(null);
                      setConsumed(null);
                      setConsumo(null);
                      await loadApis();
                    });
                  }}
                >
                  Apagar API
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
            Mensagem e consumo
          </h2>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
          {selected && detail ? (
            <>
              <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
                O <span className="font-mono">--target</span> cria a rota, a integração com a Lambda e a publicação. A
                função lê <span className="font-mono">body</span> e <span className="font-mono">queryStringParameters</span>
                .
              </p>
              <dl className="mt-3 grid gap-2 text-sm">
                <div>
                  <dt className="text-primary-500">Id</dt>
                  <dd className="font-mono text-primary-900 dark:text-primary-50">{detail.apiId}</dd>
                </div>
                <div>
                  <dt className="text-primary-500">Função</dt>
                  <dd className="break-all font-mono text-primary-900 dark:text-primary-50">
                    {detail.functionName ?? "sem integração Lambda"}
                  </dd>
                </div>
                <div>
                  <dt className="text-primary-500">Rota</dt>
                  <dd className="font-mono text-primary-900 dark:text-primary-50">{detail.routeKey ?? "—"}</dd>
                </div>
              </dl>

              <form
                className="mt-6 flex flex-col gap-2"
                onSubmit={(event) => {
                  event.preventDefault();
                  const name = selected;
                  const url = detail.invokeUrl;
                  const text = message;
                  void run(async () => {
                    const sent = await request<Consumed>(`/apis/${encodeURIComponent(name)}/messages`, {
                      method: "POST",
                      body: JSON.stringify({ message: text }),
                    });
                    setConsumed(sent);
                    record(
                      "Enviar mensagem",
                      `curl -X POST ${shellQuote(url)} -H 'content-type: application/json' -d ${shellQuote(text)}`,
                      `A Lambda respondeu ${sent.response}.`,
                    );
                    let latest: Consumption | null = null;
                    for (let attempt = 0; attempt < 8; attempt += 1) {
                      await sleep(400);
                      latest = await loadConsumo(name);
                      if (latest.eventos.some((item) => text.includes(item.mensagem) || item.mensagem === text)) break;
                    }
                    const functionName = latest?.functionName ?? FUNCTION_NAME;
                    record(
                      "Ler o consumo",
                      `aws logs filter-log-events --log-group-name /aws/lambda/${functionName} --filter-pattern mensagem`,
                      "O log da função mostra a mensagem que o API Gateway entregou.",
                    );
                  });
                }}
              >
                <label className="block text-sm text-primary-800 dark:text-primary-100">
                  Mensagem
                  <textarea
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                    aria-label="Mensagem enviada"
                    rows={4}
                    className={`mt-1 font-mono ${fieldClass}`}
                  />
                </label>
                <p className="break-all font-mono text-xs text-secondary-700 dark:text-secondary-300">
                  curl -X POST{" "}
                  <a href={detail.invokeUrl} className={`inline-block ${textLink}`} target="_blank" rel="noreferrer">
                    {detail.invokeUrl}
                  </a>{" "}
                  -H content-type: application/json -d mensagem
                </p>
                <div>
                  <button type="submit" className={primaryButton} disabled={busy}>
                    Enviar
                  </button>
                </div>
              </form>

              {consumed ? (
                <p className="mt-3 break-all font-mono text-sm text-primary-900 dark:text-primary-50">{consumed.response}</p>
              ) : null}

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
            <p className="mt-3 text-sm text-primary-500">Escolha uma API para enviar a mensagem à Lambda.</p>
          )}
        </div>
      </div>
    </section>
  );
}
