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
- escreva nomes de pessoas, empresas e seguradoras como foram ditos, sem completar nem corrigir (ex.: "porto" fica "Porto");
- devolva só o texto da anotação, sem título nem aspas.`;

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
  let texto = '';
  try { ({ texto } = await req.json()); } catch { return json({ erro: 'Corpo inválido.' }, 400); }
  texto = String(texto || '').trim();
  if (!texto) return json({ texto: '' });
  if (texto.length > 6000) return json({ erro: 'Texto grande demais.' }, 413);
  const chave = Deno.env.get('GEMINI_API_KEY');
  if (!chave) return json({ texto: null, motivo: 'sem GEMINI_API_KEY' });
  try {
    const g = await gerar(chave, {
      systemInstruction: { parts: [{ text: SISTEMA }] },
      contents: [{ role: 'user', parts: [{ text: texto }] }],
      generationConfig: { temperature: 0.1, maxOutputTokens: 4096 },
    });
    return json({ texto: g.texto, modelo: g.modelo, motivo: g.motivo });
  } catch (e) {
    return json({ texto: null, motivo: (e as Error).message });
  }
});
