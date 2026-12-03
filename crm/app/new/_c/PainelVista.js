'use client';
// Painel (o seu e o dos gestores), sobre um período [ini, fim] (o mês, por padrão, ou datas livres): velocímetro por
// etapa (com semana = mês ÷ 4 e hoje = semana ÷ 5), funil (meta, feito, esperado, projeção), conversões alvo × real,
// fontes de captação, quadro geral (adesões, despesas, projeções), resumo do período em texto e a análise SWOT do dia
// (IA): gerada no seu aparelho, guardada no banco e mostrada também aos gestores.
// As contas ficam em lib/novo/dashboard.js.
import { useEffect, useMemo, useRef, useState } from 'react';
import { reais, despesa, DESPESAS } from '../../../lib/novo/painel.js';
import { metasPorEtapa, metasDoMes } from '../../../lib/novo/metas.js';
import { ETAPAS, rotuloEtapa } from '../../../lib/novo/funil.js';
import { mesDe, isoDoInstante, somarMeses, rotuloMes } from '../../../lib/novo/tempo.js';
import { chegadas, feitoNoPeriodo, metaDaEtapa, metasDoVelocimetro, funilMetas, conversoes, fontes, quadroGeral, adesaoPadrao, fatosDoDia, resumoDoPeriodo, situacao, ehMesInteiro, periodoDoMes, diasUteisEntre } from '../../../lib/novo/dashboard.js';
import { formatarData, inicioDaSemana, somarDias } from '../../../lib/datas.js';
import { useNovo } from './Provider.js';

// Números exatos (referência): até 2 casas; inteiros sem casas.
const num = (x) => (x == null ? '—' : Number.isInteger(x) ? String(x) : x.toLocaleString('pt-BR', { maximumFractionDigits: 2 }));
const pct = (x) => (x == null ? '—' : `${Math.round(x * 100)}%`);
const SITUACAO = {
  ok: { ico: '✓', txt: 'No ritmo' },
  perto: { ico: '≈', txt: 'Quase no ritmo' },
  abaixo: { ico: '▼', txt: 'Abaixo do ritmo' },
};

// Arco do velocímetro: p de 0 a 1, da esquerda (0) para a direita (1) por cima.
const ponto = (p, r = 80) => [100 - r * Math.cos(Math.PI * p), 100 - r * Math.sin(Math.PI * p)];
const arco = (p) => { const [x0, y0] = ponto(0); const [x1, y1] = ponto(Math.max(0.0001, Math.min(1, p))); return `M ${x0} ${y0} A 80 80 0 0 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`; };

// Um velocímetro: arco do feito sobre a meta e o tracinho do esperado. `mini` = versão menor (semana e hoje).
function Arco({ feito, meta, esperado, rotulo, mini = false, numId }) {
  const p = meta ? feito / meta : 0;
  const pe = meta && esperado != null ? Math.min(1, esperado / meta) : null;
  const [tx0, ty0] = ponto(pe ?? 0, 66); const [tx1, ty1] = ponto(pe ?? 0, 94);
  return (
    <div className={`nv-gauge${mini ? ' mini' : ''}`}>
      <svg viewBox="0 0 200 112" role="img" aria-label={`${rotulo}: ${feito} de ${num(meta)}`}>
        <path d={arco(1)} className="nv-gauge-trilho" />
        {p > 0 && <path d={arco(p)} className="nv-gauge-valor"><title>{`Feito: ${feito} de ${num(meta)}`}</title></path>}
        {pe != null && <line x1={tx0} y1={ty0} x2={tx1} y2={ty1} className="nv-gauge-esperado"><title>{`Esperado: ${num(esperado)}`}</title></line>}
      </svg>
      <div className="nv-gauge-centro">
        <div className="nv-gauge-num" data-testid={numId}>{feito}</div>
        <div className="meta">{rotulo}</div>
      </div>
    </div>
  );
}

