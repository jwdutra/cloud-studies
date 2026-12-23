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

export const LAMBDA_REFERENCE: CommandForm[] = [
  { command: "aws lambda list-functions", note: "Lista as funções." },
  {
    command: "zip -q function.zip handler.py",
    note: "Empacota o handler Python. O arquivo handler.py deste exemplo fica em data/cli.",
  },
  {
    command:
      "aws lambda create-function --function-name ola --runtime python3.12 --handler handler.handler --role arn:aws:iam::000000000000:role/lambda --zip-file fileb://function.zip",
    note: "Publica a função Python a partir do zip. handler.handler é o arquivo handler.py e a função handler.",
  },
  {
    command: "zip -q function-node.zip index.js",
    note: "Empacota o handler Node.js. O arquivo index.js deste exemplo fica em data/cli.",
  },
  {
    command:
      "aws lambda create-function --function-name ola-node --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --zip-file fileb://function-node.zip",
    note: "Publica a função Node.js. index.handler é o arquivo index.js e o export handler.",
  },
  {
    command: "cd ler-s3 && zip -q ../function-s3.zip index.js",
    note: "Empacota a função que lê o objeto no bucket estudos-bucket. O runtime Node.js já traz o AWS SDK.",
  },
  {
    command:
      "aws lambda create-function --function-name ler-s3 --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --timeout 15 --zip-file fileb://function-s3.zip",
    note: "Publica ler-s3. O invoke lê estudos-bucket/ola.txt, ou a chave enviada no payload.",
  },
  {
    command: "cd consumir-sqs && zip -q ../function-sqs.zip index.js",
    note: "Empacota a função que consome uma mensagem da fila pedidos.",
  },
  {
    command:
      "aws lambda create-function --function-name consumir-sqs --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --timeout 15 --zip-file fileb://function-sqs.zip",
    note: "Publica consumir-sqs. O invoke recebe uma mensagem e apaga com o ReceiptHandle.",
  },
  {
    command: "cd ler-dynamodb && zip -q ../function-dynamodb.zip index.js",
    note: "Empacota a função que lê o item da tabela Usuarios pela chave id.",
  },
  {
    command:
      "aws lambda create-function --function-name ler-dynamodb --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --timeout 15 --zip-file fileb://function-dynamodb.zip",
    note: "Publica ler-dynamodb. Sem id no payload, a função lê o item 1.",
  },
  {
    command: "aws lambda get-function --function-name ola",
    note: "Mostra a configuração da função e o endereço do código.",
  },
  {
    command: "aws lambda update-function-configuration --function-name ola --timeout 10",
    note: "Altera o timeout sem reenviar o zip.",
  },
  {
    command:
      'aws lambda invoke --function-name ola --payload \'{"nome":"floci"}\' --cli-binary-format raw-in-base64-out response.json',
    note: "Executa a função e grava a resposta em response.json. O payload vai como JSON.",
  },
  {
    command:
      'aws lambda invoke --function-name ler-s3 --payload \'{"chave":"ola.txt"}\' --cli-binary-format raw-in-base64-out response.json',
    note: "Lê o objeto ola.txt no bucket estudos-bucket.",
  },
  {
    command:
      "aws lambda invoke --function-name consumir-sqs --payload '{}' --cli-binary-format raw-in-base64-out response.json",
    note: "Recebe uma mensagem da fila pedidos e apaga depois de tratar.",
  },
  {
    command:
      'aws lambda invoke --function-name ler-dynamodb --payload \'{"id":"1"}\' --cli-binary-format raw-in-base64-out response.json',
    note: "Lê o item 1 da tabela Usuarios.",
  },
  {
    command: "cd consumir-sns && zip -q ../function-sns.zip index.js",
    note: "Empacota a função que lê o aviso do tópico pedidos.",
  },
  {
    command:
      "aws lambda create-function --function-name consumir-sns --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --timeout 15 --zip-file fileb://function-sns.zip",
    note: "Publica consumir-sns. O tópico entrega Records; o invoke de estudo pode mandar mensagem.",
  },
  {
    command:
      'aws lambda invoke --function-name consumir-sns --payload \'{"mensagem":"{\\"evento\\":\\"pedido.criado\\"}"}\' --cli-binary-format raw-in-base64-out response.json',
    note: "Lê o texto no invoke. O disparo do SNS chega em Records[0].Sns.Message.",
  },
  { command: "cat response.json", note: "Lê a resposta gravada pelo invoke." },
  {
    command: "cd ola-http && zip -q ../function-http.zip index.js",
    note: "Empacota a função que consome a mensagem HTTP do API Gateway.",
  },
  {
    command:
      "aws lambda create-function --function-name ola-http --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --timeout 15 --zip-file fileb://function-http.zip",
    note: "Publica ola-http. O gateway entrega body e queryStringParameters; o invoke de estudo pode mandar mensagem.",
  },
  {
    command:
      'aws lambda invoke --function-name ola-http --payload \'{"mensagem":"pedido.criado"}\' --cli-binary-format raw-in-base64-out response.json',
    note: "Lê o texto no invoke. O pedido HTTP chega em body.",
  },
  { command: "aws lambda delete-function --function-name ola", note: "Apaga a função." },
];

