// Números digitados (aceita vírgula ou ponto) e a correção feita ao sair do campo: vazio → mínimo (ou nulo nos campos
// opcionais), acima do máximo → máximo, abaixo do mínimo → mínimo.
export const lerNumero = (txt) => {
  const s = String(txt ?? '').trim().replace(/\s/g, '');
  if (!s) return null;
  // "1.234,56" → 1234.56; "12,5" → 12.5; "12.5" → 12.5
  const norm = s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s;
  const n = Number(norm);
  return Number.isFinite(n) ? n : null;
};

export function corrigirNumero(txt, { min = null, max = null, decimal = false, vazio = 'min' } = {}) {
  let n = lerNumero(txt);
  if (n == null) return vazio === 'nulo' ? null : (min ?? 0);
  if (min != null && n < min) n = min;
  if (max != null && n > max) n = max;
  return decimal ? Math.round(n * 100) / 100 : Math.round(n);
}

