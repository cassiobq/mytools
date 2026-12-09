// Conector MCP (Edge Function "mcp", tabelas do CRM /new) contra um banco falso em memória.
// Roda no fuso de Brasília (npm test) e também em UTC (mcp-utc.test.mjs), como no servidor.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tratar, tratarCorpo } from '../supabase/functions/mcp/protocolo.js';
import { parecido } from '../supabase/functions/mcp/nomes.js';
import { ARQUIVOS_LIB_MCP } from '../scripts/copiar-lib-mcp.mjs';

const USER = 'u1';
const TABELAS = ['negociacoes', 'interacoes', 'pessoas', 'empresas', 'acoes', 'diario', 'config_new'];
function bancoFalso({ falharNa = null } = {}) {
  const t = Object.fromEntries(TABELAS.map((x) => [x, new Map()]));
  let upserts = 0;
  const sb = {
    t,
    rpc(nome, { p_id }) {
      if (nome !== 'excluir_negociacao') throw new Error(`rpc ${nome}?`);
      if (!t.negociacoes.has(p_id)) return Promise.resolve({ data: false, error: null });
      for (const n of t.negociacoes.values()) { if (n.retomada_de === p_id) n.retomada_de = null; if (n.veio_de === p_id) n.veio_de = null; }
      for (const [k, i] of t.interacoes) if (i.negociacao_id === p_id) t.interacoes.delete(k);
      t.negociacoes.delete(p_id);
      return Promise.resolve({ data: true, error: null });
    },
    from(tabela) {
      return {
        select() {
          return { order(col) { return { range(a, b) {
            const linhas = [...t[tabela].values()].sort((x, y) => String(x[col]).localeCompare(String(y[col])));
            return Promise.resolve({ data: linhas.slice(a, b + 1).map((x) => structuredClone(x)), error: null });
          } }; } };
        },
        upsert(linha) {
          return { select() {
            upserts++;
            if (falharNa && upserts === falharNa) return Promise.resolve({ data: null, error: { message: 'sem sinal (simulado)' } });
            if ('user_id' in linha) throw new Error('não mande user_id');
            const atual = t[tabela].get(linha.id) || { user_id: USER };
            t[tabela].set(linha.id, { ...atual, ...structuredClone(linha) });
            return Promise.resolve({ data: [{ id: linha.id }], error: null });
          } };
        },
      };
    },
  };
  return sb;
}
const AGORA = new Date('2026-11-11T13:00:00Z'); // quarta, 10h em Brasília
let n = 0;
async function chamar(sb, name, args, agora = AGORA, extra = {}) {
  const r = await tratar({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }, { sb, agora, uid: USER, ...extra });
  assert.ok(r.result, JSON.stringify(r));
  return r.result.isError ? { erro: r.result.content[0].text } : r.result.structuredContent;
}
const linhas = (sb, t) => [...sb.t[t].values()];
const comAcao = (sb) => {
  sb.t.acoes.set('a1', { id: 'a1', user_id: USER, criado_em: '2026-11-11T11:00:00Z', cidade: 'Rio Verde', endereco: null, finalizada_em: null });
  return sb;
};
const NOVA = { pessoa_nome: 'Rafael Souza', pessoa_whatsapp: '64999990000', empresa_nome: 'Transportes Boa Viagem', etapa: 'diagnostico',
  veiculos: [{ descricao: 'Caminhão', qtd: 3, uso: 'trabalho' }], anotacao: 'Tem 3 caminhões sem proteção.',
  proximo_tipo: 'retorno_presencial', proximo_data: '2026-11-13', proximo_hora: '14:00' };

