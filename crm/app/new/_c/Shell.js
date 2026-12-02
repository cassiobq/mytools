'use client';
// Moldura do CRM novo: login, topo com os dois ícones (✅ atividades do dia + atrasadas; 🧭 assistente),
// menu e as janelas do card e da nova negociação, disponíveis em qualquer tela.
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNovo } from './Provider.js';
import { Dialogo } from '../../componentes.js';
import { useAviso, textoDoStatus } from '../../ui.js';
import { contarAtividades, atrasadas, abertas, semProximo } from '../../../lib/novo/agenda.js';
import { alertas } from '../../../lib/novo/coach.js';
import { totalVeiculos } from '../../../lib/novo/funil.js';
import { hojeISO } from '../../../lib/datas.js';
import Detalhe from './Detalhe.js';
import Card from './Card.js';
import { FormNova } from './Formularios.js';

const UI = createContext(null);
export const useUI = () => useContext(UI);

function Login() {
  const { sb } = useNovo();
  const [email, setEmail] = useState('');
  const [enviado, setEnviado] = useState(false);
  const [codigo, setCodigo] = useState('');
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (e) => {
    e.preventDefault(); setErro(''); setOcupado(true);
    const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: `${window.location.origin}/new/` } });
    setOcupado(false);
    if (error) setErro(error.message); else setEnviado(true);
  };
  const confirmar = async (e) => {
    e.preventDefault(); setErro(''); setOcupado(true);
    const { error } = await sb.auth.verifyOtp({ email: email.trim(), token: codigo.trim(), type: 'email' });
    setOcupado(false);
    if (error) setErro('Código inválido ou expirado.');
  };
  return (
    <main>
      <h1>Micro CRM · versão nova</h1>
      {!enviado ? (
        <form onSubmit={enviar}>
          <label className="rot" htmlFor="email">Seu e-mail</label>
          <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <p className="meta">Mesmo login da versão atual. Você recebe um link (e um código) para entrar.</p>
          <button className="btn" disabled={ocupado}>Enviar link de acesso</button>
        </form>
      ) : (
        <form onSubmit={confirmar}>
          <p>Enviamos um e-mail para <strong>{email}</strong>. Toque no link ou digite o código.</p>
          <label className="rot" htmlFor="codigo">Código do e-mail</label>
          <input id="codigo" type="text" inputMode="numeric" autoComplete="one-time-code" value={codigo} onChange={(e) => setCodigo(e.target.value)} />
          <button className="btn" disabled={ocupado || codigo.trim().length < 6} style={{ marginTop: 12 }}>Entrar</button>
          <button type="button" className="btn sec" style={{ marginTop: 8 }} onClick={() => setEnviado(false)}>Trocar e-mail</button>
        </form>
      )}
      {erro && <p className="erro-txt">{erro}</p>}
    </main>
  );
}

const ITENS = [
  { href: '/new/', ico: '▦', rot: 'Quadro do mês' },
  { href: '/new/hoje/', ico: '☑', rot: 'Agenda' },
  { href: '/new/painel/', ico: '◔', rot: 'Painel' },
  { href: '/new/diario/', ico: '⛽', rot: 'Diário (despesas e atividades)' },
  { href: '/new/config/', ico: '⚙', rot: 'Metas e configurações' },
  { href: '/', ico: '↩', rot: 'Voltar à versão atual' },
];

function Topo({ nAtiv, nAlertas, onAtiv, onAlertas }) {
  const { fila, online, erroSync, sincronizarAgora } = useNovo();
  const [aberto, setAberto] = useState(false);
  const caminho = usePathname();
  useEffect(() => { setAberto(false); }, [caminho]);
  let cls = 'ok';
  let txt = online ? 'Sincronizado' : 'Sem sinal';
  if (fila.length) { cls = 'pend'; txt = `${fila.length} pendente${fila.length > 1 ? 's' : ''}`; }
  if (erroSync && online && fila.length) { cls = 'erro'; txt = 'Erro ao enviar'; }
  const ativo = (h) => caminho === h || `${caminho}/` === h;
  return (
    <>
      <header className="topo">
        <button type="button" className="menu-btn" aria-label="Abrir menu" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>☰</button>
        <div className="nv-icones">
          <button type="button" className="menu-btn" aria-label={`Atividades: ${nAtiv}`} onClick={onAtiv} data-testid="icone-atividades">
            ✅{nAtiv ? <span className="badge" data-testid="badge-atividades">{nAtiv}</span> : null}
          </button>
          <button type="button" className="menu-btn" aria-label={`Assistente: ${nAlertas}`} onClick={onAlertas} data-testid="icone-assistente">
            🧭{nAlertas ? <span className="badge nv-badge-coach" data-testid="badge-assistente">{nAlertas}</span> : null}
          </button>
        </div>
        <button type="button" className={`status ${cls}`} onClick={() => sincronizarAgora()} title={erroSync || 'Tocar para sincronizar'}>{txt}</button>
      </header>
      {aberto && (
        <div className="menu-fundo" onClick={() => setAberto(false)}>
          <nav className="menu" aria-label="Menu" onClick={(e) => e.stopPropagation()}>
            {ITENS.map((i) => (
              <Link key={i.href} href={i.href} className={ativo(i.href) ? 'ativo' : ''} onClick={() => setAberto(false)}>
                <span className="ico" aria-hidden="true">{i.ico}</span>{i.rot}
              </Link>
            ))}
          </nav>
        </div>
      )}
    </>
  );
}

