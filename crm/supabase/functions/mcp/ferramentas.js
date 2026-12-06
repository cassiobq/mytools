// Ações do conector "Micro CRM" (tools MCP), sobre as tabelas do CRM (/new): o card é a negociação.
// Reaproveitam a lógica testada do app (lib/novo, copiada em ./lib por scripts/copiar-lib-mcp.mjs).
// Regras: só diz "salvo" depois que o banco confirmou; nada é apagado; nunca sugere como vender.
import { ETAPAS, TIPOS, ORIGENS, CONTEXTOS, MOTIVOS_PERDA, rotuloEtapa, rotuloOrigem, tipo as tipoDe, totalVeiculos, ultimaCotacao, ordemEtapa } from './lib/novo/funil.js';
import { opsNovaNegociacao, opsInteracao, opsRemarcar, opsGanhou, opsPerdeu, resumoSimples, momentoDoContato, novoId } from './lib/novo/operacoes.js';
import { doDia, atrasadas, semProximo, blocosDe, compromissoDe } from './lib/novo/agenda.js';
import { mesDe, isoDoInstante } from './lib/novo/tempo.js';
import { funilMetas, quadroGeral, resumoDoPeriodo, adesaoPadrao, periodoDoMes } from './lib/novo/dashboard.js';
import { hojeISO, somarDias, deISO } from './lib/datas.js';
import { carregar, montar, gravar, idsEstaveis } from './dados.js';
import { entrar, textoBrasilia } from './fuso.js';
import { parecido, normalizar } from './nomes.js';

export const LINK_APP = 'https://micro-crm-virid.vercel.app/new/';

// ---------- utilidades ----------
class Falha extends Error {}
const RE = { data: /^\d{4}-\d{2}-\d{2}$/, hora: /^([01]\d|2[0-3]):[0-5]\d$/, mes: /^\d{4}-(0[1-9]|1[0-2])$/ };
const vazio = (v) => v == null || (typeof v === 'string' && !v.trim());
const limpo = (v) => (vazio(v) ? null : String(v).trim());
function conferir(args, campo, t) {
  const v = args[campo];
  if (vazio(v)) return;
  const ok = t === 'data' ? RE.data.test(v) && !Number.isNaN(deISO(v).getTime()) : t === 'hora' ? RE.hora.test(v) : RE.mes.test(v);
  const exemplo = { data: 'AAAA-MM-DD', hora: 'HH:MM (24h)', mes: 'AAAA-MM' }[t];
  if (!ok) throw new Falha(`"${campo}" deve estar no formato ${exemplo}; veio "${v}".`);
}
const umDe = (args, campo, valores) => {
  if (vazio(args[campo])) return;
  if (!valores.includes(args[campo])) throw new Falha(`"${campo}" deve ser um de: ${valores.join(', ')}.`);
};
const VALORES_ETAPA = ETAPAS.map((e) => e.valor);
const VALORES_TIPO = TIPOS.map((t) => t.valor);
const VALORES_ORIGEM = ORIGENS.map((o) => o.valor).filter((v) => v !== 'retomada');

function contexto(ctx, d) {
  const agora = entrar(ctx.agora || new Date());
  return { agora, hoje: hojeISO(agora), dias: blocosDe(d.config).dias, padrao: adesaoPadrao(d.config?.metas) };
}

const nomesPessoas = (d, n) => (n.pessoa_ids || []).map((id) => d.pessoasPorId.get(id)).filter(Boolean);
const hora5 = (h) => (h ? String(h).slice(0, 5) : null);

// Linha curta de uma negociação (listas).
function resumo(d, n) {
  const empresa = d.empresasPorId.get(n.empresa_id);
  return {
    negociacao_id: n.id, titulo: n.titulo, contexto: n.contexto, empresa: empresa?.nome || null,
    pessoas: nomesPessoas(d, n).map((p) => p.nome), etapa: rotuloEtapa(n.etapa), status: n.status,
    mes_do_quadro: String(n.mes).slice(0, 7), veiculos: totalVeiculos(n),
    proximo: n.proximo_data ? { tipo: tipoDe(n.proximo_tipo).rotulo, data: n.proximo_data, hora: hora5(n.proximo_hora) } : null,
    motivo_perda: n.status === 'perdida' ? n.motivo_perda : undefined,
  };
}

