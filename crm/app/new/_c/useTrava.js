'use client';
// Trava contra toque duplo: enquanto a ação está rodando, novos toques são ignorados.
// `trava.ocupado` fica true durante a ação, para o botão ficar apagado e mostrar "Salvando…".
import { useRef, useState } from 'react';

export function useTrava() {
  const rodando = useRef(false);
  const [ocupado, setOcupado] = useState(false);
  const trava = (fn) => async (...args) => {
    if (rodando.current) return undefined;
    rodando.current = true;
    setOcupado(true);
    try {
      return await fn(...args);
    } finally {
      rodando.current = false;
      setOcupado(false);
    }
  };
  trava.ocupado = ocupado;
  return trava;
}
