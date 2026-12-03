'use client';
// Quadro do mês: uma coluna por etapa. O card para na etapa mais longe que alcançou; venda = azul-claro, perdida = rosa.
import { useEffect, useMemo, useState } from 'react';
import { useNovo } from './_c/Provider.js';
import { useUI } from './_c/Shell.js';
import Card from './_c/Card.js';
import { ETAPAS, ultimaCotacao, ordemEtapa } from '../../lib/novo/funil.js';
import { mesDe, somarMeses, rotuloMes, diasEntre, isoDoInstante } from '../../lib/novo/tempo.js';
import { opsLevarAdiante } from '../../lib/novo/operacoes.js';
import { blocosDe } from '../../lib/novo/agenda.js';
import { hojeISO } from '../../lib/datas.js';
import { somaPrevista, adesaoPadrao } from '../../lib/novo/dashboard.js';
import { reais } from '../../lib/novo/painel.js';

const FILTROS = [
  { valor: null, rotulo: 'Todos' },
  { valor: 'PF', rotulo: 'PF' },
  { valor: 'PJ', rotulo: 'PJ' },
  { valor: 'abertas', rotulo: 'Abertas' },
  { valor: 'sem-proximo', rotulo: 'Sem próximo passo' },
  { valor: 'esfriando', rotulo: 'Esfriando' },
  { valor: 'cotacao-vencendo', rotulo: 'Cotação vencendo' },
  { valor: 'vistoria', rotulo: 'Vistoria parada' },
  { valor: 'apoio', rotulo: '🙋 Apoio' },
];

