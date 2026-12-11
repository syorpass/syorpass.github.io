# Repo Current State

Last updated: 2026-11-21

## Workspace

Path:

- `H:\My Drive\mini_projects\csc_reviewer`

## Repository

- This folder is a git repository on `main`.
- `package.json` contains helper scripts only; it has no dependency declarations.
- The runnable app is a static browser app in `app/`.
- The runnable bank uses 21 manually authored Professional mock versions with 170 items each (3,570 questions) and a strict CSC coverage blueprint.
- The app has been redesigned around the supplied `states/` screenshots, with approved source-backed deviations for A-D choices, section ranges, and one-profile-per-account auth in normal production mode.
- Screenshot-parity, desktop-density, and desktop quality-repair passes have added fixture-state QA URLs, bounded dashboard/exam/sidebar/graph/modal contracts, expandable graph subgroups, and no-scroll desktop overflow checks across every supplied state.
- Runtime persistence is now implemented against Supabase email/password auth and online tables, with per-attempt question snapshots and timing analytics.
- Mock Exam Setup now supports an optional Paper answer sheet mode with two printable OMR pages, local browser-only scan recognition, manual uncertainty correction, and grading through the existing attempt submission path.
- The app is deployed through GitHub Pages Actions at `https://syorpass.github.io/` (repository `syorpass/syorpass.github.io`). The old address `https://zenon-dev98.github.io/csc-practice-reviewer/` is a redirect page from `redirect/`; see `docs/Deployment_GitHub_Pages.md`. Until the move checklist there is finished, the old address is still the live app.
- The current release uses `app.js?v=20260723-01` and
  `v5-production.css?v=20260723-04`; it includes the approved V5 cockpit
  rework, audio/avatar assets, the no-blink exam controls, Paper answer sheet
  scan-to-grade mode, the July 22 focused UI remediation, power-outage attempt
  recovery, the integer-timer synchronization hotfix, and bounded long
  ordering prompts.
