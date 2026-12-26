# Tickets

## T0055 - Plain Words, Paragraph Order, Newer Publishing Tools

Status: done; released 2026-12-26

- With no connection the app said "Supabase is not ready. TypeError: Failed to fetch". It now says it can't connect, to
  check the internet, and offers RELOAD. Every other message that passed on the browser's own words says "No connection.
  Check your internet and try again." The real reason still goes to the browser console.
- Paragraph-order practice hid the sentences as soon as you answered, so the explanation talked about something you could
  no longer see. They now stay, put in the right order, above the explanation (beside it from 900 px wide). All 184
  questions were drawn at eight sizes from 360x640 to 1920x940: nothing is cut off. On a 360x640 phone the sentences are
  13 px for most questions and 10.5 px for the longest one.
- `npm test` checks that each of those answers names every sentence; the home check reads the order on screen.
- `pages.yml` uses the current GitHub actions (Node 24): checkout v7, configure-pages v6, upload-pages-artifact v5,
  deploy-pages v5. The upload now leaves out dotfiles; the only one is `app/.nojekyll`, which a site published by Actions
  does not need.
- The new publishing steps can only be tried by a release, so this release is their first run.

## T0054 - Two Players At Once

Status: done; released 2026-12-26

- Two made-up players, each signed in on their own tab of one PC, played whole live games on a local copy with the real
  database rules: joining, answers kept secret until a question closes, the same screens at the same moment, results.
- Fixed: a reload during a game went to Home while the clock ran. The tab now remembers the game on its screen
  (`csc-ch-here`, forgotten on leaving) and opens it again; a used invite link no longer stays in the address. An Anytime
  game reloaded on question 1 says its clock is running, and CONTINUE goes straight in.
- Fixed: after START the 3 came early and then nothing for a second and a half. The first second now says "Ready?", then
  3, 2 and 1 come a second apart, also on a phone whose clock estimate is half a second off.
- Fixed: 48 number questions ending in "____?" showed two blanks. `npm test` now draws every row of tiles.
- Fixed: on phones up to 412 px wide the sound button had a row to itself and the card jumped 60 px when the answer came.
  Who has answered now shows under the question.
- Found on the way and fixed: small phones cut off "Next question in 9 s" on the answer screen. All 1,985 questions a live
  game can draw were put on both screens at eight sizes from 360x640 to 1920x940; nothing is cut off.
- Not covered: two accounts on the real site, and an iPhone.

## T0053 - Tested On A Real Phone

Status: done; released 2026-12-26

- An Android phone (Chrome 159) driven by real taps, on a local copy with made-up players: hosted a live game against a
  PC, a whole Quick Play set, parts of a mock exam (one answer, then passage, figures, table, chart, map, pause, save),
  reports from all three places, the friends' race and a mock's replay. Every screen opened there fits, and both
  animations run at 60 frames a second.
- Fixed: a live game's countdown showed 3 and then nothing. The number fades out at the end of its animation, and 2 and 1
  were written into the faded one. The live check now measures how long each number can be seen, not only whether it is there.
- Fixed: Android painted the phone's button bar pale under the dark game; the page's base colour is now the game's own.
- Not covered: an iPhone, paper mode with a camera, and two signed-in phones on the real site.

## T0052 - Admin Page Rebuilt

Status: done; SQL applied and app released 2026-12-26. The owner signed in with a phone code and the old password administrator was deleted the same day

- Google plus a phone code instead of a username, password and bot check.
- Today, People, Questions and Safety, on phone and PC (`docs/Repo_Current_State.md`).
- Players can report a question; the owner can put a message on Home.
- After the release: sign in once on `admin.html`, make that account the administrator, sign in again and
  scan the code (`docs/Supabase_Online_Setup.md`), then remove the old administrator account.
- The first phone codes were refused (2026-12-26): every reload made a new square code, and the page could not say
  why. Now the square code survives a reload and a refused code gives its reason.
- Seen on the first real visit (2026-12-26): Questions opened on an empty list while another one had questions, and a
  window whose sign-in ended because a code was typed in another window said to check the connection. Both fixed.
- The players' "Something's wrong?" button is now a small icon at the end of the answer's last line (2026-12-26, the
  owner found the button too obvious). Its reasons open underneath; tapping it again closes them.

## T0051 - Safety And Reliability

Status: built and tested on a branch; done: backup made, SQL applied and app released 2026-12-22

- Submitted runs cannot be overwritten; the app shows the saved result instead.
- A drawing error shows an error screen with ways out, never a blank page.
- `npm test` must pass before a deploy.
- Delete account removes the sign-in account and all linked data.
- Backup script and restore steps: `docs/Backup_And_Restore.md`.
- The Supabase browser library is pinned with an integrity hash.
- Opening the app downloads run summaries only; question text is read when a run is opened (released 2026-12-22).
- Public use: daily limits per account (`supabase/usage_limits.sql`), Download my data, Delete my guest data, corrected privacy page, findings in `docs/Public_Launch_Review.md`.

## T0050 - Archive Before Administrator Attempt Deletion

Status: done

Give the administrator a Delete action for active and completed attempts while
preserving the collected attempt data in a private audit table. Deletion must
require a reason and exact typed confirmation, must not create a replacement
attempt, and must not grant the browser direct cross-user delete access.

Implementation notes (2026-08-05):

- Replaced the admin UI Reset action with Delete for active, paused, submitted,
  and timed-out attempts.
- Added `supabase/admin_attempt_delete.sql`, applied it to the production
  Supabase project, and verified `Success. No rows returned` in the SQL Editor.
- The migration snapshots the attempt row, every answer row, and pause events
  into `admin_attempt_deletions` before the live attempt is deleted. It retires
  the older reset-and-replace RPC while retaining any historical reset audit.
- The browser only calls the authenticated `admin_delete_attempt` RPC; it has
  no direct cross-user delete permission and no service-role credential.

## T0048 - Preset Avatar Double-Frame Repair

Status: done

Remove the generic outer avatar border from preset profile artwork so the
avatar's intended built-in frame is shown only once.

Implementation notes (2026-07-23):

- Removed the redundant CSS border, padding, background, and shadow from
  displayed preset avatars.
- Tightened the displayed sprite crop so the avatar picker's outer tile frame
  is not repeated around the avatar artwork.
- Preserved initials styling, avatar selection, account data, and the source
  avatar artwork.

## T0049 - Avatar Picker Square Frame Removal

Status: done

Remove the avatar-picker button's square border and selection shadow so the
generated avatar artwork remains the only visible frame.

Implementation notes (2026-07-23):

- Removed the picker button border, background, clip path, and square shadow.
- Cropped the generated source tile past its outer option frame while
  preserving the avatar artwork's own border.
- Moved hover, keyboard-focus, and selected feedback to a restrained glow on
  the avatar artwork itself.

## T0047 - Long Ordering Prompt Choice Visibility

Status: done

Keep every answer choice visible for paragraph-ordering questions with lengthy
Roman-numeral or numbered statements.

Implementation notes (2026-07-23):

- Kept the ordering instruction fixed while giving only the statement list a
  bounded desktop scroller.
- Preserved the complete A-D choice region and fixed exam action bar at the
  primary Edge viewport.
- Kept the repair CSS-only; question content, scoring, persistence, active
  attempts, and Supabase records are unchanged.

## T0046 - Active Exam Integer-Timer Sync Hotfix

Status: done

Prevent fractional wall-clock values from blocking Supabase checkpoints while
preserving every active attempt and its browser recovery state.

Implementation notes (2026-07-23):

- Normalized attempt and per-question elapsed time to nonnegative whole seconds
  only at the database persistence boundary.
- Left in-memory wall-clock precision, attempt status, current item, answers,
  local recovery, schema, and existing Supabase records unchanged.
- Added focused regression assertions for both integer persistence payloads.

## T0045 - Power-Outage Attempt Recovery

Status: done

Prevent an active exam's answers and current question from being lost when the
browser or computer closes unexpectedly.

Implementation notes (2026-07-22):

- Replaced the reset-on-every-change debounce with a bounded 3.5-second cloud
  checkpoint schedule that cannot be postponed by one-second timer updates.
- Added per-account browser recovery checkpoints for answer state and current
  item, restored only when newer than Supabase and only for active attempts.
- Added automatic recovery cleanup after successful cloud synchronization and
  the focused `npm run check:resume` regression check.

## T0044 - Read-only Administration Console

Status: done

Add a dedicated administrator login and read-only console for aggregate stats,
searchable users, per-user attempt history, scores, and question-level answers.

