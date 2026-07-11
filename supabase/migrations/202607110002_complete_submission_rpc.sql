revoke update on public.photo_submissions from anon;
revoke select on public.photo_files from anon;

drop policy if exists "anon can complete volunteer photo submissions"
  on public.photo_submissions;

drop policy if exists "anon can count original photo file records"
  on public.photo_files;

drop policy if exists "anon can inspect original volunteer photos"
  on storage.objects;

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