const acharNeg = (d, id) => {
  if (vazio(id)) throw new Falha('Informe o negociacao_id (use buscar para achar).');
  const n = d.negociacoes.find((x) => x.id === id);
  if (!n) throw new Falha(`Negociação ${id} não encontrada.`);
  return n;
};
const aberta = (n) => { if (n.status !== 'aberta') throw new Falha(`A negociação "${n.titulo}" já está encerrada (${n.status}). Reabra pelo app se precisar.`); };

// Próximo passo vindo do Claude → formato do app ({tipo, data, hora} ou {tipo, mes}).
function proximoDosArgs(args) {
  conferir(args, 'proximo_data', 'data'); conferir(args, 'proximo_hora', 'hora'); conferir(args, 'proximo_mes', 'mes');
  umDe(args, 'proximo_tipo', VALORES_TIPO);
  if (!vazio(args.proximo_mes)) return { tipo: args.proximo_tipo || null, mes: `${args.proximo_mes}-01` };
  if (!vazio(args.proximo_data)) return { tipo: args.proximo_tipo || null, data: args.proximo_data, hora: args.proximo_hora || null };
  return null;
}

// Grava com ids estáveis (Regra nº 1). Devolve as ops como ficaram.
async function executar(ctx, d, ops, idOperacao) {
  const id = idOperacao || crypto.randomUUID();
  const existentes = new Set(['negociacoes', 'interacoes', 'pessoas', 'empresas', 'acoes'].flatMap((t) => d[t].map((x) => x.id)));
  const estaveis = await idsEstaveis(ops, id, existentes);
  let r;
  try { r = await gravar(ctx.sb, estaveis); } catch (e) { r = { salvo: false, erro: e?.message || String(e), gravadas: '?', de: estaveis.length }; }
  if (!r.salvo) {
    throw new Falha(`NÃO SALVO: ${r.erro} (${r.gravadas} de ${r.de} partes gravadas). `
      + `Para completar sem duplicar, chame de novo exatamente com os mesmos dados e id_operacao="${id}".`);
  }
  return estaveis;
}
// Os dados depois da gravação (sem reler o banco).
function aplicar(d, ops) {
  const t = Object.fromEntries(['negociacoes', 'interacoes', 'pessoas', 'empresas', 'acoes', 'diario', 'config_new'].map((k) => [k, new Map(d[k].map((x) => [x.id, x]))]));
  for (const { tabela, linha } of ops) t[tabela].set(linha.id, { ...(t[tabela].get(linha.id) || {}), ...linha });
  return montar(Object.fromEntries(Object.entries(t).map(([k, m]) => [k, [...m.values()]])));
}

// Compromisso com hora marcada → o que criar no Google Agenda (o app oferece o mesmo botão).
function googleAgenda(d, n) {
  const c = compromissoDe(n, nomesPessoas(d, n));
  if (!c) return null;
  return { titulo: c.titulo, inicio: textoBrasilia(c.inicio), fim: textoBrasilia(c.fim), local: c.local || null,
    descricao: [c.detalhes, LINK_APP].filter(Boolean).join('\n') };
}

async function responder(ctx, d, ops, idOperacao, negId, extra = {}) {
  const estaveis = await executar(ctx, d, ops, idOperacao);
  const depois = aplicar(d, estaveis);
  const idFinal = estaveis.find((o) => o.tabela === 'negociacoes' && (o.linha.id === negId || !negId))?.linha.id || negId;
  const n = depois.negociacoes.find((x) => x.id === idFinal);
  const ag = n && n.status === 'aberta' ? googleAgenda(depois, n) : null;
  return { salvo: true, ...extra, negociacao: n ? resumo(depois, n) : null, ...(ag ? { google_agenda: { acao: 'criar', evento: ag } } : {}) };
}

