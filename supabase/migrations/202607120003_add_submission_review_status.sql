alter table public.photo_submissions
  add column if not exists review_status text not null default 'pending';

alter table public.photo_submissions
  drop constraint if exists photo_submissions_review_status_check;

alter table public.photo_submissions
  add constraint photo_submissions_review_status_check
  check (review_status in ('pending', 'completed'));

create index if not exists photo_submissions_review_status_idx
  on public.photo_submissions (review_status);

grant update (review_status) on public.photo_submissions to service_role;
