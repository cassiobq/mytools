'use client';
// Trava contra toque duplo: enquanto a ação está rodando, novos toques são ignorados.
import { useRef } from 'react';

export function useTrava() {
  const rodando = useRef(false);
  return (fn) => async (...args) => {
    if (rodando.current) return undefined;
    rodando.current = true;
    try {
      return await fn(...args);
    } finally {
      rodando.current = false;
    }
  };
}