Implementation notes (2026-07-22):

- Added a separate `admin.html` entry point with an independent Supabase Auth
  storage namespace and username-based login UI.
- Added SELECT-only administrator RLS policies and explicit administrator
  enrollment; no privileged key is present in the static frontend.
- Applied the additive migration and provisioned the dedicated administrator.
- Added `npm run check:admin` to verify the frontend/security contract.

## T0043 - Lean Deployment Policy

Status: done

Replace unconditional release gates with diff-triggered verification so small
changes can be deployed without repeating unrelated content, browser, motion,
or cross-viewport suites.

Implementation notes (2026-07-22):

- Made `npm run check` a fast JavaScript syntax check and separated structural
  data validation from the full question-quality audit.
- Removed Node setup and repeated question validation from the GitHub Pages
  workflow; Pages now packages and deploys the static app.
- Made external Edge takeover, complete state/parity matrices, motion/mobile
  suites, live test replay, and independent audits opt-in.
- Established one primary local Edge viewport (`1536x736` at 100%), one Pages
  deployment-status check, and one live cache-key HTTP verification.
- Reinforced the permanent rule that dependencies and `node_modules` must never
  be installed inside the Google Drive repository.

## T0042 - Paper Exam And Scan-to-Grade Mode

Status: done

Add a paper-answer workflow that keeps the web app as the question booklet,
prints two app-specific answer sheets, recognizes two local scans, lets the
reviewer correct uncertain marks, and grades the confirmed A-D answers through
the existing submission path.

Acceptance criteria:

- Mock Exam Setup offers On-screen and Paper answer sheet modes.
- Paper mode disables question and choice shuffling and prints items 1-85 and
  86-170 on two marked Letter pages that also fit A4.
- Paper exams keep navigation and flags, make choices read-only, allow Next
  without an answer, and freeze the timer before scanning or on timeout.
- Two JPG/PNG pages are normalized and classified locally, with automatic
  orientation/alignment and manual four-corner correction when needed.
- Blank, multiple, low-confidence, and corrected marks appear in an editable
  170-item confirmation grid before grading.
- Scan images remain in the browser; only confirmed A-D answers use the
  existing Supabase submission path.
- Results identify Paper mode and do not claim answer-change statistics.

Implementation notes (2026-07-21):

- Implemented the workflow with native Canvas and no production dependency.
- Added Letter/A4 print verification and deterministic OMR cases for all 170
  items, blanks, multiple marks, faint marks, corrections, skew, rotation,
  shadow, and brightness.
- `npm run qa:paper` passes 31/31 locally. Physical rear-camera permission and
  real two-device Supabase handoff remain hardware/account verification items.

## T0041 - Remove Exam Action Blink

Status: done

Prevent routine exam actions from replaying the full-page entry animation when
the exam DOM rerenders. Preserve restrained answer-selection and modal motion,
and add a motion regression assertion that rejects `page-enter` animation on
exam interactions.

Implementation notes (2026-07-19):

- Removed `data-motion-purpose="page-enter"` from the persistent exam shell.
- The motion matrix samples Answer, Flag, Clear, Next, Previous, Skip, and Pause
  individually and rejects any full-page entry animation. The full interaction
  matrix passes 56/56 across 80 captures.
- The cache-busted GitHub Pages build passes the same 4/4 motion matrix with
  zero failures across every reported exam control.

## T0040 - Enforced QA Gates And Complete V5 Rework

Status: in_progress

Convert the repository's visual and interaction quality rules into executable
release gates, then implement the complete approved V5 parity, audio, avatar,
exam, results, review, account, and responsive rework recorded in
`docs/TEMP_V5_PARITY_REWORK_DECISIONS.md`.

Acceptance criteria:

- Required state and interaction coverage is declared before execution; a
  missing required control, skipped branch, missing screenshot, or unexecuted
  check fails the release.
- Functional correctness, human interaction reachability, optical parity, and
  live deployment verification produce separate verdicts and evidence.
- Reachability tests use visible user input and never depend on DOM mutation,
  forced scrolling, or hidden-element clicks to prove usability.
- Approved V5 references have an explicit manifest covering page/state,
  viewport, geometry anchors, typography, icons, colors, scroll ownership, and
  required interactions.
- The More/Less navigator path is exercised from a real collapsed state through
  item 80 and back to item 21, with every intermediate state captured and no
  silent conditional skip.
- Every confirmed product and visual decision in the T0040 specification is
  implemented without regressing exam, persistence, privacy, or content
  invariants.
- Local automated checks, the required desktop/mobile matrix, maximized
  external Edge at 100% zoom, and the cache-busted live deployment all pass
  against the final build.

Implementation notes (2026-07-18):

- Implemented the approved wall-clock timer, stable HUD digits, 1-4/numpad answer shortcuts, Enter-to-advance/final-confirmation behavior, static Practice/Review mode rail, dynamic six-insight Results selection, V5 pass/fail geometry, nickname plus staged 20-avatar selection, and complete audio controls.
- Added six local Cafe Jazz and six local Classical tracks with source/license records, no-repeat shuffle-bag ordering, previous/next controls, independent music/effects volume, mute, and four restrained synthesized effect families. Music and effects remain off by default and playback requires user gesture.
- Repaired Progress row/footer overlap and allowed two-line Results insight values instead of truncating section names.
- `npm run check` passes for 20 versions and 3,400 questions with zero exact, normalized-template, shuffled-choice, ambiguous-logic, or structural findings. All production questions remain honestly marked `needs_review` pending qualified second review.
- The final tested fingerprint passes 240/240 desktop visual captures, 56/56 visible interaction checks, and 4/4 motion checks. Coverage includes collapsed-to-More, wheel access through lower groups, item 80, return to item 21 without reset, Less, wall-clock timer cadence, keyboard answer shortcuts, audio, dialogs, pause/resume, and submit. Cache-busted live replay and the requested hands-on maximized Edge inspection remain the final release gates.
- Removed the exam shell's page-entry animation from routine answer and navigation rerenders. Choice confirmation and modal motion remain, while the motion harness now rejects any reintroduced full-page animation during exam controls.


## T0039 - Restore V5 Mock Exam Instrument Deck

Status: done

Supersede T0038's compact format rail with the approved `states/v5/full_mock_setup.png` instrument treatment.

Acceptance criteria:

- The four facts render as one transparent deck with centered octagonal icons and vertical dividers, not filled cards or a horizontal list.
- Values and labels match the V5 two-level hierarchy: `170 / Questions`, `3h 10m / Time Limit`, `Free / Movement`, and `Pause & / Resume`.
- The deck ends with one horizontal divider before Exam Sections and retains the reference's generous but bounded vertical rhythm.
- The clipboard, movement, and pause symbols match the V5 visual meaning.
- All required desktop and mobile viewports pass containment, spacing, interaction, and live deployment checks.

Completion notes:

- Restored the V5 four-column instrument deck and removed the superseded compact-rail styling.
- Added V5-matching clipboard, four-way movement, and circle-pause icons with cyan octagonal plates.
- Split each fact into the reference's value/label hierarchy instead of wrapping feature names inside one line.
- Added a permanent interaction assertion for exact fact content, prominent icon size, and visible dividers.

## T0038 - Compact Mock Exam Format Rail

Status: done

Replace the oversized four-tile exam summary with a compact, readable format rail that preserves the useful facts without dominating the Mock Exam Setup page.

Acceptance criteria:

- Questions and time limit remain prominent without oversized icon plates or filled cards.
- Navigation and pause capabilities use familiar wording and remain single-line at desktop targets.
- Labels, values, icons, separators, and panel edges retain deliberate clearance at every required viewport.
- The reclaimed vertical space improves the Exam Sections hierarchy instead of becoming another dead zone.
- Local and live Edge visual and interaction checks pass before completion.

Completion notes:

- Replaced the four oversized setup tiles with one compact format rail that gives Questions and Time Limit priority without four heavy card surfaces.
- Reworded the secondary facts as `Navigate freely / Between questions` and `Pause anytime / Progress saved` so both stay readable on one line.
- Added permanent QA for fact containment and unexpected wrapping after the first screenshot exposed a legacy selector that geometry-only checks missed.
- Verified the setup state at all five desktop targets and both mobile targets, then ran the complete local interaction suite.

## T0037 - Study Hub Active-Run Vertical Balance

Status: done

Remove the accidental dead zone below the completion ring and Resume Exam control while preserving the aligned Study Hub cockpit composition.

Acceptance criteria:

