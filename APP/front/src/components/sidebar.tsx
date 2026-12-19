"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { TARGET_CHANGED } from "@/components/target-panel";
import { ToneBar } from "@/components/tone-bar";
import { CLOUDS, cloudById } from "@/lib/clouds";
import { fieldClass } from "@/lib/ui";
import { exampleRunning, sidebarServiceClass } from "@/lib/service-style";
import type { HealthResponse, ServiceState } from "@/lib/types";

export function Sidebar() {
  const pathname = usePathname();
  const cloudId = pathname.split("/").filter(Boolean)[0];
  const cloud = cloudById(cloudId);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [query, setQuery] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const refresh = () => setReload((value) => value + 1);
    window.addEventListener(TARGET_CHANGED, refresh);
    return () => window.removeEventListener(TARGET_CHANGED, refresh);
  }, []);

  useEffect(() => {
    setHealth(null);
    setQuery("");
  }, [cloud?.id]);

  useEffect(() => {
    if (!cloud) return;

    const current = cloud;
    let ignore = false;
    fetch(`${current.apiUrl}/health`)
      .then((response) => response.json())
      .then((body: HealthResponse) => {
        if (!ignore) setHealth(body);
      })
      .catch(() => {
        if (!ignore) setHealth(null);
      });

    return () => {
      ignore = true;
    };
  }, [cloud, reload]);

  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const visible = (health?.services ?? []).filter((service) => !needle || service.name.includes(needle));
    return {
      withExample: visible.filter((service) => service.implemented),
      withoutExample: visible.filter((service) => !service.implemented),
    };
  }, [health, query]);

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col overflow-hidden border-r border-primary-200 bg-gradient-to-b from-primary-100 to-secondary-50 dark:border-primary-800 dark:from-primary-950 dark:to-secondary-950">
      <Link href="/" className="border-b border-primary-200 px-4 py-4 dark:border-primary-800">
        <ToneBar className="mb-3 w-16" />
        <p className="text-sm font-semibold tracking-tight text-primary-900 dark:text-primary-50">CLOUD STUDIES</p>
        <p className="text-xs text-secondary-700 dark:text-secondary-300">Quatro nuvens locais</p>
      </Link>

      <nav className="flex flex-col gap-1 px-3 py-3">
        <p className="px-2 pb-1 text-xs font-medium uppercase tracking-wide text-primary-500">Nuvens</p>
        {CLOUDS.map((item) => {
          const active = item.id === cloud?.id;
          return (
            <Link
              key={item.id}
              href={`/${item.id}`}
              className={`rounded-md px-2 py-1.5 text-sm ${
                active
                  ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
                  : "text-primary-800 hover:bg-primary-200/70 dark:text-primary-100 dark:hover:bg-primary-900"
              }`}
            >
              {item.name}
            </Link>
          );
        })}
        <Link
          href="/terraform"
          className={`rounded-md px-2 py-1.5 text-sm ${
            pathname === "/terraform"
              ? "border-l-2 border-secondary-400 bg-primary-700 text-primary-50"
              : "text-primary-800 hover:bg-primary-200/70 dark:text-primary-100 dark:hover:bg-primary-900"
          }`}
        >
          Terraform
        </Link>
      </nav>

      {cloud ? (
        <div className="flex min-h-0 flex-1 flex-col border-t border-primary-200 px-3 py-3 dark:border-primary-800">
          <p className="px-2 pb-2 text-xs font-medium uppercase tracking-wide text-primary-500">
            Serviços {cloud.name}
          </p>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Filtrar serviço"
            className={`mb-2 ${fieldClass}`}
          />
          <div className="min-h-0 flex-1 overflow-y-auto">
            {health === null ? (
              <p className="px-2 text-sm text-primary-400">Carregando…</p>
            ) : health.status === "down" ? (
              <p className="px-2 text-sm text-primary-500">
                {health.targetMode === "cloud" ? "O endereço da nuvem não respondeu." : "Emulador parado."}
              </p>
            ) : groups.withExample.length === 0 && groups.withoutExample.length === 0 ? (
              <p className="px-2 text-sm text-primary-400">Nenhum serviço.</p>
            ) : (
              <div className="flex flex-col gap-3">
                {groups.withExample.length > 0 ? (
                  <ServiceGroup cloudId={cloud.id} pathname={pathname} title="Com exemplo" services={groups.withExample} />
                ) : null}
                {groups.withoutExample.length > 0 ? (
                  <ServiceGroup
                    cloudId={cloud.id}
                    pathname={pathname}
                    title={groups.withExample.length > 0 ? "Sem exemplo" : undefined}
                    services={groups.withoutExample}
                  />
                ) : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </aside>
  );
}

function ServiceGroup({
  cloudId,
  pathname,
  title,
  services,
}: {
  cloudId: string;
  pathname: string;
  title?: string;
  services: ServiceState[];
}) {
  return (
    <div>
      {title ? (
        <p
          className={`px-2 pb-1 text-xs font-medium uppercase tracking-wide ${
            title === "Com exemplo"
              ? "text-primary-700 dark:text-primary-300"
              : "text-secondary-700 dark:text-secondary-300"
          }`}
        >
          {title}
        </p>
      ) : null}
      <ul className="flex flex-col">
        {services.map((service) => {
          const href = `/${cloudId}/${service.name}`;
          const active = pathname === href;
          const marked = exampleRunning(service);
          return (
            <li key={service.name}>
              <Link href={href} className={sidebarServiceClass(active, marked)}>
                {service.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
