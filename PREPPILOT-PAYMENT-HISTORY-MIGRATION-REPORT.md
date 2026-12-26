# Paystack payment-history migration audit and correction

## Findings (repository verified; production database not directly accessible)

Migration filename in the existing project: `database/2026_paystack_payment_attempts.sql`. The migration exists and is structurally complete for the current `_lib/paystack.js` implementation. It creates `public.paystack_payment_attempts` with the columns read/written by initialize, verify, webhook and history paths, an `auth_user_id, created_at DESC` index, enables RLS, revokes direct `anon` and `authenticated` access, and grants table access to `service_role`. It does not drop/alter any existing payment table/column, delete rows, replace `apply_payment`, or rewrite Premium profiles. `CREATE TABLE IF NOT EXISTS` preserves an existing same-named table; that also means an incompatible pre-existing schema must be inspected rather than assumed repaired.

The code's history endpoint is `functions/api/payments/paystack/history.js`, which requires a valid signed-in Supabase user and calls `listPaymentHistory` in `functions/_lib/paystack.js`. It selects only `reference, plan_code, amount_kobo, currency, status, created_at, updated_at, paid_at`, filters `auth_user_id=eq.<verified user UUID>`, orders newest first, and limits to 20. It does not return another user's rows. Since calls use service role, the SQL table intentionally has no browser-user SELECT policy; students access only their own rows through this filtered authenticated server endpoint. Supabase project administrators/service_role retain server/admin access. This code does not add a separate in-app administrator history endpoint.

The production message is emitted when the table REST call returns 404 or a recognized missing table/column/schema-cache code. It proves the deployed request cannot use the expected schema; it does **not** by itself prove whether the cause is unapplied migration, an incomplete schema, or Cloudflare's service-role URL/key binding pointing at another Supabase project. This workspace cannot query the production Supabase catalog. Run the read-only diagnostic `database/verify_paystack_payment_attempts.sql` against the project named by Cloudflare's `SUPABASE_URL` to resolve that uncertainty.

## Endpoint change
`functions/_lib/paystack.js` now classifies missing-table/missing-column PostgREST errors by status and provider code (404, PGRST204/PGRST205, 42P01/42703, schema-cache missing table/column). A generic 400 constraint/input failure is no longer mislabeled as an unapplied migration. Supabase credential rejection points admins to check that `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` belong to the same project. Error details/codes from PostgREST are not exposed to students. Existing 404 migration failures still receive a useful 503 message.

No SQL data change was executed. No Paystack initialization, verification, webhook-signature, amount validation, or Premium activation security was weakened. A missing attempt table still blocks checkout initialization because attempt persistence happens before contacting Paystack; that is intentionally preserved to avoid untracked charges.

## Changed files
- `functions/_lib/paystack.js` — precise schema-vs-generic REST failure diagnosis for payment-attempt writes/reads/history.
- `functions/api/payments/paystack/history.js` — inspected; no code change needed.
- `tests/paystack.test.js` — tests owner filtering, 20-row endpoint contract, safe missing-schema message, no Paystack initialization when attempt table is absent, successful verified activation, failed-payment non-activation, and webhook HMAC.
- `database/verify_paystack_payment_attempts.sql` (new) — read-only schema/index/RLS/grant diagnostic.
- Existing `database/2026_paystack_payment_attempts.sql` is unchanged and included for review.

No Cloudflare setting or secret was changed. No production DB was modified. Branding/logo and app-shell files from the same requested audit remain included because they were already implemented in this same task; no dashboard CSS or Tutor behavior changes were made for the payment migration fix.

## Safe application steps
1. In Supabase Dashboard, select the project whose project URL matches Cloudflare `SUPABASE_URL` (source client currently uses `https://leblwhnkcwlhmcjjhtse.supabase.co`). Do not share any key.
2. In SQL Editor run the read-only `database/verify_paystack_payment_attempts.sql` first. Confirm columns/index/RLS/grants match the existing migration and no same-named table has a conflicting schema.
3. If the relation is absent, inspect and apply the existing additive `database/2026_paystack_payment_attempts.sql` through the established migration procedure. If table exists but is incomplete, stop and review exact existing columns/data before any change; do not blindly rerun/replace it.
4. Verify Cloudflare `SUPABASE_SERVICE_ROLE_KEY` is the matching project credential, server-side only. `SUPABASE_ANON_KEY` should also match the browser project. Never put service-role or Paystack secrets in front-end code.
5. Verify the pre-existing `public.apply_payment` RPC separately before a real production transaction; the attempt-history migration does not create/replace it.
6. In Pages Preview, test history with separate test users, initialization, cancellation, verification and webhook using Paystack Test Mode. Confirm server verification controls activation. No real charge should be used for smoke testing.

## Verification
`npm run check`: passed. `npm test`: 31/31 passed. `npm run build`: passed; 61 JS files, 39 HTML pages and 122 static assets staged. Payment tests are mocked unit/integration-function tests, not access to the production database or Paystack.

## Still unverified / release status
The actual production table, policies/grants and Cloudflare binding values have not been directly inspected. No SQL migration was applied and no live checkout/webhook was exercised. Therefore the code correction is locally ready for review, but payment is not certified fixed or ready for production until the read-only inspection, authorized migration/config check, and Preview Test Mode flow succeed. No deployment was made.
