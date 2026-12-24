# PrepPilot branding and Paystack investigation

Date: 2026-12-15. Inspected the current repository source, Paystack Pages Functions, client checkout/callback scripts, payment SQL migration, Cloudflare setup notes, PWA registration/manifest, app-route HTML and logo assets. No production connection or secrets were accessed.

## Brand/logo findings and implementation
The official repository logo is `icons/preppilot.svg` (also used by the existing PWA manifest/icons). Most authenticated pages did not declare a favicon; the logo/brand header was missing on multiple protected student/educator routes, and existing text headers often linked back to the public landing page instead of the signed-in workspace.

- Added a shared authenticated app shell for protected pages without an existing page header. It links the official SVG and the account-appropriate dashboard.
- Existing `.site-header` brand links now use the correct student/educator dashboard destination and display the official SVG; existing dashboard and Tutor marks use the same SVG. The Tutor brand now links to the student dashboard.
- Added the official SVG favicon link to all root HTML pages lacking one; the landing page already had it. `pwa-register.js` retains a runtime favicon fallback and loads the shared shell on protected routes.
- The shell is ordinary sticky-in-flow navigation and preserves page content/controls. Existing service-worker registration and offline behavior remain in place.

Static verification: inspected 39 root HTML files; all reference the official logo as favicon (index already did), and all 19 protected routes load `pwa-register.js`, which activates the shell. This is source/build verification, not a browser/network/device visual test.

## Paystack error: evidence and actual cause
The screenshot's precise message is generated server-side by `functions/_lib/paystack.js` when the Supabase REST call for `paystack_payment_attempts` returns HTTP 400 or 404. Both the frontend initialization and history endpoint need this table. Checkout initialization writes the attempt **before** it contacts Paystack, so if that table is absent, no Paystack checkout session can be created; the red status shown is not a callback/verification or Paystack card-decline message.

The repository contains the additive table migration `database/2026_paystack_payment_attempts.sql`. Deployment notes mark it unapplied. The most likely direct cause is that the target Supabase project has not had this table migration applied. A wrong Cloudflare `SUPABASE_URL` or `SUPABASE_SERVICE_ROLE_KEY` project binding could produce the same table-not-found symptom, so confirm both point at the same Supabase project used by `script/supabase.js` before concluding the DB migration alone is the only issue. The source's expected project URL is `https://leblwhnkcwlhmcjjhtse.supabase.co`; the Cloudflare environment values themselves are not visible to this workspace.

No code bypass was added: skipping attempt persistence would undermine payment audit/idempotency controls. No attempt was made to activate Premium from the browser callback. The existing server Paystack initialize/verify/webhook flow and signature verification remain unchanged. The callback is built from the incoming request origin and `/payment-result.html`; there is no hard-coded old Vercel callback in this Paystack initializer.

### Required configuration/database actions
- No new Cloudflare variable name is indicated by this exact screenshot. Confirm `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in the existing `prep-pilot-app` Pages bindings target the same Supabase project as the browser client. Never paste the service-role or Paystack secret into Git or chat.
- The Premium server also requires `SUPABASE_ANON_KEY` (same project), `PAYSTACK_SECRET_KEY` (server Secret; correct test/live mode), and if timestamped Paystack webhooks are used, `PAYSTACK_WEBHOOK_SECRET` (server Secret). `PAYSTACK_PUBLIC_KEY` is optional and only used for key-mode consistency. Existing environment inventory is in `CLOUDFLARE-ENVIRONMENT-SETUP.md`.
- Have the database administrator inspect and, if appropriate for the target project, apply the existing additive migration `database/2026_paystack_payment_attempts.sql` through the established Supabase migration process. It creates the server-only attempt table/RLS permissions and does not define/replace `apply_payment`. Verify the deployed `apply_payment` RPC independently before live activation. No SQL was run and no database was modified by this work.

## Changed files
- `script/app-shell.js` (new): shared logo/header behavior for authenticated app routes.
- `style/app-shell.css` (new): shared header styling and sticky navigation behavior.
- `pwa-register.js`: app shell loader and favicon runtime fallback; service-worker behavior retained.
- `script/web-assistant.js`: use official SVG mark and link Tutor brand to dashboard.
- `dashboard.html`: make PrepPilot dashboard brand mark/link a dashboard home link and add static favicon.
- 37 other root HTML pages: add official SVG favicon declarations (38 total changed HTML pages including dashboard; `index.html` already had one).
- `package.json`: syntax-check the new app-shell script.
- `tests/responsive.test.js`: assert the logo/favicon/app-shell setup.

No payment server or SQL file was modified. No auth, student record, Premium activation, payment verification, webhook, Gemini or database implementation was weakened or removed.

## Checks performed
- `npm run check`: passed.
- `npm test`: passed, 28/28, including existing payment tests for server-priced initialization, verified activation, failure non-activation and webhook signature validation.
- `npm run build`: passed; 61 JS files, 39 HTML pages, 122 static assets staged.
- Static route check: 39 HTML pages, zero missing official-logo favicon references after accounting for index's relative path; 19 protected routes all load the PWA/app-shell trigger.

## Not tested / remaining release blockers
- No actual browser rendered page, desktop/mobile viewport, Android/iOS installed PWA, live Cloudflare route, Supabase schema, Paystack API, webhook delivery or transaction was tested here.
- The screenshot confirms the payment-history endpoint is failing in production, but Cloudflare env bindings cannot be inspected from this workspace. Therefore cannot prove whether the production project binding is correct.
- Payment is **not considered fixed or ready for production** until correct Supabase project bindings are verified, the migration is authorized/applied safely, the existing RPC is verified, then Preview initialization/history/verify/webhook flows are tested using Paystack Test Mode. Do not promote production based solely on these local mock tests.
