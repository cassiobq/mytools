-- 0005: CRM novo (/new). Tudo aditivo: as tabelas da versão atual (leads, contatos, config, acoes) não mudam.
-- O card é a NEGOCIAÇÃO (com pessoas e, se houver, empresa). Funil único: captação → abordagem → diagnóstico →
-- cotação → vistoria → venda. O card "para" na etapa mais longe que alcançou; termina como ganha ou perdida.
-- Regras de sempre: id gerado no app (reenvio não duplica), RLS só o dono, nada é apagado pela API.
begin;

create extension if not exists pgcrypto;

-- Empresas: o "retrato" (situação: frota, proteção atual, vencimento) fica aqui e vale para qualquer negociação.
create table if not exists public.empresas (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  nome text not null check (length(trim(nome)) > 0),
  cidade text,
  cnpj text,
  situacao jsonb not null default '{}'::jsonb,   -- {veiculos, segurados, seguradora, nota, vencimento, sem_seguro_motivo}
  observacao text,
  legado_lead_id uuid unique
);

create table if not exists public.pessoas (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  nome text not null check (length(trim(nome)) > 0),
  whatsapp text,
  empresa_id uuid references public.empresas (id),
  papel text,                                     -- dono, sócio, funcionário, esposa...
  observacao text,
  legado_lead_id uuid unique
);

create table if not exists public.negociacoes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  titulo text not null check (length(trim(titulo)) > 0),
  empresa_id uuid references public.empresas (id),
  pessoa_ids uuid[] not null default '{}',
  contexto text not null default 'PF' check (contexto in ('PF', 'PJ', 'PF+PJ')),
  origem text not null default 'pap' check (origem in ('pap', 'indicacao', 'instagram', 'anuncio', 'retomada', 'outro')),
  indicado_por text,
  acao_id uuid references public.acoes (id),
  veio_de uuid references public.negociacoes (id),        -- ex.: funcionário conhecido na visita à empresa
  retomada_de uuid references public.negociacoes (id),    -- negociação perdida que esta retoma
  resumo_anterior text,
  etapa text not null default 'captacao'
    check (etapa in ('captacao', 'abordagem', 'diagnostico', 'cotacao', 'vistoria', 'venda')),
  status text not null default 'aberta' check (status in ('aberta', 'ganha', 'perdida')),
  motivo_perda text,
  mes date not null check (extract(day from mes) = 1),    -- quadro do mês em que o card está
  veiculos jsonb not null default '[]'::jsonb,            -- [{id, descricao, qtd, tipo: empresa|pessoal, placa}]
  cotacoes jsonb not null default '[]'::jsonb,            -- [{url, pdf_url, plano, mensalidade, filiacao, cota, fipe, veiculo, criada_em, validade}]
  valor_mensal numeric(10, 2) check (valor_mensal is null or valor_mensal >= 0),
  proximo_tipo text check (proximo_tipo in ('pap', 'visita', 'retorno_presencial', 'visita_casa', 'reuniao', 'video',
    'ligacao', 'whatsapp', 'cotacao', 'outro')),
  proximo_data date,
  proximo_hora time,                                      -- com hora = compromisso (vai para o Google Agenda)
  apoio text,                                             -- pedido de apoio ao gestor (null = sem pedido)
  encerrada_em timestamptz,
  legado_lead_id uuid unique
);
create index if not exists negociacoes_user_mes_idx on public.negociacoes (user_id, mes);
create index if not exists negociacoes_user_proximo_idx on public.negociacoes (user_id, proximo_data) where status = 'aberta';

