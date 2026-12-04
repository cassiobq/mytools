// CRM novo (/new): cotação, funil, meses, blocos, atividades, coach, painel e operações.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { textoDoHtml, lerCotacao, linkValido } from '../lib/novo/cotacao.js';
import { maisLonge, blocoDoTipo, totalVeiculos, ultimaCotacao } from '../lib/novo/funil.js';
import { primeiroDiaUtil, somarMeses, diasUteisDoMes, diasUteisAte, mesDe } from '../lib/novo/tempo.js';
import { doDia, contarAtividades, diasCheios, compromissoDe } from '../lib/novo/agenda.js';
import { alertas, ritmo } from '../lib/novo/coach.js';
import { funilDoMes, motivosDePerda, atividade, despesasDoPeriodo } from '../lib/novo/painel.js';
import { opsNovaNegociacao, opsInteracao, opsPerdeu, opsGanhou, opsLevarAdiante, resumoSimples, proximoDe } from '../lib/novo/operacoes.js';

const html = readFileSync(new URL('./fixtures/cotacao-exemplo.html', import.meta.url), 'utf8');

test('cotação: lê os campos do link da VALLE', () => {
  const c = lerCotacao(textoDoHtml(html), html);
  assert.equal(c.cliente, 'Fulano');
  assert.equal(c.placa, 'ABC1D23');
  assert.equal(c.veiculo, 'YAMAHA, YS 150 FAZER SED/ FLEX 2023');
  assert.equal(c.fipe, 15720);
  assert.equal(c.plano, 'PRATA');
  assert.equal(c.cota, 800);
  assert.equal(c.mensalidade, 93.65);
  assert.equal(c.filiacao, 350);
  assert.equal(c.criada_em, '2026-11-30T18:08');
  assert.equal(c.validade, '2026-12-07');
  assert.equal(c.pdf_url, 'https://checkout.cotacao.me/qttnPrpsl?id=12345678');
  assert.ok(c.coberturas.includes('Roubo e Furto qualificado'));
  assert.ok(!c.coberturas.some((x) => /Opcionais/.test(x)));
});

test('cotação: só aceita links https do checkout.cotacao.me', () => {
  assert.equal(linkValido('https://checkout.cotacao.me/myplanquot?h=abc'), true);
  assert.equal(linkValido('http://checkout.cotacao.me/myplanquot?h=abc'), false);
  assert.equal(linkValido('https://evil.example/checkout.cotacao.me'), false);
  assert.equal(linkValido('lixo'), false);
});

test('funil: etapa nunca volta; blocos por natureza; veículos somados', () => {
  assert.equal(maisLonge('cotacao', 'abordagem'), 'cotacao');
  assert.equal(maisLonge('abordagem', 'vistoria'), 'vistoria');
  assert.equal(blocoDoTipo('retorno_presencial'), 'presencial');
  assert.equal(blocoDoTipo('ligacao'), 'escritorio');
  assert.equal(totalVeiculos({ veiculos: [{ qtd: 5 }, { descricao: 'Onix' }] }), 6);
  assert.equal(ultimaCotacao({ cotacoes: [{ criada_em: '2026-12-01', plano: 'B' }, { criada_em: '2026-11-01', plano: 'A' }] }).plano, 'B');
});

test('tempo: dia 1º útil e dias úteis', () => {
  assert.equal(primeiroDiaUtil('2027-01-01'), '2027-01-04'); // 1º/jan feriado (sexta) → segunda 4
  assert.equal(primeiroDiaUtil('2026-12-01'), '2026-12-01'); // terça
  assert.equal(primeiroDiaUtil('2027-05-01'), '2027-05-03'); // sábado e feriado
  assert.equal(somarMeses('2026-11-01', 3), '2027-02-01');
  assert.equal(mesDe('2026-12-15'), '2026-12-01');
  assert.equal(diasUteisDoMes('2026-12-01'), 22); // 23 dias de semana menos o Natal
  assert.equal(diasUteisAte('2026-12-01', '2026-12-02'), 2);
});

const neg = (o) => ({ id: o.id || Math.random().toString(36), titulo: 'X', status: 'aberta', etapa: 'captacao', mes: '2026-12-01',
  criado_em: '2026-12-01T12:00:00Z', veiculos: [], cotacoes: [], ...o });