export const APIGATEWAY_REFERENCE: CommandForm[] = [
  { command: "aws apigatewayv2 get-apis", note: "Lista as HTTP APIs, com id, nome e endpoint." },
  {
    command: "cd ola-http && zip -q ../function-http.zip index.js",
    note: "Empacota o handler que consome a mensagem. O zip leva index.js.",
  },
  {
    command:
      "aws lambda create-function --function-name ola-http --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --timeout 15 --zip-file fileb://function-http.zip",
    note: "Publica a função que lê o corpo HTTP e registra a mensagem.",
  },
  {
    command:
      "aws apigatewayv2 create-api --name ola-http --protocol-type HTTP --target arn:aws:lambda:us-east-1:000000000000:function:ola-http",
    note: "Cria a HTTP API. O --target cria a rota, a integração com a Lambda e a publicação.",
  },
  {
    command: 'aws apigatewayv2 get-apis --query "Items[?Name==\'ola-http\'].ApiId" --output text',
    note: "Guarda o id. A URL local usa esse id em execute-api.localhost.floci.io.",
  },
  {
    command:
      'aws lambda add-permission --function-name ola-http --statement-id apigw-ola-http --action lambda:InvokeFunction --principal apigateway.amazonaws.com --source-arn "arn:aws:execute-api:us-east-1:000000000000:$API_ID/*/*"',
    note: "Autoriza esta API a chamar a função.",
  },
  {
    command: 'aws apigatewayv2 get-api --api-id "$API_ID"',
    note: "Mostra uma API pelo id.",
  },
  {
    command: 'aws apigatewayv2 get-integrations --api-id "$API_ID"',
    note: "Mostra a integração. AWS_PROXY e o ARN da função confirmam o destino.",
  },
  {
    command:
      'curl -X POST "http://$API_ID.execute-api.localhost.floci.io:4566/" -H \'content-type: application/json\' -d \'{"mensagem":"pedido.criado"}\'',
    note: "Envia a mensagem. A Lambda consome o corpo e devolve o texto.",
  },
  {
    command: "aws logs filter-log-events --log-group-name /aws/lambda/ola-http --filter-pattern mensagem",
    note: "Lê no log da função a mensagem que o API Gateway entregou.",
  },
  { command: 'aws apigatewayv2 delete-api --api-id "$API_ID"', note: "Apaga a API." },
];

export const SNS_REFERENCE: CommandForm[] = [
  { command: "aws sns list-topics", note: "Lista os tópicos." },
  { command: "aws sns create-topic --name pedidos", note: "Cria o tópico e devolve o ARN." },
  {
    command: 'aws sns get-topic-attributes --topic-arn "$TOPIC_ARN"',
    note: "Mostra o ARN e a contagem de inscrições confirmadas.",
  },
  {
    command:
      "aws lambda create-function --function-name consumir-sns --runtime nodejs22.x --handler index.handler --role arn:aws:iam::000000000000:role/lambda --timeout 15 --zip-file fileb://function-sns.zip",
    note: "Publica a função que lê o aviso do tópico. O zip leva index.js.",
  },
  {
    command:
      'aws lambda add-permission --function-name consumir-sns --statement-id sns-pedidos --action lambda:InvokeFunction --principal sns.amazonaws.com --source-arn "$TOPIC_ARN"',
    note: "Autoriza este tópico a chamar a função. Sem isso a inscrição Lambda é recusada.",
  },
  {
    command:
      'aws sns subscribe --topic-arn "$TOPIC_ARN" --protocol lambda --notification-endpoint arn:aws:lambda:us-east-1:000000000000:function:consumir-sns',
    note: "Inscreve a função. Cada publicação chama o handler com Records.",
  },
  {
    command: 'aws sns subscribe --topic-arn "$TOPIC_ARN" --protocol sqs --notification-endpoint "$QUEUE_ARN"',
    note: "Inscreve a fila. A policy da fila precisa autorizar sns.amazonaws.com.",
  },
  {
    command: 'aws sns list-subscriptions-by-topic --topic-arn "$TOPIC_ARN"',
    note: "Lista as inscrições. Protocol lambda e o ARN da função confirmam o consumo.",
  },
  {
    command: 'aws sns publish --topic-arn "$TOPIC_ARN" --message \'{"evento":"pedido.criado"}\'',
    note: "Publica o texto. Cada inscrição recebe uma cópia.",
  },
  {
    command: "aws logs filter-log-events --log-group-name /aws/lambda/consumir-sns --filter-pattern mensagem",
    note: "Lê no log da função o texto que o tópico entregou.",
  },
  {
    command: 'aws sns unsubscribe --subscription-arn "COLE_O_SUBSCRIPTION_ARN"',
    note: "Remove a inscrição. O ARN sai do list-subscriptions-by-topic.",
  },
  { command: 'aws sns delete-topic --topic-arn "$TOPIC_ARN"', note: "Apaga o tópico e as inscrições dele." },
];

