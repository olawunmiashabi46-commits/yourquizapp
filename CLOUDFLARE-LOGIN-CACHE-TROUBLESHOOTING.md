# PrepPilot — Cloudflare caching and login investigation

**Target:** existing Cloudflare Pages project `prep-pilot-app` at `https://prep-pilot-app.pages.dev`, GitHub `olawunmiashabi46-commits/yourquizapp`, branch `main`.

## Findings from the deployed public site and source

### Caching / old styles or scripts

- The deployed home page returned build marker **`PP-CF-20261215.2`** during this inspection. The current prepared source is **`PP-CF-20261215.3`**, so the latest corrections in this workspace are not yet deployed.
- Public responses for HTML, JavaScript, CSS, and `/service-worker.js` currently report `Cache-Control: public, max-age=0, must-revalidate`; I did not find evidence from these responses that Cloudflare is serving a long-lived immutable HTML response.
- The source service worker was the main code-level stale-asset risk: it used a stable cache name and returned cached CSS/JS before trying the network. Because the asset paths were unversioned, a previously cached `login.js` or stylesheet could stay stale even while the browser downloaded new HTML. A hard refresh can bypass that path, matching the reported symptom.
- The old worker did fetch navigations network-first, so HTML response headers alone do not explain the complete symptom. A stale worker-cached stylesheet or script is a concrete project defect. It is now fixed in source with a cache version bump, network-first requests for pages/assets, offline-only cache fallback, worker update checks, and build-ID query strings for local CSS/JS references.
- A Pages `_headers` file now explicitly sends revalidation headers for static content and no-store headers for HTML, service-worker code, and version info. The build checker copies and validates `_headers` into `dist/`.

### Login / Supabase connection

- The browser Supabase client is configured in `script/supabase.js` with the project URL and a publishable key. The browser does **not** use the service-role key.
- This workspace's network probe to that Supabase project's Auth settings endpoint returned HTTP 200. A deliberate malformed-token request received a Supabase invalid-JWT response rather than a connection timeout. This establishes that the project endpoint is reachable from the inspection environment; it does **not** test your real sign-in credentials or your browser network.
- The deployed `/api/session` Function responds to a request without a bearer token with HTTP 401, rather than its missing-settings HTTP 503. That indicates the Function is routed and the two server bindings are present/non-empty. It does **not** prove that their values point to the same Supabase project or that the anon key value is accepted for a real session.
- There is a confirmed diagnostic flaw in the old login UI: it collapsed post-auth session hand-off errors into “Unable to log in right now. Please check your network.” That message could be shown after Supabase accepts a password but Pages rejects `/api/session`, or if reading the user profile fails. It was not reliable proof of a network outage.
- The corrected source now distinguishes Supabase Auth network failure, Pages session rejection, Supabase URL mismatch, an invalid Pages anon key, and profile/RLS read errors. `/api/session` compares the browser's public project URL with Cloudflare's configured URL; it never receives or logs the service-role key. Different supported public/legacy anon key formats are not required to be textually identical; Supabase itself validates the server key.
- Browser login requests call the configured Supabase Auth API directly; session hand-off calls same-origin `/api/session`. There is no cross-origin browser request to a Vercel API in these flows. A text search of current Functions and client scripts found no Vercel API endpoint references.
- Cloudflare account deployment logs and Supabase dashboard logs were not accessible from this workspace. The Cloudflare connector is not available in this session, and Supabase is not connected. No valid student credentials were supplied, so no actual sign-in could be attempted.

**Conclusion:** the stale-asset root cause is identified in the old service-worker caching strategy and corrected in the prepared source. For login, the generic error masking is identified and corrected, and live endpoints are reachable. The exact account-specific cause (for example, a wrong Cloudflare project binding, bad anon key, RLS/profile error, or browser-side failure) cannot honestly be declared confirmed without running a real login after this build is deployed. The new diagnostics will identify the failing stage without exposing credentials.

## Prepared fixes

- `service-worker.js`: bumped `preppilot-public-v4`; fetch current online pages and assets first; use cache only when offline; clean prior PrepPilot caches on activation.
- `pwa-register.js`: register with `updateViaCache: 'none'` and check for a worker update on an online page load.
- `scripts/build-check.cjs`: adds build-ID query parameters to local HTML CSS/JS references and stages `_headers`.
- `_headers`: revalidation for all static content; no-store for HTML, service-worker, and deployment version response.
- `script/login.js`: report the actual stage rather than labelling every hand-off/profile error a network failure.
- `script/supabase.js`, `functions/api/session.js`, and `script/require-auth.js`: expose only public browser project config as needed, compare the website and Pages Supabase project URL during session hand-off, categorize rejected/mismatched settings, and retain server-side token validation. No secret key is sent to the browser.
- `version.json`: prepared marker `PP-CF-20261215.3`.

## Deploy and verify

1. Copy the prepared project changes into the existing repository clone; keep `main` and the current Cloudflare Pages project. Do not create a new project or repository.
2. Run `npm run check`, `npm test`, and `npm run build`.
3. Commit/push to the existing GitHub repository's `main` branch.
4. In Pages project `prep-pilot-app`, retain root directory, preset None, build command `npm run build`, output directory `dist`. Pages must publish the root Functions alongside the output as usual; `_headers` must be present in `dist/`.
5. Wait for Cloudflare to deploy the latest `main` SHA. Verify `/version.json` returns `PP-CF-20261215.3` and `/service-worker.js` contains `preppilot-public-v4`.
6. Check response headers on `/`, `/login`, `/script/login.js?v=PP-CF-20261215.3`, `/style/preppilot.css?v=PP-CF-20261215.3`, and `/service-worker.js`. HTML and worker code should be no-store/no-cache; ordinary assets should revalidate. Query version values should match the build marker.
7. Test an existing user in an ordinary browser (no hard refresh first). On a successful sign-in, `/api/session` should return HTTP 200 with a short-lived HttpOnly cookie. A project mismatch or invalid Cloudflare anon key now returns a specific setup message; a Supabase network failure will be reported separately. Check logout clears the cookie and direct protected-page navigation redirects to login.
8. If login still fails, open browser DevTools → Network, retry once, and note only the failed request path, HTTP status, and visible error code/message. Do not copy request headers, cookies, access tokens, passwords, or key values into a screenshot/message. This is enough to distinguish the remaining issue.

No deployment, account setting, credential change, database edit, or actual sign-in was performed from this workspace.
