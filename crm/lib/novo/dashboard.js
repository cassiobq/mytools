// Painel (dez/2026): velocímetro por etapa, funil com meta/feito/esperado/projeção, conversões alvo × real,
// fontes de captação e a "DRE" do mês com o valor das adesões. Mesma conta no seu painel e no dos gestores.
import { ETAPAS, ordemEtapa, rotuloEtapa, rotuloOrigem, totalVeiculos } from './funil.js';
import { PASSAGENS, taxasDe, taxasReais } from './metas.js';
import { ritmo } from './coach.js';
import { isoDoInstante, somarMeses, mesDe } from './tempo.js';
import { despesasDoPeriodo, fimDoMes } from './painel.js';

export const ADESAO_PADRAO = 400;
export const adesaoPadrao = (metas) => (Number(metas?.adesao_padrao) > 0 ? Number(metas.adesao_padrao) : ADESAO_PADRAO);

const qtd = (v) => (Number(v.qtd) > 0 ? Number(v.qtd) : 1);
// Valor de adesão de uma negociação: soma de (adesão do veículo × quantidade). Veículo sem valor usa o padrão.
const temValor = (a) => a !== null && a !== undefined && a !== '' && Number.isFinite(Number(a)) && Number(a) >= 0;
export const adesaoDoVeiculo = (v, padrao = ADESAO_PADRAO) => (temValor(v?.adesao) ? Number(v.adesao) : padrao);
export const valorAdesao = (n, padrao = ADESAO_PADRAO) => (n?.veiculos || []).reduce((s, v) => s + qtd(v) * adesaoDoVeiculo(v, padrao), 0);

// O que não é avanço: remarcação, pedido de apoio, perda e a criação automática do card de retomada.
const NAO_AVANCO = ['adiada', 'apoio', 'perdida'];

// Dia em que cada negociação chegou (pela primeira vez) a cada etapa, pelos registros de contato.
export function chegadas(negs, interacoes) {
  const porId = new Map(negs.map((n) => [n.id, n]));
  const out = new Map(); // id -> { etapa: 'AAAA-MM-DD' }
  const marca = (id, etapa, dia) => {
    if (!out.has(id)) out.set(id, {});
    const m = out.get(id);
    for (const e of ETAPAS) if (ordemEtapa(e.valor) <= ordemEtapa(etapa) && (!m[e.valor] || dia < m[e.valor])) m[e.valor] = dia;
  };
  for (const n of negs) if (n.origem !== 'retomada' && n.criado_em) marca(n.id, 'captacao', isoDoInstante(n.criado_em));
  for (const i of interacoes) {
    const n = porId.get(i.negociacao_id);
    if (!n || !i.etapa || NAO_AVANCO.includes(i.resultado)) continue;
    if (n.origem === 'retomada' && i.resultado === 'criada') continue;
    if (i.etapa === 'venda' && i.resultado !== 'ganha') continue;
    marca(n.id, i.etapa, isoDoInstante(i.data));
  }
  // Venda conta pela data em que foi ganha.
  for (const n of negs) {
    if (n.status === 'ganha' && n.encerrada_em) { if (!out.has(n.id)) out.set(n.id, {}); out.get(n.id).venda = isoDoInstante(n.encerrada_em); }
    else if (out.has(n.id)) delete out.get(n.id).venda;
  }
  return out;
}

// Quanto foi feito numa etapa num intervalo [ini, fim]: negociações que chegaram lá no período.
// Em "Venda concretizada" conta placas (veículos das negociações ganhas).
export function feitoNoPeriodo(negs, interacoes, etapa, ini, fim, ch = chegadas(negs, interacoes)) {
  let total = 0;
  for (const n of negs) {
    const d = ch.get(n.id)?.[etapa];
    if (d && d >= ini && d <= fim) total += etapa === 'venda' ? totalVeiculos(n) : 1;
  }
  return total;
}

// Meta da etapa no mês (em "Venda concretizada": placas).
export const metaDaEtapa = (alvo, etapa) => (etapa === 'venda' ? alvo?.placas : alvo?.[etapa]) || 0;
// Meta semanal = mês ÷ 4; diária = semana ÷ 5.
export const metasDoVelocimetro = (metaMes) => ({ mes: metaMes, semana: metaMes / 4, dia: metaMes / 20 });

// Funil do mês com Meta, Feito, Esperado até hoje e Projeção no ritmo atual.
export function funilMetas({ negs, interacoes, alvo, mes, hoje, dias }) {
  const ch = chegadas(negs, interacoes);
  const fim = fimDoMes(mes);
  return ETAPAS.map((e) => {
    const meta = metaDaEtapa(alvo, e.valor);
    const feito = feitoNoPeriodo(negs, interacoes, e.valor, mes, fim, ch);
    const r = ritmo(feito, meta, mes, hoje, dias);
    return { etapa: e.valor, rotulo: e.rotulo, unidade: e.valor === 'venda' ? 'placas' : 'negociações', meta, feito,
      esperado: r ? r.esperado : null, projecao: r ? r.projecao : null,
      situacao: !r ? null : feito >= r.esperado ? 'ok' : feito >= r.esperado * 0.8 ? 'perto' : 'abaixo' };
  });
}

// Conversões: taxa alvo (Ajustes) × taxa real (últimos 3 meses + este, com pelo menos 5 cards na etapa anterior).
// Gargalo: a passagem em que o real fica mais abaixo do alvo.
export function conversoes(negs, mes, metasMes) {
  const alvo = taxasDe(metasMes);
  const real = taxasReais(negs, mes);
  const linhas = PASSAGENS.map((p) => ({ para: p.para, de: p.de, rotulo: p.rotulo, alvo: alvo[p.para], real: real[p.para] }));
  let gargalo = null;
  for (const l of linhas) {
    if (l.real == null || l.real >= l.alvo) continue;
    const r = l.real / l.alvo;
    if (!gargalo || r < gargalo.razao) gargalo = { ...l, razao: r };
  }
  return { linhas, gargalo };
}

