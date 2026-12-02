// Edge Function "resumo": texto curto da negociação que foi perdida, para apoiar a retomada daqui a meses.
// Lê os dados com o login de quem chamou (RLS) e pede o texto ao Gemini (Google). Sem a chave GEMINI_API_KEY
// (Supabase > Edge Functions > Secrets) devolve resumo: null e o app usa o resumo simples, sem IA.
// Para mandar o mínimo ao Google: nomes de pessoas e telefones não vão; só papéis, a situação e as anotações.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const SISTEMA = `Você escreve, em português do Brasil, um resumo curto de uma negociação de proteção veicular (associação, não seguradora)
que não fechou, para o consultor relembrar tudo quando retomar o contato daqui a alguns meses.
Formato: 5 a 8 linhas curtas, começando cada uma com um rótulo: "Quem:", "Situação:", "O que conversamos:", "Cotação:",
"Por que não fechou:", "Para retomar:". Use só os fatos fornecidos; não invente nomes, valores nem datas. Se faltar um fato, omita a linha.
NUNCA dê conselho, recomendação ou estratégia de venda (nada de "reavaliar", "focar", "destacar", "oferecer").
Em "Para retomar" escreva só fatos a lembrar: o combinado com o cliente e datas (ex.: vencimento do seguro atual); se não houver, omita a linha.
Escreva nomes como foram registrados, sem completar.`;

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
  if (!chave) return json({ resumo: null, motivo: 'sem GEMINI_API_KEY' });
  let corpo: { negociacao_id?: string; motivo?: string; anotacao?: string };
  try { corpo = await req.json(); } catch { return json({ erro: 'Corpo inválido.' }, 400); }
  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: n, error } = await sb.from('negociacoes').select('*').eq('id', corpo.negociacao_id).maybeSingle();
  if (error || !n) return json({ resumo: null, motivo: 'negociação não encontrada' });
  const [{ data: ints }, { data: pessoas }, { data: empresa }] = await Promise.all([
    sb.from('interacoes').select('data, tipo, etapa, resultado, anotacao').eq('negociacao_id', n.id).order('data'),
    sb.from('pessoas').select('papel').in('id', n.pessoa_ids?.length ? n.pessoa_ids : ['00000000-0000-0000-0000-000000000000']),
    n.empresa_id ? sb.from('empresas').select('cidade, situacao').eq('id', n.empresa_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const fatos = {
    tipo: n.contexto === 'PF' ? 'pessoa física' : 'empresa',
    pessoas: (pessoas || []).map((p) => p.papel || 'contato'),
    cidade: empresa?.cidade || null,
    situacao_da_empresa: empresa?.situacao || null,
    etapa_alcancada: n.etapa,
    veiculos: (n.veiculos || []).map((v: { descricao?: string; qtd?: number; tipo?: string }) => ({ descricao: v.descricao, qtd: v.qtd, tipo: v.tipo })),
    cotacoes: (n.cotacoes || []).map((c: Record<string, unknown>) => ({ plano: c.plano, mensalidade: c.mensalidade, filiacao: c.filiacao, criada_em: c.criada_em })),
    historico: (ints || []).filter((i) => i.anotacao).map((i) => ({ dia: String(i.data).slice(0, 10), anotacao: i.anotacao })),
    anotacao_final: corpo.anotacao || null,
    motivo_da_perda: corpo.motivo || n.motivo_perda || null,
  };
  try {
    const g = await gerar(chave, {
      systemInstruction: { parts: [{ text: SISTEMA }] },
      contents: [{ role: 'user', parts: [{ text: `Fatos (JSON):\n${JSON.stringify(fatos)}` }] }],
      generationConfig: { temperature: 0.2, maxOutputTokens: 4096 },
    });
    return json({ resumo: g.texto, modelo: g.modelo, motivo: g.motivo });
  } catch (e) {
    return json({ resumo: null, motivo: (e as Error).message });
  }
});
