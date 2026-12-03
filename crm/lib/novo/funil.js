// CRM novo: o card é a negociação. Funil único para PF e PJ; o que muda é só o tratamento (argumentos).
// O card "para" na etapa mais longe que alcançou e termina como ganha (azul-claro) ou perdida (rosa).

export const ETAPAS = [
  { valor: 'captacao', rotulo: 'Captação' },
  { valor: 'abordagem', rotulo: 'Abordagem' },
  { valor: 'diagnostico', rotulo: 'Diagnóstico' },
  { valor: 'cotacao', rotulo: 'Cotação' },
  { valor: 'vistoria', rotulo: 'Vistoria' },
  { valor: 'venda', rotulo: 'Venda concretizada' },
];
const ORDEM = Object.fromEntries(ETAPAS.map((e, i) => [e.valor, i]));
export const ordemEtapa = (e) => ORDEM[e] ?? 0;
export const rotuloEtapa = (e) => ETAPAS[ordemEtapa(e)]?.rotulo || e;
export const maisLonge = (a, b) => (ordemEtapa(b) > ordemEtapa(a) ? b : a);

// Natureza do próximo passo / da interação. "bloco" decide onde cai quando não tem hora marcada.
export const TIPOS = [
  { valor: 'pap', rotulo: 'PAP', ico: '🚶', bloco: 'presencial' },
  { valor: 'visita', rotulo: 'Visita', ico: '🏢', bloco: 'presencial' },
  { valor: 'retorno_presencial', rotulo: 'Retorno presencial', ico: '↩️', bloco: 'presencial' },
  { valor: 'visita_casa', rotulo: 'Visita em casa', ico: '🏠', bloco: 'presencial' },
  { valor: 'reuniao', rotulo: 'Reunião', ico: '🤝', bloco: 'presencial' },
  { valor: 'ligacao', rotulo: 'Ligação', ico: '📞', bloco: 'escritorio' },
  { valor: 'whatsapp', rotulo: 'WhatsApp', ico: '💬', bloco: 'escritorio' },
  { valor: 'cotacao', rotulo: 'Enviar cotação', ico: '📄', bloco: 'escritorio' },
  { valor: 'video', rotulo: 'Videochamada', ico: '🎥', bloco: 'escritorio' },
  { valor: 'outro', rotulo: 'Outro', ico: '•', bloco: 'escritorio' },
];
const POR_TIPO = Object.fromEntries(TIPOS.map((t) => [t.valor, t]));
export const tipo = (v) => POR_TIPO[v] || POR_TIPO.outro;
export const blocoDoTipo = (v) => tipo(v).bloco;

export const ORIGENS = [
  { valor: 'pap', rotulo: 'PAP' },
  { valor: 'visita', rotulo: 'Visita à empresa' },
  { valor: 'indicacao', rotulo: 'Indicação' },
  { valor: 'instagram', rotulo: 'Instagram' },
  { valor: 'anuncio', rotulo: 'Anúncio' },
  { valor: 'retomada', rotulo: 'Retomada' },
  { valor: 'outro', rotulo: 'Outro' },
];
export const rotuloOrigem = (v) => ORIGENS.find((o) => o.valor === v)?.rotulo || v;

export const CONTEXTOS = [
  { valor: 'PF', rotulo: 'PF' },
  { valor: 'PJ', rotulo: 'PJ' },
  { valor: 'PF+PJ', rotulo: 'PF + PJ' },
];

export const MOTIVOS_PERDA = [
  'Já tem seguro / satisfeito',
  'Preço',
  'Sócio / decisor não aprovou',
  'Sem veículo / fora do perfil',
  'Sem interesse',
  'Parou de responder',
  'Outro',
];

export const totalVeiculos = (n) => (n?.veiculos || []).reduce((s, v) => s + (Number(v.qtd) > 0 ? Number(v.qtd) : 1), 0);

// Última cotação (a mais nova pela data de criação; sem data, a última da lista).
export function ultimaCotacao(n) {
  const cs = n?.cotacoes || [];
  if (!cs.length) return null;
  return [...cs].sort((a, b) => String(a.criada_em || '').localeCompare(String(b.criada_em || ''))).at(-1);
}

export const corDoCard = (n) => (n.status === 'ganha' ? 'ganha' : n.status === 'perdida' ? 'perdida' : 'aberta');