test('protocolo: initialize, lista de ações e lote', async () => {
  const sb = bancoFalso();
  const ini = await tratar({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } }, { sb });
  assert.equal(ini.result.protocolVersion, '2025-06-18');
  assert.match(ini.result.instructions, /negociação/);
  const lista = await tratar({ jsonrpc: '2.0', id: 2, method: 'tools/list' }, { sb });
  assert.deepEqual(lista.result.tools.map((t) => t.name),
    ['agenda', 'buscar', 'ficha', 'numeros', 'nova_negociacao', 'registrar_contato', 'remarcar', 'marcar_venda', 'marcar_perda',
      'editar_negociacao', 'editar_pessoa', 'editar_empresa', 'editar_anotacao', 'apoio', 'levar_adiante', 'reabrir', 'excluir_negociacao',
      'lancar_diario', 'ver_diario', 'ver_ajustes', 'ajustes', 'nova_acao_vendas']);
  assert.equal(lista.result.tools.find((t) => t.name === 'excluir_negociacao').annotations.destructiveHint, true);
  assert.equal(await tratarCorpo([{ jsonrpc: '2.0', method: 'notifications/initialized' }], { sb }), null);
  const desconhecida = await tratar({ jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'registrar_visita' } }, { sb });
  assert.equal(desconhecida.error.code, -32602);
});

test('cópia da lógica do app dentro da função está em dia', () => {
  for (const a of ARQUIVOS_LIB_MCP) {
    const app = readFileSync(new URL(`../lib/${a}`, import.meta.url), 'utf8');
    const copia = readFileSync(new URL(`../supabase/functions/mcp/lib/${a}`, import.meta.url), 'utf8');
    assert.equal(copia, app, `lib/${a} mudou: rode node scripts/copiar-lib-mcp.mjs`);
  }
});

test('nova negociação: falta próximo passo; depois grava pessoa, empresa, card e conversa, com o horário certo', async () => {
  const sb = comAcao(bancoFalso());
  const { proximo_data, ...semProximo } = NOVA;
  const f = await chamar(sb, 'nova_negociacao', semProximo);
  assert.equal(f.salvo, false);
  assert.match(f.falta.join(), /próximo passo/);
  assert.equal(linhas(sb, 'negociacoes').length, 0);

  const r = await chamar(sb, 'nova_negociacao', NOVA);
  assert.equal(r.salvo, true, JSON.stringify(r));
  const [neg] = linhas(sb, 'negociacoes');
  const [pessoa] = linhas(sb, 'pessoas');
  const [empresa] = linhas(sb, 'empresas');
  assert.equal(neg.titulo, 'Transportes Boa Viagem');
  assert.equal(neg.contexto, 'PJ');
  assert.equal(neg.etapa, 'diagnostico');
  assert.equal(neg.acao_id, 'a1');
  assert.equal(neg.mes, '2026-11-01');
  assert.deepEqual(neg.pessoa_ids, [pessoa.id]);
  assert.equal(pessoa.empresa_id, empresa.id);
  assert.equal(empresa.cidade, 'Rio Verde');
  assert.equal(neg.criado_em, '2026-11-11T13:00:00.000Z'); // instante real, em qualquer fuso do servidor
  assert.equal(neg.veiculos[0].tipo, 'empresa');
  assert.equal(neg.veiculos[0].adesao, 400);
  const [i] = linhas(sb, 'interacoes');
  assert.equal(i.data, '2026-11-11T13:00:00.000Z');
  assert.equal(i.resultado, 'criada');
  assert.equal(r.negociacao.proximo.hora, '14:00');
  assert.equal(r.google_agenda.evento.inicio, '2026-11-13T14:00:00-03:00');
  assert.equal(r.google_agenda.evento.fim, '2026-11-13T14:30:00-03:00');
});

test('nova negociação: nome parecido não grava sem confirmar; com o id existente usa a mesma pessoa', async () => {
  const sb = bancoFalso();
  await chamar(sb, 'nova_negociacao', NOVA);
  const p = await chamar(sb, 'nova_negociacao', { pessoa_nome: 'Rafael Sousa', proximo_data: '2026-11-20', proximo_tipo: 'ligacao' });
  assert.equal(p.salvo, false);
  assert.equal(p.parecidos.pessoas.length, 1);
  assert.equal(p.parecidos.pessoas[0].negociacoes.length, 1);
  const pid = p.parecidos.pessoas[0].pessoa_id;
  const r = await chamar(sb, 'nova_negociacao', { pessoa_id: pid, contexto: 'PF', proximo_data: '2026-11-20', proximo_tipo: 'ligacao', origem: 'indicacao', indicado_por: 'João' });
  assert.equal(r.salvo, true);
  assert.equal(linhas(sb, 'pessoas').length, 1);
  const nova = linhas(sb, 'negociacoes').find((x) => x.origem === 'indicacao');
  assert.equal(nova.titulo, 'Rafael Souza');
  assert.equal(nova.acao_id, null);
  const outra = await chamar(sb, 'nova_negociacao', { pessoa_nome: 'Rafael Sousa', mesmo_assim_nova: true, proximo_mes: '2026-12', proximo_tipo: 'ligacao' });
  assert.equal(outra.salvo, true);
  assert.equal(linhas(sb, 'pessoas').length, 2);
  assert.equal(outra.negociacao.mes_do_quadro, '2026-12'); // jogou para o mês seguinte: card vai para o quadro de dezembro
});