// ---------- ações de leitura ----------
async function agenda(args, ctx) {
  conferir(args, 'inicio', 'data'); conferir(args, 'fim', 'data');
  const d = await carregar(ctx.sb);
  const c = contexto(ctx, d);
  const ini = args.inicio || c.hoje;
  const fim = args.fim || ini;
  if (fim < ini) throw new Falha('"fim" precisa ser depois de "inicio".');
  if ((deISO(fim) - deISO(ini)) / 86400000 > 31) throw new Falha('Peça no máximo 31 dias de cada vez.');
  const r = (n) => resumo(d, n);
  const diasLista = [];
  for (let dia = ini; dia <= fim; dia = somarDias(dia, 1)) {
    const x = doDia(d.negociacoes, dia);
    if (x.compromissos.length || x.presencial.length || x.escritorio.length) {
      diasLista.push({ dia, compromissos_com_hora: x.compromissos.map(r), bloco_presencial_manha: x.presencial.map(r), bloco_escritorio_tarde: x.escritorio.map(r) });
    }
  }
  return {
    hoje: c.hoje,
    atrasadas: ini <= c.hoje ? atrasadas(d.negociacoes, c.hoje).map(r) : [],
    sem_proximo_passo: semProximo(d.negociacoes).map(r),
    dias: diasLista,
    link: LINK_APP,
  };
}

function textoDe(d, n) {
  const empresa = d.empresasPorId.get(n.empresa_id);
  return [n.titulo, empresa?.nome, ...nomesPessoas(d, n).map((p) => p.nome)].filter(Boolean);
}
const bate = (texto, alvos) => {
  const q = normalizar(texto);
  return alvos.some((a) => parecido(texto, a) || (q.length >= 3 && normalizar(a).includes(q)));
};

async function buscar(args, ctx) {
  conferir(args, 'mes', 'mes');
  umDe(args, 'etapa', VALORES_ETAPA); umDe(args, 'status', ['aberta', 'ganha', 'perdida']);
  const d = await carregar(ctx.sb);
  const limite = Math.min(Math.max(Number(args.limite) || 20, 1), 50);
  const lista = d.negociacoes
    .filter((n) => vazio(args.texto) || bate(args.texto, textoDe(d, n)))
    .filter((n) => vazio(args.mes) || String(n.mes).slice(0, 7) === args.mes)
    .filter((n) => vazio(args.etapa) || n.etapa === args.etapa)
    .filter((n) => vazio(args.status) || n.status === args.status)
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
  return { total: lista.length, negociacoes: lista.slice(0, limite).map((n) => resumo(d, n)) };
}

async function ficha(args, ctx) {
  const d = await carregar(ctx.sb);
  let n;
  if (!vazio(args.negociacao_id)) n = acharNeg(d, args.negociacao_id);
  else if (!vazio(args.nome)) {
    const xs = d.negociacoes.filter((x) => bate(args.nome, textoDe(d, x)))
      .sort((a, b) => (a.status === 'aberta' ? 0 : 1) - (b.status === 'aberta' ? 0 : 1) || String(b.criado_em).localeCompare(String(a.criado_em)));
    if (!xs.length) throw new Falha(`Nenhuma negociação com o nome "${args.nome}".`);
    if (xs.length > 1) return { escolha: 'Há mais de uma; pergunte qual e chame de novo com o negociacao_id.', opcoes: xs.slice(0, 10).map((x) => resumo(d, x)) };
    [n] = xs;
  } else throw new Falha('Informe negociacao_id ou nome.');
  const empresa = d.empresasPorId.get(n.empresa_id);
  const cot = ultimaCotacao(n);
  return {
    ...resumo(d, n),
    origem: rotuloOrigem(n.origem), indicado_por: n.indicado_por || null, criada_em: isoDoInstante(n.criado_em),
    empresa: empresa ? { id: empresa.id, nome: empresa.nome, cidade: empresa.cidade, situacao: empresa.situacao || {} } : null,
    pessoas: nomesPessoas(d, n).map((p) => ({ id: p.id, nome: p.nome, whatsapp: p.whatsapp || null, papel: p.papel || null })),
    veiculos: (n.veiculos || []).map((v) => ({ descricao: v.descricao || null, qtd: Number(v.qtd) > 0 ? Number(v.qtd) : 1, uso: v.tipo === 'empresa' ? 'trabalho' : 'pessoal', adesao: v.adesao ?? null })),
    ultima_cotacao: cot ? { plano: cot.plano || null, mensalidade: cot.mensalidade ?? null, data: cot.criada_em ? String(cot.criada_em).slice(0, 10) : null } : null,
    resumo_anterior: n.resumo_anterior || null, apoio: n.apoio || null,
    historico: d.interacoesDe(n.id).map((i) => ({ dia: isoDoInstante(i.data), tipo: i.tipo ? tipoDe(i.tipo).rotulo : null, etapa: rotuloEtapa(i.etapa),
      resultado: i.resultado, anotacao: i.anotacao || null, so_para_mim: Boolean(i.privada) })),
    link: LINK_APP,
  };
}

