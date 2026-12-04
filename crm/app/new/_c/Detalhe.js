'use client';
// Card aberto: tudo da negociação e o que dá para fazer com ela.
import { useRef, useState } from 'react';
import { useTrava } from './useTrava.js';
import { Dialogo, linkWhats } from '../../componentes.js';
import { Escolha } from '../../ui.js';
import { rotuloEtapa, rotuloOrigem, tipo, totalVeiculos, CONTEXTOS } from '../../../lib/novo/funil.js';
import { opsLevarAdiante, opsReabrir, opsApoio, opsEditar, opsRemarcar, opsEditarAnotacao } from '../../../lib/novo/operacoes.js';
import { compromissoDe, blocosDe } from '../../../lib/novo/agenda.js';
import { linkAgenda } from '../../../lib/agenda.js';
import { somarMeses, rotuloMes } from '../../../lib/novo/tempo.js';
import { formatarData, hojeISO } from '../../../lib/datas.js';
import { reais } from '../../../lib/novo/painel.js';
import { FormInteracao, FormGanhou, FormPerdeu } from './Formularios.js';
import { CotacaoLink, ResumoCotacao, Veiculos } from './Campos.js';
import Proximo, { proximoValido } from './Proximo.js';
import { descreverProximo } from './Card.js';
import { useNovo } from './Provider.js';
import { adesaoPadrao, valorAdesao } from '../../../lib/novo/dashboard.js';
import CampoNumero from '../../CampoNumero.js';
import Anotacao from './Anotacao.js';

const RESULTADO = { criada: 'Card criado', avancou: 'Avançou', sem_avanco: 'Contato', ganha: 'Venda', perdida: 'Perdida', adiada: 'Remarcado', apoio: 'Apoio' };

