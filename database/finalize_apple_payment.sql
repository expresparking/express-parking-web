begin;
create or replace function public.finalize_apple_payment(p_attempt_id uuid,p_capability_hash text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.payment_attempts%rowtype;
begin
select * into a from public.payment_attempts where id=p_attempt_id for update;
if not found or a.cancellation_secret_hash<>p_capability_hash or a.payment_method<>'apple'
or a.status<>'succeeded' or a.charge_id is null or a.charge_completed_at is null
or a.cancellation_requested_at is not null or a.reversal_status<>'none'
then return false; end if;
if a.finalized_at is not null then return true; end if;
if a.charge_dispatched_at is null or now()>a.charge_dispatched_at+interval '30 seconds' then return false; end if;
if a.division='parking' then
update public.parking_sessions set status='active',clover_payment_id=a.charge_id,paid_at=now(),updated_at=now()
where id=a.session_id and payment_attempt_id=a.id and status='pending';
else
update public.velor_bookings set status='paid',clover_payment_id=a.charge_id,paid_at=now(),updated_at=now()
where id=a.session_id and payment_attempt_id=a.id and status='pending';
end if;
if not found then raise exception 'Service state requires reconciliation'; end if;
update public.payment_attempts set finalized_at=now() where id=p_attempt_id;
return true;
end; $$;
revoke all on function public.finalize_apple_payment(uuid,text) from public,anon,authenticated;
grant execute on function public.finalize_apple_payment(uuid,text) to service_role;
commit;