- The active-run body spans the complete shared panel rather than a single legacy grid row.
- The completion ring has optically equal top and bottom clearance.
- Resume Exam sits between 18px and 30px above the panel bottom at desktop targets.
- The records panel and lower action dock retain their existing alignment and content.
- Active-attempt and new-account Study Hub states pass the complete desktop viewport matrix.

Completion notes:

- Corrected the legacy two-row placement so the active-run body spans the complete panel instead of overflowing a 96px grid row.
- Vertically balanced the completion ring and kept Resume Exam 18-30px above the shared panel edge without changing the records panel or action dock.
- Local and live Edge matrices each passed all active/empty Study Hub states at the five required desktop viewports with zero console, overflow, geometry, or animation findings.
- Deployed from commit `36be015` with the V5 stylesheet cache-busted to `20260716-04`.

## T0036 - Complete Question Visual-System Audit And Repair

Status: done

Audit every production question and stimulus family, replace the chart-only shared layout with type-aware passage, table, bar, line, and grouped-chart presentations, and verify long prompts and choices across the complete Microsoft Edge viewport matrix.

Acceptance criteria:

- Deterministic fixtures cover plain, long-prompt, long-choice, passage, table, bar, line, and grouped-chart questions using representative production content.
- Passage text has its own readable scroll region and never collides with headings, controls, dividers, or linked-item navigation.
- Tables and charts use their authored visual type, remain contained, and expose exact values without duplicating or obscuring the question.
- Expanded-view controls and linked-set guidance name the correct medium: passage, table, graph, or chart.
- Long prompts and choices remain readable and reachable on all required desktop and mobile viewports.
- Permanent QA detects stimulus-region collisions, incorrect shared-set copy, clipped content, and unreachable lower content.
- Local and live Microsoft Edge visual and interaction matrices pass after the final cache-busted deployment.

Completion notes:

- Added type-aware passage, table, metric-bar, line-chart, and grouped-chart stimulus renderers while retaining shared exact-value access and accessible expanded views.
- Added deterministic long-prompt and long-choice fixtures plus permanent checks for stimulus collisions, medium-specific labels, mobile choice alignment, and reachable content.
- The final local visual matrix passed `84/84` captures across five desktop and two mobile viewports; interaction QA passed `48/48` checks across `75` screenshots.
- The cache-busted live visual matrix passed `98/98` captures for Study Hub and all representative question families; live interaction QA passed `48/48` checks across `75` screenshots.
- Maximized external Edge at 100% zoom verified Study Hub, passage, table, grouped chart, expanded chart, long-choice wrapping, answer selection, and Next enablement against the local release assets. The final live external-window replay was not run because Edge was actively in use; the complete live Edge-channel automation passed instead.
- Deployed from commit `36be015` with `app.js`, `cockpit-theme.css`, and `v5-production.css` cache-busted to `20260716-04`.

## T0035 - Responsive Grouped Chart Geometry

Status: done

Repair grouped-bar questions whose bars used a shorter CSS plot than the visible axes and grid, then verify the shared chart renderer across the complete desktop/mobile viewport matrix.

Acceptance criteria:

- Bars, value labels, gridlines, tick labels, and the zero baseline use one coordinate system.
- The vertical scale is derived from the displayed data rather than fixed at 0-120.
- Grouped charts remain contained at all desktop targets and preserve readable labels through chart-owned horizontal scrolling on phone widths.
- The expanded-chart modal uses the same corrected renderer.
- Permanent QA fails when a bar detaches from zero, escapes the plot, or disagrees with the zero gridline.
- Local and live Microsoft Edge chart matrices pass at all seven required viewports.

Completion notes:

- Replaced independently positioned HTML bars and CSS axes with one responsive, accessible SVG plot.
- Added data-derived rounded tick intervals, shared geometry for bars and gridlines, persistent value labels, SVG title/description text, and mobile chart-owned horizontal scrolling.
- Added chart-baseline and plot-bound assertions to `scripts/qa-cockpit.cjs`.
- `npm run check` passed with all 3,400 authored questions and zero bank-audit findings.
- Local and live Edge matrices each passed `14/14` graph and expanded-chart captures across five desktop and two mobile viewports with zero console, document, sampled overflow, geometry, or animation failures.
- Deployed from commit `3aed02f` with `app.js` and `cockpit-theme.css` cache-busted to `20260716-03`.

## T0034 - Mixed Stimulus Navigator Reachability

Status: done

Repair the authored-bank exam navigator so sections containing shared reading or data stimuli still expose every ordinary question in their full numbered range.

Acceptance criteria:

- Verbal Ability exposes every item from 21 through 80 exactly once even when reading sets are present.
- Ordinary items and shared-stimulus sets remain in bank order inside one bounded sidebar scroll owner.
- Verbal shared stimuli use reading-set labels rather than chart-set labels.
- Items 21, 51, and 80 can each be opened without refreshing.
- Local and live Microsoft Edge interaction regression checks pass before completion.

Completion notes:

- Replaced the stimulus-only section branch with an ordered mixed-block navigator containing both individual-item ranges and shared-stimulus groups.
- Added authored-style reading stimuli to deterministic fixtures so the permanent interaction suite exercises the production grouping path.
- Added checks for all 60 Verbal chips, item 51 presence and navigation, reading-set labeling, and the existing item 80 to item 21 return path.
- Local and live Edge interaction suites passed `41/41` checks across `69` screenshots each; evidence is under `qa/t0034-mixed-navigator/`.
- Deployed from commit `83c0d19` with `app.js?v=20260716-02`.

## T0033 - Manual CSC Professional Bank Rebuild

Status: done

Replace the repetitive generated production bank with 20 manually authored, independently sourced Professional mock versions; use scripts only for validation and audit, improve shared data-stimulus readability, integrate the authored source files, and deploy the verified static build.

Acceptance criteria:

- Production loads 20 authored versions with 170 stable questions each and no runtime question generator.
- Every version satisfies the documented General, Verbal, Numerical, and Analytical coverage blueprint and a 50/90/30 difficulty split.
- Exact prompts, normalized templates, and shuffled-choice duplicates are zero across all 3,400 questions.
- Every item has four distinct choices, a valid answer, explanation, provenance, review status, and quality status.
- Every version includes original reading passages and four accessible linked data sets, including at least two exact-value tables.
- Ambiguous row-total charts are replaced with labeled per-metric visuals plus exact accessible tables.
- Static validation, strict question audit, JavaScript syntax, local runtime smoke, and live cache-busted smoke checks pass.
- The authored content remains clearly identified as independent practice material and unreviewed items remain marked `needs_review`.

Completion notes:

- Replaced the 121,642-line generated production artifact and its runtime generator with 20 manually authored version files under `app/question-bank/`.
- Preserved 20 versions x 170 items with stable IDs, the documented CSC Professional coverage matrix, and a per-version 50 easy / 90 medium / 30 hard distribution.
- The strict audit reports zero exact-prompt groups, normalized-template groups, shuffled-choice duplicates, ambiguous-logic groups, or structural blockers across all 3,400 questions.
- Reworked shared data displays so unrelated measures are visualized independently and exact source values remain available; the existing grouped-chart state retains explicit value labels.
- `npm run check`, local Microsoft Edge runtime checks, and cache-busted live Microsoft Edge checks pass with every question-bank asset returning HTTP 200 and no console errors.
- Deployed the authored bank from commit `0ed9ddb` with static assets cache-busted through `v=20260716-01`.
- Every item remains marked `needs_review` pending a qualified independent second human review; automated structural success is not represented as official CSC validation.

## T0032 - V5 Interaction And Spacing Quality Repair

Status: done

Replace the repository instructions with the attached hardened version, add an explicit manual Edge state-and-interaction release agent, and repair the reported V5 parity defects without changing exam content or persistence behavior.

Acceptance criteria:

- `AGENTS.md` uses the attached instruction set, preserves the known `1536x736` maximized-Edge target, and includes explicit manual interaction and visual-parity agents.
- Pointer clicks on account/auth text fields do not show the distracting cyan focus box; keyboard navigation retains a visible accessible focus state.
- The Study Hub `LOCK IN.` title renders as legible light text rather than a mostly black textured fill.
- Mock Exam Setup has no label/value collisions, uses readable option and section typography/icons, and tracks the approved V5 setup composition at the final physical desktop scale.
- Practice & Review mistake-table headings have deliberate clearance from the summary rail and attempt rows.
- Existing decorative continuous animations are removed; no replacement motion is introduced until a purposeful motion design is approved.
- Automated fixture and interaction suites cover every registered state and the More/Less navigator path, including screenshots and interaction checks.
- Maximized external Microsoft Edge at 100% zoom is walked manually through all reachable states and controls, with screenshots and a manifest saved under `qa/t0032-edge-manual/`.
- The final cache-busted build is deployed to GitHub Pages and the live fixture/interaction smoke tests pass.