test('agenda: compromissos com hora, blocos sem hora, atividades do dia', () => {
  const negs = [
    neg({ id: 'a', titulo: 'B', proximo_data: '2026-12-03', proximo_tipo: 'retorno_presencial' }),
    neg({ id: 'b', titulo: 'A', proximo_data: '2026-12-03', proximo_tipo: 'ligacao' }),
    neg({ id: 'c', titulo: 'C', proximo_data: '2026-12-03', proximo_tipo: 'reuniao', proximo_hora: '17:00:00' }),
    neg({ id: 'd', titulo: 'D', proximo_data: '2026-12-01', proximo_tipo: 'ligacao' }),
    neg({ id: 'e', titulo: 'E', proximo_data: '2026-12-03', status: 'ganha' }),
  ];
  const d = doDia(negs, '2026-12-03');
  assert.deepEqual(d.compromissos.map((n) => n.id), ['c']);
  assert.deepEqual(d.presencial.map((n) => n.id), ['a']);
  assert.deepEqual(d.escritorio.map((n) => n.id), ['b']);
  assert.deepEqual(contarAtividades(negs, '2026-12-03'), { total: 4, atrasadas: 1, semProximo: 0 });
  const c = compromissoDe(negs[2], [{ nome: 'João', whatsapp: '64 9' }]);
  assert.equal(c.titulo, 'Reunião – C');
  assert.equal(c.inicio.getHours(), 17);
});

test('agenda: dia cheio passa do limite do bloco', () => {
  const negs = Array.from({ length: 9 }, (_, i) => neg({ id: `r${i}`, proximo_data: '2026-12-10', proximo_tipo: 'retorno_presencial' }));
  assert.deepEqual(diasCheios(negs, '2026-12-03', { blocos: { limite: 8 } }), [{ dia: '2026-12-10', bloco: 'presencial', n: 9 }]);
  assert.deepEqual(diasCheios(negs, '2026-12-03', { blocos: { limite: 9 } }), []);
});

test('próximo passo: outro mês vai para o dia 1º útil, sem hora', () => {
  assert.deepEqual(proximoDe({ mes: '2027-01-01', tipo: 'ligacao' }), { proximo_tipo: 'ligacao', proximo_data: '2027-01-04', proximo_hora: null });
  assert.deepEqual(proximoDe({ data: '2026-12-05', tipo: 'visita', hora: '17:00' }), { proximo_tipo: 'visita', proximo_data: '2026-12-05', proximo_hora: '17:00' });
});

test('operações: nova negociação cria pessoa, empresa, card e interação', () => {
  const ops = opsNovaNegociacao({ pessoa: { nome: ' João ', whatsapp: '64999' }, empresa: { nome: 'Mercado Bom' },
    neg: { origem: 'pap', etapa: 'diagnostico' }, interacao: { anotacao: 'ok' }, proximo: { data: '2026-12-05', tipo: 'ligacao' },
    agora: new Date('2026-12-02T15:00:00Z') });
  assert.deepEqual(ops.map((o) => o.tabela), ['empresas', 'pessoas', 'negociacoes', 'interacoes']);
  const n = ops[2].linha;
  assert.equal(n.titulo, 'Mercado Bom');
  assert.equal(n.contexto, 'PJ');
  assert.equal(n.mes, '2026-12-01');
  assert.equal(n.pessoa_ids[0], ops[1].linha.id);
  assert.equal(ops[1].linha.empresa_id, ops[0].linha.id);
});

test('operações: interação não volta etapa e próximo passo noutro mês leva o card', () => {
  const n = neg({ etapa: 'cotacao' });
  const [a, i] = opsInteracao(n, { etapa: 'abordagem', proximo: { mes: '2027-02-01' } });
  assert.equal(a.linha.etapa, 'cotacao');
  assert.equal(a.linha.mes, '2027-02-01');
  assert.equal(a.linha.proximo_data, '2027-02-01');
  assert.equal(i.linha.resultado, 'sem_avanco');
  assert.equal(opsLevarAdiante(neg({ proximo_data: '2026-12-20' }), '2027-01-01')[0].linha.proximo_data, '2027-01-04');
});

test('operações: perdeu com retomada cria card futuro na mesma etapa, com resumo', () => {
  const n = neg({ id: 'p1', etapa: 'cotacao', empresa_id: 'e1', veiculos: [{ id: 'v', descricao: 'Frota', qtd: 5 }],
    cotacoes: [{ plano: 'OURO', mensalidade: 400 }] });
  const ops = opsPerdeu(n, { motivo: 'Já tem seguro / satisfeito', retomada: { mes: '2027-03-01' }, resumo: 'resumo' });
  assert.equal(ops[0].linha.status, 'perdida');
  const novo = ops.find((o) => o.tabela === 'negociacoes' && o.linha.id !== 'p1').linha;
  assert.equal(novo.etapa, 'cotacao');
  assert.equal(novo.mes, '2027-03-01');
  assert.equal(novo.proximo_data, '2027-03-01');
  assert.equal(novo.origem, 'retomada');
  assert.equal(novo.retomada_de, 'p1');
  assert.equal(novo.cotacoes[0].referencia, true);
  assert.equal(novo.resumo_anterior, 'resumo');
  const g = opsGanhou(neg({ etapa: 'vistoria' }));
  assert.equal(g[0].linha.status, 'ganha');
  assert.equal(g[0].linha.etapa, 'venda');
});

