// "Formalizar" a anotação ditada (transcrição bruta do áudio) sem IA: tira vícios de fala, repetições e espaços,
// acerta maiúsculas e pontuação. Conservador: não muda o sentido nem inventa nada. Com a chave do Gemini, a
// Edge Function "formalizar" faz uma reescrita melhor; esta é a reserva (e roda offline).

const VICIOS = [
  /(^|[\s,])(n[ée]|tipo assim|ent[aã]o assim|entendeu|hum+|h[ãa]+|[ée]{2,}|uhum)(?=[\s,.!?]|$)[,]?/gi,
];

export function formalizarSimples(texto) {
  let s = String(texto || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  for (const re of VICIOS) s = s.replace(re, '$1');
  // "aí"/"daí" no começo de frase viram nada; no meio, "e".
  s = s.replace(/(^|[.!?]\s+)(a[ií]|da[ií])\s+/gi, '$1');
  // palavras repetidas em seguida ("que que", "ele ele")
  s = s.replace(/\b(\p{L}+)(\s+\1\b)+/giu, '$1');
  s = s.replace(/\s+([,.;:!?])/g, '$1').replace(/([,.;:!?])(?=\p{L})/gu, '$1 ').replace(/,{2,}/g, ',').replace(/\s{2,}/g, ' ').trim();
  s = s.replace(/^[,.;:\s]+/, '');
  // Maiúscula no início de cada frase; ponto final.
  s = s.replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, a, b) => a + b.toUpperCase());
  if (!/[.!?]$/.test(s)) s += '.';
  return s;
}
