begin;

create table if not exists public.login_aparelhos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  aparelho_hash text not null,
  rede_hash text not null,
  aparelho_resumo text not null default '',
  primeiro_em timestamptz not null default now(),
  ultimo_em timestamptz not null default now(),
  ultimo_alerta_em timestamptz,
  unique (user_id, aparelho_hash, rede_hash)
);

do $$
begin
  if not exists (select 1 from pg_constraint
                 where conname = 'login_aparelhos_tamanhos') then
    alter table public.login_aparelhos
      add constraint login_aparelhos_tamanhos check (
        aparelho_hash ~ '^[0-9a-f]{32}$'
        and rede_hash ~ '^[0-9a-f]{32}$'
        and char_length(aparelho_resumo) <= 80
      );
  end if;
end $$;

create index if not exists login_aparelhos_dono_ultimo
  on public.login_aparelhos (user_id, ultimo_em desc);

alter table public.login_aparelhos enable row level security;

drop policy if exists "dono le" on public.login_aparelhos;
create policy "dono le" on public.login_aparelhos
  for select
  to authenticated
  using ((select auth.uid()) = user_id);

revoke all on public.login_aparelhos from anon;
revoke insert, update, delete, truncate, references, trigger
  on public.login_aparelhos from authenticated;
grant select on public.login_aparelhos to authenticated;

create or replace function public.polenca_login_aparelhos_teto()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  total bigint;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text || ':login_aparelhos', 0)
  );
  select count(*) into total
    from public.login_aparelhos
   where user_id = new.user_id;
  if total >= 200 then
    delete from public.login_aparelhos
     where id in (
       select id from public.login_aparelhos
        where user_id = new.user_id
        order by ultimo_em asc
        limit total - 199
     );
  end if;
  return new;
end;
$$;

revoke all on function public.polenca_login_aparelhos_teto()
  from public, anon, authenticated;

drop trigger if exists login_aparelhos_teto on public.login_aparelhos;
create trigger login_aparelhos_teto
  before insert on public.login_aparelhos
  for each row execute function public.polenca_login_aparelhos_teto();

commit;
