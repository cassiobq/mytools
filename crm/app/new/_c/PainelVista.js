'use client';
// Painel (o seu e o dos gestores): velocímetro por etapa (mês, semana = mês ÷ 4, hoje = semana ÷ 5), funil do mês
// (meta, feito, esperado até hoje, projeção), conversões alvo × real, fontes de captação, análise da IA (só no seu)
// e a "DRE" do mês com as adesões. As contas ficam em lib/novo/dashboard.js.
import { useEffect, useMemo, useRef, useState } from 'react';
import { reais, despesa, DESPESAS, fimDoMes } from '../../../lib/novo/painel.js';
import { metasPorEtapa, metasDoMes } from '../../../lib/novo/metas.js';
import { ETAPAS, rotuloEtapa, tipo, rotuloOrigem } from '../../../lib/novo/funil.js';
import { mesDe, isoDoInstante, rotuloMes } from '../../../lib/novo/tempo.js';
import { chegadas, feitoNoPeriodo, metaDaEtapa, metasDoVelocimetro, funilMetas, conversoes, fontes, dre, adesaoPadrao, fatosParaAnalise } from '../../../lib/novo/dashboard.js';
import { formatarData, inicioDaSemana, somarDias } from '../../../lib/datas.js';
import { useNovo } from './Provider.js';

const num = (x) => (x == null ? '—' : Number.isInteger(x) ? String(x) : x.toLocaleString('pt-BR', { maximumFractionDigits: 1 }));
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const SITUACAO = {
  ok: { ico: '✓', txt: 'No ritmo' },
  perto: { ico: '≈', txt: 'Quase no ritmo' },
  abaixo: { ico: '▼', txt: 'Abaixo do ritmo' },
};
const situacao = (feito, esperado) => (esperado == null ? null : feito >= esperado ? 'ok' : feito >= esperado * 0.8 ? 'perto' : 'abaixo');