async function numeros(args, ctx) {
  conferir(args, 'inicio', 'data'); conferir(args, 'fim', 'data'); conferir(args, 'mes', 'mes');
  const d = await carregar(ctx.sb);
  const c = contexto(ctx, d);
  const p = !vazio(args.inicio) ? { ini: args.inicio, fim: args.fim || args.inicio } : periodoDoMes(args.mes ? `${args.mes}-01` : mesDe(c.hoje));
  if (p.fim < p.ini) throw new Falha('"fim" precisa ser depois de "inicio".');
  const metas = d.config?.metas || {};
  const base = { negs: d.negociacoes, interacoes: d.interacoes, metas, ini: p.ini, fim: p.fim, hoje: c.hoje, dias: c.dias };
  const funil = funilMetas(base);
  const q = quadroGeral({ ...base, diario: d.diario, padrao: c.padrao });
  const r = resumoDoPeriodo({ negs: d.negociacoes, interacoes: d.interacoes, diario: d.diario, padrao: c.padrao, ini: p.ini, fim: p.fim, funil, d: q });
  return {
    periodo: { de: p.ini, ate: p.fim },
    funil: funil.map((l) => ({ etapa: l.rotulo, unidade: l.unidade, meta: l.meta, feito: l.feito,
      esperado_ate_agora: l.esperado == null ? null : Math.round(l.esperado * 10) / 10, projecao: l.projecao == null ? null : Math.round(l.projecao) })),
    captados: r.captados.length, por_tipo_de_cliente: r.porContexto, por_canal: r.porOrigem, contatos: r.contatos,
    vendas: r.vendas, perdidas: r.perdidas, retomadas_criadas: r.retomadas, despesas: r.despesas,
    pedidos_de_apoio: r.apoio.map((a) => a.titulo),
  };
}

// ---------- ações de gravação ----------
const VEICULO = (v, padrao) => {
  const qtd = Number.isInteger(v?.qtd) && v.qtd > 0 ? v.qtd : 1;
  if (v?.uso && !['trabalho', 'pessoal'].includes(v.uso)) throw new Falha('"uso" do veículo deve ser trabalho ou pessoal.');
  return { id: novoId(), descricao: limpo(v?.descricao) || '', qtd, tipo: v?.uso === 'trabalho' ? 'empresa' : 'pessoal', adesao: Number(v?.adesao) > 0 ? Number(v.adesao) : padrao };
};

