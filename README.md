# Syorpass

Independent Philippine Civil Service Exam (Professional) practice app, live at https://syorpass.github.io/. Not affiliated with or endorsed by the Civil Service Commission.

Start with the docs in `docs/`, then implement one ticket at a time.

## Current State

The runnable app is in `app/`: a static browser app backed by Supabase for sign-in and data, with browser storage used for recovery. It has 23 authored 170-item mock exams (3,910 questions).

## Product Direction

- Professional-level mock exam.
- 170 items.
- 23 authored versions, 3,910 questions total, plus 205 short General Information questions used only by Quick Play and friends' games.
- CSC coverage-matrix audit for every version.
- Grouped section navigator and compact typed-question view.
- 3 hours and 10 minutes.
- Multiple choice.
- Invite-only email/password accounts.
- Supabase-authenticated cloud persistence with local recovery for unfinished work.
- Pause/resume, skip/revisit, timeout submit, and post-exam score/statistics views.

## Run Locally

Dependencies must not be installed in this Google Drive project folder.

Use:

```powershell
npm run check
npm run setup
npm run start
```

`npm run setup` installs the local static server only under:

```text
%LOCALAPPDATA%\csc-reviewer\node-deps
```

The app runs at:

```text
http://127.0.0.1:4173/index.html
```

The app can also be opened directly from:

```text
app\index.html
```

## Important Disclaimer

This project is an independent practice reviewer and is not affiliated with, endorsed by, produced by, sponsored by, or reviewed by the Civil Service Commission.

## Workflow

1. Read `AGENTS.md`.
2. Read `docs/Repo_Current_State.md`.
3. Pick the next open ticket from `docs/Tickets.md`.
4. Implement only that ticket.
5. Run verification from `docs/Manual_Verification_Guide.md`.
6. Update project docs.
7. Report changes, commands, verification, risks, and follow-ups.
