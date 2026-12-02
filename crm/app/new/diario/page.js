'use client';
// Diário de bordo: despesas de acompanhamento (combustível, pedágio...) e atividades que não são venda.
// Entra no painel dos gestores (menos o que for "só para mim"). Reembolso é assunto à parte.
import { useMemo, useRef, useState } from 'react';
import { useTrava } from '../_c/useTrava.js';
import { useNovo } from '../_c/Provider.js';
import { useUI } from '../_c/Shell.js';
import CampoNumero from '../../CampoNumero.js';
import { Escolha, CampoObservacao } from '../../ui.js';
import { DESPESAS, despesa, reais, despesasDoPeriodo, fimDoMes } from '../../../lib/novo/painel.js';
import { novoId } from '../../../lib/novo/operacoes.js';
import { mesDe, rotuloMes } from '../../../lib/novo/tempo.js';
import { hojeISO, formatarData } from '../../../lib/datas.js';

export default function Diario() {
  const { diario, acaoAtiva, acoes } = useNovo();
  const { gravar } = useUI();
  const hoje = hojeISO();
  const [tipo, setTipo] = useState('combustivel');
  const [valor, setValor] = useState('');
  const [data, setData] = useState(hoje);
  const [cidade, setCidade] = useState(acaoAtiva?.cidade || '');
  const [descricao, setDescricao] = useState('');
  const [privada, setPrivada] = useState(false);
  const mes = mesDe(hoje);
  const doMes = useMemo(() => diario.filter((d) => d.data >= mes).sort((a, b) => b.data.localeCompare(a.data) || String(b.criado_em).localeCompare(String(a.criado_em))), [diario, mes]);
  const total = despesasDoPeriodo(diario, mes, fimDoMes(mes)).total;
  const ehAtividade = tipo === 'atividade';
  const valido = ehAtividade ? descricao.trim() : Number(valor) > 0;
  const nomeAcao = (id) => acoes.find((a) => a.id === id)?.cidade;

  const trava = useTrava();
  const salvar = trava(async () => {
    const linha = { id: novoId(), data, tipo, valor: ehAtividade ? null : Number(String(valor).replace(',', '.')), cidade: cidade.trim() || null,
      descricao: descricao.trim() || null, acao_id: acaoAtiva && data === hoje ? acaoAtiva.id : null, privada, criado_em: new Date().toISOString() };
    if (await gravar([{ tabela: 'diario', linha }], ehAtividade ? 'Atividade' : 'Despesa', ehAtividade)) { setValor(''); setDescricao(''); }
  });
  return (
    <main>
      <h1>Diário</h1>
      <Escolha chips desmarcavel={false} rotulo="Tipo" valor={tipo} onChange={setTipo} opcoes={DESPESAS.map((d) => ({ valor: d.valor, rotulo: `${d.ico} ${d.rotulo}` }))} />
      <div className="linha" style={{ marginTop: 10 }}>
        {!ehAtividade && <label className="nv-mini">Valor (R$)<CampoNumero decimal min={0} vazio="nulo" valor={valor === '' ? null : valor} onChange={(n) => setValor(n ?? '')} data-testid="valor-despesa" /></label>}
        <label className="nv-mini">Dia<input type="date" value={data} max={hoje} onChange={(e) => setData(e.target.value || hoje)} /></label>
      </div>
      <label className="nv-mini" style={{ marginTop: 8 }}>Cidade<input type="text" value={cidade} onChange={(e) => setCidade(e.target.value)} placeholder="Ex.: Caçu" /></label>
      <label className="rot" htmlFor="dia-desc">{ehAtividade ? 'O que fez' : 'Descrição (opcional)'}</label>
      <CampoObservacao id="dia-desc" valor={descricao} onChange={setDescricao} />
      <label className="check"><input type="checkbox" checked={privada} onChange={(e) => setPrivada(e.target.checked)} /> Só para mim</label>
      {acaoAtiva && data === hoje && <p className="meta">Ligado à ação de vendas: {acaoAtiva.cidade}</p>}
      <button type="button" className="btn" disabled={!valido} onClick={salvar}>Salvar</button>

      <h2>{rotuloMes(mes)} · despesas {reais(total)}</h2>
      {!doMes.length && <p className="vazio">Nada registrado neste mês.</p>}
      {doMes.map((d) => (
        <div key={d.id} className="nv-evento">
          <span className="meta">{formatarData(d.data).slice(0, 5)}</span> {despesa(d.tipo).ico} {despesa(d.tipo).rotulo}
          {d.valor != null ? ` · ${reais(d.valor)}` : ''}{d.cidade ? ` · ${d.cidade}` : ''}{d.acao_id ? ` · ação ${nomeAcao(d.acao_id) || ''}` : ''}{d.privada ? ' · 🔒' : ''}
          {d.descricao && <div className="nv-anot">{d.descricao}</div>}
        </div>
      ))}
    </main>
  );
}
