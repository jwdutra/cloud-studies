"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { exampleRunning, serviceCardClass, serviceStateClass } from "@/lib/service-style";
import { livePill, quietPill, textLink } from "@/lib/ui";
import type { CloudId, HealthResponse } from "@/lib/types";
import { TargetPanel } from "./target-panel";

export function CloudDashboard({ cloudId }: { cloudId: CloudId }) {
  const cloud = cloudById(cloudId);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [failed, setFailed] = useState(false);

  const loadHealth = useCallback(() => {
    if (!cloud) return;
    const current = cloud;
    let ignore = false;
    setFailed(false);
    fetch(`${current.apiUrl}/health`)
      .then((response) => {
        if (!response.ok) throw new Error("health");
        return response.json() as Promise<HealthResponse>;
      })
      .then((body) => {
        if (!ignore) setHealth(body);
      })
      .catch(() => {
        if (!ignore) setFailed(true);
      });
    return () => {
      ignore = true;
    };
  }, [cloud]);

  useEffect(() => loadHealth(), [loadHealth]);

  if (!cloud) return null;
  const up = health?.status === "up";

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <ToneBar className="mb-4 w-28" />
          <h1 className="text-2xl font-semibold tracking-tight text-primary-900 dark:text-primary-50">{cloud.name}</h1>
          <p className="mt-2 text-sm text-primary-700 dark:text-primary-200">
            {health?.targetMode === "cloud"
              ? `Apontando para ${health.targetUrl}.`
              : `Emulador na porta ${cloud.emulatorPort}.`}{" "}
            Microserviço em {cloud.apiUrl}.
          </p>
        </div>
        <div className="flex gap-4">
          <a href={cloud.consoleUrl} className={`text-sm ${textLink}`} target="_blank" rel="noreferrer">
            Console do Floci
          </a>
          <a href={cloud.swaggerUrl} className={`text-sm ${textLink}`} target="_blank" rel="noreferrer">
            Abrir Swagger
          </a>
        </div>
      </div>

      <TargetPanel apiUrl={cloud.apiUrl} cloudId={cloud.id} onSaved={loadHealth} />

      <div className="mt-6 flex flex-wrap items-center gap-6 text-sm text-primary-700 dark:text-primary-200">
        <p className="flex items-center gap-2">
          Status{" "}
          <span className={up ? livePill() : quietPill()}>
            {health === null && !failed ? "…" : failed || !up ? "Parado" : "No ar"}
          </span>
        </p>
        <p>
          Versão <span className="font-mono text-primary-900 dark:text-primary-50">{health?.version ?? "—"}</span>
        </p>
        <p>
          Serviços <span className="font-mono text-primary-900 dark:text-primary-50">{health?.serviceCount ?? 0}</span>
        </p>
      </div>

      {health === null && !failed ? (
        <p className="mt-6 text-sm text-primary-400">Carregando…</p>
      ) : up && health && health.services.length > 0 ? (
        <>
          {health.targetMode === "cloud" ? (
            <p className="mt-6 text-sm text-primary-700 dark:text-primary-200">
              Na nuvem a lista traz os serviços que já têm exemplo. O catálogo do Floci aparece no apontamento local.
            </p>
          ) : null}
          <ul className="mt-6 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {health.services.map((service) => {
              const marked = exampleRunning(service);
              return (
                <li key={service.name}>
                  <Link href={`/${cloud.id}/${service.name}`} className={serviceCardClass(marked)}>
                    <span className="font-mono">{service.name}</span>
                    <span className={serviceStateClass(marked)}>{stateLabel(service.state)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : up && health ? (
        <p className="mt-6 text-sm text-primary-500">O endereço respondeu. Ainda não há exemplo de serviço nesta nuvem.</p>
      ) : (
        <p className="mt-6 text-sm text-primary-500">
          {health?.targetMode === "cloud"
            ? health.detail || "O endereço da nuvem não respondeu."
            : (
                <>
                  Suba o emulador com <span className="font-mono">./start-{cloud.id}.sh start</span> para listar os
                  serviços.
                </>
              )}
        </p>
      )}
    </section>
  );
}
