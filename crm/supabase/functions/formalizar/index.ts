// Edge Function "formalizar": reescreve a anotação ditada (transcrição bruta do áudio) em português formal e claro,
// como anotação de CRM, sem inventar nada. Usa o Gemini (segredo GEMINI_API_KEY; opcional GEMINI_MODELO).
// Sem a chave devolve {texto: null} e o app usa a limpeza simples (lib/novo/formalizar.js). Precisa de login.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const SISTEMA = `Você recebe a transcrição bruta de um áudio ditado por um consultor de proteção veicular (associação, não seguradora)
depois de uma conversa com um cliente. Reescreva como anotação de CRM em português do Brasil formal, claro e objetivo:
- frases curtas, em terceira pessoa quando falar do cliente; tire vícios de fala, repetições e hesitações;
- mantenha TODOS os fatos: nomes, números, valores, datas, veículos, seguradoras, cidades e combinados;
- não invente, não resuma demais, não acrescente opinião nem conselho;
- devolva só o texto da anotação, sem título nem aspas.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405);
  let texto = '';
  try { ({ texto } = await req.json()); } catch { return json({ erro: 'Corpo inválido.' }, 400); }
  texto = String(texto || '').trim();
  if (!texto) return json({ texto: '' });
  if (texto.length > 6000) return json({ erro: 'Texto grande demais.' }, 413);
  const chave = Deno.env.get('GEMINI_API_KEY');
  if (!chave) return json({ texto: null, motivo: 'sem GEMINI_API_KEY' });
  const modelo = Deno.env.get('GEMINI_MODELO') || 'gemini-2.5-flash';
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': chave },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SISTEMA }] },
        contents: [{ role: 'user', parts: [{ text: texto }] }],
        generationConfig: { temperature: 0.1, maxOutputTokens: 1200 },
      }),
      signal: AbortSignal.timeout(20000),
    });
    if (!r.ok) return json({ texto: null, motivo: `Gemini respondeu ${r.status}` });
    const d = await r.json();
    const saida = d?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('').trim();
    return json({ texto: saida || null, modelo });
  } catch (e) {
    return json({ texto: null, motivo: (e as Error).message });
  }
});
