"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { cautionLink, fieldClass, livePill, primaryButton, quietPill, secondaryButton, textLink } from "@/lib/ui";
import { CommandJournal, ExampleTabs, LAMBDA_REFERENCE, remember, shellQuote, type CommandEntry } from "./command-journal";

type ExampleId = "ola" | "s3" | "sqs" | "dynamodb" | "sns" | "http";

interface FunctionItem {
  name: string;
  arn: string;
  runtime: string;
  handler: string;
  example: string;
}

interface FunctionDetail extends FunctionItem {
  role: string;
  timeout: number;
  memory: number;
  state: string;
  stateLabel: string;
  lastModified: string | null;
  source: string;
}

interface InvokeResult {
  name: string;
  payload: Record<string, string>;
  response: string;
  statusCode: number;
}

interface StudyView {
  example: ExampleId;
  runtime: string;
  handler: string;
  filename: string;
  zipName: string;
  folder: string | null;
  source: string;
  timeout: number;
  defaultName: string;
}

const aws = cloudById("aws");
const api = aws ? `${aws.apiUrl}/lambda` : "";
const PYTHON_RUNTIME = "python3.12";
const NODE_RUNTIME = "nodejs22.x";
const PYTHON_SOURCE = `def handler(event, context):
    nome = event.get("nome", "mundo")
    return {"mensagem": f"ola, {nome}"}
`;
const NODE_SOURCE = `exports.handler = async (event) => {
  const nome = event.nome ?? "mundo";
  return { mensagem: \`ola, \${nome}\` };
};
`;
const S3_SOURCE = `const { S3Client, GetObjectCommand } = require("@aws-sdk/client-s3");

const s3 = new S3Client({ forcePathStyle: true });

exports.handler = async (event) => {
  const bucket = "estudos-bucket";
  const chave = event.chave ?? "ola.txt";
  try {
    const objeto = await s3.send(new GetObjectCommand({ Bucket: bucket, Key: chave }));
    const texto = await objeto.Body.transformToString();
    return { bucket, chave, texto };
  } catch (erro) {
    if (erro.name === "NoSuchKey" || erro.name === "NoSuchBucket" || erro.name === "NotFound") {
      return { bucket, chave, texto: null, aviso: "Grave o objeto no exemplo de S3." };
    }
    throw erro;
  }
};
`;
const SQS_SOURCE = `const {
  SQSClient,
  GetQueueUrlCommand,
  ReceiveMessageCommand,
  DeleteMessageCommand,
} = require("@aws-sdk/client-sqs");

const sqs = new SQSClient({});

function enderecoDaFila(queueUrl) {
  const endpoint = process.env.AWS_ENDPOINT_URL;
  if (!endpoint || !queueUrl) return queueUrl;
  const fila = new URL(queueUrl);
  const destino = new URL(endpoint);
  fila.protocol = destino.protocol;
  fila.host = destino.host;
  return fila.toString();
}

exports.handler = async () => {
  const fila = "pedidos";
  let queueUrl;
  try {
    const found = await sqs.send(new GetQueueUrlCommand({ QueueName: fila }));
    queueUrl = enderecoDaFila(found.QueueUrl);
  } catch (erro) {
    if (erro.name === "QueueDoesNotExist" || erro.name === "AWS.SimpleQueueService.NonExistentQueue") {
      return { fila, mensagem: null, aviso: "Crie a fila pedidos no exemplo de SQS." };
    }
    throw erro;
  }
  const lido = await sqs.send(
    new ReceiveMessageCommand({ QueueUrl: queueUrl, MaxNumberOfMessages: 1, WaitTimeSeconds: 1 }),
  );
  const mensagem = lido.Messages?.[0];
  if (!mensagem) {
    return { fila, mensagem: null, aviso: "A fila está vazia. Envie uma mensagem no exemplo de SQS." };
  }
  await sqs.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: mensagem.ReceiptHandle }));
  return { fila, mensagem: mensagem.Body };
};
`;
const SNS_SOURCE = `exports.handler = async (event) => {
  const aviso = event.Records?.[0]?.Sns;
  const mensagem = aviso?.Message ?? event.mensagem ?? null;
  const topico = aviso?.TopicArn ?? null;
  console.log(JSON.stringify({ mensagem, topico, quantidade: event.Records?.length ?? 0 }));
  if (!mensagem) {
    return { mensagem: null, topico, aviso: "Publique no tópico pedidos." };
  }
  return { mensagem, topico };
};
`;
const HTTP_SOURCE = `exports.handler = async (event) => {
  const query = event.queryStringParameters?.mensagem ?? event.queryStringParameters?.nome;
  let corpo = null;
  if (typeof event.body === "string" && event.body) {
    try {
      const parsed = JSON.parse(event.body);
      corpo = parsed.mensagem ?? parsed.nome ?? null;
    } catch {
      corpo = event.body;
    }
  }
  const mensagem = query ?? corpo ?? event.mensagem ?? event.nome ?? null;
  const rota = event.rawPath ?? event.requestContext?.http?.path ?? null;
  console.log(JSON.stringify({ mensagem, rota }));
  const resposta = mensagem
    ? { mensagem, consumida: true }
    : { mensagem: null, consumida: false, aviso: "Envie a mensagem no corpo ou na query." };
  if (event.requestContext || event.version === "2.0" || event.body !== undefined || event.queryStringParameters) {
    return {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(resposta),
    };
  }
  return resposta;
};
`;
const DYNAMODB_SOURCE = `const { DynamoDBClient, GetItemCommand } = require("@aws-sdk/client-dynamodb");

const dynamo = new DynamoDBClient({});

exports.handler = async (event) => {
  const tabela = "Usuarios";
  const id = event.id ?? "1";
  try {
    const lido = await dynamo.send(
      new GetItemCommand({
        TableName: tabela,
        Key: { id: { S: id } },
      }),
    );
    if (!lido.Item) {
      return { tabela, id, item: null, aviso: "Grave o item no exemplo de DynamoDB." };
    }
    return {
      tabela,
      id,
      item: { id: lido.Item.id?.S ?? id, nome: lido.Item.nome?.S ?? "" },
    };
  } catch (erro) {
    if (erro.name === "ResourceNotFoundException") {
      return { tabela, id, item: null, aviso: "Crie a tabela Usuarios no exemplo de DynamoDB." };
    }
    throw erro;
  }
};
`;

