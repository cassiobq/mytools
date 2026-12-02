'use client';
// Seu painel: dados para orientar a disciplina. Começa básico e cresce com o tempo.
import { useState } from 'react';
import { useNovo } from '../_c/Provider.js';
import PainelVista from '../_c/PainelVista.js';
import { blocosDe } from '../../../lib/novo/agenda.js';
import { mesDe, somarMeses, rotuloMes } from '../../../lib/novo/tempo.js';
import { hojeISO } from '../../../lib/datas.js';

export default function Painel() {
  const { negs, interacoes, diario, config } = useNovo();
  const hoje = hojeISO();
  const [mes, setMes] = useState(mesDe(hoje));
  const [linha, setLinha] = useState(false);
  return (
    <main>
      <div className="nv-mes">
        <button type="button" className="menu-btn" onClick={() => setMes(somarMeses(mes, -1))} aria-label="Mês anterior">‹</button>
        <h1>Painel · {rotuloMes(mes)}</h1>
        <button type="button" className="menu-btn" onClick={() => setMes(somarMeses(mes, 1))} aria-label="Próximo mês" disabled={mes >= mesDe(hoje)}>›</button>
      </div>
      <PainelVista negs={negs} interacoes={interacoes} diario={diario} metas={config?.metas || {}} dias={blocosDe(config).dias} mes={mes} hoje={hoje} timeline={linha} />
      {!linha && <button type="button" className="btn sec" style={{ marginTop: 14 }} onClick={() => setLinha(true)}>Ver linha do tempo (como os gestores veem)</button>}
    </main>
  );
}
