-- 0009: Supabase Storage buckets and object policies.
-- Path convention for private buckets: <user-uuid>/<filename>.
-- Private objects are read through short-lived signed URLs issued by the backend.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars', 'avatars', true, 5242880, array['image/jpeg','image/png','image/webp']),
  ('farm-photos', 'farm-photos', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('diagnosis-images', 'diagnosis-images', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('product-photos', 'product-photos', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('facility-photos', 'facility-photos', false, 10485760, array['image/jpeg','image/png','image/webp']),
  ('verification-documents', 'verification-documents', false, 10485760,
   array['application/pdf','image/jpeg','image/png'])
on conflict (id) do nothing;

drop policy if exists avatars_public_read on storage.objects;
create policy avatars_public_read on storage.objects for select to public
  using (bucket_id = 'avatars');

drop policy if exists avatars_owner_write on storage.objects;
create policy avatars_owner_write on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists private_objects_owner_read on storage.objects;
create policy private_objects_owner_read on storage.objects for select to authenticated
  using (
    bucket_id in ('farm-photos','diagnosis-images','product-photos','facility-photos','verification-documents')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists private_objects_owner_insert on storage.objects;
create policy private_objects_owner_insert on storage.objects for insert to authenticated
  with check (
    bucket_id in ('farm-photos','diagnosis-images','product-photos','facility-photos','verification-documents')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

drop policy if exists private_objects_owner_delete on storage.objects;
create policy private_objects_owner_delete on storage.objects for delete to authenticated
  using (
    bucket_id in ('farm-photos','diagnosis-images','product-photos','facility-photos','verification-documents')
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- Government reviewers may read verification documents; the backend writes an
-- audit entry for every such access.
drop policy if exists documents_government_read on storage.objects;
create policy documents_government_read on storage.objects for select to authenticated
  using (bucket_id = 'verification-documents' and public.current_role() = 'government_admin');
