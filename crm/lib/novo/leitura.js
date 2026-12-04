// "Leitura do gestor" (dez/2026): material para a IA ler o período como um gestor que abriu negociação por negociação.
// Vai ANÔNIMO: cada negociação vira "Lead N"; nomes de pessoas e empresas, telefones, e-mails, placas e documentos são
// trocados nas anotações. Anotações "só para mim" não vão. As contas por canal/tipo de cliente vão prontas, para a IA
// não errar números ao comparar perfis.
import { ETAPAS, rotuloEtapa, rotuloOrigem, totalVeiculos } from './funil.js';
import { chegadas } from './dashboard.js';
import { isoDoInstante } from './tempo.js';

const LIMITE_LEADS = 100;
const LIMITE_HIST = 6;
const LIMITE_NOTA = 300;
export const LIMITE_MATERIAL = 100000; // caracteres do JSON enviado

const escapar = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Tira dados pessoais de um texto: nomes conhecidos (→ rótulo), telefones, e-mails, placas e CPF/CNPJ.
export function anonimizar(texto, nomes = []) {
  // Primeiro os padrões (o e-mail pode conter o nome), depois os nomes conhecidos.
  let t = String(texto || '')
    .replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[e-mail]')
    .replace(/\b\d{2,3}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b|\b\d{3}\.\d{3}\.\d{3}-\d{2}\b/g, '[documento]')
    .replace(/\(?\b\d{2}\)?[\s.-]?9?\d{4}[\s.-]?\d{4}\b/g, '[telefone]')
    .replace(/\b[A-Z]{3}-?\d[A-Z0-9]\d{2}\b/gi, '[placa]');
  for (const [nome, rotulo] of nomes) {
    if (!nome || nome.length < 3) continue;
    t = t.replace(new RegExp(`(^|[^\\p{L}])${escapar(nome)}(?=$|[^\\p{L}])`, 'giu'), `$1${rotulo}`);
  }
  return t;
}

// Nomes a esconder de uma negociação. Pessoas: nome completo e cada parte (3+ letras). Empresas: só o nome inteiro
// (as partes, como "Supermercado" ou "Transportes", dizem o ramo e ajudam a leitura).
function nomesDe(n, empresa, pessoas) {
  const xs = new Set();
  const inteiro = (s) => { const v = String(s || '').trim(); if (v) xs.add(v); };
  const pessoa = (s) => { inteiro(s); for (const p of String(s || '').trim().split(/\s+/)) if (p.length >= 3) xs.add(p); };
  if (n.empresa_id) inteiro(n.titulo); else pessoa(n.titulo);
  inteiro(empresa?.nome);
  for (const p of pessoas) pessoa(p?.nome);
  // Maiores primeiro (o nome completo antes das partes).
  return [...xs].sort((a, b) => b.length - a.length);
}

// Contas por perfil (tipo de cliente × canal): quantos entraram no período e até onde chegaram (até o fim do período).
export function porPerfil(negs, interacoes, ini, fim, ch = chegadas(negs, interacoes)) {
  const m = new Map();
  for (const n of negs) {
    const d = n.criado_em ? isoDoInstante(n.criado_em) : null;
    if (!d || d < ini || d > fim || n.origem === 'retomada') continue;
    const k = `${n.contexto || 'PF'} · ${rotuloOrigem(n.origem || 'outro')}`;
    const x = m.get(k) || { perfil: k, entraram: 0, abordagem: 0, diagnostico: 0, cotacao: 0, vistoria: 0, vendas: 0, placas_vendidas: 0, perdidas: 0 };
    x.entraram++;
    const c = ch.get(n.id) || {};
    for (const e of ['abordagem', 'diagnostico', 'cotacao', 'vistoria']) if (c[e] && c[e] <= fim) x[e]++;
    if (n.status === 'ganha') { x.vendas++; x.placas_vendidas += totalVeiculos(n); }
    if (n.status === 'perdida') x.perdidas++;
    m.set(k, x);
  }
  return [...m.values()].sort((a, b) => b.entraram - a.entraram);
}