// Fontes de captação: quantas negociações entraram por canal, quantas chegaram à cotação e quantas viraram venda.
// `meses` = 1 (só o mês) ou 3 (o mês e os dois anteriores). Retomadas ficam de fora (não são entrada nova).
export function fontes(negs, mes, meses = 1) {
  const ini = somarMeses(mes, -(meses - 1));
  const m = new Map();
  for (const n of negs) {
    if (n.mes < ini || n.mes > mes || n.origem === 'retomada') continue;
    const k = n.origem || 'outro';
    const x = m.get(k) || { origem: k, rotulo: rotuloOrigem(k), entraram: 0, cotacao: 0, vendas: 0, placas: 0 };
    x.entraram++;
    if (n.status === 'ganha' || ordemEtapa(n.etapa) >= ordemEtapa('cotacao')) x.cotacao++;
    if (n.status === 'ganha') { x.vendas++; x.placas += totalVeiculos(n); }
    m.set(k, x);
  }
  return [...m.values()]
    .map((x) => ({ ...x, taxaCotacao: x.cotacao / x.entraram, taxaVenda: x.vendas / x.entraram }))
    .sort((a, b) => b.entraram - a.entraram || b.vendas - a.vendas);
}

// Probabilidade de uma negociação aberta numa etapa virar venda, pelas taxas alvo.
export function chanceDeVenda(etapa, taxas) {
  let p = 1;
  for (const pas of PASSAGENS) if (ordemEtapa(pas.para) > ordemEtapa(etapa)) p *= taxas[pas.para];
  return p;
}

// "DRE" do mês: receita = adesões dos veículos vendidos; despesas = diário (combustível, pedágio, alimentação…).
// Projeções: se bater a meta de placas e no ritmo atual (placas e despesas proporcionais aos dias úteis).
// Perspectiva: adesões das negociações abertas a partir do Diagnóstico (e quanto disso deve virar venda pelas taxas).
export function dre({ negs, diario, metasMes, padrao = ADESAO_PADRAO, mes, hoje, dias }) {
  const ganhas = negs.filter((n) => n.mes === mes && n.status === 'ganha');
  const placas = ganhas.reduce((s, n) => s + totalVeiculos(n), 0);
  const receita = ganhas.reduce((s, n) => s + valorAdesao(n, padrao), 0);
  const mensalidades = ganhas.reduce((s, n) => s + (Number(n.valor_mensal) || 0), 0);
  const desp = despesasDoPeriodo(diario, mes, fimDoMes(mes));
  const mediaPlaca = placas ? receita / placas : padrao;
  const metaPlacas = Number(metasMes?.placas) || 0;
  const r = ritmo(placas, metaPlacas || 1, mes, hoje, dias);
  const fracao = r?.fracaoMes || 0;
  const despesasProj = fracao ? desp.total / fracao : desp.total;
  const taxas = taxasDe(metasMes);
  const abertas = negs.filter((n) => n.mes === mes && n.status === 'aberta' && ordemEtapa(n.etapa) >= ordemEtapa('diagnostico'));
  const emAberto = abertas.reduce((s, n) => s + valorAdesao(n, padrao), 0);
  const ponderado = abertas.reduce((s, n) => s + valorAdesao(n, padrao) * chanceDeVenda(n.etapa, taxas), 0);
  return {
    placas, vendas: ganhas.length, receita, mensalidades, despesas: desp.total, porTipo: desp.porTipo, resultado: receita - desp.total,
    mediaPlaca, despesasProj, fracao,
    seMeta: metaPlacas ? { placas: metaPlacas, receita: metaPlacas * mediaPlaca, resultado: metaPlacas * mediaPlaca - despesasProj } : null,
    noRitmo: r ? { placas: r.projecao, receita: r.projecao * mediaPlaca, resultado: r.projecao * mediaPlaca - despesasProj } : null,
    perspectiva: { negociacoes: abertas.length, placas: abertas.reduce((s, n) => s + totalVeiculos(n), 0), valor: emAberto, ponderado },
  };
}

// Números enxutos (sem nomes, sem telefones) para a análise da IA.
export function fatosParaAnalise({ funil, conv, fts, d, mes, hoje, semana }) {
  const pct = (x) => (x == null ? null : Math.round(x * 100));
  return {
    mes, hoje, fracao_do_mes_util_passada: pct(d.fracao),
    funil: funil.map((l) => ({ etapa: l.rotulo, unidade: l.unidade, meta: l.meta, feito: l.feito, esperado_ate_hoje: l.esperado == null ? null : Math.round(l.esperado * 10) / 10, projecao: l.projecao })),
    semana_atual: semana,
    conversoes: conv.linhas.map((l) => ({ passagem: l.rotulo, alvo_pct: pct(l.alvo), real_pct: pct(l.real) })),
    gargalo_conversao: conv.gargalo ? conv.gargalo.rotulo : null,
    fontes: fts.map((f) => ({ canal: f.rotulo, entraram: f.entraram, cotacao: f.cotacao, vendas: f.vendas })),
    dre: { placas: d.placas, receita: Math.round(d.receita), despesas: Math.round(d.despesas), resultado: Math.round(d.resultado),
      projecao_no_ritmo: d.noRitmo && Math.round(d.noRitmo.resultado), se_bater_meta: d.seMeta && Math.round(d.seMeta.resultado),
      em_aberto_desde_diagnostico: Math.round(d.perspectiva.valor) },
  };
}

export { rotuloEtapa, mesDe };