function Velocimetro({ negs, interacoes, metas, funil, ini, fim, hoje, dias }) {
  const [etapa, setEtapa] = useState('venda');
  const ch = useMemo(() => chegadas(negs, interacoes), [negs, interacoes]);
  const linha = funil.find((l) => l.etapa === etapa);
  const meta = linha.meta;
  const comHoje = hoje >= ini && hoje <= fim;
  const m = metasDoVelocimetro(metaDaEtapa(metasPorEtapa(metasDoMes(metas, mesDe(hoje))), etapa));
  const semIni = inicioDaSemana(hoje);
  const feitoSem = feitoNoPeriodo(negs, interacoes, etapa, semIni < ini ? ini : semIni, hoje, ch);
  const feitoDia = feitoNoPeriodo(negs, interacoes, etapa, hoje, hoje, ch);
  const unidade = etapa === 'venda' ? 'placas' : 'negociações';
  // Esperado da semana: meta diária × dias úteis já concluídos na semana; de hoje: a meta do dia.
  const concluidosSemana = diasUteisEntre(semIni, somarDias(hoje, -1), dias);
  const mini = [
    { rot: 'Semana', feito: feitoSem, meta: m.semana, esperado: Math.min(m.semana, m.dia * concluidosSemana), sub: 'meta = mês ÷ 4' },
    { rot: 'Hoje', feito: feitoDia, meta: m.dia, esperado: m.dia, sub: 'meta = semana ÷ 5' },
  ];
  return (
    <section className="nv-viz" data-testid="velocimetro">
      <div className="nv-viz-filtro" role="group" aria-label="Etapa do velocímetro">
        {ETAPAS.map((e) => (
          <button key={e.valor} type="button" className="opcao" aria-pressed={etapa === e.valor} onClick={() => setEtapa(e.valor)}>
            {e.valor === 'venda' ? 'Venda' : e.rotulo}</button>
        ))}
      </div>
      <Arco feito={linha.feito} meta={meta} esperado={linha.esperado} numId="velocimetro-feito"
        rotulo={meta ? `de ${meta} ${unidade} no período` : `${unidade} no período · sem meta`} />
      {linha.situacao && <p className={`nv-sit ${linha.situacao}`}><span aria-hidden="true">{SITUACAO[linha.situacao].ico}</span> {SITUACAO[linha.situacao].txt} · esperado {num(linha.esperado)} · projeção {num(linha.projecao)}</p>}
      {comHoje && m.mes > 0 && (
        <div className="nv-gauges-mini">
          {mini.map((t) => {
            const sit = situacao(t.feito, t.esperado);
            return (
              <div key={t.rot} className="nv-gauge-bloco" data-testid={`tile-${t.rot.toLowerCase()}`}>
                <div className="nv-gauge-titulo">{t.rot}</div>
                <Arco mini feito={t.feito} meta={t.meta} esperado={t.esperado} rotulo={`de ${num(t.meta)}`} />
                <div className={`nv-sit mini ${sit}`}><span aria-hidden="true">{SITUACAO[sit].ico}</span> esperado {num(Math.round(t.esperado * 100) / 100)}</div>
                <div className="meta nv-tile-sub">{t.sub}</div>
              </div>
            );
          })}
        </div>
      )}
      {!meta && <p className="meta">Sem meta de placas para o período. Defina em Ajustes.</p>}
    </section>
  );
}

