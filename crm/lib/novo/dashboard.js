// Painel (dez/2026): tudo calculado sobre um PERÍODO [ini, fim] (o mês, por padrão, ou um intervalo livre de datas):
// velocímetro por etapa, funil com meta/feito/esperado/projeção, conversões alvo × real, fontes de captação e o
// "Quadro geral" (adesões, despesas, projeções). Mesma conta no seu painel e no dos gestores.
//
// Meta e esperado seguem a conta do consultor: meta diária = meta do mês ÷ 20 (semana = mês ÷ 4, dia = semana ÷ 5).
// - Meta do período: o mês inteiro vale a meta do mês; um pedaço de mês vale meta diária × dias úteis do pedaço
//   (sem passar da meta do mês). Períodos que cruzam meses somam os pedaços.
// - Esperado: a meta dos dias úteis JÁ CONCLUÍDOS (até ontem). Ex.: 15 placas, 2 dias completos → 1,5.
//   No período "Hoje", o esperado é a meta do dia (mês ÷ 20).
// - Projeção: o ritmo atual (feito ÷ dias úteis até hoje) × dias úteis do período. Números exatos, sem arredondar.
import { ETAPAS, ordemEtapa, rotuloOrigem, totalVeiculos } from './funil.js';
import { PASSAGENS, taxasDe, metasPorEtapa, metasDoMes } from './metas.js';
import { isoDoInstante, somarMeses, mesDe, ehDiaUtil } from './tempo.js';
import { despesasDoPeriodo, fimDoMes } from './painel.js';
import { somarDias } from '../datas.js';

export const ADESAO_PADRAO = 400;
export const adesaoPadrao = (metas) => (Number(metas?.adesao_padrao) > 0 ? Number(metas.adesao_padrao) : ADESAO_PADRAO);

const qtd = (v) => (Number(v.qtd) > 0 ? Number(v.qtd) : 1);
const temValor = (a) => a !== null && a !== undefined && a !== '' && Number.isFinite(Number(a)) && Number(a) >= 0;
export const adesaoDoVeiculo = (v, padrao = ADESAO_PADRAO) => (temValor(v?.adesao) ? Number(v.adesao) : padrao);
// Valor de adesão de uma negociação: soma de (adesão do veículo × quantidade). Veículo sem valor usa o padrão.
// Valor previsto de uma lista de cards: só abertas e vendidas (perdida não tem valor previsto).
export const somaPrevista = (negs, padrao = ADESAO_PADRAO) => negs.filter((n) => n.status !== 'perdida').reduce((s, n) => s + valorAdesao(n, padrao), 0);
export const valorAdesao = (n, padrao = ADESAO_PADRAO) => (n?.veiculos || []).reduce((s, v) => s + qtd(v) * adesaoDoVeiculo(v, padrao), 0);

const menor = (a, b) => (a < b ? a : b);
const maior = (a, b) => (a > b ? a : b);

// Dias úteis entre a e b (inclusive); 0 se b < a.
export function diasUteisEntre(a, b, dias) {
  let n = 0;
  for (let d = a; d <= b; d = somarDias(d, 1)) if (ehDiaUtil(d, dias)) n++;
  return n;
}

// Período padrão: o mês. Rótulo curto para a tela.
export const periodoDoMes = (mes) => ({ ini: mesDe(mes), fim: fimDoMes(mes) });
export const ehMesInteiro = (ini, fim) => ini === mesDe(ini) && fim === fimDoMes(ini);

// Meta de uma etapa (em "Venda concretizada": placas) num período [a, b], mês a mês.
export function metaNoPeriodo(metas, etapa, a, b, dias) {
  if (b < a) return 0;
  let total = 0;
  for (let mes = mesDe(a); mes <= b; mes = somarMeses(mes, 1)) {
    const alvo = metasPorEtapa(metasDoMes(metas, mes));
    const metaMes = metaDaEtapa(alvo, etapa);
    if (!metaMes) continue;
    const de = maior(a, mes);
    const ate = menor(b, fimDoMes(mes));
    if (de === mes && ate === fimDoMes(mes)) total += metaMes;
    else total += Math.min(metaMes, (metaMes / 20) * diasUteisEntre(de, ate, dias));
  }
  return total;
}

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

