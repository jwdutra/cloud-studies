"use client";

import { sendCommandToTerminal } from "@/components/cli-terminal";
import { livePill, quietPill, textLink } from "@/lib/ui";

export interface CommandEntry {
  id: string;
  at: string;
  action: string;
  command: string;
  note: string;
}

export interface CommandForm {
  command: string;
  note: string;
}

export const SQS_REFERENCE: CommandForm[] = [
  { command: "aws sqs list-queues", note: "Lista as filas da conta." },
  {
    command:
      "aws sqs create-queue --queue-name pedidos --attributes VisibilityTimeout=30,MessageRetentionPeriod=345600,DelaySeconds=0,MaximumMessageSize=1048576,ReceiveMessageWaitTimeSeconds=0",
    note: "Cria a fila e grava invisibilidade, retenção, atraso, tamanho máximo e espera.",
  },
  {
    command: "aws sqs get-queue-url --queue-name pedidos --query QueueUrl --output text",
    note: "Devolve a URL. Os comandos seguintes usam essa URL.",
  },
  {
    command: 'aws sqs get-queue-attributes --queue-url "$QUEUE_URL" --attribute-names All',
    note: "Lê a configuração e as contagens de visíveis, em consumo e atrasadas.",
  },
  {
    command: 'aws sqs set-queue-attributes --queue-url "$QUEUE_URL" --attributes VisibilityTimeout=30',
    note: "Altera a configuração de uma fila que já existe.",
  },
  {
    command: "aws sqs send-message --queue-url \"$QUEUE_URL\" --message-body '{\"evento\":\"pedido.criado\"}'",
    note: "Envia o texto. Quem envia não espera o tratamento.",
  },
  {
    command: 'aws sqs receive-message --queue-url "$QUEUE_URL" --max-number-of-messages 10 --wait-time-seconds 0',
    note: "Lê as mensagens visíveis. A resposta traz o ReceiptHandle desta leitura.",
  },
  {
    command: 'aws sqs delete-message --queue-url "$QUEUE_URL" --receipt-handle "COLE_O_RECEIPT_HANDLE"',
    note: "Apaga a mensagem lida. Sem este comando ela volta depois do tempo de invisibilidade.",
  },
  { command: 'aws sqs delete-queue --queue-url "$QUEUE_URL"', note: "Apaga a fila." },
];

export const DYNAMODB_REFERENCE: CommandForm[] = [
  { command: "aws dynamodb list-tables", note: "Lista os nomes das tabelas." },
  {
    command:
      "aws dynamodb create-table --table-name Usuarios --attribute-definitions AttributeName=id,AttributeType=S --key-schema AttributeName=id,KeyType=HASH --billing-mode PAY_PER_REQUEST",
    note: "Cria a tabela. HASH é a chave de partição e S indica texto. PAY_PER_REQUEST é a capacidade sob demanda.",
  },
  {
    command: "aws dynamodb describe-table --table-name Usuarios",
    note: "Mostra o estado da tabela, a chave e a contagem aproximada de itens.",
  },
  {
    command: "aws dynamodb put-item --table-name Usuarios --item '{\"id\":{\"S\":\"1\"},\"nome\":{\"S\":\"Ana\"}}'",
    note: "Grava o item. Se a chave já existe, o item inteiro é substituído.",
  },
  {
    command: "aws dynamodb get-item --table-name Usuarios --key '{\"id\":{\"S\":\"1\"}}'",
    note: "Lê o item pela chave, sem percorrer a tabela.",
  },
  { command: "aws dynamodb scan --table-name Usuarios", note: "Lê os itens. Serve para uma tabela pequena de estudo." },
  {
    command: "aws dynamodb delete-item --table-name Usuarios --key '{\"id\":{\"S\":\"1\"}}'",
    note: "Apaga o item pela chave.",
  },
  { command: "aws dynamodb delete-table --table-name Usuarios", note: "Apaga a tabela e os itens." },
];

export const IAM_REFERENCE: CommandForm[] = [
  { command: "aws iam list-users", note: "Lista os usuários." },
  { command: "aws iam create-user --user-name estudo", note: "Cria o usuário." },
  {
    command: "aws iam get-user --user-name estudo",
    note: "Mostra o usuário e o ARN. A forma é arn:aws:iam::000000000000:user/estudo.",
  },
  {
    command: "aws iam list-policies --scope Local",
    note: "Lista as policies criadas aqui. Local esconde as policies gerenciadas pela AWS.",
  },
  {
    command:
      "aws iam create-policy --policy-name EstudoListarBucket --policy-document '{\"Version\":\"2012-10-17\",\"Statement\":[{\"Effect\":\"Allow\",\"Action\":\"s3:ListBucket\",\"Resource\":\"arn:aws:s3:::estudos-bucket\"}]}'",
    note: "Cria a policy e devolve o ARN. Allow libera a ação s3:ListBucket no bucket.",
  },
  {
    command: "aws iam get-policy --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket",
    note: "Mostra a policy e o ARN.",
  },
  {
    command:
      "aws iam attach-user-policy --user-name estudo --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket",
    note: "Anexa a policy ao usuário.",
  },
  {
    command: "aws iam list-attached-user-policies --user-name estudo",
    note: "Lista as policies anexadas ao usuário.",
  },
  {
    command:
      "aws iam detach-user-policy --user-name estudo --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket",
    note: "Remove a policy do usuário. A policy continua existindo.",
  },
  {
    command: "aws iam delete-user --user-name estudo",
    note: "Apaga o usuário. As policies anexadas precisam ser removidas antes.",
  },
  {
    command: "aws iam delete-policy --policy-arn arn:aws:iam::000000000000:policy/EstudoListarBucket",
    note: "Apaga a policy. Ela não pode estar anexada.",
  },
];

