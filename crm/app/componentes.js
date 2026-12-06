'use client';
// Janela de diálogo e link do WhatsApp, usados pelo CRM.
import { useEffect } from 'react';

export function Dialogo({ titulo, onFechar, children }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onFechar(); };
    document.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, [onFechar]);
  return (
    <div className="dialogo" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => { if (e.target === e.currentTarget) onFechar(); }}>
      <div>
        <div className="cab"><h1 style={{ margin: 0 }}>{titulo}</h1><button type="button" className="fechar" onClick={onFechar} aria-label="Fechar">×</button></div>
        {children}
      </div>
    </div>
  );
}

// Link de WhatsApp (assume Brasil se vier sem o 55).
export function linkWhats(n) {
  const d = String(n || '').replace(/\D/g, '');
  if (d.length < 10) return null;
  return `https://wa.me/${d.startsWith('55') && d.length > 11 ? d : `55${d}`}`;
}