test('resumo simples da negociação', () => {
  const r = resumoSimples(neg({ titulo: 'Transp. Alfa', veiculos: [{ descricao: 'Frota', qtd: 5 }], cotacoes: [{ plano: 'OURO', mensalidade: 470 }] }), {
    pessoas: [{ nome: 'Carlos', papel: 'dono' }], empresa: { situacao: { veiculos: 5, seguradora: 'Porto', vencimento: '2027-03-10' } },
    interacoes: [{ data: '2026-12-01T12:00:00Z', anotacao: 'Gostou do preço, apólice paga' }], motivo: 'Já tem seguro' });
  assert.match(r, /Carlos \(dono\)/);
  assert.match(r, /seguradora Porto/);
  assert.match(r, /vencimento 03\/2027/);
  assert.match(r, /OURO · R\$ 470,00\/mês/);
  assert.match(r, /Gostou do preço/);
  assert.match(r, /Não fechou: Já tem seguro/);
});

test('coach: alertas de organização e ritmo', () => {
  const negs = [
    neg({ id: 'x1' }), // sem próximo passo
    neg({ id: 'x2', mes: '2026-11-01', proximo_data: '2026-12-20' }), // mês passado em aberto
    neg({ id: 'x3', etapa: 'cotacao', proximo_data: '2026-12-20', cotacoes: [{ validade: '2026-12-16' }] }),
  ];
  const a = alertas({ negs, interacoes: [], config: { metas: { vendas: 10 } }, hoje: '2026-12-15' });
  const ids = a.map((x) => x.id);
  assert.ok(ids.includes('sem-proximo'));
  assert.ok(ids.includes('mes-passado'));
  assert.ok(ids.includes('cotacao-vencendo'));
  assert.ok(ids.includes('meta'));
  const r = ritmo(5, 10, '2026-12-01', '2026-12-15');
  assert.ok(r.esperado > 4 && r.esperado < 6);
});

test('coach: queda de produtividade contra a média das últimas 4 semanas', () => {
  const ints = [];
  for (const sem of ['2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30']) {
    for (let k = 0; k < 10; k++) ints.push({ negociacao_id: 'n', data: `${sem}T13:00:00Z` });
  }
  ints.push({ negociacao_id: 'n', data: '2026-12-07T13:00:00Z' });
  const a = alertas({ negs: [], interacoes: ints, config: {}, hoje: '2026-12-10' }); // quinta
  assert.ok(a.some((x) => x.id === 'produtividade'));
});

test('painel: funil acumulado, perdas, atividade e despesas', () => {
  const negs = [
    neg({ etapa: 'cotacao', status: 'perdida', motivo_perda: 'Preço' }),
    neg({ etapa: 'venda', status: 'ganha', veiculos: [{ qtd: 2 }] }),
    neg({ etapa: 'abordagem' }),
    neg({ etapa: 'captacao', mes: '2026-11-01' }),
  ];
  const f = funilDoMes(negs, '2026-12-01');
  assert.deepEqual(f.linhas.map((l) => l.chegaram), [3, 3, 2, 2, 1, 1]);
  assert.equal(f.linhas[5].veiculos, 2);
  assert.deepEqual(motivosDePerda(negs, '2026-12-01'), [['Preço', 1]]);
  const at = atividade(negs, [{ negociacao_id: 'z', data: '2026-12-02T15:00:00Z', etapa: 'abordagem' }], '2026-12-01', '2026-12-31');
  assert.equal(at.captacoes, 4);
  assert.equal(at.abordagens, 1);
  const d = despesasDoPeriodo([{ tipo: 'combustivel', valor: 180, data: '2026-12-03' }, { tipo: 'pedagio', valor: '24.6', data: '2026-12-03' },
    { tipo: 'atividade', data: '2026-12-03' }], '2026-12-01', '2026-12-31');
  assert.equal(d.total, 204.6);
});

test('a Edge Function "cotacao" tem a cópia atual do leitor', async () => {
  const { ORIGEM, DESTINO } = await import('../scripts/copiar-lib-cotacao.mjs');
  assert.equal(readFileSync(DESTINO, 'utf8'), readFileSync(ORIGEM, 'utf8'), 'rode: node scripts/copiar-lib-cotacao.mjs');
});

