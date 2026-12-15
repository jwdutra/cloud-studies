import { notFound } from "next/navigation";
import { Suspense } from "react";
import { CloudDashboard } from "@/components/cloud-dashboard";
import { cloudById } from "@/lib/clouds";
import type { CloudId } from "@/lib/types";

export default function CloudPage({ params }: { params: Promise<{ nuvem: string }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-primary-400">Carregando…</p>}>
      <CloudContent params={params} />
    </Suspense>
  );
}

async function CloudContent({ params }: { params: Promise<{ nuvem: string }> }) {
  const { nuvem } = await params;
  const cloud = cloudById(nuvem);
  if (!cloud) notFound();
  return <CloudDashboard cloudId={cloud.id as CloudId} />;
}
