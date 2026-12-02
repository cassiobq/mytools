'use client';
// Painel (o seu e o dos gestores): meta e ritmo, funil do mês, atividade contra a sua média, perdas, origens e despesas.
import { funilDoMes, motivosDePerda, porOrigem, atividade, semanas, despesasDoPeriodo, fimDoMes, reais, despesa, DESPESAS } from '../../../lib/novo/painel.js';
import { ritmo, atividadeSemanal } from '../../../lib/novo/coach.js';
import { metasPorEtapa, taxasDe, taxasReais, metasDoMes } from '../../../lib/novo/metas.js';
import { totalVeiculos, rotuloEtapa, tipo, rotuloOrigem } from '../../../lib/novo/funil.js';
import { rotuloMes, mesDe, isoDoInstante } from '../../../lib/novo/tempo.js';
import { formatarData, inicioDaSemana, somarDias } from '../../../lib/datas.js';

function Medidor({ rotulo, feito, meta, r }) {
  if (!meta) return <div className="nv-kpi"><div className="meta">{rotulo}</div><div className="nv-num">{feito}</div><div className="meta">sem meta</div></div>;
  const pct = Math.min(100, Math.round((feito / meta) * 100));
  const esperado = r ? Math.min(100, Math.round((r.esperado / meta) * 100)) : 0;
  const cor = r && feito < r.esperado * 0.9 ? 'abaixo' : 'ok';
  return (
    <div className="nv-kpi">
      <div className="meta">{rotulo}</div>
      <div className="nv-num">{feito} <span className="meta">de {meta}</span></div>
      <div className={`nv-barra ${cor}`}><div style={{ width: `${pct}%` }} /><span className="nv-esperado" style={{ left: `${esperado}%` }} title="Esperado hoje" /></div>
      {r && <div className="meta">Esperado hoje: {r.esperado.toFixed(1)} · projeção: {r.projecao}</div>}
    </div>
  );
}