Completion notes:

- Replaced the former additive V5 parity override with `app/v5-production.css`, a single production visual contract covering the complete public, signed-in, exam, result, review, dialog, empty, error, and mobile state matrix.
- Preserved keyboard-visible focus while removing pointer-only field highlighting, removed preset profile photos, repaired Setup hierarchy, Practice & Review spacing, mobile review reachability, and the expanded exam navigator's complete 21-80 return path.
- Retired uncontrolled decorative animation; the final fixture and interaction harnesses report zero active animations in normal-motion mode.
- Final local QA produced 185 desktop screenshots across five desktop targets, 74 mobile screenshots across two targets, and 72 interaction screenshots with 42/42 checks passing. No console, document-overflow, sampled element-overflow, or visual-defect failures remain.
- Maximized external Microsoft Edge at 100% zoom was exercised across all 37 canonical fixtures plus item 80 to item 21, More/Less, answer-gated Next, pause/resume, submit, and Account Settings. The 52-image evidence set is stored under `qa/t0033-v5-production-edge-manual/`.
- Static assets are cache-busted through `v5-production.css?v=20260714-04` and `app.js?v=20260714-04`.

## T0031 - Full Section Navigator Reachability

Status: done

Repair the active-exam question navigator so expanding a section exposes every item in that section and users can move from the end of a section back to its beginning without refreshing.

Acceptance criteria:

- Expanding Verbal Ability exposes questions 21-80 in one bounded, scrollable navigator flow.
- A user can select question 80, scroll back, and select question 21 without refreshing or leaving the attempt.
- The sidebar owns scrolling; expanded chip grids do not create a competing nested scroll area.
- Expansion state and sidebar scroll behavior remain stable across question rerenders.
- The sequence is covered by an automated Edge interaction check and manually verified in maximized external Edge at 100% zoom.
- The cache-busted fix is deployed and verified on GitHub Pages.

Completion notes:

- Replaced the moving 20-item expanded window with the complete section question list.
- Removed the competing nested chip-grid scroll so the bounded question sidebar remains the single scroll owner.
- Added a permanent Edge regression that expands Verbal Ability, opens item 80, then returns to item 21.
- Local and live interaction suites passed 33/33 checks across 66 screenshots each.
- The exam fixture passed at all six target viewports with zero console, document-overflow, or sampled element-overflow failures.
- The 80-to-21 sequence passed locally and live at `390x844` and was manually repeated in maximized external Edge at 100% zoom.
- Deployed from commit `25f3575` with `app.js?v=20260714-01`.

## T0030 - Faithful V5 Implementation And Pasted Request Redo

Status: done

Redo the complete pasted request recorded in `docs/T0030_Pasted_Request_Redo.md`. Treat the V4 Study Hub as the shared visual master and the approved V5 images as hard state contracts, repair every omitted numbered requirement, run direct screenshot-parity and interaction loops, then deploy only after live verification.

Acceptance criteria:

- Every restored requirement in `docs/T0030_Pasted_Request_Redo.md` is implemented and individually verified.
- Every approved V5 state has a matching implementation capture and a direct visual comparison.
- Compatible signed-in pages preserve one shared shell while active exam, public auth, system, and modal states follow their approved focused variants.
- The final maximized Edge pass is performed at 100% zoom and no ticket is closed from overflow metrics alone.
- The cache-busted build is pushed and verified live.

Completion notes:

- Restored and completed all 16 numbered requirements in `docs/T0030_Pasted_Request_Redo.md`.
- Clarified current-attempt Exam Sections completion versus historical Section Accuracy and documented the persisted analytics foundation in `docs/Analytics_Inventory.md`.
- Rebuilt the V5 state layer under the shared V4 shell, including Study Hub, Setup, active exam, Practice & Review, Progress, Results, Answer Review, Account Settings, and modal/empty/error variants.
- Verified question timing across navigation, non-submitting exit, answer-gated Next, explicit Skip, hidden-scrollbar wheel/drag navigation, nav label reveal without layout shift, and password/account interactions.
- Final local QA passed 222 state screenshots with zero console/document/element-overflow failures and 29/29 interaction checks across 64 screenshots.
- Live GitHub Pages QA passed the representative state sweep, the transient boot-resource retry at all six viewports, and 29/29 interaction checks; maximized external Edge at 100% zoom was inspected at the real `1536x736` content viewport.
- Static assets are cache-busted through `v=20260713-03` and deployed from commit `acc5b2b`.

## Status Legend

- `open`: not started
- `in_progress`: active ticket
- `done`: completed and verified
- `blocked`: cannot continue without input or external setup

## T0029 - V4 Theme Unification, Telemetry Foundation, Account Personalization, And Full QA

Status: done

Use `states/v4/study_hub.png` as the sole visual master, regenerate coherent references for every canonical state, rebuild the shared shell and affected pages to match those references, strengthen question telemetry, add nickname and animal-avatar personalization, repair exam navigation/audio/dialog defects, test responsive states, and deploy the verified build.

Acceptance criteria:

- Every numbered requirement in `docs/T0029_Pending_Work.md` is implemented and marked complete.
- `docs/V4_Visual_Contract.md` defines the cross-page invariants before any v5 reference is generated.
- Compatible signed-in pages use one identical v4 shell and typography/icon/color system.
- Mock Exam Setup and all other short-content panels are content-proportional with no forced dead zones.
- Account Settings uses a dedicated password-change dialog and supports nickname plus 20 animal avatars.
- Exam navigation preserves internal scroll position after rerenders and supports wheel plus drag scrolling without a visible scrollbar.
- Existing per-question analytics remain intact and future-facing telemetry is persisted without collecting sensitive or unnecessary fingerprinting data.
- Audio controls are understandable, audible after an explicit user action, and do not disturb account-control alignment.
- Desktop, common laptop, tablet, and mobile fixture matrices pass visual, overflow, interaction, and console checks.
- The cache-busted GitHub Pages build is pushed and verified live.

Completion notes:

- Added the v4 visual contract and v5 state manifest, using `states/v4/study_hub.png` as the sole cockpit visual master.
- Added nickname-first account display, 20 native animal avatar choices, a dedicated password-change dialog, and compact account audio controls.
- Added question telemetry for selections, clears, skips, flags, navigation, and visibility changes without collecting fingerprints or unrelated device data.
- Repaired Submit layout, practice/setup/progress content sizing, exam navigator scroll preservation, hidden navigator scrollbars, wheel/drag scrolling, and active header/audio alignment.
- Verified logical desktop, three PC desktop sizes, two mobile sizes, 37 fixture states, 185 screenshots in the final matrices, 20/20 interaction checks, zero runtime/document failures, and zero sampled element overflows.
- Pushed to `origin/main` as `78e9acd` and verified live on GitHub Pages with cache-busted assets `v=20260713-01`.

## T0028 - Simplified Cockpit Product Rework, Audio, QA, And Deployment

Status: done

Implement the approved defaults from T0026 across all 37 named states, preserve the generated cockpit visual language under the T0027 parity workflow, add restrained motion and explicit user-controlled audio, complete automated and maximized external Microsoft Edge QA, then deploy and verify the cache-busted build.

Acceptance criteria:

- Signed navigation uses `Home`, `Mock Exam`, `Practice & Review`, and `Progress` consistently.
- Home contains one active-run representation, three stable destinations, and compact useful records without a duplicate section-performance ribbon.
- Mock Exam Setup removes Professional exam type, Preflight Check, allocation percentages/meters, and redundant protocol copy; timer/pause are standard behavior and option changes auto-save.
- Practice, Mistakes, and Flagged remain visible as static mode cards while only a bounded workspace changes.
- Practice removes duplicated selection/fact/quick-practice structures; Mistakes and Flagged remove repeated summary content.
- Progress uses three primary metrics, score trend, section performance, and attempt records without a meaningless Review filter.
- Results use protected score-gauge geometry and six content-fitted highlights without duplicate overall accuracy.
- Answer Review, system diagnostics, and Account Settings remove duplicated or decorative jargon while preserving behavior.
- Shared motion is restrained, task-safe, and reduced-motion compatible.
- Music and effects are disabled by default, explicitly controlled by the user, license-documented, and do not autoplay before user interaction.
- All fixture and interaction states pass syntax, data, dependency, overflow, console, and screenshot checks.
- Maximized external Microsoft Edge at 100% zoom is visually inspected and repaired before deployment.
- The final cache-busted GitHub Pages build is live and verified.

