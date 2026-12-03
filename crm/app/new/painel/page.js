'use client';
// Seu painel: velocímetro, funil, conversões, fontes, quadro geral, resumo do período e a análise SWOT do dia (IA),
// do mês ou de um período livre. Os gestores veem o mesmo (a análise, só leitura).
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
  return (
    <main>
      <SeletorPeriodo periodo={periodo} onChange={setPeriodo} hoje={hoje} />
      <PainelVista negs={negs} interacoes={interacoes} diario={diario} metas={config?.metas || {}} dias={blocosDe(config).dias}
        ini={periodo.ini} fim={periodo.fim} hoje={hoje} analise />
    </main>
  );
}