export const TERRAFORM_REFERENCE: CommandForm[] = [
  { command: "./start-terraform.sh start", note: "Sobe o container e monta a pasta TERRAFORM." },
  { command: "./start-terraform.sh init", note: "Baixa o provider e prepara a pasta." },
  { command: "./start-terraform.sh fmt", note: "Ajusta a indentação dos arquivos .tf." },
  { command: "./start-terraform.sh validate", note: "Confere a sintaxe e as referências, sem criar recurso." },
  { command: "./start-terraform.sh plan", note: "Mostra o que seria criado, alterado ou apagado." },
  { command: "./start-terraform.sh apply", note: "Aplica o código da pasta TERRAFORM no Floci e grava o state." },
  { command: "./start-terraform.sh destroy", note: "Apaga os recursos que estão no state." },
  { command: "./start-terraform.sh state list", note: "Lista os endereços dos recursos registrados no state." },
  { command: "./start-terraform.sh show", note: "Mostra o state atual." },
  { command: "./start-terraform.sh stop", note: "Para o container. Os arquivos em TERRAFORM permanecem." },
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

function CommandLine({
  command,
  tone = "session",
  copyToTerminal = true,
}: {
  command: string;
  tone?: "session" | "reference";
  copyToTerminal?: boolean;
}) {
  const border = tone === "reference" ? "border-primary-300 dark:border-primary-700" : "border-secondary-500";
  return (
    <div className="mt-2">
      <pre
        className={`overflow-x-auto whitespace-pre-wrap break-all rounded-md border-l-4 ${border} bg-primary-50 p-3 font-mono text-xs leading-5 text-primary-900 dark:bg-primary-950 dark:text-primary-50`}
      >
        {command}
      </pre>
      {copyToTerminal ? (
        <button type="button" className={`mt-1 text-xs ${textLink}`} onClick={() => sendCommandToTerminal(command)}>
          Copiar para o terminal
        </button>
      ) : (
        <button
          type="button"
          className={`mt-1 text-xs ${textLink}`}
          onClick={() => {
            void navigator.clipboard.writeText(command);
          }}
        >
          Copiar
        </button>
      )}
    </div>
  );
}

export function CommandJournal({
  history,
  reference,
  sessionHint = "Cada ação do painel aparece aqui com o comando da AWS CLI e os valores usados. O mais recente fica no topo.",
  copyToTerminal = true,
}: {
  history: CommandEntry[];
  reference: CommandForm[];
  sessionHint?: string;
  copyToTerminal?: boolean;
}) {
  return (
    <div className="mt-6 max-w-3xl">
      <h2 className="text-sm font-medium uppercase tracking-wide text-primary-700 dark:text-primary-200">Nesta sessão</h2>
      <span className="mt-1 block h-0.5 w-10 rounded-full bg-primary-400" />
      <p className="mt-2 text-sm leading-6 text-primary-700 dark:text-primary-200">{sessionHint}</p>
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
              <CommandLine command={entry.command} copyToTerminal={copyToTerminal} />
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
            <CommandLine command={item.command} tone="reference" copyToTerminal={copyToTerminal} />
          </li>
        ))}
      </ul>
    </div>
  );
}
