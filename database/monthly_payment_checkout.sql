begin;
alter table public.monthly_parking_applications
 add column if not exists payment_token_hash text check (payment_token_hash is null or payment_token_hash ~ '^[a-f0-9]{64}$'),
 add column if not exists monthly_payment_state text not null default 'not_started' check (monthly_payment_state in ('not_started','charging','paid','review')),
 add column if not exists monthly_payment_attempt_id uuid,
 add column if not exists monthly_clover_payment_id text,
 add column if not exists monthly_paid_at timestamptz;
create unique index if not exists monthly_payment_token_hash_idx on public.monthly_parking_applications(payment_token_hash) where payment_token_hash is not null;
create unique index if not exists monthly_clover_payment_id_idx on public.monthly_parking_applications(monthly_clover_payment_id) where monthly_clover_payment_id is not null;
commit;
