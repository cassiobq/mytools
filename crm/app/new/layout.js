import ProviderNovo from './_c/Provider.js';
import ShellNovo from './_c/Shell.js';
import './ios.css';

export const metadata = {
  title: 'CRM · versão nova',
  description: 'Negociações, agenda e painel',
  manifest: '/new-manifest.webmanifest',
  appleWebApp: { capable: true, title: 'CRM novo', statusBarStyle: 'default' },
  icons: { icon: '/icone-192.png', apple: '/icone-180.png' },
};

export default function LayoutNovo({ children }) {
  return <div className="ios"><ProviderNovo><ShellNovo>{children}</ShellNovo></ProviderNovo></div>;
}
