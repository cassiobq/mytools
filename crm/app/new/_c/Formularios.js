'use client';
// Formulários do CRM novo: nova negociação, registrar conversa, encerrar (ganhou/perdeu) e pedir apoio.
// A ferramenta apoia, não conduz: nada de roteiro. Você registra até onde chegou, a anotação e o próximo passo.
import { useMemo, useRef, useState } from 'react';
import { useTrava } from './useTrava.js';
import { Escolha, CampoObservacao } from '../../ui.js';
import { ETAPAS, ORIGENS, CONTEXTOS, MOTIVOS_PERDA, TIPOS, totalVeiculos, maisLonge } from '../../../lib/novo/funil.js';
import { opsNovaNegociacao, opsInteracao, opsGanhou, opsPerdeu, resumoSimples, momentoDoContato, opsRemarcar } from '../../../lib/novo/operacoes.js';
import { somarMeses, mesDe, rotuloMes, proximoDiaUtil } from '../../../lib/novo/tempo.js';
import { blocosDe } from '../../../lib/novo/agenda.js';
import { hojeISO } from '../../../lib/datas.js';
import Proximo, { proximoValido } from './Proximo.js';
import { Veiculos } from './Campos.js';
import Anotacao from './Anotacao.js';
import { useNovo } from './Provider.js';
import CampoNumero from '../../CampoNumero.js';

const etapasOpcoes = ETAPAS.map((e) => ({ valor: e.valor, rotulo: e.rotulo }));

// Até onde a conversa chegou (no fechamento no ato, pode ir de Captação a Vistoria de uma vez).
// Etapas todas visíveis (quebram linha no celular, sem rolar para o lado).
function AteOnde({ valor, onChange, minimo, dica }) {
  const idxMin = ETAPAS.findIndex((e) => e.valor === minimo);
  return (
    <>
      <label className="rot">Até onde chegou</label>
      {dica && <p className="meta" style={{ margin: '0 0 6px' }}>{dica}</p>}
      <Escolha chips desmarcavel={false} rotulo="Etapa alcançada" valor={valor} onChange={onChange}
        opcoes={etapasOpcoes.filter((_, i) => i >= Math.max(0, idxMin) && i < ETAPAS.length - 1)} />
    </>
  );
}

// Data do contato (padrão: hoje) e hora opcional, como no follow-up.
function DataContato({ dia, hora, onDia, onHora }) {
  const hoje = hojeISO();
  const [comHora, setComHora] = useState(Boolean(hora));
  return (
    <div className="nv-data-contato">
      <label className="nv-mini">Data do contato
        <input type="date" value={dia} max={hoje} onChange={(e) => onDia(e.target.value && e.target.value <= hoje ? e.target.value : hoje)} data-testid="data-contato" />
      </label>
      {comHora
        ? <label className="nv-mini">Hora<input type="time" value={hora || ''} onChange={(e) => onHora(e.target.value || null)} data-testid="hora-contato" /></label>
        : <button type="button" className="nv-linkbtn" style={{ marginLeft: 0, alignSelf: 'flex-end', paddingBottom: 14 }} onClick={() => setComHora(true)}>+ hora</button>}
    </div>
  );
}