-- Cada contato/conversa: até onde chegou e a anotação (áudio transcrito).
create table if not exists public.interacoes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  negociacao_id uuid not null references public.negociacoes (id),
  data timestamptz not null default now(),
  tipo text check (tipo in ('pap', 'visita', 'retorno_presencial', 'visita_casa', 'reuniao', 'video', 'ligacao',
    'whatsapp', 'cotacao', 'outro')),
  etapa text check (etapa in ('captacao', 'abordagem', 'diagnostico', 'cotacao', 'vistoria', 'venda')),
  resultado text check (resultado in ('criada', 'avancou', 'sem_avanco', 'ganha', 'perdida', 'adiada', 'apoio')),
  anotacao text,
  privada boolean not null default false,
  legado_contato_id uuid unique
);
create index if not exists interacoes_neg_idx on public.interacoes (negociacao_id);
create index if not exists interacoes_user_data_idx on public.interacoes (user_id, data);

-- Diário de bordo: despesas de acompanhamento e atividades que não são venda.
create table if not exists public.diario (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now(),
  data date not null,
  tipo text not null check (tipo in ('combustivel', 'pedagio', 'alimentacao', 'hospedagem', 'outra_despesa', 'atividade')),
  valor numeric(10, 2) check (valor is null or valor >= 0),
  cidade text,
  descricao text,
  acao_id uuid references public.acoes (id),
  privada boolean not null default false
);
create index if not exists diario_user_data_idx on public.diario (user_id, data);

-- Configuração do CRM novo (uma linha por usuário; id = usuário).
create table if not exists public.config_new (
  id uuid primary key references auth.users (id),
  user_id uuid not null default auth.uid() references auth.users (id),
  atualizado_em timestamptz not null default now(),
  nome_consultor text,
  blocos jsonb not null default
    '{"dias": [1, 2, 3, 4, 5], "presencial": ["09:00", "12:00"], "escritorio": ["14:00", "17:00"], "limite": 8}'::jsonb,
  metas jsonb not null default '{"vendas": null, "veiculos": null, "captacoes": null, "abordagens": null}'::jsonb,
  dias_esfriando integer not null default 7 check (dias_esfriando between 1 and 90),
  gestor_token text unique check (gestor_token is null or length(gestor_token) >= 24),
  check (id = user_id)
);

-- Inscrições de notificação push (um aparelho/navegador por linha).
create table if not exists public.push_inscricoes (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id),
  criado_em timestamptz not null default now(),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  ativa boolean not null default true
);

-- Segredos internos (chaves VAPID, senha do agendador). RLS sem política: só o service role lê.
create table if not exists public.segredos_internos (
  nome text primary key,
  valor text not null,
  criado_em timestamptz not null default now()
);

-- atualizado_em automático
drop trigger if exists empresas_atualizado_em on public.empresas;
create trigger empresas_atualizado_em before update on public.empresas for each row execute function public.tocar_atualizado_em();
drop trigger if exists pessoas_atualizado_em on public.pessoas;
create trigger pessoas_atualizado_em before update on public.pessoas for each row execute function public.tocar_atualizado_em();
drop trigger if exists negociacoes_atualizado_em on public.negociacoes;
create trigger negociacoes_atualizado_em before update on public.negociacoes for each row execute function public.tocar_atualizado_em();
drop trigger if exists config_new_atualizado_em on public.config_new;
create trigger config_new_atualizado_em before update on public.config_new for each row execute function public.tocar_atualizado_em();

-- Referências só para registros do mesmo usuário.
create or replace function public.conferir_dono_new() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_table_name = 'negociacoes' then
    if new.empresa_id is not null and not exists (select 1 from public.empresas x where x.id = new.empresa_id and x.user_id = new.user_id)
      or new.acao_id is not null and not exists (select 1 from public.acoes x where x.id = new.acao_id and x.user_id = new.user_id)
      or new.veio_de is not null and not exists (select 1 from public.negociacoes x where x.id = new.veio_de and x.user_id = new.user_id)
      or new.retomada_de is not null and not exists (select 1 from public.negociacoes x where x.id = new.retomada_de and x.user_id = new.user_id)
      or exists (select 1 from unnest(new.pessoa_ids) p where not exists (select 1 from public.pessoas x where x.id = p and x.user_id = new.user_id)) then
      raise exception 'referência a registro de outro usuário';
    end if;
  elsif tg_table_name = 'pessoas' then
    if new.empresa_id is not null and not exists (select 1 from public.empresas x where x.id = new.empresa_id and x.user_id = new.user_id) then
      raise exception 'referência a registro de outro usuário';
    end if;
  elsif tg_table_name = 'diario' then
    if new.acao_id is not null and not exists (select 1 from public.acoes x where x.id = new.acao_id and x.user_id = new.user_id) then
      raise exception 'referência a registro de outro usuário';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists negociacoes_dono on public.negociacoes;