test('registrar contato: avança, não volta etapa, guarda anotação e o próximo passo', async () => {
  const sb = bancoFalso();
  const r0 = await chamar(sb, 'nova_negociacao', NOVA);
  const id = r0.negociacao.negociacao_id;
  const r = await chamar(sb, 'registrar_contato', { negociacao_id: id, tipo: 'whatsapp', ate_onde: 'cotacao', anotacao: 'Mandei a cotação.',
    proximo_tipo: 'ligacao', proximo_data: '2026-11-16' });
  assert.equal(r.salvo, true);
  assert.equal(sb.t.negociacoes.get(id).etapa, 'cotacao');
  assert.equal(sb.t.negociacoes.get(id).proximo_hora, null);
  assert.equal(r.google_agenda, undefined); // sem hora: fica no bloco do CRM
  const v = await chamar(sb, 'registrar_contato', { negociacao_id: id, ate_onde: 'abordagem', proximo_data: '2026-11-17' });
  assert.match(v.aviso, /não volta/);
  assert.equal(sb.t.negociacoes.get(id).etapa, 'cotacao');
  const sem = await chamar(sb, 'registrar_contato', { negociacao_id: id });
  assert.equal(sem.salvo, false);
  const ruim = await chamar(sb, 'registrar_contato', { negociacao_id: id, proximo_data: '16/11/2026' });
  assert.match(ruim.erro, /AAAA-MM-DD/);
  const ficha = await chamar(sb, 'ficha', { nome: 'boa viagem' });
  assert.equal(ficha.historico.length, 3);
  assert.ok(ficha.historico.some((h) => h.anotacao === 'Mandei a cotação.' && h.etapa === 'Cotação'));
  assert.equal(ficha.pessoas[0].whatsapp, '64999990000');
});

test('agenda: compromisso do dia, atrasadas e sem próximo passo', async () => {
  const sb = bancoFalso();
  await chamar(sb, 'nova_negociacao', NOVA);
  await chamar(sb, 'nova_negociacao', { pessoa_nome: 'Ana Lima', contexto: 'PF', proximo_tipo: 'ligacao', proximo_data: '2026-11-10' });
  const a = await chamar(sb, 'agenda', { inicio: '2026-11-11', fim: '2026-11-13' });
  assert.equal(a.hoje, '2026-11-11');
  assert.deepEqual(a.atrasadas.map((x) => x.titulo), ['Ana Lima']);
  assert.equal(a.dias.length, 1);
  assert.equal(a.dias[0].dia, '2026-11-13');
  assert.equal(a.dias[0].compromissos_com_hora[0].titulo, 'Transportes Boa Viagem');
  // Às 22h de Brasília (01h UTC do dia seguinte), "hoje" continua sendo o dia em Brasília.
  const noite = await chamar(sb, 'agenda', {}, new Date('2026-11-12T01:00:00Z'));
  assert.equal(noite.hoje, '2026-11-11');
  const busca = await chamar(sb, 'buscar', { etapa: 'diagnostico' });
  assert.equal(busca.total, 1);
});

