alter table public.velor_bookings add column if not exists payment_attempt_id uuid;
create unique index if not exists velor_bookings_payment_attempt_id_uidx on public.velor_bookings(payment_attempt_id);
alter table public.velor_bookings drop constraint velor_bookings_capacity_slot_check;
alter table public.velor_bookings add constraint velor_bookings_capacity_slot_check check (capacity_slot between 1 and 6);
alter table public.velor_bookings add column if not exists subtotal_cents integer, add column if not exists tax_cents integer, add column if not exists vehicle_details text, add column if not exists access_arrangement text, add column if not exists expected_departure timestamptz, add column if not exists booking_notes text;
create or replace function public.reserve_velor_iframe_attempt(p_id uuid,p_method text,p_hash text,p_service text,p_label text,p_subtotal integer,p_tax integer,p_date date,p_window text,p_plate text,p_state text,p_space text,p_name text,p_email text,p_phone text,p_vehicle text,p_access text,p_departure timestamptz,p_notes text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare s integer; starts timestamptz; ends timestamptz; label text; today date := (now() at time zone 'America/New_York')::date;
begin
 if p_method not in ('card','google','apple') or p_date<today or p_date>today+30 or extract(dow from p_date)=0 or p_window not in ('morning','afternoon') or p_subtotal<=0 or p_tax<>round(p_subtotal::numeric*635/10000) or p_hash !~ '^[a-f0-9]{64}$' then return false; end if;
 starts := (p_date + case when p_window='morning' then time '09:00' else time '12:00' end) at time zone 'America/New_York';
 ends := (p_date + case when p_window='morning' then time '12:00' else time '17:00' end) at time zone 'America/New_York';
 label := case when p_window='morning' then 'Morning · 9 AM–12 PM' else 'Afternoon · 12 PM–5 PM' end;
 if starts<=now() or p_departure<ends then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('velor:grant-garage:'||p_date::text||':'||p_window,0));
 select n into s from generate_series(1,6) n where not exists(select 1 from public.velor_bookings b where b.location_code='grant-garage' and b.service_date=p_date and b.window_code=p_window and b.capacity_slot=n and b.status in ('pending','paid','scheduled','in_progress','completed')) order by n limit 1;
 if s is null then return false; end if;
 insert into public.payment_attempts(id,division,session_id,payment_method,amount_cents,cancellation_secret_hash,status,charge_dispatched_at) values(p_id,'velor',p_id,p_method,p_subtotal+p_tax,p_hash,'processing',now()) on conflict(id) do nothing;
 if not found then return false; end if;
 insert into public.velor_bookings(id,payment_attempt_id,location_code,service_code,service_name,amount_cents,subtotal_cents,tax_cents,service_date,window_code,window_label,capacity_slot,starts_at,ends_at,plate,plate_state,space_number,first_name,email,phone,vehicle_details,access_arrangement,expected_departure,booking_notes,status)
 values(p_id,p_id,'grant-garage',p_service,p_label,p_subtotal+p_tax,p_subtotal,p_tax,p_date,p_window,label,s,starts,ends,p_plate,p_state,p_space,p_name,p_email,p_phone,p_vehicle,p_access,p_departure,p_notes,'pending');
 return true;
end; $$;
create or replace function public.record_velor_iframe_charge(p_id uuid,p_charge text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.payment_attempts%rowtype;
begin
 select * into a from public.payment_attempts where id=p_id for update;
 if not found or a.division<>'velor' or a.status<>'processing' or p_charge is null or length(p_charge)=0 then return false; end if;
 update public.payment_attempts set status='succeeded',charge_id=p_charge,charge_completed_at=now() where id=p_id;
 if a.payment_method='apple' then return a.cancellation_requested_at is null; end if;
 update public.velor_bookings set status='paid',clover_payment_id=p_charge,paid_at=now(),updated_at=now() where id=a.session_id and payment_attempt_id=p_id and status='pending';
 if not found then raise exception 'Velor booking requires reconciliation'; end if;
 update public.payment_attempts set finalized_at=now() where id=p_id;
 return true;
end; $$;
revoke all on function public.reserve_velor_iframe_attempt(uuid,text,text,text,text,integer,integer,date,text,text,text,text,text,text,text,text,text,timestamptz,text) from public,anon,authenticated;
grant execute on function public.reserve_velor_iframe_attempt(uuid,text,text,text,text,integer,integer,date,text,text,text,text,text,text,text,text,text,timestamptz,text) to service_role;
revoke all on function public.record_velor_iframe_charge(uuid,text) from public,anon,authenticated;
grant execute on function public.record_velor_iframe_charge(uuid,text) to service_role;
