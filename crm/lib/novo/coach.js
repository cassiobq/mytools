// Assistente (mini coach): alertas de ritmo e organização calculados por regras — sem IA, na hora, sem custo.
// Nunca diz COMO negociar; só aponta prazo, ritmo e organização. Cada alerta some quando a situação deixa de existir.
import { abertas, diasCheios } from './agenda.js';
import { ultimaCotacao, totalVeiculos } from './funil.js';
import { mesDe, diasEntre, isoDoInstante, diasUteisDoMes, diasUteisAte, somarMeses } from './tempo.js';
import { formatarData, somarDias, inicioDaSemana } from '../datas.js';
import { metasPorEtapa, metasDoMes } from './metas.js';

const ultimaInteracao = (n, porNeg) => {
  const xs = porNeg.get(n.id) || [];
  let ult = n.criado_em;
  for (const i of xs) if (String(i.data) > String(ult)) ult = i.data;
  return ult ? isoDoInstante(ult) : null;
};

export function porNegociacao(interacoes) {
  const m = new Map();
  for (const i of interacoes) { if (!m.has(i.negociacao_id)) m.set(i.negociacao_id, []); m.get(i.negociacao_id).push(i); }
  return m;
}

// Atividade (interações registradas) por semana, das últimas `semanas` antes da semana de hoje.
export function atividadeSemanal(interacoes, hoje, semanas = 4) {
  const atual = inicioDaSemana(hoje);
  const conta = (ini) => { const fim = somarDias(ini, 7); return interacoes.filter((i) => { const d = isoDoInstante(i.data); return d >= ini && d < fim && i.resultado !== 'adiada' && i.resultado !== 'apoio'; }).length; };
  const anteriores = [];
  for (let k = 1; k <= semanas; k++) anteriores.push(conta(somarDias(atual, -7 * k)));
  return { atual: conta(atual), anteriores, media: anteriores.reduce((a, b) => a + b, 0) / semanas };
}

export function vendasDoMes(negs, mes) {
  const ganhas = negs.filter((n) => n.status === 'ganha' && n.mes === mes);
  return { vendas: ganhas.length, ganhas };
}

// Resultado esperado para hoje, proporcional aos dias úteis passados.
export function ritmo(feito, meta, mes, hoje, dias) {
  if (!meta) return null;
  const total = diasUteisDoMes(mes, dias);
  const passados = diasUteisAte(mes, hoje, dias);
  const esperado = total ? (meta * passados) / total : 0;
  const projecao = passados ? Math.round((feito / passados) * total) : 0;
  return { feito, meta, esperado, projecao, pct: meta ? feito / meta : 0, fracaoMes: total ? passados / total : 0 };
}

