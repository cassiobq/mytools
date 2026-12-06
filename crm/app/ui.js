'use client';
// Componentes compartilhados: botões de escolha, ditado por voz e aviso de gravação.
import { useEffect, useRef, useState } from 'react';

// Grupo de botões grandes; clicar de novo no escolhido desmarca (quando permitido).
export function Escolha({ opcoes, valor, onChange, duas = false, chips = false, rotulo, desmarcavel = true }) {
  return (
    <div className={chips ? 'chips' : `opcoes${duas ? ' duas' : ''}`} role="group" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={String(o.valor)} type="button" className="opcao" aria-pressed={valor === o.valor}
          onClick={() => onChange(valor === o.valor && desmarcavel ? null : o.valor)}>
          {o.rotulo}
        </button>
      ))}
    </div>
  );
}

// Observação com ditado por voz (Web Speech API; no iPhone, o microfone do teclado também funciona).
export function CampoObservacao({ valor, onChange, id = 'observacao' }) {
  const [ouvindo, setOuvindo] = useState(false);
  const [suporta, setSuporta] = useState(false);
  const rec = useRef(null);
  useEffect(() => { setSuporta(Boolean(window.SpeechRecognition || window.webkitSpeechRecognition)); }, []);
  const alternar = () => {
    if (ouvindo) { rec.current?.stop(); return; }
    const R = window.SpeechRecognition || window.webkitSpeechRecognition;
    const r = new R();
    r.lang = 'pt-BR';
    r.interimResults = false;
    r.continuous = true;
    r.onresult = (e) => {
      const novo = Array.from(e.results).slice(e.resultIndex).map((x) => x[0].transcript).join(' ').trim();
      if (novo) onChange((atual) => (atual ? `${atual.trim()} ${novo}` : novo));
    };
    r.onend = () => setOuvindo(false);
    r.onerror = () => setOuvindo(false);
    rec.current = r;
    r.start();
    setOuvindo(true);
  };
  return (
    <div className="linha">
      <textarea id={id} value={valor} onChange={(e) => onChange(e.target.value)} placeholder="Toque no microfone para ditar" />
      {suporta && (
        <button type="button" className={`btn-voz${ouvindo ? ' ouvindo' : ''}`} onClick={alternar}
          aria-label={ouvindo ? 'Parar ditado' : 'Ditar observação'}>{ouvindo ? '■' : '🎤'}</button>
      )}
    </div>
  );
}

// Aviso de resultado da gravação: "Salvo" só quando o banco confirmou.
export function useAviso() {
  const [aviso, setAviso] = useState(null);
  const t = useRef();
  const mostrar = (status, texto) => {
    clearTimeout(t.current);
    setAviso({ status, texto });
    t.current = setTimeout(() => setAviso(null), status === 'salvo' ? 2500 : 5000);
  };
  const el = aviso && (
    <div className={`toast ${aviso.status === 'salvo' ? 'ok' : aviso.status === 'pendente' ? 'pend' : 'erro'}`} role="status" aria-live="polite">
      {aviso.texto}
    </div>
  );
  return [el, mostrar];
}

// oQue: "Visita" / "Contato"...; feminino ajusta a concordância ("Visita salva", "Contato salvo").
export const textoDoStatus = (status, oQue = 'Registro', feminino = false) => (status === 'salvo'
  ? `✓ ${oQue} ${feminino ? 'salva' : 'salvo'} no banco`
  : `⏳ ${oQue} pendente: sem conexão. Vai ser enviado sozinho quando o sinal voltar.`);