export default function PainelVista({ negs, interacoes, historico, diario = [], metas = {}, dias, mes, hoje, timeline = false }) {
  const f = funilDoMes(negs, mes);
  const ganhas = negs.filter((n) => n.mes === mes && n.status === 'ganha');
  const veic = ganhas.reduce((s, n) => s + totalVeiculos(n), 0);
  const mesAtual = mes === mesDe(hoje);
  const refHoje = mesAtual ? hoje : fimDoMes(mes);
  const doMes = metasDoMes(metas, mes);
  const alvo = metasPorEtapa(doMes) || {};
  const taxasAlvo = taxasDe(doMes);
  const reaisT = taxasReais(negs, mes);
  const rP = ritmo(veic, alvo.placas || 0, mes, refHoje, dias);
  const rV = ritmo(ganhas.length, alvo.venda || 0, mes, refHoje, dias);
  const doMesAtiv = atividade(negs, interacoes, mes, fimDoMes(mes));
  const rC = ritmo(doMesAtiv.captacoes, alvo.captacao || 0, mes, refHoje, dias);
  const rA = ritmo(doMesAtiv.abordagens, alvo.abordagem || 0, mes, refHoje, dias);
  const sem = atividadeSemanal(historico || interacoes, refHoje);
  const queda = sem.media >= 5 ? 1 - sem.atual / sem.media : 0;
  const sems = semanas(negs, interacoes, refHoje, 6);
  const maxI = Math.max(1, ...sems.map((s) => s.interacoes));
  const desp = despesasDoPeriodo(diario, mes, fimDoMes(mes));
  const perdas = motivosDePerda(negs, mes);
  const origens = porOrigem(negs, mes);
  return (
    <div className="nv-painel">
      <h2>Meta de {rotuloMes(mes)}</h2>
      {alvo.placas ? <p className="meta">Você define só as placas; o resto sai das taxas de conversão (Configurações).</p> : <p className="meta">Sem meta de placas. Defina em Configurações.</p>}
      <div className="nv-kpis">
        <Medidor rotulo="Placas (vendas concretizadas)" feito={veic} meta={alvo.placas || 0} r={rP} />
        <Medidor rotulo="Vendas (negociações)" feito={ganhas.length} meta={alvo.venda || 0} r={rV} />
        <Medidor rotulo="Captações" feito={doMesAtiv.captacoes} meta={alvo.captacao || 0} r={rC} />
        <Medidor rotulo="Abordagens" feito={doMesAtiv.abordagens} meta={alvo.abordagem || 0} r={rA} />
      </div>

      {mesAtual && queda >= 0.4 && (
        <p className="dica" data-testid="alerta-produtividade">⚠️ Atividade desta semana {Math.round(queda * 100)}% abaixo da média das últimas 4 semanas ({sem.atual} contra {sem.media.toFixed(1)}).</p>
      )}

      <h2>Funil do mês</h2>
      <table className="funil">
        <thead><tr><th>Etapa</th><th>Chegaram</th><th>Meta</th><th>Paradas</th><th>Perdidas</th></tr></thead>
        <tbody>
          {f.linhas.map((l, i) => (
            <tr key={l.etapa}><td>{l.rotulo}{i > 0 && <span className="taxa">alvo {Math.round(taxasAlvo[l.etapa] * 100)}%{reaisT[l.etapa] != null ? ` · real ${Math.round(reaisT[l.etapa] * 100)}%` : ''}</span>}</td>
              <td>{l.chegaram}{l.veiculos ? <span className="taxa">{l.veiculos} veíc.</span> : null}</td><td>{alvo[l.etapa] ?? '—'}</td><td>{l.paradas}</td><td>{l.perdidas}</td></tr>
          ))}
        </tbody>
      </table>
      <p className="meta">Taxa "real": média dos últimos 3 meses e deste, quando há pelo menos 5 cards na etapa anterior.</p>
      {f.gargalo && <p className="meta">Maior perda de passagem: {f.gargalo.de} → {f.gargalo.para} ({Math.round(f.gargalo.taxa * 100)}%).</p>}

      <h2>Atividade por semana</h2>
      <div className="nv-semanas">
        {sems.map((s) => (
          <div key={s.inicio} className="nv-sem">
            <div className="nv-col"><div style={{ height: `${Math.round((s.interacoes / maxI) * 100)}%` }} /></div>
            <div className="nv-num-p">{s.interacoes}</div>
            <div className="meta">{formatarData(s.inicio).slice(0, 5)}</div>
          </div>
        ))}
      </div>
      <p className="meta">Contatos registrados por semana · captações no mês: {doMesAtiv.captacoes} · cotações: {doMesAtiv.cotacoes}</p>

      <div className="nv-duas">
        <div>
          <h2>Por que perde</h2>
          {!perdas.length && <p className="meta">Nenhuma perda no mês.</p>}
          {perdas.map(([m, n]) => <div key={m} className="base"><span>{m}</span><span>{n}</span></div>)}
        </div>
        <div>
          <h2>De onde vem</h2>
          {!origens.length && <p className="meta">Sem cards no mês.</p>}
          {origens.map((o) => <div key={o.origem} className="base"><span>{o.origem}</span><span>{o.ganhas}/{o.cards}</span></div>)}
          {origens.length > 0 && <p className="meta">vendas / cards</p>}
        </div>
      </div>

      <h2>Despesas de acompanhamento</h2>
      <div className="base"><span>Total do mês</span><span>{reais(desp.total)}</span></div>
      {desp.porTipo.map(([t, v]) => <div key={t} className="base meta"><span>{despesa(t).ico} {despesa(t).rotulo}</span><span>{reais(v)}</span></div>)}
      {ganhas.length > 0 && desp.total > 0 && <p className="meta">Custo de campo por venda: {reais(desp.total / ganhas.length)}</p>}

      {timeline && <Linha negs={negs}
        interacoes={interacoes.filter((i) => !i.privada && isoDoInstante(i.data) >= mes && isoDoInstante(i.data) <= fimDoMes(mes))}
        diario={diario.filter((d) => !d.privada && d.data >= mes && d.data <= fimDoMes(mes))} />}
    </div>
  );
}