test('perda com retomada: card novo no mês escolhido; não cria uma 2ª; venda encerra', async () => {
  const sb = bancoFalso();
  const r0 = await chamar(sb, 'nova_negociacao', NOVA);
  const id = r0.negociacao.negociacao_id;
  const semMotivo = await chamar(sb, 'marcar_perda', { negociacao_id: id });
  assert.equal(semMotivo.salvo, false);
  const p = await chamar(sb, 'marcar_perda', { negociacao_id: id, motivo: 'Preço', retomada_mes: '2027-03' });
  assert.equal(p.salvo, true);
  assert.equal(sb.t.negociacoes.get(id).status, 'perdida');
  assert.equal(p.retomada.mes_do_quadro, '2027-03');
  assert.equal(p.retomada.etapa, 'Diagnóstico');
  const nova = sb.t.negociacoes.get(p.retomada.negociacao_id);
  assert.equal(nova.retomada_de, id);
  assert.match(nova.resumo_anterior, /Não fechou: Preço/);
  const de_novo = await chamar(sb, 'marcar_perda', { negociacao_id: id, motivo: 'Preço' });
  assert.match(de_novo.erro, /encerrada/);
  const v = await chamar(sb, 'marcar_venda', { negociacao_id: nova.id, valor_mensal: 520 });
  assert.equal(v.salvo, true);
  assert.equal(sb.t.negociacoes.get(nova.id).status, 'ganha');
  assert.equal(sb.t.negociacoes.get(nova.id).encerrada_em, '2026-11-11T13:00:00.000Z');
  const num = await chamar(sb, 'numeros', {});
  assert.equal(num.periodo.de, '2026-11-01');
  assert.equal(num.funil.length, 6);
  assert.equal(num.vendas.negociacoes, 1);
  assert.equal(num.vendas.placas, 3);
  assert.equal(num.perdidas.total, 1);
});

test('remarcar: muda a data sem mudar a etapa; motivo fica como "adiada"', async () => {
  const sb = bancoFalso();
  const r0 = await chamar(sb, 'nova_negociacao', NOVA);
  const id = r0.negociacao.negociacao_id;
  const r = await chamar(sb, 'remarcar', { negociacao_id: id, proximo_data: '2026-11-18', motivo: 'Cliente viajou' });
  assert.equal(r.salvo, true);
  const neg = sb.t.negociacoes.get(id);
  assert.equal(neg.proximo_data, '2026-11-18');
  assert.equal(neg.proximo_tipo, 'retorno_presencial');
  assert.equal(neg.etapa, 'diagnostico');
  assert.ok(linhas(sb, 'interacoes').some((i) => i.resultado === 'adiada' && i.anotacao === 'Cliente viajou'));
});

test('Regra nº 1: falha no meio não diz salvo; repetir com o id_operacao não duplica', async () => {
  const sb = bancoFalso({ falharNa: 3 });
  const r = await chamar(sb, 'nova_negociacao', NOVA);
  assert.match(r.erro, /NÃO SALVO/);
  const idOp = r.erro.match(/id_operacao="([^"]+)"/)[1];
  const ok = await chamar(sb, 'nova_negociacao', { ...NOVA, id_operacao: idOp, mesmo_assim_nova: true });
  assert.equal(ok.salvo, true);
  assert.equal(linhas(sb, 'pessoas').length, 1);
  assert.equal(linhas(sb, 'empresas').length, 1);
  assert.equal(linhas(sb, 'negociacoes').length, 1);
  assert.equal(linhas(sb, 'interacoes').length, 1);
});

test('nomes parecidos', () => {
  assert.ok(parecido('Transportes Boa Viagem', 'TRANSPORTES BOA VIAGEM LTDA'));
  assert.ok(parecido('Rafael Souza', 'Rafael Sousa'));
  assert.ok(!parecido('Ana', 'Bruno'));
});

const HTML_COTACAO = readFileSync(new URL('./fixtures/cotacao-exemplo.html', import.meta.url), 'utf8');

