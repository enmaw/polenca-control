create extension if not exists pgcrypto;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  done boolean not null default false,
  priority text not null default 'media' check (priority in ('alta', 'media', 'baixa')),
  due_date date,
  due_time time,
  pinned boolean not null default false,
  list text not null default 'geral' check (list in ('geral', 'casa', 'compras')),
  recurrence text not null default 'nenhuma' check (recurrence in ('nenhuma', 'diaria', 'semanal', 'mensal')),
  completed_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.habits (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  icon text not null default 'estrela',
  color text not null default '#34d399',
  created_at timestamptz not null default now()
);

create table public.habit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  habit_id uuid not null references public.habits (id) on delete cascade,
  log_date date not null,
  created_at timestamptz not null default now(),
  unique (user_id, habit_id, log_date)
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  event_date date not null,
  event_time time,
  created_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('gasto', 'entrada')),
  description text not null,
  category text not null default 'Outros',
  amount_cents integer not null check (amount_cents >= 0),
  tx_date date not null,
  created_at timestamptz not null default now()
);

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  category text not null default 'Contas Fixas',
  amount_cents integer not null check (amount_cents >= 0),
  due_day integer not null check (due_day between 1 and 31),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  bill_id uuid not null references public.bills (id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  paid_at timestamptz not null default now(),
  unique (user_id, bill_id, month)
);

create table public.checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  checkin_date date not null,
  mood integer check (mood between 1 and 5),
  sleep_hours numeric(4, 1),
  sleep_quality integer check (sleep_quality between 1 and 5),
  energy integer check (energy between 1 and 5),
  diary text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, checkin_date)
);

create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null,
  source text not null default 'manual'
    check (source in ('manual', 'habito', 'tarefas', 'economia', 'paginas', 'agua')),
  habit_id uuid references public.habits (id) on delete set null,
  target numeric not null default 1,
  current numeric not null default 0,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  created_at timestamptz not null default now()
);

create table public.water_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  cups integer not null default 0 check (cups >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, log_date)
);

create table public.reading (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '',
  author text not null default '',
  total_pages integer not null default 0,
  current_page integer not null default 0,
  updated_at timestamptz not null default now()
);

create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  name text not null default 'pen',
  water_goal integer not null default 8,
  monthly_budget_cents integer not null default 0,
  modules jsonb not null default '{"leitura":true,"casa":true,"revisao":true,"humor":true,"financas":true}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.weekly_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week_start date not null,
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, week_start)
);

create index tasks_user_due_idx on public.tasks (user_id, due_date);
create index habit_logs_user_date_idx on public.habit_logs (user_id, log_date);
create index events_user_date_idx on public.events (user_id, event_date);
create index transactions_user_date_idx on public.transactions (user_id, tx_date);
create index checkins_user_date_idx on public.checkins (user_id, checkin_date);
create index water_logs_user_date_idx on public.water_logs (user_id, log_date);

do $$
declare
  t text;
begin
  foreach t in array array[
    'tasks', 'habits', 'habit_logs', 'events', 'transactions', 'bills',
    'bill_payments', 'checkins', 'goals', 'water_logs', 'reading',
    'settings', 'weekly_notes'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy "dono faz tudo" on public.%I
         for all
         using (auth.uid() = user_id)
         with check (auth.uid() = user_id)',
      t
    );
  end loop;
end $$;