export function alertas({ negs, interacoes, config, hoje, veiculosDe = totalVeiculos }) {
  const out = [];
  const porNeg = porNegociacao(interacoes);
  const abs = abertas(negs);
  const mes = mesDe(hoje);
  const dias = config?.blocos?.dias || [1, 2, 3, 4, 5];
  const diasFrio = Number(config?.dias_esfriando) || 7;

  for (const c of diasCheios(negs, hoje, config)) {
    out.push({ id: `cheio-${c.dia}-${c.bloco}`, nivel: 'aviso', ir: `/new/hoje/?dia=${c.dia}`,
      texto: `${formatarData(c.dia)} está com ${c.n} ${c.bloco === 'presencial' ? 'atividades presenciais na manhã' : 'atividades de escritório na tarde'}. Redistribua.` });
  }

  const semProximo = abs.filter((n) => !n.proximo_data);
  if (semProximo.length) out.push({ id: 'sem-proximo', nivel: 'aviso', ir: '/new/?filtro=sem-proximo',
    texto: `${semProximo.length} negociação${semProximo.length > 1 ? 'ões' : ''} aberta${semProximo.length > 1 ? 's' : ''} sem próximo passo.` });

  const frias = abs.filter((n) => { const u = ultimaInteracao(n, porNeg); return u && diasEntre(u, hoje) > diasFrio && (!n.proximo_data || n.proximo_data < hoje); });
  if (frias.length) out.push({ id: 'esfriando', nivel: 'aviso', ir: '/new/?filtro=esfriando',
    texto: `${frias.length} negociação${frias.length > 1 ? 'ões' : ''} esfriando: mais de ${diasFrio} dias sem contato.` });

  const vencendo = abs.filter((n) => { const c = ultimaCotacao(n); return n.etapa === 'cotacao' && c?.validade && c.validade >= hoje && diasEntre(hoje, c.validade) <= 2; });
  if (vencendo.length) out.push({ id: 'cotacao-vencendo', nivel: 'aviso', ir: '/new/?filtro=cotacao-vencendo',
    texto: `${vencendo.length} cotaç${vencendo.length > 1 ? 'ões vencem' : 'ão vence'} em até 2 dias sem resposta.` });

  const vistoria = abs.filter((n) => { const u = ultimaInteracao(n, porNeg); return n.etapa === 'vistoria' && u && diasEntre(u, hoje) >= 5; });
  if (vistoria.length) out.push({ id: 'vistoria', nivel: 'aviso', ir: '/new/?filtro=vistoria',
    texto: `${vistoria.length} venda${vistoria.length > 1 ? 's' : ''} parada${vistoria.length > 1 ? 's' : ''} em Vistoria há 5 dias ou mais.` });

  const mesPassado = abs.filter((n) => n.mes < mes);
  if (mesPassado.length) out.push({ id: 'mes-passado', nivel: 'aviso', ir: `/new/?mes=${somarMeses(mes, -1)}`,
    texto: `${mesPassado.length} negociação${mesPassado.length > 1 ? 'ões' : ''} de meses anteriores em aberto: leve adiante ou encerre.` });

  // Ritmo da meta: placas vendidas (a única meta preenchida) e captações (calculada pelas taxas do funil).
  const metas = metasPorEtapa(metasDoMes(config?.metas, mes));
  if (metas) {
    const placas = vendasDoMes(negs, mes).ganhas.reduce((s, n) => s + veiculosDe(n), 0);
    const r = ritmo(placas, metas.placas, mes, hoje, dias);
    if (r && r.fracaoMes >= 0.2 && r.feito < r.esperado * 0.9) {
      out.push({ id: 'meta', nivel: 'atencao', ir: '/new/painel/',
        texto: `Você está em ${Math.round(r.pct * 100)}% da meta de placas (${placas} de ${metas.placas}) com ${Math.round(r.fracaoMes * 100)}% do mês útil passado. No ritmo atual, fecha o mês com ${r.projecao}.` });
    }
    const capt = negs.filter((n) => isoDoInstante(n.criado_em) >= mes && isoDoInstante(n.criado_em) <= hoje).length;
    const rc = ritmo(capt, metas.captacao, mes, hoje, dias);
    if (rc && rc.fracaoMes >= 0.2 && rc.feito < rc.esperado * 0.8) {
      out.push({ id: 'meta-captacao', nivel: 'atencao', ir: '/new/painel/',
        texto: `Captações: ${capt} de ${metas.captacao} (o esperado até hoje era ${Math.round(rc.esperado)}). O funil precisa de entrada para a meta de placas fechar.` });
    }
  }

  const sem = atividadeSemanal(interacoes, hoje);
  // Compara a semana até agora com a média proporcional aos dias da semana já passados.
  const dow = (new Date(`${hoje}T12:00:00`).getDay() + 6) % 7; // segunda = 0
  const fracao = Math.min(1, (dow + 1) / 5);
  if (sem.media >= 5 && dow >= 2 && sem.atual < sem.media * fracao * 0.6) {
    const queda = Math.round((1 - sem.atual / (sem.media * fracao)) * 100);
    out.push({ id: 'produtividade', nivel: 'atencao', ir: '/new/painel/',
      texto: `Sua atividade nesta semana está ${queda}% abaixo da sua média das últimas 4 semanas. Atenção para não entrar em baixa.` });
  }
  return out;
}
