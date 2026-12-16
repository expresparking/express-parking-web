begin;
create table if not exists public.velor_manual_sms (booking_id uuid not null references public.velor_bookings(id), kind text not null check(kind in ('reminder','access','underway')), claimed_at timestamptz not null default now(), sent_at timestamptz, provider_sid text, primary key(booking_id,kind));
alter table public.velor_manual_sms enable row level security;
revoke all on public.velor_manual_sms from public,anon,authenticated;
grant select,insert,update on public.velor_manual_sms to service_role;
CREATE OR REPLACE FUNCTION public.claim_velor_manual_sms(p_id uuid, p_kind text)
 RETURNS TABLE(phone text, service_name text, service_date date, window_label text, amount_cents integer, booking_id uuid)
 LANGUAGE sql
 SET search_path TO ''
AS $function$
 with claimed as (insert into public.velor_manual_sms (booking_id,kind)
 select b.id,p_kind from public.velor_bookings b join public.payment_attempts p on b.payment_attempt_id=p.id
 where p_kind in ('reminder','access','underway') and b.id=p_id and b.payment_attempt_id=p.id and p.division='velor' and p.status='succeeded' and p.finalized_at is not null and p.reversal_status='none' and p.cancellation_requested_at is null
 and ((p_kind in ('reminder','access') and b.service_status='scheduled') or (p_kind='underway' and b.service_status='in_progress')) and b.status='paid' and b.paid_at is not null and b.clover_payment_id=p.charge_id
 and exists(select 1 from public.sms_consent_events c where c.service_reference=b.id::text and c.program='velor_service' and c.action='opt_in' and c.customer_phone=case when length(regexp_replace(b.phone,'[^0-9]','','g'))=10 then '+1'||regexp_replace(b.phone,'[^0-9]','','g') else '+'||regexp_replace(b.phone,'[^0-9]','','g') end and c.disclosure_version='velor-service-sms-2026-11-07' and not exists(select 1 from public.sms_consent_events o where o.customer_phone=c.customer_phone and o.action='opt_out' and o.recorded_at>=c.recorded_at))
 on conflict (booking_id,kind) do nothing
 returning velor_manual_sms.booking_id)
 select b.phone,b.service_name,b.service_date,b.window_label,b.amount_cents,b.id from claimed c join public.velor_bookings b on b.id=c.booking_id;
$function$;
revoke all on function public.claim_velor_manual_sms(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_velor_manual_sms(uuid,text) to service_role;
commit;