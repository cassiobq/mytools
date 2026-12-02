// Envio da fila do CRM novo ao Supabase, em ordem (upsert pelo id gerado no app: reenviar nunca duplica).
import * as local from './local.js';

let rodando = null;
export function sincronizar(supabase) {
  if (!rodando) rodando = executar(supabase).finally(() => { rodando = null; });
  return rodando;
}

async function executar(supabase) {
  const fila = (await local.todos('fila')).sort((a, b) => a.seq - b.seq);
  let enviados = 0;
  for (const op of fila) {
    let erro;
    try {
      ({ error: erro } = await supabase.from(op.tabela).upsert(op.linha, { onConflict: 'id' }));
    } catch (e) {
      erro = e;
    }
    if (erro) {
      await local.gravar('fila', { ...op, erro: String(erro.message || erro), tentativas: (op.tentativas || 0) + 1 });
      return { enviados, restantes: fila.length - enviados, erro: String(erro.message || erro) };
    }
    await local.apagar('fila', op.seq);
    enviados++;
  }
  return { enviados, restantes: 0, erro: null };
}
