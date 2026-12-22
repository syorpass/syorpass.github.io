# Supabase Data Model

Supabase is the hosted v1 backend for the deployed reviewer. The static app keeps question content in browser JavaScript and stores private user/account/progress data in Supabase.

## Schema

The SQL schema is in:

- `supabase/schema.sql`

It defines:

- `profiles`
- `setup_drafts`
- `attempts`
- `attempt_answers`
- `pause_events`
- `app_updates`
- `invite_codes`
- `hook_validate_invite_code(event jsonb)`

Question content is not imported into Supabase as a shared bank. Each attempt stores per-question snapshots in `attempt_answers`, including:

- `csc_skill`, `quality_status`, and optional `stimulus` JSON for generated audit and shared chart/table/logic questions
- prompt, choices, correct choice, selected choice, timing, flags, skips, visit count, and answer history

## Privacy

The schema enables Row Level Security on user/private tables and grants authenticated users only the table privileges needed for their own rows. Policies use `auth.uid() = user_id`. `app_updates` is read-only for authenticated users. Invite codes are not readable by app users. `finished_attempts_guard.sql` makes submitted and timed-out attempts read-only to their owner (whole-run delete stays allowed) and requires answers and pauses to belong to the caller's own attempt. `account_delete.sql` lets a signed-in person delete only their own account. `usage_limits.sql` limits row sizes, runs, questions and hosted challenges per account and day (codes PT413 and PT429).

## Free-Tier Notes

Limits for public use are in `docs/Public_Launch_Review.md`. The practical concerns are:

- inactive project pausing
- database size if large media is stored
- lack of paid-plan automatic backups (see `docs/Backup_And_Restore.md`)
- free-plan policy changes

The app should keep large images as static assets and store only text/state/statistics in Supabase.

## Current Runtime

The deployed app uses Supabase for:

- profiles
- attempts
- answers
- timing
- pause events
- setup drafts
- results and review data

The local static server is still supported for development, but it points at the same Supabase project when `app/supabase-config.js` is present.
