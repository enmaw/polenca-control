alter table public.tasks
  add column if not exists project_id uuid,
  add column if not exists tags jsonb not null default '[]'::jsonb;

alter table public.events
  add column if not exists recurrence text not null default 'nenhuma'
    check (recurrence in ('nenhuma', 'semanal', 'mensal'));

alter table public.goals
  add column if not exists pillar text
    check (pillar is null or pillar in ('saude','financas','estudos','relacionamentos','carreira','pessoal')),
  add column if not exists project_id uuid;

alter table public.settings
  add column if not exists widgets jsonb;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  description text not null default '',
  status text not null default 'ideia'
    check (status in ('ideia','em-andamento','pausado','concluido')),
  progress integer not null default 0 check (progress between 0 and 100),
  deadline date,
  color text not null default '#0e7c66',
  icon text not null default '◆',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '',
  body text not null default '',
  pinned boolean not null default false,
  tags jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.subjects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  color text not null default '#7c3aed',
  status text not null default 'em-andamento'
    check (status in ('em-andamento','pausado','concluido')),
  description text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.study_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null,
  kind text not null default 'atividade'
    check (kind in ('atividade','prova','entrega','aula')),
  item_date date,
  item_time time,
  done boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.study_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  subject_id uuid not null references public.subjects (id) on delete cascade,
  title text not null,
  state text not null default 'a-estudar'
    check (state in ('a-estudar','estudando','dominado')),
  created_at timestamptz not null default now()
);

create table if not exists public.certificates (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null,
  issuer text not null default '',
  cert_date date,
  subject_id uuid references public.subjects (id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.debts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  person text not null,
  direction text not null check (direction in ('devo','me-devem')),
  amount_cents integer not null check (amount_cents >= 0),
  paid_cents integer not null default 0 check (paid_cents >= 0),
  due_date date,
  settled boolean not null default false,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.category_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  category text not null,
  limit_cents integer not null check (limit_cents >= 0),
  created_at timestamptz not null default now(),
  unique (user_id, category)
);

alter table public.focus_logs
  add column if not exists subject_id uuid
    references public.subjects (id) on delete set null;

do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'tasks_project_id_fkey') then
    alter table public.tasks
      add constraint tasks_project_id_fkey
      foreign key (project_id) references public.projects (id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'goals_project_id_fkey') then
    alter table public.goals
      add constraint goals_project_id_fkey
      foreign key (project_id) references public.projects (id) on delete set null;
  end if;
end $$;

create index if not exists tasks_project_idx on public.tasks (user_id, project_id);
create index if not exists study_items_subject_date_idx on public.study_items (user_id, subject_id, item_date);
create index if not exists debts_user_due_idx on public.debts (user_id, due_date);
create index if not exists notes_user_updated_idx on public.notes (user_id, updated_at desc);

do $$
declare
  t text;
begin
  foreach t in array array[
    'projects','notes','subjects','study_items','study_topics',
    'certificates','debts','category_budgets'
  ]
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "dono faz tudo" on public.%I', t);
    execute format(
      'create policy "dono faz tudo" on public.%I
         for all
         using (auth.uid() = user_id)
         with check (auth.uid() = user_id)',
      t
    );
  end loop;
end $$;