export function FormNova({ onFechar, gravar, base = {} }) {
  const { pessoas, empresas, acaoAtiva, config } = useNovo();
  const dias = blocosDe(config).dias;
  const [pessoa, setPessoa] = useState({ nome: '', whatsapp: '', papel: '' });
  const [empresaNome, setEmpresaNome] = useState(base.empresa?.nome || '');
  const [empresaSel, setEmpresaSel] = useState(base.empresa?.id ? base.empresa : null);
  const [contexto, setContexto] = useState(base.contexto || (base.empresa ? 'PJ' : 'PF'));
  const [origem, setOrigem] = useState(base.origem || 'pap');
  const [indicado, setIndicado] = useState('');
  const [etapa, setEtapa] = useState('abordagem');
  const [veiculos, setVeiculos] = useState([]);
  const [anotacao, setAnotacao] = useState('');
  const [bruta, setBruta] = useState(null);
  const [proximo, setProximo] = useState(() => ({ tipo: 'ligacao', data: proximoDiaUtil(hojeISO(), dias) }));
  const [dia, setDia] = useState(hojeISO());
  const [hora, setHora] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const pessoaExistente = useMemo(() => {
    const q = pessoa.nome.trim().toLowerCase();
    return q.length >= 3 ? pessoas.filter((p) => p.nome.toLowerCase().includes(q)).slice(0, 3) : [];
  }, [pessoa.nome, pessoas]);
  const empresaSugestoes = useMemo(() => {
    const q = empresaNome.trim().toLowerCase();
    return q.length >= 2 && !empresaSel ? empresas.filter((e) => e.nome.toLowerCase().includes(q)).slice(0, 4) : [];
  }, [empresaNome, empresas, empresaSel]);
  const valido = (pessoa.nome.trim() || pessoa.id || empresaNome.trim()) && proximoValido(proximo);

  const trava = useTrava();
  const salvar = trava(async () => {
    setOcupado(true);
    const empresa = empresaSel || (empresaNome.trim() ? { nome: empresaNome, cidade: acaoAtiva?.cidade || null } : null);
    const ops = opsNovaNegociacao({
      pessoa: pessoa.id ? pessoa : pessoa.nome.trim() ? { ...pessoa, empresa_id: empresa?.id } : null,
      empresa,
      neg: { contexto, origem, indicado_por: origem === 'indicacao' ? indicado : null, etapa, veiculos,
        acao_id: origem === 'pap' ? acaoAtiva?.id || null : null, veio_de: base.veio_de || null },
      interacao: { anotacao, bruta, tipo: origem === 'pap' ? 'pap' : null, data: momentoDoContato(dia, hora) },
      proximo, dias,
    });
    const ok = await gravar(ops, 'Negociação', true);
    setOcupado(false);
    if (ok) onFechar();
  });

  return (
    <div className="nv-form">
      {base.veio_de && <p className="dica ok">Nova negociação a partir da visita a {base.empresa?.nome}.</p>}
      <label className="rot" htmlFor="nv-pessoa">Pessoa</label>
      <input id="nv-pessoa" type="text" placeholder="Nome" value={pessoa.nome} onChange={(e) => setPessoa({ ...pessoa, nome: e.target.value, id: undefined })} />
      {pessoaExistente.length > 0 && !pessoa.id && (
        <div className="chips" style={{ marginTop: 6 }}>
          {pessoaExistente.map((p) => <button key={p.id} type="button" className="opcao sugerida" onClick={() => setPessoa(p)}>Já cadastrada: {p.nome}</button>)}
        </div>
      )}
      {!pessoa.id && (
        <div className="linha" style={{ marginTop: 8 }}>
          <input type="tel" placeholder="WhatsApp" value={pessoa.whatsapp} onChange={(e) => setPessoa({ ...pessoa, whatsapp: e.target.value })} aria-label="WhatsApp" />
          <input type="text" placeholder="Papel (dono, sócio...)" value={pessoa.papel} onChange={(e) => setPessoa({ ...pessoa, papel: e.target.value })} aria-label="Papel" />
        </div>
      )}
      <label className="rot" htmlFor="nv-empresa">Empresa (opcional)</label>
      <input id="nv-empresa" type="text" placeholder="Nome da empresa" value={empresaSel ? empresaSel.nome : empresaNome}
        onChange={(e) => { setEmpresaSel(null); setEmpresaNome(e.target.value); if (e.target.value && contexto === 'PF') setContexto('PJ'); }} />
      {empresaSugestoes.length > 0 && (
        <div className="chips" style={{ marginTop: 6 }}>
          {empresaSugestoes.map((x) => <button key={x.id} type="button" className="opcao sugerida" onClick={() => { setEmpresaSel(x); setContexto('PJ'); }}>Já cadastrada: {x.nome}</button>)}
        </div>
      )}
      <label className="rot">Tratamento</label>
      <Escolha chips desmarcavel={false} rotulo="Contexto" valor={contexto} onChange={setContexto} opcoes={CONTEXTOS} />
      <label className="rot">Origem</label>
      <Escolha chips desmarcavel={false} rotulo="Origem" valor={origem} onChange={setOrigem} opcoes={ORIGENS.filter((o) => o.valor !== 'retomada')} />
      {origem === 'pap' && <p className="meta">{acaoAtiva ? `Ação de vendas: ${acaoAtiva.cidade}` : 'Sem ação de vendas ativa.'}</p>}
      {origem === 'indicacao' && <input type="text" placeholder="Indicado por" value={indicado} onChange={(e) => setIndicado(e.target.value)} style={{ marginTop: 8 }} aria-label="Indicado por" />}
      <DataContato dia={dia} hora={hora} onDia={setDia} onHora={setHora} />
      <AteOnde valor={etapa} onChange={setEtapa} minimo="captacao" />
      <Veiculos valor={veiculos} onChange={setVeiculos} />
      <Anotacao id="nv-anot" valor={anotacao} onChange={setAnotacao} bruta={bruta} onBruta={setBruta} />
      <Proximo valor={proximo} onChange={setProximo} dias={dias} />
      <div className="salvar-fixo"><button type="button" className="btn" disabled={!valido || ocupado || trava.ocupado} onClick={salvar}>{ocupado || trava.ocupado ? 'Salvando…' : 'Salvar negociação'}</button></div>
    </div>
  );
}