create trigger negociacoes_dono before insert or update on public.negociacoes for each row execute function public.conferir_dono_new();
drop trigger if exists pessoas_dono on public.pessoas;
create trigger pessoas_dono before insert or update on public.pessoas for each row execute function public.conferir_dono_new();
drop trigger if exists diario_dono on public.diario;
create trigger diario_dono before insert or update on public.diario for each row execute function public.conferir_dono_new();

-- RLS: só o dono lê, cria e altera. Ninguém apaga pela API.
alter table public.empresas enable row level security;
alter table public.pessoas enable row level security;
alter table public.negociacoes enable row level security;
alter table public.interacoes enable row level security;
alter table public.diario enable row level security;
alter table public.config_new enable row level security;
alter table public.push_inscricoes enable row level security;
alter table public.segredos_internos enable row level security;

do $$
declare t text;
begin
  foreach t in array array['empresas', 'pessoas', 'negociacoes', 'diario', 'push_inscricoes'] loop
    execute format('drop policy if exists "%1$s: ler" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: criar" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: alterar" on public.%1$I', t);
    execute format('create policy "%1$s: ler" on public.%1$I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: criar" on public.%1$I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "%1$s: alterar" on public.%1$I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

drop policy if exists "interacoes: ler" on public.interacoes;
drop policy if exists "interacoes: criar" on public.interacoes;
drop policy if exists "interacoes: alterar" on public.interacoes;
create policy "interacoes: ler" on public.interacoes for select to authenticated using (user_id = (select auth.uid()));
create policy "interacoes: criar" on public.interacoes for insert to authenticated
  with check (user_id = (select auth.uid())
    and exists (select 1 from public.negociacoes n where n.id = negociacao_id and n.user_id = (select auth.uid())));
create policy "interacoes: alterar" on public.interacoes for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "config_new: ler" on public.config_new;
drop policy if exists "config_new: criar" on public.config_new;
drop policy if exists "config_new: alterar" on public.config_new;
create policy "config_new: ler" on public.config_new for select to authenticated using (user_id = (select auth.uid()));
create policy "config_new: criar" on public.config_new for insert to authenticated
  with check (user_id = (select auth.uid()) and id = (select auth.uid()));
create policy "config_new: alterar" on public.config_new for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and id = (select auth.uid()));

revoke all on public.empresas, public.pessoas, public.negociacoes, public.interacoes, public.diario,
  public.config_new, public.push_inscricoes, public.segredos_internos from anon;
revoke delete, truncate on public.empresas, public.pessoas, public.negociacoes, public.interacoes, public.diario,
  public.config_new, public.push_inscricoes from authenticated;
revoke all on public.segredos_internos from authenticated;

