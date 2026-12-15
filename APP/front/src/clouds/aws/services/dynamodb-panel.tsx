"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { cautionLink, fieldClass, livePill, primaryButton, quietPill, secondaryButton, textLink } from "@/lib/ui";
import {
  CommandJournal,
  DYNAMODB_REFERENCE,
  ExampleTabs,
  remember,
  shellQuote,
  type CommandEntry,
} from "./command-journal";

interface TableItem {
  name: string;
}

interface TableDetail {
  name: string;
  status: string;
  statusLabel: string;
  keyAttribute: string;
  keyType: string;
  keyTypeLabel: string;
  billingMode: string;
  billingLabel: string;
  itemCount: number;
}

interface ItemRow {
  id: string;
  nome: string;
}

const aws = cloudById("aws");
const api = aws ? `${aws.apiUrl}/dynamodb` : "";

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

function itemDocument(id: string, nome: string): string {
  return JSON.stringify({ id: { S: id }, nome: { S: nome } });
}

function keyDocument(id: string): string {
  return JSON.stringify({ id: { S: id } });
}

function createCommand(name: string): string {
  return `aws dynamodb create-table --table-name ${shellQuote(name)} --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH --billing-mode PAY_PER_REQUEST`;
}

function listedItems(items: ItemRow[]): string {
  if (items.length === 0) return "Nenhum item.";
  if (items.length <= 5) return `Encontrou ${items.map((item) => item.id).join(", ")}.`;
  return `Encontrou ${items.length} itens.`;
}

function describeNote(detail: TableDetail): string {
  return `A tabela ${detail.name} está ${detail.statusLabel}. A chave é ${detail.keyAttribute} (${detail.keyTypeLabel}) e a capacidade é ${detail.billingLabel}. Contagem aproximada: ${detail.itemCount}.`;
}

function usesExampleKey(detail: TableDetail): boolean {
  return detail.keyAttribute === "id" && detail.keyType === "S";
}