test('editar negociação: campos, veículos, cotação pelo link e ditada', async () => {
  const sb = bancoFalso();
  const id = (await chamar(sb, 'nova_negociacao', { pessoa_nome: 'Ana Lima', contexto: 'PF', proximo_tipo: 'ligacao', proximo_data: '2026-11-20' })).negociacao.negociacao_id;
  const nada = await chamar(sb, 'editar_negociacao', { negociacao_id: id });
  assert.equal(nada.salvo, false);
  const e = await chamar(sb, 'editar_negociacao', { negociacao_id: id, titulo: 'Ana Lima (Hilux)', contexto: 'PF+PJ',
    veiculos: [{ descricao: 'Hilux', qtd: 1, uso: 'pessoal', placa: 'abc1d23' }], valor_mensal: 380 });
  assert.equal(e.salvo, true);
  const n1 = sb.t.negociacoes.get(id);
  assert.equal(n1.titulo, 'Ana Lima (Hilux)');
  assert.equal(n1.contexto, 'PF+PJ');
  assert.equal(n1.veiculos[0].placa, 'ABC1D23');
  assert.equal(n1.valor_mensal, 380);
  assert.equal(n1.etapa, 'abordagem'); // o resto não muda
  assert.equal(n1.proximo_data, '2026-11-20');
  const ruim = await chamar(sb, 'editar_negociacao', { negociacao_id: id, link_cotacao: 'https://exemplo.com/x' });
  assert.match(ruim.erro, /cotação da VALLE/);
  const buscar = async (url) => ({ ok: true, status: 200, text: async () => HTML_COTACAO, url });
  const c = await chamar(sb, 'editar_negociacao', { negociacao_id: id, link_cotacao: 'https://checkout.cotacao.me/abc' }, AGORA, { buscar });
  assert.equal(c.salvo, true, JSON.stringify(c));
  assert.ok(c.cotacao_lida[0].plano);
  assert.equal(sb.t.negociacoes.get(id).cotacoes.length, 1);
  assert.equal(sb.t.negociacoes.get(id).valor_mensal, 380); // já tinha: não troca
  const fora = await chamar(sb, 'editar_negociacao', { negociacao_id: id, link_cotacao: 'https://checkout.cotacao.me/abc' }, AGORA,
    { buscar: async () => ({ ok: false, status: 404, text: async () => '' }) });
  assert.match(fora.erro, /404/);
  await chamar(sb, 'editar_negociacao', { negociacao_id: id, cotacao_plano: 'Ouro', cotacao_mensalidade: 410.5 });
  const f = await chamar(sb, 'ficha', { negociacao_id: id });
  assert.equal(f.cotacoes, 2);
  const ditada = sb.t.negociacoes.get(id).cotacoes[1];
  assert.deepEqual([ditada.plano, ditada.mensalidade, ditada.criada_em], ['Ouro', 410.5, '2026-11-11T10:00']);
});

test('editar pessoa, empresa e anotação; apoio; reabrir', async () => {
  const sb = bancoFalso();
  const r0 = await chamar(sb, 'nova_negociacao', NOVA);
  const id = r0.negociacao.negociacao_id;
  const f = await chamar(sb, 'ficha', { negociacao_id: id });
  const p = await chamar(sb, 'editar_pessoa', { pessoa_id: f.pessoas[0].id, whatsapp: '64988887777', papel: 'dono' });
  assert.equal(p.salvo, true);
  assert.equal(sb.t.pessoas.get(f.pessoas[0].id).whatsapp, '64988887777');
  assert.equal(sb.t.pessoas.get(f.pessoas[0].id).nome, 'Rafael Souza');
  const vaz = await chamar(sb, 'editar_pessoa', { pessoa_id: f.pessoas[0].id, nome: ' ' });
  assert.match(vaz.erro, /vazio/);
  const e = await chamar(sb, 'editar_empresa', { empresa_id: f.empresa.id, cnpj: '12345678000199', situacao: { veiculos: 3, seguradora: 'Porto', vencimento: '2027-02' } });
  assert.equal(e.salvo, true);
  assert.deepEqual(sb.t.empresas.get(f.empresa.id).situacao, { veiculos: 3, seguradora: 'Porto', vencimento: '2027-02-01' });
  const iid = f.historico[0].interacao_id;
  const a = await chamar(sb, 'editar_anotacao', { interacao_id: iid, anotacao: 'Tem 3 caminhões, sem proteção nenhuma.', so_para_mim: true });
  assert.equal(a.salvo, true);
  const i = sb.t.interacoes.get(iid);
  assert.equal(i.anotacao, 'Tem 3 caminhões, sem proteção nenhuma.');
  assert.equal(i.anotacao_bruta, 'Tem 3 caminhões sem proteção.'); // a primeira versão fica guardada
  assert.equal(i.privada, true);
  const ap = await chamar(sb, 'apoio', { negociacao_id: id, texto: 'Frota de 3, decisor viaja' });
  assert.equal(ap.salvo, true);
  assert.equal(sb.t.negociacoes.get(id).apoio, 'Frota de 3, decisor viaja');
  await chamar(sb, 'apoio', { negociacao_id: id, resolvido: true });
  assert.equal(sb.t.negociacoes.get(id).apoio, null);
  const ja = await chamar(sb, 'reabrir', { negociacao_id: id });
  assert.equal(ja.salvo, false);
  await chamar(sb, 'marcar_perda', { negociacao_id: id, motivo: 'Preço' });
  const re = await chamar(sb, 'reabrir', { negociacao_id: id });
  assert.equal(re.salvo, true);
  assert.equal(sb.t.negociacoes.get(id).status, 'aberta');
  assert.equal(sb.t.negociacoes.get(id).motivo_perda, null);
});

