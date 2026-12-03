// Edge Function "analise": SWOT da produtividade do dia (Gemini), lida pelos gestores. Recebe só números (sem nomes,
// sem telefones) do dia e um panorama do mês, calculados no app. Sem a chave GEMINI_API_KEY devolve analise: null. Exige login (verify_jwt).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const SISTEMA = `Você escreve, em português do Brasil, uma análise SWOT curta da PRODUTIVIDADE DO DIA de um consultor de proteção veicular
(associação de socorro mútuo, não seguradora) que vende porta a porta para empresas e pessoas. Quem lê são os gestores dele.
Receba os números (JSON): "hoje" (o foco) e "panorama_do_mes" (só contexto). Responda exatamente neste formato, em texto simples:

Forças
• (1 ou 2 itens)
Fraquezas
• (1 ou 2 itens)
Oportunidades
• (1 ou 2 itens)
Ameaças
• (1 ou 2 itens)
Mês: (uma única frase com o panorama do mês: feito × esperado na venda e o gargalo, se houver)

Regras:
- Foque no dia: volume de atividade (contatos, captações, abordagens, diagnósticos, cotações) contra a meta do dia, canais de captação,
  PF × PJ, vendas, perdas e seus motivos, despesas, pedidos de apoio.
- Respeite a unidade de cada número: em todas as etapas a meta é de negociações (cards); só "Venda concretizada" é em placas.
- Use só os números fornecidos, não invente; arredonde; frases curtas. Sem markdown (nada de ** ou #).
- Não ensine técnica de venda, não sugira roteiros ou argumentos. Oportunidades e ameaças vêm do que os números mostram
  (ex.: "Visita à empresa: 1 entrada e 1 cotação"; "2 perdas por preço").
- Dia não útil ou sem atividade: diga isso em Fraquezas e não tire conclusões fortes.`;

// Modelos do Gemini, em ordem de preferência (os "lite" são rápidos e bastam para reescrever texto). Se um estiver
// sobrecarregado (503), sem cota (429), fora do ar (404) ou demorar, tenta o próximo. GEMINI_MODELO, se definido, vem
// primeiro. O último que funcionou é lembrado e tentado antes na próxima chamada.
const CANDIDATOS = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest'];
let ultimoQueFuncionou: string | null = null;

async function gerar(chave: string, corpo: Record<string, unknown>): Promise<{ texto: string | null; modelo: string | null; motivo?: string }> {
  const fixo = Deno.env.get('GEMINI_MODELO');
  const lista = [...new Set([fixo, ultimoQueFuncionou, ...CANDIDATOS].filter(Boolean) as string[])];
  const inicio = Date.now();
  let motivo = 'nenhum modelo respondeu';
  for (const modelo of lista) {
    if (Date.now() - inicio > 40000) break;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;
    const enviar = (b: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
      body: JSON.stringify(b), signal: AbortSignal.timeout(15000) });
    try {
      // Pouco raciocínio (mais rápido); se o modelo não aceitar o parâmetro (400), vai sem.
      let r = await enviar({ ...corpo, generationConfig: { ...(corpo.generationConfig as object || {}), thinkingConfig: { thinkingLevel: 'low' } } });
      if (r.status === 400) r = await enviar(corpo);
      if (!r.ok) { motivo = `${modelo}: ${r.status}`; continue; }
      const d = await r.json();
      const texto = d?.candidates?.[0]?.content?.parts?.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text || '').join('').trim();
      if (!texto) { motivo = `${modelo}: sem texto`; continue; }
      ultimoQueFuncionou = modelo;
      return { texto, modelo };
    } catch (e) {
      motivo = `${modelo}: ${(e as Error).message}`;
    }
  }
  return { texto: null, modelo: null, motivo };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405);
  const chave = Deno.env.get('GEMINI_API_KEY');
  if (!chave) return json({ analise: null, motivo: 'sem GEMINI_API_KEY' });
  let corpo: { fatos?: unknown };
  try { corpo = await req.json(); } catch { return json({ erro: 'Corpo inválido.' }, 400); }
  const texto = JSON.stringify(corpo?.fatos ?? null);
  if (!corpo?.fatos || texto.length > 20000) return json({ erro: 'Fatos ausentes ou grandes demais.' }, 400);
  try {
    const g = await gerar(chave, {
      systemInstruction: { parts: [{ text: SISTEMA }] },
      contents: [{ role: 'user', parts: [{ text: `Números do dia e panorama do mês (JSON):\n${texto}` }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
    });
    return json({ analise: g.texto, modelo: g.modelo, motivo: g.motivo });
  } catch (e) {
    return json({ analise: null, motivo: (e as Error).message });
  }
});
