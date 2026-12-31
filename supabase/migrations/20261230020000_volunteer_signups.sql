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
-- One signup per person and track, so a repeated form cannot fill the list.
create unique index volunteer_signups_once on public.volunteer_signups (lower(email), track);
create index volunteer_signups_recent on public.volunteer_signups (created_at desc);
alter table public.volunteer_signups enable row level security;
revoke all on public.volunteer_signups from public, anon, authenticated;
-- Only the API route writes, after its bot and rate checks. With the public key
-- anyone could skip those checks by inserting directly.
grant insert (email, track, school) on public.volunteer_signups to service_role;
grant select on public.volunteer_signups to authenticated;
create policy volunteer_review on public.volunteer_signups for select
  to authenticated using ((select public.is_moderator()));
commit;