async function novaNegociacao(args, ctx) {
  umDe(args, 'contexto', CONTEXTOS.map((x) => x.valor)); umDe(args, 'origem', VALORES_ORIGEM); umDe(args, 'etapa', VALORES_ETAPA);
  conferir(args, 'contato_data', 'data'); conferir(args, 'contato_hora', 'hora');
  const d = await carregar(ctx.sb);
  const c = contexto(ctx, d);
  const pessoaExistente = !vazio(args.pessoa_id) ? d.pessoasPorId.get(args.pessoa_id) : null;
  const empresaExistente = !vazio(args.empresa_id) ? d.empresasPorId.get(args.empresa_id) : null;
  if (!vazio(args.pessoa_id) && !pessoaExistente) throw new Falha(`Pessoa ${args.pessoa_id} não encontrada.`);
  if (!vazio(args.empresa_id) && !empresaExistente) throw new Falha(`Empresa ${args.empresa_id} não encontrada.`);
  const falta = [];
  if (!pessoaExistente && !empresaExistente && vazio(args.pessoa_nome) && vazio(args.empresa_nome)) falta.push('pessoa_nome ou empresa_nome');
  const proximo = proximoDosArgs(args);
  if (!proximo) falta.push('próximo passo (proximo_data ou proximo_mes, e proximo_tipo)');
  if (falta.length) return { salvo: false, falta };

  // Antes de criar pessoa/empresa nova: nomes parecidos já cadastrados (o usuário confirma se é outra).
  if (!args.mesmo_assim_nova) {
    const ps = !pessoaExistente && !vazio(args.pessoa_nome) ? d.pessoas.filter((p) => parecido(args.pessoa_nome, p.nome)) : [];
    const es = !empresaExistente && !vazio(args.empresa_nome) ? d.empresas.filter((e) => parecido(args.empresa_nome, e.nome)) : [];
    if (ps.length || es.length) {
      const negsDe = (f) => d.negociacoes.filter(f).slice(0, 5).map((n) => resumo(d, n));
      return {
        salvo: false,
        parecidos: {
          pessoas: ps.slice(0, 5).map((p) => ({ pessoa_id: p.id, nome: p.nome, whatsapp: p.whatsapp || null, negociacoes: negsDe((n) => (n.pessoa_ids || []).includes(p.id)) })),
          empresas: es.slice(0, 5).map((e) => ({ empresa_id: e.id, nome: e.nome, cidade: e.cidade, negociacoes: negsDe((n) => n.empresa_id === e.id) })),
        },
        proximo: 'Pergunte ao usuário: se for a mesma, chame de novo com pessoa_id/empresa_id; se for outra, com mesmo_assim_nova: true.',
      };
    }
  }

  const origem = args.origem || 'pap';
  const empresa = empresaExistente || (!vazio(args.empresa_nome) ? { nome: args.empresa_nome, cidade: limpo(args.empresa_cidade) || d.acaoAtiva?.cidade || null } : null);
  const pessoa = pessoaExistente || (!vazio(args.pessoa_nome) ? { nome: args.pessoa_nome, whatsapp: limpo(args.pessoa_whatsapp), papel: limpo(args.pessoa_papel) } : null);
  const ops = opsNovaNegociacao({
    pessoa, empresa,
    neg: { titulo: limpo(args.titulo), contexto: args.contexto || (empresa ? 'PJ' : 'PF'), origem, indicado_por: origem === 'indicacao' ? limpo(args.indicado_por) : null,
      etapa: args.etapa || 'abordagem', veiculos: (args.veiculos || []).map((v) => VEICULO(v, c.padrao)),
      acao_id: origem === 'pap' ? d.acaoAtiva?.id || null : null },
    interacao: { anotacao: limpo(args.anotacao), privada: Boolean(args.so_para_mim), tipo: origem === 'pap' ? 'pap' : null,
      data: momentoDoContato(args.contato_data || null, args.contato_hora || null, c.agora) },
    proximo, dias: c.dias, agora: c.agora,
  });
  // A pessoa nova fica ligada à empresa (nova ou existente), como no app.
  const empId = ops.find((o) => o.tabela === 'negociacoes').linha.empresa_id;
  for (const o of ops) if (o.tabela === 'pessoas' && !o.linha.empresa_id) o.linha.empresa_id = empId;
  return responder(ctx, d, ops, args.id_operacao, null);
}

async function registrarContato(args, ctx) {
  umDe(args, 'tipo', VALORES_TIPO); umDe(args, 'ate_onde', VALORES_ETAPA);
  conferir(args, 'contato_data', 'data'); conferir(args, 'contato_hora', 'hora');
  const d = await carregar(ctx.sb);
  const c = contexto(ctx, d);
  const n = acharNeg(d, args.negociacao_id);
  aberta(n);
  if (args.ate_onde === 'venda') throw new Falha('Venda concretizada: use marcar_venda.');
  const proximo = proximoDosArgs(args);
  if (!proximo) return { salvo: false, falta: ['próximo passo (proximo_data ou proximo_mes, e proximo_tipo)'] };
  const ops = opsInteracao(n, { tipo: args.tipo || null, etapa: args.ate_onde || n.etapa, anotacao: limpo(args.anotacao), privada: Boolean(args.so_para_mim),
    proximo, dias: c.dias, quando: momentoDoContato(args.contato_data || null, args.contato_hora || null, c.agora), agora: c.agora });
  const voltou = args.ate_onde && ordemEtapa(args.ate_onde) < ordemEtapa(n.etapa);
  return responder(ctx, d, ops, args.id_operacao, n.id, voltou ? { aviso: `A etapa não volta: o card continua em ${rotuloEtapa(n.etapa)}.` } : {});
}

