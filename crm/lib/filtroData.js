// Filtro de período da tela Empresas. A empresa aparece no período se:
//   - tem próximo passo marcado dentro dele, ou
//   - não tem nada agendado (aparece sempre, para cobrar um agendamento), ou
//   - está atrasada (data marcada antes de hoje e ainda não cumprida).
// Some quem só tem atividade marcada para depois do período (ex.: vencimento lá na frente).
import { hojeISO, paraISO, deISO } from './datas.js';

export const ATALHOS_PERIODO = [
  { valor: 'mes', rotulo: 'Este mês' },
  { valor: 'mes_passado', rotulo: 'Mês passado' },
  { valor: 'datas', rotulo: 'Escolher datas' },
  { valor: 'tudo', rotulo: 'Tudo' },
];

const nomeMes = (iso) => {
  const t = deISO(iso).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return t.charAt(0).toUpperCase() + t.slice(1);
};
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

function mes(iso, deslocar = 0) {
  const d = deISO(iso);
  const de = paraISO(new Date(d.getFullYear(), d.getMonth() + deslocar, 1));
  const ate = paraISO(new Date(d.getFullYear(), d.getMonth() + deslocar + 1, 0)); // último dia do mês
  return { de, ate, rotulo: nomeMes(de) };
}

// { de, ate, rotulo } do atalho escolhido, ou null para "Tudo" (e para datas inválidas).
export function periodoDoFiltro(valor, { de = '', ate = '' } = {}, hoje = hojeISO()) {
  if (valor === 'mes') return mes(hoje);
  if (valor === 'mes_passado') return mes(hoje, -1);
  if (valor === 'datas') {
    if (!de || !ate || de > ate) return null;
    return { de, ate, rotulo: de === ate ? ddmm(de) : `${ddmm(de)} a ${ddmm(ate)}${de.slice(0, 4) !== ate.slice(0, 4) ? ` (${de.slice(0, 4)}–${ate.slice(0, 4)})` : ''}` };
  }
  return null;
}

export const semAgendamento = (l) => !l.data_proximo_passo;

export function noPeriodo(l, periodo, hoje = hojeISO()) {
  if (!periodo) return true;
  const d = l.data_proximo_passo;
  if (!d) return true;
  if (d >= periodo.de && d <= periodo.ate) return true;
  return d < hoje; // atrasado
}