test('levar adiante: um card e todos os de meses anteriores', async () => {
  const sb = bancoFalso();
  const id = (await chamar(sb, 'nova_negociacao', NOVA)).negociacao.negociacao_id;
  const l = await chamar(sb, 'levar_adiante', { negociacao_id: id });
  assert.equal(l.salvo, true);
  assert.equal(sb.t.negociacoes.get(id).mes, '2026-12-01');
  assert.equal(sb.t.negociacoes.get(id).proximo_data, '2026-12-01'); // 1º dia útil de dez/2026 (terça)
  const passado = await chamar(sb, 'levar_adiante', { negociacao_id: id, mes: '2026-10' });
  assert.match(passado.erro, /já passou/);
  // Em janeiro, o card de dezembro (e outro de novembro) vão todos para janeiro.
  const id2 = (await chamar(sb, 'nova_negociacao', { pessoa_nome: 'Bruno Melo', contexto: 'PF', proximo_tipo: 'ligacao', proximo_data: '2026-11-25' })).negociacao.negociacao_id;
  const jan = new Date('2027-01-12T13:00:00Z');
  const t = await chamar(sb, 'levar_adiante', { todos_de_meses_anteriores: true }, jan);
  assert.equal(t.levadas.length, 2);
  assert.equal(sb.t.negociacoes.get(id).mes, '2027-01-01');
  assert.equal(sb.t.negociacoes.get(id2).mes, '2027-01-01');
  const nada = await chamar(sb, 'levar_adiante', { todos_de_meses_anteriores: true }, jan);
  assert.equal(nada.salvo, false);
});

test('excluir: sem confirmação só mostra; com o título apaga card e histórico', async () => {
  const sb = bancoFalso();
  const id = (await chamar(sb, 'nova_negociacao', NOVA)).negociacao.negociacao_id;
  const outra = (await chamar(sb, 'nova_negociacao', { pessoa_nome: 'Ana Lima', contexto: 'PF', proximo_tipo: 'ligacao', proximo_data: '2026-11-20' })).negociacao.negociacao_id;
  const v = await chamar(sb, 'excluir_negociacao', { negociacao_id: id });
  assert.equal(v.excluido, false);
  assert.equal(v.confirmar.titulo, 'Transportes Boa Viagem');
  const errado = await chamar(sb, 'excluir_negociacao', { negociacao_id: id, confirmacao_titulo: 'Ana Lima' });
  assert.equal(errado.excluido, false);
  assert.ok(sb.t.negociacoes.has(id));
  const x = await chamar(sb, 'excluir_negociacao', { negociacao_id: id, confirmacao_titulo: 'transportes boa viagem' });
  assert.equal(x.excluido, true);
  assert.ok(!sb.t.negociacoes.has(id));
  assert.equal(linhas(sb, 'interacoes').filter((i) => i.negociacao_id === id).length, 0);
  assert.equal(linhas(sb, 'pessoas').length, 2); // pessoa e empresa ficam
  assert.ok(sb.t.negociacoes.has(outra));
});

