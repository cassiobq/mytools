// Leitura do link de cotação da VALLE (PowerCRM, checkout.cotacao.me): os dados vêm no HTML da própria página.
// JavaScript puro: roda no Deno (Edge Function "cotacao") e no Node (testes). Copiado para
// supabase/functions/cotacao/ por scripts/copiar-lib-cotacao.mjs (o teste acusa cópia velha).

export const HOST_COTACAO = 'checkout.cotacao.me';

export function linkValido(url) {
  try {
    const u = new URL(String(url).trim());
    return u.protocol === 'https:' && u.hostname === HOST_COTACAO;
  } catch {
    return false;
  }
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', eacute: 'é', aacute: 'á', iacute: 'í',
  oacute: 'ó', uacute: 'ú', atilde: 'ã', otilde: 'õ', ccedil: 'ç', ecirc: 'ê', acirc: 'â', ocirc: 'ô', agrave: 'à',
  Eacute: 'É', Aacute: 'Á', Iacute: 'Í', Oacute: 'Ó', Uacute: 'Ú', Atilde: 'Ã', Ccedil: 'Ç', Ecirc: 'Ê' };
const desescapar = (s) => s
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n] ?? m);

// HTML → linhas de texto (sem script/style).
export function textoDoHtml(html) {
  let s = String(html || '');
  s = s.replace(/<(script|style)[^>]*>[\s\S]*?<\/\1>/gi, ' ');
  s = s.replace(/<!--[\s\S]*?-->/g, ' ');
  s = s.replace(/<br\s*\/?>|<\/(p|div|li|h\d|span|strong|td|tr|a|label|button)>/gi, '\n');
  s = s.replace(/<[^>]+>/g, ' ');
  s = desescapar(s);
  return s.split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

const reais = (txt) => {
  if (txt == null) return null;
  const n = Number(String(txt).replace(/\./g, '').replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
const dataISO = (dmY) => { const [d, m, a] = dmY.split('/'); return `${a}-${m}-${d}`; };

// Devolve os campos da cotação (o que não achar fica null). "html" é opcional (para o link do PDF).
export function lerCotacao(texto, html = '') {
  const t = String(texto || '');
  const um = (re) => { const m = t.match(re); return m ? m[1].trim() : null; };
  const veic = t.match(/cota[cç][aã]o para o seu ve[ií]culo:\s*\n?\s*([A-Z0-9]{7})\s*-\s*([^\n]+)/i);
  const criada = t.match(/cota[cç][aã]o criada em (\d{2}\/\d{2}\/\d{4})(?: (\d{2}:\d{2}))?[^\n]*?V[aá]lida por (\d+) dias/i);
  let validade = null;
  if (criada) {
    const d = new Date(`${dataISO(criada[1])}T00:00:00`);
    d.setDate(d.getDate() + Number(criada[3]));
    validade = d.toISOString().slice(0, 10);
  }
  const inclui = t.match(/Este plano inclui:\s*\n([\s\S]*?)\n(?:Plano [^\n]*\n)?Servi[cç]os Opcionais/i);
  const pdf = String(html).match(/qttnPrpsl\?id=(\d+)/);
  return {
    cliente: um(/Ol[aá] ([^\n.]+)\s*\n?\s*\.\s*Esta [eé] uma cota/i),
    placa: veic ? veic[1].toUpperCase() : null,
    veiculo: veic ? veic[2].trim() : null,
    fipe: reais(um(/Avaliado em R\$\s*([\d.,]+)/i)),
    plano: um(/Avaliado em R\$\s*[\d.,]+\s*\n\s*([^\n]+)\s*\n\s*Este plano inclui/i),
    coberturas: inclui ? inclui[1].split('\n').map((x) => x.trim()).filter(Boolean) : [],
    cota: reais(um(/Cota de participa[cç][aã]o:?\s*\n?\s*R\$\s*([\d.,]+)/i)),
    mensalidade: reais(um(/O valor total da sua prote[cç][aã]o [eé]:?\s*\n?\s*R\$\s*([\d.,]+)/i)
      ?? um(/Mensalidade M[eé]dia\s*\n?\s*R\$\s*([\d.,]+)/i)),
    filiacao: reais(um(/Filia[cç][aã]o:?\s*\n?\s*R\$\s*([\d.,]+)/i)),
    criada_em: criada ? `${dataISO(criada[1])}${criada[2] ? `T${criada[2]}` : ''}` : null,
    validade,
    pdf_url: pdf ? `https://${HOST_COTACAO}/qttnPrpsl?id=${pdf[1]}` : null,
  };
}