- 2026-11-21: 69 question explanations no longer cite a choice letter (56 named the wrong one, and all broke under answer shuffling); phone-width charts now fit the card instead of a 620px sideways-scroll canvas (`v5-production.css?v=20261121-01`). See `docs/Audit_UX_And_Questions_2026-11-21.md` for the full audit and open items.
- 2026-11-21: Password reset links now open a "Set a New Password" dialog without the current-password field (`app.js?v=20261121-01`). Before, the link only signed the user in and Change Password still demanded the forgotten password. QA fixture: `?fixture=password-recovery`.
- 2026-11-21 redesign, stage 1: the exam screen (on-screen and paper answering) is rebuilt in the approved game-style direction from `PRODUCT.md`. New markup lives in `gx*` functions in `app/app.js`; styles are in `app/game.css`, scoped to `.gx` so the legacy cockpit stylesheets do not apply. Dark theme by default with a light toggle (stored in `localStorage` key `csc-reviewer-theme`). Analogy, paragraph-ordering, passage and chart questions have dedicated layouts; answers use A–D keys plus F to flag; the primary button reads SKIP until a choice is picked. Fonts Nunito and Literata are self-hosted in `app/assets/fonts`. Stage 2: the exam pop-ups (pause, submit, timeout, paper finish, chart) use the new style, and the submit count reads "unanswered, including N skipped". Practice sets give instant feedback: CHECK locks the answer, a green/red banner shows the correct answer and explanation, and a streak counts consecutive correct checks. The check is stored as an `answer_history` entry (`action: "check"`), so it survives refresh and resume with no schema change. QA fixture: `?fixture=practice-exam`. Stage 3: Home, Results and Review use the new shared shell (`gxShell`: top navigation, study-day streak, theme toggle, chosen avatar, phone tab bar). Home shows the resume/start panel with a live seal, the 20-seal shelf (earned at 80%+ per mock), section bars against the pass line, mistakes and a paper-exam card (`gx-paper-setup` opens setup with paper mode on). Results show the seal-earned or so-close hero, section scores with average time and the slowest question types. Review has filter tabs, a colored question strip and the new question layouts. Fixture attempts now use Mock 07 version id so the shelf maps them. Stage 4: mock exam setup (20 mock cards with seal status, on-screen or paper answering, shuffle switches), the practice page (set builder, mistakes and flagged tabs), Progress (totals, score history with the 80% line, section accuracy, run history with the more-actions menu), the account drawer, password and delete pop-ups, and the music pop-over and settings now use the game style. Field names, data-* hooks and actions are unchanged. Stage 5: sign-in, create account, the forgot-password pop-up, the loading/config/error screens and the paper scan and confirm workflow use the game style too (`gxPublicPage`, `gxAuthLayout`, `gxPasswordField`). The paper confirm grid keeps your scroll position when you correct an item. The unused fixture-only sign-in renderers and `publicShell` were removed. Every screen is now on the new style. Question bank, 2026-11-21: 50 tedious items rewritten in place with stable IDs (31 data interpretation, 19 numerical) so difficulty comes from reasoning, not long arithmetic; 21 paragraph-organization items relabeled hard to keep each mock at 50/90/30. Details in docs/Audit_UX_And_Questions_2026-11-21.md. Figure series: a new `figures` stimulus kind holds hand-authored drawing specs (`cells`, and `options` keyed by choice text so shuffled choices still match). `gxFigure` in app/app.js draws them as SVG; the token format is documented there. A figure stimulus belongs to one question, so the validator and audit exempt it from the 3-5 linked-question rule and check its cells and option drawings instead. 26 abstract-reasoning items use it. Reading passages were lengthened to 146-247 words with original sentences kept verbatim, and reading items in versions 1-13 now expect 95 seconds. Motion and sound (2026-11-21): a MutationObserver on #app runs gxAfterRender after every full re-render and tags only what changed: .is-entering (new screen: content rises in, bars/meters grow, seal rings fill, chart lines draw, numbers count up), .is-next (new question: column slides in, choices and tiles stagger), .is-popping (new pick or flag), .is-just-checked (practice: right answer bounces, wrong pick shakes). Buttons and choices press into their bottom edge; hover only brightens. A passed mock stamps the seal with confetti and a fanfare. The timer turns amber at 10 minutes and red at 2, pulsing once per remaining minute. All motion is one-shot; prefers-reduced-motion gets short fades only. A 1.7 s timer removes the motion classes so content never stays hidden if the browser pauses animations, and counters always land on the true value. Sound effects are now on by default (synthesized, quiet) with new correct, wrong, pop and fanfare tones; music still starts only when the user presses play. Reading comprehension wrong choices were rewritten (234 items) so the correct answer is no longer the longest by habit (28%, was 94%). General Information wrong choices were rewritten (377 items) as real legal near-misses; bank-wide the correct answer is now the unique longest in 19.9% of items after 124 assumption/conclusion items were also rewritten. 98 near-identical cross-mock copies were replaced with new items of the same type (2026-11-22); new General Information facts were checked by web search. The 15 chart/table sets whose rows were labelled A-D now use real row names (60 items, IDs and answer keys unchanged; 2026-11-22). Paragraph-ordering items in versions 15-20 (48 items) now label sentences I-IV like versions 1-14, so choices no longer read "A) B-A-D-C"; answer keys unchanged. Reading genres (2026-11-22): one passage per mock was replaced with an original non-report text (science explanation, history, opinion essay, editorial, short fiction, letter, economics, language and culture) with four new questions each; IDs, answer letters, difficulty and seconds were kept; a second batch did the same for the English pilot passage in mocks 4-20 (17 passages, 68 questions), and a third batch replaced all 23 Filipino pilot passages (92 questions), so all 60 reading sets are now varied genres. A defect sweep (2026-11-22) found no wrong keys or duplicate choices; it rewrote the wrong choices of 109 word-meaning and sentence-structure items that leaked the answer by length and expanded 11 numeric explanations. Practice sets (2026-11-22) are drawn fresh each time from the whole section (400 General, 1,200 Verbal, 800 Numerical, 1,000 Analytical): questions the user has never answered come first in a new random order, and answered ones are reused only when unseen ones run out. Previously the same settings always returned the same seeded first questions from a fixed 120-question slice. Exam UX pass (2026-11-22): renderExam keeps the page and passage scroll when the question stays the same (pick, flag, check, map toggle) and keeps the passage scroll within a passage set; Pause and Resume update the screen at once and sync in the background (syncPauseEvent); the question header is one fixed-height line (label truncates, Flag stays right); the question text has one size per breakpoint with text-wrap balance and no 46ch cap; choices are a step quieter; stacked passages/charts scroll inside a capped panel (46dvh tablet, 40dvh phone) so the question starts at a steady height; phone tables wrap headers and fit (79 of 80 sets; v10-q167 needs hyphenation); the question map is a full-width bottom sheet on phones with an inner scroller (.gx-rail-in) so the scrollbar stays inside the rounded corners; results messages are tiered (80+ seal, 70-79 so close, 50-69 getting there, under 50 keep building). Check script and screenshots: qa/2026-11-22-ux/. Figure series (2026-11-22): 34 defined-operator and symbol-value items became drawn figure series, so every mock has exactly 3, and a second batch of 40 (about half figure analogies: three cells A, B, C and a "?" for D) brought every mock to 5 of 10; a contact sheet rendered with gxFigure was checked for collisions. QA tooling (2026-11-22): `qa:paper` and `qa:motion` now target the game-style screens and pass (31/31 and 13/13); Playwright is installed outside the repo in `%LOCALAPPDATA%\csc-reviewer\qa-deps` and drives the installed Edge. The pause dialog now gets its entry animation (gxAfterRender treats a paused attempt as an open modal). UI/UX audit (2026-11-22, 33 screens at 390x844 and 1536x736, report in qa/2026-11-22-ux-audit/REPORT.md): Review no longer scrolls sideways on phones (a stray `.gx-review-main` align rule made the column grow to its widest line); the score-history chart fits its axis to the scores and no longer clips labels; the Time's up badge icon is visible; results put the action row right under the hero and say REVIEW ANSWERS on a perfect run; the phone results hero lost its 120px gap; line-chart value labels clear the axis; empty-state buttons stack on phones; form cards on Practice and Setup keep their own height; five figure frames fit one phone row; confetti is clipped at the page; two sub-12px labels were enlarged; the review strip is a named group. Second pass: stacked passage/chart panels fade at the bottom while more content is below (`gxStimMore`, class `.has-more`); filter and chart-measure switches are `role="group"` buttons with `aria-pressed`; the exam question column is capped at 920px and centred on wide screens; the exam header stays on one row at 375px. Exam effects phase 1 (2026-11-22, proposal in the "Exam Game Feel" artifact): a body-level layer (`#gx-fx`, `gxFxLayer` in app.js) draws sparks on one canvas and shows banners, outside #app so re-renders never cut it short. A new pick squashes, stamps and sparks; NEXT/SKIP flick or drop a copy of the outgoing question (`gxFxAdvance`, made before the re-render so the button stays instant); in mocks, the answer that empties a section fires a sweep, shockwave, sparks, short shake, a rising four-note run and a "VERBAL CLEAR · 60/60 · time · s each" banner; 25/50/75/90% answered fire milestone banners; the last blank fires a rainbow ring, confetti and an "All 170 answered" banner. Triggers fire only when this session sees the answered count rise (`gxFxProgress`), so reopening or refreshing never replays them and nothing new is saved. The Sound and effects pop-over and account drawer set Exam effects: Auto (Full in practice, Subtle in mocks), Full, Subtle or Calm, stored with the sound preference in localStorage (`csc-reviewer-audio`). Reduced motion keeps banners as fades and drops shake, sparks and springs. Background music, its player and the 45 MB of audio files were removed; only synthesized sound effects remain. Exam effects phase 2 (2026-11-23): flow combo in mocks (an item answered on its first visit within 25-100% of its bank `expectedSeconds` adds one; a skip or over 150% breaks it; back and flag never do; held in memory only, so a refresh restarts it) with a chip in the progress row (x3 Flow, x10 On fire, x25 Inferno), header flames from x5 (a canvas moved into each new header, drawn behind its content), a rainbow ring at x25 that spins 8 s then settles, and smoke plus a fizz when a 5+ run breaks; practice uses the correct-check streak (its "N in a row" chip moved from the header to the progress row so the phone header stays on one line; the run label truncates instead). The pick sound rises a semitone per flow step. Pace coach (`gxFxCoachCheck`): after NEXT/SKIP only, at milestones, each 30 minutes of clock and on pace-state change (cruising >= +5 min, on pace, behind, far behind < -10 min, final 10, done; one minute of hysteresis), at most once per 8 answers and never before 10; rotating direct lines with live numbers. TNT: under 10 minutes with blanks left the timer becomes a bomb, a fuse burns across the top in step with the clock (sparks at Full), a thump each minute and a soft tick in the last 60 s at Full; at zero a puff of smoke before the Time's up dialog. Calm turns the chip, fire and TNT off and shows the coach as a plain card. QA fixture `?fixture=exam-final` opens the mock at 9:00 left. Seal badge (2026-11-23): the animal avatars are replaced by a badge (`gxBadge`): the user's initials on a chosen colour inside a ring of 20 segments, one lit gold per seal earned (80%+ on that mock). The account drawer offers 8 colours; the stored `avatar_preset` now selects the colour (old animal values 1-20 map onto the 8 colours, 0 is gold), so there is no schema change. The legacy cockpit `avatar()` and the sprite sheet in `app/assets/avatars` are no longer used by the game screens. Friends' challenge database (2026-11-23): `supabase/challenges.sql` is applied to the project (three read-only tables with RLS, writes only through private security-definer functions behind public invoker wrappers, server-computed points, answers hidden from other players until everyone finishes, the deadline passes or the host ends it) and passed the rolled-back live check `supabase/challenges_rls_check.sql` 23/23; App screens (branch `challenges`, rebuilt 2026-11-24 in the approved Syorpass look, not merged): `app/challenge.css` (night town of books, exam-paper cards, one rounded font, no outlines), `app/challenge-fx.js` (music, effects and confetti generated in the browser) and `app/challenge-outbox.js`. Practice > Challenges opens the full-screen Friends page (your challenges; new challenge; join with a code). Play (`challenge-play`): START, a 3-2-1 count, one tap or A-D/1-4 answers, a pencil that shortens as the timer, a letter-block verdict, the bank explanation, NEXT. Results: a race replay (one lane per player, picks revealed fastest first, commentary, jump, pause, double speed) and a 3D podium with awards. Animals are assigned by join order until the locker exists; the stored badge colour is no longer shown. Answers are saved through an outbox in localStorage (`csc-challenge-outbox`, per account): the tap shows at once, saves run in order behind it and retry, a refresh resends them, and `finish_challenge` is never called while an answer is waiting. A database refusal (challenge ended or finished) is reported and dropped; anything else is retried. Motion follows the effects level and reduced motion; sound follows the app's sound setting. Checks: `npm run check:outbox` and `qa/2026-11-24-challenges/check.cjs`. Cache keys on the branch: `app.js?v=20261124-02`, `game.css?v=20261124-02`, `challenge*.{css,js}?v=20261124-01`. Home shows a card for a challenge waiting on you or results you have not watched (watched state in localStorage); `?view=join&code=XXXXXX` opens the join screen with the code filled in. Fixtures: `challenges`, `challenge-new`, `challenge-join`, `challenge-play`, `challenge-waiting`, `challenge-replay`. Sign-in and guests (branch `challenges`, 2026-11-24, not merged; `supabase/guests.sql` applied to the live project 2026-11-24, live check 28/28; Google on since 2026-11-24 for listed test users, anonymous sign-ins on for testing): the create-account and sign-in pages are replaced by the approved Syorpass screens (`auPage` and the other `au*` functions in app.js, styles under "Sign-in and guests" in `challenge.css`). Welcome asks for a challenge code; a code plus a nickname makes a Supabase anonymous user and joins. Sign up is Google only; a first Google sign-in picks a nickname and confirms 13+ before any profile row is written, and the profile name is that nickname. Log in keeps email and password. A guest can open only the Friends and challenge screens (`AU_GUEST_VIEWS`, enforced again in the database). "Save my progress" flushes the outbox, keeps a one-hour single-use token in sessionStorage during the trip to Google, and calls `claim_guest` from the new session. `enterApp()` is the one way in for every kind of sign-in; the auth listener never calls Supabase itself. Error parameters from a cancelled Google sign-in are removed from the address before supabase-js starts (some versions end the guest session on one) and their text is never shown. `app/captcha.js` adds Turnstile to sign-in, guests, reset, password change and the admin console when `turnstileSiteKey` is set (GitHub variable `TURNSTILE_SITE_KEY`). PC audit (branch, 2026-11-29, `qa/2026-11-29-pc-audit/REPORT.md`): figures in challenge questions were invisible (light ink on white) and are fixed; analogies stay on one line on PC; the play card and tiles are capped at 1180px and rescaled; replay lanes have one height so two players no longer fill the screen; 1920x1080 and up enlarge the card pages 25%. `AUDIT=1 node qa/2026-11-24-challenges/check.cjs` runs the PC-only capture. Repeats (branch, 2026-11-24): `app/question-pick.js` keeps a word, answer or near-copied prompt from appearing twice in one challenge or practice set (`npm run check:pick`); mocks already have no repeated word. New vocabulary (2026-11-28): 104 word-meaning items that repeated a word tested in an earlier mock (58 English, 46 Filipino) now test new words, so all 200 test different words; IDs, answer letters, difficulty and timing are unchanged, and the right answer is the unique longest choice in 1 of the 104 (bank 16.2%). Source and the one-off writer: `scripts/data/new-vocabulary-2026-11-28.json`, `scripts/data/apply-vocabulary.cjs`. Rename (branch, 2026-11-24): every screen, the tab, the admin console and the printed paper sheet say Syorpass (`gxBrand`, `assets/icon.png`, `assets/challenge/logo*.webp`); the repository and the site address keep their old names. `app/privacy.html` is the privacy page (linked from the sign-in, Friends and Account screens); update it when stored data, services or retention change. Fixtures: `create`, `signup`, `guest-name`, `google-name`, `select`, `forgot-password`, `forgot-error`, `forgot-success`, `save-progress`, `guest-friends`. Check: `qa/2026-11-24-challenges/auth.cjs` (real supabase-js against a fake server). Cache keys: `app.js?v=20261129-03`, `game.css?v=20261129-01`, `challenge.css?v=20261129-02`, `captcha.js?v=20261124-01`, `admin.js?v=20261124-02`. Focus: inside the game screens every focused input, button and link gets one ring in the select blue; password fields dropped the legacy `field-with-icon` class that drew a second teal frame. Impact pass (2026-11-23, after the user found the effects too tame): Auto is now Full everywhere (mocks were Subtle). Every first answer sends a glowing orb from the picked key into its section bar, which gulps it with sparks; picks also get a light sweep, a ring, 12 sparks and a small kick. Section clears, halfway and all-answered fire a single screen flash, a hit-stop punch, a slam title with spinning light rays in the middle of the screen, a low boom, confetti and a hard shake of the question area (CSS keyframes on `.gx-main`, up to 9 px over 500 ms; shaking the whole screen delayed Pause by ~250 ms in testing); other milestones and flow tier-ups slam a smaller title. The screen edges glow warmer as the flow combo climbs. Practice checks get a green flash and burst when right, a red flash and shake when wrong. Reduced motion keeps only fades; Subtle and Calm keep the earlier banners.
- Redesign step 2, home hub and solo play (branch `challenges`, 2026-11-30, not merged; mock-up boards Hub, PlaySetup, SoloEnd and HubPhone on the Design canvas, approved): Home (`renderDashboard`) is now the night-town hub on the challenge screens' look: logo, tabs Play / Friends / Progress (a bottom bar on phones), streak, sound and the Me button (account drawer). Quick Play (10 fast questions from the weakest measured section, or a default mix), the level card, and four modes: Practice a topic (`play-setup`: question types by section, Speed or Study, 5/10/20), Fix my mistakes (opens the existing mistakes tab for now), Play with friends, Real Exam (continue the open mock or set one up; paper stays in setup). The seal shelf, section meters and paper card left Home; Progress keeps the section numbers. Solo runs (`solo`, `solo-end`) use the friends' game screen (`chPlayScreen`, shared with `challenge-play`) and are saved as ordinary practice attempts with `options.solo = { kind, skills, timers }` (Study has no timers: no clock, no points); each answer is written at once and keeps its time in `answer_history[].ms`, so points and the end screen are recomputed from history. The end screen shows score, points, XP gained, the level bar and every answer with its explanation, and says when the save has not landed. XP and levels (`app/progression.js`, `npm run check:xp`) are derived from finished attempts and finished challenges, never stored; Fix my mistakes XP and the locker come with their own steps. `flushDirty` now saves answers before the attempt row: the other order let a page closed between the two writes discard the device's recovery copy of the answers. Check: `node qa/2026-11-30-hub/check.cjs` (22 named checks, real save path against a fake Supabase). Cache keys: `app.js?v=20261130-01`, `progression.js?v=20261130-01`, `game.css?v=20261130-01`, `challenge.css?v=20261130-01`.
- Redesign step 3, Fix my mistakes (branch `challenges`, 2026-11-30, not merged; boards FixHome, FixPlay, FixEnd and FixPhone on the Design canvas, approved): the Home card opens `fix`, the pile (`fxPile` in app.js). It holds every bank question whose latest finished try was wrong (unanswered counts) plus questions flagged in a run and not answered right in a later run, once each, oldest first; friends' challenge answers and unfinished runs are not used. Nothing is stored: a right answer in any later run takes a question off. The screen shows the count per section, an All/section filter, FIX N (up to 10) and the next five with where they were missed; "See every mistake by exam" opens the old mistakes tab. A fix run is a solo run (`options.solo.kind = "fix"`, no clock, explanation after each) built from the current bank text; each question says where it was missed ("Missed in Mock 17", "Missed again"). Reading passages and charts sit beside the question (`chPlayScreen` with `stimulus`, `.chx-split`; the passage scrolls in its own panel, and after an answer only the right answer and your pick stay). The end screen counts fixes, shows the pile shrinking and offers FIX N MORE. XP: 15 per fix (`CSC_XP.fix`). `qa/2026-11-30-hub/check.cjs` now has 32 checks and seeds a finished mock with wrong reading items. Cache keys: `app.js?v=20261130-02`, `progression.js?v=20261130-02`, `challenge.css?v=20261130-02`.
- Redesign steps 4-6 (branch `challenges`, 2026-11-30, not merged; built without separate mock-ups at the user's request while they were away, PC first, phone layouts not reworked): Step 4, Progress and results: `gxShell` now wraps Progress, Results, Review, Real Exam setup and the practice page in the hub's world and top bar (`.gx.chx.is-shell` night palette in `challenge.css`); the light theme and every theme toggle are gone (`gxTheme()` always returns dark). Progress shows your level, XP by source (`gxXpParts`) and Quick Play for the weakest section; Results show the XP the run earned and the level bar (`gxLevelBlock`). Seals are retired in wording: a passed mock shows a tick (`gxPassTick`), "Mock 07 passed!", "mocks passed". A finished solo run opens its own end screen from Progress. Step 5, Real Exam: setup is titled Real Exam, mock cards say "Passed · best 87%" with a tick, the exam rail says "This mock"; exam rules, paper mode and the exam screen are unchanged. Step 6, Me and the locker: the Me button opens `me`, a profile card with your banner, avatar, level and Account and settings, and the locker (12 avatars, 9 borders, 6 banners from the approved Main board). Unlocks are derived from history (`app/locker.js`, `gxFeatStats`, `npm run check:locker`); Inferno asks for 20 right in a row because the exam's fire combo is not saved. What you wear is stored in the account's `user_metadata.locker` (no database change) and falls back to the starter items if a saved item is not unlocked. The avatar in its border replaces the seal badge in the top bar, level card, account drawer, game screen and end screen; the badge colour picker is gone. End screens and Results say "New in your locker". Rings turn once on hover or focus in the locker only; reduced motion keeps them still. Art: Microsoft Fluent Emoji (MIT) under `app/assets/locker/`. The privacy page mentions the locker. `qa/2026-11-30-hub/check.cjs` has 36 checks. Cache keys: `app.js?v=20261130-06`, `challenge.css?v=20261130-05`, `game.css?v=20261130-02`, `locker.js?v=20261130-01`. A final PC sweep (14 fixture screens at 1536x736 with lower content) found and fixed: tabs not centred on content pages, a pass tick shown at 0 passes, the moon crowding content cards.
- Phone pass (2026-11-30, branch `challenges`): every reworked page checked at 390x844 in `qa/2026-11-30-hub/check.cjs` (new check "phone: every page fits sideways", 37 checks, full-height phone shots of Fix, setup, Quick Play, end, Me and Progress). Fixes: Practice/Review tabs share the row at 14px so Challenges is no longer cut off; card headers wrap so a filter row sits under its title with the refresh button beside it; analogy tiles shrink on phones (<=480px) so long words stay whole; end-screen stat numbers stay on one line. Cache keys: `game.css?v=20261130-03`, `challenge.css?v=20261130-06`.
- Paper mode redesign (2026-11-30, branch `challenges`, approved mock-up boards PaperExam, PaperScan, PaperConfirm and PaperPhone on the Design canvas): the paper exam keeps the exam screen and its wiring but renders `.gx.is-paper` (night town, parchment question card, bubble-style read-only choices, "Item 43", chips "Mock 07 · Paper" / "Shade on your printed sheet" instead of the answered bar, a "Jump to an item" rail with section ranges instead of answered counts and the seal, and a pace tip). Scan and confirm (`renderPaperWorkflow`) use the shared night shell `.gx.chx.is-shell.is-paperflow` with parchment cards: "Pens down! Scan both answer sheets.", step pills in the top bar; confirm leads with "We read N of 170. Check these M." and lists only the items that need a look (two marks, faint, blank; fixed ones stay marked Fixed so rows never jump; buttons use `data-paper-fix`), a summary with per-page maps, then the grade card (blank confirmation switch, "GRADE MY SHEET · M LEFT") and the full 170-answer grid below (`#paper-all`). Unclear marks with no letter count once, as unclear. Scanning, recognition, scoring and storage are unchanged. `scripts/qa-paper-mode.cjs` confirm heading assertion updated to the new heading. Cache keys: `app.js?v=20261130-07`, `challenge.css?v=20261130-07`.
- Hub balance pass (2026-12-03, branch `challenges`, approved canvas board "NEW: Home hub, balanced"): the Quick Play card and mode cards sit centred in the free height; a Today strip (`hubToday` in `app/app.js`) sits below them with answers right in the last 7 days, the weakest section (`soWeakest`) and the last Real Exam score with Passed/Not yet, all computed from saved attempts. Six still characters (cat, fox, owl, hamster, sloth, carabao) stand on the hill either side of it (`.chx-crowd.is-hub`, hidden at 1240px wide or 700px tall and below). Quick Play is tighter (112px art, 58px title), mode descriptions are 17px semibold, and an empty Fix my mistakes card uses a softer pink with an outlined pill. The locker stays on its own Me page; the hub only links to it. The hub check adds "hub d: Today strip clear of cards and characters" and a full-height phone hub shot. Cache keys: `app.js?v=20261203-01`, `challenge.css?v=20261203-01`.
- Older iPhones (2026-12-03): `app/challenge.css` was written with native CSS nesting, which Safari before iOS 17.2 drops or misreads, so every redesigned screen showed unstyled on an iOS 16 phone. The file is now flat (every rule carries its full `#app .chx ...` selector), converted mechanically; a same-screen swap of old and new stylesheets in headless Edge gave identical computed styles on every hub and challenge suite screen except values that live timers change between reads. `scripts/check-css-flat.mjs` (now part of `npm run check`) fails on any nested rule in `app/*.css`. The app's JavaScript needs iOS 15.4+ (`Array.prototype.at`). Cache key: `challenge.css?v=20261203-02`.
- Log out and auth fields (2026-12-09): the Me card now has a visible, keyboard-reachable "Log out" link under "Account and settings", using the existing `signout` action (the Account drawer button reads "Log out" too). Guests never reach the Me page, and signing a guest out would drop their unsaved progress, so they get no such link. `.chx-input` now sets `color-scheme: light`: the auth pages sit in a dark `color-scheme`, so Chromium's `!important` autofill style painted a translucent blue-purple field under our forced dark text. Not reproduced with real autofill; the other candidate, iOS 16 dropping the nested `.chx-input` rule, was already fixed by the flatten commit. Evidence: `qa/2026-12-09-logout-reset/`.
- Countdown cloud (2026-12-09): the 3-2-1 before a challenge or Quick Play rebuilt the whole screen each tick (its `chWorld` key held the number), so the cloud's bob and the stars restarted every 850 ms and the cloud jerked. `chCountIn` now keys the screen by run id and swaps only `.chx-count`; the number still slams in each tick. Timing evidence: `qa/2026-12-09-getready-cloud/`. Cache key: `app.js?v=20261209-02`.
- Hub mode icons (2026-12-09): the four Home mode cards (Practice a topic, Fix my mistakes, Play with friends, Real Exam) use original icons instead of Microsoft Fluent Emoji: `app/assets/challenge/mode-topic|mode-fix|mode-friends|mode-exam.webp` (192px, transparent, no outline, the card's soft drop shadow only (a cream outline was tried and rejected); the hub image URLs carry `?v=20261209-02`). Style approved by the user: playful cartoon 3D for young adults, gold/teal/peachy coral/cream/plum only. Made with ChatGPT image generation from the user's account, background removed with ChatGPT's Remove BG, cut and outlined in the browser; concept rounds and the final sheet are in `qa/2026-12-09-icon-concepts/`. Other screens (quick.webp, pencil.webp on the paper and fix screens, characters, locker) still use Fluent Emoji (MIT, `LICENSE-FLUENT-EMOJI.txt`). Phone mode icons are 56px (were 48); desktop stays 64px so the hub still fits 1536x736. Cache keys: `app.js?v=20261209-04`, `challenge.css?v=20261209-02`.
- Idle motion (2026-12-09, user request): characters, avatars and illustrated icons loop by default. The hub characters bob again (the 2026-12-03 still version is reverted), the Quick Play and Fix icons bob (the four hub mode icons stay still, at the user's request), every locker avatar (top bar, Me, locker, game and end screens) sways inside its ring (`chx-sway`), and the end-screen face bobs forever instead of twice. Reduced motion and the Calm effects level stop all of it (existing rules). AGENTS.md's motion section now allows these loops. Hub check adds "hub d: icons and characters loop" and "hub d: reduced motion keeps them still" (40 checks). Cache key: `challenge.css?v=20261209-04`.
- Challenge repeats (2026-12-09): a new challenge or solo run (`chDraw`) now treats every question in the player's earlier challenges as seen, along with mock and practice answers. Unseen questions come first in random order and seen ones fill in only when unseen run out (previously the whole pool was reused once fewer than `count` were fresh, and challenge history was ignored, so repeats started by the second or third game). The default three skills hold 560 eligible questions (about 56 ten-question games); all 12 hold 2,160. Check: `node qa/2026-11-24-challenges/check.cjs draw`. Cache key `app.js?v=20261209-05`. Question-bank gap analysis against a published reviewer: `docs/Question_Bank_Gap_Analysis_2026-12-09.md`.
- Mock 21 (2026-12-11): `app/question-bank/version-21.js` adds 170 original items on the standard blueprint, aimed at the gaps in `docs/Question_Bank_Gap_Analysis_2026-12-09.md`: 5 antonyms (2 Filipino), 6 error items with a "No error"/"Walang mali" choice (2 keyed No error), preposition/article/confused-word completions, punctuation and sentence-type items, 5 choose-the-pair and 2 Filipino analogies, text flowcharts, coded language, letter and letter-number series, ranking chains, basic algebra (signed integers, GCF/LCM, expressions, equations, words-to-algebra, number problems), original price from a percent, missing value from an average, meeting and opposite-direction motion, a percent-share budget table and a score-range frequency chart, and newer law facts (PD 1586 ECC, RA 6969, RA 9729, RA 9512, RA 11596, RA 9710, RA 11313, EO 70) checked against lawphil.net and cited by section. All items are `needs_review`. The validator, audit and pick check now expect 21 versions; the Real Exam subtitle counts mocks instead of saying 20. `question-pick.js` skips the capitalized instruction word in antonym prompts when finding the tested word, and ignores item-type instruction wording when comparing prompts, so choose-the-pair analogies no longer look like copies of each other. Render check: `node qa/2026-12-11-v21/shots.cjs`. Cache keys: `app.js?v=20261211-01`, `question-pick.js?v=20261211-01`, `version-21.js?v=20261209-01`.
- Pie charts and tap targets (2026-12-11): a `pie-table` stimulus kind (rows of [label, percent]) draws a donut with a text legend above the values table (`gxStimulus`, `.gx-pie` in `game.css`); the validator accepts it. Progress run-row buttons, their menu button and the run filters are 44px. Cache keys: `app.js?v=20261211-02`, `game.css?v=20261211-01`.
- The public GitHub repository is `https://github.com/syorpass/syorpass.github.io` (moved from `zenon-dev98/csc-practice-reviewer`).
- The Supabase SQL/Auth Hook setup from `supabase/schema.sql` has been applied, including authenticated table grants and the `public.hook_validate_invite_code` Before User Created hook.
- Supabase Auth email/password is enabled. Confirm email has been on since 2026-11-24 (it protects accounts from being claimed through Google), so new invite-code sign-ups on the currently deployed page stop at "Email not confirmed" until the new sign-in screens are merged.
- Project dependencies must not be installed in this Google Drive folder.
- Optional local server dependencies are installed under `%LOCALAPPDATA%\csc-reviewer\node-deps`.
- Optional local QA dependencies are installed under `%LOCALAPPDATA%\csc-reviewer\qa-deps`, outside the Google Drive workspace.
- Release verification is lean and diff-triggered: syntax and focused local
  checks run only when relevant, question validation/auditing runs only for
  bank-affecting changes, full visual/interaction/mobile/motion audits are
  opt-in, and deployment uses one Actions result plus one live cache-key HTTP
  check.
- The Pages workflow packages the static app without reinstalling Node or
  repeating question-bank validation.
- A separate administrator console is available at `admin.html`. Cross-user
  reads require explicit administrator enrollment and are enforced by Supabase
  RLS; the static app contains no service-role credential. Administrators can
  perform a typed-confirmation attempt deletion through a server-checked RPC.
  The original attempt, answers, pauses, administrator ID, reason, and
  timestamp are preserved in the deletion audit table; no replacement attempt
  is created. The production migration is `supabase/admin_attempt_delete.sql`.
- Active exams now checkpoint to Supabase at least every 3.5 seconds and keep a
  per-account browser recovery snapshot for unsynced answers/current position.
- Fractional wall-clock precision is retained in memory but converted to whole
  seconds at the Supabase boundary, matching the existing integer columns and
  preventing timer values from blocking answer checkpoints.
- Long paragraph-ordering prompts keep their instruction visible and place only
  the statement list in a bounded internal scroller, preserving visible A-D
  choices and the fixed exam action bar at the primary desktop viewport.
- Preset profile avatars use their built-in artwork frame without a redundant
  generic outer avatar border. Avatar-picker buttons also remain visually
  frameless and use an artwork glow for hover, focus, and selection.

## July 22 Focused UI Remediation

- Paragraph-organization questions now render Roman-numeral or numbered statements as separate aligned rows instead of one wrapped paragraph.
- The user-facing Cafe Jazz and Classical libraries contain six CC0 tracks each; the former Alex McCulloch selections are retired from the runtime library.
- Account Settings audio controls update in place, preserving drawer scroll and keyboard focus. Section dividers now follow the Audio block instead of crossing password controls.
- The signed-in audio popover is absolutely anchored and no longer changes the brand, navigation, or account-control geometry when opened.
- Results actions for Answer Review, weakest-area practice, and same-version retakes are real deep links, so browser context-menu and new-tab behavior work normally.
- Answer Review uses five navigator columns (`#`, General, Verbal, Numerical, Analytical), section-owned colors, and aligned state icons. The retired P/R column is removed.
- Clipped-corner containers were retired from the active desktop UI. Pause, Setup, Progress Section Accuracy, Attempt Records, and Account Settings received focused spacing and containment repairs.
- Progress lists all attempts returned for the current authenticated user and now identifies that account beside a manual Refresh Records action. The client has no time-based attempt deletion or retention filter.
- Focused final QA at the maximized Edge content viewport (`1536x736`) captured eight affected states with zero console/document failures, sampled overflows, or automated visual defects. Six final targeted interaction assertions also passed.
- Ponytail has been installed into `C:\Users\Acer\.codex\skills\ponytail`; restart Codex to load it as a named skill in future sessions. The project `AGENTS.md` now includes a Ponytail guardrail for this repo immediately.

## Existing Files

- `image_01.jpg` through `image_29.jpg`
- `desktop.ini`
- Documentation files created by T0000
- `docs/Completion_Reports.md`
- `docs/Generated_Bank_Audit.md`
- `docs/Stitch_Prompts.md`
- `DESIGN.md`
- `data/source_question_index.csv`
- `data/answer_key_set_h_v3_2026.json`
- `data/generated_bank_audit.json`
- `app/index.html`
- `app/app.js`
- `app/styles.css`
- `app/cockpit-theme.css`
- `app/v5-production.css`
- `app/question-data.js`
- `app/question-bank/manifest.js`
- `app/question-bank/version-01.js` through `version-20.js`
- `app/assets/brand-shield.svg`
- `app/assets/fonts/barlow-condensed-*.woff2` / `.ttf`
- `app/assets/fonts/rajdhani-*-latin.ttf`
- `app/assets/icons/*.svg`
- `app/assets/create_profile_background.png`
- `app/images/image_01.jpg` through `app/images/image_29.jpg`
- `scripts/audit-question-bank.mjs`
- `docs/Question_Bank_Authoring_Standard.md`
- `data/question_bank_quality_audit.json`
- `scripts/check-dependencies.ps1`
- `scripts/setup-local-deps.ps1`
- `scripts/start.ps1`
- `scripts/validate-static-data.mjs`
- `scripts/qa-cockpit.cjs`
- `scripts/qa-interactions.cjs`
- `supabase/schema.sql`

## Source Images

Observed page roles from initial inspection:

- `image_01.jpg`: cover page
- `image_02.jpg`: table of specifications / examinee notice
- `image_03.jpg` onward: exam question pages begin
- `image_24.jpg` and `image_25.jpg`: answer sheet pages
- `image_29.jpg`: disclaimer page

Detailed page inventory is tracked in `docs/Content_Audit.md`.

Current source item boundaries:

- General Information: 1-20
- Verbal Ability: 21-80
- Numerical Ability: 81-120
- Analytical Ability: 121-170

## Tooling Notes

- `python --version` returns Python 3.12.10.
- `tesseract` is not available on PATH.
- Content extraction used image inspection and source-page rendering.
- The app loads `app/question-bank/manifest.js` plus 20 hand-authored version files containing 3,400 questions total.
- The authored questions include CSC skill metadata, provenance, review and quality status, explanations, and optional shared stimulus data.
- Strict static and quality audits enforce exact coverage and difficulty, four data groups per version, answer balance, accessible stimuli, and zero exact, normalized-template, or shuffled-choice duplicates.
- The original image-backed `app/question-data.js` remains available as source fallback and audit trail.
- Impeccable CLI detection has been run against `app/` and currently returns no findings.
- Browser fixture QA has been run for `create`, `select`, `dashboard`, `setup`, `exam`, `exam-collapsed`, `graph`, `pause`, `submit`, `results`, `review`, `practice`, `recent`, and `profile-modal` at `1904x913` and `1536x816`; document/body scrollbars and sampled container overflow are clean after T0014.
- Microsoft Edge-channel desktop QA exposed and repaired the T0013 forced-fit visual regression: dashboard cards now keep proportional row spacing, exam question groups use bounded internal sidebar scrolling, result/fun-fact cards fit without clipping, and the profile modal is compact without giant blank zones. Static assets are cache-busted through `v=20260705-3`.
- The public auth entry states now use account language and the `states/v2/sign_in.png` direction: create account includes two-column password/confirm-password fields with eye toggles and validation, sign-in uses the v2 icon-label left rail and `New here? Create account` switch, and static assets are cache-busted through `v=20260705-9`.
- The project screenshot-parity rules now explicitly require optical checks for icon glyph quality, icon size, icon positioning, proportional full-page spacing, font family/style, font hierarchy sizes, line heights, font colors, and contrast roles before UI work can be called complete.
- T0029 adds the v4 visual contract, v5 state manifest, content-proportional final overrides, per-question telemetry, nickname-first account personalization, 20 animal avatars, a dedicated password dialog, persistent exam navigator scrolling, explicit audio controls inside Account Settings, and the release-gate QA artifacts under `qa/t0029-*`.
- Signed-in account-era flows have been reworked: the signed-in header now uses only the brand and upper-right account control, Account Settings replaces Manage Profile, Switch/Edit Profile and preset profile photos are retired, Practice and Review Mistakes now open purposeful setup/review hubs, Recent Attempts can display more than two attempts, and exam Next/Skip behavior is explicit.
- Maximized Microsoft Edge QA for T0022 ran at `1528x732` with no document/body scrollbars or console errors on the checked signed-in states. QA screenshots are saved under `qa/t0022-edge-final`, `qa/t0022-edge-r7`, and `qa/t0022-edge-r8`.
- Static assets are cache-busted through `v=20260706-1`.
- Stitch was used in an authenticated browser session to generate the `Civil Service Exam Cockpit` dashboard direction. Stitch's `Code to Clipboard` export returned the original prompt rather than source code, so the app implementation was manually matched to the generated visual and agent summary.
- T0023 replaced the signed-in Home screen with a measured dark training cockpit: active-run ring, section checkpoints, personal records, command panels, and section performance are connected to real attempt data rather than decorative KPI fixtures.
- The cockpit typography and required icon subset are self-hosted, with no runtime font/icon CDN or frontend framework. Static assets are cache-busted through `v=20260710-15`.
- Final Edge-channel QA passed at `1904x913` and `1536x816` with no document overflow or console errors. Route, account-modal, answer/clear/next/previous/skip/flag, pause/resume, submit, graph-modal, practice-tab, review-filter, and review-navigation interactions were exercised.
- Final T0023 evidence is stored under `qa/t0023-parity-final-r2`, `qa/t0023-parity-interactions`, `qa/t0023-parity-state-final`, and `qa/t0023-control-sequence`.
- T0024 now uses one `cockpit-theme.css` layer for all public, signed-in, exam, result, review, dialog, and mobile states. The retired `study-hub.css` and `final-overrides.css` files are no longer loaded.
- Desktop viewports at or above `1100px` render a centered uniform `1672x942` logical frame; `1904x913` and `1536x816` preserve the reference ratio with balanced ambient margins and no document scrolling.
- Mobile uses normal stacked document flow, a compact account header, bottom navigation, a slide-over question navigator, and internally coherent setup/practice/progress/review/account layouts.
- Password reset, delete-account, and delete-attempt flows are in-app dialogs; no native `prompt()` or `confirm()` calls remain.
- Final T0024 Edge evidence is stored under `qa/t0024-cockpit-final-desktop`, `qa/t0024-cockpit-final-mobile`, `qa/t0024-cockpit-mobile-full-r2`, `qa/t0024-cockpit-modals-final`, and `qa/t0024-cockpit-interactions-final`.
- The final fixture sweep covered 36 states at three desktop sizes (`108` screenshots) and two mobile sizes (`72` screenshots), with zero console/document failures and zero sampled element overflows. The interaction harness passed `15/15` checks across `59` screenshots.
- T0032 replaces the repository operating instructions with the hardened account, exam, persistence, security, accessibility, spacing, visual-QA, and deployment contract. It adds dedicated Manual Edge State and Interaction and Visual Parity Quality agents.
- T0032 uses pointer-versus-keyboard input modality so mouse clicks do not add a distracting auth/account field ring while keyboard focus remains visible. It also repairs the Study Hub title fill, Mock Exam Setup label/value and section scale, Practice & Review heading clearance, and mobile Practice & Review scroll ownership.
- Decorative animation and transition rules are disabled pending a purposeful motion specification. The interaction harness verifies that no animation remains active under normal-motion browser settings.
- T0032 release evidence includes 42/42 interaction checks across 72 screenshots and a 222-screenshot fixture matrix across logical desktop, `1904x913`, `1536x816`, `1536x736`, `390x844`, and `412x915`, with zero console/document failures, sampled overflows, geometry defects, or active animations.
- T0032 replaces the superseded additive V5 patch with `app/v5-production.css`, the final production visual authority for all 37 canonical states and their desktop/mobile variants.
- T0032 local release evidence includes 185 desktop screenshots, 74 mobile screenshots, 72 automated interaction screenshots with 42/42 checks passing, and 52 maximized external-Edge screenshots. The item 80 to item 21 path, More/Less, answer-gated Next, pause/resume, submit, and Account Settings entry all pass.
- Static assets are cache-busted through `app.js?v=20260714-04`, `cockpit-theme.css?v=20260714-02`, and `v5-production.css?v=20260714-04`.

## Current Active Ticket

- `T0042 - Paper Exam And Scan-to-Grade Mode` is implemented and pending live
  deployment verification.
- `T0040 - Enforced QA Gates And Complete V5 Rework` is active.
- The authored bank remains unchanged; its qualified independent second review
  is still a separate content gate.

## T0042 Outcome

- Added On-screen and Paper answer sheet modes to Mock Exam Setup. Paper mode
  locks shuffling off and prints two version-labelled sheets for items 1-85 and
  86-170.
- Paper attempts retain question browsing and flags while keeping choices
  read-only. Finishing or timing out freezes the attempt before scan review.
- Added browser-local JPG/PNG normalization, alignment correction, 170-answer
  recognition and correction, explicit blank confirmation, and submission of
  extracted A-D answers through the existing scoring/persistence path.
- Scan images never enter the Supabase payload. Paper results are labelled and
  omit unsupported answer-change claims.
- Local release evidence passes `npm run check`, the dedicated 31/31 paper
  workflow matrix, and the full interaction matrix. Physical camera permission
  capture and real two-device handoff remain hardware/account verification.

## T0035 Outcome

- Replaced the grouped-chart renderer's mismatched CSS axes and independently positioned bars with one responsive SVG coordinate system.
- Bar bottoms now share the exact zero baseline used by the axis and grid; the vertical range uses a rounded data-derived maximum instead of a fixed 0-120 scale.
- Desktop charts resize inside their panel without overflow, while phone layouts preserve physical label size in a bounded horizontal chart viewport.
- The fixture harness now rejects detached bars, bars outside the plot, zero-gridline mismatch, and desktop chart overflow.
- Local and live Edge chart matrices passed all `14` graph/modal captures across `1672x942`, `1904x913`, `1536x816`, `1536x736`, `1366x768`, `390x844`, and `412x915`.
- GitHub Pages serves the repair from commit `3aed02f` with asset version `20260716-03`.

## T0034 Outcome

- Fixed the authored-bank navigator dropping ordinary items whenever the same section also contained shared reading or data stimuli.
- The navigator now renders individual-item ranges and shared sets in one ordered sequence with every question represented exactly once.
- Verbal Ability exposes all 60 items from 21 through 80, including the previously missing 51-72 range, and shared passages are labeled as Reading Sets.
- Local and live Microsoft Edge interaction suites pass `41/41` checks, including direct navigation to items 21, 51, and 80 without refresh.
- GitHub Pages serves the fix from commit `83c0d19` with `app.js?v=20260716-02`.

## T0033 Outcome

- Replaced the generated production artifact and generator with 20 manually authored question-bank source files containing 170 stable items each.
- Preserved the documented CSC Professional scope and per-version difficulty blueprint while eliminating detected exact, normalized-template, and shuffled-choice duplicates.
- Added a strict authored-bank audit to `npm run check` and stored its machine-readable report at `data/question_bank_quality_audit.json`.
- Improved chart/table readability with per-metric visualization and exact values instead of aggregating unlike columns into an ambiguous total.
- Local and live Microsoft Edge runtime checks loaded all 3,400 questions and every cache-busted bank asset without console errors or overflow in the checked setup/graph states.
- GitHub Pages serves the authored bank from release commit `0ed9ddb` with asset version `20260716-01`.
- All items remain `needs_review`; qualified independent second review is still required before broader use.

## T0032 Outcome

- Promoted the approved V5 cockpit language from an incomplete override into a complete production state layer rather than another recolor or small spacing patch.
- Repaired the full desktop/mobile page matrix, all system/auth states, signed-in navigation, Setup, exam/navigator/chart/dialog states, Practice & Review, Progress, Results, Answer Review, and Account Settings.
- Final local automated QA is clean across five desktop and two mobile viewports; interaction QA passes 42/42 checks, including the permanent item 80 to item 21 regression.
- Maximized external Edge at 100% zoom captured every canonical state and the critical interaction paths under `qa/t0033-v5-production-edge-manual/`.

## T0031 Outcome

- Reproduced the item 80 to item 21 navigation failure in maximized external Edge: expanded sections rendered only a moving 20-item slice, so item 21 was absent from the DOM at item 80.
- Expanded sections now render their complete question range while the existing bounded sidebar owns scrolling, eliminating the nested-scroll trap.
- Added an automated 80-to-21 regression to the permanent interaction harness.
- Local and live Edge interaction suites passed 33/33 checks; the exam state passed all six target viewports, and targeted mobile navigation passed at `390x844`.
- The cache-busted fix is live from commit `25f3575` and was manually verified in maximized external Edge at 100% zoom.

## T0030 Outcome

- Reopened the original pasted request and completed every restored product, interaction, analytics, and visual requirement rather than relying on the incomplete T0029 summary.
- Added `app/v5-parity.css` as the measured V5 state layer under the invariant V4 shell, without introducing a framework or dependency inside Google Drive.
- Distinguished live Exam Sections completion from historical Section Accuracy and inventoried answer, timing, navigation, pause, visibility, flag, skip, and answer-change analytics in `docs/Analytics_Inventory.md`.
- Added nickname-first identity, 20 animal avatars, a dedicated current/new/confirm password flow, icon-first stable navigation, reduced-motion-safe cockpit animation, and the full Practice/Review/Progress/Results/Review state set.
- Final local QA produced 222 screenshots across six viewports with zero console/document/element-overflow failures; interaction QA passed 29/29 checks across 64 screenshots.
- The cache-busted `acc5b2b` build deployed successfully to GitHub Pages, passed live state and interaction checks, and was manually inspected in maximized external Edge at 100% zoom.

## T0029 Outcome

- Unified all canonical states under the v4 cockpit shell and documented the invariant shell/reference contract before implementation.
- Added account personalization and security rework: nickname-first identity, 20 animal avatars, compact audio controls, and a dedicated password-change dialog.
- Added privacy-conscious interaction telemetry and visibility-based timing protection while preserving existing per-question timing and persistence behavior.
- Repaired content-proportional sizing in Setup, Practice & Review, Progress, Account Settings, and Submit; removed the remaining mobile account-row overflow.
- Preserved exam navigator position across rerenders and added scrollbar-free wheel and pointer-drag scrolling.
- Final logical desktop QA: `37` screenshots, zero console/document failures, zero sampled element overflows.
- Final PC matrix QA: `111` screenshots across `1904x913`, `1536x816`, and `1536x736`, zero console/document failures, zero sampled element overflows.
- Final mobile matrix QA: `74` screenshots across `390x844` and `412x915`, zero console/document failures, zero sampled element overflows.
- Final interaction QA: `20/20` checks passed across `56` screenshots.

## T0028 Outcome

- Simplified the cockpit product across all 37 named fixture states: Study Hub, Mock Exam, Practice & Review, Progress, Results, Answer Review, Account Settings, system, auth, and dialogs.
- Added explicit user-controlled, disabled-by-default ambient audio/effects with license records in `app/assets/audio/LICENSE.md`.
- Final automated desktop QA produced `148` screenshots across four desktop targets; mobile QA produced `74` screenshots across two targets; interaction QA produced `61` screenshots and passed `20/20` checks.
- Maximized external Microsoft Edge at 100% zoom traversed all 37 fixture states and saved evidence under `qa/t0028-external-edge-final`.
- Static assets are cache-busted through `v=20260712-01`.

## T0027 Outcome

- Consolidated the complete generated-image adaptation workflow into `docs/Generated_Image_To_UI_Playbook.md` for reuse in this and future projects.
- Added a mandatory Generated Image Parity Agent to `AGENTS.md` covering content approval, reference authority, state completeness, target-browser measurement, typography/icons, safe geometry, screenshot iteration, and live verification.
- Documented the key failure modes encountered during earlier passes: recolor-only redesigns, raw-width copying, shrink-to-fit layouts, hidden overflow, malformed generated polygons, wrong-font compensation, tiny supporting copy, duplicate metrics, header drift, and automated-only signoff.
- Left application code, runtime behavior, and deployment unchanged.

## T0026 Outcome

- Audited all 37 named fixture states, including the `recent` alias that renders the Progress route.
- Grouped every canonical page by visible container and classified content as required, compact, duplicated, movable, removable, or needing a product decision.
- Identified the largest density causes: repeated Study Hub progress, repeated Practice selections, repeated Mistakes summaries, decorative Setup metrics, and duplicate Results accuracy.
- Proposed a simpler next architecture while leaving the running app unchanged.
- Recorded license and browser constraints for optional music and sound effects in `docs/T0026_State_Content_Audit.md`.

## T0025 Outcome

- Added explicit visual-agent release gates for text containment, decorative safe areas, edge clearance, final physical-scale readability, line-to-text collisions, ambiguous data-like decoration, and shared header consistency.
- Rebuilt all 36 fixture states against the original Study Hub and `states/v3/` cockpit references, including auth/system, setup, exam/graph, blocking dialogs, Practice & Review, Progress, results, Answer Review, and Account Settings.
- Restored the Study Hub two-line product lockup, replaced malformed command polygons with bounded technical plates, clarified progress-ring semantics with an accessible legend, added run telemetry, rebuilt Resume Run as a layered framed control, and increased undersized supporting labels.
- Maximized external Edge at 100% zoom was exercised across all 36 states. The final automated desktop matrix produced `144` screenshots at `1672x942`, `1904x913`, `1536x816`, and the actual `1536x736` Edge content viewport with zero console/document failures and zero sampled overflows.
- Final mobile evidence contains `72` screenshots at `390x844` and `412x915`; final interaction QA contains `60` screenshots and passes `20/20` checks.
- Impeccable detection, JavaScript syntax, data validation, and local-only dependency checks pass. Static assets are cache-busted through `v=20260711-03`.

## Next Ticket

- Qualified independent second review of authored legal, Filipino, numerical, and analytical items, or Supabase backup/export before broader use.

## T0040 Current Implementation

- The approved V5 rework is implemented across auth, Study Hub, Setup, active exam, shared stimuli, Practice & Review, Progress, Results, Answer Review, and Account Settings.
- Runtime audio now provides 12 local licensed tracks (six Cafe Jazz and six Classical), shuffle/previous/next/mute/category/track controls, separate music and effects volumes, and four non-hover effect families. Both music and effects default to off and require user action.
- Exam timing uses persisted wall-clock anchors instead of interval counts; fixed-width tabular HUD values prevent counter-driven layout shift. Digit/numpad 1-4 select A-D and Enter advances only after an answer, opening confirmation rather than directly submitting item 170.
- Account personalization stores a separate nickname and stages one of 20 V5 animal avatars until Save Changes.
- Results preserve six insight slots with data-availability fallbacks, and full mock pass/fail screens share the approved fail-screen geometry with status-color changes only.
- Final content validation passes 20 versions, 3,400 questions, section/difficulty blueprints, stimuli, answer-key balance, and duplicate-family checks. Every item remains `needs_review` until qualified independent review.
- Static assets are cache-busted through `app.js?v=20260719-01` and `v5-production.css?v=20260718-02`. The final local release fingerprint passes 240/240 desktop visual captures, 56/56 interaction checks, and 4/4 motion checks; cache-busted live replay and hands-on Edge inspection are the remaining release gates.
- Routine exam actions no longer replay page-entry motion when the exam DOM rerenders; the intentional answer-selection glow and modal reveal remain.
- T0041 is live from commit `ef1e83a`. Local and live motion evidence explicitly covers Answer, Flag, Clear, Next, Previous, Skip, and Pause with zero full-page entry animation.
