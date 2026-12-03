'use client';
// Peças de formulário do CRM novo: veículos da negociação e cotação pelo link da VALLE.
import { useState } from 'react';
import { novoId } from '../../../lib/novo/operacoes.js';
import { linkValido } from '../../../lib/novo/cotacao.js';
import { reais } from '../../../lib/novo/painel.js';
import { adesaoPadrao, adesaoDoVeiculo } from '../../../lib/novo/dashboard.js';
import { formatarData } from '../../../lib/datas.js';
import { useNovo } from './Provider.js';
import CampoNumero from '../../CampoNumero.js';

// Lista livre de veículos: muda à vontade durante a negociação (começa com 5, termina com 3 ou 7).
// Cada veículo tem o valor da adesão (por veículo), já preenchido com o padrão de Ajustes (R$ 400) e editável.
export function Veiculos({ valor, onChange }) {
  const { config } = useNovo();
  const padrao = adesaoPadrao(config?.metas);
  const lista = valor || [];
  const mudar = (i, campo, v) => onChange(lista.map((x, k) => (k === i ? { ...x, [campo]: v } : x)));
  return (
    <div>
      <label className="rot">Veículos</label>
      {lista.map((v, i) => (
        <div key={v.id || i} className="nv-veic">
          <div className="nv-veic-linha">
            <input type="text" placeholder="Ex.: Onix 2021, Frota de caminhões" value={v.descricao || ''} onChange={(e) => mudar(i, 'descricao', e.target.value)} aria-label="Descrição do veículo" />
            <CampoNumero min={1} className="nv-qtd" valor={v.qtd ?? 1} onChange={(n) => mudar(i, 'qtd', n)} aria-label="Quantidade" />
            <button type="button" className="opcao nv-tipo" onClick={() => mudar(i, 'tipo', v.tipo === 'empresa' ? 'pessoal' : 'empresa')}>{v.tipo === 'empresa' ? 'Empresa' : 'Pessoal'}</button>
            <button type="button" className="fechar" aria-label="Tirar veículo" onClick={() => onChange(lista.filter((_, k) => k !== i))}>×</button>
          </div>
          <div className="nv-veic-linha nv-adesao">
            <span className="meta">Adesão R$</span>
            <CampoNumero min={0} max={1000000} decimal className="nv-adesao-campo" valor={adesaoDoVeiculo(v, padrao)} onChange={(n) => mudar(i, 'adesao', n)} aria-label="Adesão do veículo (R$)" data-testid="adesao-veiculo" />
            <span className="meta">{Number(v.qtd) > 1 ? `por veículo · total ${reais(adesaoDoVeiculo(v, padrao) * Number(v.qtd))}` : 'por veículo'}</span>
          </div>
        </div>
      ))}
      <button type="button" className="btn sec" onClick={() => onChange([...lista, { id: novoId(), descricao: '', qtd: 1, tipo: 'pessoal', adesao: padrao }])}>+ Veículo</button>
    </div>
  );
}

// Cola o link da cotação da VALLE: a Edge Function lê os dados (plano, valores, veículo, validade) e o link do PDF.
export function CotacaoLink({ onLida }) {
  const { sb } = useNovo();
  const [url, setUrl] = useState('');
  const [estado, setEstado] = useState(null);
  const ler = async () => {
    if (!linkValido(url)) { setEstado({ erro: 'Cole o link da cotação (começa com https://checkout.cotacao.me/).' }); return; }
    setEstado({ lendo: true });
    try {
      const { data, error } = await sb.functions.invoke('cotacao', { body: { url: url.trim() } });
      if (error) throw error;
      if (!data?.cotacao) throw new Error(data?.erro || 'Não consegui ler a cotação.');
      onLida({ ...data.cotacao, url: url.trim(), lida_em: new Date().toISOString() });
      setUrl('');
      setEstado(null);
    } catch (e) {
      // Sem sinal ou a página mudou: guarda só o link, para não perder.
      setEstado({ erro: `Não consegui ler agora (${e.message || e}). O link foi guardado mesmo assim.` });
      onLida({ url: url.trim(), lida_em: null });
      setUrl('');
    }
  };
  return (
    <div>
      <label className="rot" htmlFor="link-cotacao">Link da cotação (VALLE)</label>
      <div className="linha">
        <input id="link-cotacao" type="text" inputMode="url" placeholder="https://checkout.cotacao.me/..." value={url} onChange={(e) => setUrl(e.target.value)} />
        <button type="button" className="btn" style={{ flex: '0 0 96px' }} disabled={estado?.lendo || !url.trim()} onClick={ler}>{estado?.lendo ? 'Lendo…' : 'Ler'}</button>
      </div>
      {estado?.erro && <p className="erro-txt">{estado.erro}</p>}
    </div>
  );
}

export function ResumoCotacao({ c, hoje }) {
  const vencida = c.validade && c.validade < hoje;
  return (
    <div className={`nv-cot${c.referencia || vencida ? ' ref' : ''}`}>
      <div><strong>{c.plano || 'Cotação'}</strong>{c.veiculo ? ` · ${c.veiculo}` : ''}</div>
      <div className="meta">
        {[c.mensalidade != null ? `${reais(c.mensalidade)}/mês` : null, c.filiacao != null ? `filiação ${reais(c.filiacao)}` : null,
          c.cota != null ? `cota ${reais(c.cota)}` : null, c.fipe != null ? `FIPE ${reais(c.fipe)}` : null].filter(Boolean).join(' · ') || 'Dados não lidos'}
      </div>
      <div className="meta">
        {c.criada_em ? `Criada ${formatarData(c.criada_em.slice(0, 10))}` : ''}
        {c.validade ? ` · ${vencida || c.referencia ? 'vencida (referência)' : `vale até ${formatarData(c.validade)}`}` : ''}
      </div>
      <div className="nv-links">
        {c.url && <a href={c.url} target="_blank" rel="noreferrer">Abrir link</a>}
        {c.pdf_url && <a href={c.pdf_url} target="_blank" rel="noreferrer">PDF</a>}
        {c.url && <a href={`https://wa.me/?text=${encodeURIComponent(`Segue a sua cotação: ${c.url}`)}`} target="_blank" rel="noreferrer">Enviar no WhatsApp</a>}
      </div>
    </div>
  );
}
