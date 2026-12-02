'use client';
// Campo de número com digitação livre: enquanto digita, nada é bloqueado nem corrigido. Ao sair do campo, corrige:
// vazio → mínimo (ou fica vazio, nos campos opcionais), acima do máximo → máximo, abaixo do mínimo → mínimo.
// Aceita vírgula ou ponto. Durante a digitação, valores já válidos são repassados na hora (prévias ao vivo).
import { useLayoutEffect, useRef, useState } from 'react';
import { lerNumero, corrigirNumero } from '../lib/numero.js';

const mostrar = (v, decimal) => (v == null || v === '' || Number.isNaN(Number(v)) ? '' : decimal ? String(v).replace('.', ',') : String(v));

export default function CampoNumero({ valor, onChange, min = null, max = null, decimal = false, vazio = 'min', ...resto }) {
  const [texto, setTexto] = useState(mostrar(valor, decimal));
  const focado = useRef(false);
  useLayoutEffect(() => { if (!focado.current) setTexto(mostrar(valor, decimal)); }, [valor, decimal]);
  return (
    <input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      {...resto}
      value={texto}
      onFocus={(e) => { focado.current = true; resto.onFocus?.(e); }}
      onChange={(e) => {
        setTexto(e.target.value);
        const n = lerNumero(e.target.value);
        if (n != null && (min == null || n >= min) && (max == null || n <= max)) onChange(decimal ? n : Math.round(n));
      }}
      onBlur={(e) => {
        focado.current = false;
        const n = corrigirNumero(texto, { min, max, decimal, vazio });
        setTexto(mostrar(n, decimal));
        onChange(n);
        resto.onBlur?.(e);
      }}
    />
  );
}
