-- Storage bucket for coach-uploaded site photos (#11).
--
-- Hand-authored (not drizzle-generated): the bucket row and its access
-- policies live in Supabase's `storage` schema, which drizzle-kit does not
-- manage. Per the project rule, the RLS/access policies ship in the SAME
-- migration that creates the bucket.
--
-- Access model: the bucket is PUBLIC-READ (coach photos are shown on the
-- marketing site and served through next/image). WRITES/UPDATES/DELETES are
-- never granted to anon/authenticated here — uploads go exclusively through
-- the server action using the service-role client, which bypasses RLS. There
-- is deliberately no public write policy.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'coach-photos',
  'coach-photos',
  true,
  8388608, -- 8 MB
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif']
)
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Public read of objects in the coach-photos bucket (and only that bucket).
drop policy if exists "coach_photos_public_read" on storage.objects;
create policy "coach_photos_public_read"
  on storage.objects
  for select
  to anon, authenticated
  using (bucket_id = 'coach-photos');

-- No insert/update/delete policies for anon/authenticated: writes are
-- service-role only (RLS-bypassing), enforced by the upload server action.
