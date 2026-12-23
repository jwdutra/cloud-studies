import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ServicePanel } from "@/components/service-panel";
import { ApigatewayPanel } from "@/clouds/aws/services/apigateway-panel";
import { DynamodbPanel } from "@/clouds/aws/services/dynamodb-panel";
import { IamPanel } from "@/clouds/aws/services/iam-panel";
import { LambdaPanel } from "@/clouds/aws/services/lambda-panel";
import { S3Panel } from "@/clouds/aws/services/s3-panel";
import { SnsPanel } from "@/clouds/aws/services/sns-panel";
import { SqsPanel } from "@/clouds/aws/services/sqs-panel";
import { cloudById } from "@/lib/clouds";
import type { CloudId } from "@/lib/types";

export default function ServicePage({
  params,
}: {
  params: Promise<{ nuvem: string; servico: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-primary-400">Carregando…</p>}>
      <ServiceContent params={params} />
    </Suspense>
  );
}

async function ServiceContent({
  params,
}: {
  params: Promise<{ nuvem: string; servico: string }>;
}) {
  const { nuvem, servico } = await params;
  const cloud = cloudById(nuvem);
  if (!cloud) notFound();
  if (cloud.id === "aws" && servico === "s3") return <S3Panel />;
  if (cloud.id === "aws" && servico === "sqs") return <SqsPanel />;
  if (cloud.id === "aws" && servico === "dynamodb") return <DynamodbPanel />;
  if (cloud.id === "aws" && servico === "iam") return <IamPanel />;
  if (cloud.id === "aws" && servico === "lambda") return <LambdaPanel />;
  if (cloud.id === "aws" && servico === "sns") return <SnsPanel />;
  if (cloud.id === "aws" && servico === "apigatewayv2") return <ApigatewayPanel />;
  return <ServicePanel cloudId={cloud.id as CloudId} serviceName={servico} />;
}
