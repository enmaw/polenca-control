insert into storage.buckets (id, name, public)
values ('polenca-backups', 'polenca-backups', false)
on conflict (id) do update set public = false;