export default function Detalhe({ id, onFechar, gravar, onNova }) {
  const { negs, pessoasPorId, empresasPorId, interacoesDe, config } = useNovo();
  const [modo, setModo] = useState(null);
  const [editando, setEditando] = useState(null);
  const n = negs.find((x) => x.id === id);
  if (!n) return null;
  const dias = blocosDe(config).dias;
  const hoje = hojeISO();
  const pessoas = (n.pessoa_ids || []).map((p) => pessoasPorId.get(p)).filter(Boolean);
  const empresa = empresasPorId.get(n.empresa_id);
  const hist = interacoesDe.get(n.id) || [];
  const comp = compromissoDe(n, pessoas);
  const fechar = () => (modo ? setModo(null) : onFechar());
  const titulo = { excluir: 'Excluir negociação', contato: 'Registrar contato / avançar', ganhou: 'Venda concretizada', perdeu: 'Negociação perdida', remarcar: 'Remarcar', editar: 'Editar negociação', veiculos: 'Veículos da negociação', apoio: 'Pedir apoio ao gestor' }[modo] || n.titulo;

  return (
    <Dialogo titulo={titulo} onFechar={fechar}>
      {modo === 'contato' && <FormInteracao n={n} gravar={gravar} onFechar={() => setModo(null)} />}
      {modo === 'ganhou' && <FormGanhou n={n} gravar={gravar} onFechar={() => setModo(null)} />}
      {modo === 'perdeu' && <FormPerdeu n={n} gravar={gravar} onFechar={() => setModo(null)} />}
      {modo === 'remarcar' && <FormInteracao n={n} gravar={gravar} remarcar onFechar={() => setModo(null)} />}
      {modo === 'editar' && <Editar n={n} gravar={gravar} onFechar={() => setModo(null)} />}
      {modo === 'veiculos' && <EditarVeiculos n={n} gravar={gravar} onFechar={() => setModo(null)} />}
      {modo === 'apoio' && <Apoio n={n} gravar={gravar} onFechar={() => setModo(null)} />}
      {modo === 'excluir' && <Excluir n={n} nInteracoes={hist.length} onCancelar={() => setModo(null)} onExcluido={onFechar} />}
      {!modo && (
        <div className="nv-detalhe" data-testid="detalhe">
          <div className="nv-tags">
            <span className="tag etapa">{rotuloEtapa(n.etapa)}</span>
            <span className="tag nv-ctx">{n.contexto}</span>
            <span className="tag nv-origem">{rotuloOrigem(n.origem)}{n.indicado_por ? `: ${n.indicado_por}` : ''}</span>
            {n.status === 'ganha' && <span className="tag nv-ok">✓ Venda concretizada</span>}
            {n.status === 'perdida' && <span className="tag nv-perdida">Perdida · {n.motivo_perda}</span>}
            <span className="tag arq">{rotuloMes(n.mes)}</span>
          </div>
          {pessoas.map((p) => (
            <div key={p.id} className="meta">👤 {p.nome}{p.papel ? ` (${p.papel})` : ''}
              {linkWhats(p.whatsapp) ? <> · <a href={linkWhats(p.whatsapp)} target="_blank" rel="noreferrer">WhatsApp</a></> : p.whatsapp ? ` · ${p.whatsapp}` : ''}</div>
          ))}
          {empresa && <div className="meta">🏢 {empresa.nome}{empresa.cidade ? ` · ${empresa.cidade}` : ''}{situacao(empresa)}</div>}
          {n.apoio && <p className="dica">🙋 Pediu apoio: {n.apoio}</p>}

          {n.status === 'aberta' && (
            <div className="nv-prox-box">
              <div><strong>{descreverProximo(n) || 'Sem próximo passo'}</strong>{n.proximo_data && n.proximo_data < hoje ? ' · atrasado' : ''}</div>
              {comp && <a className="btn sec" style={{ marginTop: 8, display: 'block', textAlign: 'center', textDecoration: 'none' }} href={linkAgenda(comp)} target="_blank" rel="noreferrer">📅 Adicionar ao Google Agenda</a>}
            </div>
          )}

          {n.status === 'aberta' && (
            <div className="acoes">
              <button type="button" className="btn" onClick={() => setModo('contato')}>Registrar contato / avançar</button>
              <button type="button" className="btn sec" onClick={() => setModo('remarcar')}>Remarcar</button>
              {n.etapa === 'vistoria' && <button type="button" className="btn" onClick={() => setModo('ganhou')}>✓ Vistoria ok: venda</button>}
              <button type="button" className="btn sec" onClick={() => gravar(opsLevarAdiante(n, somarMeses(n.mes, 1), dias), 'Card levado para o mês seguinte')}>Levar p/ {rotuloMes(somarMeses(n.mes, 1)).split(' ')[0]}</button>
              <button type="button" className="btn perigo" onClick={() => setModo('perdeu')}>Perdida</button>
            </div>
          )}
          {n.status !== 'aberta' && (
            <div className="acoes">
              <button type="button" className="btn sec" onClick={() => { if (confirm('Reabrir esta negociação?')) gravar(opsReabrir(n), 'Negociação reaberta', true); }}>Reabrir</button>
            </div>
          )}

          <h2>Negociação</h2>
          <p className="meta">
            {totalVeiculos(n) ? `${totalVeiculos(n)} veículo(s): ${(n.veiculos || []).map((v) => `${v.descricao || 'veículo'}${Number(v.qtd) > 1 ? ` (${v.qtd})` : ''}`).join(', ')}` : 'Sem veículos anotados.'}
            {totalVeiculos(n) ? ` · adesão ${reais(valorAdesao(n, adesaoPadrao(config?.metas)))}` : ''}
            {n.valor_mensal != null ? ` · ${reais(n.valor_mensal)}/mês` : ''}
          </p>
          <button type="button" className="btn sec" onClick={() => setModo('veiculos')} data-testid="editar-veiculos">{totalVeiculos(n) ? 'Editar veículos' : '+ Veículos'}</button>
          {(n.cotacoes || []).map((c, i) => <ResumoCotacao key={c.url || i} c={c} hoje={hoje} />)}
          {n.status === 'aberta' && (
            <CotacaoLink onLida={(c) => {
              const campos = { cotacoes: [...(n.cotacoes || []), c] };
              if (c.mensalidade != null && n.valor_mensal == null) campos.valor_mensal = c.mensalidade;
              if (c.veiculo && !(n.veiculos || []).length) campos.veiculos = [{ id: crypto.randomUUID(), descricao: c.veiculo, qtd: 1, tipo: n.empresa_id ? 'empresa' : 'pessoal', placa: c.placa, adesao: adesaoPadrao(config?.metas) }];
              gravar(opsEditar(n, campos), 'Cotação', true);
            }} />
          )}
          <div className="acoes">
            <button type="button" className="btn sec" onClick={() => setModo('editar')}>Editar</button>
            <button type="button" className="btn sec" onClick={() => setModo('apoio')}>{n.apoio ? '🙋 Apoio pedido' : '🙋 Pedir apoio'}</button>
            {(empresa || n.acao_id) && <button type="button" className="btn sec" onClick={() => onNova({ veio_de: n.id, empresa, contexto: 'PF', origem: n.origem })}>+ Pessoa desta visita</button>}
          </div>

          {n.resumo_anterior && (<><h2>Negociação anterior</h2><pre className="nv-resumo">{n.resumo_anterior}</pre></>)}

          <h2>Histórico</h2>
          {!hist.length && <p className="vazio">Sem contatos registrados.</p>}
          {hist.map((i) => (
            <div key={i.id} className="nv-hist">
              <div className="meta">{new Date(i.data).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })} · {RESULTADO[i.resultado] || 'Contato'}
                {i.tipo ? ` · ${tipo(i.tipo).rotulo}` : ''}{i.etapa ? ` · ${rotuloEtapa(i.etapa)}` : ''}{i.privada ? ' · 🔒 só para mim' : ''}</div>
              {editando === i.id ? (
                <EditarAnotacao i={i} gravar={gravar} onFechar={() => setEditando(null)} />
              ) : (
                <>
                  {i.anotacao && <div>{i.anotacao}</div>}
                  {i.editada_em && <div className="meta">editada{i.anotacao_bruta ? ' · original guardada' : ''}</div>}
                  <button type="button" className="nv-linkbtn" style={{ marginLeft: 0 }} onClick={() => setEditando(i.id)} data-testid="editar-anotacao">
                    {i.anotacao ? 'Editar' : 'Escrever anotação'}
                  </button>
                </>
              )}
            </div>
          ))}
          <button type="button" className="btn perigo nv-excluir" onClick={() => setModo('excluir')} data-testid="excluir-card">Excluir negociação</button>
        </div>
      )}
    </Dialogo>
  );
}

