-- 0006: agendador das notificações push do CRM novo (pg_cron + pg_net chamam a Edge Function "notificar").
-- 8h30 e 17h de Brasília (UTC-3) = 11h30 e 20h UTC, de segunda a sexta. A senha do agendador é gerada aqui,
-- fica em segredos_internos (sem acesso pela API) e vai no cabeçalho x-cron.
create extension if not exists pg_cron;
create extension if not exists pg_net;

insert into public.segredos_internos (nome, valor)
values ('cron', encode(extensions.gen_random_bytes(24), 'hex'))
on conflict (nome) do nothing;

create or replace function public.disparar_notificacoes(momento text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := 'https://oqxzggcmjqgrdfddgjwd.supabase.co/functions/v1/notificar',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select valor from public.segredos_internos where nome = 'cron')),
    body := jsonb_build_object('momento', momento),
    timeout_milliseconds := 30000);
end $$;
revoke all on function public.disparar_notificacoes(text) from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname in ('crm-notificar-manha', 'crm-notificar-tarde');
select cron.schedule('crm-notificar-manha', '30 11 * * 1-5', $$select public.disparar_notificacoes('manha')$$);
select cron.schedule('crm-notificar-tarde', '0 20 * * 1-5', $$select public.disparar_notificacoes('tarde')$$);
