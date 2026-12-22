# PrepPilot environment setup and Vercel-to-Cloudflare checklist

This guide is for the existing Cloudflare Pages project `prep-pilot-app` and existing repo `olawunmiashabi46-commits/yourquizapp` on `main`. Keep your Vercel project and its variables intact until you have confirmed Cloudflare works. I cannot read your Vercel dashboard values from this project workspace; do not paste keys into this conversation.

## Exact variable inventory from current source

| Name | Used by this project | Where / classification | Required when |
|---|---|---|---|
| `SUPABASE_URL` | `/api/session`, protected-page middleware, Tutor and payment Functions | Cloudflare Pages text variable (project URL) | **Required** for protected pages/login hand-off and backend features |
| `SUPABASE_ANON_KEY` | `/api/session`, middleware profile checks, Tutor, payment auth | Cloudflare Pages text variable; publishable/anon key, not service-role | **Required** for protected pages and backend auth |
| `SUPABASE_SERVICE_ROLE_KEY` | Paystack profile/history/payment-attempt/RPC access | Cloudflare **Secret**, high privilege, server only | Required for Paystack payment backend; not needed for public homepage or page session alone |
| `PAYSTACK_SECRET_KEY` | Paystack initialize and verify API calls; legacy webhook-signature fallback | Cloudflare **Secret**, server only | Required to start/verify Paystack payment |
| `PAYSTACK_PUBLIC_KEY` | Optional test/live mode consistency check | Public credential; Cloudflare text variable, not currently sent to browser | Optional; if set, prefix/mode must match secret |
| `PAYSTACK_WEBHOOK_SECRET` | Timestamped `Paystack-Signature` webhook validation | Cloudflare **Secret**, webhook signing credential from the Paystack configuration | Required for the timestamped signature path; handler also supports the legacy header signed with `PAYSTACK_SECRET_KEY` |
| `AI_PROVIDER` | Selects the server-side AI adapter (`gemini`) | Cloudflare text variable | Set to `gemini` for Premium AI Tutor |
| `GEMINI_API_KEY` | Gemini `generateContent` call inside Tutor Function | Cloudflare **Secret**, server only | Required for AI Tutor; use an AI Studio project still on Free Tier |
| `GEMINI_MODEL` | Gemini model selection; default `gemini-3.5-flash-lite` | Cloudflare text variable | Set to a model currently enabled on the Free Tier project |
| `ADMIN_PASS_KEY` | Existing `/api/admin-login` | Cloudflare **Secret** | Needed only for the existing admin pass-key feature |

The current browser Supabase client also has its Supabase project URL and publishable key embedded in `script/supabase.js`. A publishable/anon key is expected to be public; it is not the service-role key. The session/middleware/backend Functions also need `SUPABASE_URL` and `SUPABASE_ANON_KEY` as Cloudflare bindings. Do not place `SUPABASE_SERVICE_ROLE_KEY` in `script/supabase.js` or any browser code.

### Legacy provider variables (not for the current Premium flow)

`FLW_SECRET_KEY`, `FLW_SECRET_HASH`, `MONNIFY_API_KEY`, `MONNIFY_SECRET_KEY`, `MONNIFY_CONTRACT_CODE`, and `MONNIFY_BASE_URL` appear in preserved legacy provider Functions/docs. Current Premium UI does not call them. Do not configure them for Paystack. Do not delete them from Vercel until you confirm they are not shared with any other app/environment.

No Brevo API variable is read by the current Pages Functions: email delivery configuration is handled in Supabase/database setup, not by this Pages app environment.

## Step-by-step: copy variables safely from Vercel to Cloudflare

