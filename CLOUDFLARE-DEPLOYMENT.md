# PrepPilot — Cloudflare Pages deployment

**Existing Pages project:** `prep-pilot-app`  
**Existing GitHub repository/branch:** `olawunmiashabi46-commits/yourquizapp` · `main`  
**Framework preset:** None · **Root directory:** repository root · **Build command:** `npm run build` · **Output directory:** `dist`

No new repository or Pages project is needed. This workspace has no Git remote, so no push or deployment was performed and earlier generated files are not assumed to be in GitHub.

## How protected page navigation works

Root `functions/_middleware.js` checks student/educator protected page requests, including Cloudflare's clean URL forms (for example `/novel` and `/dashboard`) and `.html` forms. It requires a short-lived HttpOnly `pp_page_session` cookie, validates it against Supabase Auth, checks that the signed-in user has the appropriate student/educator profile, and redirects unauthenticated direct page requests to `login.html?next=...`. `/api/session` validates a Supabase bearer session and issues/clears that cookie. The client guard provides an additional role/profile check and preserves a safe return target after login.

The cookie protects page delivery, while each data operation still needs Supabase RLS or an authenticated Function. Public static assets (including app JavaScript/CSS) are not confidential. Do not store private learning records in static files. Confirm the existing Supabase RLS policies permit an authenticated student/educator to read only their own profile/data. This change does not alter the database.

`_routes.json` includes `/api/*` and the protected clean/`.html` page URLs so Pages invokes middleware/Functions on the correct routes. Keep `functions/` at repository root. Static CSS/JS/images continue to be served from `dist/`.

## Pages Functions

| Function source | URL | Purpose |
|---|---|---|
| `functions/_middleware.js` | Protected page routes | Auth/session and student/educator role gate |
| `functions/api/session.js` | `/api/session` | Supabase-validated short-lived HttpOnly page session; POST set / DELETE clear |
| `functions/api/tutor.js` | `/api/tutor` | Premium-only Gemini Free Tier Tutor; server-side API key |
| `functions/api/admin-login.js` | `/api/admin-login` | Existing admin pass-key endpoint |
| `functions/api/payments/paystack/initialize.js` | `/api/payments/paystack/initialize` | Signed-in fixed-price checkout setup |
| `functions/api/payments/paystack/verify.js` | `/api/payments/paystack/verify` | Authenticated Paystack server verification and activation request |
| `functions/api/payments/paystack/webhook.js` | `/api/payments/paystack/webhook` | Paystack-signed webhook, followed by provider-side transaction verification |
| `functions/api/payments/paystack/history.js` | `/api/payments/paystack/history` | Signed-in account's payment attempt history |

The old Flutterwave and Monnify route/helper files remain for preservation/reference; current Premium UI uses Paystack. Their variables are not needed for the current Paystack flow. Do not remove old provider variables from Vercel until you have separately confirmed no other environment/project is using them.

## Build and local checks

From the repository root:

```sh
npm run check
npm test
npm run build
```

`npm run build` validates the app, Pages routes and Functions, runs mocked integration tests, injects the shared responsive-safety stylesheet into every built HTML page, adds build-ID query versions to local CSS/JS references, and stages `_headers` plus deployable assets in `dist/`. Static content is set to revalidate; HTML and service-worker responses are no-store/no-cache. The service worker uses network-first while online and Cache Storage only as offline fallback. The prepared build marker is `PP-CF-20261215.6`. The `functions/` directory remains at repository root. For a local Pages preview, use Wrangler Pages with `dist/` and root `functions/`; use ignored `.dev.vars` only for local test values. The tests do not make real Supabase, Paystack, or Gemini calls.

## Upload and deploy to the existing GitHub repository

1. Download the supplied updated ZIP or copy its changed files into the root of your existing local clone of `olawunmiashabi46-commits/yourquizapp`. The ZIP contains project-root files; it is not a new nested project.
2. Check out `main` and review the changes. Never copy `.env`, `.dev.vars`, keys, `node_modules/`, `.wrangler/`, or generated `dist/` to GitHub.
3. Run the three commands above; commit and push to the existing repository's `main` branch using your own GitHub workflow.
4. In Cloudflare Dashboard → Workers & Pages → `prep-pilot-app` → Settings → Builds & deployments, verify Git repository is the existing repo and production branch is `main`. Use root directory, Framework preset None, `npm run build`, output `dist`.
5. Wait for the deployment triggered by the latest `main` commit. Compare Cloudflare's deployed commit SHA with GitHub `main` and review the build log.
6. Check `/version.json` and the home page deployment marker against the latest commit; the expected prepared marker is `PP-CF-20261215.6`. Then test in an ordinary browser session without a hard refresh to confirm the new worker and build-versioned assets update normally. A local build ID alone is not deployment evidence.
7. Set the required Supabase bindings in Cloudflare before testing login/page protection. Configure Gemini Free Tier variables as documented in `AI-TUTOR-SETUP.md` before testing Premium AI tutoring. Payment still has the separate database/RPC gate below.

## Supabase and Paystack database gate

`database/2026_paystack_payment_attempts.sql` is an additive attempt-history migration, not applied. It does not change prior payment records or the existing `apply_payment` RPC. This workspace contains no deployed RPC definition or live database inspection, so exact RPC signature, reference idempotency, provider assumptions and two-month expiry behavior are **not confirmed**. An administrator must inspect the deployed function and profile schema, then safely test the migration/RPC before enabling production payments. Do not blindly apply it to Production.

The Premium price remains ₦5,000 for two months. Paystack calls the existing RPC using a fixed server-side plan/amount and surfaces the returned expiry, but the duration depends on that RPC's actual implementation. Production activation remains gated until that is confirmed.

## Status and limitations

No GitHub push, Cloudflare deployment, Supabase migration, production DB write, actual transaction, Vercel change or API credential setup was performed. Build/tests are local only. The novel study has local general reading tools and 55 original chapter-check questions; the included copy itself is not in the workspace, and the PDF reader now requires an actual `application/pdf` response instead of displaying an HTML fallback. See environment and status guides for remaining work.
