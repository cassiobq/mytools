'use client';
// Painel dos gestores: link público só de leitura (?t=token). Os dados vêm da função painel_gestor (sem telefone,
// sem placa, sem o que estiver marcado como "só para mim"). Mesmo painel do consultor (sem a análise da IA) e, embaixo,
// a linha do tempo com os contatos, anotações e despesas do período.
import { useEffect, useState } from 'react';
import { useNovo } from '../_c/Provider.js';
import PainelVista, { Linha, PERIODOS } from '../_c/PainelVista.js';
import { mesDe, rotuloMes, somarMeses, isoDoInstante } from '../../../lib/novo/tempo.js';
import { fimDoMes, reais } from '../../../lib/novo/painel.js';
import { hojeISO, formatarData, inicioDaSemana } from '../../../lib/datas.js';

const menor = (...xs) => xs.sort()[0];
const maior = (...xs) => xs.sort().at(-1);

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
  // Busca do 3º mês anterior (conversões reais e fontes de 3 meses) até o fim do mês do painel.
  const buscaIni = menor(somarMeses(mes, -3), ini, inicioDaSemana(hoje));
  const buscaFim = maior(fim, fimDoMes(mes));

  useEffect(() => {
    if (token === null) return;
    if (!token) { setDados(null); return; }
    let vivo = true;
    const busca = async () => {
      const { data, error } = await sb.rpc('painel_gestor', { token, inicio: buscaIni, fim: buscaFim });
      if (!vivo) return;
      if (error) setErro(error.message);
      setDados(data || null);
    };
    busca();
    const t = setInterval(busca, 60000);
    return () => { vivo = false; clearInterval(t); };
  }, [token, buscaIni, buscaFim, sb]);

  if (dados === undefined) return <main className="vazio">Carregando…</main>;
  if (!dados) return <main><h1>Painel</h1><p className="vazio">{erro || 'Link inválido ou desligado. Peça um link novo ao consultor.'}</p></main>;
  const dentro = (d) => d >= ini && d <= fim;
  const ints = dados.interacoes.filter((i) => dentro(isoDoInstante(i.data)));
  const diario = dados.diario.filter((d) => dentro(d.data));
  const contatos = ints.filter((i) => !['adiada', 'apoio'].includes(i.resultado)).length;
  const gastos = diario.filter((d) => d.tipo !== 'atividade').reduce((s, d) => s + Number(d.valor || 0), 0);
  return (
    <main className="nv-gestor">
      <div className="nv-mes">
        <button type="button" className="menu-btn" onClick={() => setMes(somarMeses(mes, -1))} aria-label="Mês anterior">‹</button>
        <h1>{dados.consultor} · {rotuloMes(mes)}</h1>
        <button type="button" className="menu-btn" disabled={mes >= mesDe(hoje)} onClick={() => setMes(somarMeses(mes, 1))} aria-label="Próximo mês">›</button>
      </div>
      <p className="meta">Atualiza sozinho a cada minuto.</p>
      <PainelVista negs={dados.negociacoes} interacoes={dados.interacoes} diario={dados.diario}
        metas={dados.metas} dias={dados.blocos?.dias || [1, 2, 3, 4, 5]} mes={mes} hoje={hoje} />

      <h2>Atividades, anotações e despesas</h2>
      <div className="chips" role="group" aria-label="Período">
        {PERIODOS(hoje).map((x) => <button key={x.valor} type="button" className="opcao" aria-pressed={periodo === x.valor} onClick={() => setPeriodo(x.valor)}>{x.rotulo}</button>)}
      </div>
      <p className="meta">{formatarData(ini)}{ini !== fim ? ` a ${formatarData(fim)}` : ''} · <span data-testid="g-contatos">{contatos}</span> contato(s) · {new Set(ints.map((i) => i.negociacao_id)).size} negociação(ões) · {reais(gastos)} em despesas</p>
      <Linha negs={dados.negociacoes} interacoes={ints} diario={diario} />
    </main>
  );
}
