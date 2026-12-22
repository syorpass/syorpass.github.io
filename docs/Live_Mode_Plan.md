# Live Mode plan (2026-12-11)

**Status, 2026-12-11: live.** The user chose to build Live mode and the custom count together, with the recommended answers to the open questions below.

- **Database:** `supabase/live_challenges.sql` holds the change, and `supabase/live_challenges_rls_check.sql` is its check, which rolls back. With the owner's approval, `live_challenges.sql` was applied to the live project on 2026-12-11 in the dashboard SQL editor ("Success. No rows returned"). On the live database, `live_challenges_rls_check.sql` then passed 30/30 and `challenges_rls_check.sql` still passed 23/23. Both checks roll back.
- **Local SQL test:** `qa/2026-12-11-live/sql.cjs` runs both files and both RLS checks in PGlite, with a stand-in for Supabase auth. It passes 23/23 for the old challenges and 30/30 for live. When two rules were broken on purpose, it caught both.
- **App:** `node qa/2026-12-11-live/live.cjs shots` renders the new screens at desktop and phone size and passes 19/0. `live.cjs flow` passes 20/0. It plays a whole game with four browser profiles against a fake server that follows the SQL, including:
  - a late joiner being refused
  - one shared question and one shared leaderboard on every phone
  - server-timed answers
  - the host dropping out on an answer screen and the friends carrying on
  - a timed-out blank answer
  - the podium
- **Order to ship:** run the SQL and its check first, then push the app. Until the SQL runs, the live database refuses Live games and challenges with more than 15 questions. Async challenges with 5, 10 or 15 questions keep working either way, because the app still sends them with the original five arguments.
- **Not tested:** real Supabase Realtime, two real accounts on two real phones, and guests (anonymous accounts) in a live game. Guests can join challenges today, so they can join a live lobby too.
- **Differences from the plan below:**
  - The answer screen shows the verdict, then the leaderboard, for 10 seconds in all.
  - There is no pause.
  - The lobby needs only the host to start, so a host can play a live game alone.
  - Live players' phones listen to the game and player rows over Realtime. The plan's private channel for an "answered" count was replaced by a `live_answered` column on the game row.

## What it is

A second kind of challenge, next to today's asynchronous one. Everyone plays at the same time: the host starts the game, every phone shows the same question at the same moment, and after each question everyone sees the right answer and the leaderboard. It is like Kahoot, except that each player reads the question on their own device, so it works for friends who are not in the same room.