// Dias úteis do período: total, concluídos (até ontem) e até hoje (para o ritmo).
export function diasDoPeriodo(ini, fim, hoje, dias) {
  return {
    total: diasUteisEntre(ini, fim, dias),
    concluidos: diasUteisEntre(ini, menor(fim, somarDias(hoje, -1)), dias),
    ateHoje: diasUteisEntre(ini, menor(fim, hoje), dias),
  };
}

export const situacao = (feito, esperado) => (esperado == null ? null : feito >= esperado ? 'ok' : feito >= esperado * 0.8 ? 'perto' : 'abaixo');

// Funil do período com Meta (inteira), Feito, Esperado (exato) e Projeção (exata).
export function funilMetas({ negs, interacoes, metas, ini, fim, hoje, dias }) {
  const ch = chegadas(negs, interacoes);
  const dp = diasDoPeriodo(ini, fim, hoje, dias);
  // Esperado conta os dias úteis já concluídos (até ontem). Exceção: o período "Hoje" (só o dia de hoje), em que o
  // esperado é a meta do dia.
  const soHoje = ini === hoje && fim === hoje;
  const ateEsperado = soHoje ? hoje : menor(fim, somarDias(hoje, -1));
  return ETAPAS.map((e) => {
    const metaExata = metaNoPeriodo(metas, e.valor, ini, fim, dias);
    const meta = Math.ceil(metaExata - 1e-9);
    const feito = feitoNoPeriodo(negs, interacoes, e.valor, ini, fim, ch);
    const esperado = meta ? metaNoPeriodo(metas, e.valor, ini, ateEsperado, dias) : null;
    const projecao = hoje > fim ? feito : dp.ateHoje ? (feito / dp.ateHoje) * dp.total : null;
    return { etapa: e.valor, rotulo: e.rotulo, unidade: e.valor === 'venda' ? 'placas' : 'negociações', meta, feito, esperado, projecao,
      situacao: meta && hoje >= ini ? situacao(feito, esperado) : null };
  });
}

// Conversões no período: das negociações que chegaram a uma etapa no período, quantas chegaram à seguinte
// (até o fim do período). Alvo = taxas de Ajustes. Gargalo = a passagem em que o real fica mais abaixo do alvo.
export const MIN_BASE = 3;
export function conversoes(negs, interacoes, ini, fim, metasMes) {
  const ch = chegadas(negs, interacoes);
  const alvo = taxasDe(metasMes);
  const linhas = PASSAGENS.map((p) => {
    let base = 0; let foram = 0;
    for (const n of negs) {
      const c = ch.get(n.id);
      if (!c?.[p.de] || c[p.de] < ini || c[p.de] > fim) continue;
      base++;
      if (c[p.para] && c[p.para] <= fim) foram++;
    }
    return { para: p.para, de: p.de, rotulo: p.rotulo, alvo: alvo[p.para], base, foram, real: base >= MIN_BASE ? foram / base : null };
  });
  let gargalo = null;
  for (const l of linhas) {
    if (l.real == null || l.real >= l.alvo) continue;
    const r = l.real / l.alvo;
    if (!gargalo || r < gargalo.razao) gargalo = { ...l, razao: r };
  }
  return { linhas, gargalo };
}

