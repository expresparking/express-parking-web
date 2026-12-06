begin;
create or replace function public.reserve_parking_iframe_attempt(p_id uuid,p_method text,p_hash text,p_plate text,p_state text,p_space text,p_option text,p_label text,p_amount integer,p_expires timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
if p_method not in ('card','google','apple') or p_expires<=now() or p_amount<=0 then return false; end if;
insert into public.payment_attempts(id,division,session_id,payment_method,amount_cents,cancellation_secret_hash,status,charge_dispatched_at)
values(p_id,'parking',p_id,p_method,p_amount,p_hash,'processing',now()) on conflict(id) do nothing;
if not found then return false; end if;
insert into public.parking_sessions(id,payment_attempt_id,location_code,plate,plate_state,space_number,email,phone,notification_method,parking_option,option_label,amount_cents,starts_at,expires_at,status)
values(p_id,p_id,'grant-garage',p_plate,p_state,p_space,null,null,'none',p_option,p_label,p_amount,now(),p_expires,'pending');
return true;
end; $$;
revoke all on function public.reserve_parking_iframe_attempt(uuid,text,text,text,text,text,text,text,integer,timestamptz) from public,anon,authenticated;
grant execute on function public.reserve_parking_iframe_attempt(uuid,text,text,text,text,text,text,text,integer,timestamptz) to service_role;

create or replace function public.record_parking_iframe_charge(p_id uuid,p_charge text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.payment_attempts%rowtype;
begin
select * into a from public.payment_attempts where id=p_id for update;
if not found or a.division<>'parking' or a.status<>'processing' or p_charge is null or length(p_charge)=0 then return false; end if;
update public.payment_attempts set status='succeeded',charge_id=p_charge,charge_completed_at=now() where id=p_id;
if a.payment_method='apple' then return a.cancellation_requested_at is null; end if;
update public.parking_sessions set status='active',clover_payment_id=p_charge,paid_at=now(),updated_at=now() where id=a.session_id and payment_attempt_id=p_id and status='pending';
if not found then raise exception 'Parking activation requires reconciliation'; end if;
update public.payment_attempts set finalized_at=now() where id=p_id;
return true;
end; $$;
revoke all on function public.record_parking_iframe_charge(uuid,text) from public,anon,authenticated;
grant execute on function public.record_parking_iframe_charge(uuid,text) to service_role;
commit;