export function FormInteracao({ n, onFechar, gravar, remarcar = false }) {
  const { config } = useNovo();
  const dias = blocosDe(config).dias;
  const tipoI = n.proximo_tipo || null; // o contato é do tipo que estava agendado (dá para corrigir no histórico)
  const [etapa, setEtapa] = useState(n.etapa === 'venda' ? 'vistoria' : n.etapa);
  const [anotacao, setAnotacao] = useState('');
  const [bruta, setBruta] = useState(null);
  const [privada, setPrivada] = useState(false);
  // Remarcar abre esta mesma janela, já preenchida com o próximo passo atual.
  // Padrão: próximo dia útil (tanto ao registrar contato quanto ao remarcar), com a natureza que estava agendada.
  const [proximo, setProximo] = useState(() => ({ tipo: n.proximo_tipo || 'ligacao', data: proximoDiaUtil(hojeISO(), dias) }));
  const [dia, setDia] = useState(hojeISO());
  const [hora, setHora] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const trava = useTrava();
  const salvar = trava(async () => {
    setOcupado(true);
    // Remarcar: nada aconteceu, a etapa não muda; o motivo (se escrito) fica no histórico e não conta como contato.
    const ok = remarcar
      ? await gravar(opsRemarcar(n, proximo, dias, { motivo: anotacao, bruta, privada }), 'Remarcação', true)
      : await gravar(opsInteracao(n, { tipo: tipoI, etapa, anotacao, bruta, privada, proximo, dias, quando: momentoDoContato(dia, hora) }), 'Contato');
    setOcupado(false);
    if (ok) onFechar();
  });
  return (
    <div className="nv-form">
      {remarcar && <p className="meta">Remarcar = nada aconteceu: a etapa não muda e não conta como contato.</p>}
      {!remarcar && <DataContato dia={dia} hora={hora} onDia={setDia} onHora={setHora} />}
      <fieldset className="nv-fieldset" disabled={remarcar}>
        <AteOnde valor={remarcar ? n.etapa : etapa} onChange={setEtapa} minimo={n.etapa}
          dica={remarcar ? null : 'Toque na etapa a que a negociação chegou. O card muda de coluna ao salvar.'} />
      </fieldset>
      <Anotacao rotulo={remarcar ? 'Motivo (opcional)' : 'Anotação'} id="nv-anot2" valor={anotacao} onChange={setAnotacao} bruta={bruta} onBruta={setBruta} privada={privada} onPrivada={setPrivada} />
      <Proximo valor={proximo} onChange={setProximo} dias={dias} />
      <div className="salvar-fixo"><button type="button" className="btn" disabled={!proximoValido(proximo) || ocupado || trava.ocupado} onClick={salvar}>{ocupado || trava.ocupado ? 'Salvando…' : remarcar ? 'Salvar remarcação' : 'Salvar contato'}</button></div>
    </div>
  );
}

export function FormGanhou({ n, onFechar, gravar }) {
  const [veiculos, setVeiculos] = useState(n.veiculos || []);
  const [valor, setValor] = useState(n.valor_mensal ?? '');
  const [anotacao, setAnotacao] = useState('');
  const [bruta, setBruta] = useState(null);
  const trava = useTrava();
  const salvar = trava(async () => {
    const ok = await gravar(opsGanhou(n, { veiculos, valor_mensal: valor === '' ? null : Number(valor), anotacao, bruta }), 'Venda', true);
    if (ok) onFechar();
  });
  return (
    <div className="nv-form">
      <p className="dica ok">Venda concretizada (vistoria feita). O card fica azul-claro e sai do quadro na virada do mês.</p>
      <Veiculos valor={veiculos} onChange={setVeiculos} />
      <label className="rot" htmlFor="nv-valor">Mensalidade total (R$)</label>
      <CampoNumero id="nv-valor" decimal min={0} vazio="nulo" valor={valor === '' ? null : valor} onChange={(n) => setValor(n ?? '')} />
      <Anotacao id="nv-anot3" valor={anotacao} onChange={setAnotacao} bruta={bruta} onBruta={setBruta} />
      <p className="meta">{totalVeiculos({ veiculos })} veículo(s)</p>
      <div className="salvar-fixo"><button type="button" className="btn" disabled={trava.ocupado} onClick={salvar}>{trava.ocupado ? 'Salvando…' : 'Confirmar venda'}</button></div>
    </div>
  );
}