async function remarcar(args, ctx) {
  const d = await carregar(ctx.sb);
  const c = contexto(ctx, d);
  const n = acharNeg(d, args.negociacao_id);
  aberta(n);
  const proximo = proximoDosArgs(args);
  if (!proximo) return { salvo: false, falta: ['nova data (proximo_data ou proximo_mes)'] };
  const ops = opsRemarcar(n, { ...proximo, tipo: proximo.tipo || n.proximo_tipo }, c.dias, { motivo: limpo(args.motivo), agora: c.agora });
  return responder(ctx, d, ops, args.id_operacao, n.id);
}

async function marcarVenda(args, ctx) {
  const d = await carregar(ctx.sb);
  const c = contexto(ctx, d);
  const n = acharNeg(d, args.negociacao_id);
  aberta(n);
  if (args.valor_mensal != null && !(Number(args.valor_mensal) >= 0)) throw new Falha('"valor_mensal" deve ser um número.');
  const ops = opsGanhou(n, { anotacao: limpo(args.anotacao), valor_mensal: args.valor_mensal == null ? undefined : Number(args.valor_mensal), agora: c.agora });
  return responder(ctx, d, ops, args.id_operacao, n.id);
}

async function marcarPerda(args, ctx) {
  conferir(args, 'retomada_mes', 'mes');
  const d = await carregar(ctx.sb);
  const c = contexto(ctx, d);
  const n = acharNeg(d, args.negociacao_id);
  aberta(n);
  if (vazio(args.motivo)) return { salvo: false, falta: ['motivo'], motivos_comuns: MOTIVOS_PERDA };
  const ja = d.negociacoes.find((x) => x.retomada_de === n.id && x.status === 'aberta');
  const querRetomada = !vazio(args.retomada_mes) && !ja;
  if (querRetomada && args.retomada_mes < mesDe(c.hoje).slice(0, 7)) throw new Falha('"retomada_mes" não pode ser um mês que já passou.');
  const resumoTxt = querRetomada ? resumoSimples(n, { interacoes: d.interacoesDe(n.id).filter((i) => !i.privada), pessoas: nomesPessoas(d, n),
    empresa: d.empresasPorId.get(n.empresa_id) || null, motivo: limpo(args.motivo) }) : null;
  const ops = opsPerdeu(n, { motivo: limpo(args.motivo), anotacao: limpo(args.anotacao), retomada: querRetomada ? { mes: `${args.retomada_mes}-01` } : null,
    resumo: resumoTxt, dias: c.dias, agora: c.agora });
  const estaveis = await executar(ctx, d, ops, args.id_operacao);
  const depois = aplicar(d, estaveis);
  const nova = estaveis.filter((o) => o.tabela === 'negociacoes').map((o) => depois.negociacoes.find((x) => x.id === o.linha.id)).find((x) => x.id !== n.id);
  return {
    salvo: true,
    negociacao: resumo(depois, depois.negociacoes.find((x) => x.id === n.id)),
    retomada: nova ? resumo(depois, nova) : null,
    ...(ja && !vazio(args.retomada_mes) ? { aviso: `Já existe uma retomada aberta desta negociação (quadro de ${String(ja.mes).slice(0, 7)}); não foi criada outra.` } : {}),
  };
}