const STUDIES: StudyView[] = [
  {
    example: "ola",
    runtime: PYTHON_RUNTIME,
    handler: "handler.handler",
    filename: "handler.py",
    zipName: "function.zip",
    folder: null,
    source: PYTHON_SOURCE,
    timeout: 3,
    defaultName: "ola",
  },
  {
    example: "ola",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-node.zip",
    folder: null,
    source: NODE_SOURCE,
    timeout: 3,
    defaultName: "ola-node",
  },
  {
    example: "s3",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-s3.zip",
    folder: "ler-s3",
    source: S3_SOURCE,
    timeout: 15,
    defaultName: "ler-s3",
  },
  {
    example: "sqs",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-sqs.zip",
    folder: "consumir-sqs",
    source: SQS_SOURCE,
    timeout: 15,
    defaultName: "consumir-sqs",
  },
  {
    example: "dynamodb",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-dynamodb.zip",
    folder: "ler-dynamodb",
    source: DYNAMODB_SOURCE,
    timeout: 15,
    defaultName: "ler-dynamodb",
  },
  {
    example: "sns",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-sns.zip",
    folder: "consumir-sns",
    source: SNS_SOURCE,
    timeout: 15,
    defaultName: "consumir-sns",
  },
  {
    example: "http",
    runtime: NODE_RUNTIME,
    handler: "index.handler",
    filename: "index.js",
    zipName: "function-http.zip",
    folder: "ola-http",
    source: HTTP_SOURCE,
    timeout: 15,
    defaultName: "ola-http",
  },
];

