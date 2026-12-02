'use client';
// Escolhe a versão: /new é o CRM novo (moldura própria); o resto continua exatamente como a versão atual.
import { usePathname } from 'next/navigation';
import AppProvider from './AppProvider.js';
import { Shell } from './ui.js';

export default function Raiz({ children }) {
  const caminho = usePathname() || '/';
  if (caminho === '/new' || caminho.startsWith('/new/')) return children;
  return <AppProvider><Shell>{children}</Shell></AppProvider>;
}
