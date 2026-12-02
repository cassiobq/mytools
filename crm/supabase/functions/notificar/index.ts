// Edge Function "notificar": notificações push no celular (Web Push), mesmo com o app fechado.
//  - POST {acao:"chave"} (logado): devolve a chave pública VAPID (gerada na primeira vez e guardada em segredos_internos).
//  - POST {acao:"teste"} (logado): manda uma notificação de teste para os aparelhos do próprio usuário.
//  - POST {momento:"manha"|"tarde"} com o cabeçalho x-cron (senha em segredos_internos 'cron'): chamado pelo pg_cron
//    às 8h30 e às 17h (Brasília) para todos os usuários com notificações ativas.
// verify_jwt: false (o agendador não tem login); a função confere login ou a senha do agendador por conta própria.
import { createClient } from 'npm:@supabase/supabase-js@2.119.0';
import webpush from 'npm:web-push@3.6.7';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (corpo: unknown, status = 200) =>
  new Response(JSON.stringify(corpo), { status, headers: { ...CORS, 'Content-Type': 'application/json; charset=utf-8' } });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });

async function chaves() {
  const { data } = await admin.from('segredos_internos').select('nome, valor').in('nome', ['vapid_publica', 'vapid_privada']);
  const m = Object.fromEntries((data || []).map((x) => [x.nome, x.valor]));
  if (m.vapid_publica && m.vapid_privada) return { publica: m.vapid_publica, privada: m.vapid_privada };
  const k = webpush.generateVAPIDKeys();
  await admin.from('segredos_internos').upsert([{ nome: 'vapid_publica', valor: k.publicKey }, { nome: 'vapid_privada', valor: k.privateKey }], { onConflict: 'nome', ignoreDuplicates: true });
  // Se outra chamada gravou antes, vale a que está no banco.
  const { data: d2 } = await admin.from('segredos_internos').select('nome, valor').in('nome', ['vapid_publica', 'vapid_privada']);
  const m2 = Object.fromEntries((d2 || []).map((x) => [x.nome, x.valor]));
  return { publica: m2.vapid_publica, privada: m2.vapid_privada };
}

const hojeBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

async function enviar(userIds: string[] | null, montar: (uid: string) => Promise<{ title: string; body: string; url: string } | null>) {
  const k = await chaves();
  webpush.setVapidDetails('mailto:crm@exemplo.invalid', k.publica, k.privada);
  let q = admin.from('push_inscricoes').select('*').eq('ativa', true);
  if (userIds) q = q.in('user_id', userIds);
  const { data: subs } = await q;
  const porUser = new Map<string, typeof subs>();
  for (const s of subs || []) { if (!porUser.has(s.user_id)) porUser.set(s.user_id, []); porUser.get(s.user_id)!.push(s); }
  let enviados = 0;
  for (const [uid, lista] of porUser) {
    const msg = await montar(uid);
    if (!msg) continue;
    for (const s of lista!) {
      try {
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(msg), { TTL: 3600 });
        enviados++;
      } catch (e) {
        const st = (e as { statusCode?: number }).statusCode;
        if (st === 404 || st === 410) await admin.from('push_inscricoes').update({ ativa: false }).eq('id', s.id); // aparelho desinscrito
      }
    }
  }
  return enviados;
}

async function atividades(uid: string) {
  const hoje = hojeBR();
  const { data } = await admin.from('negociacoes').select('proximo_data').eq('user_id', uid).eq('status', 'aberta').lte('proximo_data', hoje);
  const total = data?.length || 0;
  const atrasadas = (data || []).filter((n) => n.proximo_data < hoje).length;
  return { total, atrasadas };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ erro: 'Use POST.' }, 405);
  let corpo: { acao?: string; momento?: string } = {};
  try { corpo = await req.json(); } catch { /* vazio */ }

  const cron = req.headers.get('x-cron');
  if (cron) {
    const { data } = await admin.from('segredos_internos').select('valor').eq('nome', 'cron').maybeSingle();
    if (!data?.valor || data.valor !== cron) return json({ erro: 'não autorizado' }, 401);
    const manha = corpo.momento !== 'tarde';
    const n = await enviar(null, async (uid) => {
      const a = await atividades(uid);
      if (!a.total) return null;
      return manha
        ? { title: `Hoje: ${a.total} atividade${a.total > 1 ? 's' : ''}`, body: a.atrasadas ? `${a.atrasadas} atrasada${a.atrasadas > 1 ? 's' : ''}. Bom trabalho!` : 'Bom trabalho!', url: '/new/hoje/' }
        : { title: `Faltam ${a.total} atividade${a.total > 1 ? 's' : ''} para fechar o dia`, body: 'Registre os contatos ou remarque.', url: '/new/hoje/' };
    });
    return json({ enviados: n });
  }

  const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: u } = await sb.auth.getUser();
  if (!u?.user) return json({ erro: 'Faça login.' }, 401);
  if (corpo.acao === 'chave') return json({ chave: (await chaves()).publica });
  if (corpo.acao === 'teste') {
    const n = await enviar([u.user.id], async (uid) => {
      const a = await atividades(uid);
      return { title: 'Notificações ativas ✅', body: `Agora: ${a.total} atividade(s) para hoje.`, url: '/new/hoje/' };
    });
    return json({ enviados: n });
  }
  return json({ erro: 'Ação desconhecida.' }, 400);
});
