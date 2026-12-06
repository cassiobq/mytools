// Leitura e gravação no banco com o login de quem chamou (RLS: só os dados do próprio usuário). Tabelas do CRM (/new).
import { linhaEntrando, opsSaindo } from './fuso.js';

export const TABELAS = ['negociacoes', 'interacoes', 'pessoas', 'empresas', 'acoes', 'diario', 'config_new'];

async function buscarTudo(sb, tabela) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from(tabela).select('*').order('id').range(de, de + 999);
    if (error) throw new Error(`Falha ao ler ${tabela}: ${error.message}`);
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
}

// Tudo do usuário, já no relógio deslocado (ver fuso.js). O volume de um consultor cabe com folga.
export async function carregar(sb) {
  const partes = await Promise.all(TABELAS.map((t) => buscarTudo(sb, t)));
  const d = Object.fromEntries(TABELAS.map((t, i) => [t, partes[i].map((l) => linhaEntrando(t, l))]));
  return montar(d);
}

// Índices usados pelas ações (também depois de aplicar uma gravação em memória).
export function montar(d) {
  const porNeg = new Map();
  for (const i of d.interacoes) { if (!porNeg.has(i.negociacao_id)) porNeg.set(i.negociacao_id, []); porNeg.get(i.negociacao_id).push(i); }
  for (const xs of porNeg.values()) xs.sort((a, b) => String(b.data).localeCompare(String(a.data)));
  const pessoasPorId = new Map(d.pessoas.map((p) => [p.id, p]));
  const empresasPorId = new Map(d.empresas.map((e) => [e.id, e]));
  const acaoAtiva = [...d.acoes].filter((a) => !a.finalizada_em)
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)))[0] || null;
  return { ...d, config: d.config_new[0] || null, acaoAtiva, pessoasPorId, empresasPorId, interacoesDe: (id) => porNeg.get(id) || [] };
}

const SEM_USER = ({ user_id, ...resto }) => resto;

// Grava em ordem (a negociação depende da pessoa/empresa; a interação, da negociação). Upsert pelo id: repetir a mesma
// gravação não duplica. Regra nº 1: devolve salvo só se TODAS as operações foram confirmadas pelo banco.
export async function gravar(sb, ops) {
  const reais = opsSaindo(ops);
  let feitas = 0;
  for (const op of reais) {
    const { data, error } = await sb.from(op.tabela).upsert(SEM_USER(op.linha), { onConflict: 'id' }).select('id');
    if (error || !data?.length) {
      return { salvo: false, gravadas: feitas, de: reais.length, erro: error?.message || 'O banco não confirmou a gravação.' };
    }
    feitas++;
  }
  return { salvo: true, gravadas: feitas, de: reais.length };
}

// Ids estáveis por operação: as linhas novas recebem ids derivados de id_operacao (+ posição).
// Se a gravação falhar no meio e o Claude repetir com o mesmo id_operacao, regrava as mesmas linhas: não duplica.
async function uuidDe(texto) {
  const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(texto)));
  h[6] = (h[6] & 0x0f) | 0x50; h[8] = (h[8] & 0x3f) | 0x80; // formato UUID (versão 5, variante RFC 4122)
  const x = [...h.slice(0, 16)].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20, 32)}`;
}
const REFS = ['id', 'negociacao_id', 'empresa_id', 'retomada_de', 'veio_de', 'acao_id'];
export async function idsEstaveis(ops, idOperacao, existentes) {
  const troca = new Map();
  let n = 0;
  for (const op of ops) {
    const id = op.linha.id;
    if (id && !existentes.has(id) && !troca.has(id)) troca.set(id, await uuidDe(`${idOperacao}:${n++}`));
  }
  const t = (v) => (v && troca.has(v) ? troca.get(v) : v);
  return ops.map((op) => {
    const linha = { ...op.linha };
    for (const c of REFS) if (linha[c]) linha[c] = t(linha[c]);
    if (Array.isArray(linha.pessoa_ids)) linha.pessoa_ids = linha.pessoa_ids.map(t);
    return { tabela: op.tabela, linha };
  });
}