test('metas: só a de placas; o resto sai das taxas de cada passagem', async () => {
  const { metasPorEtapa, conversaoTotal, metaPlacas, taxasReais } = await import('../lib/novo/metas.js');
  const m = metasPorEtapa({ placas: 15 });
  assert.equal(m.venda, 15);
  assert.equal(m.vistoria, 17);   // 15 / 0,9
  assert.equal(m.cotacao, 56);    // / 0,3
  assert.equal(m.diagnostico, 93); // / 0,6
  assert.equal(m.abordagem, 133); // / 0,7
  assert.equal(m.captacao, 189);  // 15 / (0,9·0,3·0,6·0,7·0,7)
  assert.ok(Math.abs(conversaoTotal({}) - 0.7 * 0.7 * 0.6 * 0.3 * 0.9) < 1e-9);
  const t30 = { abordagem: 0.3, diagnostico: 0.3, cotacao: 0.3, vistoria: 0.3, venda: 0.3 };
  assert.equal(metasPorEtapa({ placas: 15, taxas: t30 }).captacao, 6173);
  assert.equal(metaPlacas({ vendas: 15, captacoes: 400 }), 15); // compatível com a configuração antiga
  assert.equal(metasPorEtapa({}), null);
  const negs = Array.from({ length: 10 }, (_, i) => neg({ etapa: i < 5 ? 'abordagem' : 'cotacao' }));
  const r = taxasReais(negs, '2026-12-01');
  assert.equal(r.abordagem, 1);
  assert.equal(r.diagnostico, 0.5);
});

test('campos de número: digitação livre, correção ao sair do campo', async () => {
  const { lerNumero, corrigirNumero } = await import('../lib/numero.js');
  assert.equal(lerNumero('12,5'), 12.5);
  assert.equal(lerNumero('1.234,56'), 1234.56);
  assert.equal(lerNumero(''), null);
  assert.equal(lerNumero('abc'), null);
  const taxa = { min: 1, max: 100 };
  assert.equal(corrigirNumero('', taxa), 1);       // vazio → 1
  assert.equal(corrigirNumero('750', taxa), 100);  // acima → 100
  assert.equal(corrigirNumero('0', taxa), 1);
  assert.equal(corrigirNumero('35', taxa), 35);
  assert.equal(corrigirNumero('', { min: 0, vazio: 'nulo' }), null); // opcional continua vazio
  assert.equal(corrigirNumero('93,656', { min: 0, decimal: true }), 93.66);
});

test('metas atreladas ao mês: cada mês a sua; sem meta própria, herda a do último mês definido', async () => {
  const { metasDoMes, comMetaDoMes, metasPorEtapa } = await import('../lib/novo/metas.js');
  let m = { vendas: 15, captacoes: 400 }; // configuração antiga (sem mês)
  assert.equal(metasDoMes(m, '2026-12-01').placas, 15);
  assert.equal(metasDoMes(m, '2026-12-01').herdadaDe, 'anterior');
  m = comMetaDoMes(m, '2026-12-01', { placas: 20 });
  assert.equal(m.vendas, undefined);
  assert.equal(metasDoMes(m, '2026-12-01').placas, 20);
  assert.equal(metasDoMes(m, '2026-12-01').herdadaDe, null);
  assert.equal(metasDoMes(m, '2027-02-01').placas, 20);           // herda dezembro
  assert.equal(metasDoMes(m, '2027-02-01').herdadaDe, '2026-12-01');
  m = comMetaDoMes(m, '2027-01-01', { placas: 30, taxas: { venda: 0.5 } });
  assert.equal(metasDoMes(m, '2026-12-01').placas, 20);           // dezembro não muda
  assert.equal(metasDoMes(m, '2027-03-01').placas, 30);
  assert.equal(metasPorEtapa(metasDoMes(m, '2027-01-01')).vistoria, 60); // 30 / 0,5
  assert.equal(metasDoMes({}, '2026-12-01').placas, null);
});

test('formalizar sem IA: tira vícios de fala e acerta pontuação, sem mudar o sentido', async () => {
  const { formalizarSimples } = await import('../lib/novo/formalizar.js');
  assert.equal(formalizarSimples('aí ele falou né que tá satisfeito com a porto tipo assim mas que que vence em março'),
    'Ele falou que tá satisfeito com a porto mas que vence em março.');
  assert.equal(formalizarSimples('  hã quer cotação do onix . vai ver com a esposa'), 'Quer cotação do onix. Vai ver com a esposa.');
  assert.equal(formalizarSimples('Tipo de veículo: caminhão'), 'Tipo de veículo: caminhão.');
  assert.equal(formalizarSimples(''), '');
});

test('editar anotação guarda a primeira versão (transcrição) uma vez só', async () => {
  const { opsEditarAnotacao } = await import('../lib/novo/operacoes.js');
  const i = { id: 'i1', negociacao_id: 'n', anotacao: 'aí ele falou né', anotacao_bruta: null, privada: false };
  const [a] = opsEditarAnotacao(i, { anotacao: 'Ele falou.' });
  assert.equal(a.linha.anotacao, 'Ele falou.');
  assert.equal(a.linha.anotacao_bruta, 'aí ele falou né');
  const [b] = opsEditarAnotacao(a.linha, { anotacao: 'Ele falou que sim.' });
  assert.equal(b.linha.anotacao_bruta, 'aí ele falou né');
  assert.ok(b.linha.editada_em);
});

