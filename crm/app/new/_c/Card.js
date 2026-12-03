'use client';
// Card da negociação: altura fixa (a anotação aparece em 2 linhas com "…"; o texto inteiro fica ao abrir).
import { tipo, totalVeiculos, ultimaCotacao, rotuloOrigem, rotuloEtapa, corDoCard } from '../../../lib/novo/funil.js';
import { formatarData, hojeISO } from '../../../lib/datas.js';
import { reais } from '../../../lib/novo/painel.js';
import { useNovo } from './Provider.js';
import { valorAdesao, adesaoPadrao } from '../../../lib/novo/dashboard.js';

export function descreverProximo(n) {
  if (!n.proximo_data) return null;
  const t = tipo(n.proximo_tipo);
  return `${t.ico} ${t.rotulo} · ${formatarData(n.proximo_data).slice(0, 5)}${n.proximo_hora ? ` ${String(n.proximo_hora).slice(0, 5).replace(':', 'h')}` : ''}`;
}

export default function Card({ n, onAbrir, mostrarEtapa = false }) {
  const { pessoasPorId, empresasPorId, interacoesDe, pendentes, config } = useNovo();
  const hoje = hojeISO();
  const pessoa = pessoasPorId.get(n.pessoa_ids?.[0]);
  const empresa = empresasPorId.get(n.empresa_id);
  const nv = totalVeiculos(n);
  const cot = ultimaCotacao(n);
  const valor = n.valor_mensal ?? cot?.mensalidade;
  const ult = (interacoesDe.get(n.id) || []).find((i) => i.anotacao);
  const atrasado = n.status === 'aberta' && n.proximo_data && n.proximo_data < hoje;
  const sub = [pessoa && pessoa.nome !== n.titulo ? pessoa.nome : null, empresa?.cidade].filter(Boolean).join(' · ');
  const adesao = nv && n.status !== 'perdida' ? valorAdesao(n, adesaoPadrao(config?.metas)) : 0;
  const linha3 = [nv ? `${nv} veíc.` : null, adesao ? `adesão ${reais(adesao)}` : null, valor != null ? `${reais(valor)}/mês` : null].filter(Boolean).join(' · ');
  // Estilo iOS: sem pílulas coloridas; uma linha discreta de contexto e só o que pede ação em vermelho.
  const contexto = [n.contexto, n.origem !== 'pap' ? rotuloOrigem(n.origem) : null, mostrarEtapa ? rotuloEtapa(n.etapa) : null].filter(Boolean).join(' · ');
  const semProx = n.status === 'aberta' && !n.proximo_data;
  const linhaProx = n.status === 'perdida' ? (n.motivo_perda || 'Perdida')
    : n.status === 'ganha' ? `Venda concretizada${n.encerrada_em ? ` · ${formatarData(n.encerrada_em.slice(0, 10)).slice(0, 5)}` : ''}`
      : (descreverProximo(n) || 'Sem próximo passo');
  return (
    <button type="button" className={`nv-card ${corDoCard(n)}${atrasado ? ' atrasado' : ''}`} onClick={() => onAbrir(n.id)} data-testid="card">
      <div className="ios-card-topo">
        <span className="ios-card-ctx">{contexto}</span>
        {pendentes.has(n.id) && <span className="ios-card-flag pend">Pendente</span>}
        {n.apoio && <span className="ios-card-flag">Apoio</span>}
      </div>
      <div className="nv-titulo">{n.titulo}</div>
      <div className="nv-linha">{[sub, linha3].filter(Boolean).join(' · ') || '\u00a0'}</div>
      <div className={`nv-linha nv-prox${atrasado || semProx ? ' alerta' : ''}`}>
        {atrasado ? 'Atrasado · ' : ''}{linhaProx}
      </div>
      <div className="nv-nota">{ult ? ult.anotacao : '\u00a0'}</div>
    </button>
  );
}
