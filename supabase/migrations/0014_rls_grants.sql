begin;

do $$
declare
  t text;
begin
  foreach t in array array[
    'tasks', 'habits', 'habit_logs', 'events', 'transactions', 'bills',
    'bill_payments', 'checkins', 'goals', 'water_logs', 'reading',
    'settings', 'weekly_notes', 'focus_logs', 'credit_cards', 'projects',
    'notes', 'subjects', 'study_items', 'study_topics', 'certificates',
    'debts', 'category_budgets', 'push_subscriptions'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "dono faz tudo" on public.%I', t);
    execute format(
      'create policy "dono faz tudo" on public.%I
         for all
         to authenticated
         using ((select auth.uid()) = user_id)
         with check ((select auth.uid()) = user_id)',
      t
    );
    execute format('revoke all on public.%I from anon', t);
    execute format(
      'revoke truncate, references, trigger on public.%I from authenticated', t
    );
    execute format(
      'grant select, insert, update, delete on public.%I to authenticated', t
    );
  end loop;
end $$;

alter table public.push_sent enable row level security;
drop policy if exists "dono le" on public.push_sent;
create policy "dono le" on public.push_sent
  for select
  to authenticated
  using ((select auth.uid()) = user_id);
revoke all on public.push_sent from anon;
revoke insert, update, delete, truncate, references, trigger
  on public.push_sent from authenticated;
grant select on public.push_sent to authenticated;

alter default privileges in schema public
  revoke truncate, references, trigger on tables from anon, authenticated;

create or replace function public.polenca_teto_linhas()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  total bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text || ':' || tg_table_name, 0)
  );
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
revoke all on function public.polenca_fk_mesmo_dono() from public, anon, authenticated;
revoke all on function public.polenca_push_teto() from public, anon, authenticated;

commit;