function TabelaFunil({ funil }) {
  return (
    <section className="nv-viz">
      <table className="nv-tab" data-testid="funil-metas">
        <thead><tr><th>Etapa</th><th>Meta</th><th>Feito</th><th>Esperado</th><th>Projeção</th></tr></thead>
        <tbody>
          {funil.map((l) => (
            <tr key={l.etapa}>
              <td>{l.etapa === 'venda' ? 'Venda (placas)' : l.rotulo}</td>
              <td>{l.meta || '—'}</td>
              <td><strong>{l.feito}</strong>{l.situacao && l.situacao !== 'ok' ? <span className={`nv-sit-ico ${l.situacao}`} title={SITUACAO[l.situacao].txt}> {SITUACAO[l.situacao].ico}</span> : null}</td>
              <td data-testid={`esperado-${l.etapa}`}>{num(l.esperado)}</td>
              <td>{num(l.projecao)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="meta">Feito = negociações que chegaram à etapa no período (na venda, placas). Esperado = meta diária (mês ÷ 20) × dias úteis já concluídos. Projeção = ritmo atual até o fim do período. ▼ abaixo do esperado · ≈ quase lá.</p>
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
              <div className="nv-bullet" title={`Real ${pct(l.real)} (${l.foram} de ${l.base}) · alvo ${pct(l.alvo)}`}>
                {l.real != null && <div className="nv-bullet-real" style={{ width: `${Math.min(100, l.real * 100)}%` }} />}
                <div className="nv-bullet-alvo" style={{ left: `${Math.min(100, l.alvo * 100)}%` }} />
              </div>
              <span className="nv-conv-num">{l.real == null ? <span className="meta">{l.base ? `só ${l.base}` : 'sem dados'}</span> : pct(l.real)} <span className="meta">/ {pct(l.alvo)}</span></span>
            </div>
          </div>
        );
      })}
      <p className="meta">Real = das negociações que chegaram a uma etapa no período, quantas passaram para a seguinte (a partir de 3). Gargalo = a passagem mais abaixo do alvo.</p>
    </section>
  );
}

function Fontes({ fts }) {
  const max = Math.max(1, ...fts.map((f) => f.entraram));
  return (
    <section className="nv-viz" data-testid="fontes">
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
      <p className="meta">Negociações criadas no período. Retomadas não entram (não são entrada nova). Cotação = chegou à cotação ou além.</p>
    </section>
  );
}

// Análise SWOT do dia (IA). Gerada no seu aparelho quando há atividade nova hoje (no máximo 1×/hora; o botão gera na
// hora), guardada no aparelho e no banco (tabela analises_ia), de onde o painel dos gestores lê a última.
const UMA_HORA = 60 * 60 * 1000;
// Títulos da SWOT em negrito (o texto vem simples da IA).
const TITULOS_SWOT = /^(Forças|Fraquezas|Oportunidades|Ameaças):?$/;
function TextoIA({ texto }) {
  return (
    <div className="nv-ia-texto">
      {String(texto).split('\n').map((l, k) => {
        const t = l.trim();
        if (TITULOS_SWOT.test(t)) return <div key={k} className="nv-ia-tit">{t.replace(/:$/, '')}</div>;
        if (/^Mês:/.test(t)) return <div key={k} className="nv-ia-mes"><strong>Mês:</strong>{t.slice(4)}</div>;
        return <div key={k}>{l || '\u00a0'}</div>;
      })}
    </div>
  );
}
const quando = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
function Analise({ fatos, assinatura, hoje }) {
  const { sb, sessao, online, carregado, fila } = useNovo();
  const chave = `analise-dia:${hoje}`;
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
      const novo = { texto: data.analise, dia: hoje, em: new Date().toISOString(), assinatura };
      try { localStorage.setItem(chave, JSON.stringify(novo)); } catch { /* sem armazenamento */ }
      setEstado(novo);
      // Para os gestores (melhor esforço: se falhar, a próxima geração grava).
      if (sessao?.user?.id) {
        sb.from('analises_ia').upsert({ user_id: sessao.user.id, dia: hoje, texto: novo.texto, gerada_em: novo.em }).then(() => {}, () => {});
      }
    } catch (e) {
      setEstado((x) => ({ ...x, gerando: false, erro: `Não consegui gerar agora (${e.message || e}).` }));
    }
  };
  useEffect(() => {
    let guardado = null;
    try { guardado = JSON.parse(localStorage.getItem(chave) || 'null'); } catch { /* nada */ }
    setEstado(guardado);
    // Gera sozinho quando houve atividade hoje e ela mudou desde a última análise (no máximo 1×/hora).
    const velha = !guardado || (guardado.assinatura !== assinatura && Date.now() - new Date(guardado.em).getTime() > UMA_HORA);
    if (assinatura && velha && pronto && online) {
      const t = setTimeout(gerar, 1500);
      return () => clearTimeout(t);
    }
    return undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave, assinatura, pronto]);
  return (
    <section className="nv-viz nv-ia" data-testid="analise-ia">
      {estado?.texto ? <TextoIA texto={estado.texto} /> : !estado?.gerando && <p className="meta">Sem análise de hoje ainda. Ela sai sozinha quando houver atividade registrada hoje, ou toque em Gerar.</p>}
      {estado?.gerando && <p className="meta">Analisando os números…</p>}
      {estado?.erro && <p className="erro-txt">{estado.erro}</p>}
      <div className="nv-ia-rodape">
        <span className="meta">{estado?.em ? `Gerada ${quando(estado.em)} · Gemini` : 'Gemini'}</span>
        <button type="button" className="nv-linkbtn" disabled={estado?.gerando || !online || !pronto} onClick={gerar}>{estado?.texto ? 'Atualizar' : 'Gerar'}</button>
      </div>
    </section>
  );
}