// Diário de produtividade (painel dos gestores): o que foi feito, dia a dia, com anotações e despesas.
export function Linha({ negs, interacoes, diario }) {
  const porId = new Map(negs.map((n) => [n.id, n]));
  const dias = new Map();
  const add = (d, item) => { if (!dias.has(d)) dias.set(d, []); dias.get(d).push(item); };
  for (const i of interacoes) add(isoDoInstante(i.data), { t: i.data, i, n: porId.get(i.negociacao_id) });
  for (const d of diario) add(d.data, { t: `${d.data}T23:59`, d });
  const chaves = [...dias.keys()].sort().reverse();
  const apoio = negs.filter((n) => n.apoio && n.status === 'aberta');
  return (
    <>
      {apoio.length > 0 && (
        <>
          <h2>🙋 Pediu apoio</h2>
          {apoio.map((n) => <div key={n.id} className="nv-apoio-item"><strong>{n.titulo}</strong> · {rotuloEtapa(n.etapa)}<div>{n.apoio}</div></div>)}
        </>
      )}
      <h2>Linha do tempo</h2>
      {!chaves.length && <p className="meta">Nada registrado no período.</p>}
      {chaves.map((d) => {
        const itens = dias.get(d).sort((a, b) => String(a.t).localeCompare(String(b.t)));
        const gastos = itens.filter((x) => x.d && x.d.tipo !== 'atividade').reduce((s, x) => s + Number(x.d.valor || 0), 0);
        return (
          <div key={d} className="nv-dia">
            <div className="nv-dia-cab"><span className="nv-cap">{new Date(`${d}T12:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</span>
              <span className="meta"> · {itens.filter((x) => x.i).length} contato(s){gastos ? ` · ${reais(gastos)} em despesas` : ''}</span></div>
            {itens.map((x, k) => x.i ? (
              <div key={k} className="nv-evento">
                <span className="meta">{new Date(x.i.data).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</span>{' '}
                <strong>{x.n?.titulo || 'Negociação'}</strong>{x.n?.cidade ? ` (${x.n.cidade})` : ''}
                {' · '}{x.i.tipo ? `${tipo(x.i.tipo).rotulo} → ` : ''}{rotuloEtapa(x.i.etapa || x.n?.etapa)}
                {x.i.resultado === 'ganha' ? ' · ✓ venda' : x.i.resultado === 'perdida' ? ' · perdida' : ''}
                {x.n && x.i.resultado !== 'perdida' && x.n.status === 'aberta' && x.n.proximo_data ? <span className="meta"> · próximo: {tipo(x.n.proximo_tipo).rotulo} {formatarData(x.n.proximo_data).slice(0, 5)}</span> : null}
                {x.n?.origem && x.i.resultado === 'criada' ? <span className="meta"> · {rotuloOrigem(x.n.origem)}</span> : null}
                {x.i.anotacao && <div className="nv-anot">{x.i.anotacao}</div>}
              </div>
            ) : (
              <div key={k} className="nv-evento">{despesa(x.d.tipo).ico} {despesa(x.d.tipo).rotulo}{x.d.valor != null ? ` ${reais(x.d.valor)}` : ''}
                {x.d.cidade || x.d.acao ? ` · ${x.d.cidade || x.d.acao}` : ''}{x.d.descricao ? <div className="nv-anot">{x.d.descricao}</div> : null}</div>
            ))}
          </div>
        );
      })}
    </>
  );
}

export const PERIODOS = (hoje) => [
  { valor: 'hoje', rotulo: 'Hoje', inicio: hoje, fim: hoje },
  { valor: 'semana', rotulo: 'Semana', inicio: inicioDaSemana(hoje), fim: somarDias(inicioDaSemana(hoje), 6) },
  { valor: 'mes', rotulo: 'Mês', inicio: mesDe(hoje), fim: fimDoMes(mesDe(hoje)) },
];
export { DESPESAS };
