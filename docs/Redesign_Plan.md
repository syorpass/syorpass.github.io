# Syorpass redesign plan (approved 2026-11-29)

Full page with every screen and its decision: https://claude.ai/artifact/SGzcXJvpVbGvvqYKkqpwMx (private to the owner).
Visual direction: the Design canvas boards (Main = home hub and locker; Auth, Play, Replay are built).

## Shape of the app

- Home hub: avatar card (level, XP, streak), a big Quick Play button, mode cards (Challenge Friends, Practice a Topic,
  Real Exam). Tabs: Play, Friends, Progress, plus Me (locker and settings).
- One game screen (today's challenge play screen) runs every non-exam mode: Quick Play (solo, timed), Topic practice,
  Study (no timer), Fix my mistakes (wrong and flagged questions), Friends challenge.
- Real Exam keeps its exam rules (170 items, 3:10:00, no points, pause and resume, paper mode) with the new look.

## Decisions

- One night look for the whole app; the light/dark toggle is dropped.
- Seals are retired. Rewards are locker avatars, borders and banners; each mock shows a pass tick.
- Everything kept is redesigned, paper mode included (last).
- Saved exams, scores, mistakes and flags carry over; no database change is planned for the redesign.
- Order: ship the `challenges` branch first (bot check, merge), then the home hub with Quick Play and Study, then
  Fix my mistakes, Progress and results, Real Exam, Me and the locker. Each step is mocked up and approved first.
- Done early (2026-11-29): Play with friends is in the top bar and the phone tab bar.
- Step 2 built (2026-11-30, branch `challenges`): home hub, Quick Play, Practice a topic (Speed or Study), solo end
  screen with XP and levels. Not built yet: the locker (no OPEN LOCKER button until it exists), Fix my mistakes as a
  game mode (built in step 3, below), the redesigned Progress, Real Exam setup and Me pages (they still
  use the earlier game shell).
- Step 3 built (2026-11-30, branch `challenges`): Fix my mistakes. The pile is every question whose latest finished try
  was wrong, plus flagged ones not answered right later, once each, oldest first. Rounds of up to 10, no clock,
  passages and charts beside the question, +15 XP per fix.
- Steps 4-6 built (2026-11-30, branch `challenges`, without separate mock-ups at the user's request; PC first):
  Progress and results, Real Exam setup and the rest of the pages in the hub's world and top bar; the light theme is
  gone; seals became pass ticks; Me and the locker (12 avatars, 9 borders, 6 banners unlocked by feats, wearing saved
  on the account). Phone pass done the same day (390x844 check and fixes). Paper mode redesigned the same day from approved mock-ups. Still open: friends seeing each
  other's locker avatars in challenges (they still get animals by join order), and level-based locker unlocks
  (the Main board lists none).

## Progression (approved)

XP is derived from saved history (no stored counter):

| Source | XP |
|---|---|
| Quick Play, Topic, Study | 10 per right answer, +5 per answer while on a streak of 5 or more |
| Fix my mistakes | 15 per earlier mistake now answered right |
| Friends challenge | 10 per right answer, +50 for finishing, +100 for 1st place |
| Real Exam | 2 per answered item, +300 for finishing, +500 for passing (80%) |
| First play of the day | +50 (also keeps the streak) |

Levels: level n to n+1 costs 100 + 50n XP. Titles every 5 levels: Rookie Reviewer, Steady Studier, Exam Ready,
Section Slayer, Topnotcher. Locker items mostly unlock from feats (Main board list), a few from levels. Nothing is
time-gated or paid.
