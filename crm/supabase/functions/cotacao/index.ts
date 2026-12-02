// Edge Function "cotacao": lê o link de cotação da VALLE (checkout.cotacao.me) e devolve plano, valores, veículo,
// validade e o link do PDF. Só aceita esse endereço. Precisa de login (verify_jwt).
import { linkValido, textoDoHtml, lerCotacao } from './cotacao.js';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405);
  let url = '';
  try { ({ url } = await req.json()); } catch { return json({ erro: 'Corpo inválido.' }, 400); }
  if (!linkValido(url)) return json({ erro: 'Link não é de cotação da VALLE.' }, 400);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (micro-crm)' }, redirect: 'follow', signal: AbortSignal.timeout(15000) });
    if (!r.ok) return json({ erro: `A página respondeu ${r.status}.` }, 502);
    const html = await r.text();
    const cotacao = lerCotacao(textoDoHtml(html), html);
    if (!cotacao.plano && cotacao.mensalidade == null) return json({ erro: 'Não achei os dados na página (o link expirou ou mudou?).' }, 422);
    return json({ cotacao });
  } catch (e) {
    return json({ erro: `Falha ao abrir o link: ${(e as Error).message}` }, 502);
  }
});
