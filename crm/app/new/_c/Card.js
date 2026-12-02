'use client';
// Card da negociação: altura fixa (a anotação aparece em 2 linhas com "…"; o texto inteiro fica ao abrir).
import { tipo, totalVeiculos, ultimaCotacao, rotuloOrigem, rotuloEtapa, corDoCard } from '../../../lib/novo/funil.js';
import { formatarData, hojeISO } from '../../../lib/datas.js';
import { reais } from '../../../lib/novo/painel.js';
import { useNovo } from './Provider.js';

export function descreverProximo(n) {
  if (!n.proximo_data) return null;
  const t = tipo(n.proximo_tipo);
  return `${t.ico} ${t.rotulo} · ${formatarData(n.proximo_data).slice(0, 5)}${n.proximo_hora ? ` ${String(n.proximo_hora).slice(0, 5).replace(':', 'h')}` : ''}`;
}

export default function Card({ n, onAbrir, mostrarEtapa = false }) {
  const { pessoasPorId, empresasPorId, interacoesDe, pendentes } = useNovo();
  const hoje = hojeISO();
  const pessoa = pessoasPorId.get(n.pessoa_ids?.[0]);
  const empresa = empresasPorId.get(n.empresa_id);
  const nv = totalVeiculos(n);
  const cot = ultimaCotacao(n);
  const valor = n.valor_mensal ?? cot?.mensalidade;
  const ult = (interacoesDe.get(n.id) || []).find((i) => i.anotacao);
  const atrasado = n.status === 'aberta' && n.proximo_data && n.proximo_data < hoje;
  const sub = [pessoa && pessoa.nome !== n.titulo ? pessoa.nome : null, empresa?.cidade].filter(Boolean).join(' · ');
  const linha3 = [nv ? `${nv} veíc.` : null, cot?.plano, valor != null ? `${reais(valor)}/mês` : null].filter(Boolean).join(' · ');
  return (
    <button type="button" className={`nv-card ${corDoCard(n)}${atrasado ? ' atrasado' : ''}`} onClick={() => onAbrir(n.id)} data-testid="card">
      <div className="nv-tags">
        <span className="tag nv-ctx">{n.contexto}</span>
        {mostrarEtapa && <span className="tag etapa">{rotuloEtapa(n.etapa)}</span>}
        {n.origem !== 'pap' && <span className="tag nv-origem">{rotuloOrigem(n.origem)}</span>}
        {n.status === 'ganha' && <span className="tag nv-ok">✓ Venda</span>}
        {n.status === 'perdida' && <span className="tag nv-perdida">Perdida</span>}
        {n.apoio && <span className="tag nv-apoio">🙋 Apoio</span>}
        {atrasado && <span className="tag atraso">Atrasado</span>}
        {n.status === 'aberta' && !n.proximo_data && <span className="tag atraso">Sem próximo passo</span>}
        {pendentes.has(n.id) && <span className="tag pend">Pendente</span>}
      </div>
      <div className="nv-titulo">{n.titulo}</div>
      <div className="nv-linha">{sub || ' '}</div>
      <div className="nv-linha">{linha3 || ' '}</div>
      <div className="nv-linha nv-prox">
        {n.status === 'perdida' ? (n.motivo_perda || 'Perdida') : n.status === 'ganha' ? `Fechou ${n.encerrada_em ? formatarData(n.encerrada_em.slice(0, 10)).slice(0, 5) : ''}` : (descreverProximo(n) || 'Sem próximo passo')}
      </div>
      <div className="nv-nota">{ult ? `“${ult.anotacao}”` : ' '}</div>
    </button>
  );
}
