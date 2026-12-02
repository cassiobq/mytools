'use client';
// Estado do CRM novo. Mesma Regra nº 1 da versão atual: toda gravação entra na fila do aparelho, vai ao Supabase
// e só então aparece como salva; sem sinal fica pendente e é reenviada sozinha.
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../../../lib/supabase.js';
import * as local from '../../../lib/novo/local.js';
import { sincronizar } from '../../../lib/novo/sincronizar.js';

const Ctx = createContext(null);
export const useNovo = () => useContext(Ctx);

const ORDEM = { negociacoes: 'criado_em', interacoes: 'data', pessoas: 'criado_em', empresas: 'criado_em', diario: 'data', config_new: 'id', acoes: 'criado_em' };
const LIMPAR = (linha) => { const { user_id, atualizado_em, ...resto } = linha; return resto; };

async function buscarTudo(sb, tabela) {
  const linhas = [];
  for (let de = 0; ; de += 1000) {
    const { data, error } = await sb.from(tabela).select('*').order(ORDEM[tabela]).range(de, de + 999);
    if (error) throw error;
    linhas.push(...data);
    if (data.length < 1000) return linhas;
  }
}

const VAZIO = { negociacoes: [], interacoes: [], pessoas: [], empresas: [], diario: [], config_new: [], acoes: [] };

export default function ProviderNovo({ children }) {
  const sb = useMemo(() => supabase(), []);
  const [sessao, setSessao] = useState(undefined);
  const [dados, setDados] = useState(VAZIO);
  const [fila, setFila] = useState([]);
  const [online, setOnline] = useState(true);
  const [erroSync, setErroSync] = useState(null);
  const [carregado, setCarregado] = useState(false);
  const montado = useRef(false);

  const aplicar = useCallback((base, filaAtual) => {
    const mapas = Object.fromEntries(Object.keys(VAZIO).map((t) => [t, new Map((base[t] || []).map((x) => [x.id, x]))]));
    for (const op of filaAtual) {
      const m = mapas[op.tabela];
      if (m) m.set(op.linha.id, { ...(m.get(op.linha.id) || {}), ...op.linha });
    }
    const out = Object.fromEntries(Object.entries(mapas).map(([t, m]) => [t, [...m.values()]]));
    out.negociacoes.sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
    setDados(out);
    setFila(filaAtual);
  }, []);

  const recarregarLocal = useCallback(async () => {
    const partes = await Promise.all([...local.LOJAS.map((l) => local.todos(l)), local.todos('fila')]);
    const base = Object.fromEntries(local.LOJAS.map((l, i) => [l, partes[i]]));
    aplicar(base, partes.at(-1).sort((a, b) => a.seq - b.seq));
  }, [aplicar]);

  const sincronizarAgora = useCallback(async () => {
    const { data } = await sb.auth.getSession();
    if (!data.session) { await recarregarLocal(); return { enviados: 0, restantes: null, erro: null }; }
    const r = await sincronizar(sb);
    setErroSync(r.erro);
    if (!r.erro) {
      try {
        const tudo = await Promise.all(local.LOJAS.map((t) => buscarTudo(sb, t)));
        for (let i = 0; i < local.LOJAS.length; i++) await local.substituir(local.LOJAS[i], tudo[i]);
        setCarregado(true);
      } catch (e) {
        setErroSync(String(e.message || e));
      }
    }
    await recarregarLocal();
    return r;
  }, [sb, recarregarLocal]);

  const gravarOps = useCallback(async (ops) => {
    const limpas = ops.map((op) => ({ tabela: op.tabela, linha: LIMPAR(op.linha) }));
    const seqs = await local.enfileirar(limpas);
    await recarregarLocal();
    await sincronizarAgora();
    const aindaNaFila = new Set((await local.todos('fila')).map((o) => o.seq));
    return seqs.some((s) => aindaNaFila.has(s)) ? 'pendente' : 'salvo';
  }, [recarregarLocal, sincronizarAgora]);

  useEffect(() => {
    if (montado.current) return undefined;
    montado.current = true;
    setOnline(navigator.onLine);
    sb.auth.getSession().then(({ data }) => setSessao(data.session ?? null));
    const { data: sub } = sb.auth.onAuthStateChange((_ev, s) => setSessao(s ?? null));
    recarregarLocal();
    const aoVoltar = () => { setOnline(true); sincronizarAgora(); };
    const aoCair = () => setOnline(false);
    const aoMostrar = () => { if (document.visibilityState === 'visible') sincronizarAgora(); };
    window.addEventListener('online', aoVoltar);
    window.addEventListener('offline', aoCair);
    document.addEventListener('visibilitychange', aoMostrar);
    const timer = setInterval(() => { if (navigator.onLine) sincronizarAgora(); }, 30000);
    return () => {
      sub.subscription.unsubscribe();
      window.removeEventListener('online', aoVoltar);
      window.removeEventListener('offline', aoCair);
      document.removeEventListener('visibilitychange', aoMostrar);
      clearInterval(timer);
    };
  }, [sb, recarregarLocal, sincronizarAgora]);

  useEffect(() => { if (sessao) sincronizarAgora(); }, [sessao?.user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const pendentes = useMemo(() => new Set(fila.map((op) => (op.tabela === 'interacoes' ? op.linha.negociacao_id : op.linha.id))), [fila]);
  const pessoasPorId = useMemo(() => new Map(dados.pessoas.map((p) => [p.id, p])), [dados.pessoas]);
  const empresasPorId = useMemo(() => new Map(dados.empresas.map((e) => [e.id, e])), [dados.empresas]);
  const interacoesDe = useMemo(() => {
    const m = new Map();
    for (const i of dados.interacoes) { if (!m.has(i.negociacao_id)) m.set(i.negociacao_id, []); m.get(i.negociacao_id).push(i); }
    for (const xs of m.values()) xs.sort((a, b) => String(b.data).localeCompare(String(a.data)));
    return m;
  }, [dados.interacoes]);
  const config = dados.config_new.find((c) => c.id === sessao?.user?.id) || dados.config_new[0] || null;
  const acaoAtiva = useMemo(() => [...dados.acoes].filter((a) => !a.finalizada_em)
    .sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)))[0] || null, [dados.acoes]);

  const valor = {
    sb, sessao, ...dados, negs: dados.negociacoes, config, acaoAtiva, fila, pendentes, online, erroSync, carregado,
    pessoasPorId, empresasPorId, interacoesDe, gravarOps, sincronizarAgora,
    sair: async () => { await sb.auth.signOut(); },
  };
  return <Ctx.Provider value={valor}>{children}</Ctx.Provider>;
}
