begin;
create table if not exists public.payment_attempts (
 id uuid primary key,
 division text not null check (division in ('parking','velor')),
 session_id uuid not null,
 payment_method text not null check (payment_method in ('card','google','apple')),
 amount_cents integer not null check (amount_cents > 0),
 status text not null default 'pending' check (status in ('pending','processing','succeeded','failed','unknown')),
 charge_id text unique,
 cancellation_secret_hash text not null check (cancellation_secret_hash ~ '^[a-f0-9]{64}$'),
 cancellation_requested_at timestamptz,
 charge_dispatched_at timestamptz,
 charge_completed_at timestamptz,
 finalized_at timestamptz,
 reversal_status text not null default 'none' check (reversal_status in ('none','processing','succeeded','review_required')),
 reversal_idempotency_key uuid not null default gen_random_uuid() unique,
 reversal_id text unique,
 reversal_started_at timestamptz,
 reversed_at timestamptz,
 created_at timestamptz not null default now(),
 unique(division,session_id)
);
alter table public.payment_attempts enable row level security;
revoke all on public.payment_attempts from public,anon,authenticated;
grant select,insert,update on public.payment_attempts to service_role;
create index if not exists payment_attempts_reconcile_idx on public.payment_attempts(status,reversal_status,cancellation_requested_at);
create or replace function public.claim_payment_reversal(p_attempt_id uuid)
returns setof public.payment_attempts language sql security invoker set search_path='' as $$
update public.payment_attempts set reversal_status='processing',reversal_started_at=now()
where id=p_attempt_id and payment_method='apple' and status='succeeded'
and charge_id is not null and charge_completed_at is not null
and cancellation_requested_at is not null and finalized_at is null and reversal_status='none'
returning *;
$$;
revoke all on function public.claim_payment_reversal(uuid) from public,anon,authenticated;
grant execute on function public.claim_payment_reversal(uuid) to service_role;
create or replace function public.complete_payment_reversal(p_attempt_id uuid,p_reversal_id text)
returns void language plpgsql security invoker set search_path='' as $$
declare a public.payment_attempts%rowtype;
begin
select * into a from public.payment_attempts where id=p_attempt_id for update;
if not found then raise exception 'Attempt missing'; end if;
if a.reversal_status='succeeded' and a.reversal_id=p_reversal_id then return; end if;
if a.reversal_status not in ('processing','review_required') or a.status<>'succeeded'
or a.cancellation_requested_at is null or a.finalized_at is not null
or p_reversal_id is null or length(p_reversal_id)=0 then raise exception 'Invalid reversal state'; end if;
if a.division='parking' then
 update public.parking_sessions set status='cancelled',updated_at=now()
 where id=a.session_id and payment_attempt_id=a.id and status='pending';
else
 update public.velor_bookings set status='cancelled',updated_at=now()
 where id=a.session_id and payment_attempt_id=a.id and status='pending';
end if;
if not found then raise exception 'Service state requires review'; end if;
update public.payment_attempts set reversal_status='succeeded',reversal_id=p_reversal_id,reversed_at=now()
where id=p_attempt_id;
end;
$$;
revoke all on function public.complete_payment_reversal(uuid,text) from public,anon,authenticated;
grant execute on function public.complete_payment_reversal(uuid,text) to service_role;
commit;