// ---------- definições (o que o Claude vê) ----------
const ID_OP = { type: 'string', description: 'Só para repetir uma gravação que falhou no meio: o id_operacao que veio no erro. Não invente.' };
const DATA = { type: 'string', description: 'AAAA-MM-DD' };
const PROXIMO = {
  proximo_tipo: { type: 'string', enum: VALORES_TIPO, description: `Natureza do próximo passo: ${TIPOS.map((t) => `${t.valor} (${t.rotulo})`).join(', ')}` },
  proximo_data: { ...DATA, description: 'Dia do próximo passo (AAAA-MM-DD)' },
  proximo_hora: { type: 'string', description: 'HH:MM (24h, Brasília). Só se houver hora marcada com a pessoa (vira compromisso no Google Agenda)' },
  proximo_mes: { type: 'string', description: 'AAAA-MM: em vez de dia, joga para o dia 1º útil desse mês (sem hora)' },
};
const CONTATO = {
  contato_data: { ...DATA, description: 'Quando a conversa aconteceu (padrão: agora). Nunca no futuro' },
  contato_hora: { type: 'string', description: 'HH:MM da conversa (opcional)' },
  anotacao: { type: 'string', description: 'O que o consultor contou, com as palavras dele' },
  so_para_mim: { type: 'boolean', description: 'true: anotação privada (não vai para os gestores nem para a IA)' },
};
const LEITURA = { readOnlyHint: true, destructiveHint: false, openWorldHint: false };
const ESCRITA = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const ETAPAS_TXT = ETAPAS.map((e) => `${e.valor} (${e.rotulo})`).join(' → ');

