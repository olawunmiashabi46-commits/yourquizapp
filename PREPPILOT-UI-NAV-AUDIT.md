# PrepPilot UI, navigation and PWA audit (implementation review)

Date: 2026-12-15. Scope: current workspace source, static inspection, Node tests and Cloudflare build checks. No deployment performed.

## Findings and changes

### Dashboard fixed controls obscured lower content
The dashboard uses a floating AI Tutor launcher (`style/assistant.css`) and the PWA install prompt is created as a fixed-position button (`pwa-register.js`). Neither previously accounted for the mobile safe-area inset or an explicit dashboard end-of-content clearance. Added safe-area-aware positions and minimum 48px install touch targets; reserved extra dashboard bottom space (more on narrow screens) so the final dashboard content has breathing room when the controls are visible. This is a static CSS/DOM mitigation; it is not a device screenshot or proof that every dynamic viewport/zoom combination cannot overlap.

### Protected navigation / auth handoff
`functions/api/session.js` issues the short-lived HttpOnly `pp_page_session` cookie, and `functions/_middleware.js` validates it on protected document requests. The previous middleware redirected on any failed upstream validation. A transient network, rate-limit, or provider/server failure could therefore be mistaken for expired credentials and send a still-signed-in user through login. Middleware now redirects only on absent/invalid credentials; upstream outages return a no-store retry page, and profile mismatch is denied rather than redirected. It continues to validate the Supabase user and expected student/educator profile before serving the page. This preserves server-side authorization and avoids treating service outages as logout. Dashboard/progress Back and Full Progress links are direct page links; actual browser-history behavior remains to be verified in a live configured deployment.

### Login white card / contrast
The login artwork and its meaningful copy exist in `login.html`; `.login-art-card` has a white background and dark default text styling, with later hero overrides changing the hero background but not hiding the card. The supplied screenshot is of the dashboard, not the login card. No browser reproduction was available, so the specific reported blank-card cause is unconfirmed and no claim of verified visual repair is made.

### Tutor and PWA
The repository already includes the standalone Tutor route/workspace, conversation history and new-chat controls, Gemini server integration and Premium checks, manifest, service-worker registration and an offline shell. Existing tests cover those code paths and protect against non-Premium Gemini calls. This task did not perform live Gemini calls, install the PWA, or test an Android/iPhone device.

## Modified files
- `functions/_middleware.js` — distinguish invalid session/profile from temporary verification failures; no-store retry/denial response.
- `style/dashboard.css` — dashboard lower-content clearance and mobile safe-area spacing.
- `style/assistant.css` — safe-area-aware Tutor launcher placement.
- `pwa-register.js` — install / iOS guidance button safe-area positioning and 48px minimum touch target.

## Verification
- `npm run check`: passed.
- `npm test`: passed, 26/26 tests.
- `npm run build`: passed; 60 JS files, 39 HTML pages and 119 staged static assets.
- No browser automation, live Supabase auth, actual Dashboard → Full Progress → Back interaction, responsive viewport screenshots, real payment flow, or physical-device PWA installation was performed. Those are required before asserting complete acceptance.

## Remaining work / limitations
This is a bounded implementation and static audit, not a comprehensive visual audit of every admin/educator/auth/quiz/payment/lesson page. The visible login-card report needs browser reproduction. Test auth navigation against the actual Cloudflare Pages project with its existing environment configuration, then test mobile layouts and installed-mode navigation on real target devices. Do not deploy this package until reviewed; no secrets or environment variables are included.