## T0028 Outcome

- Applied the approved lower-density cockpit architecture across the 37 fixture states while preserving exam, auth, timing, Supabase, and local persistence behavior.
- Added restrained motion and opt-in audio controls with CC0 license documentation under `app/assets/audio/`.
- Verified the final build with syntax, data, dependency, Impeccable, desktop/mobile fixture, interaction, and maximized external Microsoft Edge QA.
- Pushed the cache-busted build to GitHub Pages and verified the live asset version after propagation.

## T0027 - Generated Image To Production UI Playbook

Status: done

Consolidate the lessons from the complete generated-image adaptation cycle into reusable project documentation and a mandatory agent contract before any further redesign work.

Acceptance criteria:

- The documentation separates product/content approval from visual-parity approval.
- It covers reference versioning, source authority, state inventory, target-browser measurement, proportional layout, typography, iconography, color semantics, decorative safe areas, scrolling, real-data shapes, motion, accessibility, screenshot iteration, interaction QA, deployment verification, and common failure modes.
- It includes portable templates/checklists suitable for reuse in future projects.
- `AGENTS.md` contains a concise mandatory generated-image parity agent that points to the full playbook.
- No application code, styles, runtime behavior, or deployment changes are made.

Completion notes:

- Added `docs/Generated_Image_To_UI_Playbook.md` as the reusable long-form workflow.
- Added a mandatory `Generated Image Parity Agent` section to `AGENTS.md`.
- Linked the T0026 state-content audit to the new playbook so content decisions remain a prerequisite to visual implementation.
- Recorded the implementation order, screenshot delta loop, external-browser requirements, generated-image artifact handling, and definition of done learned during the auth and cockpit passes.
- Left the running application unchanged.

## T0026 - Complete State Content Audit And Simplification Brief

Status: done

Inventory every rendered route and fixture before another visual redesign, group all visible content by container, identify duplication and clutter, propose familiar naming, and document a license-safe audio direction without changing the running application.

Acceptance criteria:

- All 37 fixture states are accounted for, including the `recent` Progress alias.
- Every canonical page lists its containers, information, controls, and variant states.
- Required, duplicated, movable, confusing, and removable content is explicitly classified.
- The user-reported Study Hub legend, panel collision, Setup redundancy, Results spacing, Practice/Review orientation, naming, color, and motion concerns are represented.
- Music/SFX sources and browser autoplay constraints are researched from primary sources.
- No application code, styling, runtime behavior, or deployment changes are made during the audit.

Completion notes:

- Added `docs/T0026_State_Content_Audit.md` with a complete 37-state register and page-by-page container inventory.
- Proposed a lower-density architecture for Study Hub, Mock Exam Setup, Practice/Mistakes/Flagged, Progress, Results, Answer Review, and Account Settings.
- Recorded eight explicit product decisions that must be settled before generating the next visual reference set.
- Documented Pixabay/Freesound licensing considerations and the browser requirement to start audible playback only after user interaction.
- Left the deployed application unchanged.

## T0025 - Cockpit Visual Parity And Containment Repair

Status: done

Use the original Study Hub cockpit and `states/v3/` as hard visual references, repair shared header and typography inconsistencies, clarify ambiguous progress visualization, replace malformed command geometry, enforce text/icon safe areas, run all fixture and interaction checks in Microsoft Edge at 100% desktop zoom, and deploy the verified build.

Acceptance criteria:

- Study Hub uses the shared two-line brand lockup and readable secondary labels.
- Run ring semantics are explained accessibly; command and resume controls match technical-panel geometry without deformation.
- All 36 fixtures pass desktop containment, document overflow, and console checks.
- Every interaction harness state is captured and passes.
- Maximized external Microsoft Edge screenshots are saved for final comparison.
- Cache-busted build is deployed and verified live.

Reopened 2026-07-11: the first T0025 pass repaired only the Study Hub and reused existing page implementations. It did not satisfy page-by-page visual parity with all `states/v3/` references.

Completion notes:

- Rebuilt the complete 36-state fixture surface against the original Study Hub and `states/v3/` cockpit references instead of limiting the repair to Study Hub overrides.
- Added explicit ring semantics, run telemetry, readable support labels, framed command controls, shared two-line product lockups, and consistent signed-in navigation.
- Reworked setup, exam and graph players, blocking dialogs, Practice & Review tabs, Progress, pass/fail/practice results, Answer Review, account settings, auth, loading, and failure states with bounded desktop geometry and responsive mobile flow.
- Repaired defects found only in maximized Edge: graph-player actions missing at the actual browser content height, an undersized flagged queue, and a clipped `Needs Work` result title.
- Expanded the interaction harness to 20 checks, including Enter-to-sign-in, no retained credentials, delete-account arming, and visible attempt menus.
- Final desktop evidence contains `144` screenshots across four PC viewports, including the real `1536x736` maximized-Edge content area, with zero console/document failures and zero sampled overflows.
- Final mobile evidence contains `72` screenshots across `390x844` and `412x915`; final interaction evidence contains `60` screenshots with `20/20` checks passing.
- Impeccable detection, JavaScript syntax, static-data validation, and the local-only dependency policy all pass. Static assets are cache-busted through `v=20260711-03`.

## T0000 - Documentation Pack

Status: done

Create the project documentation pack and workflow guardrails.

Acceptance criteria:

- `AGENTS.md` exists with project instructions.
- README explains current state and workflow.
- Full design, MVP technical design, manual verification, current state, prompt playbook, known issues, and ticket docs exist.
- Current state reflects that no app scaffold or git repo exists yet.
- Completion report recorded in `docs/Completion_Reports.md`.

## T0001 - Content Extraction And Coverage Audit

Status: done

Analyze all 29 images, digitize the visible exam content, classify every question by topic/subtopic, and identify gaps against official CSC Professional coverage.

Acceptance criteria:

- Every page has a page-level inventory.
- Every visible question is transcribed or marked `needs_review`.
- Questions are classified by topic/subtopic.
- Missing or underrepresented official topics are listed.
- Answer key pages are captured if present.
- The audit records image-quality risks and manual review needs.
- Image-backed source digitization is implemented in the app; generated typed versions now provide the full runnable practice bank.

## T0002 - Question Bank Schema

Status: done

Define the JSON/TypeScript schema for questions, choices, explanations, topic tags, source references, difficulty, expected time, and review status.

Acceptance criteria:

- Schema supports 170-item Professional exams.
- Schema supports source tracking back to image/page/item number.
- Schema supports imported questions and generated variants.
- Validation rules are documented.
- Schema documented in `docs/Question_Bank_Schema.md`.

## T0003 - Supabase Data Model

Status: done

Create the Supabase schema plan for profiles, attempts, answers, pauses, timing events, generated versions, and aggregate statistics.

Acceptance criteria:

- Tables, keys, indexes, and RLS intent are documented.
- Local recovery/fallback behavior is specified.
- Free-tier risk and backup approach are documented.
- SQL schema added in `supabase/schema.sql`; model notes added in `docs/Supabase_Data_Model.md`.

## T0004 - App Shell And Profile Entry

Status: done

Scaffold the static web app with the home screen, profile entry, returning profile picker, and saved progress display.

Acceptance criteria:

- App runs locally.
- Name/email can create a profile.
- Returning profiles can be selected.
- Saved attempts are visible.
- UI includes clear independent-reviewer disclaimer.
- Static app added in `app/`.

## T0005 - Exam Player

Status: done

Build the exam-taking interface: timer, answer selection, question navigation, skip/revisit, pause/resume, live save, and timeout submit.

Acceptance criteria:

- Timer starts on exam start.
- Answer changes persist.
- Pause/resume works without counting paused time.
- Skipped questions are visible and revisitable.
- Timeout submits automatically.
- Exam player implemented with image-backed source pages and digital A-D answer controls.

## T0006 - Results And Stats

Status: done

Build score reveal, result tier screens, per-topic stats, timing stats, and fun-fact comparisons.

Acceptance criteria:

- Score reveal ends at the actual score.
- Results show pass/fail using 80 percent threshold.
- Stats reflect persisted answer/timing data.
- Aggregate comparisons are hidden until enough attempts exist.
- Results, section stats, timing, skipped/unanswered counts, and comparison facts implemented.

## T0007 - Multi-Version Exam Generation

Status: done

Create the strategy and implementation for multiple mock versions while avoiding repeated questions for the same profile.

Acceptance criteria:

