# Supabase Online Setup

Project:

- URL: `https://nifkdqhlwrztigitttfh.supabase.co`
- Browser key type: publishable key
- Runtime mode: online-only, one profile per email/password account

## SQL

Run the full contents of `supabase/schema.sql` in the Supabase SQL Editor.

This creates:

- `profiles`
- `setup_drafts`
- `attempts`
- `attempt_answers`
- `pause_events`
- `app_updates`
- `invite_codes`
- `hook_validate_invite_code(event jsonb)`

The public app stores the static question bank in JavaScript and stores per-attempt question snapshots in `attempt_answers`.

Admin page (`admin.html`, rebuilt and applied to the live project 2026-12-26):

- Run `supabase/admin_console.sql`, then `supabase/admin_attempt_delete.sql`
  (`supabase/admin_attempt_reset.sql` before it only when upgrading an older
  deployment), and `supabase/admin_page.sql` **after every other file**. Check with
  `supabase/admin_page_check.sql`: it rolls itself back and must report
  `ADMIN PAGE CHECK: 47/47 passed` (as an error).
- Signing in is Google plus a 6-digit code from an authenticator app. Both are needed:
  the database gives an administrator nothing until the code was typed (`aal2`). App
  codes must be on under Authentication > Multi-Factor (they are by default). The bot
  check does not apply to this sign-in, and `https://syorpass.github.io/**` already
  covers its return address.
- **Use a Google account that does not play Syorpass.** Each good code signs that same
  account out of the player app everywhere, because Supabase ends its sessions that have
  no code.
