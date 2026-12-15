"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { cautionLink, fieldClass, livePill, primaryButton, secondaryButton, textLink } from "@/lib/ui";
import { CommandJournal, ExampleTabs, S3_REFERENCE, remember, s3Uri, shellQuote, type CommandEntry } from "./command-journal";

interface BucketItem {
  name: string;
  createdAt: string | null;
}

interface ObjectItem {
  key: string;
  size: number;
  lastModified: string | null;
}

interface ObjectContent {
  key: string;
  content: string;
}

const aws = cloudById("aws");
const api = aws ? `${aws.apiUrl}/s3` : "";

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

function listedObjects(objects: ObjectItem[]): string {
  if (objects.length === 0) return "Nenhum objeto.";
  if (objects.length <= 5) return `Encontrou ${objects.map((object) => object.key).join(", ")}.`;
  return `Encontrou ${objects.length} objetos.`;
}

function listCommand(bucket: string, objectPrefix: string): string {
  const prefix = objectPrefix.trim();
  return prefix ? `aws s3 ls ${s3Uri(bucket, prefix)}` : `aws s3 ls ${s3Uri(bucket)}`;
}

function uploadCommand(bucket: string, key: string, body: string): string {
  const target = s3Uri(bucket, key);
  if (body.includes("\n")) return `aws s3 cp - ${target}`;
  return `echo ${shellQuote(body)} | aws s3 cp - ${target}`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${api}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...init?.headers },
  });
  if (!response.ok) throw new Error(await readError(response));
  return (await response.json()) as T;
}