- App can generate/select a new exam version.
- Seen questions are tracked per profile.
- Generated/variant questions keep source and review metadata.
- Repetition rules are documented and tested.
- Twenty deterministic 170-item generated typed versions are implemented, with source-image fallback retained and seen-question tracking per profile.

## T0008 - Generated Bank QA And Documentation Sync

Status: done

Harden the generated bank, validation, schema docs, dependency checks, and rendered app smoke tests so the local build is internally consistent.

Acceptance criteria:

- Generated bank has 20 complete 170-item typed versions.
- Generated content avoids terminal-sensitive symbols and awkward template wording.
- Static validation checks source-image references and generated-bank structure.
- Supabase schema supports generated typed questions and source-image fallback.
- Browser smoke checks pass for home, exam, results, and mobile viewport.
- Project docs reflect the final local build state and remaining external setup tasks.

## T0009 - Master Redesign And CSC Content Audit

Status: done

Replace the draft-quality generated bank and redesign the exam experience around section grouping, stimulus questions, and a dense exam workflow.

Acceptance criteria:

- Generated bank remains 20 versions, 170 items each, with a documented CSC coverage matrix.
- Weak repeated templates are replaced with blueprint-driven coverage across General, Verbal, Numerical, and Analytical sections.
- Graph/table/logic stimulus groups exist and link to 3-5 questions with accessible labels.
- Generated questions include `cscSkill`, `qualityStatus`, and stimulus metadata where applicable.
- Left navigator is grouped by CSC section with answered/skipped/open counts.
- Question view is compact, removes confusing metadata, and supports stimulus panels above prompts.
- `DESIGN.md`, Stitch prompts, and generated-bank audit docs exist.
- Validation and browser smoke checks pass after the redesign.

## T0010 - Stitch-Guided Home Menu Redesign

Status: done

Replace the bare profile/start form with a Stitch-guided exam cockpit dashboard.

Acceptance criteria:

- Authenticated Stitch session is used to generate a dashboard/menu direction.
- Home screen is redesigned around profile rail, active exam resume/start, progress, section blueprint, mock versions, latest attempt, recent runs, local-save status, and disclaimer.
- Layout avoids giant empty space on desktop/laptop widths.
- Mobile layout stacks without clipped heading controls.
- Impeccable detector passes after implementation.

## T0011 - State-Image Redesign And Online Supabase Deployment

Status: done

Replace the current local static reviewer shell with the state-image UI system, Supabase email/password auth, online attempt storage, invite-code signup gate, post-exam performance insights, and GitHub Pages deployment.

Acceptance criteria:

- All supplied `states/` UI states are represented in the app flow with approved source-backed deviations.
- Supabase email/password auth is used with one profile per account.
- Signup includes a shared invite code validated by a Supabase Before User Created hook.
- Runtime persistence is online-only through Supabase for profiles, setup drafts, attempts, answer snapshots, timing, flags, skips, pauses, and results.
- Full mock exams support 20 versions, 170 items, A-D choices, 3h10m timer, grouped navigation, pause/save-exit, submit confirmation, and timeout submit.
- Practice by Category uses separate 120-question category pools, real difficulty filtering, 20-question default drills, and practice-labeled results.
- Results include post-exam performance insights: average time, fastest/slowest item, fastest/slowest section, strongest/weakest section, changed-answer stats, and retry recommendation.
- GitHub repository and GitHub Pages Actions deployment are configured.
- Validation, browser smoke tests, responsive checks, and Impeccable audit pass.

Completion notes:

- Supabase SQL, RLS policies, authenticated table grants, invite-code Before User Created hook, Auth redirect URLs, and email/password provider settings are applied.
- GitHub Pages is live at `https://zenon-dev98.github.io/csc-practice-reviewer/`.
- Live QA verified dashboard load, full exam start, grouped navigation, answer selection, submit modal, results insights, and Supabase attempt/answer persistence.
- Follow-up UI correction pass replaced the remaining recolor-like surfaces with closer state-image structures for auth, dashboard, exam, results, review, practice, and profile modal.

## T0012 - Screenshot-Parity Repair And Manual State QA

Status: done

Rebuild the screenshot-state UI contracts and verify every supplied state before redeploying.

Acceptance criteria:

- Fixture mode can force create/select/dashboard/setup/exam/collapsed exam/graph/pause/submit/results/review/practice/recent/profile-modal states without Supabase writes.
- Dashboard, exam sidebar, graph stimulus, submit/pause, results/review, practice/recent, and profile modal layouts use bounded screenshot contracts.
- Expanded exam groups and graph subgroups never overflow their cards or viewport.
- Answer selection, clear, skip, flag, previous/next, pause/resume, submit/review paths, and graph linked chips are manually exercised.
- Desktop and mobile fixture sweeps show no horizontal overflow, no containment offenders, and no console errors.
- Static checks, dependency check, and Impeccable detector pass.

## T0013 - Maximized Edge No-Scroll Desktop Density Repair

Status: done

Redesign every supplied desktop state so it fits within a maximized Microsoft Edge PC viewport without root/page scrollbars caused by oversized cards, typography, spacing, or panels.

Acceptance criteria:

- Target viewport is a maximized Microsoft Edge window on the user's PC; windowed captures are invalid and must be retaken after maximizing.
- Fixture states for create/select/dashboard/setup/exam/exam-collapsed/graph/pause/submit/results/review/practice/recent/profile-modal render without a document/body scrollbar on desktop.
- Oversized typography, paddings, card heights, modal dimensions, and button heights are reduced to match the density of the `states/` mockups.
- Long content uses compact grids, pagination, tabs, collapsible sections, or bounded internal controls instead of forcing the whole page to scroll.
- Exam states keep all primary controls visible in one viewport: timer/status, pause/submit, grouped navigator, prompt, choices, and question actions.
- Results/review/practice/recent/profile states fit the desktop viewport without hiding important controls below the fold.
- A screenshot loop is run in maximized Microsoft Edge and QA screenshots are saved under `qa/`.

Completion notes:

- Added a desktop density contract for the supplied fixture states at `1920x920` and the user's maximized Microsoft Edge viewport, measured at `1536x816`.
- Reduced oversized desktop headers, cards, buttons, modals, exam choices, graph panels, sidebar chips, dashboard rows, results cards, practice/recent layouts, and profile modal controls.
- Replaced full review/question chip walls with bounded preview windows so long question lists do not force page scrolling.
- Dashboard recent attempts now previews two attempts on the dashboard; the full recent table remains on the Recent Attempts page.
- QA screenshots were saved under `qa/t0013-density-edge-final`, `qa/t0013-density-interactions`, and `qa/t0013-density-edge-1536x816-r4`.
- Static checks, data validation, dependency check, Impeccable detector, automated fixture sweeps, interaction sweeps, and real maximized Microsoft Edge checks passed.

## T0014 - Desktop Screenshot Quality Regression Repair

Status: done

Repair the T0013 forced-fit regression where cards, buttons, groups, and text technically fit a maximized desktop viewport but lost the spacing, proportions, and polish of the `states/` mockups.

Acceptance criteria:

- Dashboard, setup, exam, results, practice, answer review, recent attempts, and profile modal preserve mockup-like proportions instead of stretched full-width strips or cramped controls.
- Primary buttons, text blocks, score cards, and form controls have consistent breathing room and never hug card edges.
- Exam question groups can expand without hiding lower groups; the sidebar uses bounded internal scrolling with hidden or unobtrusive scrollbars instead of clipping content.
- Long dashboard/review/results regions avoid giant unused voids while keeping text and controls readable on a maximized 16:9 desktop.
- The app still avoids document/body scrollbars on the target desktop fixture states where the mockups fit in one screen.
- Desktop screenshot QA is rerun after changes and saved under `qa/`.

Completion notes:

- Replaced the forced-fit desktop layer with quality-preserving dashboard, exam, setup, results, review, profile modal, and side-page layout contracts.
- Fixed the exam sidebar by changing it back to normal block flow with bounded internal scrolling; expanded `More` question groups no longer clip lower groups or force page scroll.
- Rebalanced dashboard card rows so cards keep breathing room without giant bottom voids or buttons touching card edges.
- Reworked results layout into a two-column desktop composition with a richer Exam Overview list and compact fun-fact cards for smaller desktop viewports.
- Added a favicon and cache-busted static assets through `v=20260705-3`.
- Edge-channel screenshot sweeps passed at `1904x913` and `1536x816`; interaction screenshots covered sidebar expansion/scrolling, answer selection, clear, flag, skip, pause, and submit modal.

