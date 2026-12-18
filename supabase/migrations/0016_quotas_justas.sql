create or replace function public.polenca_teto_linhas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  total bigint;
  limite bigint;
begin
  limite := case tg_table_name
    when 'habit_logs' then 30000
    when 'water_logs' then 30000
    when 'transactions' then 30000
    when 'focus_logs' then 20000
    when 'tasks' then 20000
    when 'notes' then 10000
    when 'checkins' then 10000
    when 'events' then 10000
    else 5000
  end;
  perform pg_advisory_xact_lock(
    hashtextextended(new.user_id::text || ':' || tg_table_name, 0)
  );
  execute format(
    'select count(*) from public.%I where user_id = $1', tg_table_name
  ) into total using new.user_id;
  if total >= limite then
    raise exception 'limite de registros da conta atingido'
      using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function public.polenca_teto_linhas() from public, anon, authenticated;

do $$
declare
  r record;
  limite int;
begin
  for r in
    select table_name, column_name, data_type
      from information_schema.columns
     where table_schema = 'public'
       and data_type in ('text', 'jsonb')
       and table_name <> 'push_subscriptions'
  loop
    limite := case
      when r.column_name in ('body', 'diary', 'notes', 'note') then 50000
      when r.data_type = 'jsonb' then 20000
      else 5000
    end;
    execute format(
      'alter table public.%I drop constraint if exists %I',
      r.table_name, 'teto_' || r.table_name || '_' || r.column_name
    );
    execute format(
      'alter table public.%I add constraint %I check (%I is null or char_length(%I::text) <= %s) not valid',
      r.table_name,
      'teto_' || r.table_name || '_' || r.column_name,
      r.column_name, r.column_name, limite
    );
  end loop;
end $$;

update storage.buckets
   set public = false,
       file_size_limit = 52428800,
       allowed_mime_types = array['application/gzip', 'text/plain']
 where id = 'polenca-backups';
