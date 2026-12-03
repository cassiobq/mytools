'use client';
// Metas, blocos de tempo, link dos gestores, notificações no celular, ação de vendas e importação.
import { useEffect, useState } from 'react';
import { useNovo } from '../_c/Provider.js';
import { useUI } from '../_c/Shell.js';
import CampoNumero from '../../CampoNumero.js';
import { BLOCOS_PADRAO, blocosDe } from '../../../lib/novo/agenda.js';
import { opsNovaAcao } from '../../../lib/acoes.js';
import { PASSAGENS, TAXAS_PADRAO, taxasDe, metasPorEtapa, metaPlacas, conversaoTotal, metasDoMes, comMetaDoMes } from '../../../lib/novo/metas.js';
import { mesDe, somarMeses, rotuloMes } from '../../../lib/novo/tempo.js';
import { hojeISO } from '../../../lib/datas.js';
import { adesaoPadrao } from '../../../lib/novo/dashboard.js';

const DIAS = [{ v: 1, r: 'Seg' }, { v: 2, r: 'Ter' }, { v: 3, r: 'Qua' }, { v: 4, r: 'Qui' }, { v: 5, r: 'Sex' }, { v: 6, r: 'Sáb' }, { v: 0, r: 'Dom' }];
const tokenNovo = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 32);

