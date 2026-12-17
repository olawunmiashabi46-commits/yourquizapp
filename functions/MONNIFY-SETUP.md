# Monnify sandbox setup (Cloudflare Pages Functions)

The payment functions are server-side only and use Monnify's hosted checkout. Do not put API keys in HTML, JavaScript bundles, or chat.

## Cloudflare Pages secrets / variables

Set these in the Pages project settings, then repeat with live credentials only after sandbox tests pass:

- `MONNIFY_BASE_URL=https://sandbox.monnify.com` (ordinary variable)
- `MONNIFY_API_KEY` (secret)
- `MONNIFY_SECRET_KEY` (secret)
- `MONNIFY_CONTRACT_CODE` (secret or protected variable)
- `SUPABASE_URL` (ordinary variable)
- `SUPABASE_ANON_KEY` (ordinary variable)
- `SUPABASE_SERVICE_ROLE_KEY` (secret)

The integration only accepts fixed server-side plan amounts: student Premium ₦5,000 and educator Premium ₦10,000. The browser can request a plan code but cannot supply or alter the amount or account ID. The server checks the signed-in user's confirmed email and profile, initializes Monnify checkout, and redirects back to `payment-result.html`. That page requests a second server-side verification. A Monnify webhook independently verifies the transaction and calls the existing idempotent `apply_payment` RPC, covering customers who close the browser after paying.

## Monnify merchant dashboard

1. Create/verify a merchant account and obtain sandbox API key, secret, and contract code.
2. Configure the transaction-completion webhook as `https://YOUR-CLOUDFLARE-PAGES-HOST/api/payments/monnify/webhook`.
3. Keep `MONNIFY_BASE_URL` on sandbox while testing. Do not enter live credentials until sandbox payment, cancelled payment, duplicate webhook, and mismatched-amount tests pass.
4. The production webhook must send the `monnify-signature` HMAC header. Production requests without a valid signature are rejected. The transaction is also looked up with Monnify before any plan is applied.

## Before enabling this in production

- Confirm the deployed Supabase `apply_payment` RPC accepts these plan codes/amounts and remains idempotent for repeat references.
- Verify the database price checks match the product's approved prices.
- Confirm the Monnify redirect URL is allowed and the deployed Cloudflare Functions can reach Supabase and Monnify.
- Test with a dedicated student and educator account; never run a live charge as a test.
- Review refunds, charge reversals, support contact, tax, and the revised Terms/Privacy notice.

The function endpoints cannot work in a plain static file preview; run them with Cloudflare Pages Functions/Wrangler and sandbox credentials. No secret value belongs in this file.