## T0015 - Auth Background Asset Pass

Status: done

Use the provided `images/create_profile_background.png` as the background for the public create-profile and continue-profile entry screens.

Acceptance criteria:

- The background image is available from the deployed `app/` asset path.
- Create Profile and Continue Profile states use the image behind the auth layout without reducing form readability.
- Fixture create/select QA states keep their existing layout contracts while inheriting the same background treatment where applicable.
- Static checks pass and local screenshots confirm no root scrollbar or obvious visual regression on the auth entry states.

Completion notes:

- Copied `images/create_profile_background.png` into the deployed `app/assets/` path.
- Applied the background to create-profile, continue-profile, and fixture select/profile-entry surfaces with translucent readable cards.
- Cache-busted app assets through `v=20260705-4`.
- Edge-channel screenshots for create, continue, and fixture select states were saved under `qa/t0015-auth-background`, with no document/body overflow detected.

## T0016 - Ponytail Auth Screenshot-Parity Repair

Status: done

Repair the public create-profile and continue-profile screens against the supplied mockup using Ponytail discipline: remove wrong layers first, reuse existing markup/helpers, and apply the smallest CSS/asset changes needed for screenshot parity.

Acceptance criteria:

- The installed Ponytail skill is reflected in project guardrails, and this ticket avoids new dependencies unless no native/simple option works.
- The left `Review smarter...` content is no longer inside a large card/container; only the pill and feature rows have small surfaces.
- The background is replaced or regenerated so the dotted lower-left and soft blue waves fit the full desktop width naturally.
- Typography changes from the current `Bahnschrift/Aptos` look to a closer mockup-like UI stack, with hero size/line breaks matched to the reference.
- Icons for profile fields, feature rows, disclaimer, and the green pill are resized/recolored to match the mockup hierarchy.
- Header layout, logo scale, disclaimer pill placement, form-card width, input height, CTA treatment, feature-row width, colors, and copy are tuned against the mockup.
- Production-only Password and Invite Code fields remain functional but are styled to preserve the mockup's proportions as much as the extra fields allow.
- Desktop browser screenshots compare the target mockup and the repaired create/continue states before completion.

Completion notes:

- Removed the large `auth-copy` card treatment that boxed the `Review smarter...` copy.
- Replaced the raster auth background dependency with scalable CSS dots/waves so the background fits desktop widths.
- Reworked auth-only typography, header/disclaimer placement, form-card sizing, input sizing, CTA styling, and feature-row/icon sizing.
- Kept the Supabase Password and Invite Code fields functional while compacting the production form to fit the desktop viewport.
- Cache-busted static assets through `v=20260705-5`.
- Screenshot QA was saved under `qa/t0016-auth-final` for create/continue at `1904x913` and `1536x816`.

## T0017 - Auth Proportional Desktop Layout Repair

Status: done

Replace the fixed auth screen column/gap sizing with a proportional desktop layout so create-profile and continue-profile fit at 100% browser zoom and do not leave an obvious dead zone on wide desktops.

Acceptance criteria:

- Create Profile and Continue Profile use centered proportional columns instead of fixed copied mockup widths.
- The right-side form card does not leave excessive unused space to its right on wide desktop screens.
- The production four-field signup form fits in the visible desktop viewport at 100% zoom without clipping important actions.
- The continue/switch profile screen uses the same proportional composition.
- Auth root no longer hides overflow in a way that cuts off content if a browser viewport is shorter than the QA viewport.
- Desktop screenshots are captured for create and continue states at wide and smaller desktop viewports.

Completion notes:

- Replaced fixed auth canvas sizing with proportional centered columns, clamped gaps, and height-aware spacing.
- Aligned the form card to the right side of its proportional column so wide screens no longer show a large dead zone to the right.
- Changed auth root overflow from hidden vertical clipping to recoverable vertical overflow while preserving normal no-scroll fit at tested desktop sizes.
- Cache-busted static assets through `v=20260705-6`.
- Screenshot QA was saved under `qa/t0017-proportional-r2` for create and continue at `1904x913`, `1536x816`, and `1904x760`.

## T0018 - Auth Visual Balance Spacing Repair

Status: done

Tune the auth create/continue screens after the proportional repair so the page reads as one balanced composition instead of two separated blocks.

Acceptance criteria:

- Center gap is visually balanced against outer margins; the form is not shoved to the far right.
- Top and bottom whitespace in the content area feel balanced at desktop sizes.
- Create and Continue cards use a softer, less bottom-right-heavy shadow.
- Feature rows are slightly tighter and no longer feel stretched.
- Hero text and left-side rhythm are calmer while preserving readability.
- Create and continue states are screenshot-checked at wide and smaller desktop viewports.

Completion notes:

- Reduced the center gap and balanced outer margins so the auth page reads as one composed unit.
- Moved auth content slightly upward through height-aware padding.
- Replaced the broad bottom-right-heavy auth card shadow with a softer, shorter shadow.
- Tightened feature-row width and icon scale, and slightly calmed hero sizing.
- Screenshot QA was saved under `qa/t0018-balance-r1` for create and continue at `1904x913`, `1536x816`, and `1904x760`.

## T0019 - Auth Vertical Span And Header Hierarchy Repair

Status: done

Repair the remaining create/continue auth imbalance where the left feature stack is visually shorter than the right form card, and strengthen the form-card heading hierarchy.

Acceptance criteria:

- The create screen's left stack from `Civil Service Exam Practice` through `Reviewer history` visually spans close to the right card from `Create Profile` through `Select existing profile`.
- The continue/select screen uses the same proportional vertical balance.
- `Create Profile` and `Continue Profile` read clearly as form-card titles, not just ordinary text inside the card.
- No root/page scrollbar is introduced at the desktop QA viewport.
- Create and continue states are screenshot-checked after the repair.

Completion notes:

- Matched the create screen's left visual stack height to the right form card at the desktop QA viewport.
- Applied the same proportional span treatment to the continue/select profile screen.
- Strengthened form-card title hierarchy with larger, heavier `Create Profile` and `Continue Profile` headings.
- Kept the change CSS-only; no new markup, assets, or dependencies were added.
- Screenshot QA was saved under `qa/t0019-span-r2` for create and continue at `1904x913`.

## T0020 - Account Auth Rework From V2 Sign-In

Status: done

Rework the public auth entry screens around account language and the `states/v2/sign_in.png` visual direction.

Acceptance criteria:

- Create Profile is renamed to Create Account across the public create screen.
- The create account form includes Password and Confirm Password side by side on desktop, with validation that both values match.
- Password fields on create and sign-in screens have an eye icon toggle to show/hide typed passwords.
- The sign-in screen adapts `states/v2/sign_in.png`: card heading says `Sign In`, primary button says `Sign In`, and the bottom account switch says `Create account`.
- The left-side feature rows use the v2 icon-circle-plus-label style instead of white rectangular chips.
- The left visual stack remains proportionally close to the right auth card and does not introduce root/page scrollbars on desktop.
- Edge screenshot QA is captured for create account, sign in, and password-toggle states.

Completion notes:

- Renamed public auth language from profile to account on the create/sign-in entry screens.
- Added desktop two-column Password / Confirm Password fields to create account, with password-match validation before Supabase signup.
- Added password eye toggles for create account and sign-in password inputs.
- Reworked sign-in to follow `states/v2/sign_in.png`: `Sign In` heading/button, v2 left feature copy, and `New here? Create account` switch.
- Replaced left feature cards with v2 icon-circle-plus-label rows for create and sign-in.
- Updated `?fixture=select` to render the v2 sign-in state instead of the stale profile-picker list.
- Screenshot QA was saved under `qa/t0020-account-final` for create account, sign-in, password-visible, fixture select, and mismatch validation states.

## T0021 - Mockup Adaptation Rule Hardening

Status: done

Make the screenshot-parity agent rules explicit about the visual defects found during auth/profile adaptation.

Acceptance criteria:

- `AGENTS.md` explicitly treats icon quality, icon size, icon positioning, proportional spacing, font style, font size, line height, font color, and contrast as required parity checks.
- The rules distinguish full-page proportional balance from merely fitting elements into the viewport.
- The current-state docs record the strengthened UI-quality guardrails.

Completion notes:

- Added explicit first-class parity bullets for icon glyph quality, icon sizing/positioning, full-composition spacing proportions, typography style, hierarchy scale, line height, and color/contrast roles.
- Kept this as a documentation-only change so the next dashboard repair can apply the stricter rules cleanly.

## T0022 - Post-Sign-In Flow Rework And Edge QA

Status: done

