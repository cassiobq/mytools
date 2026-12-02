-- 0007: guarda a transcrição original (bruta) do áudio quando a anotação é formalizada ou editada.
alter table public.interacoes add column if not exists anotacao_bruta text;
alter table public.interacoes add column if not exists editada_em timestamptz;
