# Public Launch Review (2026-12-22)

What to settle before Syorpass is opened to the public. "Ready" means built and tested on the branch, not live. Steps 1 to 4 of the order below were done on 2026-12-22.
Supabase numbers were read from its pricing page and docs on 2026-12-22; check them again before paying.

## Findings

| # | Finding | Risk | Recommendation | State |
|---|---|---|---|---|
| 1 | The free plan makes no backups. | One mistake or a lost project loses everyone's data. | Run `scripts/backup-database.ps1` weekly. Pro adds daily backups. | First one made 2026-12-22 |
| 2 | Any signed-in account can write without limit by calling the database directly. | One script can fill the 500 MB in minutes. | Apply `supabase/usage_limits.sql`: per account and day 5,000 questions started (29 full mocks; the busiest real day so far was 2,040), 100 runs, 30 challenges hosted; a largest size for each row. | Live 2026-12-22 |
| 3 | Storage: a finished mock takes about 205 KB on disk (measured in a local copy). | 500 MB is about 2,000 to 2,400 mocks in total, for all users together. | Move to Pro before advertising (from $25 a month: 8 GB, daily backups, no pausing). | Owner's decision |
| 4 | Every time the app opened, it downloaded the person's whole history, question text included. | With 10 mocks: about 393 KB compressed (2,660 KB raw) per open, against 5 GB a month free. | Fixed on a branch: opening now reads about 45 KB compressed (404 KB raw). A run's full text (about 38 KB) is read only when it is reviewed or resumed. That is roughly 12,000 to 110,000 opens a month, depending on whether Supabase counts compressed size (not confirmed). Measured on made-up data by `qa/2026-12-22-lean-open/measure.mjs`. | Ready on a branch; needs no SQL |
| 5 | The free project pauses after about a week of low activity. Over quota, requests can be refused. | The site is down until someone acts. | Pro. | Owner's decision |
| 6 | Guest sign-ups are limited to 30 an hour per internet address (default). | Too low for a classroom or a shared mobile network: the 31st friend is refused. | Raise it to about 150 under Authentication > Rate Limits. Turnstile already stops scripts. | Needs the owner |
| 7 | Old guest accounts are never deleted. Their own rows are small. | Data about people is kept without a reason. | Run the clean-up below each month. | Query ready |
| 8 | Email goes through a personal Gmail (about 500 a day). Supabase's own limit is 30 an hour until raised. | Only password resets and confirmations use it, since new accounts use Google. Enough for launch. | Keep it. Move to a real mail service with its own domain if resets fail or land in spam. | No action now |
| 9 | The invite code's hash was in the public `supabase/schema.sql`. A short code can be guessed from its hash, and the old text stays in the git history. | Someone could open email accounts directly, skipping Google. They get no extra access. | Keep the hook: it is what closes email sign-up to strangers, and the app has no screen that uses a code. Switch the old code off (below). Hash removed from the file. | Done 2026-12-22 |
| 10 | Guests could not delete their data; nobody could download theirs. | Expected for a public app, and by the Data Privacy Act. | Account has "Download my data"; Save my progress has "Delete my guest data". | Live 2026-12-22 |
| 11 | The privacy page left out that Gmail sends the emails, that the profile holds the email, and where backups are. | Inaccurate promise. | Corrected. | Ready |
| 12 | The privacy page names nobody as responsible for the data ("one person"), and guests who join with a code never see the 13+ rule. | The Data Privacy Act expects a named contact. | Decide which name to show; add one line under the guest nickname box. Consider asking someone who knows the Act. | Owner's decision |
| 13 | The free plan allows 200 live connections at once. | About 200 people in live games at the same time. | Enough for launch; Pro raises it. | No action now |

## Order for going live

1. Back up (`docs/Backup_And_Restore.md`).
2. In the SQL editor run, in this order, each followed by its check file: `finished_attempts_guard.sql`, `account_delete.sql`, `usage_limits.sql`. Each has its undo at the bottom.
3. Switch off the old invite code: `update public.invite_codes set active = false;`
4. Merge the branch; this deploys the site.
5. Raise the guest limit (finding 6) and decide on Pro (findings 3 to 5).

## Monthly guest clean-up

Removes guests who joined no challenge in the last 90 days. Their name and answers also leave the results of old challenges. Back up first; this cannot be undone.

```sql
delete from auth.users u
where u.is_anonymous
  and u.created_at < now() - interval '90 days'
  and not exists (
    select 1 from public.challenge_players p
    where p.user_id = u.id and p.joined_at > now() - interval '90 days'
  );
```

To count them first, replace the first line with `select count(*) from auth.users u`.

## Tested

Local Postgres only: all six check files, and the clean-up query on made-up accounts. The first live backup was also restored into a throwaway local database on 2026-12-22: all rows came back, the three new files changed no run or answer, and all six checks passed on it. The app side runs against a fake server in `npm run qa:safety`. On the live project the three new check files passed on 2026-12-22 (25, 13 and 12), and the account, run and answer counts matched the backup.
