import { test } from 'node:test';
import assert from 'node:assert/strict';
import { periodoDoFiltro, noPeriodo, semAgendamento } from '../lib/filtroData.js';

const hoje = '2026-12-02';
const L = (data) => ({ id: data || 'x', data_proximo_passo: data || null });

test('filtro de período: atalhos, virada de mês e de ano, datas inválidas', () => {
  assert.deepEqual(periodoDoFiltro('mes', {}, hoje), { de: '2026-12-01', ate: '2026-12-31', rotulo: 'Dezembro de 2026' });
  assert.deepEqual(periodoDoFiltro('mes_passado', {}, hoje), { de: '2026-11-01', ate: '2026-11-30', rotulo: 'Novembro de 2026' });
  assert.deepEqual(periodoDoFiltro('mes_passado', {}, '2027-01-15'), { de: '2026-12-01', ate: '2026-12-31', rotulo: 'Dezembro de 2026' });
  assert.equal(periodoDoFiltro('mes', {}, '2028-02-10').ate, '2028-02-29'); // ano bissexto
  assert.equal(periodoDoFiltro('tudo', {}, hoje), null);
  assert.deepEqual(periodoDoFiltro('datas', { de: '2026-12-05', ate: '2026-12-20' }, hoje), { de: '2026-12-05', ate: '2026-12-20', rotulo: '05/12 a 20/12' });
  assert.equal(periodoDoFiltro('datas', { de: '2026-12-20', ate: '2027-01-10' }, hoje).rotulo, '20/12 a 10/01 (2026–2027)');
  assert.equal(periodoDoFiltro('datas', { de: '2026-12-20', ate: '2026-12-05' }, hoje), null); // De depois de Até
  assert.equal(periodoDoFiltro('datas', { de: '2026-12-20' }, hoje), null);
});

test('filtro de período: quem aparece', () => {
  const dez = periodoDoFiltro('mes', {}, hoje);
  assert.equal(noPeriodo(L('2026-12-15'), dez, hoje), true); // marcado no mês
  assert.equal(noPeriodo(L('2026-12-31'), dez, hoje), true); // último dia
  assert.equal(noPeriodo(L(null), dez, hoje), true); // sem agendamento
  assert.equal(noPeriodo(L('2026-11-20'), dez, hoje), true); // atrasado
  assert.equal(noPeriodo(L('2027-03-01'), dez, hoje), false); // vencimento lá na frente
  assert.equal(noPeriodo(L('2027-01-01'), dez, hoje), false);
  assert.equal(noPeriodo(L('2027-03-01'), null, hoje), true); // Tudo
  // Mês passado: o que estava marcado em novembro (e não foi cumprido) é atrasado; dezembro em diante fica de fora
  const nov = periodoDoFiltro('mes_passado', {}, hoje);
  assert.equal(noPeriodo(L('2026-11-10'), nov, hoje), true);
  assert.equal(noPeriodo(L('2026-12-10'), nov, hoje), false);
  assert.equal(noPeriodo(L('2026-12-01'), nov, hoje), true); // ontem, atrasado
  assert.equal(semAgendamento(L(null)), true);
  assert.equal(semAgendamento(L('2026-12-15')), false);
});