The async challenge stays as it is. On the create screen, the host picks **Play anytime** (today's mode) or **Live**.

## Flow

1. **Lobby.** The host creates a Live challenge, which gets the same 6-character code and link. A large code and the faces of players who have joined fill the screen. Players can only join while the lobby is open. The host taps START when ready (2–20 players).
2. **Countdown.** A 3-2-1 countdown on every device, using the existing count-in.
3. **Question.** Everyone gets the same question and choice order. The timer is the question's `expectedSeconds`, the same as now. Each screen shows a live "7 of 9 answered" count. The question closes when the time runs out or when everyone has answered.
4. **Answer screen**, about 8 seconds:
   - the correct choice
   - how many people picked each choice
   - your points, and your streak if you have one
5. **Leaderboard**, about 5 seconds: the top 5 with their place changes, plus your own place. It reuses the replay callouts (fastest answer, only one right, lead change). Then the next question starts.
6. **End.** The replay's podium and stats screen. The race replay stays available afterwards.

The host can also pause, skip ahead early, or end the game. If the host's app closes, the other players' apps keep the game moving (see "Host leaves").

## Scoring

Same as today: `1000 x (1 - time / timer / 2)` for a right answer, 0 for a wrong one, and +100 per right answer from the third in a row. One change: in Live mode the **server** measures answer time from when the question opened. That is fairer, and it stops the timer restarting when a player changes device.

## Database change (additive, needs approval)

- **New columns on `challenges`:**
  - `mode` (`'async'` or `'live'`, default `'async'`)
  - `live_index` (the current question, or null while in the lobby)
  - `live_phase` (`lobby`, `question`, `answer` or `done`)
  - `live_opened_at` (the server time when the current question opened)
- **New host-only functions:**
  - `live_start`
  - `live_next`, which moves to the answer phase or opens the next question and sets `live_opened_at = now()`
  - `live_end`

  Any player can call `live_tick`. It only moves the game on when the current question's time has run out, so the game continues if the host drops out.
- **`submit_challenge_answer` in live mode:**
  - accepts an answer only for the current question, while it is open
  - computes `answer_ms` from `now() - live_opened_at`
- **Read rule:** others' answers to question *i* become readable once that question is over. In async mode they still stay hidden until the full reveal.
- **Realtime:**
  - the `challenges` row is added to the `supabase_realtime` publication, so phones hear the host move on
  - a private Realtime channel per challenge, limited to its players by a `realtime.messages` policy, carries the lobby list and the "answered" count
- **Joining:** joining a live challenge closes once it has started. **Changed 2026-12-17 (user request):** players may join until the game ends; see `docs/Friends_Games_Release_Guide.md`.
- **Rollback:** drop the new columns, functions and policy. The async data is not touched.
- **Verification:** before going live, extend `supabase/challenges_rls_check.sql`. It must prove that:
  - a non-host cannot advance the game
  - a late or early answer is refused
  - the server time is used
  - others' answers are hidden while a question is open and readable after it closes
  - outsiders and anon can't subscribe to the channel

## Custom question count (both modes)

Today a host can pick only 5, 10 or 15 questions. The user asked for a custom number, because there are now plenty of questions for each type. Every challenge type has 92 to 506 questions that can be used in a challenge, and all 12 types together have 2,254.

- **Range:** 5 to 30. Thirty questions at about a minute each is roughly a half-hour game. Longer than that is better done as a mock exam. **Changed 2026-12-17 (user request):** 5 to 200, a live game at most 100; see `supabase/challenges_late_join_and_counts.sql`.
- **App:** the 5/10/15 buttons ([app.js:3674](../app/app.js)) become a − / number / + stepper, with quick picks for 5, 10, 20 and 30. `chDraw` already handles any count.
  - If the chosen types have fewer unseen questions than the count, the draw tops up with ones the player has seen, as it does now.
  - If they have fewer questions in total, the stepper stops at that number.
- **Database:** this changes the existing tables, still only by loosening rules:
  - `cardinality(question_ids) in (5, 10, 15)` becomes `between 5 and 30`, both in the table check and in `create_challenge`
  - `question_index between 0 and 14` becomes `between 0 and 29`
  - Rolling back means restoring the old checks, which works as long as no challenge longer than 15 exists.
- This is independent of Live mode. It can ship first, on its own, as a small change.

## App work

- Add a mode picker to the create screen.
- New screens: the lobby, the answer screen and the between-question leaderboard. The question screen reuses `chPlayScreen`. Every screen follows the approved night-town look.
- Connect over Realtime with `app.client.channel(...)`. The supabase-js v2 client that's already loaded has it, so nothing new needs installing. If the connection drops, fall back to checking every 3 seconds.
- Clock sync: each RPC returns the server time, and the app keeps the offset, so every phone counts down to the same moment.
- Sounds and music: use the existing moods (countdown, right, wrong, podium).

## Host leaves

If the host's app closes, any player's app calls `live_tick` when the timer runs out. The game keeps going and ends normally. The host can rejoin by opening the challenge again. The 72-hour deadline still applies, so a game that was left behind still reveals its results.

## Testing

- **Fake server:** extend the fake Supabase in `qa/2026-11-24-challenges/check.cjs` with the live rules. Then script three headless Edge players through the lobby, two questions, a host drop-out and the end.
- **Live database:** run the RLS check in the SQL editor. It rolls back, like the current one.
- **Real phones:** the user plays one real game with at least two accounts on two devices. Automated checks can't replace this.

## Cost and limits

The Supabase free plan allows 200 Realtime connections at once and 2 million messages a month. That covers 10 full 20-player games at the same time, and roughly a few thousand games a month. Nothing changes for the async mode.

## Size

About three working sessions:

1. Database: SQL, RLS check, and applying it once approved.
2. Lobby and sync: create, lobby, start and the question loop.
3. Finishing: the answer and leaderboard screens, host drop-out handling, the multi-player QA run, and docs.

## Open questions for the user

1. **One screen or two?** In this plan, everyone reads the question on their own phone. Kahoot puts the question on a shared big screen and phones only show the A–D buttons. I recommend own phone only, since friends usually play remotely.
2. **Late joiners:** lobby only (recommended), or allow joining mid-game with 0 points for the questions already played?
3. **Guests:** signed-in members only, like now (recommended), or let guests join by code?
4. ~~Question count~~ Decided 2026-12-11 (the user's idea): any number from 5 to 30, for both modes. See "Custom question count".