export default function ShellNovo({ children }) {
  const caminho = usePathname();
  const publico = caminho?.startsWith('/new/gestor');
  if (publico) return children;
  return <Privado>{children}</Privado>;
}

function Privado({ children }) {
  const { sessao, negs, interacoes, config, gravarOps } = useNovo();
  const [cardAberto, setCardAberto] = useState(null);
  const [nova, setNova] = useState(null);
  const [janela, setJanela] = useState(null); // 'atividades' | 'assistente'
  const [aviso, mostrar] = useAviso();
  const hoje = hojeISO();
  const ativ = useMemo(() => contarAtividades(negs, hoje), [negs, hoje]);
  const lista = useMemo(() => alertas({ negs, interacoes, config, hoje, veiculosDe: totalVeiculos }), [negs, interacoes, config, hoje]);

  // Trava contra toque duplo: enquanto uma gravação está em andamento, outra é ignorada.
  const gravando = useRef(false);
  const gravar = useCallback(async (ops, oQue, feminino = false) => {
    if (gravando.current) return false;
    gravando.current = true;
    try {
      const status = await gravarOps(ops);
      mostrar(status, textoDoStatus(status, oQue, feminino));
      return true;
    } catch (e) {
      mostrar('erro', `Não foi possível guardar: ${e.message || e}`);
      return false;
    } finally {
      gravando.current = false;
    }
  }, [gravarOps, mostrar]);

  // Abrir um card pelo endereço (?card=id), por exemplo vindo de uma notificação.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('card');
    if (id) setCardAberto(id);
  }, []);

  if (sessao === undefined) return <main className="vazio">Carregando…</main>;
  if (!sessao) return <Login />;
  const doDiaEAtrasadas = abertas(negs).filter((n) => n.proximo_data && n.proximo_data <= hoje);
  const atr = atrasadas(negs, hoje);
  const ui = { abrirCard: setCardAberto, novaNegociacao: (base = {}) => setNova(base), gravar };
  return (
    <UI.Provider value={ui}>
      <Topo nAtiv={ativ.total} nAlertas={lista.length} onAtiv={() => setJanela('atividades')} onAlertas={() => setJanela('assistente')} />
      {children}
      <button type="button" className="nv-fab" onClick={() => setNova({})} aria-label="Nova negociação" data-testid="nova-negociacao">＋</button>
      {janela === 'atividades' && (
        <Dialogo titulo={`Atividades (${ativ.total})`} onFechar={() => setJanela(null)}>
          <p className="meta">{ativ.total ? `Hoje e atrasadas${ativ.atrasadas ? ` (${ativ.atrasadas} atrasada${ativ.atrasadas > 1 ? 's' : ''})` : ''}. Some quando você registra o contato ou remarca.` : 'Dia fechado. 🎉'}</p>
          {semProximo(negs).length > 0 && (<>
            <h2>Sem próximo passo ({semProximo(negs).length})</h2>
            <p className="meta">Defina um próximo passo (Remarcar) ou marque como perdida.</p>
            <div className="nv-lista">
              {semProximo(negs).map((n) => <Card key={n.id} n={n} mostrarEtapa onAbrir={(id) => { setJanela(null); setCardAberto(id); }} />)}
            </div>
            <h2>Hoje e atrasadas</h2>
          </>)}
          <div className="nv-lista">
            {[...atr, ...doDiaEAtrasadas.filter((n) => n.proximo_data === hoje)].map((n) => (
              <Card key={n.id} n={n} mostrarEtapa onAbrir={(id) => { setJanela(null); setCardAberto(id); }} />
            ))}
          </div>
        </Dialogo>
      )}
      {janela === 'assistente' && (
        <Dialogo titulo="Assistente" onFechar={() => setJanela(null)}>
          {!lista.length && <p className="vazio">Tudo nos trilhos.</p>}
          {lista.map((a) => (
            <Link key={a.id} href={a.ir} className={`nv-alerta ${a.nivel}`} onClick={() => setJanela(null)}>{a.texto}</Link>
          ))}
        </Dialogo>
      )}
      {cardAberto && <Detalhe id={cardAberto} gravar={gravar} onFechar={() => setCardAberto(null)} onNova={(base) => { setCardAberto(null); setNova(base); }} />}
      {nova && (
        <Dialogo titulo="Nova negociação" onFechar={() => setNova(null)}>
          <FormNova base={nova} gravar={gravar} onFechar={() => setNova(null)} />
        </Dialogo>
      )}
      {aviso}
    </UI.Provider>
  );
}