// Arco do velocímetro: p de 0 a 1, da esquerda (0) para a direita (1) por cima.
const ponto = (p, r = 80) => [100 - r * Math.cos(Math.PI * p), 100 - r * Math.sin(Math.PI * p)];
const arco = (p) => { const [x0, y0] = ponto(0); const [x1, y1] = ponto(Math.max(0.0001, Math.min(1, p))); return `M ${x0} ${y0} A 80 80 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

function Velocimetro({ negs, interacoes, alvo, funil, mes, hoje, mesAtual }) {
  const [etapa, setEtapa] = useState('venda');
  const ch = useMemo(() => chegadas(negs, interacoes), [negs, interacoes]);
  const linha = funil.find((l) => l.etapa === etapa);
  const meta = metaDaEtapa(alvo, etapa);
  const m = metasDoVelocimetro(meta);
  const semIni = inicioDaSemana(hoje);
  const feitoSem = feitoNoPeriodo(negs, interacoes, etapa, semIni < mes ? mes : semIni, hoje, ch);
  const feitoDia = feitoNoPeriodo(negs, interacoes, etapa, hoje, hoje, ch);
  const p = meta ? linha.feito / meta : 0;
  const pe = meta && linha.esperado != null ? Math.min(1, linha.esperado / meta) : null;
  const sit = mesAtual ? linha.situacao : null;
  const [tx0, ty0] = ponto(pe ?? 0, 66); const [tx1, ty1] = ponto(pe ?? 0, 94);
  const unidade = etapa === 'venda' ? 'placas' : 'negociações';
  const tiles = [
    { rot: 'Semana', feito: feitoSem, meta: m.semana, sub: 'meta = mês ÷ 4' },
    { rot: 'Hoje', feito: feitoDia, meta: m.dia, sub: 'meta = semana ÷ 5' },
  ];
  return (
    <section className="nv-viz" data-testid="velocimetro">
      <div className="nv-viz-filtro" role="group" aria-label="Etapa do velocímetro">
        {ETAPAS.map((e) => (
          <button key={e.valor} type="button" className="opcao" aria-pressed={etapa === e.valor} onClick={() => setEtapa(e.valor)}>
            {e.valor === 'venda' ? 'Venda' : e.rotulo}</button>
        ))}
      </div>
      <div className="nv-gauge">
        <svg viewBox="0 0 200 112" role="img" aria-label={`${rotuloEtapa(etapa)}: ${linha.feito} de ${meta || 'sem meta'} ${unidade} no mês`}>
          <path d={arco(1)} className="nv-gauge-trilho" />
          {p > 0 && <path d={arco(p)} className="nv-gauge-valor"><title>{`Feito: ${linha.feito} de ${meta}`}</title></path>}
          {pe != null && mesAtual && <line x1={tx0} y1={ty0} x2={tx1} y2={ty1} className="nv-gauge-esperado"><title>{`Esperado até hoje: ${num(linha.esperado)}`}</title></line>}
        </svg>
        <div className="nv-gauge-centro">
          <div className="nv-gauge-num" data-testid="velocimetro-feito">{linha.feito}</div>
          <div className="meta">{meta ? `de ${meta} ${unidade} no mês` : `${unidade} no mês · sem meta`}</div>
        </div>
      </div>
      {sit && <p className={`nv-sit ${sit}`}><span aria-hidden="true">{SITUACAO[sit].ico}</span> {SITUACAO[sit].txt} · esperado até hoje {num(Math.round(linha.esperado * 10) / 10)} · projeção {linha.projecao}</p>}
      {mesAtual && meta > 0 && (
        <div className="nv-tiles">
          {tiles.map((t) => {
            const s = situacao(t.feito, t.meta);
            return (
              <div key={t.rot} className="nv-tile" data-testid={`tile-${t.rot.toLowerCase()}`}>
                <div className="meta">{t.rot}</div>
                <div className="nv-tile-num">{t.feito} <span className="meta">de {num(t.meta)}</span></div>
                <div className="nv-bar"><div className={s === 'ok' ? 'ok' : ''} style={{ width: `${Math.min(100, (t.feito / t.meta) * 100)}%` }} /></div>
                <div className="meta nv-tile-sub">{t.sub}</div>
              </div>
            );
          })}
        </div>
      )}
      {!meta && <p className="meta">Sem meta de placas para {rotuloMes(mes).toLowerCase()}. Defina em Ajustes.</p>}
    </section>
  );
}

function TabelaFunil({ funil, mesAtual }) {
  return (
    <section className="nv-viz">
      <table className="nv-tab" data-testid="funil-metas">
        <thead><tr><th>Etapa</th><th>Meta</th><th>Feito</th><th>{mesAtual ? 'Esperado hoje' : 'Esperado'}</th><th>Projeção</th></tr></thead>
        <tbody>
          {funil.map((l) => (
            <tr key={l.etapa}>
              <td>{l.etapa === 'venda' ? 'Venda (placas)' : l.rotulo}</td>
              <td>{l.meta || '—'}</td>
              <td><strong>{l.feito}</strong>{mesAtual && l.situacao && l.situacao !== 'ok' ? <span className={`nv-sit-ico ${l.situacao}`} title={SITUACAO[l.situacao].txt}> {SITUACAO[l.situacao].ico}</span> : null}</td>
              <td>{l.esperado == null ? '—' : num(Math.round(l.esperado * 10) / 10)}</td>
              <td>{l.projecao ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="meta">Feito = negociações que chegaram à etapa no mês (na venda, placas). Projeção = ritmo atual até o fim do mês útil.{mesAtual ? ' ▼ abaixo do esperado · ≈ quase lá.' : ''}</p>
    </section>
  );
}

function Conversoes({ conv }) {
  return (
    <section className="nv-viz" data-testid="conversoes">
      <div className="nv-legenda"><span><i className="nv-sw real" />Real</span><span><i className="nv-sw alvo" />Alvo</span></div>
      {conv.linhas.map((l) => {
        const garg = conv.gargalo?.para === l.para;
        return (
          <div key={l.para} className={`nv-conv${garg ? ' gargalo' : ''}`}>
            <div className="nv-conv-cab"><span>{l.rotulo}</span>{garg && <span className="nv-tag-garg">⚠ Gargalo</span>}</div>
            <div className="nv-conv-linha">
              <div className="nv-bullet" title={`Real ${pct(l.real)} · alvo ${pct(l.alvo)}`}>
                {l.real != null && <div className="nv-bullet-real" style={{ width: `${Math.min(100, l.real * 100)}%` }} />}
                <div className="nv-bullet-alvo" style={{ left: `${Math.min(100, l.alvo * 100)}%` }} />
              </div>
              <span className="nv-conv-num">{l.real == null ? <span className="meta">poucos dados</span> : pct(l.real)} <span className="meta">/ {pct(l.alvo)}</span></span>
            </div>
          </div>
        );
      })}
      <p className="meta">Real = últimos 3 meses e este (precisa de 5 cards na etapa anterior). Gargalo = a passagem mais abaixo do alvo.</p>
    </section>
  );
}

function Fontes({ negs, mes }) {
  const [meses, setMeses] = useState(1);
  const fts = fontes(negs, mes, meses);
  const max = Math.max(1, ...fts.map((f) => f.entraram));
  return (
    <section className="nv-viz" data-testid="fontes">
      <div className="nv-viz-filtro" role="group" aria-label="Período das fontes">
        <button type="button" className="opcao" aria-pressed={meses === 1} onClick={() => setMeses(1)}>Mês</button>
        <button type="button" className="opcao" aria-pressed={meses === 3} onClick={() => setMeses(3)}>3 meses</button>
      </div>
      <div className="nv-legenda"><span><i className="nv-sw f1" />Entraram</span><span><i className="nv-sw f2" />Cotação</span><span><i className="nv-sw f3" />Venda</span></div>
      {!fts.length && <p className="meta">Nenhuma negociação nova no período.</p>}
      {fts.map((f) => (
        <div key={f.origem} className="nv-fonte" title={`${f.rotulo}: ${f.entraram} entraram, ${f.cotacao} cotação, ${f.vendas} venda(s)`}>
          <div className="nv-conv-cab"><span>{f.rotulo}</span><span className="meta">{f.entraram} → {f.cotacao} → {f.vendas} · {pct(f.taxaVenda)} vira venda</span></div>
          <div className="nv-fonte-barras">
            <div className="f1" style={{ width: `${(f.entraram / max) * 100}%` }} />
            {f.cotacao > 0 && <div className="f2" style={{ width: `${(f.cotacao / max) * 100}%` }} />}
            {f.vendas > 0 && <div className="f3" style={{ width: `${(f.vendas / max) * 100}%` }} />}
          </div>
        </div>
      ))}
      <p className="meta">Retomadas não entram (não são entrada nova). Cotação = chegou à cotação ou além.</p>
    </section>
  );
}

// Micro-relatório da IA: gerado uma vez por dia (guardado no aparelho), com botão para atualizar.
function Analise({ fatos, mes, hoje }) {
  const { sb, online, carregado, fila } = useNovo();
  const chave = `analise:${mes}`;
  const [estado, setEstado] = useState(null);
  const ultimos = useRef(fatos);
  ultimos.current = fatos; // sempre os números mais recentes (não os do primeiro desenho, antes de carregar)
  const pronto = carregado && !fila.length; // só analisa com os dados do banco já carregados
  const gerar = async () => {
    setEstado((e) => ({ ...e, gerando: true, erro: null }));
    try {
      const { data, error } = await sb.functions.invoke('analise', { body: { fatos: ultimos.current } });
      if (error) throw error;
      if (!data?.analise) throw new Error(data?.motivo || 'sem resposta');
      const novo = { texto: data.analise, dia: hoje, em: new Date().toISOString() };
      try { localStorage.setItem(chave, JSON.stringify(novo)); } catch { /* sem armazenamento */ }
      setEstado(novo);
    } catch (e) {
      setEstado((x) => ({ ...x, gerando: false, erro: `Não consegui gerar agora (${e.message || e}).` }));
    }
  };
  useEffect(() => {
    let guardado = null;
    try { guardado = JSON.parse(localStorage.getItem(chave) || 'null'); } catch { /* nada */ }
    setEstado(guardado);
    // Espera um instante: "carregado" liga um pouco antes de os dados novos chegarem à tela.
    if ((!guardado || guardado.dia !== hoje) && pronto && online && mes === mesDe(hoje)) {
      const t = setTimeout(gerar, 1500);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, hoje, pronto]);
  return (
    <section className="nv-viz nv-ia" data-testid="analise-ia">
      {estado?.texto ? <div className="nv-ia-texto">{estado.texto}</div> : !estado?.gerando && <p className="meta">Sem análise ainda.</p>}
      {estado?.gerando && <p className="meta">Analisando os números…</p>}
      {estado?.erro && <p className="erro-txt">{estado.erro}</p>}
      <div className="nv-ia-rodape">
        <span className="meta">{estado?.em ? `Gerada ${new Date(estado.em).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })} · Gemini` : 'Gemini'}</span>
        <button type="button" className="nv-linkbtn" disabled={estado?.gerando || !online || !pronto} onClick={gerar}>Atualizar</button>
      </div>
    </section>
  );
}

function Dre({ d }) {
  const linha = (rot, v, cls = '', tid) => <div className={`nv-dre-l ${cls}`} data-testid={tid}><span>{rot}</span><span>{v}</span></div>;
  return (
    <section className="nv-viz nv-dre" data-testid="dre">
      <div className="nv-dre-grupo">Realizado</div>
      {linha(`Adesões (${d.placas} placa${d.placas === 1 ? '' : 's'})`, reais(d.receita), '', 'dre-receita')}
      {linha('Despesas de acompanhamento', d.despesas ? `− ${reais(d.despesas)}` : reais(0), 'neg')}
      {d.porTipo.map(([t, v]) => linha(`${despesa(t).rotulo}`, reais(v), 'sub'))}
      {linha('Resultado', reais(d.resultado), `total ${d.resultado < 0 ? 'neg' : ''}`, 'dre-resultado')}
      {d.mensalidades > 0 && linha('Mensalidades vendidas (informativo)', `${reais(d.mensalidades)}/mês`, 'sub')}

      <div className="nv-dre-grupo">Projeção do mês</div>
      {d.noRitmo && linha(`No ritmo atual (${d.noRitmo.placas} placas)`, reais(d.noRitmo.resultado), d.noRitmo.resultado < 0 ? 'neg' : '')}
      {d.seMeta ? linha(`Se bater a meta (${d.seMeta.placas} placas)`, reais(d.seMeta.resultado), d.seMeta.resultado < 0 ? 'neg' : '') : linha('Se bater a meta', 'sem meta', 'sub')}
      <p className="meta">Adesão média {reais(d.mediaPlaca)} por placa · despesas projetadas {reais(d.despesasProj)} (no ritmo do mês útil).</p>

      <div className="nv-dre-grupo">Em negociação (do Diagnóstico em diante)</div>
      {linha(`${d.perspectiva.negociacoes} negociação(ões) · ${d.perspectiva.placas} veículo(s)`, reais(d.perspectiva.valor), '', 'dre-aberto')}
      {linha('Esperado pelas taxas do funil', reais(d.perspectiva.ponderado), 'sub')}
    </section>
  );
}

export default function PainelVista({ negs, interacoes, diario = [], metas = {}, dias, mes, hoje, timeline = false, analise = false }) {
  const mesAtual = mes === mesDe(hoje);
  const refHoje = mesAtual ? hoje : fimDoMes(mes);
  const doMes = metasDoMes(metas, mes);
  const alvo = metasPorEtapa(doMes) || {};
  const padrao = adesaoPadrao(metas);
  const funil = useMemo(() => funilMetas({ negs, interacoes, alvo, mes, hoje: refHoje, dias }), [negs, interacoes, alvo.placas, alvo.captacao, mes, refHoje, dias]); // eslint-disable-line react-hooks/exhaustive-deps
  const conv = conversoes(negs, mes, doMes);
  const d = dre({ negs, diario, metasMes: doMes, padrao, mes, hoje: refHoje, dias });
  const fatos = analise ? fatosParaAnalise({ funil, conv, fts: fontes(negs, mes, 1), d, mes, hoje,
    semana: { placas: feitoNoPeriodo(negs, interacoes, 'venda', inicioDaSemana(hoje), hoje), captacoes: feitoNoPeriodo(negs, interacoes, 'captacao', inicioDaSemana(hoje), hoje) } }) : null;
  return (
    <div className="nv-painel">
      <h2>Velocímetro</h2>
      <Velocimetro negs={negs} interacoes={interacoes} alvo={alvo} funil={funil} mes={mes} hoje={refHoje} mesAtual={mesAtual} />
      <h2>Funil do mês</h2>
      <TabelaFunil funil={funil} mesAtual={mesAtual} />
      <h2>Conversões: alvo × real</h2>
      <Conversoes conv={conv} />
      <h2>Fontes de captação</h2>
      <Fontes negs={negs} mes={mes} />
      <h2>DRE do mês</h2>
      <Dre d={d} />
      {analise && mesAtual && (<><h2>Análise da IA</h2><Analise fatos={fatos} mes={mes} hoje={hoje} /></>)}

      {timeline && <Linha negs={negs}
        interacoes={interacoes.filter((i) => !i.privada && isoDoInstante(i.data) >= mes && isoDoInstante(i.data) <= fimDoMes(mes))}
        diario={diario.filter((x) => !x.privada && x.data >= mes && x.data <= fimDoMes(mes))} />}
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