const EXAMPLE_LABEL: Record<ExampleId, string> = {
  ola: "Cumprimento",
  s3: "Ler S3",
  sqs: "Consumir SQS",
  dynamodb: "Ler DynamoDB",
  sns: "Consumir SNS",
  http: "Consumir HTTP",
};

function asExample(value: string | undefined): ExampleId {
  if (value === "s3" || value === "sqs" || value === "dynamodb" || value === "sns" || value === "http") return value;
  return "ola";
}

function studyOf(runtime: string, example: string): StudyView {
  const chosen = asExample(example);
  const found = STUDIES.find((item) => item.example === chosen && item.runtime === runtime);
  if (found) return found;
  if (chosen !== "ola") return STUDIES.find((item) => item.example === chosen) ?? STUDIES[1];
  return runtime === NODE_RUNTIME ? STUDIES[1] : STUDIES[0];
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
  return (await response.json()) as T;
}

function createCommand(name: string, study: StudyView): string {
  const timeout = study.timeout === 3 ? "" : ` --timeout ${study.timeout}`;
  return `aws lambda create-function --function-name ${shellQuote(name)} --runtime ${study.runtime} --handler ${study.handler} --role arn:aws:iam::000000000000:role/lambda${timeout} --zip-file fileb://${study.zipName}`;
}

function zipCommand(study: StudyView): string {
  if (study.folder) return `cd ${study.folder} && zip -q ../${study.zipName} ${study.filename}`;
  return `zip -q ${study.zipName} ${study.filename}`;
}

function invokePayload(
  example: ExampleId,
  nome: string,
  chave: string,
  id: string,
  mensagem: string,
): Record<string, string> {
  if (example === "s3") return chave.trim() ? { chave: chave.trim() } : {};
  if (example === "dynamodb") return id.trim() ? { id: id.trim() } : {};
  if (example === "sqs") return {};
  if (example === "sns" || example === "http") return mensagem.trim() ? { mensagem: mensagem.trim() } : {};
  return nome.trim() ? { nome: nome.trim() } : {};
}

function invokeCommand(name: string, payload: Record<string, string>): string {
  return `aws lambda invoke --function-name ${shellQuote(name)} --payload ${shellQuote(JSON.stringify(payload))} --cli-binary-format raw-in-base64-out response.json`;
}

function namesOf(items: FunctionItem[]): string {
  if (items.length === 0) return "Nenhuma função.";
  if (items.length <= 5) return `Encontrou ${items.map((item) => item.name).join(", ")}.`;
  return `Encontrou ${items.length} funções.`;
}

function describeNote(detail: FunctionDetail): string {
  return `A função ${detail.name} está ${detail.stateLabel}. Runtime ${detail.runtime}, handler ${detail.handler}, timeout ${detail.timeout}s.`;
}

