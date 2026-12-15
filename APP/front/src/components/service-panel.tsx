"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { cloudById } from "@/lib/clouds";
import { stateLabel } from "@/lib/labels";
import { livePill, quietPill, textLink } from "@/lib/ui";
import type { CloudId, ServiceResponse } from "@/lib/types";

export function ServicePanel({ cloudId, serviceName }: { cloudId: CloudId; serviceName: string }) {
  const cloud = cloudById(cloudId);
  const [service, setService] = useState<ServiceResponse | null>(null);
  const [missing, setMissing] = useState("");

  useEffect(() => {
    if (!cloud) return;
    let ignore = false;
    fetch(`${cloud.apiUrl}/services/${encodeURIComponent(serviceName)}`)
      .then(async (response) => {
        if (response.status === 404) {
          const body = (await response.json().catch(() => null)) as { message?: string } | null;
          if (!ignore) {
            setMissing(
              typeof body?.message === "string" ? body.message : "Este serviço não existe nesta nuvem.",
            );
          }
          return null;
        }
        if (!response.ok) throw new Error("service");
        return response.json() as Promise<ServiceResponse>;
      })
      .then((body) => {
        if (!ignore && body) setService(body);
      })
      .catch(() => {
        if (!ignore) setService(null);
      });
    return () => {
      ignore = true;
    };
  }, [cloud, serviceName]);

  if (!cloud) return null;

  return (
    <section>
      <ToneBar className="mb-4 w-28" />
      <p className="text-sm">
        <Link href={`/${cloud.id}`} className={textLink}>
          {cloud.name}
        </Link>
      </p>
      <h1 className="mt-2 font-mono text-2xl font-semibold text-primary-900 dark:text-primary-50">{serviceName}</h1>
      {missing ? (
        <p className="mt-4 text-sm text-primary-700 dark:text-primary-200">{missing}</p>
      ) : (
        <>
          <p className="mt-4 flex items-center gap-2 text-sm text-primary-700 dark:text-primary-200">
            Estado no emulador:{" "}
            <span className={service?.state === "running" ? livePill() : quietPill()}>
              {service ? stateLabel(service.state) : "…"}
            </span>
          </p>
          <p className="mt-2 max-w-xl text-sm leading-6 text-primary-700 dark:text-primary-200">
            A operação ainda não está implementada. O módulo deste serviço entra em{" "}
            <span className="font-mono text-secondary-800 dark:text-secondary-200">
              APP/back/apps/{cloud.id}/src/services
            </span>{" "}
            e a tela em{" "}
            <span className="font-mono text-secondary-800 dark:text-secondary-200">
              src/clouds/{cloud.id}/services
            </span>
            .
          </p>
          <a href={cloud.swaggerUrl} className={`mt-4 inline-block text-sm ${textLink}`} target="_blank" rel="noreferrer">
            Ver o contrato no Swagger
          </a>
        </>
      )}
    </section>
  );
}
