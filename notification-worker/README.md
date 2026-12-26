# PrepPilot notification scheduler

This separate Cloudflare Worker generates **in-app** notifications using existing PrepPilot activity and Championship tables. It does not modify Pages Functions, Supabase data, payment flows, or administrator authorization. The Worker uses the existing notification tables from migration `20261226153233`; no additional database migration is needed for this scheduler.

## What it sends

- New scheduled Championship announcements to the matching plan cohort.
- Registration-open and closing-soon reminders only for eligible Premium Championships where the existing registration flow is available. The current Free-entry flow is paused, so the Worker does not send misleading Free-entry registration nudges.
- Confirmation for recently created registrations, updates when a registered Championship approaches/starts, and a results-available notice after it ends.
- A daily study/streak nudge only if the student's actual `solo_attempts.completed_at` has no activity for their local day. A streak-at-risk nudge takes priority over the generic reminder, so the Worker creates at most one routine reminder per student per local day.
- A weekly summary only when the existing activity log shows completed solo sessions.

Preferences (time zone, reminder time, study days, quiet hours, and notification categories) are read from `notification_preferences`. Users without a row use the schema defaults. Every notification has a unique per-student deduplication key; concurrent/repeated cron runs do not create duplicates. This Worker currently writes only to the in-app centre. It does not send Web Push yet.

## Deploy the Worker

1. Create a separate Worker named `preppilot-notification-scheduler` in Cloudflare. Pages does not run scheduled events itself; this Worker is separate and does not replace the existing Pages app.
2. From the project root, deploy its source with Wrangler:

   ```sh
   npx wrangler deploy --config notification-worker/wrangler.toml
   ```

3. Configure `SUPABASE_URL` as a Worker variable and `SUPABASE_SERVICE_ROLE_KEY` as a **Worker Secret**. Use the same Supabase project as PrepPilot. Get the service-role key from Supabase API keys, store it only in Cloudflare Secrets, and never commit or paste it into chat/browser code.
4. The config schedules a run every 15 minutes. Check the Worker logs for “Notification cycle complete”. Keep the existing Pages GitHub deployment workflow unchanged.

The cron schedule only generates in-app rows; it will not request browser notification permission or send notifications to a closed app. Web Push requires a later implementation of device subscriptions, VAPID signing/delivery, and a user opt-in flow, plus Android/iOS Home Screen testing.
