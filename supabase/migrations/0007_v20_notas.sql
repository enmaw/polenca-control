alter table public.notes
  add column if not exists archived_at timestamptz,
  add column if not exists project_id uuid
    references public.projects (id) on delete set null,
  add column if not exists subject_id uuid
    references public.subjects (id) on delete set null;

create index if not exists notes_user_archived_idx
  on public.notes (user_id, archived_at);
create index if not exists notes_user_project_idx
  on public.notes (user_id, project_id);
create index if not exists notes_user_subject_idx
  on public.notes (user_id, subject_id);
