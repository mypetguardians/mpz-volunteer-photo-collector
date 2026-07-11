grant select on public.photo_submissions to service_role;
grant select, update on public.photo_files to service_role;

grant usage on schema storage to service_role;
grant select on storage.objects to service_role;