export const FERRAMENTAS = [
  {
    name: 'agenda', title: 'Agenda', annotations: LEITURA, executar: agenda,
    description: 'O que está marcado num dia ou intervalo (padrão: hoje): compromissos com hora, bloco presencial (manhã) e de escritório (tarde), '
      + 'negociações atrasadas e as abertas sem próximo passo. Só leitura.',
    inputSchema: obj({ inicio: DATA, fim: DATA }),
  },
  {
    name: 'buscar', title: 'Buscar negociações', annotations: LEITURA, executar: buscar,
    description: 'Lista resumida de negociações (cards) por texto (título, empresa ou pessoa; tolera nomes parecidos), mês do quadro, etapa e situação.',
    inputSchema: obj({
      texto: { type: 'string' }, mes: { type: 'string', description: 'AAAA-MM (mês do quadro)' },
      etapa: { type: 'string', enum: VALORES_ETAPA }, status: { type: 'string', enum: ['aberta', 'ganha', 'perdida'] },
      limite: { type: 'integer', minimum: 1, maximum: 50 },
    }),
  },
  {
    name: 'ficha', title: 'Ficha da negociação', annotations: LEITURA, executar: ficha,
    description: 'Tudo sobre uma negociação: pessoas e telefones, empresa e proteção atual, veículos, última cotação, próximo passo e o histórico de conversas. Por negociacao_id ou nome.',
    inputSchema: obj({ negociacao_id: { type: 'string' }, nome: { type: 'string' } }),
  },
  {
    name: 'numeros', title: 'Números', annotations: LEITURA, executar: numeros,
    description: `Painel de um período (padrão: mês atual): funil ${ETAPAS.map((e) => e.rotulo).join(' → ')} com meta, feito, esperado até agora e projeção; `
      + 'captados por tipo de cliente e canal, contatos, vendas (placas e adesão), perdidas e motivos, despesas. Só leitura; não sugere o que fazer.',
    inputSchema: obj({ mes: { type: 'string', description: 'AAAA-MM' }, inicio: DATA, fim: DATA }),
  },
  {
    name: 'nova_negociacao', title: 'Nova negociação', annotations: ESCRITA, executar: novaNegociacao,
    description: 'Cria um card (negociação) com a pessoa e/ou a empresa, a primeira conversa e o próximo passo (obrigatório). '
      + `Etapa = até onde a conversa chegou: ${ETAPAS_TXT}. Confirme com o usuário (leia de volta) antes de chamar. `
      + 'Se faltar algo, devolve "falta" sem gravar; se houver pessoa ou empresa de nome parecido, devolve "parecidos" sem gravar. '
      + 'Com hora marcada, devolve o evento para criar no Google Agenda.',
    inputSchema: obj({
      pessoa_nome: { type: 'string' }, pessoa_whatsapp: { type: 'string', description: 'Só números, com DDD' }, pessoa_papel: { type: 'string', description: 'dono, sócio, gerente…' },
      pessoa_id: { type: 'string', description: 'Pessoa já cadastrada (de "parecidos")' },
      empresa_nome: { type: 'string' }, empresa_cidade: { type: 'string', description: 'Padrão: cidade da ação de vendas ativa' },
      empresa_id: { type: 'string', description: 'Empresa já cadastrada (de "parecidos")' },
      titulo: { type: 'string', description: 'Nome do card (padrão: empresa ou pessoa)' },
      contexto: { type: 'string', enum: CONTEXTOS.map((x) => x.valor), description: 'Padrão: PJ com empresa, PF sem' },
      origem: { type: 'string', enum: VALORES_ORIGEM, description: 'Canal (padrão pap)' }, indicado_por: { type: 'string' },
      etapa: { type: 'string', enum: VALORES_ETAPA, description: 'Até onde a conversa chegou (padrão abordagem)' },
      veiculos: { type: 'array', items: obj({ descricao: { type: 'string' }, qtd: { type: 'integer', minimum: 1 }, uso: { type: 'string', enum: ['trabalho', 'pessoal'] }, adesao: { type: 'number', minimum: 0 } }) },
      ...CONTATO, ...PROXIMO,
      mesmo_assim_nova: { type: 'boolean', description: 'true só depois que o usuário confirmar que não é a mesma pessoa/empresa dos "parecidos"' },
      id_operacao: ID_OP,
    }),
  },
  {
    name: 'registrar_contato', title: 'Registrar contato / avançar', annotations: ESCRITA, executar: registrarContato,
    description: `Registra uma conversa num card aberto: tipo, até onde chegou (${ETAPAS_TXT}; nunca volta), anotação e o próximo passo (obrigatório). `
      + 'Venda: use marcar_venda; perda: marcar_perda; só mudar a data sem conversa: remarcar. Confirme com o usuário antes.',
    inputSchema: obj({ negociacao_id: { type: 'string' }, tipo: { type: 'string', enum: VALORES_TIPO, description: 'Como foi a conversa' },
      ate_onde: { type: 'string', enum: VALORES_ETAPA.filter((e) => e !== 'venda') }, ...CONTATO, ...PROXIMO, id_operacao: ID_OP }, ['negociacao_id']),
  },
  {
    name: 'remarcar', title: 'Remarcar', annotations: ESCRITA, executar: remarcar,
    description: 'Muda a data do próximo passo sem registrar conversa (nada aconteceu). O motivo, se houver, fica no histórico como "Remarcado". Confirme antes.',
    inputSchema: obj({ negociacao_id: { type: 'string' }, motivo: { type: 'string' }, ...PROXIMO, id_operacao: ID_OP }, ['negociacao_id']),
  },
  {
    name: 'marcar_venda', title: 'Venda concretizada', annotations: ESCRITA, executar: marcarVenda,
    description: 'Encerra o card como venda concretizada (ganha). Confirme antes.',
    inputSchema: obj({ negociacao_id: { type: 'string' }, anotacao: { type: 'string' }, valor_mensal: { type: 'number', minimum: 0 }, id_operacao: ID_OP }, ['negociacao_id']),
  },
  {
    name: 'marcar_perda', title: 'Negociação perdida', annotations: ESCRITA, executar: marcarPerda,
    description: `Encerra o card como perdido, com o motivo (comuns: ${MOTIVOS_PERDA.join(' | ')}; ou o texto do usuário). `
      + 'Com retomada_mes, já cria a nova negociação nesse mês, na mesma etapa, com o resumo da anterior (não cria uma 2ª se já houver). Confirme antes.',
    inputSchema: obj({ negociacao_id: { type: 'string' }, motivo: { type: 'string' }, anotacao: { type: 'string' },
      retomada_mes: { type: 'string', description: 'AAAA-MM (opcional)' }, id_operacao: ID_OP }, ['negociacao_id']),
  },
];

// Executa uma ação. Erros esperados viram resposta de erro clara (isError), sem detalhes internos.
export async function chamar(nome, args, ctx) {
  const t = FERRAMENTAS.find((x) => x.name === nome);
  if (!t) return { erro: `Ação desconhecida: ${nome}` };
  try {
    return { resultado: await t.executar(args || {}, ctx) };
  } catch (e) {
    if (e instanceof Falha) return { erro: e.message };
    return { erro: `Erro inesperado: ${e?.message || e}. Nada foi confirmado como salvo.` };
  }
}

