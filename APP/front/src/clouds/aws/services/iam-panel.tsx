"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { cautionLink, fieldClass, livePill, primaryButton, secondaryButton, textLink } from "@/lib/ui";
import { CommandJournal, ExampleTabs, IAM_REFERENCE, remember, shellQuote, type CommandEntry } from "./command-journal";

interface NamedArn {
  name: string;
  arn: string;
}

interface UserDetail extends NamedArn {
  id: string;
  createdAt: string | null;
}

interface PolicyDetail extends NamedArn {
  attachmentCount: number;
  document: string;
  effect: string;
  action: string;
  resource: string;
}

type Preview = { kind: "user"; detail: UserDetail } | { kind: "policy"; detail: PolicyDetail };

const aws = cloudById("aws");
const api = aws ? `${aws.apiUrl}/iam` : "";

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

function policyDocument(action: string, resource: string): string {
  return JSON.stringify({
    Version: "2012-10-17",
    Statement: [{ Effect: "Allow", Action: action, Resource: resource }],
  });
}

function createPolicyCommand(name: string, action: string, resource: string): string {
  return `aws iam create-policy --policy-name ${shellQuote(name)} --policy-document ${shellQuote(policyDocument(action, resource))}`;
}

function namesOf(items: NamedArn[], empty: string): string {
  if (items.length === 0) return empty;
  if (items.length <= 5) return `Encontrou ${items.map((item) => item.name).join(", ")}.`;
  return `Encontrou ${items.length} itens.`;
}

