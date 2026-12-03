// Edge Function "analise": micro-relatório do painel (Gemini). Recebe só números do mês (sem nomes, sem telefones),
// calculados no app, e devolve um diagnóstico curto: se o volume de atividade basta para a meta e onde está o gargalo
// (conversão ou atividade). Sem a chave GEMINI_API_KEY devolve analise: null. Exige login (verify_jwt).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const SISTEMA = `Você analisa, em português do Brasil, os números de um período (normalmente o mês) de um consultor de proteção veicular (associação, não seguradora)
que vende porta a porta para empresas e pessoas. Receba os números (JSON) e escreva um micro-relatório de 4 a 6 frases curtas, em texto corrido
ou em tópicos com "• ", respondendo:
1) O volume de atividade (captações, abordagens, diagnósticos, cotações) está suficiente para a meta de placas? Compare feito com esperado até hoje e a projeção.
2) Onde está o gargalo: falta de atividade (entrada no funil) ou conversão (uma passagem abaixo do alvo)? Cite a etapa e os números.
3) O que o quadro geral indica (adesões menos despesas: resultado até agora e projeção no ritmo atual), em uma frase.
4) Se algum canal de captação se destaca (muito ou pouco), em uma frase.
Regras: use só os números fornecidos, não invente; arredonde; seja direto. Não ensine técnica de venda, não sugira roteiros ou argumentos.
Pode dizer o que os números pedem (ex.: "faltam cerca de 12 captações para o ritmo"), sem dizer como vender.
Se houver poucos dados (início do mês ou funil quase vazio), diga isso em uma frase e não tire conclusões fortes.`;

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
      contents: [{ role: 'user', parts: [{ text: `Números do período (JSON):\n${texto}` }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
    });
    return json({ analise: g.texto, modelo: g.modelo, motivo: g.motivo });
  } catch (e) {
    return json({ analise: null, motivo: (e as Error).message });
  }
});
