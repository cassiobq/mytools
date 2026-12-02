// Copia lib/novo/cotacao.js para dentro da Edge Function "cotacao" (ela precisa do arquivo no próprio pacote).
// Rode depois de mudar o leitor: node scripts/copiar-lib-cotacao.mjs (o teste novo.test.mjs acusa cópia velha).
import { copyFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ORIGEM = join(raiz, 'lib/novo/cotacao.js');
export const DESTINO = join(raiz, 'supabase/functions/cotacao/cotacao.js');
if (process.argv[1] === fileURLToPath(import.meta.url)) { copyFileSync(ORIGEM, DESTINO); console.log('Copiado para supabase/functions/cotacao/cotacao.js'); }
