# PrepPilot authentication email delivery with Brevo

PrepPilot keeps Supabase Auth for account creation, email confirmation, resend-confirmation, and password resets. **Brevo is the external SMTP delivery provider**: Supabase creates the secure links and hands the messages to Brevo. Do not call Brevo directly from browser code and do not put SMTP credentials in this repository.

## Brevo setup

1. In Brevo, complete sender verification and enable transactional email sending for the account.
2. Open **Settings → SMTP & API → SMTP** and create an SMTP key for PrepPilot. Keep the full key in a password manager; Brevo shows it only once. This is the **SMTP key**, not the Brevo API key or account password.
3. Record the SMTP login shown in Brevo. It may be your account email or a generated `@smtp-brevo.com` login.
4. Choose the sender name `PrepPilot` and a sender address that Brevo accepts as a verified sender.

A custom domain is recommended for authentication and deliverability, but **is not a prerequisite for development**. Brevo notes that unauthenticated/free sender domains may be rewritten to a `brevosend.com` address and may show authentication warnings. For production-quality delivery, use a sender on a domain you control once available; do not block development on purchasing one.

## Supabase Auth SMTP configuration

In the Supabase project dashboard, open **Authentication → Settings / SMTP Settings** (menu labels may vary) and enable custom SMTP. Enter:

- SMTP host: `smtp-relay.brevo.com`
- Port: `587`
- Encryption: STARTTLS / TLS
- Username: the SMTP login copied from Brevo
- Password: the Brevo SMTP key
- Sender email: the verified sender address
- Sender name: `PrepPilot`

Save the settings in the dashboard only. Never commit the SMTP key, add it to client JavaScript, or paste it into this chat.

## Auth settings to check

- Keep **Confirm email** enabled.
- Set the project **Site URL** to the actual deployed PrepPilot origin when one exists. No domain purchase is needed for local development.
- Add the exact local and deployed redirect URLs to Supabase's redirect allow-list. Include the paths used by the app:
  - `login.html?verified=1` for sign-up confirmation
  - `reset-password.html` for password recovery
- Confirm the sign-up and password-reset email templates retain Supabase's `{{ .ConfirmationURL }}` link.
- Confirm the `students` / `educators` profile-creation trigger is installed and matches the live schema before testing a real sign-up.

## End-to-end test checklist

1. Use a test inbox that you control and is not a Brevo team/login address requirement.
2. Sign up once as a student and once as an educator; verify each confirmation email arrives and its link returns to PrepPilot.
3. Confirm that each account gets the correct profile and can log in after email confirmation.
4. Request a password reset; use the email link to set a new password and sign in with it.
5. Test resend-confirmation and inspect Brevo's transactional email logs for delivery/rejection reasons.
6. Check junk/spam folders and verify the sender shown in the recipient inbox.

This repository contains no Brevo SMTP key. The live send remains unverified until the dashboard setup and end-to-end tests are completed.

## Official references

- Supabase custom SMTP: https://supabase.com/docs/guides/auth/auth-smtp
- Supabase email templates: https://supabase.com/docs/guides/auth/auth-email-templates
- Supabase redirect URLs: https://supabase.com/docs/guides/auth/redirect-urls
- Brevo SMTP setup: https://help.brevo.com/hc/en-us/articles/7924908994450-Send-transactional-emails-using-Brevo-SMTP
- Brevo SMTP key management: https://help.brevo.com/hc/en-us/articles/7959631848850-Create-and-manage-your-SMTP-keys
- Brevo sender setup: https://help.brevo.com/hc/en-us/articles/208836149-Create-a-new-sender-From-name-and-From-email