Rework the signed-in app states after the auth repair so dashboard, account settings, practice, mistakes, recent attempts, and exam controls behave coherently and meet the hardened screenshot-quality rules.

Acceptance criteria:

- Manage Profile is retired and replaced with Account Settings, opened only from the upper-right account/avatar control.
- Switch Profile, Edit Profile, visible signed-in header disclaimer pill, preset profile photos, and the old profile-switch modal are removed from signed-in flows.
- Account Settings follows `states/v2/account_settings.png` direction with account fields, password controls, Sign Out, and Delete Account.
- The dashboard no longer links to redundant dashboard-like side pages; Practice and Review Mistakes open meaningful customization/selection states with no-data empty states where needed.
- Recent Attempts can show more than two attempts without broken layout.
- Time-left and answered trackers remain stable, and Supabase auth/token events do not force the user back to the dashboard while answering.
- The Next button cannot advance from an unanswered question; Skip is the explicit way to leave an unanswered item.
- Exam sidebar hover/scroll behavior is visually stable and does not shift the layout.
- Maximized Microsoft Edge screenshots and interaction checks are captured after implementation, and visible defects are iterated before completion.

## Admin Attempt Reset (superseded)

Status: superseded

Historical implementation: add a controlled administrator reset action for
active and completed attempts. The later T0050 deletion workflow retires this
replacement behavior.
The original attempt and answer snapshots remain in an audit table, the action
requires a reason and exact typed confirmation, and a fresh blank attempt is
created with the same configuration. The browser client never receives a
service-role credential or direct cross-user delete permission.

Completion notes:

- Applied `supabase/admin_attempt_reset.sql` to the production Supabase project
  before the replacement behavior was retired.
- Verified the SQL editor returned `Success. No rows returned` after applying the
  audited reset table, private helper, and authenticated RPC.

- Retired signed-in Switch Profile, Edit Profile, preset profile photos, and the signed-in header disclaimer pill.
- Replaced Manage Profile with Account Settings, opened from the upper-right account control and side-nav account row.
- Reworked dashboard recent attempts into compact rows and added full Recent Attempts handling for more than two attempts.
- Reworked Practice by Category into a custom-practice setup plus quick section practice, with no-data guidance.
- Reworked Review Mistakes into a targeted missed-question hub with summary cards, attempt rows, and an empty state.
- Stabilized Supabase auth refresh handling so token events no longer force a dashboard reset while answering.
- Changed Next so it is disabled on unanswered questions; Skip is the explicit unanswered navigation action.
- Hid the exam navigator scrollbar while preserving bounded internal scrolling and stable hover behavior.
- Cache-busted static assets through `v=20260706-1`.
- Maximized Microsoft Edge QA screenshots were saved under `qa/t0022-edge-final`, `qa/t0022-edge-r7`, and `qa/t0022-edge-r8`.

## T0023 - Gamified Study Hub Cockpit

Status: done

Replace the signed-in Home page with the approved dark training-cockpit direction while keeping the active exam mechanics and backend unchanged.

Acceptance criteria:

- Study Hub matches the approved dark cockpit reference at a maximized 16:9 Microsoft Edge viewport.
- The page uses a functional top navigation for Study Hub, Full Mock, Practice & Review, Progress, and Account Settings.
- Typography is self-hosted; icons are a locally vendored Lucide subset; no new runtime CDN or frontend framework is introduced.
- Active-attempt progress, timer, section checkpoints, actions, personal records, and section performance use real app data or explicit fixture-safe fallbacks.
- The page contains no study plan, XP, streak, currency, mission, mascot, or CRUD-style KPI grid.
- New-account, active-attempt, and completed-attempt states remain usable without overflow or clipped controls.
- Maximized Edge screenshots and interaction checks pass before deployment.
- Static validation, dependency checks, JavaScript syntax checks, and Impeccable detection pass.

Completion notes:

- Rebuilt the Study Hub against the approved cockpit image using measured desktop geometry instead of a generic dark dashboard approximation.
- Added the segmented completion ring, section checkpoint rail, angular resume control, three command panels, personal-record rail, and section-performance ribbon while keeping all values tied to real attempt data or fixture-safe fallbacks.
- Added functional top navigation for Study Hub, Full Mock, Practice & Review, Progress, and Account Settings.
- Self-hosted the Barlow Condensed display family and vendored the required Lucide SVG subset; no runtime framework, icon CDN, or font CDN was added.
- Kept group rankings and fabricated gamification out of the product; the reference's group-record area is implemented as private personal records.
- Fixed the exam fixture accordion so `More` expansions remain open across rerenders and continue to use bounded, scrollbar-free internal scrolling.
- Repaired Results and Answer Review clipping exposed by the full-state regression sweep.
- Cache-busted static assets through `v=20260710-15`.
- Edge-channel screenshots and interaction evidence were saved under `qa/t0023-parity-final-r2`, `qa/t0023-parity-interactions`, `qa/t0023-parity-state-final`, and `qa/t0023-control-sequence`.

## T0024 - Full Cockpit Theme And Page-Parity Rework

Status: done

Make the approved `1672x942` cockpit reference the visual master for every application state while preserving the existing Supabase, exam, timing, scoring, and persistence behavior.

Acceptance criteria:

- Desktop routes render inside one centered, uniformly scaled `1672x942` logical frame at 100% browser zoom without document scrolling or aspect-ratio distortion.
- Public auth, system states, setup, exam, graph, practice, progress, results, review, and account settings use the shared graphite/cyan cockpit language.
- Long data, question, navigator, explanation, and modal regions use bounded internal scrolling; mobile below `1100px` uses normal responsive document flow.
- Native prompt/confirm flows are replaced by accessible in-app dialogs for password reset, account deletion, and attempt deletion.
- Active-exam behavior remains intact, including persistent accordions, explicit Skip behavior, answer-gated Next, pause/resume, timeout submission, and timing analytics.
- Fixtures cover default, empty, loading, error, expanded, destructive, timeout, chart, pass/fail, and practice-result states.
- Maximized Edge screenshot and interaction sweeps pass at `1904x913`, `1536x816`, and the native logical frame before a cache-busted live deployment.

Completion notes:

- Consolidated the signed-in and public visual system into `cockpit-theme.css` and removed the superseded `study-hub.css` / `final-overrides.css` layers.
- Added a centered, uniformly scaled `1672x942` desktop frame with responsive mobile flow below `1100px`; desktop pages do not distort or use document scrolling.
- Reworked boot/config/error, account access, Study Hub, setup, full mock/practice players, graph questions, pause/submit/timeout, Practice & Review, Progress, results, Answer Review, and Account Settings into the graphite/cyan cockpit language.
- Replaced native password-reset and destructive confirmation flows with accessible in-app dialogs, added loading/error states, and kept answer-gated Next plus explicit Skip behavior.
- Added self-hosted Rajdhani weights and retained local Barlow Condensed / local icon assets without installing project dependencies in Google Drive.
- Added reusable Edge screenshot and interaction harnesses in `scripts/qa-cockpit.cjs` and `scripts/qa-interactions.cjs`.
- Final Edge fixture sweeps produced `108` desktop screenshots and `72` mobile screenshots with zero console/document failures and zero sampled element overflows; the final interaction run produced `59` screenshots with `15/15` checks passing.
- Static assets are cache-busted through `v=20260711-01`.

## T0043 - Focused UI And Attempt-Visibility Remediation

Status: done and deployed

Repair the confirmed July 22 defects without changing question-bank content or weakening account isolation.

Acceptance criteria:

- Paragraph-ordering statements render as separate aligned rows.
- Account audio controls preserve scroll and focus; the header audio popover does not reflow the shared shell.
- The retired Alex McCulloch playlist is absent from the runtime library.
- Results actions support browser new-tab behavior.
- Answer Review has five semantically colored section columns and no P/R column.
- Active desktop containers use complete corners; Pause, Setup, Progress, and Account Settings have no reported collisions.
- Progress identifies the active account and can refresh all attempt rows returned by Supabase.
- Missing cross-user data is investigated through Supabase administration, never by bypassing RLS in the static frontend.

Verification:

- Eight affected fixture states at `1536x736`: 8/8 screenshots, zero console/document failures, zero sampled overflow, zero automated visual defects.
- Six focused interaction checks passed for drawer focus/scroll, header stability, native results links, review columns/colors, pause containment, and ordering rows.
- Question-bank validation was intentionally not rerun because no bank content or scoring logic changed.
- GitHub Pages deployed commit `5c01bcc`; the live cache-busted Edge smoke passed 3/3 checks with no console errors.
