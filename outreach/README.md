# Website outreach dashboard

Live at https://freddy271.github.io/AI-Money-Maker/outreach/

- Static page. All data stays in Supabase and is readable only after sign-in, by the account that owns it (row level security).
- The key in `app.js` is the publishable key, which is meant to be public. Never add a secret key, an email password or lead data to this repository.
- The database itself enforces the approval and do-not-contact rules (`outbox_rules` trigger, migration `outreach_dashboard`).
- Not connected yet: the business finder, email sending, reply reading and site building jobs.

## Sign-in setup (once)

In Supabase, open Authentication > URL Configuration > Redirect URLs and add `https://freddy271.github.io/AI-Money-Maker/outreach/`.