function pretty(value: string): string {
  try {
    return JSON.stringify(JSON.parse(value), null, 2);
  } catch {
    return value;
  }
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
  onChange: (value: string) => void;
  readOnly?: boolean;
}) {
  return (
    <label className="block text-sm text-primary-800 dark:text-primary-100">
      {label}
      <input
        value={value}
        readOnly={readOnly}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-1 w-full font-mono ${fieldClass}`}
      />
      <span className="mt-1 block text-xs leading-5 text-primary-500">{hint}</span>
    </label>
  );
}

export function LambdaPanel() {
  const [state, setState] = useState("…");
  const [functions, setFunctions] = useState<FunctionItem[]>([]);
  const [functionName, setFunctionName] = useState("ola");
  const [runtime, setRuntime] = useState(PYTHON_RUNTIME);
  const [example, setExample] = useState<ExampleId>("ola");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<FunctionDetail | null>(null);
  const [timeout, setTimeoutValue] = useState("3");
  const [nome, setNome] = useState("floci");
  const [chave, setChave] = useState("ola.txt");
  const [itemId, setItemId] = useState("1");
  const [aviso, setAviso] = useState('{"evento":"pedido.criado"}');
  const [result, setResult] = useState<InvokeResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [tab, setTab] = useState<"painel" | "comandos">("painel");
  const [ready, setReady] = useState(false);

  const record = useCallback((action: string, command: string, note: string) => {
    setCommands((current) => remember(current, { action, command, note }));
  }, []);

  const loadFunctions = useCallback(async () => {
    const body = await request<{ functions: FunctionItem[] }>("/functions");
    setFunctions(body.functions);
    return body.functions;
  }, []);

  const loadDetail = useCallback(async (name: string) => {
    const next = await request<FunctionDetail>(`/functions/${encodeURIComponent(name)}`);
    setDetail(next);
    setTimeoutValue(String(next.timeout));
    return next;
  }, []);

  useEffect(() => {
    if (!aws) return;
    let ignore = false;
    fetch(`${aws.apiUrl}/services/lambda`)
      .then((response) => response.json())
      .then((body: { state?: string }) => {
        if (!ignore && body.state) setState(stateLabel(body.state));
      })
      .catch(() => {
        if (!ignore) setState("parado");
      });
    loadFunctions()
      .then(async (found) => {
        if (ignore) return;
        const preferred = found.find((item) => item.name === "ola") ?? found[0];
        if (!preferred) return;
        setSelected(preferred.name);
        await loadDetail(preferred.name);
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
  }, [loadDetail, loadFunctions]);

  useEffect(() => {
    if (!ready || tab !== "comandos" || commands.length > 0) return;
    let seeded = remember([], {
      action: "Listar funções",
      command: "aws lambda list-functions",
      note: namesOf(functions),
    });
    if (selected && detail) {
      seeded = remember(seeded, {
        action: "Ler a função",
        command: `aws lambda get-function --function-name ${shellQuote(selected)}`,
        note: describeNote(detail),
      });
    }
    setCommands(seeded);
  }, [commands.length, detail, functions, ready, selected, tab]);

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

  function openFunction(name: string) {
    setSelected(name);
    setResult(null);
    void run(async () => {
      const next = await loadDetail(name);
      record("Ler a função", `aws lambda get-function --function-name ${shellQuote(name)}`, describeNote(next));
    });
  }

  function clearFunction() {
    setSelected(null);
    setDetail(null);
    setResult(null);
    setFunctionName(studyOf(runtime, example).defaultName);
    setTimeoutValue("3");
  }

  function chooseRuntime(next: string) {
    const previous = studyOf(runtime, example);
    const nextExample = next === PYTHON_RUNTIME ? "ola" : example;
    const chosen = studyOf(next, nextExample);
    setRuntime(chosen.runtime);
    setExample(chosen.example);
    if (!functionName.trim() || functionName === previous.defaultName) {
      setFunctionName(chosen.defaultName);
    }
  }

  function chooseExample(next: ExampleId) {
    const previous = studyOf(runtime, example);
    const chosen = studyOf(NODE_RUNTIME, next);
    setRuntime(NODE_RUNTIME);
    setExample(chosen.example);
    if (!functionName.trim() || functionName === previous.defaultName) {
      setFunctionName(chosen.defaultName);
    }
  }

  const draft = studyOf(runtime, example);
  const current = detail && selected ? studyOf(detail.runtime, detail.example) : draft;
  const invokeExample = asExample(detail?.example ?? example);
  const payload = invokePayload(invokeExample, nome, chave, itemId, aviso);
  const invokable = Boolean(selected && detail && detail.state !== "Pending" && detail.state !== "Failed" && !busy);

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
          <h1 className="font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">lambda</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            A função executa quando o invoke chega e encerra quando a resposta sai. O handler é o ponto de entrada. O
            cumprimento usa <span className="font-mono">handler.py</span> ou <span className="font-mono">index.js</span>.
            As funções Node.js também leem <span className="font-mono">estudos-bucket</span>, consomem a fila{" "}
            <span className="font-mono">pedidos</span>, leem a tabela <span className="font-mono">Usuarios</span>, leem o
            aviso do tópico <span className="font-mono">pedidos</span> e consomem a mensagem HTTP da API{" "}
            <span className="font-mono">ola-http</span>. Estado
            no emulador: <span className={state === "em execução" ? livePill() : "font-mono"}>{state}</span>.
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

      {tab === "comandos" ? <CommandJournal history={commands} reference={LAMBDA_REFERENCE} /> : null}

      <div className={`mt-8 grid gap-8 lg:grid-cols-2 ${tab === "comandos" ? "hidden" : ""}`}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Funções</h2>
            <button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  const found = await loadFunctions();
                  record("Listar funções", "aws lambda list-functions", namesOf(found));
                  if (selected && found.some((item) => item.name === selected)) {
                    const next = await loadDetail(selected);
                    record(
                      "Ler a função",
                      `aws lambda get-function --function-name ${shellQuote(selected)}`,
                      describeNote(next),
                    );
                    return;
                  }
                  clearFunction();
                });
              }}
            >
              Atualizar
            </button>
          </div>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
          <ul className="mt-3 flex flex-col gap-1">
            {functions.map((item) => {
              const active = item.name === selected;
              return (
                <li key={item.name}>
                  <button
                    type="button"
                    onClick={() => openFunction(item.name)}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${
                      active
                        ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                        : "text-primary-800 hover:bg-primary-100 dark:text-primary-100 dark:hover:bg-primary-800"
                    }`}
                  >
                    <span>{item.name}</span>
                    <span className="ml-2 text-xs opacity-70">{item.runtime}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {functions.length === 0 ? <p className="mt-3 text-sm text-primary-500">Nenhuma função ainda.</p> : null}
          {selected ? (
            <button type="button" className={`mt-3 ${secondaryButton}`} onClick={clearFunction}>
              Nova função
            </button>
          ) : null}

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (selected) return;
              const name = functionName;
              const chosenRuntime = runtime;
              const chosenExample = example;
              void run(async () => {
                const created = await request<FunctionDetail>("/functions", {
                  method: "POST",
                  body: JSON.stringify({ name, runtime: chosenRuntime, example: chosenExample }),
                });
                const study = studyOf(created.runtime, created.example);
                record("Empacotar o zip", zipCommand(study), `O zip leva ${study.filename}.`);
                record("Criar função", createCommand(created.name, study), describeNote(created));
                await loadFunctions();
                setSelected(created.name);
                setDetail(created);
                setTimeoutValue(String(created.timeout));
                setResult(null);
              });
            }}
          >
            <h3 className="text-sm font-medium text-primary-800 dark:text-primary-100">
              {selected ? selected : "Nova função"}
            </h3>
            <div className="mt-3">
              <Field
                label="Nome da função"
                hint="Letras, números, hífen e sublinhado, de 1 a 64 caracteres."
                value={selected ?? functionName}
                readOnly={Boolean(selected)}
                onChange={setFunctionName}
              />
            </div>
            {selected ? null : (
              <>
                <fieldset className="mt-3 flex gap-4 text-sm">
                  <legend className="sr-only">Runtime</legend>
                  <label className="flex items-center gap-2 text-primary-800 dark:text-primary-100">
                    <input
                      type="radio"
                      name="runtime-lambda"
                      checked={runtime === PYTHON_RUNTIME}
                      onChange={() => chooseRuntime(PYTHON_RUNTIME)}
                      className="accent-primary-600"
                    />
                    Python
                  </label>
                  <label className="flex items-center gap-2 text-secondary-800 dark:text-secondary-200">
                    <input
                      type="radio"
                      name="runtime-lambda"
                      checked={runtime === NODE_RUNTIME}
                      onChange={() => chooseRuntime(NODE_RUNTIME)}
                      className="accent-secondary-600"
                    />
                    Node.js
                  </label>
                </fieldset>
                {runtime === NODE_RUNTIME ? (
                  <fieldset className="mt-3 flex flex-col gap-2 text-sm">
                    <legend className="text-primary-800 dark:text-primary-100">Exemplo</legend>
                    {(Object.keys(EXAMPLE_LABEL) as ExampleId[]).map((item) => (
                      <label key={item} className="flex items-center gap-2 text-primary-800 dark:text-primary-100">
                        <input
                          type="radio"
                          name="example-lambda"
                          checked={example === item}
                          onChange={() => chooseExample(item)}
                          className="accent-secondary-600"
                        />
                        {EXAMPLE_LABEL[item]}
                      </label>
                    ))}
                  </fieldset>
                ) : null}
              </>
            )}
            <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
              Runtime <span className="font-mono">{detail?.runtime ?? runtime}</span>, handler{" "}
              <span className="font-mono">{detail?.handler ?? draft.handler}</span>
              {current.example === "ola" ? (
                <>
                  . O papel no ARN é um identificador local.
                </>
              ) : (
                <>
                  . Timeout <span className="font-mono">{detail?.timeout ?? current.timeout}</span>s. O papel no ARN é um
                  identificador local.
                </>
              )}
            </p>
            {detail && selected ? (
              <div className="mt-3">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className={detail.state === "Active" ? livePill() : quietPill()}>{detail.stateLabel}</span>
                  <span className="text-primary-600 dark:text-primary-300">
                    Memória <span className="font-mono">{detail.memory}</span> MB
                  </span>
                </div>
                <p className="mt-2 break-all font-mono text-sm text-primary-900 dark:text-primary-50">{detail.arn}</p>
                <p className="mt-1 break-all font-mono text-xs text-primary-500">{detail.role}</p>
              </div>
            ) : null}
            <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">
              {selected
                ? `aws lambda get-function --function-name ${selected}`
                : createCommand(functionName || draft.defaultName, draft)}
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              {selected ? (
                <button
                  type="button"
                  className={cautionLink}
                  disabled={busy}
                  onClick={() => {
                    const name = selected;
                    void run(async () => {
                      await request(`/functions/${encodeURIComponent(name)}`, { method: "DELETE" });
                      record(
                        "Apagar função",
                        `aws lambda delete-function --function-name ${shellQuote(name)}`,
                        `Apagou a função ${name}.`,
                      );
                      clearFunction();
                      await loadFunctions();
                    });
                  }}
                >
                  Apagar função
                </button>
              ) : (
                <button type="submit" className={primaryButton} disabled={busy}>
                  Criar
                </button>
              )}
            </div>
          </form>

          {selected && detail ? (
            <form
              className="mt-6"
              onSubmit={(event) => {
                event.preventDefault();
                const name = selected;
                const seconds = Number(timeout);
                void run(async () => {
                  const next = await request<FunctionDetail>(`/functions/${encodeURIComponent(name)}`, {
                    method: "PUT",
                    body: JSON.stringify({ timeout: seconds }),
                  });
                  setDetail(next);
                  setTimeoutValue(String(next.timeout));
                  record(
                    "Alterar timeout",
                    `aws lambda update-function-configuration --function-name ${shellQuote(name)} --timeout ${next.timeout}`,
                    `O timeout passou a ${next.timeout}s.`,
                  );
                });
              }}
            >
              <Field
                label="Timeout"
                hint="Segundos de 1 a 900. A alteração não reenvia o zip."
                value={timeout}
                onChange={setTimeoutValue}
              />
              <div className="mt-3">
                <button type="submit" className={secondaryButton} disabled={busy}>
                  Salvar timeout
                </button>
              </div>
            </form>
          ) : null}
        </div>

        <div>
          <h2 className="text-sm font-medium uppercase tracking-wide text-secondary-800 dark:text-secondary-200">
            Invoke
          </h2>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
          <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
            {invokeExample === "s3" ? (
              <>
                O invoke pede o objeto no bucket <span className="font-mono">estudos-bucket</span>. Sem chave, a função lê{" "}
                <span className="font-mono">ola.txt</span>.
              </>
            ) : invokeExample === "sqs" ? (
              <>
                O invoke lê uma mensagem da fila <span className="font-mono">pedidos</span> e apaga depois de tratar.
              </>
            ) : invokeExample === "dynamodb" ? (
              <>
                O invoke lê o item pela chave <span className="font-mono">id</span> na tabela{" "}
                <span className="font-mono">Usuarios</span>. Sem id, a função lê <span className="font-mono">1</span>.
              </>
            ) : invokeExample === "sns" ? (
              <>
                O invoke entrega o texto em <span className="font-mono">mensagem</span>. Quando o tópico chama a função, o
                mesmo texto chega em <span className="font-mono">Records[0].Sns.Message</span>.
              </>
            ) : invokeExample === "http" ? (
              <>
                O invoke entrega o texto em <span className="font-mono">mensagem</span>. Quando o API Gateway chama a
                função, o mesmo texto chega em <span className="font-mono">body</span>.
              </>
            ) : (
              <>
                O invoke entrega o evento ao handler. Se <span className="font-mono">nome</span> vier vazio, a função
                responde <span className="font-mono">ola, mundo</span>.
              </>
            )}
          </p>
          <pre className="mt-3 overflow-x-auto rounded-md border-l-4 border-primary-300 bg-primary-50 p-3 font-mono text-xs leading-5 text-primary-900 dark:border-primary-700 dark:bg-primary-950 dark:text-primary-50">
            {detail?.source || current.source}
          </pre>
          <form
            className="mt-4 flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!selected) return;
              const name = selected;
              const body = payload;
              void run(async () => {
                const invoked = await request<InvokeResult>(`/functions/${encodeURIComponent(name)}/invoke`, {
                  method: "POST",
                  body: JSON.stringify(body),
                });
                setResult(invoked);
                record("Invocar", invokeCommand(name, body), `A resposta foi ${invoked.response}.`);
                record("Ler a resposta", "cat response.json", invoked.response);
              });
            }}
          >
            {invokeExample === "s3" ? (
              <Field
                label="Chave no payload"
                hint='Vai em {"chave":"..."}. Em branco, o handler usa ola.txt.'
                value={chave}
                onChange={setChave}
              />
            ) : invokeExample === "dynamodb" ? (
              <Field
                label="Id no payload"
                hint='Vai em {"id":"..."}. Em branco, o handler usa 1.'
                value={itemId}
                onChange={setItemId}
              />
            ) : invokeExample === "sqs" ? (
              <p className="text-sm leading-6 text-primary-700 dark:text-primary-200">
                O payload vai vazio. A função usa a fila <span className="font-mono">pedidos</span>.
              </p>
            ) : invokeExample === "sns" ? (
              <Field
                label="Mensagem no payload"
                hint='Vai em {"mensagem":"..."}. No disparo do tópico, o texto chega em Records[0].Sns.Message.'
                value={aviso}
                onChange={setAviso}
              />
            ) : invokeExample === "http" ? (
              <Field
                label="Mensagem no payload"
                hint='Vai em {"mensagem":"..."}. No pedido HTTP, o texto chega em body.'
                value={aviso}
                onChange={setAviso}
              />
            ) : (
              <Field
                label="Nome no payload"
                hint='Vai em {"nome":"..."}. Em branco, o handler usa mundo.'
                value={nome}
                onChange={setNome}
              />
            )}
            <p className="break-all font-mono text-xs leading-5 text-primary-500">
              {selected ? invokeCommand(selected, payload) : invokeCommand(draft.defaultName, payload)}
            </p>
            <div>
              <button type="submit" className={primaryButton} disabled={!invokable}>
                Invocar
              </button>
            </div>
          </form>
          {selected ? null : <p className="mt-3 text-sm text-primary-500">Crie ou escolha uma função para invocar.</p>}
          {result ? (
            <div className="mt-6">
              <h3 className="font-mono text-sm font-medium text-primary-900 dark:text-primary-50">response.json</h3>
              <pre className="mt-2 overflow-x-auto rounded-md border-l-4 border-secondary-500 bg-primary-50 p-3 font-mono text-sm text-primary-900 dark:bg-primary-950 dark:text-primary-50">
                {pretty(result.response)}
              </pre>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
}
