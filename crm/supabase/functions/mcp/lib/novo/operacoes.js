// Operações de gravação do CRM novo. Cada função devolve a lista de ops {tabela, linha} que o app põe na fila
// (upsert por id gerado aqui: reenviar nunca duplica). Nada é apagado.
import { maisLonge, totalVeiculos } from './funil.js';
import { mesDe, primeiroDiaUtil, somarMeses } from './tempo.js';
import { hojeISO } from '../datas.js';

export const novoId = () => (globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 3) | 8).toString(16); }));

const limpo = (s) => (s == null ? null : String(s).trim() || null);

// Próximo passo escolhido na tela → campos do card. quando: {data, hora} ou {mes} (= dia 1º útil, sem hora).
export function proximoDe(p, dias) {
  if (!p || (!p.data && !p.mes)) return { proximo_tipo: null, proximo_data: null, proximo_hora: null };
  if (p.mes) return { proximo_tipo: p.tipo || 'retorno_presencial', proximo_data: primeiroDiaUtil(p.mes, dias), proximo_hora: null };
  return { proximo_tipo: p.tipo || 'retorno_presencial', proximo_data: p.data, proximo_hora: p.hora || null };
}

// Card aberto com próximo passo num mês à frente vai para o quadro daquele mês ("levar adiante").
const mesDoCard = (atual, proximoData) => (proximoData && mesDe(proximoData) > atual ? mesDe(proximoData) : atual);

// Nova negociação (com pessoa/empresa novas, se vierem sem id).
export function opsNovaNegociacao({ pessoa, empresa, neg, interacao, proximo, dias, agora = new Date() }) {
  const ops = [];
  let empresaId = empresa?.id || null;
  if (empresa && !empresa.id && limpo(empresa.nome)) {
    empresaId = novoId();
    ops.push({ tabela: 'empresas', linha: { id: empresaId, nome: limpo(empresa.nome), cidade: limpo(empresa.cidade), situacao: empresa.situacao || {} } });
  }
  const pessoaIds = [];
  if (pessoa?.id) pessoaIds.push(pessoa.id);
  else if (pessoa && limpo(pessoa.nome)) {
    const id = novoId();
    pessoaIds.push(id);
    ops.push({ tabela: 'pessoas', linha: { id, nome: limpo(pessoa.nome), whatsapp: limpo(pessoa.whatsapp), empresa_id: empresaId, papel: limpo(pessoa.papel) } });
  }
  const id = neg.id || novoId();
  const etapa = neg.etapa || 'captacao';
  const prox = proximoDe(proximo, dias);
  const hoje = hojeISO(agora);
  const titulo = limpo(neg.titulo) || limpo(empresa?.nome) || limpo(pessoa?.nome) || 'Sem nome';
  const linha = {
    id, titulo, empresa_id: empresaId, pessoa_ids: pessoaIds,
    contexto: neg.contexto || (empresaId ? 'PJ' : 'PF'), origem: neg.origem || 'pap', indicado_por: limpo(neg.indicado_por),
    acao_id: neg.acao_id || null, veio_de: neg.veio_de || null, retomada_de: neg.retomada_de || null,
    resumo_anterior: neg.resumo_anterior || null,
    etapa, status: 'aberta', mes: mesDoCard(neg.mes || mesDe(hoje), prox.proximo_data),
    veiculos: neg.veiculos || [], cotacoes: neg.cotacoes || [], valor_mensal: neg.valor_mensal ?? null,
    ...prox, criado_em: agora.toISOString(),
  };
  ops.push({ tabela: 'negociacoes', linha });
  if (interacao !== false) {
    ops.push({ tabela: 'interacoes', linha: { id: novoId(), negociacao_id: id, data: (interacao?.data || agora).toISOString(), tipo: interacao?.tipo || null,
      etapa, resultado: 'criada', anotacao: limpo(interacao?.anotacao), anotacao_bruta: limpo(interacao?.bruta), privada: Boolean(interacao?.privada) } });
  }
  return ops;
}

// Registrar uma conversa: até onde chegou (nunca volta), anotação e próximo passo.
export function opsInteracao(neg, { tipo, etapa, anotacao, bruta, privada, proximo, dias, quando = null, agora = new Date() }) {
  const nova = maisLonge(neg.etapa, etapa || neg.etapa);
  const prox = proximoDe(proximo, dias);
  return [
    { tabela: 'negociacoes', linha: { ...neg, etapa: nova, ...prox, mes: mesDoCard(neg.mes, prox.proximo_data) } },
    { tabela: 'interacoes', linha: { id: novoId(), negociacao_id: neg.id, data: (quando || agora).toISOString(), tipo: tipo || null, etapa: nova,
      resultado: nova !== neg.etapa ? 'avancou' : 'sem_avanco', anotacao: limpo(anotacao), anotacao_bruta: limpo(bruta), privada: Boolean(privada) } },
  ];
}

