'use client';
// Próximo passo, compacto: a natureza num seletor (decide o bloco: presencial de manhã, escritório à tarde) e o "quando"
// numa linha de atalhos. "Só o dia" cai no bloco; hora marcada (opcional) vira compromisso; "mês que vem"/outro mês =
// dia 1º útil, sem hora.
import { useState } from 'react';
import { TIPOS } from '../../../lib/novo/funil.js';
import { somarMeses, mesDe, rotuloMes, primeiroDiaUtil } from '../../../lib/novo/tempo.js';
import { hojeISO, somarDias, inicioDaSemana, formatarData } from '../../../lib/datas.js';

export function atalhosDia(hoje = hojeISO()) {
  return [
    { rotulo: 'Hoje', data: hoje },
    { rotulo: 'Amanhã', data: somarDias(hoje, 1) },
    { rotulo: '2 dias', data: somarDias(hoje, 2) },
    { rotulo: 'Segunda', data: somarDias(inicioDaSemana(hoje), 7) },
  ];
}

export default function Proximo({ valor, onChange, permitirNenhum = false, dias }) {
  const v = valor || {};
  const hoje = hojeISO();
  const mudar = (x) => onChange({ ...v, ...x });
  const modo = v.mes ? 'mes' : v.data ? 'dia' : 'nenhum';
  const mesQueVem = somarMeses(mesDe(hoje), 1);
  const atalho = atalhosDia(hoje).some((a) => a.data === v.data) || v.mes === mesQueVem;
  const [outro, setOutro] = useState(modo !== 'nenhum' && !atalho);
  const [comHora, setComHora] = useState(Boolean(v.hora));
  return (
    <div className="nv-proximo">
      <label className="rot" htmlFor="nv-prox-tipo">Próximo passo</label>
      <select id="nv-prox-tipo" className="nv-select" aria-label="Natureza do próximo passo" value={v.tipo || ''} onChange={(e) => mudar({ tipo: e.target.value || null })}>
        <option value="">Escolha…</option>
        {TIPOS.map((t) => <option key={t.valor} value={t.valor}>{t.ico} {t.rotulo}</option>)}
      </select>
      <div className="chips nv-rolagem" role="group" aria-label="Quando" style={{ marginTop: 8 }}>
        {atalhosDia(hoje).map((a) => (
          <button key={a.rotulo} type="button" className="opcao" aria-pressed={modo === 'dia' && v.data === a.data && !outro}
            onClick={() => { setOutro(false); mudar({ data: a.data, mes: null }); }}>{a.rotulo}</button>
        ))}
        <button type="button" className="opcao" aria-pressed={modo === 'mes' && v.mes === mesQueVem && !outro}
          onClick={() => { setOutro(false); mudar({ mes: mesQueVem, data: null, hora: null }); }}>Mês que vem</button>
        <button type="button" className="opcao" aria-pressed={outro} aria-label="Outra data" onClick={() => setOutro((o) => !o)}>📅</button>
        {permitirNenhum && <button type="button" className="opcao" aria-pressed={modo === 'nenhum'} onClick={() => { setOutro(false); onChange({ tipo: v.tipo }); }}>Sem</button>}
      </div>
      {outro && (
        <div className="linha" style={{ marginTop: 8 }}>
          <label className="nv-mini">Dia
            <input type="date" value={modo === 'dia' ? v.data : ''} min={hoje} onChange={(e) => mudar({ data: e.target.value || null, mes: null })} />
          </label>
          <label className="nv-mini">ou mês
            <input type="month" value={modo === 'mes' ? v.mes.slice(0, 7) : ''} min={hoje.slice(0, 7)}
              onChange={(e) => mudar({ mes: e.target.value ? `${e.target.value}-01` : null, data: null, hora: null })} />
          </label>
        </div>
      )}
      {modo === 'dia' && !comHora && <button type="button" className="nv-linkbtn" style={{ marginLeft: 0, marginTop: 6 }} onClick={() => setComHora(true)}>+ hora marcada</button>}
      {modo === 'dia' && comHora && (
        <label className="nv-mini" style={{ marginTop: 8 }}>Hora marcada com a pessoa (vira compromisso)
          <input type="time" value={v.hora || ''} onChange={(e) => mudar({ hora: e.target.value || null })} />
        </label>
      )}
      <p className="meta" data-testid="proximo-resumo">
        {modo === 'nenhum' && 'Sem próximo passo.'}
        {modo === 'dia' && `${formatarData(v.data)}${v.hora ? ` às ${v.hora.replace(':', 'h')} (compromisso)` : ' · no bloco do dia'}`}
        {modo === 'mes' && `${rotuloMes(v.mes)} · dia ${formatarData(primeiroDiaUtil(v.mes, dias)).slice(0, 5)} (para planejar)`}
        {modo !== 'nenhum' && !v.tipo && ' Escolha a natureza.'}
      </p>
    </div>
  );
}

// Card aberto precisa de próximo passo (natureza + quando). Para tirar da agenda, marque como perdido.
export const proximoValido = (p) => Boolean(p && p.tipo && (p.data || p.mes));