// A mesma análise, só leitura (painel dos gestores).
function AnaliseGuardada({ a, hoje }) {
  return (
    <section className="nv-viz nv-ia" data-testid="analise-gestor">
      {a?.texto ? <TextoIA texto={a.texto} /> : <p className="meta">O consultor ainda não gerou a análise.</p>}
      {a?.gerada_em && <div className="nv-ia-rodape"><span className="meta">{a.dia !== hoje ? 'De outro dia · ' : ''}Gerada {quando(a.gerada_em)} · Gemini</span></div>}
    </section>
  );
}

// Resumo do período em texto: os números do painel, por extenso.
const plural = (n, um, varios) => `${num(n)} ${n === 1 ? um : varios}`;
const lista = (pares) => pares.map(([k, v]) => `${k} ${v}`).join(', ');
function Resumo({ r, titulo }) {
  const linha = (rot, conteudo, tid) => <p className="nv-resumo-p-l" data-testid={tid}><strong>{rot}:</strong> {conteudo}</p>;
  const nomes = r.captados.map((c) => c.titulo).filter(Boolean);
  return (
    <section className="nv-viz nv-resumo-p" data-testid="resumo-periodo">
      <p className="nv-resumo-p-tit">{titulo}</p>
      {linha('Captação', r.captados.length
        ? <>{plural(r.captados.length, 'cliente', 'clientes')} ({lista(r.porContexto)}){nomes.length ? `: ${nomes.slice(0, 20).join(', ')}${nomes.length > 20 ? ` e mais ${nomes.length - 20}` : ''}` : ''}. Por canal: {lista(r.porOrigem)}.</>
        : 'nenhum cliente novo.', 'resumo-captacao')}
      {linha('Avanços', `${r.avancos.map((a) => `${a.feito} ${a.rotulo.toLowerCase()}`).join(', ')} · ${plural(r.contatos, 'contato registrado', 'contatos registrados')}.`)}
      {linha('Vendas', r.vendas.negociacoes
        ? `${plural(r.vendas.negociacoes, 'negociação', 'negociações')}, ${plural(r.vendas.placas, 'placa', 'placas')}, ${reais(r.vendas.adesao)} de adesão (${r.vendas.nomes.join(', ')}).`
        : 'nenhuma no período.', 'resumo-vendas')}
      {linha('Perdidas', r.perdidas.total ? `${r.perdidas.total} (${lista(r.perdidas.motivos)})${r.retomadas ? ` · ${plural(r.retomadas, 'nova negociação agendada', 'novas negociações agendadas')} para retomar` : ''}.` : 'nenhuma.')}
      {r.mesa && linha('Na mesa agora', `${plural(r.mesa.negociacoes, 'negociação', 'negociações')} do Diagnóstico em diante, ${plural(r.mesa.placas, 'veículo', 'veículos')}, ${reais(r.mesa.valor)} em adesões.`, 'resumo-mesa')}
      {linha('Despesas', r.despesas.total ? `${reais(r.despesas.total)} (${r.despesas.porTipo.map(([t, v]) => `${despesa(t).rotulo} ${reais(v)}`).join(', ')}).` : reais(0))}
      {r.apoio.length > 0 && linha('Pediu apoio', r.apoio.map((a) => `${a.titulo} (${rotuloEtapa(a.etapa)}): ${a.apoio}`).join(' · '))}
    </section>
  );
}

