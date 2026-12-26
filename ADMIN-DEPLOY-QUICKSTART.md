# Deploy the PrepPilot admin update

The Supabase RLS hardening is already applied to the connected project (migration `20261226145734`). The app build passes; publish the app changes to Cloudflare Pages to activate the admin experience.

## 1. Set Cloudflare Pages variables

In Cloudflare Dashboard → **Workers & Pages → prep-pilot-app → Settings → Variables and Secrets**, verify these bindings exist in **Production** (and Preview if you test previews):

- `SUPABASE_URL` — the project URL for the same Supabase project used by PrepPilot.
- `SUPABASE_ANON_KEY` — publishable/anon key only; never use the service-role key.
- `ADMIN_PASS_KEY` — create a strong unique value and store it as a **Secret**, not a plain-text variable. Do not put it in GitHub or browser code.

Save changes and redeploy if you changed a binding.

## 2. Publish with the existing GitHub Desktop workflow

1. Copy the updated files from the supplied update package into the root of your existing `olawunmiashabi46-commits/yourquizapp` clone. Preserve the folders.
2. In GitHub Desktop, review the changes, commit them to `main`, and push. Cloudflare Pages is configured to build that branch with `npm run build` and output `dist`.
3. Wait for the Pages deployment to show **Success**. This workspace has no Git remote or Cloudflare deployment credentials, so it cannot push or publish on your behalf.

## 3. Open admin

Visit `https://<your-existing-PrepPilot-domain>/admin-login.html`. Sign in with the existing Supabase Auth account linked to `students.id = 9`, plus the `ADMIN_PASS_KEY` secret. Direct requests to protected admin pages are checked server-side.

Do not share the admin pass key in chat. Keep it in Cloudflare Secrets and distribute it only to authorized administrators.