// Remarcar: nada aconteceu (a etapa não muda). O motivo, se escrito, fica no histórico como "Remarcado" e não conta
// como contato.
export function opsRemarcar(neg, proximo, dias, { motivo, bruta, privada, agora = new Date() } = {}) {
  const prox = proximoDe(proximo, dias);
  const ops = [{ tabela: 'negociacoes', linha: { ...neg, ...prox, mes: mesDoCard(neg.mes, prox.proximo_data) } }];
  if (limpo(motivo)) {
    ops.push({ tabela: 'interacoes', linha: { id: novoId(), negociacao_id: neg.id, data: agora.toISOString(), tipo: neg.proximo_tipo || null,
      etapa: neg.etapa, resultado: 'adiada', anotacao: limpo(motivo), anotacao_bruta: limpo(bruta), privada: Boolean(privada) } });
  }
  return ops;
}

// Venda concretizada.
export function opsGanhou(neg, { veiculos, valor_mensal, anotacao, bruta, agora = new Date() } = {}) {
  const linha = { ...neg, status: 'ganha', etapa: 'venda', encerrada_em: agora.toISOString(), proximo_tipo: null, proximo_data: null, proximo_hora: null };
  if (veiculos) linha.veiculos = veiculos;
  if (valor_mensal !== undefined) linha.valor_mensal = valor_mensal;
  return [
    { tabela: 'negociacoes', linha },
    { tabela: 'interacoes', linha: { id: novoId(), negociacao_id: neg.id, data: agora.toISOString(), etapa: 'venda', resultado: 'ganha', anotacao: limpo(anotacao), anotacao_bruta: limpo(bruta) } },
  ];
}

// Negociação perdida (o lead não morre): opcionalmente já cria a retomada no mês escolhido, na mesma etapa,
// com o resumo da negociação anterior.
export function opsPerdeu(neg, { motivo, anotacao, bruta, retomada, resumo, dias, agora = new Date() }) {
  const ops = [
    { tabela: 'negociacoes', linha: { ...neg, status: 'perdida', motivo_perda: limpo(motivo) || 'Sem motivo', encerrada_em: agora.toISOString(),
      proximo_tipo: null, proximo_data: null, proximo_hora: null } },
    { tabela: 'interacoes', linha: { id: novoId(), negociacao_id: neg.id, data: agora.toISOString(), etapa: neg.etapa, resultado: 'perdida',
      anotacao: [limpo(motivo), limpo(anotacao)].filter(Boolean).join(' · ') || null, anotacao_bruta: limpo(bruta) } },
  ];
  if (retomada?.mes) {
    const id = novoId();
    ops.push({ tabela: 'negociacoes', linha: {
      id, titulo: neg.titulo, empresa_id: neg.empresa_id || null, pessoa_ids: neg.pessoa_ids || [], contexto: neg.contexto,
      origem: 'retomada', indicado_por: null, acao_id: null, veio_de: null, retomada_de: neg.id, resumo_anterior: resumo || null,
      etapa: neg.etapa, status: 'aberta', mes: mesDe(retomada.mes), veiculos: (neg.veiculos || []).map((v) => ({ ...v, id: novoId() })),
      cotacoes: (neg.cotacoes || []).map((c) => ({ ...c, referencia: true })), valor_mensal: neg.valor_mensal ?? null,
      ...proximoDe({ mes: retomada.mes, tipo: retomada.tipo || (neg.empresa_id ? 'retorno_presencial' : 'ligacao') }, dias),
      criado_em: agora.toISOString() } });
    ops.push({ tabela: 'interacoes', linha: { id: novoId(), negociacao_id: id, data: agora.toISOString(), etapa: neg.etapa, resultado: 'criada',
      anotacao: `Retomada da negociação perdida (${limpo(motivo) || 'sem motivo'}).` } });
  }
  return ops;
}

// Levar o card para o mês seguinte (ou outro), mantendo-o aberto; o próximo passo vai para o dia 1º útil.
export function opsLevarAdiante(neg, mesAlvo, dias) {
  const mes = mesDe(mesAlvo || somarMeses(neg.mes, 1));
  const linha = { ...neg, mes };
  if (!neg.proximo_data || mesDe(neg.proximo_data) < mes) Object.assign(linha, proximoDe({ mes, tipo: neg.proximo_tipo }, dias));
  return [{ tabela: 'negociacoes', linha }];
}

