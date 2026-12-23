exports.handler = async (event) => {
  const query = event.queryStringParameters?.mensagem ?? event.queryStringParameters?.nome;
  let corpo = null;
  if (typeof event.body === "string" && event.body) {
    try {
      const parsed = JSON.parse(event.body);
      corpo = parsed.mensagem ?? parsed.nome ?? null;
    } catch {
      corpo = event.body;
    }
  }
  const mensagem = query ?? corpo ?? event.mensagem ?? event.nome ?? null;
  const rota = event.rawPath ?? event.requestContext?.http?.path ?? null;
  console.log(JSON.stringify({ mensagem, rota }));
  const resposta = mensagem
    ? { mensagem, consumida: true }
    : { mensagem: null, consumida: false, aviso: "Envie a mensagem no corpo ou na query." };
  if (event.requestContext || event.version === "2.0" || event.body !== undefined || event.queryStringParameters) {
    return {
      statusCode: 200,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(resposta),
    };
  }
  return resposta;
};
