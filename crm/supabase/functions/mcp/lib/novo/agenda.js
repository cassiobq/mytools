// Agenda em dois níveis: blocos de tempo (só no CRM) e compromissos com hora marcada (vão para o Google Agenda).
// Follow-up "só com o dia" cai no bloco pela natureza: presencial de manhã, escritório à tarde.
import { blocoDoTipo, tipo } from './funil.js';
import { quando } from '../agenda.js';

export const BLOCOS_PADRAO = { dias: [1, 2, 3, 4, 5], presencial: ['09:00', '12:00'], escritorio: ['14:00', '17:00'], limite: 8 };
export const blocosDe = (config) => ({ ...BLOCOS_PADRAO, ...(config?.blocos || {}) });

export const abertas = (negs) => negs.filter((n) => n.status === 'aberta');

// O que está marcado para um dia.
export function doDia(negs, dia) {
  const lista = abertas(negs).filter((n) => n.proximo_data === dia);
  const compromissos = lista.filter((n) => n.proximo_hora)
    .sort((a, b) => String(a.proximo_hora).localeCompare(String(b.proximo_hora)));
  const sem = lista.filter((n) => !n.proximo_hora).sort((a, b) => a.titulo.localeCompare(b.titulo));
  return {
    compromissos,
    presencial: sem.filter((n) => blocoDoTipo(n.proximo_tipo) === 'presencial'),
    escritorio: sem.filter((n) => blocoDoTipo(n.proximo_tipo) === 'escritorio'),
  };
}

export const atrasadas = (negs, hoje) => abertas(negs).filter((n) => n.proximo_data && n.proximo_data < hoje)
  .sort((a, b) => a.proximo_data.localeCompare(b.proximo_data));

// Ícone de atividades: o que é de hoje + o que ficou para trás. Zera quando tudo foi registrado ou remarcado.
// Card aberto sem próximo passo também é pendência: precisa de um próximo passo (ou ser marcado como perdido).
export const semProximo = (negs) => abertas(negs).filter((n) => !n.proximo_data);
export function contarAtividades(negs, hoje) {
  const a = abertas(negs).filter((n) => n.proximo_data && n.proximo_data <= hoje);
  const sem = semProximo(negs).length;
  return { total: a.length + sem, atrasadas: a.filter((n) => n.proximo_data < hoje).length, semProximo: sem };
}

// Blocos que passaram do limite nos próximos dias: [{dia, bloco, n}]
export function diasCheios(negs, hoje, config, dias = 14) {
  const b = blocosDe(config);
  const cont = new Map();
  for (const n of abertas(negs)) {
    if (!n.proximo_data || n.proximo_data < hoje || n.proximo_hora) continue;
    const chave = `${n.proximo_data}|${blocoDoTipo(n.proximo_tipo)}`;
    cont.set(chave, (cont.get(chave) || 0) + 1);
  }
  const limite = Number(b.limite) || 8;
  const fim = new Date(`${hoje}T12:00:00`);
  fim.setDate(fim.getDate() + dias);
  return [...cont.entries()].map(([k, n]) => { const [dia, bloco] = k.split('|'); return { dia, bloco, n }; })
    .filter((x) => x.n > limite && new Date(`${x.dia}T12:00:00`) <= fim)
    .sort((a, b) => a.dia.localeCompare(b.dia));
}

// Compromisso com hora → dados para o botão "Adicionar ao Google Agenda".
export function compromissoDe(n, pessoas = [], duracaoMin = 30) {
  if (!n?.proximo_data || !n?.proximo_hora) return null;
  const inicio = quando(n.proximo_data, String(n.proximo_hora).slice(0, 5));
  const nomes = pessoas.map((p) => [p.nome, p.whatsapp].filter(Boolean).join(' · ')).join('\n');
  return {
    titulo: `${tipo(n.proximo_tipo).rotulo} – ${n.titulo}`,
    inicio,
    fim: new Date(inicio.getTime() + duracaoMin * 60000),
    detalhes: [nomes, 'Marcado pelo Micro CRM'].filter(Boolean).join('\n'),
    local: n.titulo,
  };
}
