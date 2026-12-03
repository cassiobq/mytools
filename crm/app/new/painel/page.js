'use client';
// Seu painel: velocímetro, funil, conversões, fontes, quadro geral e a análise da IA, do mês ou de um período livre.
// Os gestores veem o mesmo (sem a IA).
import { useState } from 'react';
import { useNovo } from '../_c/Provider.js';
import PainelVista, { SeletorPeriodo } from '../_c/PainelVista.js';
import { blocosDe } from '../../../lib/novo/agenda.js';
import { mesDe } from '../../../lib/novo/tempo.js';
import { periodoDoMes } from '../../../lib/novo/dashboard.js';
import { hojeISO } from '../../../lib/datas.js';

export default function Painel() {
  const { negs, interacoes, diario, config } = useNovo();
  const hoje = hojeISO();
  const [periodo, setPeriodo] = useState(() => periodoDoMes(mesDe(hoje)));
  const [linha, setLinha] = useState(false);
  return (
    <main>
      <SeletorPeriodo periodo={periodo} onChange={setPeriodo} hoje={hoje} />
      <PainelVista negs={negs} interacoes={interacoes} diario={diario} metas={config?.metas || {}} dias={blocosDe(config).dias}
        ini={periodo.ini} fim={periodo.fim} hoje={hoje} timeline={linha} analise />
      {!linha && <button type="button" className="btn sec" style={{ marginTop: 14 }} onClick={() => setLinha(true)}>Ver linha do tempo (como os gestores veem)</button>}
    </main>
  );
}
