alter table public.study_items
  add column if not exists planned_minutes integer;
alter table public.focus_logs
  add column if not exists study_item_id uuid
    references public.study_items (id) on delete set null;
create index if not exists focus_logs_study_item_idx
  on public.focus_logs (study_item_id);