test('data do contato: hoje por padrão, dia passado ao meio-dia, hora quando informada, nunca no futuro', async () => {
  const { momentoDoContato, opsInteracao } = await import('../lib/novo/operacoes.js');
  const agora = new Date(2026, 11, 3, 15, 40);
  assert.equal(momentoDoContato('2026-12-03', null, agora), agora);
  assert.equal(momentoDoContato('2026-12-01', null, agora).getHours(), 12);
  assert.equal(momentoDoContato('2026-12-01', '09:15', agora).getMinutes(), 15);
  assert.equal(momentoDoContato('2026-12-05', null, agora), agora);          // futuro → agora
  assert.equal(momentoDoContato('2026-12-03', '18:00', agora), agora);       // hora futura → agora
  const [, i] = opsInteracao({ id: 'n', etapa: 'captacao', mes: '2026-12-01' }, { quando: new Date(2026, 11, 1, 9, 15) });
  assert.equal(new Date(i.linha.data).getDate(), 1);
});

test('próximo dia útil; card sem próximo passo é pendência; remarcar não muda etapa nem conta como contato', async () => {
  const { proximoDiaUtil } = await import('../lib/novo/tempo.js');
  const { contarAtividades } = await import('../lib/novo/agenda.js');
  const { opsRemarcar } = await import('../lib/novo/operacoes.js');
  const { atividade } = await import('../lib/novo/painel.js');
  assert.equal(proximoDiaUtil('2026-12-02'), '2026-12-03'); // quarta → quinta
  assert.equal(proximoDiaUtil('2026-12-04'), '2026-12-07'); // sexta → segunda
  assert.equal(proximoDiaUtil('2026-12-24'), '2026-12-28'); // pula o Natal e o fim de semana
  const c = contarAtividades([neg({ id: 'a' }), neg({ id: 'b', proximo_data: '2026-12-02' }), neg({ id: 'c', status: 'perdida' })], '2026-12-02');
  assert.deepEqual(c, { total: 2, atrasadas: 0, semProximo: 1 });
  const ops = opsRemarcar(neg({ id: 'r', etapa: 'abordagem' }), { tipo: 'ligacao', data: '2026-12-03' }, undefined, { motivo: 'Não atendeu' });
  assert.equal(ops[0].linha.etapa, 'abordagem');
  assert.equal(ops[1].linha.resultado, 'adiada');
  assert.equal(opsRemarcar(neg({ id: 'r' }), { tipo: 'ligacao', data: '2026-12-03' }).length, 1);
  const at = atividade([], [{ negociacao_id: 'r', data: '2026-12-02T15:00:00Z', resultado: 'adiada' }, { negociacao_id: 'r', data: '2026-12-02T16:00:00Z', resultado: 'sem_avanco' }], '2026-12-01', '2026-12-31');
  assert.equal(at.interacoes, 1);
});

// ---- Painel (dez/2026) ----
import { valorAdesao, adesaoPadrao, chegadas, feitoNoPeriodo, metasDoVelocimetro, funilMetas, conversoes, fontes, quadroGeral, chanceDeVenda, resumoDoPeriodo, metaNoPeriodo, diasUteisEntre, somaPrevista } from '../lib/novo/dashboard.js';
import { taxasDe as taxasDeP } from '../lib/novo/metas.js';
import { anonimizar, materialLeitura, porPerfil } from '../lib/novo/leitura.js';

const N = (id, x) => ({ id, origem: 'pap', etapa: 'captacao', status: 'aberta', mes: '2026-12-01', criado_em: '2026-12-01T12:00:00Z', veiculos: [], ...x });
const I = (negociacao_id, data, etapa, resultado = 'avancou') => ({ negociacao_id, data, etapa, resultado });
const UTEIS = [1, 2, 3, 4, 5];
const METAS = { meses: { '2026-12-01': { placas: 15 } } };

test('painel: adesão por veículo (padrão 400, quantidade, valor próprio)', () => {
  assert.equal(adesaoPadrao({}), 400);
  assert.equal(adesaoPadrao({ adesao_padrao: 350 }), 350);
  assert.equal(valorAdesao({ veiculos: [{ qtd: 2 }, { qtd: 1, adesao: 600 }, { qtd: 1, adesao: 0 }] }), 2 * 400 + 600 + 0);
  assert.equal(valorAdesao({ veiculos: [{ qtd: 3, adesao: '' }] }, 300), 900);
});

