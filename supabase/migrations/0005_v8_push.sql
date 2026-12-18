create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table public.push_subscriptions enable row level security;

drop policy if exists "dono faz tudo" on public.push_subscriptions;
create policy "dono faz tudo" on public.push_subscriptions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create table if not exists public.push_sent (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  reminder_id text not null,
  sent_on date not null default current_date,
  created_at timestamptz not null default now(),
  unique (user_id, reminder_id, sent_on)
);

alter table public.push_sent enable row level security;

drop policy if exists "dono le" on public.push_sent;
create policy "dono le" on public.push_sent
  for select using (auth.uid() = user_id);
