-- 0010 (dez/2026): análise da IA (SWOT do dia) guardada no banco para os gestores verem no link deles.
-- Uma linha por consultor (a última análise). Aditiva: não apaga nem altera dados.

create table if not exists public.analises_ia (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  dia date not null,
  texto text not null check (length(texto) <= 8000),
  gerada_em timestamptz not null default now()
);
alter table public.analises_ia enable row level security;
drop policy if exists "analises_ia: ler" on public.analises_ia;
drop policy if exists "analises_ia: criar" on public.analises_ia;
drop policy if exists "analises_ia: alterar" on public.analises_ia;
create policy "analises_ia: ler" on public.analises_ia for select to authenticated using (user_id = (select auth.uid()));
create policy "analises_ia: criar" on public.analises_ia for insert to authenticated with check (user_id = (select auth.uid()));
create policy "analises_ia: alterar" on public.analises_ia for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, update on public.analises_ia to authenticated;

create or replace function public.painel_gestor(token text, inicio date, fim date)
returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg public.config_new;
  uid uuid;
begin
  if token is null or length(token) < 24 or inicio is null or fim is null or fim < inicio or fim - inicio > 400 then
    return null;
  end if;
  select * into cfg from public.config_new c where c.gestor_token = token;
  if not found then return null; end if;
  uid := cfg.user_id;
  return jsonb_build_object(
    'consultor', coalesce(cfg.nome_consultor, 'Consultor'),
    'metas', cfg.metas,
    'blocos', cfg.blocos,
    'periodo', jsonb_build_object('inicio', inicio, 'fim', fim),
    'analise', (select jsonb_build_object('texto', a.texto, 'dia', a.dia, 'gerada_em', a.gerada_em)
                from public.analises_ia a where a.user_id = uid),
    'negociacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id,
        'titulo', case when n.empresa_id is not null then n.titulo
                       else coalesce(split_part((select p.nome from public.pessoas p where p.id = n.pessoa_ids[1]), ' ', 1), 'Cliente') end,
        'cidade', (select e.cidade from public.empresas e where e.id = n.empresa_id),
        'contexto', n.contexto, 'origem', n.origem, 'etapa', n.etapa, 'status', n.status, 'motivo_perda', n.motivo_perda,
        'mes', n.mes, 'criado_em', n.criado_em, 'encerrada_em', n.encerrada_em,
        'veiculos', (select coalesce(jsonb_agg(jsonb_build_object('descricao', v->>'descricao', 'qtd', v->'qtd', 'tipo', v->>'tipo', 'adesao', v->'adesao')), '[]'::jsonb)
                     from jsonb_array_elements(n.veiculos) v),
        'cotacao', (select jsonb_build_object('plano', c->>'plano', 'mensalidade', c->'mensalidade', 'filiacao', c->'filiacao')
                    from jsonb_array_elements(n.cotacoes) c order by c->>'criada_em' desc nulls last limit 1),
        'valor_mensal', n.valor_mensal,
        'proximo_tipo', n.proximo_tipo, 'proximo_data', n.proximo_data, 'proximo_hora', n.proximo_hora,
        'apoio', n.apoio))
      from public.negociacoes n
      where n.user_id = uid
        and (n.mes between date_trunc('month', inicio)::date and fim
             or exists (select 1 from public.interacoes i where i.negociacao_id = n.id
                        and (i.data at time zone 'America/Sao_Paulo')::date between inicio and fim)
             or n.apoio is not null and n.status = 'aberta')), '[]'::jsonb),
    'interacoes', coalesce((
      select jsonb_agg(jsonb_build_object('negociacao_id', i.negociacao_id, 'data', i.data, 'tipo', i.tipo, 'etapa', i.etapa,
        'resultado', i.resultado, 'anotacao', i.anotacao) order by i.data)
      from public.interacoes i
      where i.user_id = uid and not i.privada
        and (i.data at time zone 'America/Sao_Paulo')::date between inicio and fim), '[]'::jsonb),
    'historico', coalesce((
      -- últimas 8 semanas de atividade (para a comparação com a média)
      select jsonb_agg(jsonb_build_object('data', i.data, 'etapa', i.etapa, 'resultado', i.resultado))
      from public.interacoes i
      where i.user_id = uid and i.data >= (fim - 56)::timestamp), '[]'::jsonb),
    'diario', coalesce((
      select jsonb_agg(jsonb_build_object('data', d.data, 'tipo', d.tipo, 'valor', d.valor, 'cidade', d.cidade,
        'descricao', d.descricao, 'acao', (select a.cidade from public.acoes a where a.id = d.acao_id)) order by d.data, d.criado_em)
      from public.diario d
      where d.user_id = uid and not d.privada and d.data between inicio and fim), '[]'::jsonb),
    'acoes', coalesce((
      select jsonb_agg(jsonb_build_object('id', a.id, 'cidade', a.cidade, 'endereco', a.endereco, 'criado_em', a.criado_em))
      from public.acoes a
      where a.user_id = uid and (a.criado_em at time zone 'America/Sao_Paulo')::date between inicio - 31 and fim), '[]'::jsonb)
  );
end $$;
revoke all on function public.painel_gestor(text, date, date) from public;
grant execute on function public.painel_gestor(text, date, date) to anon, authenticated;
