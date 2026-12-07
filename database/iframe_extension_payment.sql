begin;
alter table public.parking_session_extensions add column if not exists payment_attempt_id uuid;
create unique index if not exists parking_session_extensions_iframe_attempt_unique on public.parking_session_extensions(payment_attempt_id) where payment_attempt_id is not null;
alter table public.payment_attempts drop constraint payment_attempts_division_check;
alter table public.payment_attempts add constraint payment_attempts_division_check check (division in ('parking','velor','extension'));
create or replace function public.reserve_iframe_extension(p_id uuid,p_parent uuid,p_method text,p_hash text,p_option text,p_label text,p_amount integer,p_previous timestamptz,p_new timestamptz)
returns boolean language plpgsql security invoker set search_path='' as $$
declare s public.parking_sessions%rowtype;
begin
select * into s from public.parking_sessions where id=p_parent for update;
if not found or s.status<>'active' or s.location_code<>'grant-garage' or s.clover_payment_id is null or s.expires_at<=now() or s.expires_at<>p_previous or p_new<=p_previous or p_amount<=0 then return false; end if;
if exists(select 1 from public.parking_session_extensions where parking_session_id=p_parent and status='pending' and (payment_attempt_id is not null or created_at>now()-interval '30 minutes')) then return false; end if;
insert into public.payment_attempts(id,division,session_id,payment_method,amount_cents,cancellation_secret_hash,status,charge_dispatched_at) values(p_id,'extension',p_id,p_method,p_amount,p_hash,'processing',now()) on conflict(id) do nothing;
if not found then return false; end if;
insert into public.parking_session_extensions(id,parking_session_id,payment_attempt_id,option_code,option_label,amount_cents,previous_expires_at,new_expires_at,status) values(p_id,p_parent,p_id,p_option,p_label,p_amount,p_previous,p_new,'pending');
return true;
end; $$;
create or replace function public.activate_iframe_extension(p_id uuid,p_charge text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare e public.parking_session_extensions%rowtype;
begin
select * into e from public.parking_session_extensions where payment_attempt_id=p_id and status='pending' for update;
if not found then return false; end if;
update public.parking_sessions set expires_at=e.new_expires_at,amount_cents=amount_cents+e.amount_cents,reminder_sent_at=null,reminder_claimed_at=null,updated_at=now() where id=e.parking_session_id and status='active' and expires_at=e.previous_expires_at;
if not found then return false; end if;
update public.parking_session_extensions set status='active',clover_payment_id=p_charge,paid_at=now(),updated_at=now() where id=e.id;
return true;
end; $$;
create or replace function public.record_iframe_extension_charge(p_id uuid,p_charge text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare a public.payment_attempts%rowtype;
begin
select * into a from public.payment_attempts where id=p_id for update;
if not found or a.division<>'extension' or a.status<>'processing' or coalesce(length(p_charge),0)=0 then return false; end if;
update public.payment_attempts set status='succeeded',charge_id=p_charge,charge_completed_at=now() where id=p_id;
if a.payment_method='apple' then return a.cancellation_requested_at is null; end if;
if not public.activate_iframe_extension(p_id,p_charge) then return false; end if;
update public.payment_attempts set finalized_at=now() where id=p_id;
return true;
end; $$;
revoke all on function public.reserve_iframe_extension(uuid,uuid,text,text,text,text,integer,timestamptz,timestamptz),public.activate_iframe_extension(uuid,text),public.record_iframe_extension_charge(uuid,text) from public,anon,authenticated;
grant execute on function public.reserve_iframe_extension(uuid,uuid,text,text,text,text,integer,timestamptz,timestamptz),public.activate_iframe_extension(uuid,text),public.record_iframe_extension_charge(uuid,text) to service_role;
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
elsif a.division='extension' then
if not public.activate_iframe_extension(a.id,a.charge_id) then raise exception 'Extension activation requires review'; end if;
else
update public.velor_bookings set status='paid',clover_payment_id=a.charge_id,paid_at=now(),updated_at=now()
where id=a.session_id and payment_attempt_id=a.id and status='pending';
end if;
if a.division<>'extension' and not found then raise exception 'Service state requires reconciliation'; end if;
update public.payment_attempts set finalized_at=now() where id=p_attempt_id;
return true;
end; $$;
revoke all on function public.finalize_apple_payment(uuid,text) from public,anon,authenticated;
grant execute on function public.finalize_apple_payment(uuid,text) to service_role;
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
elsif a.division='extension' then
 update public.parking_session_extensions set status='cancelled',updated_at=now()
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

commit;