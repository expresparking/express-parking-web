begin;
create table if not exists public.payment_velocity_buckets (
 bucket_start timestamptz not null, scope text not null, key_hash text not null,
 attempts integer not null default 0, primary key(bucket_start,scope,key_hash)
);
alter table public.payment_velocity_buckets enable row level security;
revoke all on public.payment_velocity_buckets from public,anon,authenticated;
grant select,insert,update,delete on public.payment_velocity_buckets to service_role;
create or replace function public.claim_payment_velocity(p_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare b timestamptz:=date_bin(interval '5 minutes',now(),timestamptz '2026-01-01 00:00:00+00'); n integer;
begin
if p_hash is null or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
insert into public.payment_velocity_buckets(bucket_start,scope,key_hash,attempts) values(b,'ip',p_hash,1)
on conflict(bucket_start,scope,key_hash) do update set attempts=public.payment_velocity_buckets.attempts+1 where public.payment_velocity_buckets.attempts<10 returning attempts into n;
if not found then return false; end if;
insert into public.payment_velocity_buckets(bucket_start,scope,key_hash,attempts) values(b,'global','all',1)
on conflict(bucket_start,scope,key_hash) do update set attempts=public.payment_velocity_buckets.attempts+1 where public.payment_velocity_buckets.attempts<120 returning attempts into n;
if not found then return false; end if;
return true;
end; $$;
revoke all on function public.claim_payment_velocity(text) from public,anon,authenticated;
grant execute on function public.claim_payment_velocity(text) to service_role;
commit;