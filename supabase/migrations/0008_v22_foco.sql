alter table public.focus_logs
  add column if not exists goal text;
