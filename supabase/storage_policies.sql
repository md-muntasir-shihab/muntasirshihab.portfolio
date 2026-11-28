-- ============================================================
-- Storage policies for the portfolio project
-- Project: muntasirshihab-portfolio (ref stlgoihugnrqofmnkkql)
-- ============================================================
-- WHY THIS IS MANUAL
--   `storage.objects` is owned by the storage superuser, so migrations and
--   `execute_query` run by the API role fail with:
--       42501: must be owner of table objects
--   The buckets themselves already exist (`images`, `pdfs`, `media`, all
--   public for reads). Only the write policies are missing.
--
-- HOW TO RUN
--   1. Open https://supabase.com/dashboard/project/stlgoihugnrqofmnkkql/sql/new
--   2. Paste this whole file and press "Run".
--   3. Reload the admin panel and try an upload — it should succeed.
--
-- AFTER RUNNING
--   Anyone holding the public anon key (which ships in the JS bundle) can
--   upload to these three buckets. That is acceptable for a portfolio whose
--   admin panel is protected by its own login, but if you ever want uploads
--   restricted to authenticated users, replace `to anon` with
--   `to authenticated` below and call the admin uploads from an Edge Function
--   that verifies the admin session first.
-- ============================================================

-- READ (public buckets already allow this; kept explicit for clarity)
drop policy if exists "portfolio storage public read" on storage.objects;
create policy "portfolio storage public read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id in ('images', 'pdfs', 'media'));

-- INSERT
drop policy if exists "portfolio storage anon upload" on storage.objects;
create policy "portfolio storage anon upload"
  on storage.objects for insert
  to anon, authenticated
  with check (bucket_id in ('images', 'pdfs', 'media'));

-- UPDATE (overwrite an existing object, e.g. re-uploading the CV)
drop policy if exists "portfolio storage anon update" on storage.objects;
create policy "portfolio storage anon update"
  on storage.objects for update
  to anon, authenticated
  using (bucket_id in ('images', 'pdfs', 'media'))
  with check (bucket_id in ('images', 'pdfs', 'media'));

-- DELETE
drop policy if exists "portfolio storage anon delete" on storage.objects;
create policy "portfolio storage anon delete"
  on storage.objects for delete
  to anon, authenticated
  using (bucket_id in ('images', 'pdfs', 'media'));
