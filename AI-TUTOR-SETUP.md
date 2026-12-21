# PrepPilot AI Tutor — backend setup and test notes

## Architecture

- The assistant UI is a React 18 component mounted by the existing static pages (`script/web-assistant.js`). React and ReactDOM UMD assets are bundled under `vendor/react/`; no second app or bundler was introduced.
- Academic turns POST the recent conversation to the same-origin `/api/tutor` Pages Function.
- `functions/api/tutor.js` verifies the Supabase access token, queries the signed-in user's `students` row (`auth_id`, `plan`, `plan_expires_at`) and rejects non-active Premium accounts before contacting OpenAI Responses API. It limits turns to 14 messages and 4,000 characters per message, sends `store: false`, and never returns the provider secret to the browser.
- Only the client-side conversation in the current page is retained for follow-ups. Group Chat is separate, and the floating tutor is intentionally omitted from group-chat and timed-CBT pages.
- Basic “where is this feature?” questions may be answered locally; academic questions are sent to the AI endpoint.

## Required server-side variables

Configure these in the **Pages Function/server environment**, not in HTML, browser JavaScript, or Git:

| Variable | Type | Purpose |
| --- | --- | --- |
| `OPENAI_API_KEY` | Secret | OpenAI API credential; create and store privately in the provider dashboard and hosting secret store. |
| `OPENAI_MODEL` | Non-secret setting | Exact model ID enabled for that API project. |
| `SUPABASE_URL` | Existing server setting | Used to validate the signed-in user token. |
| `SUPABASE_ANON_KEY` | Existing server setting | Used only for Supabase Auth user verification. |

The code does not contain or assume a provider key/model. Until `OPENAI_API_KEY` and `OPENAI_MODEL` are supplied in the server environment and the Pages Function is running, the endpoint deliberately returns a clear 503 setup message. Do not paste keys into this chat or commit them.

## Premium enforcement

The browser's saved plan is used only to label the interface. Every academic tutor request authenticates the bearer token, then checks the current `students` row by `auth_id` and evaluates the database `plan` and `plan_expires_at` values on the server. Missing/failed subscription lookup fails closed. A non-Premium or expired student receives `403 PREMIUM_REQUIRED` with the existing `/upgrade.html` destination. Local navigation guidance does not call the AI endpoint. The server's Supabase anon key is used with the student's own access token so database row-level security remains applicable.

## Privacy and limits

A student's academic message and recent conversation context are sent to OpenAI to generate an answer. The request asks the Responses API not to store the response (`store: false`), but users should still avoid sending passwords, contact details, or other sensitive information. The endpoint does not log message content. It applies input size limits but does not yet implement durable per-user rate limiting; add a hosting-side rate limit before broad public use.

## Verification status

Local frontend mount/interaction tests and backend request-shape/error-path tests can be run without a live API credential. A real academic response, model authorization, provider billing and end-to-end student test **cannot be verified until the server variables are configured**. Do not describe the live AI tutor as ready before that test succeeds.