export const S3_REFERENCE: CommandForm[] = [
  { command: "aws s3 ls", note: "Lista os buckets." },
  { command: "aws s3 mb s3://estudos-bucket", note: "Cria o bucket." },
  {
    command: 'echo "ola floci" | aws s3 cp - s3://estudos-bucket/ola.txt',
    note: "Grava um texto na chave. O hífen lê o conteúdo da entrada.",
  },
  { command: "aws s3 ls s3://estudos-bucket", note: "Lista os objetos. Um prefixo, como notas/, restringe a lista." },
  { command: "aws s3 cp s3://estudos-bucket/ola.txt -", note: "Lê o objeto e escreve o texto na saída." },
  { command: "aws s3 cp s3://estudos-bucket/ola.txt ./ola.txt", note: "Baixa o objeto para um arquivo." },
  { command: "aws s3 rm s3://estudos-bucket/ola.txt", note: "Apaga o objeto." },
  { command: "aws s3 rb s3://estudos-bucket", note: "Apaga o bucket vazio." },
  { command: "aws s3 rb s3://estudos-bucket --force", note: "Apaga os objetos e depois o bucket." },
];

export function shellQuote(value: string): string {
  if (value.length > 0 && /^[A-Za-z0-9_./:@=-]+$/.test(value)) return value;
  return `'${value.replace(/'/g, `'\\''`)}'`;
}

export function s3Uri(bucket: string, extra = ""): string {
  const suffix = extra ? `/${extra.replace(/^\/+/, "")}` : "";
  return shellQuote(`s3://${bucket}${suffix}`);
}

export function remember(entries: CommandEntry[], entry: Omit<CommandEntry, "id" | "at">): CommandEntry[] {
  const next: CommandEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    at: new Date().toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", second: "2-digit" }),
    ...entry,
  };
  return [next, ...entries].slice(0, 40);
}

export function ExampleTabs({
  value,
  commandCount,
  onChange,
}: {
  value: "painel" | "comandos";
  commandCount: number;
  onChange: (value: "painel" | "comandos") => void;
}) {
  const tabs = [
    { id: "painel" as const, label: "Painel" },
    { id: "comandos" as const, label: "Comandos" },
  ];
  return (
    <div role="tablist" aria-label="Seções do exemplo" className="mt-6 flex gap-2 border-b border-primary-200 dark:border-primary-800">
      {tabs.map((item) => {
        const active = value === item.id;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.id)}
            className={`-mb-px flex items-center gap-2 border-b-2 px-3 py-2 text-sm ${
              active
                ? "border-secondary-500 font-medium text-primary-900 dark:text-primary-50"
                : "border-transparent text-primary-600 hover:text-primary-900 dark:text-primary-300 dark:hover:text-primary-50"
            }`}
          >
            {item.label}
            {item.id === "comandos" && commandCount > 0 ? <span className={livePill()}>{commandCount}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

function CommandLine({ command, tone = "session" }: { command: string; tone?: "session" | "reference" }) {
  const border = tone === "reference" ? "border-primary-300 dark:border-primary-700" : "border-secondary-500";
  return (
    <div className="mt-2">
      <pre
        className={`overflow-x-auto whitespace-pre-wrap break-all rounded-md border-l-4 ${border} bg-primary-50 p-3 font-mono text-xs leading-5 text-primary-900 dark:bg-primary-950 dark:text-primary-50`}
      >
        {command}
      </pre>
      <button type="button" className={`mt-1 text-xs ${textLink}`} onClick={() => sendCommandToTerminal(command)}>
        Copiar para o terminal
      </button>
    </div>
  );
}

export function CommandJournal({ history, reference }: { history: CommandEntry[]; reference: CommandForm[] }) {
  return (
    <div className="mt-6 max-w-3xl">
      <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Nesta sessão</h2>
      <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
      <p className="mt-2 text-sm leading-6 text-primary-700 dark:text-primary-200">
        Cada ação do painel aparece aqui com o comando da AWS CLI e os valores usados. O mais recente fica no topo.
      </p>
      {history.length === 0 ? (
        <p className="mt-3 text-sm text-primary-500">Ainda não houve ação nesta visita.</p>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {history.map((entry) => (
            <li
              key={entry.id}
              className="rounded-md border border-primary-100 bg-white px-3 py-3 dark:border-primary-800 dark:bg-primary-950"
            >
              <div className="flex items-center justify-between gap-2">
                <span className={quietPill()}>{entry.action}</span>
                <span className="font-mono text-xs text-primary-500">{entry.at}</span>
              </div>
              <p className="mt-2 text-sm leading-6 text-primary-800 dark:text-primary-100">{entry.note}</p>
              <CommandLine command={entry.command} />
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 text-sm font-medium uppercase tracking-wide text-secondary-800 dark:text-secondary-200">
        Forma de cada comando
      </h2>
      <span className="mt-1 block h-0.5 w-10 rounded-full bg-secondary-400" />
      <ul className="mt-3 flex flex-col gap-3">
        {reference.map((item) => (
          <li key={item.command}>
            <p className="text-sm leading-6 text-primary-800 dark:text-primary-100">{item.note}</p>
            <CommandLine command={item.command} tone="reference" />
          </li>
        ))}
      </ul>
    </div>
  );
}
