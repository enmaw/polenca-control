do $$
begin
  if not exists (select 1 from pg_constraint
                   where conname = 'push_subscriptions_chaves') then
    alter table public.push_subscriptions
      add constraint push_subscriptions_chaves check (
        p256dh ~ '^[A-Za-z0-9_-]{80,100}$'
        and auth ~ '^[A-Za-z0-9_-]{20,30}$'
      );
  end if;
end $$;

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
      when r.column_name in ('body', 'diary', 'notes', 'note') then 200000
      when r.data_type = 'jsonb' then 100000
      else 5000
    end;
    if not exists (select 1 from pg_constraint
                     where conname = 'teto_' || r.table_name || '_' || r.column_name) then
      execute format(
        'alter table public.%I add constraint %I check (%I is null or char_length(%I::text) <= %s)',
        r.table_name,
        'teto_' || r.table_name || '_' || r.column_name,
        r.column_name, r.column_name, limite
      );
    end if;
  end loop;
end $$;

create or replace function public.polenca_teto_linhas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  total bigint;
begin
  execute format(
    'select count(*) from public.%I where user_id = $1', tg_table_name
  ) into total using new.user_id;
  if total >= 100000 then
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
begin
  for r in
    select table_name
      from information_schema.columns
     where table_schema = 'public'
       and column_name = 'user_id'
       and table_name not in ('push_subscriptions', 'push_sent')
  loop
    execute format('drop trigger if exists teto_linhas on public.%I', r.table_name);
    execute format(
      'create trigger teto_linhas before insert on public.%I
         for each row execute function public.polenca_teto_linhas()',
      r.table_name
    );
  end loop;
end $$;
