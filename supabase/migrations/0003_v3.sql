alter table public.tasks
  add column if not exists subtasks jsonb not null default '[]'::jsonb,
  add column if not exists notes text not null default '',
  add column if not exists sort_order integer not null default 0,
  add column if not exists snoozed boolean not null default false;

alter table public.habits
  add column if not exists kind text not null default 'positivo'
    check (kind in ('positivo', 'negativo')),
  add column if not exists target_per_week integer not null default 7
    check (target_per_week between 1 and 7);

create table if not exists public.credit_cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  closing_day integer not null default 1 check (closing_day between 1 and 31),
  due_day integer not null default 10 check (due_day between 1 and 31),
  created_at timestamptz not null default now()
);

alter table public.credit_cards enable row level security;

drop policy if exists "dono faz tudo" on public.credit_cards;
create policy "dono faz tudo" on public.credit_cards
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

alter table public.bills
  add column if not exists card_id uuid
    references public.credit_cards (id) on delete set null;

alter table public.goals
  add column if not exists deadline date,
  add column if not exists archived_at timestamptz;

alter table public.weekly_notes
  add column if not exists focus text not null default '',
  add column if not exists habit_ids jsonb not null default '[]'::jsonb;