// Material completo para a IA. `pessoasPorId`/`empresasPorId` são Maps (só no aparelho do consultor).
export function materialLeitura({ negs, interacoes, pessoasPorId = new Map(), empresasPorId = new Map(), ini, fim }) {
  const dentro = (ts) => { if (!ts) return false; const x = isoDoInstante(ts); return x >= ini && x <= fim; };
  const publicas = interacoes.filter((i) => !i.privada);
  const porNeg = new Map();
  for (const i of publicas) { if (!porNeg.has(i.negociacao_id)) porNeg.set(i.negociacao_id, []); porNeg.get(i.negociacao_id).push(i); }
  const ultima = (n) => (porNeg.get(n.id) || []).reduce((u, i) => (String(i.data) > u ? String(i.data) : u), String(n.criado_em || ''));
  const doPeriodo = negs
    .filter((n) => dentro(n.criado_em) || (porNeg.get(n.id) || []).some((i) => dentro(i.data)))
    .sort((a, b) => ultima(b).localeCompare(ultima(a)))
    .slice(0, LIMITE_LEADS);
  const ch = chegadas(negs, interacoes);
  // Rótulos e nomes de todas as negociações do material (uma anotação pode citar outro lead).
  const rotulos = new Map(doPeriodo.map((n, k) => [n.id, `Lead ${k + 1}`]));
  const nomes = [];
  for (const n of doPeriodo) {
    const empresa = empresasPorId.get(n.empresa_id);
    const pessoas = (n.pessoa_ids || []).map((id) => pessoasPorId.get(id)).filter(Boolean);
    for (const nome of nomesDe(n, empresa, pessoas)) nomes.push([nome, rotulos.get(n.id)]);
  }
  nomes.sort((a, b) => b[0].length - a[0].length);
  const leads = doPeriodo.map((n) => {
    const empresa = empresasPorId.get(n.empresa_id);
    const s = empresa?.situacao || {};
    const c = ch.get(n.id) || {};
    const alcancada = [...ETAPAS].reverse().find((e) => c[e.valor] && c[e.valor] <= fim)?.valor || n.etapa;
    const hist = (porNeg.get(n.id) || [])
      .filter((i) => isoDoInstante(i.data) <= fim)
      .sort((a, b) => String(a.data).localeCompare(String(b.data)))
      .slice(-LIMITE_HIST)
      .map((i) => ({ dia: isoDoInstante(i.data), etapa: rotuloEtapa(i.etapa), resultado: i.resultado,
        anotacao: i.anotacao ? anonimizar(i.anotacao, nomes).slice(0, LIMITE_NOTA) : undefined }));
    return {
      lead: rotulos.get(n.id),
      cliente: n.contexto || 'PF', canal: rotuloOrigem(n.origem || 'outro'),
      entrou: n.criado_em ? isoDoInstante(n.criado_em) : null,
      chegou_ate: rotuloEtapa(alcancada),
      situacao: n.status === 'ganha' ? 'venda' : n.status === 'perdida' ? `perdida (${n.motivo_perda || 'sem motivo'})` : 'em aberto',
      veiculos: (n.veiculos || []).map((v) => ({ uso: v.tipo === 'empresa' ? 'trabalho' : 'pessoal', qtd: Number(v.qtd) > 0 ? Number(v.qtd) : 1,
        modelo: v.descricao ? anonimizar(v.descricao, nomes).slice(0, 40) : undefined })),
      protecao_atual: empresa && (s.veiculos != null || s.segurados != null || s.seguradora || s.vencimento)
        ? { veiculos_da_empresa: s.veiculos ?? null, com_seguro_ou_protecao: s.segurados ?? null, seguradora: s.seguradora || null, vencimento: s.vencimento || null }
        : undefined,
      historico: hist,
    };
  });
  const material = { periodo: { de: ini, ate: fim }, total_de_negociacoes: leads.length, por_perfil: porPerfil(negs, interacoes, ini, fim, ch), negociacoes: leads };
  // Cabe no limite: corta as negociações mais antigas se passar.
  while (JSON.stringify(material).length > LIMITE_MATERIAL && material.negociacoes.length > 1) material.negociacoes.pop();
  material.total_de_negociacoes = material.negociacoes.length;
  return material;
}
