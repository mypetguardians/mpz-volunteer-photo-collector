create extension if not exists pgcrypto;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'volunteer-photos',
  'volunteer-photos',
  false,
  3300000,
  array['image/jpeg']
)
on conflict (id) do update
set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create table if not exists public.photo_submissions (
  id uuid primary key,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  status text not null default 'uploading'
    check (status in ('uploading', 'completed', 'failed')),
  shelter_name text not null check (char_length(shelter_name) <= 80),
  animal_name text not null check (char_length(animal_name) <= 80),
  animal_description text not null default ''
    check (char_length(animal_description) <= 500),
  photographer_name text not null check (char_length(photographer_name) <= 60),
  organization_name text not null default ''
    check (char_length(organization_name) <= 80),
  volunteer_user_id uuid,
  photo_count integer not null check (photo_count between 1 and 10),
  direct_photo_consent boolean not null check (direct_photo_consent = true),
  promotion_consent boolean not null check (promotion_consent = true),
  request_fingerprint text not null check (char_length(request_fingerprint) = 64)
);

create table if not exists public.photo_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.photo_submissions(id) on delete cascade,
  created_at timestamptz not null default now(),
  photo_index integer not null check (photo_index between 0 and 9),
  variant text not null default 'original' check (variant in ('original', 'watermarked')),
  storage_bucket text not null default 'volunteer-photos',
  storage_path text not null unique,
  original_file_name text not null check (char_length(original_file_name) <= 255),
  content_type text not null default 'image/jpeg',
  byte_size integer not null check (byte_size > 0),
  selected_for_promotion boolean not null default false,
  watermark_status text not null default 'pending'
    check (watermark_status in ('pending', 'requested', 'processing', 'completed', 'failed', 'skipped')),
  watermarked_storage_path text,
  volunteer_user_id uuid,
  unique (submission_id, photo_index, variant)
);

create index if not exists photo_files_submission_id_idx
  on public.photo_files (submission_id);

create index if not exists photo_files_selected_for_promotion_idx
  on public.photo_files (selected_for_promotion)
  where selected_for_promotion = true;

alter table public.photo_submissions enable row level security;
alter table public.photo_files enable row level security;

grant usage on schema public to anon;
grant insert on public.photo_submissions to anon;
revoke update on public.photo_submissions from anon;
grant insert, update on public.photo_files to anon;
revoke select on public.photo_files from anon;

drop policy if exists "anon can create volunteer photo submissions"
  on public.photo_submissions;
create policy "anon can create volunteer photo submissions"
  on public.photo_submissions
  for insert
  to anon
  with check (
    status = 'uploading'
    and direct_photo_consent = true
    and promotion_consent = true
    and volunteer_user_id is null
  );

drop policy if exists "anon can complete volunteer photo submissions"
  on public.photo_submissions;

drop policy if exists "anon can create original photo file records"
  on public.photo_files;
create policy "anon can create original photo file records"
  on public.photo_files
  for insert
  to anon
  with check (
    variant = 'original'
    and storage_bucket = 'volunteer-photos'
    and selected_for_promotion = false
    and watermark_status = 'pending'
    and watermarked_storage_path is null
    and volunteer_user_id is null
  );

drop policy if exists "anon can update original photo file records"
  on public.photo_files;
create policy "anon can update original photo file records"
  on public.photo_files
  for update
  to anon
  using (variant = 'original' and storage_bucket = 'volunteer-photos')
  with check (
    variant = 'original'
    and storage_bucket = 'volunteer-photos'
    and selected_for_promotion = false
    and watermark_status = 'pending'
    and watermarked_storage_path is null
    and volunteer_user_id is null
  );

drop policy if exists "anon can count original photo file records"
  on public.photo_files;
drop policy if exists "anon can inspect original volunteer photos"
  on storage.objects;

drop policy if exists "anon can upload original volunteer photos"
  on storage.objects;
create policy "anon can upload original volunteer photos"
  on storage.objects
  for insert
  to anon
  with check (bucket_id = 'volunteer-photos' and name like 'original/%');

drop policy if exists "anon can overwrite original volunteer photos"
  on storage.objects;

create or replace function public.complete_photo_submission(target_submission_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.photo_submissions
  set
    status = 'completed',
    completed_at = now()
  where id = target_submission_id
    and status = 'uploading';

  if not found then
    raise exception 'submission is missing or already completed';
  end if;
end;
$$;

revoke all on function public.complete_photo_submission(uuid) from public;
grant execute on function public.complete_photo_submission(uuid) to anon;

comment on table public.photo_submissions is
  'Volunteer photo upload submissions. volunteer_user_id is nullable until auth/user feed is introduced.';

comment on table public.photo_files is
  'Individual uploaded photos and future watermark/selection state.';