function Quadro({ d }) {
  const linha = (rot, v, cls = '', tid) => <div className={`nv-dre-l ${cls}`} data-testid={tid}><span>{rot}</span><span>{v}</span></div>;
  return (
    <section className="nv-viz nv-dre" data-testid="dre">
      <div className="nv-dre-grupo">Realizado</div>
      {linha(`Adesões (${d.placas} placa${d.placas === 1 ? '' : 's'})`, reais(d.receita), '', 'dre-receita')}
      {linha('Despesas de acompanhamento', d.despesas ? `− ${reais(d.despesas)}` : reais(0), 'neg')}
      {d.porTipo.map(([t, v]) => linha(`${despesa(t).rotulo}`, reais(v), 'sub'))}
      {linha('Resultado', reais(d.resultado), `total ${d.resultado < 0 ? 'neg' : ''}`, 'dre-resultado')}
      {d.mensalidades > 0 && linha('Mensalidades vendidas (informativo)', `${reais(d.mensalidades)}/mês`, 'sub')}

      <div className="nv-dre-grupo">Projeção do período</div>
      {d.noRitmo && linha(`No ritmo atual (${num(d.noRitmo.placas)} placas)`, reais(d.noRitmo.resultado), d.noRitmo.resultado < 0 ? 'neg' : '')}
      {d.seMeta ? linha(`Se bater a meta (${d.seMeta.placas} placas)`, reais(d.seMeta.resultado), d.seMeta.resultado < 0 ? 'neg' : '') : linha('Se bater a meta', 'sem meta', 'sub')}
      <p className="meta">Adesão média {reais(d.mediaPlaca)} por placa · despesas projetadas {reais(d.despesasProj)} (no ritmo dos dias úteis).</p>

      <div className="nv-dre-grupo">Em negociação hoje (do Diagnóstico em diante)</div>
      {linha(`${d.perspectiva.negociacoes} negociação(ões) · ${d.perspectiva.placas} veículo(s)`, reais(d.perspectiva.valor), '', 'dre-aberto')}
      {linha('Esperado pelas taxas do funil', reais(d.perspectiva.ponderado), 'sub')}
    </section>
  );
}

// Escolha do período: setas trocam o mês inteiro; "Período" abre De/Até para um intervalo livre.
export const rotuloPeriodo = ({ ini, fim }, hoje) => (ini === fim ? (ini === hoje ? 'Hoje' : formatarData(ini))
  : ehMesInteiro(ini, fim) ? rotuloMes(ini) : `${formatarData(ini).slice(0, 5)} a ${formatarData(fim)}`);
