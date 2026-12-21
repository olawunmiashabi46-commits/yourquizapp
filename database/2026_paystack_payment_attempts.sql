-- Additive PrepPilot Paystack transaction-history store.
-- REVIEW before applying: this creates a new table only; it does not alter,
-- delete, or rewrite students, educators, prior payment rows, or apply_payment.
-- Confirm no existing public.paystack_payment_attempts table has a different schema.

create table if not exists public.paystack_payment_attempts (
  provider text not null default 'paystack' check (provider = 'paystack'),
  reference text primary key,
  auth_user_id uuid not null references auth.users(id) on delete cascade,
  account_id text not null,
  account_type text not null check (account_type in ('student', 'educator')),
  plan_code text not null check (plan_code in ('student_premium', 'educator_premium')),
  customer_email text not null,
  amount_kobo bigint not null check (amount_kobo > 0),
  currency text not null check (currency = 'NGN'),
  status text not null check (status in ('initialized', 'initialization_failed', 'pending', 'processing', 'success', 'failed', 'abandoned', 'cancelled')),
  provider_transaction_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  processing_started_at timestamptz,
  paid_at timestamptz
);

create index if not exists paystack_payment_attempts_owner_created_idx
  on public.paystack_payment_attempts (auth_user_id, created_at desc);

alter table public.paystack_payment_attempts enable row level security;
revoke all on public.paystack_payment_attempts from anon, authenticated;
grant all on public.paystack_payment_attempts to service_role;

comment on table public.paystack_payment_attempts is
  'Server-only Paystack checkout attempts and verified outcomes. Premium activation remains handled by the existing idempotent apply_payment RPC.';
