'use client';
// Agenda do dia em dois níveis: compromissos com hora (com botão para o Google Agenda) e os blocos de tempo
// (presencial de manhã, escritório à tarde) com os follow-ups "só com o dia". Atrasados aparecem no topo de hoje.
import { useEffect, useState } from 'react';
import { useNovo } from '../_c/Provider.js';
import { useUI } from '../_c/Shell.js';
import Card from '../_c/Card.js';
import { doDia, atrasadas, blocosDe, compromissoDe } from '../../../lib/novo/agenda.js';
import { linkAgenda } from '../../../lib/agenda.js';
import { hojeISO, somarDias, formatarData, deISO } from '../../../lib/datas.js';

export default function Agenda() {
  const { negs, config, pessoasPorId } = useNovo();
  const { abrirCard } = useUI();
  const hoje = hojeISO();
  const [dia, setDia] = useState(hoje);
  useEffect(() => { const d = new URLSearchParams(window.location.search).get('dia'); if (d) setDia(d); }, []);
  const b = blocosDe(config);
  const d = doDia(negs, dia);
  const atr = dia === hoje ? atrasadas(negs, hoje) : [];
  const limite = Number(b.limite) || 8;
  const nomeDia = deISO(dia).toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: '2-digit' });
  const diaUtil = b.dias.includes(deISO(dia).getDay());
  const bloco = (titulo, faixa, lista, chave) => (
    <section className="nv-bloco" data-testid={`bloco-${chave}`}>
      <h2>{titulo} {faixa ? `(${faixa[0]}–${faixa[1]})` : ''} <span className="nv-cont">{lista.length}</span></h2>
      {lista.length > limite && <p className="dica">Dia cheio: {lista.length} atividades (seu limite é {limite}). Redistribua remarcando alguns cards.</p>}
      {!lista.length && <p className="nv-vazio">Nada marcado.</p>}
      <div className="nv-lista">{lista.map((n) => <Card key={n.id} n={n} mostrarEtapa onAbrir={abrirCard} />)}</div>
    </section>
  );
  return (
    <main>
      <div className="nv-mes">
        <button type="button" className="menu-btn" onClick={() => setDia(somarDias(dia, -1))} aria-label="Dia anterior">‹</button>
        <h1 style={{ textTransform: 'capitalize' }}>{dia === hoje ? 'Hoje · ' : ''}{nomeDia}</h1>
        <button type="button" className="menu-btn" onClick={() => setDia(somarDias(dia, 1))} aria-label="Próximo dia">›</button>
      </div>
      <div className="linha"><input type="date" value={dia} onChange={(e) => e.target.value && setDia(e.target.value)} aria-label="Escolher dia" />
        {dia !== hoje && <button type="button" className="btn sec" style={{ flex: '0 0 90px' }} onClick={() => setDia(hoje)}>Hoje</button>}</div>
      {!diaUtil && <p className="meta">Fora dos dias de bloco. Só compromissos com hora.</p>}
      {atr.length > 0 && (
        <section className="nv-bloco atrasado">
          <h2>Atrasados <span className="nv-cont">{atr.length}</span></h2>
          <div className="nv-lista">{atr.map((n) => <Card key={n.id} n={n} mostrarEtapa onAbrir={abrirCard} />)}</div>
        </section>
      )}
      <section className="nv-bloco">
        <h2>Compromissos <span className="nv-cont">{d.compromissos.length}</span></h2>
        {!d.compromissos.length && <p className="nv-vazio">Nenhum compromisso com hora.</p>}
        {d.compromissos.map((n) => {
          const c = compromissoDe(n, (n.pessoa_ids || []).map((p) => pessoasPorId.get(p)).filter(Boolean));
          return (
            <div key={n.id} className="nv-comp">
              <div className="nv-hora">{String(n.proximo_hora).slice(0, 5)}</div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <Card n={n} mostrarEtapa onAbrir={abrirCard} />
                <a className="nv-link-agenda" href={linkAgenda(c)} target="_blank" rel="noreferrer">Adicionar ao Google Agenda</a>
              </div>
            </div>
          );
        })}
      </section>
      {bloco('Presencial', b.presencial, d.presencial, 'presencial')}
      {bloco('Escritório', b.escritorio, d.escritorio, 'escritorio')}
      <p className="meta">{formatarData(dia)} · blocos e limite em Configurações.</p>
    </main>
  );
}
