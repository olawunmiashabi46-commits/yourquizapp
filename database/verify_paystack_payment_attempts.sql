-- Read-only diagnostic for the existing Paystack payment-history migration.
-- Run in the SQL Editor of the Supabase project used by Cloudflare Pages.
-- This file performs SELECTs only; it changes no tables, grants, policies, or rows.

-- 1) Table existence and RLS state.
select
  n.nspname as schema_name,
  c.relname as table_name,
  c.relrowsecurity as row_level_security_enabled,
  c.relforcerowsecurity as row_level_security_forced
from pg_class c
join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname = 'paystack_payment_attempts';

-- 2) Columns required by the current Paystack backend.
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema = 'public'
  and table_name = 'paystack_payment_attempts'
order by ordinal_position;

-- 3) Primary/unique/index definitions, including the user-history index.
select indexname, indexdef
from pg_indexes
where schemaname = 'public'
  and tablename = 'paystack_payment_attempts'
order by indexname;

-- 4) RLS policies. The intended design is no anon/authenticated table policy:
-- browser users go through the authenticated server endpoint; service_role is
-- granted table access and the endpoint filters auth_user_id to the verified user.
select policyname, roles, cmd, qual, with_check
from pg_policies
where schemaname = 'public'
  and tablename = 'paystack_payment_attempts'
order by policyname;

-- 5) Table privileges. Expected: service_role has required privileges;
-- anon/authenticated have none. Supabase project owners retain their admin access.
select grantee, privilege_type
from information_schema.table_privileges
where table_schema = 'public'
  and table_name = 'paystack_payment_attempts'
order by grantee, privilege_type;