test('painel: meta do período (mês inteiro = meta; pedaço = meta ÷ 20 × dias úteis) e esperado exato', () => {
  assert.equal(diasUteisEntre('2026-12-01', '2026-12-02', UTEIS), 2);
  assert.equal(metaNoPeriodo(METAS, 'venda', '2026-12-01', '2026-12-31', UTEIS), 15);
  assert.equal(metaNoPeriodo(METAS, 'venda', '2026-12-01', '2026-12-02', UTEIS), 1.5);
  assert.equal(metaNoPeriodo(METAS, 'venda', '2026-12-01', '2026-11-30', UTEIS), 0);
  // 2 dias úteis concluídos (1º e 2) no dia 3: esperado 1,5 placa; projeção exata.
  const f = funilMetas({ negs: [], interacoes: [], metas: METAS, ini: '2026-12-01', fim: '2026-12-31', hoje: '2026-12-03', dias: UTEIS });
  const v = f.find((l) => l.etapa === 'venda');
  assert.equal(v.meta, 15); assert.equal(v.esperado, 1.5); assert.equal(v.projecao, 0); assert.equal(v.situacao, 'abaixo');
  const c = f.find((l) => l.etapa === 'captacao');
  assert.ok(Number.isInteger(c.meta) && c.esperado > 0 && !Number.isInteger(c.esperado));
  // Período livre dentro do mês: meta proporcional, arredondada para cima.
  const p = funilMetas({ negs: [], interacoes: [], metas: METAS, ini: '2026-12-01', fim: '2026-12-11', hoje: '2026-12-20', dias: UTEIS });
  assert.equal(p.find((l) => l.etapa === 'venda').meta, Math.ceil(15 / 20 * 9));
});

test('painel: chegadas por etapa e feito no período (venda em placas, remarcar e retomada não contam)', () => {
  const negs = [
    N('a', { etapa: 'cotacao' }),
    N('b', { etapa: 'venda', status: 'ganha', encerrada_em: '2026-12-03T15:00:00Z', veiculos: [{ qtd: 3 }] }),
    N('r', { origem: 'retomada', etapa: 'cotacao', criado_em: '2026-12-02T12:00:00Z' }),
  ];
  const ints = [
    I('a', '2026-12-01T13:00:00Z', 'abordagem', 'criada'), I('a', '2026-12-02T13:00:00Z', 'cotacao'),
    I('a', '2026-12-03T13:00:00Z', 'cotacao', 'adiada'),
    I('b', '2026-12-01T14:00:00Z', 'abordagem', 'criada'), I('b', '2026-12-03T15:00:00Z', 'venda', 'ganha'),
    I('r', '2026-12-02T12:00:00Z', 'cotacao', 'criada'),
  ];
  const ch = chegadas(negs, ints);
  assert.equal(ch.get('a').diagnostico, '2026-12-02'); // pulou etapas: conta como chegada
  assert.equal(ch.get('r'), undefined);
  assert.equal(feitoNoPeriodo(negs, ints, 'captacao', '2026-12-01', '2026-12-31'), 2);
  assert.equal(feitoNoPeriodo(negs, ints, 'cotacao', '2026-12-01', '2026-12-31'), 2);
  assert.equal(feitoNoPeriodo(negs, ints, 'venda', '2026-12-01', '2026-12-31'), 3);
  assert.equal(feitoNoPeriodo(negs, ints, 'venda', '2026-12-01', '2026-12-02'), 0);
  assert.deepEqual(metasDoVelocimetro(20), { mes: 20, semana: 5, dia: 1 });
  const f = funilMetas({ negs, interacoes: ints, metas: METAS, ini: '2026-12-01', fim: '2026-12-31', hoje: '2026-12-15', dias: UTEIS });
  const v = f.find((l) => l.etapa === 'venda');
  assert.equal(v.feito, 3); assert.equal(v.esperado, 15 / 20 * 10);
  assert.equal(v.projecao, (3 / 11) * 22); // 11 dias úteis até hoje, 22 no mês (25/12 é feriado)
});

test('painel: conversões no período (base mínima 3) e gargalo', () => {
  const negs = []; const ints = [];
  for (let k = 0; k < 10; k++) {
    negs.push(N(`c${k}`));
    if (k < 8) ints.push(I(`c${k}`, '2026-12-02T12:00:00Z', 'abordagem'));
    if (k < 2) ints.push(I(`c${k}`, '2026-12-03T12:00:00Z', 'diagnostico'));
  }
  const c = conversoes(negs, ints, '2026-12-01', '2026-12-31', {});
  const ab = c.linhas.find((l) => l.para === 'abordagem');
  assert.equal(ab.real, 0.8); assert.equal(ab.alvo, 0.7); assert.equal(ab.base, 10);
  assert.equal(c.gargalo.para, 'diagnostico'); // 2/8 = 25% contra 70%
  assert.equal(c.linhas.find((l) => l.para === 'cotacao').real, null); // base 2: poucos dados
  // Fora do período não conta.
  assert.equal(conversoes(negs, ints, '2026-11-01', '2026-11-30', {}).linhas[0].base, 0);
});