// Fontes de captação: negociações que entraram no período, por canal; quantas chegaram à cotação e quantas
// viraram venda. Retomadas ficam de fora (não são entrada nova).
export function fontes(negs, ini, fim) {
  const m = new Map();
  for (const n of negs) {
    const d = n.criado_em ? isoDoInstante(n.criado_em) : null;
    if (!d || d < ini || d > fim || n.origem === 'retomada') continue;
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

// Quadro geral do período: receita = adesões dos veículos vendidos (vendas ganhas no período); despesas = diário.
// Projeções: se bater a meta de placas e no ritmo atual (placas e despesas proporcionais aos dias úteis).
// Perspectiva: adesões das negociações abertas a partir do Diagnóstico (e quanto disso deve virar venda pelas taxas).
export function quadroGeral({ negs, diario, metas, padrao = ADESAO_PADRAO, ini, fim, hoje, dias }) {
  const dentro = (ts) => { const d = isoDoInstante(ts); return d >= ini && d <= fim; };
  const ganhas = negs.filter((n) => n.status === 'ganha' && n.encerrada_em && dentro(n.encerrada_em));
  const placas = ganhas.reduce((s, n) => s + totalVeiculos(n), 0);
  const receita = ganhas.reduce((s, n) => s + valorAdesao(n, padrao), 0);
  const mensalidades = ganhas.reduce((s, n) => s + (Number(n.valor_mensal) || 0), 0);
  const desp = despesasDoPeriodo(diario, ini, fim);
  const mediaPlaca = placas ? receita / placas : padrao;
  const dp = diasDoPeriodo(ini, fim, hoje, dias);
  const fracao = hoje > fim ? 1 : dp.total ? dp.ateHoje / dp.total : 0;
  const despesasProj = fracao ? desp.total / fracao : desp.total;
  const metaPlacas = metaNoPeriodo(metas, 'venda', ini, fim, dias);
  const projPlacas = hoje > fim ? placas : dp.ateHoje ? (placas / dp.ateHoje) * dp.total : null;
  const taxas = taxasDe(metasDoMes(metas, mesDe(fim)));
  // Cards agendados para meses à frente (ex.: retomadas) ainda não estão na mesa.
  const abertas = negs.filter((n) => n.status === 'aberta' && ordemEtapa(n.etapa) >= ordemEtapa('diagnostico') && !(n.mes > mesDe(hoje)));
  return {
    placas, vendas: ganhas.length, receita, mensalidades, despesas: desp.total, porTipo: desp.porTipo, resultado: receita - desp.total,
    mediaPlaca, despesasProj, fracao,
    seMeta: metaPlacas ? { placas: Math.ceil(metaPlacas - 1e-9), receita: Math.ceil(metaPlacas - 1e-9) * mediaPlaca,
      resultado: Math.ceil(metaPlacas - 1e-9) * mediaPlaca - despesasProj } : null,
    noRitmo: projPlacas != null ? { placas: projPlacas, receita: projPlacas * mediaPlaca, resultado: projPlacas * mediaPlaca - despesasProj } : null,
    perspectiva: {
      negociacoes: abertas.length, placas: abertas.reduce((s, n) => s + totalVeiculos(n), 0),
      valor: abertas.reduce((s, n) => s + valorAdesao(n, padrao), 0),
      ponderado: abertas.reduce((s, n) => s + valorAdesao(n, padrao) * chanceDeVenda(n.etapa, taxas), 0),
    },
  };
}

// Resumo do período, em texto, para você e os gestores: quem entrou (PF/PJ, canal), avanços, vendas, perdas,
// o que está na mesa e as despesas. `funil` e `d` são os mesmos números do painel (funilMetas e quadroGeral).
const NAO_CONTATO = ['adiada', 'apoio'];
const contar = (xs, chave) => {
  const m = new Map();
  for (const x of xs) { const k = chave(x); m.set(k, (m.get(k) || 0) + 1); }
  return [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])));
};
export function resumoDoPeriodo({ negs, interacoes, diario = [], padrao = ADESAO_PADRAO, ini, fim, funil, d }) {
  const dentro = (ts) => { if (!ts) return false; const x = isoDoInstante(ts); return x >= ini && x <= fim; };
  const captados = negs.filter((n) => n.origem !== 'retomada' && dentro(n.criado_em))
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em))); // mais recentes primeiro
  const ganhas = negs.filter((n) => n.status === 'ganha' && dentro(n.encerrada_em));
  const perdidas = negs.filter((n) => n.status === 'perdida' && dentro(n.encerrada_em));
  const etapasMeio = ['abordagem', 'diagnostico', 'cotacao', 'vistoria'];
  const desp = despesasDoPeriodo(diario, ini, fim);
  return {
    captados: captados.map((n) => ({ id: n.id, titulo: n.titulo, contexto: n.contexto || 'PF', origem: n.origem })),
    porContexto: contar(captados, (n) => n.contexto || 'PF'),
    porOrigem: contar(captados, (n) => rotuloOrigem(n.origem || 'outro')),
    avancos: (funil || []).filter((l) => etapasMeio.includes(l.etapa)).map((l) => ({ etapa: l.etapa, rotulo: l.rotulo, feito: l.feito })),
    contatos: interacoes.filter((i) => dentro(i.data) && !NAO_CONTATO.includes(i.resultado)).length,
    vendas: { negociacoes: ganhas.length, placas: ganhas.reduce((s, n) => s + totalVeiculos(n), 0),
      adesao: ganhas.reduce((s, n) => s + valorAdesao(n, padrao), 0), nomes: ganhas.map((n) => n.titulo) },
    perdidas: { total: perdidas.length, motivos: contar(perdidas, (n) => n.motivo_perda || 'sem motivo') },
    retomadas: negs.filter((n) => n.origem === 'retomada' && dentro(n.criado_em)).length,
    mesa: d?.perspectiva || null,
    despesas: { total: desp.total, porTipo: desp.porTipo },
    apoio: negs.filter((n) => n.apoio && n.status === 'aberta').map((n) => ({ id: n.id, titulo: n.titulo, etapa: n.etapa, apoio: n.apoio })),
  };
}

