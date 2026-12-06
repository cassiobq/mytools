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
async function chamar(sb, name, args, agora = AGORA) {
  const r = await tratar({ jsonrpc: '2.0', id: ++n, method: 'tools/call', params: { name, arguments: args } }, { sb, agora });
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
    ['agenda', 'buscar', 'ficha', 'numeros', 'nova_negociacao', 'registrar_contato', 'remarcar', 'marcar_venda', 'marcar_perda']);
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
