create or replace function public.polenca_fk_mesmo_dono()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fk uuid;
  dono uuid;
  ok boolean;
begin
  fk := nullif(to_jsonb(new) ->> tg_argv[1], '')::uuid;
  if fk is null then
    return new;
  end if;
  dono := (to_jsonb(new) ->> 'user_id')::uuid;
  execute format(
    'select exists (select 1 from public.%I where id = $1 and user_id = $2)',
    tg_argv[0]
  ) into ok using fk, dono;
  if not ok then
    raise exception 'registro ligado nao encontrado' using errcode = '23503';
  end if;
  return new;
end;
$$;

revoke all on function public.polenca_fk_mesmo_dono() from public, anon, authenticated;

do $$
declare
  r record;
begin
  for r in
    select * from (values
      ('habit_logs',    'habit_id',      'habits'),
      ('bill_payments', 'bill_id',       'bills'),
      ('goals',         'habit_id',      'habits'),
      ('goals',         'project_id',    'projects'),
      ('focus_logs',    'task_id',       'tasks'),
      ('focus_logs',    'subject_id',    'subjects'),
      ('focus_logs',    'study_item_id', 'study_items'),
      ('bills',         'card_id',       'credit_cards'),
      ('transactions',  'card_id',       'credit_cards'),
      ('tasks',         'project_id',    'projects'),
      ('notes',         'project_id',    'projects'),
      ('notes',         'subject_id',    'subjects'),
      ('study_items',   'subject_id',    'subjects'),
      ('study_topics',  'subject_id',    'subjects'),
      ('certificates',  'subject_id',    'subjects')
    ) as t(filho, coluna, pai)
  loop
    execute format(
      'drop trigger if exists %I on public.%I',
      'fk_mesmo_dono_' || r.coluna, r.filho
    );
    execute format(
      'create trigger %I before insert or update of %I, user_id on public.%I
         for each row execute function public.polenca_fk_mesmo_dono(%L, %L)',
      'fk_mesmo_dono_' || r.coluna, r.coluna, r.filho, r.pai, r.coluna
    );
  end loop;
end $$;

create or replace function public.polenca_push_teto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if exists (select 1 from public.push_subscriptions
               where user_id = new.user_id and endpoint = new.endpoint) then
    return new;
  end if;
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text, 0)
  );
  if (select count(*) from public.push_subscriptions
        where user_id = new.user_id) >= 10 then
    raise exception 'limite de aparelhos com aviso atingido'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.polenca_push_teto() from public, anon, authenticated;

drop trigger if exists push_teto on public.push_subscriptions;
create trigger push_teto
  before insert on public.push_subscriptions
  for each row execute function public.polenca_push_teto();

do $$
begin
  if not exists (select 1 from pg_constraint
                   where conname = 'push_subscriptions_tamanhos') then
    alter table public.push_subscriptions
      add constraint push_subscriptions_tamanhos check (
        char_length(endpoint) <= 2048
        and char_length(p256dh) <= 512
        and char_length(auth) <= 512
        and (user_agent is null or char_length(user_agent) <= 500)
      );
  end if;
end $$;

revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke all on sequences from anon;
