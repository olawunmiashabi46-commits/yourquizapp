# PrepPilot AI Tutor — Gemini Free Tier configuration

## Provider research (checked 15 December 2026)

- **Selected model:** `gemini-3.5-flash-lite` (`gemini-3.5-flash-lite` stable model ID). Google's current model page lists text input/text output support and its Free Tier input and output prices as free of charge. It is suitable for the existing text-only tutoring request/response flow. It supports the Gemini `generateContent` API used by the Cloudflare Function. See Google's [model page](https://ai.google.dev/gemini-api/docs/models/gemini-3.5-flash-lite) and [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing).
- **Limits:** Gemini limits vary by model and project. They are expressed as RPM, TPM, and RPD, and the active limits are shown in AI Studio for the specific project. The function handles 429/resource-exhausted responses; do not promise a fixed quota or uptime. See [Gemini rate limits](https://ai.google.dev/gemini-api/docs/rate-limits).
- **Payment details:** Google documents a Free Tier based on an active project; some projects require verification. Linking billing and adding payment details is required to move to Paid Tier, not to use an eligible Free Tier project. Do not link billing or buy credits for this setup. Confirm the project is labelled **Free** in AI Studio before using its key. See [Gemini billing tiers](https://ai.google.dev/gemini-api/docs/billing).
- **Free-tier data terms:** Google says Free Tier prompts/responses may be used to improve Google products; paid-tier data is treated differently. This matters for student messages. PrepPilot warns students in the Tutor interface and Privacy notice not to send personal/sensitive information. See the model page above and Google's [Gemini terms](https://ai.google.dev/gemini-api/terms).

## Architecture and access

- Existing React Tutor functionality is retained in the independent, full-page `tutor.html` workspace with a collapsible desktop sidebar and mobile slide-out drawer.
- Real conversations are saved to the signed-in student's browser-local storage after a user question is sent. Only chats containing a real user message appear in history; a blank New Chat is not inserted as a fabricated history item. History is device/browser-local, not synced to Supabase.
- Academic requests continue to POST to same-origin `/api/tutor` on Cloudflare Pages.
- The server validates the Supabase bearer session and checks the current student `plan` and `plan_expires_at` before contacting Gemini. **Academic AI remains Premium-only**; Free accounts keep the existing local PrepPilot navigation/help experience. The client-side stored plan is only for display, never access control.
- `functions/_lib/ai-provider.js` is the provider adapter/config boundary; it currently has Gemini only. There is no OpenAI request path and no automatic paid-provider fallback. A future provider adapter can be selected via server-side `AI_PROVIDER` after it has been implemented and reviewed.
- Gemini credentials are sent in the `x-goog-api-key` request header from the Pages Function. They are never placed in URLs or browser code. The backend does not log prompts or keys.
- Input size, history count, request timeout and provider error handling remain bounded. Free-tier 429s are reported as rate/quota limits; auth, model configuration, safety, timeout and outage cases are distinguished.

## Cloudflare Production variables

Set these in **Cloudflare Dashboard → Workers & Pages → `prep-pilot-app` → Settings → Variables and Secrets → Production**:

| Variable | Type | Value |
| --- | --- | --- |
| `AI_PROVIDER` | Text | `gemini` |
| `GEMINI_MODEL` | Text | `gemini-3.5-flash-lite` |
| `GEMINI_API_KEY` | **Secret** | API key generated for an AI Studio project that is still on the Free Tier |

Keep existing `SUPABASE_URL` and `SUPABASE_ANON_KEY` server bindings for authentication and Premium verification. Never place `GEMINI_API_KEY` in `.env` committed to Git, browser scripts, localStorage, an HTML page, or a public config. For local testing, use ignored `.dev.vars` only; never include it in an archive or commit.

Changing `AI_PROVIDER` to any provider without an implemented adapter fails closed with an explicit configuration error. It will not call OpenAI. Switching to another implemented provider in future should be a Cloudflare server-variable change plus deployment; no browser bundle or database migration is needed.

## Deploy and test

1. Create/use an AI Studio project and key, verify that its billing tier is **Free**, and complete any project verification Google requires. Do not link billing, activate paid billing, or purchase credits.
2. Add the three variables above in Cloudflare **Production**. Enter the API key directly in the Secret field; do not share it here.
3. Deploy the existing PrepPilot GitHub repository to the existing Cloudflare Pages project. Check `/version.json` for the current build marker.
4. Sign in with an active Premium student, open `/tutor`, send a short academic question, and verify the answer. Confirm an expired/free student is rejected by the backend and retains local feature-help behavior.
5. If the response is rate/quota limited, inspect that project's exact model limits and usage in AI Studio and retry when quota resets. The code cannot increase Google's free quota. Check Cloudflare Function logs for the safe status/code diagnostic only.

Local mocked tests check authentication/premium gating, Gemini request format, key non-disclosure, quota handling, and no OpenAI fallback. They do not prove the AI Studio project has an active key, the current Free Tier quota is available, or that a real model response succeeds.
