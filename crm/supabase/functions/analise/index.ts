// Edge Function "analise": "Leitura do gestor" (Gemini). Recebe as negociações do período já ANÔNIMAS (Lead 1, Lead 2…,
// sem telefones, placas ou documentos), com as anotações ditadas e as contas por perfil, e devolve um retorno em texto
// corrido, como um gestor que leu negociação por negociação. Sem a chave GEMINI_API_KEY devolve analise: null.
// Exige login (verify_jwt).
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const SISTEMA = `Você é um gestor comercial experiente de uma associação de proteção veicular (socorro mútuo; não é seguradora).
Você está lendo o CRM de um consultor que vende de duas formas principais: PAP (aborda pessoas na rua) e visita a empresas.
Você recebe (JSON) as negociações do período, anônimas (Lead 1, Lead 2…), cada uma com tipo de cliente (PF/PJ), canal,
até onde chegou, situação (em aberto, venda ou perdida com motivo), veículos (uso de trabalho ou pessoal), proteção atual
da empresa (quando houver) e o histórico de anotações ditadas pelo consultor; e "por_perfil", com as contas por tipo de
cliente × canal (quantos entraram e quantos chegaram a cada etapa).

Escreva um retorno ao consultor, em português do Brasil, falando com ele por "você", como o gestor dele que leu
negociação por negociação e histórico por histórico. Texto corrido, 3 a 5 parágrafos curtos, sem títulos, sem listas,
sem markdown. Aborde:
1) Os perfis de leads que ele está visitando e o que se repete nas conversas: objeções, proteção atual (tem ou não,
   com quem, satisfação), frota de trabalho × veículos pessoais, ramo das empresas quando aparecer.
2) As diferenças entre os perfis e canais (por exemplo, empresas × pessoas físicas: facilidade de abordar, ritmo de
   decisão, chegada à cotação), sempre apoiadas nas contas de "por_perfil".
3) As tendências que aparecem no período.
4) Termine com uma sugestão leve, tirada dessas tendências: onde vale pôr mais esforço ou o que observar.

Regras: use só o que está nos dados e nas anotações; ao citar um padrão, dê a proporção aproximada ("em 5 das 9 visitas…").
Não invente seguradoras, números, objeções ou ramos. Não escreva roteiros, falas prontas nem argumentos de venda. Cite
"Lead N" só como exemplo raro. Se houver pouco material (poucas negociações ou anotações curtas), diga isso em uma frase e
seja breve. Vocabulário: associado, proteção veicular, adesão, mensalidade; "seguradora" só para a concorrência.`;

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
    if (Date.now() - inicio > 70000) break;
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`;
    const enviar = (b: unknown) => fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
      body: JSON.stringify(b), signal: AbortSignal.timeout(30000) });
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
  let corpo: { material?: unknown };
  try { corpo = await req.json(); } catch { return json({ erro: 'Corpo inválido.' }, 400); }
  const texto = JSON.stringify(corpo?.material ?? null);
  if (!corpo?.material || texto.length > 150000) return json({ erro: 'Material ausente ou grande demais.' }, 400);
  try {
    const g = await gerar(chave, {
      systemInstruction: { parts: [{ text: SISTEMA }] },
      contents: [{ role: 'user', parts: [{ text: `Negociações do período (JSON):\n${texto}` }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 4096 },
    });
    return json({ analise: g.texto, modelo: g.modelo, motivo: g.motivo });
  } catch (e) {
    return json({ analise: null, motivo: (e as Error).message });
  }
});