// Números (sem nomes, sem telefones) para a análise SWOT da IA: o foco é o DIA de hoje; o mês entra só como panorama.
export function fatosDoDia({ negs, interacoes, diario = [], metas = {}, padrao = ADESAO_PADRAO, hoje, dias }) {
  const r1 = (x) => (x == null ? null : Math.round(x * 100) / 100);
  const pct = (x) => (x == null ? null : Math.round(x * 100));
  const unidade = (e) => (e === 'venda' ? 'placas (veículos vendidos)' : 'negociações (cards), não placas');
  const funilDia = funilMetas({ negs, interacoes, metas, ini: hoje, fim: hoje, hoje, dias });
  const dDia = quadroGeral({ negs, diario, metas, padrao, ini: hoje, fim: hoje, hoje, dias });
  const r = resumoDoPeriodo({ negs, interacoes, diario, padrao, ini: hoje, fim: hoje, funil: funilDia, d: dDia });
  const mes = periodoDoMes(mesDe(hoje));
  const funilMes = funilMetas({ negs, interacoes, metas, ini: mes.ini, fim: mes.fim, hoje, dias });
  const dMes = quadroGeral({ negs, diario, metas, padrao, ini: mes.ini, fim: mes.fim, hoje, dias });
  const conv = conversoes(negs, interacoes, mes.ini, mes.fim, metasDoMes(metas, mes.ini));
  const obj = (pares) => Object.fromEntries(pares);
  return {
    hoje: {
      data: hoje, dia_util: ehDiaUtil(hoje, dias),
      etapas: funilDia.map((l) => ({ etapa: l.rotulo, unidade: unidade(l.etapa), meta_do_dia: r1(l.esperado), feito: l.feito })),
      contatos_registrados: r.contatos,
      captacoes_por_canal: obj(r.porOrigem),
      captacoes_por_tipo_de_cliente: obj(r.porContexto),
      vendas: { negociacoes: r.vendas.negociacoes, placas: r.vendas.placas, adesao_reais: Math.round(r.vendas.adesao) },
      perdidas: { total: r.perdidas.total, motivos: obj(r.perdidas.motivos) },
      retomadas_agendadas: r.retomadas,
      despesas_reais: Math.round(r.despesas.total),
      pedidos_de_apoio_abertos: r.apoio.length,
    },
    panorama_do_mes: {
      de: mes.ini, ate: mes.fim, dias_uteis_passados_pct: pct(dMes.fracao),
      etapas: funilMes.map((l) => ({ etapa: l.rotulo, unidade: unidade(l.etapa), meta: l.meta, feito: l.feito, esperado_ate_ontem: r1(l.esperado), projecao: r1(l.projecao) })),
      gargalo_conversao: conv.gargalo ? `${conv.gargalo.rotulo}: real ${pct(conv.gargalo.real)}% × alvo ${pct(conv.gargalo.alvo)}%` : null,
      resultado_reais: Math.round(dMes.resultado), resultado_projetado_no_ritmo_reais: dMes.noRitmo && Math.round(dMes.noRitmo.resultado),
      em_negociacao_reais: Math.round(dMes.perspectiva.valor),
    },
  };
}
