# PrepPilot — Cloudflare Pages deployment

**Repository requested:** `olawunmiashabi46-commits/yourquizapp` · **production branch:** `main`  
**Cloudflare Pages settings:** Framework preset `None`; root directory repository root; build command `npm run build`; output directory `dist`. Pages Functions live in the root `functions/` directory.

> This workspace has no Git remote. No GitHub push or Cloudflare deployment was performed. The user must upload/commit these changes to the existing repository; no previous generated files are assumed uploaded.

## Project and build

This existing PrepPilot application is a multi-page static HTML/CSS/JavaScript project; it is not converted to a new app. `npm run build` runs static validation plus mocked Paystack route tests, then stages deployable assets into `dist/`. Cloudflare Pages discovers Functions from root `functions/`; `_routes.json` limits functions to `/api/*`. Real HTML files serve normal page URLs; no SPA fallback is required. Keep `_routes.json`, `functions/`, `version.json`, PWA manifest/service worker and icons in the repository.

## Functions

| Function source | URL | Purpose |
|---|---|---|
| `functions/api/tutor.js` | `/api/tutor` | Server-side OpenAI Tutor, if configured |
| `functions/api/admin-login.js` | `/api/admin-login` | Existing server-side admin login |
| `functions/api/payments/paystack/initialize.js` | `/api/payments/paystack/initialize` | Authenticated, fixed-price checkout initialization |
| `functions/api/payments/paystack/verify.js` | `/api/payments/paystack/verify` | Authenticated server-side Paystack verification and activation |
| `functions/api/payments/paystack/webhook.js` | `/api/payments/paystack/webhook` | Signed Paystack webhook; provider verification before activation |
| `functions/api/payments/paystack/history.js` | `/api/payments/paystack/history` | Signed-in account's recent attempts |

Old Flutterwave and Monnify handlers remain in source for preservation/reference, but the Premium UI now calls Paystack only. They are not the active checkout and their credentials should not be configured for this flow. Their handlers still exist under `/api/payments/flutterwave/*` and `/api/payments/monnify/*`; consider separately removing them only after confirming there is no historical consumer.

## Build and local checks

From repository root run:

```sh
npm run check
npm test
npm run build
```

For a local Pages preview, use Wrangler Pages with `dist/` as output and root `functions/`. Only use safe local Test Mode credentials in ignored `.dev.vars`; never commit it. No real service credentials or real Paystack transaction was used in the automated mocked route tests.

## Upload and deploy to the existing GitHub repository

1. Download the supplied updated ZIP, or copy the changed files into your existing clone of `olawunmiashabi46-commits/yourquizapp`. The archive contains project-root files, not a nested duplicate app.
2. Ensure the clone's current branch is `main`. Do not upload `.env`, `.dev.vars`, credentials, `node_modules/`, caches or `dist/`.
3. Review the changed-file list delivered with this preparation, run the three commands above, then commit and push to the existing repository using your normal Git workflow.
4. In Cloudflare, verify Pages Git integration points at this exact repository and production branch `main`; set root directory to repository root, preset None, command `npm run build`, output `dist`.
5. Wait for the latest `main` commit's Pages deployment to finish. Compare the commit SHA in Cloudflare's deployment details with GitHub `main`; inspect the build log for success.
6. Open `/version.json` and verify its build marker matches the prepared source, and hard refresh the home page. A matching marker plus commit SHA confirms the uploaded version; the prior local preparation marker alone is not evidence of deployment.

## Secrets and environment

Add bindings separately for Preview and Production in Pages **Settings → Variables and Secrets**. See `CLOUDFLARE-ENVIRONMENT-SETUP.md` for required names, secret classification, Test Mode key discovery, webhook setup, and safe later Live Mode switching. A binding update may require a new deployment. This app must remain buildable when optional OpenAI/Paystack settings are absent.

## Supabase prerequisite and migration gate

The new attempt-history table is an additive migration at `database/2026_paystack_payment_attempts.sql`. This workspace did not include a source definition for `apply_payment`, nor a confirmed deployed schema/RPC definition; therefore the RPC's exact idempotency, parameter names, return shape, and assumptions about legacy provider/reference remain **unverified**. The integration reuses the existing call shape used by prior provider libraries, but do not enable payment activation in Production until an administrator verifies `apply_payment` source and test behavior, and reviews/applies the additive migration in a safe Supabase environment. The migration neither modifies existing payment tables nor changes the RPC. It creates the new table with RLS and service-role-only access.

Before applying, inspect Supabase's existing schema for a table of the same name and verify that `students`/`educators` profile keys match the inspected application code. Do not apply blindly to production. Do not claim a Supabase migration has been applied: it has not.

## Not performed / not confirmed

- No GitHub push, Cloudflare deployment, production DB change, account setting change or payment was performed.
- No live Supabase schema/RPC was inspected; `apply_payment` compatibility and database migration remain operator gates.
- Paystack and OpenAI credentials were not supplied/configured. No external service transaction/model call was made. Unit tests use a local mock backend only.
- Legacy provider handlers have not been deleted and are not invoked by the updated Premium UI.
