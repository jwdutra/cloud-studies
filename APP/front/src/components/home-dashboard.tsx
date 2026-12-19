"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ToneBar } from "@/components/tone-bar";
import { CLOUDS, type CloudDefinition } from "@/lib/clouds";
import { livePill, quietPill } from "@/lib/ui";
import type { HealthResponse } from "@/lib/types";

interface CardState {
  cloud: CloudDefinition;
  health: HealthResponse | null;
}

interface TerraformCard {
  running: boolean;
  stateLabel: string;
  files: string[];
}

export function HomeDashboard() {
  const [cards, setCards] = useState<CardState[]>(CLOUDS.map((cloud) => ({ cloud, health: null })));
  const [terraform, setTerraform] = useState<TerraformCard | null>(null);
  const [loaded, setLoaded] = useState(false);
  const aws = CLOUDS.find((cloud) => cloud.id === "aws");

  useEffect(() => {
    let ignore = false;
    Promise.all(
      CLOUDS.map(async (cloud) => {
        try {
          const response = await fetch(`${cloud.apiUrl}/health`);
          if (!response.ok) return { cloud, health: null };
          const health = (await response.json()) as HealthResponse;
          return { cloud, health };
        } catch {
          return { cloud, health: null };
        }
      }),
    ).then((next) => {
      if (!ignore) {
        setCards(next);
        setLoaded(true);
      }
    });
    if (aws) {
      fetch(`${aws.apiUrl}/terraform`)
        .then((response) => (response.ok ? (response.json() as Promise<TerraformCard>) : Promise.reject()))
        .then((body) => {
          if (!ignore) setTerraform(body);
        })
        .catch(() => {
          if (!ignore) setTerraform(null);
        });
    }
    return () => {
      ignore = true;
    };
  }, [aws]);

  return (
    <section>
      <ToneBar className="mb-4 w-28" />
      <h1 className="text-2xl font-semibold tracking-tight text-primary-900 dark:text-primary-50">Nuvens</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-primary-700 dark:text-primary-200">
        Cada card lê o microserviço da nuvem. O destino é o Floci local ou o endereço gravado no painel.
      </p>
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {cards.map(({ cloud, health }) => {
          const up = health?.status === "up";
          return (
            <Link
              key={cloud.id}
              href={`/${cloud.id}`}
              className="overflow-hidden rounded-xl border border-primary-200 bg-white hover:border-primary-400 dark:border-primary-800 dark:bg-primary-900 dark:hover:border-primary-500"
            >
              <span className="flex h-1" aria-hidden="true">
                <span className={up ? "w-1/2 bg-primary-500" : "w-1/2 bg-primary-200"} />
                <span className={up ? "w-1/2 bg-secondary-500" : "w-1/2 bg-secondary-200"} />
              </span>
              <div className="p-4">
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-lg font-medium text-primary-900 dark:text-primary-50">{cloud.name}</h2>
                  <span className={up ? livePill() : quietPill()}>{!loaded ? "…" : up ? "No ar" : "Parado"}</span>
                </div>
                <dl className="mt-4 grid grid-cols-2 gap-2 text-sm text-primary-600 dark:text-primary-300">
                  <div>
                    <dt>Destino</dt>
                    <dd
                      className={`font-mono ${
                        health?.targetMode === "cloud"
                          ? "text-secondary-800 dark:text-secondary-200"
                          : "text-primary-900 dark:text-primary-50"
                      }`}
                    >
                      {!loaded ? "…" : health?.targetMode === "cloud" ? "Nuvem" : "Local"}
                    </dd>
                  </div>
                  <div>
                    <dt>Versão</dt>
                    <dd className="font-mono text-primary-900 dark:text-primary-50">{health?.version ?? "—"}</dd>
                  </div>
                  <div>
                    <dt>Serviços</dt>
                    <dd className="font-mono text-primary-900 dark:text-primary-50">{health?.serviceCount ?? 0}</dd>
                  </div>
                  <div>
                    <dt>Edição</dt>
                    <dd className="truncate font-mono text-primary-900 dark:text-primary-50">{health?.edition ?? "—"}</dd>
                  </div>
                </dl>
              </div>
            </Link>
          );
        })}
      </div>
      <Link
        href="/terraform"
        className="mt-4 block overflow-hidden rounded-xl border border-primary-200 bg-white hover:border-primary-400 dark:border-primary-800 dark:bg-primary-900 dark:hover:border-primary-500"
      >
        <span className="flex h-1" aria-hidden="true">
          <span className={terraform?.running ? "w-1/2 bg-primary-500" : "w-1/2 bg-primary-200"} />
          <span className={terraform?.running ? "w-1/2 bg-secondary-500" : "w-1/2 bg-secondary-200"} />
        </span>
        <div className="p-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-lg font-medium text-primary-900 dark:text-primary-50">Terraform</h2>
            <span className={terraform?.running ? livePill() : quietPill()}>
              {!loaded ? "…" : terraform?.running ? "No ar" : "Parado"}
            </span>
          </div>
          <p className="mt-3 text-sm leading-6 text-primary-700 dark:text-primary-200">
            A sessão grava os <span className="font-mono">.tf</span> em <span className="font-mono">TERRAFORM</span> e
            chama <span className="font-mono">./start-terraform.sh</span>. O apply cria os recursos no Floci.
          </p>
        </div>
      </Link>
    </section>
  );
}