function pretty(document: string): string {
  try {
    return JSON.stringify(JSON.parse(document), null, 2);
  } catch {
    return document;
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

export function IamPanel() {
  const [state, setState] = useState("…");
  const [users, setUsers] = useState<NamedArn[]>([]);
  const [userName, setUserName] = useState("estudo");
  const [selected, setSelected] = useState<string | null>(null);
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [policies, setPolicies] = useState<NamedArn[]>([]);
  const [attached, setAttached] = useState<NamedArn[]>([]);
  const [policyName, setPolicyName] = useState("EstudoListarBucket");
  const [action, setAction] = useState("s3:ListBucket");
  const [resource, setResource] = useState("arn:aws:s3:::estudos-bucket");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [commands, setCommands] = useState<CommandEntry[]>([]);
  const [tab, setTab] = useState<"painel" | "comandos">("painel");
  const [ready, setReady] = useState(false);

  const record = useCallback((entryAction: string, command: string, note: string) => {
    setCommands((current) => remember(current, { action: entryAction, command, note }));
  }, []);

  const loadUsers = useCallback(async () => {
    const body = await request<{ users: NamedArn[] }>("/users");
    setUsers(body.users);
    return body.users;
  }, []);

  const loadPolicies = useCallback(async () => {
    const body = await request<{ policies: NamedArn[] }>("/policies");
    setPolicies(body.policies);
    return body.policies;
  }, []);

  const loadUser = useCallback(async (name: string) => {
    const next = await request<UserDetail>(`/users/${encodeURIComponent(name)}`);
    setDetail(next);
    return next;
  }, []);

  const loadAttached = useCallback(async (name: string) => {
    const body = await request<{ policies: NamedArn[] }>(`/users/${encodeURIComponent(name)}/policies`);
    setAttached(body.policies);
    return body.policies;
  }, []);

  useEffect(() => {
    if (!aws) return;
    let ignore = false;
    fetch(`${aws.apiUrl}/services/iam`)
      .then((response) => response.json())
      .then((body: { state?: string }) => {
        if (!ignore && body.state) setState(stateLabel(body.state));
      })
      .catch(() => {
        if (!ignore) setState("parado");
      });
    Promise.all([loadUsers(), loadPolicies()])
      .then(async ([found]) => {
        if (ignore) return;
        const preferred = found.find((user) => user.name === "estudo") ?? found[0];
        if (!preferred) return;
        setSelected(preferred.name);
        const next = await loadUser(preferred.name);
        if (ignore) return;
        setPreview({ kind: "user", detail: next });
        await loadAttached(preferred.name);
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
  }, [loadAttached, loadPolicies, loadUser, loadUsers]);

  useEffect(() => {
    if (!ready || tab !== "comandos" || commands.length > 0) return;
    let seeded = remember([], {
      action: "Listar usuários",
      command: "aws iam list-users",
      note: namesOf(users, "Nenhum usuário."),
    });
    seeded = remember(seeded, {
      action: "Listar policies",
      command: "aws iam list-policies --scope Local",
      note: namesOf(policies, "Nenhuma policy."),
    });
    if (selected && detail) {
      seeded = remember(seeded, {
        action: "Ler o ARN",
        command: `aws iam get-user --user-name ${shellQuote(selected)}`,
        note: `O ARN é ${detail.arn}.`,
      });
      seeded = remember(seeded, {
        action: "Listar policies do usuário",
        command: `aws iam list-attached-user-policies --user-name ${shellQuote(selected)}`,
        note: namesOf(attached, "Nenhuma policy anexada."),
      });
    }
    setCommands(seeded);
  }, [attached, commands.length, detail, policies, ready, selected, tab, users]);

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

  function openUser(name: string) {
    setSelected(name);
    void run(async () => {
      const next = await loadUser(name);
      setPreview({ kind: "user", detail: next });
      record("Ler o ARN", `aws iam get-user --user-name ${shellQuote(name)}`, `O ARN é ${next.arn}.`);
      const found = await loadAttached(name);
      record(
        "Listar policies do usuário",
        `aws iam list-attached-user-policies --user-name ${shellQuote(name)}`,
        namesOf(found, "Nenhuma policy anexada."),
      );
    });
  }

  function clearUser() {
    setSelected(null);
    setDetail(null);
    setAttached([]);
    setUserName("estudo");
    setPreview((current) => (current?.kind === "user" ? null : current));
  }

  const attachedArns = new Set(attached.map((policy) => policy.arn));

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
          <h1 className="font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">iam</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            O usuário faz o pedido e a policy diz se a ação é permitida naquele recurso. O ARN identifica cada um. Neste
            exemplo a policy permite <span className="font-mono">s3:ListBucket</span> no bucket{" "}
            <span className="font-mono">estudos-bucket</span>. Estado no emulador:{" "}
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

      {tab === "comandos" ? <CommandJournal history={commands} reference={IAM_REFERENCE} /> : null}

      <div className={`mt-8 grid gap-8 lg:grid-cols-2 ${tab === "comandos" ? "hidden" : ""}`}>
        <div>
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">
              Usuários
            </h2>
            <button
              type="button"
              className={secondaryButton}
              disabled={busy}
              onClick={() => {
                void run(async () => {
                  const found = await loadUsers();
                  record("Listar usuários", "aws iam list-users", namesOf(found, "Nenhum usuário."));
                  const listed = await loadPolicies();
                  record("Listar policies", "aws iam list-policies --scope Local", namesOf(listed, "Nenhuma policy."));
                  if (selected && found.some((user) => user.name === selected)) {
                    const next = await loadUser(selected);
                    setPreview({ kind: "user", detail: next });
                    record(
                      "Ler o ARN",
                      `aws iam get-user --user-name ${shellQuote(selected)}`,
                      `O ARN é ${next.arn}.`,
                    );
                    const links = await loadAttached(selected);
                    record(
                      "Listar policies do usuário",
                      `aws iam list-attached-user-policies --user-name ${shellQuote(selected)}`,
                      namesOf(links, "Nenhuma policy anexada."),
                    );
                    return;
                  }
                  clearUser();
                });
              }}
            >
              Atualizar
            </button>
          </div>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
          <ul className="mt-3 flex flex-col gap-1">
            {users.map((user) => {
              const active = user.name === selected;
              return (
                <li key={user.name}>
                  <button
                    type="button"
                    onClick={() => openUser(user.name)}
                    className={`w-full rounded-md px-2 py-1.5 text-left font-mono text-sm ${
                      active
                        ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                        : "text-primary-800 hover:bg-primary-100 dark:text-primary-100 dark:hover:bg-primary-800"
                    }`}
                  >
                    {user.name}
                  </button>
                </li>
              );
            })}
          </ul>
          {users.length === 0 ? <p className="mt-3 text-sm text-primary-500">Nenhum usuário ainda.</p> : null}
          {selected ? (
            <button type="button" className={`mt-3 ${secondaryButton}`} onClick={clearUser}>
              Novo usuário
            </button>
          ) : null}

          <form
            className="mt-6"
            onSubmit={(event) => {
              event.preventDefault();
              if (selected) return;
              const name = userName;
              void run(async () => {
                const created = await request<UserDetail>("/users", {
                  method: "POST",
                  body: JSON.stringify({ name }),
                });
                record(
                  "Criar usuário",
                  `aws iam create-user --user-name ${shellQuote(created.name)}`,
                  `Criou ${created.name}. O ARN é ${created.arn}.`,
                );
                await loadUsers();
                setSelected(created.name);
                setDetail(created);
                setAttached([]);
                setPreview({ kind: "user", detail: created });
              });
            }}
          >
            <h3 className="text-sm font-medium text-primary-800 dark:text-primary-100">
              {selected ? selected : "Novo usuário"}
            </h3>
            <div className="mt-3">
              <Field
                label="Nome do usuário"
                hint="Letras, números e _+=,.@-, de 1 a 64 caracteres."
                value={selected ?? userName}
                readOnly={Boolean(selected)}
                onChange={setUserName}
              />
            </div>
            {detail && selected ? (
              <div className="mt-3">
                <p className="text-xs text-primary-500">ARN</p>
                <p className="mt-1 break-all font-mono text-sm text-primary-900 dark:text-primary-50">{detail.arn}</p>
                {detail.id ? <p className="mt-2 font-mono text-xs text-primary-500">{detail.id}</p> : null}
                {detail.createdAt ? (
                  <p className="mt-1 text-xs text-primary-500">{new Date(detail.createdAt).toLocaleString("pt-BR")}</p>
                ) : null}
              </div>
            ) : null}
            <p className="mt-3 break-all font-mono text-xs leading-5 text-primary-500">
              {selected ? `aws iam get-user --user-name ${selected}` : `aws iam create-user --user-name ${userName || "estudo"}`}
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
                      await request(`/users/${encodeURIComponent(name)}`, { method: "DELETE" });
                      record(
                        "Apagar usuário",
                        `aws iam delete-user --user-name ${shellQuote(name)}`,
                        `Apagou o usuário ${name}.`,
                      );
                      clearUser();
                      await loadUsers();
                    });
                  }}
                >
                  Apagar usuário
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
            Policies
          </h2>
          <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
          <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
            <span className="font-mono">Allow</span> libera a ação no recurso. A action é o que a policy permite e o
            resource é o ARN do bucket.
          </p>
          <form
            className="mt-3 flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const name = policyName;
              const policyAction = action;
              const policyResource = resource;
              void run(async () => {
                const created = await request<PolicyDetail>("/policies", {
                  method: "POST",
                  body: JSON.stringify({ name, action: policyAction, resource: policyResource }),
                });
                record("Criar policy", createPolicyCommand(created.name, created.action, created.resource), `O ARN é ${created.arn}.`);
                setPreview({ kind: "policy", detail: created });
                await loadPolicies();
              });
            }}
          >
            <Field
              label="Nome da policy"
              hint="Letras, números e _+=,.@-, de 1 a 128 caracteres."
              value={policyName}
              onChange={setPolicyName}
            />
            <Field label="Ação" hint="O que a policy permite, como s3:ListBucket." value={action} onChange={setAction} />
            <Field
              label="Recurso"
              hint="Sobre qual recurso a ação vale. O bucket pode já ter sido apagado; a policy cita o nome mesmo assim."
              value={resource}
              onChange={setResource}
            />
            <p className="break-all font-mono text-xs leading-5 text-primary-500">
              {createPolicyCommand(policyName || "EstudoListarBucket", action || "s3:ListBucket", resource || "arn:aws:s3:::estudos-bucket")}
            </p>
            <div className="flex flex-wrap gap-3">
              <button type="submit" className={primaryButton} disabled={busy}>
                Criar
              </button>
              <button
                type="button"
                className={secondaryButton}
                disabled={busy || !selected}
                onClick={() => {
                  if (!selected) return;
                  const name = selected;
                  void run(async () => {
                    const found = await loadAttached(name);
                    record(
                      "Listar policies do usuário",
                      `aws iam list-attached-user-policies --user-name ${shellQuote(name)}`,
                      namesOf(found, "Nenhuma policy anexada."),
                    );
                    await loadPolicies();
                  });
                }}
              >
                Listar
              </button>
            </div>
          </form>
          {selected ? null : <p className="mt-3 text-sm text-primary-500">Escolha um usuário para anexar a policy.</p>}
          <ul className="mt-4 flex flex-col gap-2">
            {policies.map((policy) => {
              const linked = attachedArns.has(policy.arn);
              return (
                <li
                  key={policy.arn}
                  className="rounded-md border border-primary-100 px-3 py-2 dark:border-primary-800"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="min-w-0 font-mono text-sm text-primary-900 dark:text-primary-50">{policy.name}</span>
                    {linked ? <span className={livePill()}>anexada</span> : null}
                  </div>
                  <p className="mt-1 break-all font-mono text-xs leading-5 text-primary-500">{policy.arn}</p>
                  <div className="mt-2 flex flex-wrap gap-3">
                    <button
                      type="button"
                      className={`text-sm ${textLink}`}
                      disabled={busy}
                      onClick={() => {
                        void run(async () => {
                          const found = await request<PolicyDetail>(`/policy?arn=${encodeURIComponent(policy.arn)}`);
                          setPreview({ kind: "policy", detail: found });
                          record(
                            "Ler o ARN da policy",
                            `aws iam get-policy --policy-arn ${shellQuote(found.arn)}`,
                            `O ARN é ${found.arn}.`,
                          );
                        });
                      }}
                    >
                      Ler
                    </button>
                    {selected && linked ? (
                      <button
                        type="button"
                        className={cautionLink}
                        disabled={busy}
                        onClick={() => {
                          const name = selected;
                          void run(async () => {
                            const body = await request<{ policies: NamedArn[] }>(
                              `/users/${encodeURIComponent(name)}/policies`,
                              { method: "DELETE", body: JSON.stringify({ arn: policy.arn }) },
                            );
                            setAttached(body.policies);
                            record(
                              "Desanexar",
                              `aws iam detach-user-policy --user-name ${shellQuote(name)} --policy-arn ${shellQuote(policy.arn)}`,
                              `Removeu ${policy.name} do usuário ${name}. A policy continua existindo.`,
                            );
                          });
                        }}
                      >
                        Desanexar
                      </button>
                    ) : (
                      <button
                        type="button"
                        className={`text-sm ${textLink}`}
                        disabled={busy || !selected}
                        onClick={() => {
                          if (!selected) return;
                          const name = selected;
                          void run(async () => {
                            const body = await request<{ policies: NamedArn[] }>(
                              `/users/${encodeURIComponent(name)}/policies`,
                              { method: "POST", body: JSON.stringify({ arn: policy.arn }) },
                            );
                            setAttached(body.policies);
                            record(
                              "Anexar",
                              `aws iam attach-user-policy --user-name ${shellQuote(name)} --policy-arn ${shellQuote(policy.arn)}`,
                              `Anexou ${policy.name} ao usuário ${name}.`,
                            );
                          });
                        }}
                      >
                        Anexar
                      </button>
                    )}
                    <button
                      type="button"
                      className={cautionLink}
                      disabled={busy}
                      onClick={() => {
                        void run(async () => {
                          await request("/policy", { method: "DELETE", body: JSON.stringify({ arn: policy.arn }) });
                          record(
                            "Apagar policy",
                            `aws iam delete-policy --policy-arn ${shellQuote(policy.arn)}`,
                            `Apagou a policy ${policy.name}.`,
                          );
                          setPreview((current) =>
                            current?.kind === "policy" && current.detail.arn === policy.arn ? null : current,
                          );
                          await loadPolicies();
                          if (selected) await loadAttached(selected);
                        });
                      }}
                    >
                      Apagar
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
          {policies.length === 0 ? <p className="mt-3 text-sm text-primary-500">Nenhuma policy ainda.</p> : null}
        </div>
      </div>

      {preview && tab === "painel" ? (
        <div className="mt-8">
          <h2 className="font-mono text-sm font-medium text-primary-900 dark:text-primary-50">{preview.detail.name}</h2>
          <p className="mt-1 break-all font-mono text-sm text-primary-700 dark:text-primary-200">{preview.detail.arn}</p>
          {preview.kind === "policy" ? (
            <pre className="mt-2 overflow-x-auto rounded-md border-l-4 border-secondary-500 bg-primary-50 p-3 font-mono text-sm text-primary-900 dark:bg-primary-950 dark:text-primary-50">
              {pretty(preview.detail.document)}
            </pre>
          ) : (
            <p className="mt-2 text-sm text-primary-600 dark:text-primary-300">ARN devolvido pela leitura do usuário.</p>
          )}
        </div>
      ) : null}
    </section>
  );
}
