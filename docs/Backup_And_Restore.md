# Backup And Restore

## Why this way

- Supabase's free plan keeps no backups. Its docs tell free projects to export their data regularly and keep a copy elsewhere (https://supabase.com/docs/guides/platform/backups, read 2026-12-22). Paid plans keep daily backups; Pro keeps 7 days.
- `scripts/backup-database.ps1` makes that export with one command. It needs Docker Desktop, which is already on this PC, and installs nothing else. It only reads from the live project.
- It does not run in GitHub Actions: this repository is public, and a backup holds names, emails, password hashes and answers.
- Upgrade to Pro if losing a week of answers would really hurt, or once strangers use the app.

## Make a backup

Do it once a week, and always just before running any SQL on the live project.

1. Start Docker Desktop and wait until it says it is running.
2. In Supabase, open the project, press **Connect**, choose **Session pooler**, and copy the address that starts with `postgresql://`.
3. In PowerShell, from the project folder:

   ```powershell
   powershell -ExecutionPolicy Bypass -File scripts/backup-database.ps1
   ```

4. Paste the address, then type the database password. The password is not shown or saved. If it is lost, reset it in Supabase under Database > Settings; the app does not use it, so nothing breaks.
5. Wait for "Backup finished", and check that the number of accounts looks right.

The first run downloads the official `postgres:17-alpine` image. If it says "server version mismatch", add `-Image postgres:18-alpine` (or whichever version the message names).

## The quick backup on the admin page

**Download a backup** under Safety on `admin.html` saves one file with every account, run, answer, friends' game, report and deleted run. It needs no Docker, and the page reminds you when a week has passed.

It is the smaller of the two. It does not hold passwords (people who use one would press "Forgot password?" once), invite codes, or the database's own functions and rules (those are in `supabase/`). So keep making the full backup above just before running SQL on the live project, and use the page's file in between.

To load one into a new project: run every file in `supabase/` there first (order: `MIGRATIONS` in `scripts/check-sql.mjs`), then

```powershell
node scripts/page-backup-to-sql.mjs "$env:USERPROFILE\Downloads\syorpass-backup-DATE.json" "$env:USERPROFILE\SyorpassBackups\restore.sql"
```

```powershell
docker run -it --rm -v "$env:USERPROFILE\SyorpassBackups:/in" postgres:17-alpine psql "NEW_ADDRESS_WITHOUT_PASSWORD" -v ON_ERROR_STOP=1 -f /in/restore.sql
```

It is all or nothing, and refuses a database that already has accounts. Then do steps 3 to 5 of the restore below; the number of people and runs to expect is in the page's list of backups. People who use Google are matched to their account by email when they sign in again.

## Look after the files

- They go to `SyorpassBackups` in your user folder, one folder per backup. The script refuses to write inside this repository.
- They are private. Do not upload, email or commit them. For a second copy, use a USB drive you keep.
- Each successful run removes this script's own backups older than 60 days, so deleted accounts do not live on. `app/privacy.html` tells people this. Delete copies you made elsewhere on the same schedule.

## What is inside

- `1-accounts.sql`: sign-in accounts (`auth.users`, `auth.identities`).
- `2-app.sql`: every table, function, rule and row in `public` and `private`.
- `counts.txt`: accounts, runs and answers at that moment.

Not inside: the dashboard settings in step 4 below. The questions and the app are in this repository.

## Restore into a new project

Never restore over the live project. Restore into a new one, check it, then switch the app over.

1. Create a new Supabase project and copy its Session pooler address.
2. In PowerShell, with the backup folder and address filled in (it asks for the new password):

   ```powershell
   docker run -it --rm -v "$env:USERPROFILE\SyorpassBackups\syorpass-DATE:/in" postgres:17-alpine psql "NEW_ADDRESS_WITHOUT_PASSWORD" --single-transaction -v ON_ERROR_STOP=1 -f /in/1-accounts.sql -f /in/2-app.sql
   ```

   It is all or nothing: an error leaves the new project empty.
3. Compare the number of users with `counts.txt`. In the SQL editor, run `supabase/guests_rls_check.sql`, `supabase/finished_attempts_guard_check.sql`, `supabase/account_delete_check.sql`, `supabase/usage_limits_check.sql` and `supabase/admin_page_check.sql`; each must say everything passed.
4. Set again in the dashboard: the Before User Created hook, anonymous and Google sign-in, Turnstile, redirect addresses and email templates (`docs/Supabase_Online_Setup.md`, the notes in `supabase/guests.sql`). Then add the tables back to live updates: `alter publication supabase_realtime add table public.challenges, public.challenge_players;`
5. Change the `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` secrets in GitHub and run the deploy. Everyone signs in again; passwords still work.

To get back one person's data, restore into a new project the same way and copy only those rows.

## Tested

2026-12-22: backup and restore between two throwaway local Postgres 16 databases with every SQL file applied. Accounts, profiles, runs, answers, invite codes, policies, triggers and permissions came back identical, and the guest, finished-run and account-delete checks passed on the copy. The first live backup, made the same day, also restored fully into a throwaway local Postgres 17. No restore into a real Supabase project has been tried.

2026-12-25: the admin page's file, made from 32 runs and 3,040 answers of made-up people, loaded into an empty local database with every row the same (`node qa/2026-12-25-admin-page/check.cjs safety`), and the same way through `psql` into a throwaway local Postgres 17. Signing in to a restored account, with Google or a new password, has not been tried.
