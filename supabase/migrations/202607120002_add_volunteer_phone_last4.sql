alter table public.photo_submissions
  add column if not exists volunteer_phone_last4 text not null default '';

alter table public.photo_submissions
  drop constraint if exists photo_submissions_volunteer_phone_last4_check;

alter table public.photo_submissions
  add constraint photo_submissions_volunteer_phone_last4_check
  check (volunteer_phone_last4 = '' or volunteer_phone_last4 ~ '^[0-9]{4}$');