export function FormPerdeu({ n, onFechar, gravar }) {
  const { config, sb, negs, interacoesDe, pessoasPorId, empresasPorId } = useNovo();
  // Se esta negociação já tem uma retomada aberta (foi perdida, reaberta e perdida de novo), não cria outra.
  const jaAgendada = negs.find((x) => x.retomada_de === n.id && x.status === 'aberta');
  const dias = blocosDe(config).dias;
  const hoje = hojeISO();
  const [motivo, setMotivo] = useState(null);
  const [outro, setOutro] = useState('');
  const [anotacao, setAnotacao] = useState('');
  const [bruta, setBruta] = useState(null);
  const [retomar, setRetomar] = useState(null); // mês "AAAA-MM-01" ou null
  const empresa = empresasPorId.get(n.empresa_id);
  const venc = empresa?.situacao?.vencimento ? mesDe(empresa.situacao.vencimento) : null;
  const opcoesRetomada = [
    { rotulo: 'Não agendar', mes: null },
    { rotulo: '3 meses', mes: somarMeses(mesDe(hoje), 3) },
    { rotulo: '6 meses', mes: somarMeses(mesDe(hoje), 6) },
    ...(venc && venc > mesDe(hoje) ? [{ rotulo: `No vencimento (${rotuloMes(venc)})`, mes: venc }] : []),
  ];
  const motivoFinal = motivo === 'Outro' ? (outro.trim() || 'Outro') : motivo;
  const trava = useTrava();
  const salvar = trava(async () => {
    if (retomar && retomar > somarMeses(mesDe(hoje), 12)
      && !confirm(`${rotuloMes(retomar)} fica a mais de um ano daqui. Confirma esse mês?`)) return;
    const pessoas = (n.pessoa_ids || []).map((id) => pessoasPorId.get(id)).filter(Boolean);
    const ints = [...(interacoesDe.get(n.id) || []), ...(anotacao.trim() ? [{ data: new Date().toISOString(), anotacao: anotacao.trim() }] : [])];
    let resumo = retomar ? resumoSimples(n, { interacoes: ints, pessoas, empresa, motivo: motivoFinal }) : null;
    if (retomar && navigator.onLine) {
      // Texto melhor pela IA (Gemini), se a chave estiver configurada; sem ela, fica o resumo simples.
      try {
        // No máximo 8 s: se a IA demorar, fica o resumo simples e a perda é salva na hora.
        const { data } = await Promise.race([
          sb.functions.invoke('resumo', { body: { negociacao_id: n.id, motivo: motivoFinal, anotacao } }),
          new Promise((ok) => setTimeout(() => ok({ data: null }), 8000)),
        ]);
        if (data?.resumo) resumo = data.resumo;
      } catch { /* fica o simples */ }
    }
    const ok = await gravar(opsPerdeu(n, { motivo: motivoFinal, anotacao, bruta, retomada: retomar ? { mes: retomar } : null, resumo, dias }), 'Negociação perdida', true);
    if (!ok) return;
    onFechar();
    if (retomar && confirm(`Card novo criado em ${rotuloMes(retomar)}. Quer ver agora?`)) window.location.assign(`/new/?mes=${retomar}`);
  });
  return (
    <div className="nv-form">
      <p className="meta">A negociação foi perdida; o lead não. Ela fica rosa no quadro, com o motivo, para os relatórios.</p>
      <label className="rot">Motivo</label>
      <Escolha chips rotulo="Motivo da perda" valor={motivo} onChange={setMotivo} opcoes={MOTIVOS_PERDA.map((m) => ({ valor: m, rotulo: m }))} />
      {motivo === 'Outro' && <input type="text" placeholder="Qual?" value={outro} onChange={(e) => setOutro(e.target.value)} style={{ marginTop: 8 }} aria-label="Outro motivo" />}
      <Anotacao id="nv-anot4" valor={anotacao} onChange={setAnotacao} bruta={bruta} onBruta={setBruta} />
      {jaAgendada ? (
        <p className="dica" data-testid="ja-agendada">Já existe uma nova negociação agendada para {rotuloMes(jaAgendada.mes)}. Não será criada outra.</p>
      ) : (<>
      <label className="rot">Agendar nova negociação?</label>
      <div className="chips">
        {opcoesRetomada.map((o) => <button key={o.rotulo} type="button" className="opcao" aria-pressed={retomar === o.mes} onClick={() => setRetomar(o.mes)}>{o.rotulo}</button>)}
      </div>
      <label className="nv-mini" style={{ marginTop: 8 }}>Outro mês
        <input type="month" min={hoje.slice(0, 7)} value={retomar && !opcoesRetomada.some((o) => o.mes === retomar) ? retomar.slice(0, 7) : ''}
          onChange={(e) => setRetomar(e.target.value ? `${e.target.value}-01` : null)} />
      </label>
      {retomar && <p className="dica ok">Um card novo nasce em {rotuloMes(retomar)}, na etapa {ETAPAS.find((e) => e.valor === n.etapa)?.rotulo}, com o resumo desta negociação.</p>}
      </>)}
      <div className="salvar-fixo"><button type="button" className="btn perigo" disabled={!motivo || trava.ocupado} onClick={salvar}>{trava.ocupado ? (retomar ? 'Salvando e preparando o card novo…' : 'Salvando…') : 'Marcar como perdida'}</button></div>
    </div>
  );
}
