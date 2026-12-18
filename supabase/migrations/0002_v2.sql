alter table public.bills
  add column if not exists kind text not null default 'fixa'
    check (kind in ('fixa', 'assinatura', 'parcela')),
  add column if not exists direction text not null default 'gasto'
    check (direction in ('gasto', 'entrada')),
  add column if not exists start_month text
    check (start_month is null or start_month ~ '^\d{4}-\d{2}$'),
  add column if not exists installments_total integer
    check (installments_total is null or installments_total >= 1);

create table if not exists public.focus_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  log_date date not null,
  minutes integer not null check (minutes > 0),
  task_id uuid references public.tasks (id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists focus_logs_user_date_idx
  on public.focus_logs (user_id, log_date);

alter table public.focus_logs enable row level security;

drop policy if exists "dono faz tudo" on public.focus_logs;
create policy "dono faz tudo" on public.focus_logs
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