export function SeletorPeriodo({ periodo, onChange, hoje, titulo = 'Painel' }) {
  const [aberto, setAberto] = useState(false);
  const [de, setDe] = useState(periodo.ini);
  const [ate, setAte] = useState(periodo.fim);
  const inteiro = ehMesInteiro(periodo.ini, periodo.fim);
  const mes = mesDe(periodo.ini);
  const irMes = (m) => { onChange(periodoDoMes(m)); setAberto(false); };
  const valido = de && ate && de <= ate;
  return (
    <div className="nv-periodo">
      <div className="nv-mes">
        <button type="button" className="menu-btn" onClick={() => irMes(somarMeses(mes, -1))} aria-label="Mês anterior">‹</button>
        <h1 data-testid="titulo-periodo">{titulo} · {rotuloPeriodo(periodo, hoje)}</h1>
        <button type="button" className="menu-btn" onClick={() => irMes(inteiro ? somarMeses(mes, 1) : mes)} aria-label="Próximo mês" disabled={inteiro && mes >= mesDe(hoje)}>›</button>
      </div>
      <div className="nv-viz-filtro nv-periodo-chips" role="group" aria-label="Período">
        <button type="button" className="opcao" aria-pressed={periodo.ini === hoje && periodo.fim === hoje} onClick={() => { onChange({ ini: hoje, fim: hoje }); setAberto(false); }} data-testid="periodo-hoje">HOJE</button>
        <button type="button" className="opcao" aria-pressed={inteiro && mes === mesDe(hoje)} onClick={() => irMes(mesDe(hoje))} data-testid="periodo-mes">Mês atual</button>
        <button type="button" className="opcao" aria-pressed={aberto} onClick={() => { setDe(periodo.ini); setAte(periodo.fim); setAberto((x) => !x); }} data-testid="abrir-periodo">Datas…</button>
      </div>
      {aberto && (
        <div className="nv-viz nv-periodo-form">
          <div className="nv-grade">
            <label className="nv-mini">De<input type="date" value={de} onChange={(e) => setDe(e.target.value)} data-testid="periodo-de" /></label>
            <label className="nv-mini">Até<input type="date" value={ate} onChange={(e) => setAte(e.target.value)} data-testid="periodo-ate" /></label>
          </div>
          {!valido && <p className="erro-txt">A data inicial precisa ser antes da final.</p>}
          <button type="button" className="btn" style={{ marginTop: 10 }} disabled={!valido} onClick={() => { onChange({ ini: de, fim: ate }); setAberto(false); }}>Ver este período</button>
        </div>
      )}
    </div>
  );
}

export default function PainelVista({ negs, interacoes, diario = [], metas = {}, dias, ini, fim, hoje, analise = false, analiseGuardada }) {
  const padrao = adesaoPadrao(metas);
  const funil = useMemo(() => funilMetas({ negs, interacoes, metas, ini, fim, hoje, dias }), [negs, interacoes, metas, ini, fim, hoje, dias]);
  const conv = useMemo(() => conversoes(negs, interacoes, ini, fim, metasDoMes(metas, mesDe(fim))), [negs, interacoes, ini, fim, metas]);
  const fts = useMemo(() => fontes(negs, ini, fim), [negs, ini, fim]);
  const d = quadroGeral({ negs, diario, metas, padrao, ini, fim, hoje, dias });
  const r = resumoDoPeriodo({ negs, interacoes, diario, padrao, ini, fim, funil, d });
  // A análise da IA é sempre do dia de hoje (com um panorama do mês), qualquer que seja o período da tela.
  const fatos = analise ? fatosDoDia({ negs, interacoes, diario, metas, padrao, hoje, dias }) : null;
  const hojeInts = analise ? interacoes.filter((i) => isoDoInstante(i.data) === hoje).length : 0;
  const hojeDiario = analise ? diario.filter((x) => x.data === hoje).length : 0;
  const assinatura = hojeInts || hojeDiario ? `${hojeInts}:${hojeDiario}` : '';
  return (
    <div className="nv-painel">
      <h2>Velocímetro</h2>
      <Velocimetro negs={negs} interacoes={interacoes} metas={metas} funil={funil} ini={ini} fim={fim} hoje={hoje} dias={dias} />
      <h2>Funil</h2>
      <TabelaFunil funil={funil} />
      <h2>Conversões: alvo × real</h2>
      <Conversoes conv={conv} />
      <h2>Fontes de captação</h2>
      <Fontes fts={fts} />
      <h2>Quadro geral</h2>
      <Quadro d={d} />
      <h2>Resumo do período</h2>
      <Resumo r={r} titulo={rotuloPeriodo({ ini, fim }, hoje)} />
      {(analise || analiseGuardada !== undefined) && <h2>Análise do dia (SWOT · IA)</h2>}
      {analise && <Analise fatos={fatos} assinatura={assinatura} hoje={hoje} />}
      {!analise && analiseGuardada !== undefined && <AnaliseGuardada a={analiseGuardada} hoje={hoje} />}
    </div>
  );
}

export { DESPESAS };
