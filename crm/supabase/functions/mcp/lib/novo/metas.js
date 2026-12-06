// Metas: o consultor preenche só a meta de vendas concretizadas (placas). As metas das etapas anteriores são
// calculadas de trás para frente pelas taxas de conversão de cada passagem (editáveis; padrão perto do PAP real:
// 20 leads → 6 cotações → 1 venda ≈ 5% de ponta a ponta). O painel mostra a taxa real medida ao lado da usada.
import { ETAPAS } from './funil.js';
import { funilDoMes } from './painel.js';
import { somarMeses } from './tempo.js';

// Passagem "de → para": chave = etapa de destino.
export const PASSAGENS = ETAPAS.slice(1).map((e, i) => ({ de: ETAPAS[i].valor, para: e.valor, rotulo: `${ETAPAS[i].rotulo} → ${e.rotulo}` }));
export const TAXAS_PADRAO = { abordagem: 0.7, diagnostico: 0.7, cotacao: 0.6, vistoria: 0.3, venda: 0.9 };

const taxaValida = (t) => (Number(t) > 0 && Number(t) <= 1 ? Number(t) : null);
export const taxasDe = (metas) => Object.fromEntries(PASSAGENS.map((p) => [p.para, taxaValida(metas?.taxas?.[p.para]) ?? TAXAS_PADRAO[p.para]]));

// Meta de placas (compatível com a versão anterior, que tinha "vendas" e "veiculos").
export const metaPlacas = (metas) => Number(metas?.placas ?? metas?.veiculos ?? metas?.vendas) || 0;

// Metas por etapa, em negociações (1 placa = 1 negociação, ou a média real de placas por venda, se informada).
export function metasPorEtapa(metas, placasPorVenda = 1) {
  const placas = metaPlacas(metas);
  if (!placas) return null;
  const t = taxasDe(metas);
  const out = { placas };
  let n = placas / (placasPorVenda > 0 ? placasPorVenda : 1);
  out.venda = Math.ceil(n);
  for (let i = PASSAGENS.length - 1; i >= 0; i--) {
    n /= t[PASSAGENS[i].para];
    out[PASSAGENS[i].de] = Math.ceil(n - 1e-9);
  }
  return out;
}

// Metas atreladas ao mês: metas.meses = {"AAAA-MM-01": {placas, taxas}}. Mês sem meta própria herda a do último
// mês definido antes dele (ou a meta antiga sem mês, da configuração anterior). Mudar um mês não mexe nos outros.
export function metasDoMes(metas, mes) {
  const meses = metas?.meses || {};
  if (meses[mes]) return { ...meses[mes], mes, herdadaDe: null };
  const antes = Object.keys(meses).filter((k) => k < mes).sort().at(-1);
  if (antes) return { ...meses[antes], mes, herdadaDe: antes };
  if (metaPlacas(metas) || metas?.taxas) return { placas: metaPlacas(metas) || null, taxas: metas?.taxas, mes, herdadaDe: 'anterior' };
  return { placas: null, taxas: null, mes, herdadaDe: null };
}

// Grava a meta de um mês (só daquele mês), mantendo o resto.
export function comMetaDoMes(metas, mes, { placas, taxas }) {
  const { vendas, veiculos, captacoes, abordagens, ...resto } = metas || {};
  return { ...resto, meses: { ...(resto.meses || {}), [mes]: { placas: placas ?? null, taxas: taxas || null } } };
}

export const conversaoTotal = (metas) => Object.values(taxasDe(metas)).reduce((a, b) => a * b, 1);

// Taxas reais medidas nos últimos `meses` meses fechados + o atual (cards do mês, contagem acumulada por etapa).
export function taxasReais(negs, mesAtual, meses = 3) {
  const soma = Object.fromEntries(ETAPAS.map((e) => [e.valor, 0]));
  for (let k = 0; k <= meses; k++) {
    for (const l of funilDoMes(negs, somarMeses(mesAtual, -k)).linhas) soma[l.etapa] += l.chegaram;
  }
  return Object.fromEntries(PASSAGENS.map((p) => [p.para, soma[p.de] >= 5 ? soma[p.para] / soma[p.de] : null]));
}