test('painel: fontes de captação no período (sem retomada)', () => {
  const negs = [
    N('1'), N('2', { etapa: 'cotacao' }), N('3', { status: 'ganha', etapa: 'venda', veiculos: [{ qtd: 2 }] }),
    N('4', { origem: 'visita', criado_em: '2026-10-05T12:00:00Z' }), N('5', { origem: 'retomada' }),
  ];
  const m = fontes(negs, '2026-12-01', '2026-12-31');
  assert.equal(m.length, 1);
  assert.deepEqual([m[0].entraram, m[0].cotacao, m[0].vendas, m[0].placas], [3, 2, 1, 2]);
  assert.equal(fontes(negs, '2026-10-01', '2026-12-31').find((f) => f.origem === 'visita').rotulo, 'Visita à empresa');
});

test('painel: quadro geral com adesões, despesas, projeções e perspectiva', () => {
  const negs = [
    N('g', { status: 'ganha', etapa: 'venda', encerrada_em: '2026-12-02T15:00:00Z', veiculos: [{ qtd: 2, adesao: 500 }], valor_mensal: 300 }),
    N('d', { etapa: 'diagnostico', veiculos: [{ qtd: 1 }] }),
    N('c', { etapa: 'captacao', veiculos: [{ qtd: 5 }] }),
  ];
  const diario = [{ data: '2026-12-02', tipo: 'pedagio', valor: 50 }, { data: '2026-12-02', tipo: 'atividade' }];
  const d = quadroGeral({ negs, diario, metas: { ...METAS, meses: { '2026-12-01': { placas: 10 } } }, padrao: 400, ini: '2026-12-01', fim: '2026-12-31', hoje: '2026-12-15', dias: UTEIS });
  assert.equal(d.receita, 1000); assert.equal(d.despesas, 50); assert.equal(d.resultado, 950); assert.equal(d.mediaPlaca, 500);
  assert.equal(d.seMeta.receita, 5000);
  assert.equal(d.noRitmo.placas, (2 / 11) * 22);
  assert.equal(d.perspectiva.valor, 400); assert.equal(d.perspectiva.negociacoes, 1);
  const t = taxasDeP({});
  assert.ok(Math.abs(d.perspectiva.ponderado - 400 * chanceDeVenda('diagnostico', t)) < 1e-9);
  assert.ok(Math.abs(chanceDeVenda('vistoria', t) - 0.9) < 1e-9);
  // Venda fora do período não entra.
  assert.equal(quadroGeral({ negs, diario, metas: METAS, ini: '2026-12-03', fim: '2026-12-31', hoje: '2026-12-15', dias: UTEIS }).receita, 0);
  // Card agendado para um mês à frente (retomada) não está na mesa.
  const comFuturo = [...negs, N('r', { origem: 'retomada', etapa: 'cotacao', mes: '2028-01-01', veiculos: [{ qtd: 1 }] })];
  assert.equal(quadroGeral({ negs: comFuturo, diario, metas: METAS, ini: '2026-12-01', fim: '2026-12-31', hoje: '2026-12-15', dias: UTEIS }).perspectiva.negociacoes, 1);
});

test('painel: período "Hoje" tem esperado = meta do dia; soma prevista ignora perdidas', () => {
  const f = funilMetas({ negs: [], interacoes: [], metas: METAS, ini: '2026-12-03', fim: '2026-12-03', hoje: '2026-12-03', dias: UTEIS });
  const v = f.find((l) => l.etapa === 'venda');
  assert.equal(v.meta, 1); assert.equal(v.esperado, 0.75); assert.equal(v.situacao, 'abaixo');
  const cards = [N('a', { veiculos: [{ qtd: 1 }] }), N('p', { status: 'perdida', veiculos: [{ qtd: 1 }] }), N('g', { status: 'ganha', veiculos: [{ qtd: 2, adesao: 500 }] })];
  assert.equal(somaPrevista(cards, 400), 400 + 1000);
});