export default function Config() {
  const { config, sessao, acoes, acaoAtiva, sb, sair } = useNovo();
  const { gravar } = useUI();
  const [nome, setNome] = useState('');
  const [blocos, setBlocos] = useState(BLOCOS_PADRAO);
  const [metas, setMetas] = useState({});
  const [frio, setFrio] = useState(7);
  const [cidade, setCidade] = useState('');
  const [endereco, setEndereco] = useState('');
  const [push, setPush] = useState('…');
  const [mesMeta, setMesMeta] = useState(() => mesDe(hojeISO()));
  useEffect(() => {
    setNome(config?.nome_consultor || '');
    setBlocos(blocosDe(config));
    setMetas(config?.metas || {});
    setFrio(config?.dias_esfriando || 7);
    // Só quando a configuração salva muda de verdade (não a cada sincronização), para não desfazer o que está sendo editado.
  }, [config?.id, config?.atualizado_em]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    (async () => {
      if (!('serviceWorker' in navigator) || !('PushManager' in window)) { setPush('indisponível'); return; }
      const reg = await navigator.serviceWorker.getRegistration();
      const sub = await reg?.pushManager.getSubscription();
      setPush(sub ? 'ativas' : Notification.permission === 'denied' ? 'bloqueadas' : 'desligadas');
    })().catch(() => setPush('indisponível'));
  }, []);

  const uid = sessao.user.id;
  const linhaCfg = (extra = {}) => ({ id: uid, nome_consultor: nome.trim() || null, blocos, metas, dias_esfriando: Number(frio) || 7,
    gestor_token: config?.gestor_token || null, ...extra });
  const salvar = () => gravar([{ tabela: 'config_new', linha: linhaCfg() }], 'Configuração', true);
  // Meta atrelada ao mês escolhido: mudar um mês não mexe nos outros.
  const doMes = metasDoMes(metas, mesMeta);
  const t = taxasDe(doMes);
  const alvo = metasPorEtapa(doMes);
  const mudarMes = (fn) => setMetas((m) => { const d = metasDoMes(m, mesMeta); return comMetaDoMes(m, mesMeta, fn({ placas: d.placas ?? null, taxas: taxasDe(d) })); });
  const mudarTaxa = (para, pct) => mudarMes((d) => ({ ...d, taxas: { ...d.taxas, [para]: pct / 100 } }));
  const faixa = (k, i) => (
    <input type="time" value={blocos[k][i]} onChange={(e) => { const f = [...blocos[k]]; f[i] = e.target.value; setBlocos({ ...blocos, [k]: f }); }} aria-label={`${k} ${i ? 'fim' : 'início'}`} />
  );
  const linkGestor = config?.gestor_token ? `${window.location.origin}/new/gestor/?t=${config.gestor_token}` : null;

  const ativarPush = async () => {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setPush('bloqueadas'); return; }
      const { data, error } = await sb.functions.invoke('notificar', { body: { acao: 'chave' } });
      if (error || !data?.chave) throw new Error(error?.message || 'sem chave');
      const reg = await navigator.serviceWorker.ready;
      const raw = atob(data.chave.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (data.chave.length % 4)) % 4));
      const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(raw, (c) => c.charCodeAt(0)) });
      const j = sub.toJSON();
      // id fixo por aparelho (derivado do endpoint): ativar de novo atualiza a mesma linha, nunca duplica.
      const h = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(j.endpoint))), (b) => b.toString(16).padStart(2, '0')).join('');
      const id = `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
      await gravar([{ tabela: 'push_inscricoes', linha: { id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, ativa: true } }], 'Notificações', true);
      setPush('ativas');
      await sb.functions.invoke('notificar', { body: { acao: 'teste' } });
    } catch (e) {
      alert(`Não foi possível ativar: ${e.message || e}`);
    }
  };

  return (
    <main>
      <h1>Ajustes</h1>
      <label className="rot" htmlFor="cfg-nome">Seu nome (aparece no painel dos gestores)</label>
      <input id="cfg-nome" type="text" value={nome} onChange={(e) => setNome(e.target.value)} />

      <h2>Meta do mês</h2>
      <div className="nv-mes">
        <button type="button" className="menu-btn" onClick={() => setMesMeta(somarMeses(mesMeta, -1))} aria-label="Mês anterior">‹</button>
        <strong data-testid="mes-meta">{rotuloMes(mesMeta)}</strong>
        <button type="button" className="menu-btn" onClick={() => setMesMeta(somarMeses(mesMeta, 1))} aria-label="Próximo mês">›</button>
      </div>
      {doMes.herdadaDe && <p className="meta" data-testid="meta-herdada">{doMes.herdadaDe === 'anterior' ? 'Usando a meta que você tinha antes (sem mês).' : `Igual a ${rotuloMes(doMes.herdadaDe).toLowerCase()} (herdada).`} Ao mudar aqui, vale só para {rotuloMes(mesMeta).toLowerCase()}.</p>}
      <label className="rot" htmlFor="cfg-placas">Vendas concretizadas (placas)</label>
      <CampoNumero key={mesMeta} id="cfg-placas" min={0} vazio="nulo" valor={metaPlacas(doMes) || null} data-testid="meta-placas"
        onChange={(n) => mudarMes((d) => ({ ...d, placas: n }))} />
      <p className="meta">As outras metas são calculadas de trás para frente pelas taxas abaixo.</p>
      <label className="rot">Taxa de conversão de cada passagem</label>
      {PASSAGENS.map((p) => (
        <div key={p.para} className="nv-taxa">
          <span>{p.rotulo}</span>
          <CampoNumero key={`${mesMeta}-${p.para}`} min={1} max={100} valor={Math.round(t[p.para] * 100)} onChange={(n) => mudarTaxa(p.para, n)} aria-label={`Taxa ${p.rotulo}`} />
          <span>%</span>
        </div>
      ))}
      <p className="meta">De ponta a ponta: {(conversaoTotal(doMes) * 100).toFixed(1)}% das captações viram venda.
        <button type="button" className="nv-linkbtn" onClick={() => mudarMes((d) => ({ ...d, taxas: { ...TAXAS_PADRAO } }))}>Voltar ao padrão</button></p>
      {alvo && (
        <table className="funil" data-testid="metas-calculadas">
          <thead><tr><th>Meta calculada</th><th>Negociações</th></tr></thead>
          <tbody>
            {[['captacao', 'Captação'], ['abordagem', 'Abordagem'], ['diagnostico', 'Diagnóstico'], ['cotacao', 'Cotação'], ['vistoria', 'Vistoria'], ['venda', 'Venda concretizada']].map(([k, r]) => (
              <tr key={k}><td>{r}</td><td>{alvo[k]}</td></tr>
            ))}
          </tbody>
        </table>
      )}

      <h2>Valor da adesão</h2>
      <label className="rot" htmlFor="cfg-adesao">Adesão padrão por veículo (R$)</label>
      <CampoNumero id="cfg-adesao" min={0} max={1000000} decimal valor={adesaoPadrao(metas)} data-testid="adesao-padrao"
        onChange={(n) => setMetas((m) => ({ ...m, adesao_padrao: n }))} />
      <p className="meta">Já vem preenchida em cada veículo novo (você muda na negociação). Soma no painel e na DRE.</p>

      <h2>Blocos de tempo</h2>
      <div className="chips">
        {DIAS.map((d) => (
          <button key={d.v} type="button" className="opcao" aria-pressed={blocos.dias.includes(d.v)}
            onClick={() => setBlocos({ ...blocos, dias: blocos.dias.includes(d.v) ? blocos.dias.filter((x) => x !== d.v) : [...blocos.dias, d.v] })}>{d.r}</button>
        ))}
      </div>
      <label className="rot">Presencial (visita, PAP, retorno presencial)</label>
      <div className="linha">{faixa('presencial', 0)}<span style={{ flex: '0 0 auto' }}>às</span>{faixa('presencial', 1)}</div>
      <label className="rot">Escritório (ligação, WhatsApp, cotação, vídeo)</label>
      <div className="linha">{faixa('escritorio', 0)}<span style={{ flex: '0 0 auto' }}>às</span>{faixa('escritorio', 1)}</div>
      <div className="nv-grade" style={{ marginTop: 8 }}>
        <label className="nv-mini">Limite por bloco (dia cheio)
          <CampoNumero min={1} valor={blocos.limite} onChange={(n) => setBlocos((b) => ({ ...b, limite: n }))} /></label>
        <label className="nv-mini">Esfriando após (dias)
          <CampoNumero min={1} max={90} valor={frio} onChange={setFrio} /></label>
      </div>
      <button type="button" className="btn" style={{ marginTop: 12 }} onClick={salvar}>Salvar metas, adesão e blocos</button>

      <h2>Painel dos gestores</h2>
      <p className="meta">Link só de leitura, sem login. Mostra sua produtividade, as negociações, as anotações (menos as "só para mim") e o diário. Nunca telefone nem placa.</p>
      {linkGestor ? (
        <>
          <input type="text" readOnly value={linkGestor} onFocus={(e) => e.target.select()} aria-label="Link dos gestores" data-testid="link-gestor" />
          <div className="acoes">
            <button type="button" className="btn sec" onClick={() => navigator.clipboard?.writeText(linkGestor).then(() => alert('Link copiado.'))}>Copiar</button>
            <a className="btn sec" style={{ textAlign: 'center', textDecoration: 'none' }} href={`https://wa.me/?text=${encodeURIComponent(`Painel das minhas atividades: ${linkGestor}`)}`} target="_blank" rel="noreferrer">Enviar no WhatsApp</a>
            <button type="button" className="btn sec" onClick={() => { if (confirm('Gerar um link novo? O antigo para de funcionar na hora.')) gravar([{ tabela: 'config_new', linha: linhaCfg({ gestor_token: tokenNovo() }) }], 'Link novo'); }}>Gerar outro</button>
            <button type="button" className="btn perigo" onClick={() => { if (confirm('Desligar o link? Ninguém mais consegue abrir.')) gravar([{ tabela: 'config_new', linha: linhaCfg({ gestor_token: null }) }], 'Link desligado'); }}>Desligar</button>
          </div>
        </>
      ) : <button type="button" className="btn" onClick={() => gravar([{ tabela: 'config_new', linha: linhaCfg({ gestor_token: tokenNovo() }) }], 'Link dos gestores')}>Criar link dos gestores</button>}

      <h2>Notificações no celular</h2>
      <p className="meta">8h30: atividades do dia · 17h: o que falta para fechar o dia. Situação: <strong data-testid="push-estado">{push}</strong></p>
      {push !== 'ativas' && push !== 'indisponível' && <button type="button" className="btn sec" onClick={ativarPush}>Ativar notificações</button>}
      {push === 'ativas' && <button type="button" className="btn sec" onClick={() => sb.functions.invoke('notificar', { body: { acao: 'teste' } })}>Enviar notificação de teste</button>}

      <h2>Ação de vendas (PAP)</h2>
      <p className="meta">{acaoAtiva ? `Ativa: ${acaoAtiva.cidade}${acaoAtiva.endereco ? ` · ${acaoAtiva.endereco}` : ''}` : 'Nenhuma ação ativa.'} Os cards de PAP e as despesas do dia ficam ligados a ela.</p>
      <div className="linha">
        <input type="text" placeholder="Cidade" value={cidade} onChange={(e) => setCidade(e.target.value)} aria-label="Cidade da ação" />
        <input type="text" placeholder="Rua / bairro (opcional)" value={endereco} onChange={(e) => setEndereco(e.target.value)} aria-label="Endereço da ação" />
      </div>
      <button type="button" className="btn sec" style={{ marginTop: 8 }} disabled={!cidade.trim()} onClick={async () => {
        if (await gravar(opsNovaAcao({ cidade, endereco }, acoes), 'Ação de vendas', true)) { setCidade(''); setEndereco(''); }
      }}>Começar nova ação</button>

      <h2>Dados</h2>
      <button type="button" className="btn sec" onClick={async () => {
        if (!confirm('Trazer da versão atual o que ainda não veio? O que já veio não é alterado.')) return;
        const { data, error } = await sb.rpc('importar_legado');
        alert(error ? `Erro: ${error.message}` : `Importado: ${data.negociacoes} negociações, ${data.interacoes} contatos, ${data.empresas} empresas, ${data.pessoas} pessoas.`);
        location.reload();
      }}>Importar dados da versão atual</button>
      <a className="btn sec" style={{ marginTop: 8, display: 'block', textAlign: 'center', textDecoration: 'none', lineHeight: '48px', padding: 0 }} href="/">Voltar à versão atual</a>
      <button type="button" className="btn sec" style={{ marginTop: 8 }} onClick={sair}>Sair</button>
    </main>
  );
}