function situacao(e) {
  const s = e.situacao || {};
  const p = [s.veiculos != null ? `${s.veiculos}${s.veiculos_mais ? '+' : ''} veíc.` : null, s.segurados != null ? `${s.segurados} c/ seguro` : null,
    s.seguradora, s.vencimento ? `vence ${formatarData(s.vencimento).slice(3)}` : null].filter(Boolean);
  return p.length ? ` · ${p.join(' · ')}` : '';
}

function Remarcar({ n, gravar, dias, onFechar }) {
  const [p, setP] = useState({ tipo: n.proximo_tipo || 'ligacao', data: n.proximo_data, hora: n.proximo_hora ? String(n.proximo_hora).slice(0, 5) : null });
  return (
    <div className="nv-form">
      <Proximo valor={p} onChange={setP} dias={dias} />
      <div className="salvar-fixo"><button type="button" className="btn" disabled={!proximoValido(p)} onClick={async () => { if (await gravar(opsRemarcar(n, p, dias), 'Próximo passo')) onFechar(); }}>Salvar</button></div>
    </div>
  );
}

function Editar({ n, gravar, onFechar }) {
  const [titulo, setTitulo] = useState(n.titulo);
  const [contexto, setContexto] = useState(n.contexto);
  const [veiculos, setVeiculos] = useState(n.veiculos || []);
  const [valor, setValor] = useState(n.valor_mensal ?? '');
  const trava = useTrava();
  const salvar = trava(async () => {
    const ok = await gravar(opsEditar(n, { titulo: titulo.trim() || n.titulo, contexto, veiculos, valor_mensal: valor === '' ? null : Number(valor) }), 'Negociação', true);
    if (ok) onFechar();
  });
  return (
    <div className="nv-form">
      <label className="rot" htmlFor="ed-titulo">Nome do card</label>
      <input id="ed-titulo" type="text" value={titulo} onChange={(e) => setTitulo(e.target.value)} />
      <label className="rot">Tratamento</label>
      <Escolha chips desmarcavel={false} rotulo="Contexto" valor={contexto} onChange={setContexto} opcoes={CONTEXTOS} />
      <Veiculos valor={veiculos} onChange={setVeiculos} />
      <label className="rot" htmlFor="ed-valor">Mensalidade total (R$)</label>
      <CampoNumero id="ed-valor" decimal min={0} vazio="nulo" valor={valor === '' ? null : valor} onChange={(n) => setValor(n ?? '')} />
      <div className="salvar-fixo"><button type="button" className="btn" disabled={trava.ocupado} onClick={salvar}>{trava.ocupado ? 'Salvando…' : 'Salvar'}</button></div>
    </div>
  );
}

