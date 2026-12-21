# Cloudflare Pages environment setup — PrepPilot

This guide is for the existing PrepPilot Pages project connected to `olawunmiashabi46-commits/yourquizapp` on production branch `main`. Do not paste keys into Arena, source files, GitHub, browser developer tools, screenshots or support tickets.

## 1. Where to enter variables

Cloudflare Dashboard → **Workers & Pages** → your existing PrepPilot Pages project → **Settings** → **Variables and Secrets**. Configure Preview first, validate with a test account, then set Production intentionally. Use Cloudflare's Secret type for private credentials. Do not put secrets in a `NEXT_PUBLIC_`/`VITE_` variable, HTML, JavaScript, or static build output. Local Wrangler values belong in an ignored `.dev.vars`, never committed.

## 2. Verified project variable names

| Variable | Needed for | Cloudflare type / note |
|---|---|---|
| `SUPABASE_URL` | Existing Supabase auth/profile access and payment Functions | Text; the existing Supabase project URL |
| `SUPABASE_ANON_KEY` | Authenticated user validation; Tutor uses the student's access token | Text; use the existing project's publishable/anon key, never service-role |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side payment attempt storage/profile lookup/RPC | **Secret**, highly privileged; Pages Functions only |
| `PAYSTACK_SECRET_KEY` | Paystack initialize/verify API calls | **Secret**, server-side only |
| `PAYSTACK_PUBLIC_KEY` | Optional mode cross-check in current redirect checkout | Text/public credential; must match secret key mode. Current redirect flow does not expose/use it in browser |
| `PAYSTACK_WEBHOOK_SECRET` | Current timestamped `Paystack-Signature` verification | **Secret**; use webhook signing secret/config from Paystack API settings, not a guessed value |
| `OPENAI_API_KEY` | Premium Tutor provider calls | **Secret**, server-only |
| `OPENAI_MODEL` | Tutor model selector | Text; exact model ID allowed for your OpenAI API project |
| `ADMIN_PASS_KEY` | Existing admin login Function | **Secret** |

The exact Supabase names above are used in the current Functions. Tutor requests fail with a useful unavailable response if configuration is missing; the static application build does not require secrets. The Paystack service fails closed if Paystack/Supabase settings or payment-history storage are absent.

## 3. Find Paystack Test Mode keys (do not share them)

1. Sign in to the Paystack Dashboard for the correct business account.
2. Use the dashboard's **Test Mode** toggle/switch before opening **Settings → API Keys & Webhooks** (labels can vary by dashboard revision).
3. Confirm the page visibly says **Test Mode**. Copy that environment's **Public Key** and **Secret Key** directly into the matching Preview settings in Cloudflare. Test public keys start `pk_test_`; test secret keys start `sk_test_`.
4. Never put the secret in frontend code, a repository, this chat, or a browser setting. The app's server checks the secret's prefix and rejects a mismatched public-key mode if one was entered.
5. The `PAYSTACK_WEBHOOK_SECRET` must be obtained from the Paystack webhook/API configuration presented by the account. Do not assume it equals the API secret key. Configure the deployed webhook URL as `https://YOUR-PAGES-DOMAIN/api/payments/paystack/webhook`, using the actual Pages domain. Select events `charge.success` and `charge.failed` if the dashboard offers event selection.
6. The webhook handler checks the raw body signature before parsing, rejects stale/invalid timestamped signatures, then performs Paystack's server-side transaction verification before any subscription RPC. Confirm the signature format and webhook signing secret against the current Paystack dashboard/docs before enabling the webhook. Requests that cannot be verified are rejected.
7. Use Paystack's official test cards/instructions and safe test accounts only after the Supabase schema/RPC prerequisites in the deployment guide have been verified. Avoid real charges. Confirm success, decline, cancelled/abandoned checkout, duplicate callback and webhook retry behavior before production.

Paystack commonly labels key pairs by mode: `pk_test_`/`sk_test_` are test; `pk_live_`/`sk_live_` are live. If prefixes and dashboard mode disagree, stop and do not configure them.

## 4. OpenAI Tutor variables

Create/choose an OpenAI API key in the intended API project and add `OPENAI_API_KEY` as a Cloudflare Secret and `OPENAI_MODEL` as text. Do not use a ChatGPT login password or share the API key. Configure Preview first and use only an approved model ID. The key must remain in Pages Functions; the browser calls the PrepPilot Tutor endpoint, not OpenAI directly. No OpenAI key is currently configured or tested here.

## 5. Database gate before enabling payment

The additive migration is `database/2026_paystack_payment_attempts.sql`. Review it against your real Supabase schema before applying. This workspace does not contain the deployed `apply_payment` function definition and did not connect to the production database. An administrator must verify that RPC's exact signature, reference idempotency, supported plans, expiry handling, and behavior for repeated calls before enabling Paystack activation. Apply and validate the migration in a safe Supabase project first. The migration does not modify or delete old payment records/tables or the RPC.

## 6. Later switch to Live Mode (only after Paystack grants approval)

Do not do this now. After the account is formally enabled for Live Mode and the site owner approves:

1. Complete and document Test Mode end-to-end tests first, including webhook verification and duplicate/idempotency checks.
2. In Paystack Dashboard, explicitly switch to **Live Mode**, then retrieve the Live pair. Confirm `pk_live_` and `sk_live_` prefixes. Do not copy Test credentials into Production.
3. In Cloudflare Production variables, replace `PAYSTACK_SECRET_KEY` with the Live secret and, if configured, `PAYSTACK_PUBLIC_KEY` with the Live public key. Replace `PAYSTACK_WEBHOOK_SECRET` with the Live webhook signing secret configured for the Production webhook endpoint. Keep Preview on Test keys.
4. Save as Cloudflare Secrets and redeploy. Do not print keys into build logs. Verify production bindings' environment/mode using a controlled owner check; do not run a real charge as a smoke test.
5. Keep rotation/revocation access available. If keys are exposed, revoke/rotate in Paystack and update Cloudflare immediately. Never switch mode just by changing the key prefix manually.
