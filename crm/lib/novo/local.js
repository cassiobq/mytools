// Armazenamento no aparelho do CRM novo (IndexedDB próprio, separado da versão atual): fila de envio e cópia dos dados.
const NOME = 'micro-crm-new';
const VERSAO = 1;
export const LOJAS = ['negociacoes', 'interacoes', 'pessoas', 'empresas', 'diario', 'config_new', 'acoes'];

let conexao;
function abrir() {
  if (!conexao) {
    conexao = new Promise((resolve, reject) => {
      const req = indexedDB.open(NOME, VERSAO);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('fila')) db.createObjectStore('fila', { keyPath: 'seq', autoIncrement: true });
        for (const l of LOJAS) if (!db.objectStoreNames.contains(l)) db.createObjectStore(l, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return conexao;
}

async function transacao(loja, modo, fn) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(loja, modo);
    const resultado = fn(tx.objectStore(loja));
    tx.oncomplete = () => resolve(resultado?.result ?? resultado);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

export const todos = (loja) => transacao(loja, 'readonly', (s) => s.getAll());
export const gravar = (loja, obj) => transacao(loja, 'readwrite', (s) => s.put(obj));
export const apagar = (loja, chave) => transacao(loja, 'readwrite', (s) => s.delete(chave));
export const substituir = (loja, objs) => transacao(loja, 'readwrite', (s) => { s.clear(); for (const o of objs) s.put(o); });

export async function enfileirar(ops) {
  const db = await abrir();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('fila', 'readwrite');
    const loja = tx.objectStore('fila');
    const seqs = [];
    for (const op of ops) { const req = loja.add({ ...op, criado: Date.now() }); req.onsuccess = () => seqs.push(req.result); }
    tx.oncomplete = () => resolve(seqs);
    tx.onerror = () => reject(tx.error);
  });
}
