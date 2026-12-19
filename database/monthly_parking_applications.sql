-- Draft: apply to a verified test project before production.
begin;
create table if not exists public.monthly_parking_applications (
  id uuid primary key default gen_random_uuid(),
  reference text not null unique,
  location text not null check (location in ('grant-garage','11-orange')),
  monthly_cents integer not null check (monthly_cents > 0),
  requested_start date not null,
  approved_start date,
  name text not null,
  email text not null,
  phone text not null,
  plate text not null,
  plate_state text not null,
  make text not null,
  model text not null,
  color text not null,
  billing_preference text not null check (billing_preference in ('manual','automatic')),
  status text not null default 'pending' check (status in ('pending','sending','payment_requested','delivery_review','waitlisted')),
  payment_link text,
  approval_email_id text,
  approval_sent_at timestamptz,
  manager_action_at timestamptz,
  created_at timestamptz not null default now()
);
alter table public.monthly_parking_applications enable row level security;
revoke all on public.monthly_parking_applications from public, anon, authenticated;
grant select, insert, update on public.monthly_parking_applications to service_role;
create index if not exists monthly_applications_status_created_idx on public.monthly_parking_applications(status,created_at desc);
create table if not exists public.monthly_application_velocity (
  key_hash text not null,
  bucket timestamptz not null,
  count integer not null default 1,
  primary key(key_hash,bucket)
);
alter table public.monthly_application_velocity enable row level security;
revoke all on public.monthly_application_velocity from public, anon, authenticated;
grant select, insert, update, delete on public.monthly_application_velocity to service_role;
create or replace function public.claim_monthly_application(p_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  delete from public.monthly_application_velocity where bucket < now() - interval '2 days';
  insert into public.monthly_application_velocity(key_hash,bucket,count)
    values(p_hash,date_trunc('hour',now()),1)
    on conflict(key_hash,bucket) do update set count=public.monthly_application_velocity.count+1
    returning count into n;
  return n <= 5;
end;
$$;
revoke all on function public.claim_monthly_application(text) from public,anon,authenticated;
grant execute on function public.claim_monthly_application(text) to service_role;
commit;