test('painel: resumo do período (captados PF/PJ e canal, vendas, perdas, despesas) e fatos do dia sem nomes', () => {
  const hoje = '2026-12-03';
  const negs = [
    N('a', { titulo: 'Empresa A', contexto: 'PJ', origem: 'pap', criado_em: '2026-12-03T13:00:00Z' }),
    N('b', { titulo: 'Fulano', contexto: 'PF', origem: 'visita', criado_em: '2026-12-03T14:00:00Z', status: 'perdida', motivo_perda: 'Preço', encerrada_em: '2026-12-03T15:00:00Z' }),
    N('c', { titulo: 'Empresa C', contexto: 'PJ', origem: 'pap', criado_em: '2026-12-01T14:00:00Z', status: 'ganha', etapa: 'venda', encerrada_em: '2026-12-03T16:00:00Z', veiculos: [{ qtd: 2, adesao: 500 }] }),
    N('r', { titulo: 'Fulano', origem: 'retomada', etapa: 'cotacao', mes: '2027-03-01', criado_em: '2026-12-03T15:00:00Z' }),
  ];
  const ints = [I('a', '2026-12-03T13:00:00Z', 'captacao', 'criada'), I('b', '2026-12-03T15:00:00Z', 'captacao', 'perdida'), I('a', '2026-12-03T16:00:00Z', 'abordagem', 'adiada')];
  const diario = [{ data: hoje, tipo: 'pedagio', valor: 30 }];
  const funil = funilMetas({ negs, interacoes: ints, metas: METAS, ini: hoje, fim: hoje, hoje, dias: UTEIS });
  const d = quadroGeral({ negs, diario, metas: METAS, ini: hoje, fim: hoje, hoje, dias: UTEIS });
  const r = resumoDoPeriodo({ negs, interacoes: ints, diario, padrao: 400, ini: hoje, fim: hoje, funil, d });
  assert.deepEqual(r.captados.map((x) => x.titulo), ['Fulano', 'Empresa A']); // mais recentes primeiro
  assert.deepEqual(r.porContexto, [['PF', 1], ['PJ', 1]]);
  assert.deepEqual(r.porOrigem.map(([k]) => k).sort(), ['PAP', 'Visita à empresa'].sort());
  assert.equal(r.contatos, 2);
  assert.deepEqual(r.vendas, { negociacoes: 1, placas: 2, adesao: 1000, nomes: ['Empresa C'] });
  assert.deepEqual(r.perdidas, { total: 1, motivos: [['Preço', 1]] });
  assert.equal(r.retomadas, 1);
  assert.equal(r.despesas.total, 30);
});

test('leitura do gestor: material anônimo (nomes, telefone, placa), sem anotação privada, contas por perfil', () => {
  assert.equal(anonimizar('Falei com Maria Souza (64) 99999-1234, placa ABC1D23, maria@x.com', [['Maria Souza', 'Lead 1'], ['Maria', 'Lead 1'], ['Souza', 'Lead 1']]),
    'Falei com Lead 1 [telefone], placa [placa], [e-mail]');
  const negs = [
    N('a', { titulo: 'Transportes Alfa', contexto: 'PJ', origem: 'visita', empresa_id: 'e1', criado_em: '2026-12-02T13:00:00Z', etapa: 'cotacao',
      veiculos: [{ tipo: 'empresa', qtd: 3, descricao: 'Strada' }] }),
    N('b', { titulo: 'Joao', contexto: 'PF', origem: 'pap', pessoa_ids: ['p1'], criado_em: '2026-12-03T13:00:00Z', status: 'perdida', motivo_perda: 'Preço' }),
    N('velho', { criado_em: '2026-10-01T13:00:00Z' }),
  ];
  const ints = [
    I('a', '2026-12-02T13:00:00Z', 'captacao', 'criada'),
    { ...I('a', '2026-12-03T13:00:00Z', 'cotacao'), anotacao: 'Dono da Transportes Alfa acha o seguro caro; Joao indicou' },
    { ...I('b', '2026-12-03T14:00:00Z', 'abordagem'), anotacao: 'segredo meu', privada: true },
  ];
  const m = materialLeitura({ negs, interacoes: ints, ini: '2026-12-01', fim: '2026-12-31',
    pessoasPorId: new Map([['p1', { nome: 'Joao Pereira' }]]),
    empresasPorId: new Map([['e1', { nome: 'Transportes Alfa', situacao: { veiculos: 3, segurados: 1, seguradora: 'Porto' } }]]) });
  assert.equal(m.negociacoes.length, 2, 'só o que entrou ou teve contato no período');
  const json = JSON.stringify(m);
  assert.ok(!json.includes('Transportes Alfa') && !json.includes('Joao') && !json.includes('segredo'), json);
  const a = m.negociacoes.find((x) => x.cliente === 'PJ');
  assert.equal(a.chegou_ate, 'Cotação');
  assert.equal(a.protecao_atual.seguradora, 'Porto');
  assert.deepEqual(a.veiculos, [{ uso: 'trabalho', qtd: 3, modelo: 'Strada' }]);
  assert.match(a.historico.at(-1).anotacao, /Dono da Lead \d acha o seguro caro; Lead \d indicou/);
  const p = porPerfil(negs, ints, '2026-12-01', '2026-12-31');
  assert.deepEqual(p.map((x) => [x.perfil, x.entraram, x.cotacao, x.perdidas]).sort(), [['PF · PAP', 1, 0, 1], ['PJ · Visita à empresa', 1, 1, 0]]);
});
