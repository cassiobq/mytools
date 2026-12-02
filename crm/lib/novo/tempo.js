// Meses do quadro, dia 1º útil e dias úteis (para o ritmo da meta). Datas como "AAAA-MM-DD".
import { deISO, paraISO, somarDias } from '../datas.js';

export const mesDe = (iso) => `${String(iso).slice(0, 7)}-01`;

export function somarMeses(mesIso, n) {
  const d = deISO(mesIso);
  return paraISO(new Date(d.getFullYear(), d.getMonth() + n, 1));
}

export function rotuloMes(mesIso) {
  const d = deISO(mesIso);
  const s = d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// Feriados nacionais de data fixa (os móveis não caem em dia 1º; para o ritmo, uma aproximação basta).
const FERIADOS = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'];
export const ehDiaUtil = (iso, dias = [1, 2, 3, 4, 5]) => dias.includes(deISO(iso).getDay()) && !FERIADOS.includes(String(iso).slice(5, 10));

// Próximo dia útil depois de hoje (padrão do próximo passo).
export function proximoDiaUtil(hoje, dias) {
  let d = somarDias(hoje, 1);
  for (let i = 0; i < 10 && !ehDiaUtil(d, dias); i++) d = somarDias(d, 1);
  return d;
}

// "Jogou para outro mês" → dia 1º do mês (ou o primeiro dia útil, se o 1º cair em fim de semana/feriado).
export function primeiroDiaUtil(mesIso, dias) {
  let d = mesDe(mesIso);
  for (let i = 0; i < 10 && !ehDiaUtil(d, dias); i++) d = somarDias(d, 1);
  return d;
}

export function diasUteisDoMes(mesIso, dias) {
  const fim = somarMeses(mesIso, 1);
  let n = 0;
  for (let d = mesDe(mesIso); d < fim; d = somarDias(d, 1)) if (ehDiaUtil(d, dias)) n++;
  return n;
}

// Dias úteis já passados no mês, contando hoje.
export function diasUteisAte(mesIso, hoje, dias) {
  const fim = hoje < somarMeses(mesIso, 1) ? somarDias(hoje, 1) : somarMeses(mesIso, 1);
  let n = 0;
  for (let d = mesDe(mesIso); d < fim; d = somarDias(d, 1)) if (ehDiaUtil(d, dias)) n++;
  return n;
}

export const diasEntre = (a, b) => Math.round((deISO(b) - deISO(a)) / 86400000);
export const isoDoInstante = (ts) => paraISO(new Date(ts));