// Só os veículos (com a adesão de cada um), direto da tela da negociação.
function EditarVeiculos({ n, gravar, onFechar }) {
  const [veiculos, setVeiculos] = useState(n.veiculos || []);
  const trava = useTrava();
  const salvar = trava(async () => {
    if (await gravar(opsEditar(n, { veiculos }), 'Veículos')) onFechar();
  });
  return (
    <div className="nv-form">
      <Veiculos valor={veiculos} onChange={setVeiculos} />
      <div className="salvar-fixo"><button type="button" className="btn" disabled={trava.ocupado} onClick={salvar}>{trava.ocupado ? 'Salvando…' : 'Salvar veículos'}</button></div>
    </div>
  );
}

function Apoio({ n, gravar, onFechar }) {
  const [texto, setTexto] = useState(n.apoio || '');
  return (
    <div className="nv-form">
      <p className="meta">Aparece em destaque no painel dos gestores, com esta frase.</p>
      <textarea value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: frota de 22, decisor em Goiânia" aria-label="Pedido de apoio" />
      <div className="acoes">
        <button type="button" className="btn" disabled={!texto.trim()} onClick={async () => { if (await gravar(opsApoio(n, texto), 'Pedido de apoio')) onFechar(); }}>Pedir apoio</button>
        {n.apoio && <button type="button" className="btn sec" onClick={async () => { if (await gravar(opsApoio(n, null), 'Apoio resolvido')) onFechar(); }}>Resolvido</button>}
      </div>
    </div>
  );
}

function EditarAnotacao({ i, gravar, onFechar }) {
  const [texto, setTexto] = useState(i.anotacao || '');
  const [bruta, setBruta] = useState(i.anotacao_bruta || null);
  const [privada, setPrivada] = useState(Boolean(i.privada));
  return (
    <div className="nv-editar-anot">
      <Anotacao id={`ed-${i.id}`} valor={texto} onChange={setTexto} bruta={bruta} onBruta={setBruta} privada={privada} onPrivada={setPrivada} />
      {i.anotacao_bruta && <details className="meta"><summary>Ver transcrição original</summary>{i.anotacao_bruta}</details>}
      <div className="acoes">
        <button type="button" className="btn" onClick={async () => { if (await gravar(opsEditarAnotacao(i, { anotacao: texto, privada }), 'Anotação', true)) onFechar(); }}>Salvar anotação</button>
        <button type="button" className="btn sec" onClick={onFechar}>Cancelar</button>
      </div>
    </div>
  );
}

// Exclusão de verdade (irreversível): apaga o card e todo o histórico dele. Pede para digitar EXCLUIR.
function Excluir({ n, nInteracoes, onCancelar, onExcluido }) {
  const { sb, online, sincronizarAgora } = useNovo();
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState(null);
  const trava = useTrava();
  const ok = texto.trim().toUpperCase() === 'EXCLUIR';
  const excluir = trava(async () => {
    setEstado({ excluindo: true });
    const { data, error } = await sb.rpc('excluir_negociacao', { p_id: n.id });
    if (error || !data) { setEstado({ erro: error?.message || 'Não encontrei a negociação.' }); return; }
    await sincronizarAgora();
    onExcluido();
  });
  return (
    <div className="nv-form">
      <div className="dica perigo">
        ⚠️ <strong>Excluir “{n.titulo}”?</strong><br />
        Isso apaga o card e {nInteracoes ? `os ${nInteracoes} registros do histórico (contatos e anotações)` : 'o histórico'}. <strong>Não dá para desfazer.</strong><br />
        Ele some do quadro, do painel, das metas e do painel dos gestores. A pessoa e a empresa continuam cadastradas.
      </div>
      <label className="rot" htmlFor="confirma-excluir">Para confirmar, digite EXCLUIR</label>
      <input id="confirma-excluir" type="text" autoComplete="off" autoCapitalize="characters" value={texto} onChange={(e) => setTexto(e.target.value)} />
      {!online && <p className="erro-txt">Precisa de conexão para excluir.</p>}
      {estado?.erro && <p className="erro-txt">Não foi possível excluir: {estado.erro}</p>}
      <div className="acoes">
        <button type="button" className="btn sec" onClick={onCancelar}>Cancelar</button>
        <button type="button" className="btn perigo" disabled={!ok || !online || estado?.excluindo} onClick={excluir}>{estado?.excluindo ? 'Excluindo…' : 'Excluir para sempre'}</button>
      </div>
    </div>
  );
}
