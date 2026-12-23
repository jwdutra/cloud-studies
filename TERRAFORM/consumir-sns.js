exports.handler = async (event) => {
  const aviso = event.Records?.[0]?.Sns;
  const mensagem = aviso?.Message ?? event.mensagem ?? null;
  const topico = aviso?.TopicArn ?? null;
  console.log(JSON.stringify({ mensagem, topico, quantidade: event.Records?.length ?? 0 }));
  if (!mensagem) {
    return { mensagem: null, topico, aviso: "Publique no tópico pedidos-terraform." };
  }
  return { mensagem, topico };
};