- Make an account the administrator: sign in once on `admin.html` with it (the page says
  it isn't the admin), then run this in the SQL editor with the real address, and do not
  save it in this public repository:
  `insert into public.app_admins (user_id, label) select id, 'Owner' from auth.users where email = 'ADDRESS';`
  Sign in again and scan the code. The square code stays the same while that browser tab
  is open, also after a reload. A new tab makes a new one, and then a line scanned from an
  older one never works again: delete it in the authenticator app and scan the new one.
- Lost phone: Authentication > Users > the account > "Remove MFA factors", then sign in
  again and scan a new code.
- Take the rights away: `delete from public.app_admins where user_id = '...';`
- Never grant the browser a service-role key or direct cross-user write access.

Friends' challenge (added 2026-11-23):

- Run `supabase/challenges.sql` after `schema.sql` and `admin_console.sql`. It only
  adds three tables (`challenges`, `challenge_players`, `challenge_answers`), their
  read-only policies and the challenge functions; nothing existing changes.
- Players can read only challenges they joined, the player list (copied display
  name and badge colour, never profiles or emails), their own answers, and other
  players' answers after the reveal. All writes go through the functions.
- Verify without passwords by running `supabase/challenges_rls_check.sql` in the SQL
  editor. It acts as three existing members and anon, always rolls back, and must
  report `RLS CHECK: 23/23 passed` (as an error message, which forces the rollback).
- Or verify over the REST API with three signed-in test accounts (A hosts, B joins, C stays outside):

  ```powershell
  $env:CHALLENGE_TEST_A="a@example.com:password"; $env:CHALLENGE_TEST_B="b@example.com:password"; $env:CHALLENGE_TEST_C="c@example.com:password"; npm run check:challenges
  ```

  The run leaves one challenge titled `RLS check`; remove it with
  `delete from public.challenges where title = 'RLS check';`.
- Rollback: the commented block at the bottom of `supabase/challenges.sql` drops
  the functions and tables (and every challenge stored).

## Auth

Dashboard settings:

- Authentication > Sign In / Providers > Email: enabled
- Minimum password length: `8`
- Confirm email: on since 2026-11-24 (accounts made before that are already confirmed)
- Password reset: enabled through Supabase email

Invite gate:

- Authentication > Hooks > Before User Created
- Type: Postgres function
- Function: `public.hook_validate_invite_code`

The shared invite code is not committed to the repo. The SQL stores only its SHA-256 hash.

## Google and guests (branch `challenges`)

Status 2026-11-24: steps 1 and 2 are done (live check 28/28; row counts, the 16 older
policies and the old hook permissions unchanged). Step 3 is done: Google is on and
one real sign-in through `http://localhost:4173/` worked. Step 4 is on for
testing: a real guest joined a real challenge and signed in with Google afterwards. Not
yet seen live: a guest answering, and a seat moving (that guest saved into the account
that hosts the challenge, so nothing had to move). CAPTCHA is still off and the new
screens are not live. The Google app is in Testing, so only
listed test users can sign in: Google unlocks Publish app only after the Branding page
is complete (home page and a public privacy policy, which does not exist yet). Remove
the `http://localhost:4173` origin from the Google client after testing.
Steps 4 and 5 are done (2026-11-29): anonymous sign-ins are on, the Turnstile widget "Syorpass" exists, its
site key is the repository variable `TURNSTILE_SITE_KEY`, and the secret is saved in Supabase with CAPTCHA
protection still off.
Steps 6 and 7 are done: the release went live on 2026-11-29 (main f79692a), the owner logged in on the live
site, and CAPTCHA protection was switched on 2026-11-30 (a request without a token now gets `captcha_failed`). The Google app (project `syorpass`) has its home page,
privacy link and authorized domain set and is In production since 2026-11-30, so any Google account can sign in.

New players use Google or join a challenge as a guest. Existing email accounts keep
signing in. New email accounts still need an invite code. The order matters:

1. Authentication > Sign In / Providers > User Signups > **Confirm email: ON**, then
   Save changes. With it off, someone can register an address they don't own and wait
   for its owner to sign in with Google, because Supabase links accounts that share an
   email. Existing accounts are already confirmed and keep working, so this protects
   only new ones: look through Authentication > Users for addresses you don't recognise
   before turning Google on. Until the new screens are live, new invite-code sign-ups on
   the old page stop at "Email not confirmed". Leave **Allow manual linking OFF**.
2. SQL editor: run `supabase/guests.sql`, then `supabase/guests_rls_check.sql`. The
   check rolls itself back and must report `GUEST CHECK: 28/28 passed` (as an error).
3. Google Cloud: create an OAuth client (Web application) with the callback URL that
   Supabase shows under Providers > Google. Put its id and secret in Supabase and turn
   Google ON. Scopes: email and profile only.
4. Authentication > Sign In / Providers > **Allow anonymous sign-ins: ON**. The default
   limit is 30 guests per hour per network (Rate Limits page).
5. Cloudflare Turnstile: create a widget for `syorpass.github.io` (and `zenon-dev98.github.io` while the old address still serves the app). Save the site key
   as the GitHub repository *variable* `TURNSTILE_SITE_KEY` (it is public) and the secret
   key only in Supabase (Authentication > Attack Protection).
6. Merge and deploy the new screens, then check that log in works.
7. Only now turn **CAPTCHA protection ON** in Supabase. It also covers password sign-in
   and password reset, so turning it on before step 6 locks everyone out.

Rollback: turn CAPTCHA and anonymous sign-ins off first, then follow the block at the
bottom of `supabase/guests.sql`.

## Redirect URLs

Add these during local development:

- `http://127.0.0.1:4173/`
- `http://localhost:4173/`

After GitHub Pages is live, add:

- `https://syorpass.github.io/**`
- Keep `https://zenon-dev98.github.io/csc-practice-reviewer/**` until links in already-sent emails have expired.

Site URL: `https://syorpass.github.io/`

## Auth Email (SMTP)

Authentication > Emails > SMTP Settings: custom SMTP on, host `smtp.gmail.com`, port `587`,
user and sender `syorpass@gmail.com`, sender name `Syorpass`. The password is a Google App
password created on that Gmail account (2-Step Verification must stay on). Error `535 5.7.8`
in Logs > Auth means Gmail rejected that password: create a new App password.

## GitHub Actions Secrets

Repository secrets required by `.github/workflows/pages.yml`:

- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`

The workflow generates `app/supabase-config.js` during deployment.
