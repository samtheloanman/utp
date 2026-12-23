begin;
create table public.volunteer_signups (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  email text not null check (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$'),
  track text not null check (track in (
    'Marketing & Social', 'Local Events', 'School/College Clubs',
    'Computer Class / OSS Dev', 'Local Legislation Watchers'
  )),
  school text,
  check (case when track = 'School/College Clubs'
    then school is not null and length(school) <= 120 and school ~ '[^[:space:]]'
    else school is null end)
);
create index volunteer_signups_recent on public.volunteer_signups (created_at desc);
alter table public.volunteer_signups enable row level security;
revoke all on public.volunteer_signups from public, anon, authenticated;
grant insert (email, track, school) on public.volunteer_signups to anon, authenticated;
grant select on public.volunteer_signups to authenticated;
create policy volunteer_submit on public.volunteer_signups for insert
  to anon, authenticated with check (true);
create policy volunteer_review on public.volunteer_signups for select
  to authenticated using ((select public.is_moderator()));
commit;
