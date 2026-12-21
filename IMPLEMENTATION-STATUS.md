# PrepPilot — caching and login diagnostic correction status

**Cloudflare Pages project:** `prep-pilot-app` · **Repository:** `olawunmiashabi46-commits/yourquizapp`, branch `main`  
**Prepared source marker:** `PP-CF-20261215.3` · **Source:** `/home/user/PrepPilot`

## Findings

- The deployed public home page returned `PP-CF-20261215.2` when inspected; the current prepared corrections are not deployed yet.
- Deployed static responses showed `Cache-Control: public, max-age=0, must-revalidate` for HTML, JS, CSS, service worker and version info. There was no evidence in these public headers of a long-lived edge cache for those resources.
- The project service worker used cache-first for unversioned CSS/JS. This is the identified stale-resource bug and fits the difference between normal and hard refresh. It is corrected in source.
- The public browser Supabase config points to a Supabase project; that Auth settings endpoint returned 200 from the workspace and a deliberately malformed token returned a normal Supabase invalid-JWT response, not a network failure. This did not test a real user login.
- The deployed `/api/session` endpoint is routed and gave 401 when called without a bearer session; missing Cloudflare variables in its Function would return 503. This indicates its Supabase bindings are non-empty, but does not prove the configured project/key values match the frontend.
- The old login UI converted post-login session/profile failures into a generic network message. That is a confirmed diagnostic defect. New code surfaces categorized errors and checks the website Supabase project URL against Cloudflare's value. No service-role key is sent to the client.
- Cloudflare account build logs and Supabase dashboard logs were not accessible here (Cloudflare connector unsupported in this session; Supabase not connected). No valid student credentials were available. The exact account-specific failure therefore remains unconfirmed until a successful/failed real login is observed against the updated deployment.

## Changes

- `service-worker.js`: v4 worker; network-first for online navigation and assets; Cache Storage is an offline fallback; prior PrepPilot cache versions are removed on activation.
- `pwa-register.js`: `updateViaCache: 'none'` and an online worker update check.
- `_headers`: revalidation policy for static assets; no-store/no-cache for HTML, service worker, deployment info.
- `scripts/build-check.cjs`: build-ID query versioning for local CSS/JS asset references, stages `_headers`, validates the versioned output.
- `script/login.js`: clearer distinction between Auth/network failure, server session hand-off, Cloudflare/Supabase project mismatch, invalid function anon key, and profile/RLS errors.
- `script/supabase.js`: exports browser-safe public Supabase configuration; contains no service-role key.
- `functions/api/session.js`: project URL mismatch check and safe error categorization while retaining Supabase server-side session validation.
- `script/require-auth.js`: sends the public project URL for the same mismatch diagnostic and maintains existing protected-page checks.
- `tests/cloudflare-cache.test.js` (new) and `tests/paystack.test.js`: added cache/update and session configuration regression tests.
- `package.json`: runs all test files in `npm test` and `npm run build`.
- Documentation updated, including `CLOUDFLARE-LOGIN-CACHE-TROUBLESHOOTING.md`.

## Validation

- `npm run check`: passed.
- `npm test`: **13 tests passed** (cache policy/worker update, Paystack mocks, session mismatch diagnostics and protected page checks).
- `npm run build`: passed; validated 55 JavaScript files and 38 HTML pages, staged 115 static assets and Pages `_headers` in `dist/`; 13 tests passed again.
- Live public endpoint checks were read-only. No Cloudflare deploy, account log access, real user login, Vercel change, credential change, or database update was performed.

## Next steps

Deploy the prepared files to the existing GitHub `main` branch and let the existing Pages project deploy them. Verify `/version.json` is `PP-CF-20261215.3`, test regular navigation without hard refresh, and try one existing account. If sign-in still fails, the new UI should distinguish the failing stage; use the request/status-only DevTools guidance in `CLOUDFLARE-LOGIN-CACHE-TROUBLESHOOTING.md`. Do not share passwords, cookies, access tokens, or keys.