test('diário: despesa, atividade, correção e leitura', async () => {
  const sb = comAcao(bancoFalso());
  const semValor = await chamar(sb, 'lancar_diario', { tipo: 'combustivel' });
  assert.deepEqual(semValor.falta, ['valor (R$)']);
  const d = await chamar(sb, 'lancar_diario', { tipo: 'combustivel', valor: 150 });
  assert.equal(d.salvo, true);
  const [l] = linhas(sb, 'diario');
  assert.equal(l.data, '2026-11-11');
  assert.equal(l.cidade, 'Rio Verde');
  assert.equal(l.acao_id, 'a1');
  assert.equal(l.criado_em, '2026-11-11T13:00:00.000Z');
  const fut = await chamar(sb, 'lancar_diario', { tipo: 'pedagio', valor: 12, data: '2026-11-12' });
  assert.match(fut.erro, /futuro/);
  const at = await chamar(sb, 'lancar_diario', { tipo: 'atividade', descricao: 'Treinamento na sede', data: '2026-11-10', so_para_mim: true });
  assert.equal(at.salvo, true);
  assert.equal(linhas(sb, 'diario').find((x) => x.tipo === 'atividade').acao_id, null); // outro dia: sem ação
  const c = await chamar(sb, 'lancar_diario', { diario_id: l.id, valor: 180 });
  assert.equal(c.salvo, true);
  assert.equal(linhas(sb, 'diario').length, 2);
  assert.equal(sb.t.diario.get(l.id).valor, 180);
  assert.equal(sb.t.diario.get(l.id).tipo, 'combustivel');
  const v = await chamar(sb, 'ver_diario', {});
  assert.equal(v.periodo.de, '2026-11-01');
  assert.equal(v.total_despesas, 180);
  assert.equal(v.lancamentos.length, 2);
});

test('ajustes: meta do mês, taxas, adesão, blocos; nova ação de vendas', async () => {
  const sb = comAcao(bancoFalso());
  const nada = await chamar(sb, 'ajustes', {});
  assert.equal(nada.salvo, false);
  const a = await chamar(sb, 'ajustes', { meta_placas: 12, taxas_pct: { venda: 80 }, adesao_padrao: 450, blocos: { presencial: ['08:00', '12:00'] }, nome_consultor: 'Cássio' });
  assert.equal(a.salvo, true, JSON.stringify(a));
  const cfg = sb.t.config_new.get(USER);
  assert.equal(cfg.metas.meses['2026-11-01'].placas, 12);
  assert.equal(cfg.metas.meses['2026-11-01'].taxas.venda, 0.8);
  assert.equal(cfg.metas.adesao_padrao, 450);
  assert.deepEqual(cfg.blocos.presencial, ['08:00', '12:00']);
  assert.deepEqual(cfg.blocos.escritorio, ['14:00', '17:00']);
  assert.equal(a.ajustes.meta.placas, 12);
  const dez = await chamar(sb, 'ajustes', { meta_mes: '2026-12', meta_placas: 15 });
  assert.equal(dez.salvo, true);
  assert.equal(sb.t.config_new.get(USER).metas.meses['2026-11-01'].placas, 12); // um mês não mexe no outro
  assert.equal(sb.t.config_new.get(USER).nome_consultor, 'Cássio');
  const ruim = await chamar(sb, 'ajustes', { blocos: { presencial: ['12:00', '08:00'] } });
  assert.match(ruim.erro, /início antes do fim/);
  const ver = await chamar(sb, 'ver_ajustes', { mes: '2026-12' });
  assert.equal(ver.meta.placas, 15);
  assert.equal(ver.acao_de_vendas_ativa.cidade, 'Rio Verde');
  const ac = await chamar(sb, 'nova_acao_vendas', { cidade: 'Jataí', endereco: 'Centro' });
  assert.equal(ac.salvo, true);
  assert.equal(ac.finalizadas, 1);
  assert.ok(sb.t.acoes.get('a1').finalizada_em);
  const nova = await chamar(sb, 'nova_negociacao', { pessoa_nome: 'Carlos Dias', contexto: 'PF', proximo_tipo: 'ligacao', proximo_data: '2026-11-20' });
  assert.equal(sb.t.negociacoes.get(nova.negociacao.negociacao_id).acao_id, linhas(sb, 'acoes').find((x) => x.cidade === 'Jataí').id);
});
