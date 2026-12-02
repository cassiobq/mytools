'use client';
// Painel dos gestores: link público só de leitura (?t=token). Os dados vêm da função painel_gestor (sem telefone,
// sem placa, sem o que estiver marcado como "só para mim"). Relatório vivo das atividades do consultor.
import { useEffect, useState } from 'react';
import { useNovo } from '../_c/Provider.js';
import PainelVista, { Linha, PERIODOS } from '../_c/PainelVista.js';
import { mesDe, rotuloMes, somarMeses } from '../../../lib/novo/tempo.js';
import { fimDoMes } from '../../../lib/novo/painel.js';
import { hojeISO, formatarData } from '../../../lib/datas.js';

export default function Gestor() {
  const { sb } = useNovo();
  const hoje = hojeISO();
  const [token, setToken] = useState(null);
  const [periodo, setPeriodo] = useState('hoje');
  const [mes, setMes] = useState(mesDe(hoje));
  const [dados, setDados] = useState(undefined);
  const [erro, setErro] = useState(null);
  useEffect(() => { setToken(new URLSearchParams(window.location.search).get('t')); }, []);
  const p = PERIODOS(hoje).find((x) => x.valor === periodo);
  const ini = periodo === 'mes' ? mes : p.inicio;
  const fim = periodo === 'mes' ? fimDoMes(mes) : p.fim;

  useEffect(() => {
    if (token === null) return;
    if (!token) { setDados(null); return; }
    let vivo = true;
    // Busca o mês inteiro (para o painel) mais as 8 semanas anteriores (para a média de atividade).
    const busca = async () => {
      const { data, error } = await sb.rpc('painel_gestor', { token, inicio: ini < mes ? ini : mes, fim: fim > fimDoMes(mes) ? fim : fimDoMes(mes) });
      if (!vivo) return;
      if (error) setErro(error.message);
      setDados(data || null);
    };
    busca();
    const t = setInterval(busca, 60000);
    return () => { vivo = false; clearInterval(t); };
  }, [token, ini, fim, mes, sb]);

  if (dados === undefined) return <main className="vazio">Carregando…</main>;
  if (!dados) return <main><h1>Painel</h1><p className="vazio">{erro || 'Link inválido ou desligado. Peça um link novo ao consultor.'}</p></main>;
  const dentro = (d) => d >= ini && d <= fim;
  const ints = dados.interacoes.filter((i) => dentro(new Date(i.data).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })));
  const diario = dados.diario.filter((d) => dentro(d.data));
  const hojeAtiv = ints.length;
  const empresas = new Set(ints.map((i) => i.negociacao_id)).size;
  const gastos = diario.filter((d) => d.tipo !== 'atividade').reduce((s, d) => s + Number(d.valor || 0), 0);
  return (
    <main className="nv-gestor">
      <h1>{dados.consultor} · atividades</h1>
      <p className="meta">Atualiza sozinho a cada minuto · {formatarData(ini)}{ini !== fim ? ` a ${formatarData(fim)}` : ''}</p>
      <div className="chips" role="group" aria-label="Período">
        {PERIODOS(hoje).map((x) => <button key={x.valor} type="button" className="opcao" aria-pressed={periodo === x.valor} onClick={() => setPeriodo(x.valor)}>{x.rotulo}</button>)}
      </div>
      {periodo === 'mes' && (
        <div className="nv-mes">
          <button type="button" className="menu-btn" onClick={() => setMes(somarMeses(mes, -1))} aria-label="Mês anterior">‹</button>
          <h2 style={{ margin: 0 }}>{rotuloMes(mes)}</h2>
          <button type="button" className="menu-btn" disabled={mes >= mesDe(hoje)} onClick={() => setMes(somarMeses(mes, 1))} aria-label="Próximo mês">›</button>
        </div>
      )}
      <div className="nv-kpis">
        <div className="nv-kpi"><div className="meta">Contatos</div><div className="nv-num" data-testid="g-contatos">{hojeAtiv}</div></div>
        <div className="nv-kpi"><div className="meta">Negociações trabalhadas</div><div className="nv-num">{empresas}</div></div>
        <div className="nv-kpi"><div className="meta">Vendas</div><div className="nv-num">{ints.filter((i) => i.resultado === 'ganha').length}</div></div>
        <div className="nv-kpi"><div className="meta">Despesas</div><div className="nv-num">{gastos.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}</div></div>
      </div>
      <Linha negs={dados.negociacoes} interacoes={ints} diario={diario} />
      <PainelVista negs={dados.negociacoes} interacoes={dados.interacoes} historico={dados.historico} diario={dados.diario}
        metas={dados.metas} dias={dados.blocos?.dias || [1, 2, 3, 4, 5]} mes={mes} hoje={hoje} />
    </main>
  );
}
