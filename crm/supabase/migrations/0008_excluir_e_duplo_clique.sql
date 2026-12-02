-- 0008: (1) excluir negociação de verdade (com o histórico), só pelo dono, por uma função que também solta os vínculos
-- (retomada_de / veio_de) dos outros cards; a API continua sem DELETE direto nas tabelas.
-- (2) duplo toque: um 2º card do mesmo usuário criado menos de 1 s depois de outro (pelo criado_em do aparelho) é
-- descartado em silêncio, junto com o que dependia dele (interações). Importação e retomadas não entram na regra.

create or replace function public.excluir_negociacao(p_id uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'precisa estar logado'; end if;
  if not exists (select 1 from public.negociacoes where id = p_id and user_id = uid) then return false; end if;
  update public.negociacoes set retomada_de = null where retomada_de = p_id and user_id = uid;
  update public.negociacoes set veio_de = null where veio_de = p_id and user_id = uid;
  delete from public.interacoes where negociacao_id = p_id and user_id = uid;
  delete from public.negociacoes where id = p_id and user_id = uid;
  return true;
end $$;
revoke all on function public.excluir_negociacao(uuid) from public, anon;
grant execute on function public.excluir_negociacao(uuid) to authenticated;

create or replace function public.evitar_card_duplicado() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.legado_lead_id is null and new.origem <> 'retomada' and exists (
    select 1 from public.negociacoes n
    where n.user_id = new.user_id and n.id <> new.id and n.legado_lead_id is null and n.origem <> 'retomada'
      and abs(extract(epoch from (n.criado_em - new.criado_em))) < 1) then
    return null; -- descarta o duplicado (o reenvio não trava a fila)
  end if;
  return new;
end $$;
drop trigger if exists negociacoes_duplo_clique on public.negociacoes;
create trigger negociacoes_duplo_clique before insert on public.negociacoes for each row execute function public.evitar_card_duplicado();

-- Interação de um card que não existe (foi descartado acima) também é descartada, em vez de travar a fila.
create or replace function public.interacao_sem_card() returns trigger
language plpgsql set search_path = '' as $$
begin
  if not exists (select 1 from public.negociacoes n where n.id = new.negociacao_id) then return null; end if;
  return new;
end $$;
drop trigger if exists interacoes_sem_card on public.interacoes;
create trigger interacoes_sem_card before insert on public.interacoes for each row execute function public.interacao_sem_card();
