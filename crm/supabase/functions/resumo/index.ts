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
Não dê conselhos de venda; em "Para retomar" diga apenas do que lembrar (ex.: o vencimento do seguro atual).`;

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
  const modelo = Deno.env.get('GEMINI_MODELO') || 'gemini-2.5-flash';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SISTEMA }] },
        contents: [{ role: 'user', parts: [{ text: `Fatos (JSON):\n${JSON.stringify(fatos)}` }] }],
        generationConfig: { temperature: 0.2, maxOutputTokens: 600 },
      }),
      signal: AbortSignal.timeout(25000),
    });
    if (!r.ok) return json({ resumo: null, motivo: `Gemini respondeu ${r.status}` });
    const d = await r.json();
    const texto = d?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('').trim();
    return json({ resumo: texto || null, modelo });
  } catch (e) {
    return json({ resumo: null, motivo: (e as Error).message });
  }
});
