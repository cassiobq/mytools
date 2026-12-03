'use client';
// Painel dos gestores: link público só de leitura (?t=token). Os dados vêm da função painel_gestor (sem telefone,
// sem placa, sem o que estiver marcado como "só para mim"). Mesmo painel do consultor, com o resumo do período em texto
// e a última análise SWOT do dia gerada pela IA no aparelho do consultor.
import { useEffect, useState } from 'react';
import { useNovo } from '../_c/Provider.js';
import PainelVista, { SeletorPeriodo } from '../_c/PainelVista.js';
import { periodoDoMes } from '../../../lib/novo/dashboard.js';
import { mesDe, somarMeses } from '../../../lib/novo/tempo.js';
import { hojeISO, inicioDaSemana } from '../../../lib/datas.js';

const menor = (...xs) => xs.sort()[0];

export default function Gestor() {
  const { sb } = useNovo();
  const hoje = hojeISO();
  const [token, setToken] = useState(null);
  const [painel, setPainel] = useState(() => periodoDoMes(mesDe(hoje)));
  const [dados, setDados] = useState(undefined);
  const [erro, setErro] = useState(null);
  useEffect(() => { setToken(new URLSearchParams(window.location.search).get('t')); }, []);
  // Busca do mês anterior ao período (chegadas às etapas) e da semana atual (velocímetro) até o fim do período.
  const buscaIni = menor(somarMeses(mesDe(painel.ini), -1), inicioDaSemana(hoje));
  const buscaFim = painel.fim;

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
  return (
    <main className="nv-gestor">
      <SeletorPeriodo periodo={painel} onChange={setPainel} hoje={hoje} titulo={dados.consultor} />
      <p className="meta">Atualiza sozinho a cada minuto.</p>
      <PainelVista negs={dados.negociacoes} interacoes={dados.interacoes} diario={dados.diario}
        metas={dados.metas} dias={dados.blocos?.dias || [1, 2, 3, 4, 5]} ini={painel.ini} fim={painel.fim} hoje={hoje}
        analiseGuardada={dados.analise ?? null} />
    </main>
  );
}
