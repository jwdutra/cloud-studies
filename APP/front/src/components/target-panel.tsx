"use client";

import { useEffect, useState } from "react";
import { fieldClass, primaryButton } from "@/lib/ui";
import type { CloudId, TargetView } from "@/lib/types";

export const TARGET_CHANGED = "floci-target-changed";

const inputClass = `mt-1 w-full font-mono ${fieldClass}`;

export function TargetPanel({
  apiUrl,
  cloudId,
  onSaved,
}: {
  apiUrl: string;
  cloudId: CloudId;
  onSaved: () => void;
}) {
  const [target, setTarget] = useState<TargetView | null>(null);
  const [mode, setMode] = useState<"local" | "cloud">("local");
  const [endpoint, setEndpoint] = useState("");
  const [region, setRegion] = useState("us-east-1");
  const [accessKeyId, setAccessKeyId] = useState("test");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let ignore = false;
    fetch(`${apiUrl}/target`)
      .then((response) => {
        if (!response.ok) throw new Error("target");
        return response.json() as Promise<TargetView>;
      })
      .then((body) => {
        if (ignore) return;
        setTarget(body);
        setMode(body.mode);
        setEndpoint(body.endpoint);
        setRegion(body.region || "us-east-1");
        setAccessKeyId(body.accessKeyId || "test");
      })
      .catch(() => {
        if (!ignore) setError("Não foi possível ler o apontamento.");
      });
    return () => {
      ignore = true;
    };
  }, [apiUrl]);

  async function save() {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const body: Record<string, string> = {
        mode,
        endpoint,
        region,
        accessKeyId,
      };
      if (secret) body.secretAccessKey = secret;
      const response = await fetch(`${apiUrl}/target`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as TargetView & { message?: string };
      if (!response.ok) {
        setError(typeof payload.message === "string" ? payload.message : "Não foi possível gravar o apontamento.");
        return;
      }
      setTarget(payload);
      setMode(payload.mode);
      setEndpoint(payload.endpoint);
      setRegion(payload.region);
      setAccessKeyId(payload.accessKeyId);
      setSecret("");
      setMessage(`Gravado em APP/back/${payload.file}.`);
      window.dispatchEvent(new Event(TARGET_CHANGED));
      onSaved();
    } catch {
      setError("O microserviço não respondeu.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      className="mt-6 overflow-hidden rounded-xl border border-primary-200 bg-white dark:border-primary-800 dark:bg-primary-900"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <span className="flex h-1" aria-hidden="true">
        <span className="w-1/2 bg-primary-500" />
        <span className="w-1/2 bg-secondary-500" />
      </span>
      <div className="p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium text-primary-900 dark:text-primary-50">Apontamento</h2>
        <p className="font-mono text-xs text-secondary-700 dark:text-secondary-300">
          {target ? `APP/back/${target.file}` : "APP/back/data/targets"}
        </p>
      </div>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
        Local usa o Floci desta máquina. Nuvem usa o endereço gravado no JSON e vale para as operações
        deste microserviço.
      </p>
      <fieldset className="mt-4 flex gap-4 text-sm">
        <legend className="sr-only">Destino</legend>
        <label className="flex items-center gap-2 text-primary-800 dark:text-primary-100">
          <input
            type="radio"
            name={`destino-${cloudId}`}
            checked={mode === "local"}
            onChange={() => setMode("local")}
            className="accent-primary-600"
          />
          Local
        </label>
        <label className="flex items-center gap-2 text-secondary-800 dark:text-secondary-200">
          <input
            type="radio"
            name={`destino-${cloudId}`}
            checked={mode === "cloud"}
            onChange={() => setMode("cloud")}
            className="accent-secondary-600"
          />
          Nuvem
        </label>
      </fieldset>
      {mode === "local" ? (
        <p className="mt-3 inline-block rounded-md bg-primary-100 px-2 py-1 font-mono text-sm text-primary-800 dark:bg-primary-800 dark:text-primary-50">
          {target?.localUrl ?? "…"}
        </p>
      ) : (
        <div className="mt-4 grid gap-3 rounded-lg bg-secondary-50 p-3 sm:grid-cols-2 dark:bg-secondary-950">
          <label className="block text-sm sm:col-span-2">
            Endereço
            <input
              value={endpoint}
              onChange={(event) => setEndpoint(event.target.value)}
              placeholder={cloudId === "aws" ? "https://s3.us-east-1.amazonaws.com" : "https://"}
              className={inputClass}
            />
          </label>
          {cloudId === "aws" ? (
            <>
              <label className="block text-sm">
                Região
                <input value={region} onChange={(event) => setRegion(event.target.value)} className={inputClass} />
              </label>
              <label className="block text-sm">
                Chave de acesso
                <input
                  value={accessKeyId}
                  onChange={(event) => setAccessKeyId(event.target.value)}
                  className={inputClass}
                />
              </label>
              <label className="block text-sm sm:col-span-2">
                Chave secreta
                <input
                  type="password"
                  value={secret}
                  onChange={(event) => setSecret(event.target.value)}
                  placeholder="Em branco mantém a chave já gravada"
                  autoComplete="off"
                  className={inputClass}
                />
              </label>
              <p className="text-xs leading-5 text-secondary-800 sm:col-span-2 dark:text-secondary-200">
                A chave de estudo do Floci é test / test. Para a AWS real, grave a chave da conta. Ela fica só no JSON.
              </p>
            </>
          ) : null}
        </div>
      )}
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button type="submit" disabled={busy} className={primaryButton}>
          Salvar
        </button>
        {message ? <p className="text-sm text-secondary-800 dark:text-secondary-200">{message}</p> : null}
        {error ? <p className="text-sm text-red-700 dark:text-red-400">{error}</p> : null}
      </div>
      </div>
    </form>
  );
}
