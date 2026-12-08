alter table public.velor_bookings add column if not exists confirmation_sms_claimed_at timestamptz, add column if not exists confirmation_sms_sent_at timestamptz, add column if not exists confirmation_sms_sid text;
create or replace function public.claim_velor_booking_sms(p_id uuid)
returns table(phone text, service_name text, service_date date, window_label text, amount_cents integer, booking_id uuid)
language sql security invoker set search_path='' as $$
 update public.velor_bookings b
 set confirmation_sms_claimed_at=now()
 from public.payment_attempts p
 where b.id=p_id and b.payment_attempt_id=p.id and p.division='velor' and p.status='succeeded' and p.finalized_at is not null and p.reversal_status='none' and p.cancellation_requested_at is null
 and b.status='paid' and b.paid_at is not null and b.clover_payment_id=p.charge_id and b.confirmation_sms_claimed_at is null
 and exists(select 1 from public.sms_consent_events c where c.service_reference=b.id::text and c.program='velor_service' and c.action='opt_in' and c.customer_phone=case when length(regexp_replace(b.phone,'[^0-9]','','g'))=10 then '+1'||regexp_replace(b.phone,'[^0-9]','','g') else '+'||regexp_replace(b.phone,'[^0-9]','','g') end and c.disclosure_version='velor-service-sms-2026-11-07' and not exists(select 1 from public.sms_consent_events o where o.customer_phone=c.customer_phone and o.action='opt_out' and o.recorded_at>=c.recorded_at))
 returning b.phone,b.service_name,b.service_date,b.window_label,b.amount_cents,b.id;
$$;
revoke all on function public.claim_velor_booking_sms(uuid) from public,anon,authenticated;
grant execute on function public.claim_velor_booking_sms(uuid) to service_role;