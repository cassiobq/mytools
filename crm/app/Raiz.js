'use client';
// Moldura: o CRM fica em /new (com moldura própria, em app/new/layout.js). A página de autorização do conector do
// Claude (/oauth/consent, endereço cadastrado no Supabase Auth) usa o login e a moldura do CRM. Os endereços antigos
// só redirecionam para /new (ver Ir.js).
import { usePathname } from 'next/navigation';
import ProviderNovo from './new/_c/Provider.js';
import ShellNovo from './new/_c/Shell.js';
import './new/ios.css';

export default function Raiz({ children }) {
  const caminho = usePathname() || '/';
  if (caminho.startsWith('/oauth')) return <div className="ios"><ProviderNovo><ShellNovo>{children}</ShellNovo></ProviderNovo></div>;
  return children;
}