export default function Quadro() {
  const { negs, interacoesDe, config, carregado, sb } = useNovo();
  // Soma das adesões previstas (veículos × adesão) dos cards abertos e vendidos de uma coluna (perdidos não entram).
  const somaAdesao = (cards) => somaPrevista(cards, adesaoPadrao(config?.metas));
  const { abrirCard, gravar } = useUI();
  const hoje = hojeISO();
  const [mes, setMes] = useState(mesDe(hoje));
  const [filtro, setFiltro] = useState(null);
  const [busca, setBusca] = useState('');
  const [importando, setImportando] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get('mes')) setMes(mesDe(q.get('mes')));
    if (q.get('filtro')) setFiltro(q.get('filtro'));
  }, []);
  const dias = blocosDe(config).dias;
  const diasFrio = Number(config?.dias_esfriando) || 7;

  const ultima = (n) => {
    const i = (interacoesDe.get(n.id) || [])[0];
    return isoDoInstante(i?.data || n.criado_em);
  };
  const passa = (n) => {
    if (busca.trim() && !n.titulo.toLowerCase().includes(busca.trim().toLowerCase())) return false;
    switch (filtro) {
      case 'PF': return n.contexto !== 'PJ';
      case 'PJ': return n.contexto !== 'PF';
      case 'abertas': return n.status === 'aberta';
      case 'sem-proximo': return n.status === 'aberta' && !n.proximo_data;
      case 'esfriando': return n.status === 'aberta' && diasEntre(ultima(n), hoje) > diasFrio && (!n.proximo_data || n.proximo_data < hoje);
      case 'cotacao-vencendo': { const c = ultimaCotacao(n); return n.status === 'aberta' && n.etapa === 'cotacao' && c?.validade && c.validade >= hoje && diasEntre(hoje, c.validade) <= 2; }
      case 'vistoria': return n.status === 'aberta' && n.etapa === 'vistoria' && diasEntre(ultima(n), hoje) >= 5;
      case 'apoio': return Boolean(n.apoio);
      default: return true;
    }
  };
  // Filtros de alerta olham todos os meses (o problema pode estar num card antigo); os demais, só o mês do quadro.
  const todosMeses = ['sem-proximo', 'esfriando', 'cotacao-vencendo', 'vistoria', 'apoio'].includes(filtro);
  const doMes = useMemo(() => negs.filter((n) => (todosMeses ? n.status === 'aberta' || filtro === 'apoio' : n.mes === mes) && passa(n)),
    [negs, mes, filtro, busca, interacoesDe]); // eslint-disable-line react-hooks/exhaustive-deps
  const ordenar = (a, b) => (a.status === 'aberta') !== (b.status === 'aberta') ? (a.status === 'aberta' ? -1 : 1)
    : String(a.proximo_data || '9999').localeCompare(String(b.proximo_data || '9999')) || a.titulo.localeCompare(b.titulo);
  const atrasadosDeMesesAnteriores = negs.filter((n) => n.status === 'aberta' && n.mes < mesDe(hoje));

  const importar = async () => {
    setImportando(true);
    const { data, error } = await sb.rpc('importar_legado');
    setImportando(false);
    alert(error ? `Não foi possível importar: ${error.message}` : `Importado: ${data.negociacoes} negociações, ${data.interacoes} contatos, ${data.empresas} empresas, ${data.pessoas} pessoas.`);
    location.reload();
  };

  return (
    <main className="nv-main">
      <div className="nv-mes">
        <button type="button" className="menu-btn" onClick={() => setMes(somarMeses(mes, -1))} aria-label="Mês anterior">‹</button>
        <h1 data-testid="mes">{rotuloMes(mes)}</h1>
        <button type="button" className="menu-btn" onClick={() => setMes(somarMeses(mes, 1))} aria-label="Próximo mês">›</button>
      </div>
      <div className="linha" style={{ marginBottom: 8 }}>
        <input type="search" placeholder="Buscar card" value={busca} onChange={(e) => setBusca(e.target.value)} aria-label="Buscar" />
      </div>
      <div className="chips nv-filtros" role="group" aria-label="Filtro">
        {FILTROS.map((f) => <button key={String(f.valor)} type="button" className="opcao" aria-pressed={filtro === f.valor} onClick={() => setFiltro(f.valor)}>{f.rotulo}</button>)}
      </div>
      {todosMeses && <p className="meta">Mostrando cards abertos de todos os meses.</p>}
      {mes === mesDe(hoje) && atrasadosDeMesesAnteriores.length > 0 && !todosMeses && (
        <div className="dica">
          {atrasadosDeMesesAnteriores.length} negociação(ões) de meses anteriores ainda abertas.
          <div className="acoes">
            <button type="button" className="btn sec" onClick={() => setMes(somarMeses(mesDe(hoje), -1))}>Ver e decidir</button>
            <button type="button" className="btn sec" onClick={async () => {
              if (!confirm(`Levar as ${atrasadosDeMesesAnteriores.length} para ${rotuloMes(mesDe(hoje))}?`)) return;
              await gravar(atrasadosDeMesesAnteriores.flatMap((n) => opsLevarAdiante(n, mesDe(hoje), dias)), 'Cards levados adiante');
            }}>Levar todas para este mês</button>
          </div>
        </div>
      )}
      {carregado && negs.length === 0 && (
        <div className="dica ok">
          Quadro vazio. Quer trazer as empresas e o histórico da versão atual? (Pode repetir no dia da virada: só traz o que faltar.)
          <button type="button" className="btn" style={{ marginTop: 8 }} disabled={importando} onClick={importar}>{importando ? 'Importando…' : 'Importar dados da versão atual'}</button>
        </div>
      )}
      <div className="nv-quadro" data-testid="quadro">
        {ETAPAS.map((e) => {
          const cards = doMes.filter((n) => (n.status === 'ganha' ? 'venda' : n.etapa) === e.valor).sort(ordenar);
          return (
            <section key={e.valor} className="nv-coluna" aria-label={e.rotulo}>
              <h2>{e.rotulo} <span className="nv-cont">{cards.length}{somaAdesao(cards) ? ` · ${reais(somaAdesao(cards))}` : ''}</span></h2>
              {cards.map((n) => <Card key={n.id} n={n} onAbrir={abrirCard} />)}
              {!cards.length && <p className="nv-vazio">—</p>}
            </section>
          );
        })}
      </div>
      <p className="meta" style={{ marginTop: 10 }}>
        {doMes.length} card(s) · {doMes.filter((n) => n.status === 'ganha').length} venda(s) · {doMes.filter((n) => n.status === 'perdida').length} perdida(s)
        {' · '}etapa média: {doMes.length ? ETAPAS[Math.round(doMes.reduce((s, n) => s + ordemEtapa(n.etapa), 0) / doMes.length)].rotulo : '—'}
      </p>
    </main>
  );
}
