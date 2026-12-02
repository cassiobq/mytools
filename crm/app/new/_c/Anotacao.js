'use client';
// Campo de anotação (ditado por voz) com "✨ Formalizar": reescreve a transcrição bruta em linguagem formal
// (Gemini; sem a chave ou sem sinal, faz a limpeza simples). O resultado fica no campo para você conferir e corrigir;
// a transcrição original é guardada (anotacao_bruta) e dá para desfazer.
import { useState } from 'react';
import { CampoObservacao } from '../../ui.js';
import { formalizarSimples } from '../../../lib/novo/formalizar.js';
import { useNovo } from './Provider.js';

export default function Anotacao({ id, valor, onChange, bruta, onBruta, privada, onPrivada, rotulo = 'Anotação' }) {
  const { sb } = useNovo();
  const [estado, setEstado] = useState(null); // {lendo} | {ia: bool}
  const formalizar = async () => {
    const original = valor;
    if (!String(original || '').trim()) return;
    setEstado({ lendo: true });
    let texto = null;
    let ia = false;
    if (navigator.onLine) {
      try {
        const { data } = await sb.functions.invoke('formalizar', { body: { texto: original } });
        if (data?.texto) { texto = data.texto; ia = true; }
      } catch { /* fica a limpeza simples */ }
    }
    if (!texto) texto = formalizarSimples(original);
    if (!bruta) onBruta?.(original);
    onChange(texto);
    setEstado({ ia });
  };
  return (
    <div>
      <div className="nv-anot-cab">
        <label className="rot" htmlFor={id}>{rotulo}</label>
        {onPrivada && (
          <button type="button" className={`nv-cadeado${privada ? ' ativo' : ''}`} aria-pressed={Boolean(privada)}
            aria-label={privada ? 'Só para mim (gestores não veem)' : 'Visível para os gestores'} title={privada ? 'Só para mim' : 'Gestores veem'}
            onClick={() => onPrivada(!privada)}>{privada ? '🔒 Só para mim' : '🔓'}</button>
        )}
      </div>
      <CampoObservacao id={id} valor={valor} onChange={onChange} />
      <div className="nv-formal">
        <button type="button" className="opcao" disabled={estado?.lendo || !String(valor || '').trim()} onClick={formalizar} data-testid={`formalizar-${id}`}>
          {estado?.lendo ? 'Formalizando…' : '✨ Formalizar'}
        </button>
        {bruta && !estado?.lendo && (
          <button type="button" className="opcao" onClick={() => { onChange(bruta); onBruta?.(null); setEstado(null); }}>↩ Voltar ao original</button>
        )}
      </div>
      {estado && !estado.lendo && <p className="meta">{estado.ia ? 'Reescrito pela IA. Confira antes de salvar.' : 'Limpeza simples (sem IA). Confira antes de salvar.'}</p>}
    </div>
  );
}