// Reabrir uma negociação encerrada por engano.
export const opsReabrir = (neg) => [{ tabela: 'negociacoes', linha: { ...neg, status: 'aberta', encerrada_em: null, motivo_perda: null } }];

export const opsApoio = (neg, texto, agora = new Date()) => [
  { tabela: 'negociacoes', linha: { ...neg, apoio: limpo(texto) } },
  { tabela: 'interacoes', linha: { id: novoId(), negociacao_id: neg.id, data: agora.toISOString(), etapa: neg.etapa, resultado: 'apoio',
    anotacao: limpo(texto) ? `Pediu apoio ao gestor: ${limpo(texto)}` : 'Pedido de apoio resolvido.' } },
];

export const opsEditar = (neg, campos) => [{ tabela: 'negociacoes', linha: { ...neg, ...campos } }];

// Resumo simples (sem IA) da negociação, para a retomada: quem, situação, cotação, histórico e por que não fechou.
export function resumoSimples(neg, { interacoes = [], pessoas = [], empresa = null, motivo = null }) {
  const linhas = [];
  const quem = pessoas.map((p) => [p.nome, p.papel].filter(Boolean).join(' (') + (p.papel ? ')' : '')).join(', ');
  linhas.push(`Negociação: ${neg.titulo}${quem ? ` · com ${quem}` : ''}.`);
  const sit = empresa?.situacao || {};
  const s = [sit.veiculos != null ? `${sit.veiculos}${sit.veiculos_mais ? '+' : ''} veículos` : null,
    sit.segurados != null ? `${sit.segurados} com seguro` : null, sit.seguradora ? `seguradora ${sit.seguradora}` : null,
    sit.vencimento ? `vencimento ${String(sit.vencimento).slice(0, 7).split('-').reverse().join('/')}` : null].filter(Boolean);
  if (s.length) linhas.push(`Situação: ${s.join(', ')}.`);
  const nv = totalVeiculos(neg);
  if (nv) linhas.push(`Veículos negociados: ${(neg.veiculos || []).map((v) => `${v.descricao || 'veículo'}${Number(v.qtd) > 1 ? ` (${v.qtd})` : ''}`).join(', ')}.`);
  const c = (neg.cotacoes || []).at(-1);
  if (c) linhas.push(`Cotação: ${[c.plano, c.mensalidade != null ? `R$ ${Number(c.mensalidade).toFixed(2).replace('.', ',')}/mês` : null, c.criada_em ? `de ${String(c.criada_em).slice(0, 10).split('-').reverse().join('/')}` : null].filter(Boolean).join(' · ')}.`);
  const hist = [...interacoes].sort((a, b) => String(a.data).localeCompare(String(b.data))).filter((i) => i.anotacao);
  if (hist.length) {
    linhas.push('Histórico:');
    for (const i of hist.slice(-8)) linhas.push(`• ${String(i.data).slice(0, 10).split('-').reverse().join('/')}: ${i.anotacao}`);
  }
  if (motivo) linhas.push(`Não fechou: ${motivo}.`);
  return linhas.join('\n');
}

// Editar uma anotação já registrada. A primeira versão (transcrição do áudio) fica guardada em anotacao_bruta.
export function opsEditarAnotacao(i, { anotacao, privada, agora = new Date() }) {
  const nova = limpo(anotacao);
  const original = i.anotacao_bruta ?? (nova !== (i.anotacao ?? null) ? i.anotacao ?? null : null);
  return [{ tabela: 'interacoes', linha: { ...i, anotacao: nova, anotacao_bruta: original, privada: privada ?? i.privada, editada_em: agora.toISOString() } }];
}

// Data/hora do contato escolhida na tela → instante. Sem hora: agora (se for hoje) ou meio-dia do dia escolhido.
// Nunca no futuro.
export function momentoDoContato(dia, hora, agora = new Date()) {
  const hoje = hojeISO(agora);
  if (!dia || dia > hoje) return agora;
  const [a, m, d] = dia.split('-').map(Number);
  if (hora) {
    const [h, mi] = hora.split(':').map(Number);
    const t = new Date(a, m - 1, d, h, mi, 0, 0);
    return t > agora ? agora : t;
  }
  return dia === hoje ? agora : new Date(a, m - 1, d, 12, 0, 0, 0);
}