function acceptsItems(detail: TableDetail): boolean {
  return (detail.status === "ACTIVE" || detail.status === "UPDATING") && usesExampleKey(detail);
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

export function DynamodbPanel() {
  const [state, setState] = useState("…");
  const [tables, setTables] = useState<TableItem[]>([]);
  const [tableName, setTableName] = useState("Usuarios");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<TableDetail | null>(null);
  const [items, setItems] = useState<ItemRow[]>([]);
  const [itemId, setItemId] = useState("1");
  const [itemName, setItemName] = useState("Ana");
  const [preview, setPreview] = useState<ItemRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [tab, setTab] = useState<"painel" | "comandos">("painel");
  const [ready, setReady] = useState(false);

  const record = useCallback((action: string, command: string, note: string) => {
    setCommands((current) => remember(current, { action, command, note }));
  }, []);

  const loadTables = useCallback(async () => {
    const body = await request<{ tables: TableItem[] }>("/tables");
    setTables(body.tables);
    return body.tables;
  }, []);

  const loadDetail = useCallback(async (name: string) => {
    const next = await request<TableDetail>(`/tables/${encodeURIComponent(name)}`);
    setDetail(next);
    return next;
  }, []);

  const loadItems = useCallback(async (name: string) => {
    const body = await request<{ items: ItemRow[] }>(`/tables/${encodeURIComponent(name)}/items`);
    setItems(body.items);
    return body.items;
  }, []);

  useEffect(() => {
    if (!aws) return;
    let ignore = false;
    fetch(`${aws.apiUrl}/services/dynamodb`)
      .then((response) => response.json())
      .then((body: { state?: string }) => {
        if (!ignore && body.state) setState(stateLabel(body.state));
      })
      .catch(() => {
        if (!ignore) setState("parado");
      });
    loadTables()
      .then(async (found) => {
        if (ignore) return;
        const preferred = found.find((table) => table.name === "Usuarios") ?? found[0];
        if (!preferred) return;
        setSelected(preferred.name);
        const next = await loadDetail(preferred.name);
        if (acceptsItems(next)) await loadItems(preferred.name);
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
  }, [loadDetail, loadItems, loadTables]);

  useEffect(() => {
    if (!selected || detail?.status !== "CREATING") return;
    const timer = setInterval(() => {
      void loadDetail(selected)
        .then((next) => {
          if (acceptsItems(next)) return loadItems(selected);
          return undefined;
        })
        .catch((reason: Error) => {
          if (reason.message.includes("não existe")) {
            setSelected(null);
            setDetail(null);
            setItems([]);
            setError("Essa tabela não existe.");
            void loadTables();
          }
        });
    }, 1000);
    return () => clearInterval(timer);
  }, [detail?.status, loadDetail, loadItems, loadTables, selected]);

  useEffect(() => {
    if (!ready || tab !== "comandos" || commands.length > 0) return;
    const names = tables.map((table) => table.name);
    let seeded = remember([], {
      action: "Listar tabelas",
      command: "aws dynamodb list-tables",
      note: names.length ? `Encontrou ${names.join(", ")}.` : "Nenhuma tabela.",
    });
    if (selected && detail) {
      seeded = remember(seeded, {
        action: "Abrir tabela",
        command: `aws dynamodb describe-table --table-name ${shellQuote(selected)}`,
        note: describeNote(detail),
      });
      seeded = remember(seeded, {
        action: "Listar itens",
        command: `aws dynamodb scan --table-name ${shellQuote(selected)}`,
        note: listedItems(items),
      });
    }
    setCommands(seeded);
  }, [commands.length, detail, items, ready, selected, tab, tables]);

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

  function openTable(name: string) {
    setSelected(name);
    setPreview(null);
    void run(async () => {
      const next = await loadDetail(name);
      record("Abrir tabela", `aws dynamodb describe-table --table-name ${shellQuote(name)}`, describeNote(next));
      if (!acceptsItems(next)) {
        setItems([]);
        return;
      }
      const found = await loadItems(name);
      record("Listar itens", `aws dynamodb scan --table-name ${shellQuote(name)}`, listedItems(found));
    });
  }

  const writable = Boolean(selected && detail && acceptsItems(detail) && !busy);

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
          <h1 className="font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">dynamodb</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            A tabela guarda itens encontrados pela chave <span className="font-mono">id</span>. A leitura pede essa chave
            e devolve o item, sem percorrer a tabela. Neste exemplo a chave é texto e a capacidade é sob demanda. Estado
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

      {tab === "comandos" ? <CommandJournal history={commands} reference={DYNAMODB_REFERENCE} /> : null}

      <div className={`mt-8 grid gap-8 lg:grid-cols-2 ${tab === "comandos" ? "hidden" : ""}`}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Tabelas</h2>
            <button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  const found = await loadTables();
                  const names = found.map((table) => table.name);
                  record(
                    "Listar tabelas",
                    "aws dynamodb list-tables",
                    names.length ? `Encontrou ${names.join(", ")}.` : "Nenhuma tabela.",
                  );
                  if (selected && found.some((table) => table.name === selected)) {
                    const next = await loadDetail(selected);
                    record(
                      "Abrir tabela",
                      `aws dynamodb describe-table --table-name ${shellQuote(selected)}`,
                      describeNote(next),
                    );
                    if (acceptsItems(next)) {
                      const rows = await loadItems(selected);
                      record("Listar itens", `aws dynamodb scan --table-name ${shellQuote(selected)}`, listedItems(rows));
                    }
                    return;
                  }
                  setSelected(null);
                  setDetail(null);
                  setItems([]);
                  setPreview(null);
                });
              }}
            >
              Atualizar
            </button>
          </div>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
          <ul className="mt-3 flex flex-col gap-1">
            {tables.map((table) => {
              const active = table.name === selected;
              return (
                <li key={table.name}>
                  <button
                    type="button"
                    onClick={() => openTable(table.name)}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${
                      active
                        ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                        : "text-primary-800 hover:bg-primary-100 dark:text-primary-100 dark:hover:bg-primary-800"
                    }`}
                  >
                    {table.name}
                  </button>
                </li>
              );
            })}
          </ul>
          {tables.length === 0 ? <p className="mt-3 text-sm text-primary-500">Nenhuma tabela ainda.</p> : null}
          {selected ? (
            <button
              type="button"
              className={`mt-3 ${secondaryButton}`}
              onClick={() => {
                setSelected(null);
                setDetail(null);
                setItems([]);
                setPreview(null);
                setTableName("Usuarios");
              }}
            >
              Nova tabela
            </button>
          ) : null}

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (selected) return;
              const name = tableName;
              void run(async () => {
                const created = await request<TableDetail>("/tables", {
                  method: "POST",
                  body: JSON.stringify({ name }),
                });
                record("Criar tabela", createCommand(created.name), describeNote(created));
                await loadTables();
                setSelected(created.name);
                setDetail(created);
                setPreview(null);
                if (acceptsItems(created)) {
                  const found = await loadItems(created.name);
                  record("Listar itens", `aws dynamodb scan --table-name ${shellQuote(created.name)}`, listedItems(found));
                } else {
                  setItems([]);
                }
              });
            }}
          >
            <h3 className="text-sm font-medium text-primary-800 dark:text-primary-100">
              {selected ? selected : "Nova tabela"}
            </h3>
            <div className="mt-3">
              <Field
                label="Nome da tabela"
                hint="Letras, números, ponto, hífen e sublinhado, de 3 a 255 caracteres."
                value={selected ?? tableName}
                readOnly={Boolean(selected)}
                onChange={setTableName}
              />
            </div>
            <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
              A chave é <span className="font-mono">id</span> ({detail?.keyTypeLabel ?? "texto"}) e a capacidade é{" "}
              {detail?.billingLabel ?? "sob demanda"}.
            </p>
            {detail && selected ? (
              <div className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <span className={detail.status === "ACTIVE" ? livePill() : quietPill()}>{detail.statusLabel}</span>
                <span className="text-primary-600 dark:text-primary-300">
                  Contagem aproximada: <span className="font-mono">{detail.itemCount}</span>
                </span>
              </div>
            ) : null}
            {detail && selected && !usesExampleKey(detail) ? (
              <p className="mt-3 text-sm text-primary-600 dark:text-primary-300">
                Neste exemplo a leitura usa a chave id, do tipo texto. Esta tabela usa {detail.keyAttribute || "outra chave"}.
              </p>
            ) : null}
            {detail?.status === "CREATING" ? (
              <p className="mt-3 text-sm text-primary-600 dark:text-primary-300">
                A gravação fica disponível quando a tabela estiver ativa.
              </p>
            ) : null}
            <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">
              {selected
                ? `aws dynamodb describe-table --table-name ${selected}`
                : createCommand(tableName || "Usuarios")}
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
                      await request(`/tables/${encodeURIComponent(name)}`, { method: "DELETE" });
                      record(
                        "Apagar tabela",
                        `aws dynamodb delete-table --table-name ${shellQuote(name)}`,
                        `Apagou a tabela ${name} e os itens.`,
                      );
                      setSelected(null);
                      setDetail(null);
                      setItems([]);
                      setPreview(null);
                      setTableName("Usuarios");
                      await loadTables();
                    });
                  }}
                >
                  Apagar tabela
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
          <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Itens</h2>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
          {selected ? (
            <form
              className="mt-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (!selected || !writable) return;
                const table = selected;
                const id = itemId;
                const nome = itemName;
                void run(async () => {
                  const saved = await request<ItemRow>(`/tables/${encodeURIComponent(table)}/items`, {
                    method: "PUT",
                    body: JSON.stringify({ id, nome }),
                  });
                  record(
                    "Gravar",
                    `aws dynamodb put-item --table-name ${shellQuote(table)} --item ${shellQuote(itemDocument(saved.id, saved.nome))}`,
                    `Gravou o item ${saved.id}. Se a chave já existia, o item inteiro foi substituído.`,
                  );
                  setPreview(saved);
                  await loadItems(table);
                  await loadDetail(table);
                });
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="id"
                  hint="Chave do item. No comando, S indica que o valor é texto."
                  value={itemId}
                  onChange={setItemId}
                />
                <Field label="nome" hint="Atributo de texto gravado junto com a chave." value={itemName} onChange={setItemName} />
              </div>
              <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">
                aws dynamodb put-item --table-name {selected} --item {itemDocument(itemId || "1", itemName || "Ana")}
              </p>
              <div className="mt-4 flex flex-wrap gap-3">
                <button type="submit" className={primaryButton} disabled={!writable}>
                  Gravar
                </button>
                <button
                  type="button"
                  className={secondaryButton}
                  disabled={!writable}
                  onClick={() => {
                    if (!selected) return;
                    const table = selected;
                    void run(async () => {
                      const found = await loadItems(table);
                      record("Listar itens", `aws dynamodb scan --table-name ${shellQuote(table)}`, listedItems(found));
                      await loadDetail(table);
                    });
                  }}
                >
                  Listar
                </button>
              </div>
            </form>
          ) : (
            <p className="mt-3 text-sm text-primary-500">Escolha uma tabela para gravar e ler itens.</p>
          )}

          <ul className="mt-4 flex flex-col gap-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-md border border-primary-100 px-3 py-2 dark:border-primary-800"
              >
                <span className="min-w-0 font-mono text-sm text-primary-900 dark:text-primary-50">
                  <span className="text-primary-500">{item.id}</span>
                  <span className="px-2 text-primary-300">·</span>
                  {item.nome}
                </span>
                <span className="flex shrink-0 gap-3">
                  <button
                    type="button"
                    className={textLink}
                    disabled={!writable}
                    onClick={() => {
                      if (!selected) return;
                      const table = selected;
                      void run(async () => {
                        const found = await request<ItemRow>(
                          `/tables/${encodeURIComponent(table)}/item?id=${encodeURIComponent(item.id)}`,
                        );
                        setPreview(found);
                        record(
                          "Ler",
                          `aws dynamodb get-item --table-name ${shellQuote(table)} --key ${shellQuote(keyDocument(found.id))}`,
                          `Leu o item ${found.id}. O nome é ${found.nome}.`,
                        );
                      });
                    }}
                  >
                    Ler
                  </button>
                  <button
                    type="button"
                    className={cautionLink}
                    disabled={!writable}
                    onClick={() => {
                      if (!selected) return;
                      const table = selected;
                      void run(async () => {
                        await request(`/tables/${encodeURIComponent(table)}/item`, {
                          method: "DELETE",
                          body: JSON.stringify({ id: item.id }),
                        });
                        record(
                          "Apagar item",
                          `aws dynamodb delete-item --table-name ${shellQuote(table)} --key ${shellQuote(keyDocument(item.id))}`,
                          `Apagou o item ${item.id}.`,
                        );
                        if (preview?.id === item.id) setPreview(null);
                        await loadItems(table);
                        await loadDetail(table);
                      });
                    }}
                  >
                    Apagar
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {selected && items.length === 0 ? (
            <p className="mt-3 text-sm text-primary-500">Nenhum item nesta tabela.</p>
          ) : null}
          {selected ? (
            <p className="mt-3 text-sm leading-6 text-primary-600 dark:text-primary-300">
              Ler pede a chave id e devolve o item. Listar percorre os itens com o scan. A contagem ao lado é aproximada.
            </p>
          ) : null}
        </div>
      </div>

      {preview && tab === "painel" ? (
        <div className="mt-8">
          <h2 className="font-mono text-sm font-medium text-primary-900 dark:text-primary-50">{preview.id}</h2>
          <p className="mt-1 text-sm text-primary-600 dark:text-primary-300">Item devolvido pela chave.</p>
          <pre className="mt-2 overflow-x-auto rounded-md border-l-4 border-secondary-500 bg-primary-50 p-3 font-mono text-sm text-primary-900 dark:bg-primary-950 dark:text-primary-50">
            {JSON.stringify({ id: { S: preview.id }, nome: { S: preview.nome } }, null, 2)}
          </pre>
        </div>
      ) : null}
    </section>
  );
}
