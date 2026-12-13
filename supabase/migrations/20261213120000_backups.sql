-- TangTu 0.13.0: backups kept in the account's own database (docs/SPEC.md §3, §11).
-- Append-only: once this file has shipped it is never edited; a change is a new migration.
--
-- A BACKUP is one copy of the whole account, the same JSON a backup file holds (`format: 1`, `app: 'TangTu'`), so a
-- backup from the list restores through the same validation and `replace_all_data` as a file, and can be saved as a
-- file. The list reads only the small columns (`kind`, `created_at`, `summary`, ...); `data` is read when one is
-- restored or saved as a file.
--   kind: 'manual' (the user asked), 'auto' (every 14 days, made by the app), 'before_restore' (the data just before
--         a restore replaced it).
-- Backups older than the days the app keeps (60) are removed when a new one is saved (`save_backup`). A restore never
-- touches this table: `replace_all_data` replaces the money tables only.
--
-- Apps from before 0.13.0 keep working: they don't know the table.

create table public.backups (
  id             uuid        primary key default gen_random_uuid(),
  user_id        uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind           text        not null check (kind in ('manual', 'auto', 'before_restore')),
  created_at     timestamptz not null default now(),
  -- The app version that made it, e.g. '0.13.0', and the rows' shape (`schemaVersion` in the JSON).
  app_version    text        not null check (length(app_version) between 1 and 20),
  schema_version smallint    not null check (schema_version between 1 and 999),
  -- What the list shows without reading the data: counts by table, e.g. {"transactions": 486, "categories": 12}.
  summary        jsonb       not null check (jsonb_typeof(summary) = 'object'),
  -- The size of the JSON in bytes, as the app wrote it.
  size_bytes     integer     not null check (size_bytes >= 0),
  data           jsonb       not null check (jsonb_typeof(data) = 'object' and data ->> 'app' = 'TangTu')
);
create index backups_user_created on public.backups (user_id, created_at desc);

-- ---------------------------------------------------------------------------------------------------------
-- Row level security, as for every table (§3). A backup is never changed: read, add (a new one, or Undo putting a
-- deleted one back with its id and date) and delete.
alter table public.backups enable row level security;

revoke all on table public.backups from anon, authenticated;
grant select, insert, delete on table public.backups to authenticated;

create policy "own backups: read" on public.backups for select to authenticated using ((select auth.uid()) = user_id);
create policy "own backups: add" on public.backups for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "own backups: delete" on public.backups for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------------------------------------
-- Saves a new backup and, in the same transaction, removes this account's backups older than p_keep_days (the new
-- one is never among them). Returns the new backup's id.
create function public.save_backup(p_kind text, p_app_version text, p_summary jsonb, p_size_bytes integer, p_data jsonb, p_keep_days integer)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  bid uuid;
begin
  if uid is null then
    raise exception 'not signed in' using errcode = '42501';
  end if;
  if p_keep_days is null or p_keep_days < 1 then
    raise exception 'keep at least one day' using errcode = '22023';
  end if;

  insert into public.backups (user_id, kind, app_version, schema_version, summary, size_bytes, data)
  values (uid, p_kind, p_app_version, (p_data ->> 'schemaVersion')::smallint, p_summary, p_size_bytes, p_data)
  returning id into bid;

  delete from public.backups
   where user_id = uid
     and id <> bid
     and created_at < now() - make_interval(days => p_keep_days);

  return bid;
end;
$$;

revoke all on function public.save_backup(text, text, jsonb, integer, jsonb, integer) from public, anon;
grant execute on function public.save_backup(text, text, jsonb, integer, jsonb, integer) to authenticated;