export function S3Panel() {
  const [state, setState] = useState("…");
  const [buckets, setBuckets] = useState<BucketItem[]>([]);
  const [bucketName, setBucketName] = useState("estudos-bucket");
  const [selected, setSelected] = useState<string | null>(null);
  const [force, setForce] = useState(false);
  const [objects, setObjects] = useState<ObjectItem[]>([]);
  const [prefix, setPrefix] = useState("");
  const [objectKey, setObjectKey] = useState("ola.txt");
  const [content, setContent] = useState("ola floci");
  const [preview, setPreview] = useState<ObjectContent | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [tab, setTab] = useState<"painel" | "comandos">("painel");
  const [ready, setReady] = useState(false);

  const record = useCallback((action: string, command: string, note: string) => {
    setCommands((current) => remember(current, { action, command, note }));
  }, []);

  const loadBuckets = useCallback(async () => {
    const body = await request<{ buckets: BucketItem[] }>("/buckets");
    setBuckets(body.buckets);
    return body.buckets;
  }, []);

  const loadObjects = useCallback(async (bucket: string, objectPrefix: string) => {
    const params = new URLSearchParams();
    if (objectPrefix.trim()) params.set("prefix", objectPrefix.trim());
    const query = params.size ? `?${params}` : "";
    const body = await request<{ objects: ObjectItem[] }>(
      `/buckets/${encodeURIComponent(bucket)}/objects${query}`,
    );
    setObjects(body.objects);
    return body.objects;
  }, []);

  useEffect(() => {
    if (!aws) return;
    let ignore = false;
    fetch(`${aws.apiUrl}/services/s3`)
      .then((response) => response.json())
      .then((body: { state?: string }) => {
        if (!ignore && body.state) setState(stateLabel(body.state));
      })
      .catch(() => {
        if (!ignore) setState("parado");
      });
    loadBuckets()
      .catch((reason: Error) => {
        if (!ignore) setError(reason.message);
      })
      .finally(() => {
        if (!ignore) setReady(true);
      });
    return () => {
      ignore = true;
    };
  }, [loadBuckets]);

  useEffect(() => {
    if (!ready || tab !== "comandos" || commands.length > 0) return;
    const names = buckets.map((bucket) => bucket.name);
    let seeded = remember([], {
      action: "Listar buckets",
      command: "aws s3 ls",
      note: names.length ? `Encontrou ${names.join(", ")}.` : "Nenhum bucket.",
    });
    if (selected) {
      seeded = remember(seeded, {
        action: "Listar objetos",
        command: listCommand(selected, prefix),
        note: objects.length ? listedObjects(objects) : `Lista de ${selected}.`,
      });
    }
    setCommands(seeded);
  }, [buckets, commands.length, objects, prefix, ready, selected, tab]);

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

  return (
    <section className="max-w-5xl">
      <ToneBar className="mb-4 w-28" />
      <p className="text-sm">
        <Link href="/aws" className={textLink}>
          AWS
        </Link>
      </p>
      <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">s3</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            O bucket é o recipiente. A chave é o nome do objeto dentro dele, como{" "}
            <span className="font-mono text-secondary-800 dark:text-secondary-200">notas/2026/marco.pdf</span>. Estado
            no emulador: <span className={state === "em execução" ? livePill() : "font-mono"}>{state}</span>.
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

      {tab === "comandos" ? <CommandJournal history={commands} reference={S3_REFERENCE} /> : null}

      <div className={`mt-8 grid gap-8 lg:grid-cols-2 ${tab === "comandos" ? "hidden" : ""}`}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Buckets</h2>
            <button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  const found = await loadBuckets();
                  const names = found.map((bucket) => bucket.name);
                  record(
                    "Listar buckets",
                    "aws s3 ls",
                    names.length ? `Encontrou ${names.join(", ")}.` : "Nenhum bucket.",
                  );
                  const typed = bucketName.trim();
                  const current = selected && found.some((bucket) => bucket.name === selected) ? selected : null;
                  const named = !current && found.some((bucket) => bucket.name === typed) ? typed : null;
                  const target = current ?? named;
                  if (!target) {
                    setSelected(null);
                    setObjects([]);
                    setPreview(null);
                    return;
                  }
                  setSelected(target);
                  const foundObjects = await loadObjects(target, prefix);
                  setPreview((currentPreview) =>
                    currentPreview && foundObjects.some((object) => object.key === currentPreview.key)
                      ? currentPreview
                      : null,
                  );
                  record("Listar objetos", listCommand(target, prefix), listedObjects(foundObjects));
                });
              }}
            >
              Atualizar
            </button>
          </div>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
          <p className="mt-2 font-mono text-xs text-primary-500">aws s3 mb s3://nome</p>
          <form
            className="mt-3 flex gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void run(async () => {
                const created = await request<{ name: string }>("/buckets", {
                  method: "POST",
                  body: JSON.stringify({ name: bucketName }),
                });
                record("Criar bucket", `aws s3 mb ${s3Uri(created.name)}`, `Criou o bucket ${created.name}.`);
                await loadBuckets();
                setSelected(created.name);
                setPreview(null);
                const found = await loadObjects(created.name, prefix);
                record("Listar objetos", listCommand(created.name, prefix), listedObjects(found));
              });
            }}
          >
            <input
              value={bucketName}
              onChange={(event) => setBucketName(event.target.value)}
              aria-label="Nome do bucket"
              className={`min-w-0 flex-1 font-mono ${fieldClass}`}
            />
            <button type="submit" disabled={busy} className={primaryButton}>
              Criar
            </button>
          </form>
          <ul className="mt-3 flex flex-col gap-1">
            {buckets.map((bucket) => {
              const active = bucket.name === selected;
              return (
                <li key={bucket.name}>
                  <button
                    type="button"
                    onClick={() => {
                      setSelected(bucket.name);
                      setPreview(null);
                      void run(async () => {
                        const found = await loadObjects(bucket.name, prefix);
                        record("Listar objetos", listCommand(bucket.name, prefix), listedObjects(found));
                      });
                    }}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${
                      active
                        ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                        : "text-primary-800 hover:bg-primary-100 dark:text-primary-100 dark:hover:bg-primary-800"
                    }`}
                  >
                    {bucket.name}
                  </button>
                </li>
              );
            })}
          </ul>
          {selected ? (
            <form
              className="mt-3 flex flex-wrap items-center gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const bucket = selected;
                void run(async () => {
                  const params = new URLSearchParams();
                  if (force) params.set("force", "true");
                  const query = params.size ? `?${params}` : "";
                  await request(`/buckets/${encodeURIComponent(bucket)}${query}`, { method: "DELETE" });
                  record(
                    "Apagar bucket",
                    `aws s3 rb ${s3Uri(bucket)}${force ? " --force" : ""}`,
                    force ? `Apagou os objetos e o bucket ${bucket}.` : `Apagou o bucket ${bucket}.`,
                  );
                  setSelected(null);
                  setObjects([]);
                  setPreview(null);
                  await loadBuckets();
                });
              }}
            >
              <label className="flex items-center gap-2 text-sm text-secondary-800 dark:text-secondary-200">
                <input
                  type="checkbox"
                  checked={force}
                  onChange={(event) => setForce(event.target.checked)}
                  className="accent-secondary-600"
                />
                Apagar os objetos junto
              </label>
              <button type="submit" disabled={busy} className={secondaryButton}>
                Apagar bucket
              </button>
            </form>
          ) : (
            <p className="mt-3 text-sm text-primary-500">Escolha um bucket para ver os objetos.</p>
          )}
          <p className="mt-2 font-mono text-xs text-primary-500">aws s3 rb s3://bucket</p>
        </div>

        <div>
          <h2 className="text-sm font-medium uppercase tracking-wide text-secondary-800 dark:text-secondary-200">
            Objetos
          </h2>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
          <p className="mt-2 font-mono text-xs text-secondary-700 dark:text-secondary-300">
            {selected ? `aws s3 cp - s3://${selected}/chave` : "aws s3 cp - s3://bucket/chave"}
          </p>
          <form
            className="mt-3 flex flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              if (!selected) return;
              const bucket = selected;
              void run(async () => {
                await request(`/buckets/${encodeURIComponent(bucket)}/objects`, {
                  method: "PUT",
                  body: JSON.stringify({ key: objectKey, content }),
                });
                record("Gravar", uploadCommand(bucket, objectKey, content), `Gravou o texto na chave ${objectKey}.`);
                await loadObjects(bucket, prefix);
              });
            }}
          >
            <input
              value={prefix}
              onChange={(event) => setPrefix(event.target.value)}
              aria-label="Prefixo"
              placeholder="Prefixo, como notas/"
              className={`font-mono ${fieldClass}`}
            />
            <input
              value={objectKey}
              onChange={(event) => setObjectKey(event.target.value)}
              aria-label="Chave do objeto"
              placeholder="Chave, como ola.txt"
              className={`font-mono ${fieldClass}`}
            />
            <textarea
              value={content}
              onChange={(event) => setContent(event.target.value)}
              aria-label="Conteúdo do objeto"
              rows={4}
              className={`font-mono ${fieldClass}`}
            />
            <div className="flex gap-2">
              <button type="submit" disabled={busy || !selected} className={primaryButton}>
                Gravar
              </button>
              <button
                type="button"
                disabled={busy || !selected}
                onClick={() => {
                  if (!selected) return;
                  const bucket = selected;
                  void run(async () => {
                    const found = await loadObjects(bucket, prefix);
                    record("Listar objetos", listCommand(bucket, prefix), listedObjects(found));
                  });
                }}
                className={secondaryButton}
              >
                Listar
              </button>
            </div>
          </form>
          <ul className="mt-3 flex flex-col gap-2">
            {objects.map((object) => (
              <li
                key={object.key}
                className="flex items-center justify-between gap-2 rounded-md border border-primary-100 bg-white px-2 py-1.5 dark:border-primary-800 dark:bg-primary-950"
              >
                <span className="min-w-0 truncate font-mono text-sm">{object.key}</span>
                <span className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    disabled={busy || !selected}
                    onClick={() => {
                      if (!selected) return;
                      const bucket = selected;
                      void run(async () => {
                        const params = new URLSearchParams({ key: object.key });
                        const body = await request<ObjectContent>(
                          `/buckets/${encodeURIComponent(bucket)}/object?${params}`,
                        );
                        setPreview(body);
                        record("Ler", `aws s3 cp ${s3Uri(bucket, object.key)} -`, `Leu ${object.key}.`);
                      });
                    }}
                    className={`text-sm ${textLink}`}
                  >
                    Ler
                  </button>
                  <button
                    type="button"
                    disabled={busy || !selected}
                    onClick={() => {
                      if (!selected) return;
                      const bucket = selected;
                      void run(async () => {
                        const params = new URLSearchParams({ key: object.key });
                        await request(`/buckets/${encodeURIComponent(bucket)}/object?${params}`, {
                          method: "DELETE",
                        });
                        record("Apagar objeto", `aws s3 rm ${s3Uri(bucket, object.key)}`, `Apagou ${object.key}.`);
                        if (preview?.key === object.key) setPreview(null);
                        await loadObjects(bucket, prefix);
                      });
                    }}
                    className={cautionLink}
                  >
                    Apagar
                  </button>
                </span>
              </li>
            ))}
          </ul>
          {selected && objects.length === 0 ? (
            <p className="mt-3 text-sm text-primary-500">Nenhum objeto neste bucket.</p>
          ) : null}
        </div>
      </div>

      {preview && tab === "painel" ? (
        <div className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-mono text-sm font-medium text-primary-900 dark:text-primary-50">{preview.key}</h2>
            <button
              type="button"
              onClick={() => {
                const blob = new Blob([preview.content], { type: "text/plain;charset=utf-8" });
                const url = URL.createObjectURL(blob);
                const link = document.createElement("a");
                link.href = url;
                const file = preview.key.split("/").pop() || "objeto.txt";
                link.download = file;
                link.click();
                URL.revokeObjectURL(url);
                if (selected) {
                  record(
                    "Baixar",
                    `aws s3 cp ${s3Uri(selected, preview.key)} ${shellQuote(`./${file}`)}`,
                    `Baixou ${preview.key}.`,
                  );
                }
              }}
              className={`text-sm ${textLink}`}
            >
              Baixar
            </button>
          </div>
          <pre className="mt-2 overflow-x-auto rounded-md border-l-4 border-secondary-500 bg-primary-50 p-3 font-mono text-sm text-primary-900 dark:bg-primary-950 dark:text-primary-50">
            {preview.content}
          </pre>
        </div>
      ) : null}
    </section>
  );
}