-- ---------------------------------------------------------------------------------------------------------------
-- Painel do gestor: link público com token (somente leitura, sem telefone, placa nem nada marcado como "só para mim").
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
    'negociacoes', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', n.id,
        'titulo', case when n.empresa_id is not null then n.titulo
                       else coalesce(split_part((select p.nome from public.pessoas p where p.id = n.pessoa_ids[1]), ' ', 1), 'Cliente') end,
        'cidade', (select e.cidade from public.empresas e where e.id = n.empresa_id),
        'contexto', n.contexto, 'origem', n.origem, 'etapa', n.etapa, 'status', n.status, 'motivo_perda', n.motivo_perda,
        'mes', n.mes, 'criado_em', n.criado_em, 'encerrada_em', n.encerrada_em,
        'veiculos', (select coalesce(jsonb_agg(jsonb_build_object('descricao', v->>'descricao', 'qtd', v->'qtd', 'tipo', v->>'tipo')), '[]'::jsonb)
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

-- ---------------------------------------------------------------------------------------------------------------
-- Importação dos dados da versão atual (leads/contatos) para o modelo novo. Idempotente: pode rodar de novo no dia
-- da virada (só traz o que ainda não veio; o que já veio não é alterado). Roda com o login de quem chama.
create or replace function public.importar_legado()
returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n_emp int; n_pes int; n_neg int; n_int int;
begin
  if uid is null then raise exception 'precisa estar logado'; end if;

  insert into public.empresas (id, user_id, criado_em, nome, cidade, cnpj, situacao, observacao, legado_lead_id)
  select gen_random_uuid(), uid, l.criado_em, l.empresa, l.cidade, l.cnpj,
    jsonb_strip_nulls(jsonb_build_object('veiculos', l.n_veiculos, 'veiculos_mais', l.veiculos_mais, 'segurados', l.n_segurados,
      'seguradora', l.seguradora, 'nota', l.nota_seguro, 'vencimento', l.vencimento_seguro,
      'sem_seguro_motivo', l.motivo_sem_seguro, 'fora_do_perfil', case when l.bandeira then coalesce(l.motivo_bandeira, 'sim') end)),
    l.observacao, l.id
  from public.leads l
  where l.user_id = uid and l.lead_pai_id is null
    and not exists (select 1 from public.empresas e where e.legado_lead_id = l.id);
  get diagnostics n_emp = row_count;

  insert into public.pessoas (id, user_id, criado_em, nome, whatsapp, empresa_id, papel, legado_lead_id)
  select gen_random_uuid(), uid, l.criado_em, l.decisor_nome, l.decisor_whatsapp,
    (select e.id from public.empresas e where e.legado_lead_id = coalesce(l.lead_pai_id, l.id)), 'decisor', l.id
  from public.leads l
  where l.user_id = uid and l.lead_pai_id is null and length(trim(coalesce(l.decisor_nome, ''))) > 0
    and not exists (select 1 from public.pessoas p where p.legado_lead_id = l.id);
  get diagnostics n_pes = row_count;

  insert into public.negociacoes (id, user_id, criado_em, titulo, empresa_id, pessoa_ids, contexto, origem, indicado_por, acao_id,
    etapa, status, motivo_perda, mes, veiculos, proximo_tipo, proximo_data, proximo_hora, encerrada_em, legado_lead_id)
  select gen_random_uuid(), uid, l.criado_em,
    l.empresa || case when l.lead_pai_id is not null then ' (veículos segurados)' else '' end,
    (select e.id from public.empresas e where e.legado_lead_id = coalesce(l.lead_pai_id, l.id)),
    coalesce((select array_agg(p.id) from public.pessoas p where p.legado_lead_id = coalesce(l.lead_pai_id, l.id)), '{}'),
    'PJ',
    case l.origem when 'indicacao' then 'indicacao' else 'pap' end,
    l.indicado_por, l.acao_id,
    case
      when l.etapa = 'associado' then 'venda'
      when l.etapa = 'venda' then 'vistoria'
      when l.etapa = 'sql' then 'cotacao'
      when l.etapa = 'mql' then 'diagnostico'
      when l.etapa = 'perdido' then (select case max(case c.etapa when 'sql' then 3 when 'mql' then 2 else 1 end)
                                              when 3 then 'cotacao' when 2 then 'diagnostico' else 'abordagem' end
                                     from public.contatos c where c.lead_id = l.id)
      when l.falou_decisor then 'abordagem'
      else 'captacao' end,
    case when l.etapa = 'associado' then 'ganha' when l.etapa = 'perdido' or l.arquivado then 'perdida' else 'aberta' end,
    case when l.etapa = 'perdido' then coalesce(l.motivo_nao, 'Sem motivo') when l.arquivado then 'Arquivada' end,
    case
      when l.etapa in ('associado', 'perdido') or l.arquivado then
        date_trunc('month', coalesce((select max(c.data) from public.contatos c where c.lead_id = l.id), l.atualizado_em)
                   at time zone 'America/Sao_Paulo')::date
      else greatest(date_trunc('month', now() at time zone 'America/Sao_Paulo')::date,
                    coalesce(date_trunc('month', l.data_proximo_passo)::date, '1900-01-01'::date)) end,
    case when l.n_veiculos is not null then jsonb_build_array(jsonb_build_object('id', gen_random_uuid(),
      'descricao', case when l.lead_pai_id is not null then 'Veículos segurados' else 'Frota' end,
      'qtd', case when l.lead_pai_id is not null then coalesce(l.n_segurados, l.n_veiculos) else l.n_veiculos end, 'tipo', 'empresa'))
      else '[]'::jsonb end,
    case l.proximo_tipo when 'reuniao' then 'reuniao' when 'contrato' then 'reuniao' when 'negociacao' then 'ligacao'
      when 'vencimento' then 'ligacao' when 'retorno' then 'retorno_presencial' end,
    case when l.etapa in ('associado', 'perdido') or l.arquivado then null else l.data_proximo_passo end,
    case when l.etapa in ('associado', 'perdido') or l.arquivado then null else l.hora_proximo_passo end,
    case when l.etapa in ('associado', 'perdido') or l.arquivado then coalesce((select max(c.data) from public.contatos c where c.lead_id = l.id), l.atualizado_em) end,
    l.id
  from public.leads l
  where l.user_id = uid
    and not exists (select 1 from public.negociacoes n where n.legado_lead_id = l.id);
  get diagnostics n_neg = row_count;

  insert into public.interacoes (id, user_id, negociacao_id, data, tipo, etapa, resultado, anotacao, legado_contato_id)
  select gen_random_uuid(), uid, n.id, c.data,
    case when c.evento = 'abordagem' then 'pap' when c.evento in ('mql', 'no_show') then 'reuniao' else 'outro' end,
    case c.evento when 'abordagem' then case when c.decisor then 'abordagem' else 'captacao' end
      when 'mql' then 'diagnostico' when 'sql' then 'cotacao' when 'venda' then 'vistoria' when 'associado' then 'venda' end,
    case c.evento when 'perda' then 'perdida' when 'associado' then 'ganha' when 'abordagem' then 'criada'
      when 'reativacao' then 'adiada' when 'retorno' then 'sem_avanco' when 'no_show' then 'sem_avanco'
      when 'relacionamento' then 'sem_avanco' else 'avancou' end,
    nullif(concat_ws(' · ', nullif(c.motivo, ''), nullif(c.observacao, '')), ''),
    c.id
  from public.contatos c
  join public.negociacoes n on n.legado_lead_id = c.lead_id and n.user_id = uid
  where c.user_id = uid
    and not exists (select 1 from public.interacoes i where i.legado_contato_id = c.id);
  get diagnostics n_int = row_count;

  insert into public.config_new (id, user_id, metas)
  select uid, uid, jsonb_build_object('vendas', coalesce(c.metas->'associados', c.metas->'vendas'), 'veiculos', null,
    'captacoes', c.metas->'leads', 'abordagens', null)
  from public.config c where c.id = uid
  on conflict (id) do nothing;

  return jsonb_build_object('empresas', n_emp, 'pessoas', n_pes, 'negociacoes', n_neg, 'interacoes', n_int);
end $$;
revoke all on function public.importar_legado() from public, anon;
grant execute on function public.importar_legado() to authenticated;

commit;
