// Números do painel (o seu e o dos gestores). Mesma conta para os dois.
import { ETAPAS, ordemEtapa, totalVeiculos, rotuloOrigem } from './funil.js';
import { isoDoInstante, somarMeses } from './tempo.js';
import { inicioDaSemana, somarDias } from '../datas.js';

// Funil do mês: quantos cards do mês chegaram a cada etapa (acumulado) e a conversão entre etapas.
export function funilDoMes(negs, mes) {
  const doMes = negs.filter((n) => n.mes === mes);
  const linhas = ETAPAS.map((e) => {
    const chegaram = doMes.filter((n) => (e.valor === 'venda' ? n.status === 'ganha' : ordemEtapa(n.etapa) >= ordemEtapa(e.valor) || n.status === 'ganha'));
    const paradas = doMes.filter((n) => n.status === 'aberta' && n.etapa === e.valor).length;
    const perdidas = doMes.filter((n) => n.status === 'perdida' && n.etapa === e.valor).length;
    return { etapa: e.valor, rotulo: e.rotulo, chegaram: chegaram.length, veiculos: chegaram.reduce((s, n) => s + totalVeiculos(n), 0), paradas, perdidas };
  });
  linhas.forEach((l, i) => { l.taxa = i && linhas[i - 1].chegaram ? l.chegaram / linhas[i - 1].chegaram : null; });
  // Gargalo: a passagem com a menor taxa (com pelo menos 3 cards na etapa anterior).
  let gargalo = null;
  for (let i = 1; i < linhas.length; i++) {
    if (linhas[i - 1].chegaram >= 3 && linhas[i].taxa != null && (!gargalo || linhas[i].taxa < gargalo.taxa)) {
      gargalo = { de: linhas[i - 1].rotulo, para: linhas[i].rotulo, taxa: linhas[i].taxa };
    }
  }
  return { linhas, total: doMes.length, abertas: doMes.filter((n) => n.status === 'aberta').length,
    ganhas: doMes.filter((n) => n.status === 'ganha').length, perdidas: doMes.filter((n) => n.status === 'perdida').length, gargalo };
}

export function contar(lista, chave) {
  const m = {};
  for (const x of lista) { const k = chave(x) || '—'; m[k] = (m[k] || 0) + 1; }
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

export const motivosDePerda = (negs, mes) => contar(negs.filter((n) => n.mes === mes && n.status === 'perdida'), (n) => n.motivo_perda);

export function porOrigem(negs, mes) {
  const doMes = negs.filter((n) => n.mes === mes);
  const m = new Map();
  for (const n of doMes) {
    const k = rotuloOrigem(n.origem);
    const x = m.get(k) || { origem: k, cards: 0, ganhas: 0, veiculos: 0 };
    x.cards++;
    if (n.status === 'ganha') { x.ganhas++; x.veiculos += totalVeiculos(n); }
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.ganhas - a.ganhas || b.cards - a.cards);
}

export const NAO_CONTATO = ['adiada', 'apoio']; // remarcação e pedido de apoio não são contato

// Atividade num intervalo [ini, fim] (inclusive): cards criados (captações), abordagens alcançadas, interações.
export function atividade(negs, interacoes, ini, fim) {
  const dentro = (ts) => { const d = isoDoInstante(ts); return d >= ini && d <= fim; };
  const ints = interacoes.filter((i) => dentro(i.data) && !NAO_CONTATO.includes(i.resultado));
  return {
    captacoes: negs.filter((n) => dentro(n.criado_em)).length,
    abordagens: new Set(ints.filter((i) => i.etapa && ordemEtapa(i.etapa) >= ordemEtapa('abordagem')).map((i) => i.negociacao_id)).size,
    cotacoes: new Set(ints.filter((i) => i.etapa === 'cotacao' || i.tipo === 'cotacao').map((i) => i.negociacao_id)).size,
    interacoes: ints.length,
    vendas: negs.filter((n) => n.status === 'ganha' && n.encerrada_em && dentro(n.encerrada_em)).length,
  };
}

export function semanas(negs, interacoes, hoje, n = 8) {
  const ini = inicioDaSemana(hoje);
  const out = [];
  for (let k = n - 1; k >= 0; k--) {
    const a = somarDias(ini, -7 * k);
    out.push({ inicio: a, ...atividade(negs, interacoes, a, somarDias(a, 6)) });
  }
  return out;
}

export const DESPESAS = [
  { valor: 'combustivel', rotulo: 'Combustível', ico: '⛽' },
  { valor: 'pedagio', rotulo: 'Pedágio', ico: '🛣️' },
  { valor: 'alimentacao', rotulo: 'Alimentação', ico: '🍽️' },
  { valor: 'hospedagem', rotulo: 'Hospedagem', ico: '🏨' },
  { valor: 'outra_despesa', rotulo: 'Outra despesa', ico: '💸' },
  { valor: 'atividade', rotulo: 'Atividade (não é venda)', ico: '📝' },
];
export const despesa = (v) => DESPESAS.find((d) => d.valor === v) || DESPESAS[4];

export function despesasDoPeriodo(diario, ini, fim) {
  const xs = diario.filter((d) => d.tipo !== 'atividade' && d.data >= ini && d.data <= fim);
  const total = xs.reduce((s, d) => s + Number(d.valor || 0), 0);
  const porTipo = contarValores(xs);
  return { total, porTipo, itens: xs };
}
function contarValores(xs) {
  const m = {};
  for (const d of xs) m[d.tipo] = (m[d.tipo] || 0) + Number(d.valor || 0);
  return Object.entries(m).sort((a, b) => b[1] - a[1]);
}

export const fimDoMes = (mes) => somarDias(somarMeses(mes, 1), -1);
export const reais = (v) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }));