1. Open Vercel Dashboard → your existing PrepPilot project → **Settings → Environment Variables**. Do not delete, rotate, or edit them yet.
2. Identify values by **variable name** using the inventory above. Check each Vercel entry's environment scope (Production/Preview/Development) and record locally which environments have it. Never send the values to me or paste them into a source file.
3. Open Cloudflare Dashboard → **Workers & Pages → `prep-pilot-app` → Settings → Variables and Secrets**.
4. Start with Preview. Add `SUPABASE_URL` and `SUPABASE_ANON_KEY` as text values. These should identify the same Supabase project currently hardcoded in `script/supabase.js`; do not use service_role as the anon key.
5. Add `SUPABASE_SERVICE_ROLE_KEY` as a Secret only if payment backend operations are being tested, and only after confirming it is the correct Supabase service-role secret. It must stay server-side.
6. Add `ADMIN_PASS_KEY` as a Secret if you use the existing admin-login endpoint. No admin key is required for student login itself.
7. For Premium AI Tutor, configure `AI_PROVIDER=gemini`, `GEMINI_MODEL=gemini-3.5-flash-lite`, and `GEMINI_API_KEY` (Secret) only after confirming the AI Studio project is on the Free Tier. No OpenAI provider is called or used as fallback. The Tutor reports a clear setup error if the Gemini key/model is missing.
8. Add Paystack Test Mode settings only for payment testing: `PAYSTACK_SECRET_KEY` as Secret, optional `PAYSTACK_PUBLIC_KEY` as text, and `PAYSTACK_WEBHOOK_SECRET` as Secret when using Paystack's timestamped webhook signature. Keep matching Test Mode values in Preview only. No keys are included in this project archive.
9. Save and trigger a new Pages deployment so Functions get the bindings. Test login, return-to-page, log out, direct protected page redirect, and public homepage. A proper deployment must be HTTPS for the `Secure` session cookie.
10. After you confirm the intended Cloudflare environment works, decide separately whether Vercel is still used. Only then may you remove old values from Vercel yourself. Do not delete the Vercel project or its variables as part of this work.

Values that were not present in the Vercel dashboard cannot be inferred from the source. This workspace cannot tell you which variables are currently set there or copy them automatically. There may also be old provider variables in Vercel; retain until you confirm their use.

## Locate Paystack Test Mode keys

1. Sign in to the correct Paystack Dashboard.
2. Switch the dashboard explicitly to **Test Mode** before opening **Settings → API Keys & Webhooks** (names can shift slightly with dashboard revisions).
3. Confirm the dashboard labels the environment Test Mode. Copy its Test Public Key (prefix normally `pk_test_`) and Test Secret Key (prefix normally `sk_test_`) directly into Cloudflare Preview settings.
4. Put the secret in Cloudflare's Secret field, not in GitHub, HTML/JS, screenshots, browser developer tools or chat. The current redirect checkout does not expose or need the public key in browser code.
5. For the webhook, use the signing secret/credential shown by the current Paystack dashboard/API configuration; do not assume it is identical to the API secret. Set the webhook URL to `https://YOUR-PAGES-DOMAIN/api/payments/paystack/webhook`, and subscribe to `charge.success` and `charge.failed` if offered. Confirm the exact current Paystack signature format and signing-key setting before activating it.
6. Check that Test credentials do not have live prefixes. Stop if dashboard mode and key prefixes disagree. Test only with Paystack's official test instructions/accounts after the Supabase schema/RPC gate in `CLOUDFLARE-DEPLOYMENT.md` is cleared.

## Gemini Free Tier setup

Follow `AI-TUTOR-SETUP.md`. Add `AI_PROVIDER=gemini` and `GEMINI_MODEL=gemini-3.5-flash-lite` as text, and `GEMINI_API_KEY` as a Cloudflare Secret. Confirm the AI Studio project remains on the Free Tier and do not link billing or purchase credits. Google's Free Tier may use submitted prompts to improve its products; the Tutor interface and Privacy notice disclose this and advise students not to submit sensitive personal data.

## Later Test-to-Live Paystack change

Do not switch now. After Paystack formally grants Live Mode and you approve the release, complete safe Test Mode checks first, then switch to Live Mode in Paystack, retrieve the new Live key pair, and replace the corresponding Production Cloudflare variables with `pk_live_` / `sk_live_` values and that environment's webhook signing secret. Keep Preview on Test credentials. Save as Cloudflare Secret where applicable and redeploy. Never manually alter a key or test with real charges as a smoke test.

## Database prerequisite

The new `paystack_payment_attempts` migration is additive and unapplied. Verify the existing `apply_payment` RPC, amount/plan parameter names, idempotency, and two-month expiration in a safe Supabase project before enabling activation. Existing tables/records have not been changed.
