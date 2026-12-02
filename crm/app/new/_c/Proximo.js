'use client';
// Próximo passo: natureza (decide o bloco: presencial de manhã, escritório à tarde) + quando.
// "Só o dia" cai no bloco; "com hora" é compromisso (vai para o Google Agenda); "outro mês" = dia 1º útil, sem hora.
import { TIPOS } from '../../../lib/novo/funil.js';
import { somarMeses, mesDe, rotuloMes, primeiroDiaUtil } from '../../../lib/novo/tempo.js';
import { hojeISO, somarDias, inicioDaSemana, formatarData } from '../../../lib/datas.js';

export function atalhosDia(hoje = hojeISO()) {
  return [
    { rotulo: 'Hoje', data: hoje },
    { rotulo: 'Amanhã', data: somarDias(hoje, 1) },
    { rotulo: 'Em 2 dias', data: somarDias(hoje, 2) },
    { rotulo: 'Próx. segunda', data: somarDias(inicioDaSemana(hoje), 7) },
  ];
}

export default function Proximo({ valor, onChange, permitirNenhum = true, dias }) {
  const v = valor || {};
  const hoje = hojeISO();
  const mudar = (x) => onChange({ ...v, ...x });
  const modo = v.mes ? 'mes' : v.data ? 'dia' : 'nenhum';
  const meses = [1, 2, 3, 6].map((k) => ({ k, mes: somarMeses(mesDe(hoje), k) }));
  return (
    <div className="nv-proximo">
      <label className="rot">Próximo passo</label>
      <div className="chips" role="group" aria-label="Natureza do próximo passo">
        {TIPOS.map((t) => (
          <button key={t.valor} type="button" className="opcao" aria-pressed={v.tipo === t.valor} onClick={() => mudar({ tipo: t.valor })}>
            {t.ico} {t.rotulo}
          </button>
        ))}
      </div>
      <label className="rot">Quando</label>
      <div className="chips" role="group" aria-label="Quando">
        {permitirNenhum && <button type="button" className="opcao" aria-pressed={modo === 'nenhum'} onClick={() => onChange({ tipo: v.tipo })}>Sem próximo passo</button>}
        {atalhosDia(hoje).map((a) => (
          <button key={a.rotulo} type="button" className="opcao" aria-pressed={modo === 'dia' && v.data === a.data}
            onClick={() => mudar({ data: a.data, mes: null })}>{a.rotulo}</button>
        ))}
        {meses.map(({ k, mes }) => (
          <button key={k} type="button" className="opcao" aria-pressed={modo === 'mes' && v.mes === mes}
            onClick={() => mudar({ mes, data: null, hora: null })}>{k === 1 ? 'Mês que vem' : `${k} meses`}</button>
        ))}
      </div>
      <div className="linha" style={{ marginTop: 8 }}>
        <label className="nv-mini">Outro dia
          <input type="date" value={modo === 'dia' ? v.data : ''} min={hoje} onChange={(e) => mudar({ data: e.target.value || null, mes: null })} />
        </label>
        <label className="nv-mini">Outro mês
          <input type="month" value={modo === 'mes' ? v.mes.slice(0, 7) : ''} min={hoje.slice(0, 7)}
            onChange={(e) => mudar({ mes: e.target.value ? `${e.target.value}-01` : null, data: null, hora: null })} />
        </label>
      </div>
      {modo === 'dia' && (
        <label className="nv-mini" style={{ marginTop: 8 }}>Hora marcada com a pessoa (opcional — vira compromisso)
          <input type="time" value={v.hora || ''} onChange={(e) => mudar({ hora: e.target.value || null })} />
        </label>
      )}
      <p className="meta" data-testid="proximo-resumo">
        {modo === 'nenhum' && 'Sem próximo passo.'}
        {modo === 'dia' && `${formatarData(v.data)}${v.hora ? ` às ${v.hora.replace(':', 'h')} (compromisso)` : ' · no bloco do dia'}`}
        {modo === 'mes' && `${rotuloMes(v.mes)} · dia ${formatarData(primeiroDiaUtil(v.mes, dias)).slice(0, 5)} (para planejar no início do mês)`}
        {modo !== 'nenhum' && !v.tipo && ' Escolha a natureza.'}
      </p>
    </div>
  );
}

export const proximoValido = (p) => !p || (!p.data && !p.mes) || Boolean(p.tipo);
