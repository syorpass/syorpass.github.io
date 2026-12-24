# Challenge Question Fit Audit (2026-12-17)

Question: which question types and items in the mock-exam bank suit "Play with friends"
(Anytime and Live rounds, timed per question, points for speed, read on a phone)?
The bank was written for the 170-item mock exam, not for a quiz game.

Method: all 3,910 items from `app/question-bank/version-*.js` were loaded in Node and
measured per `cscSkill`. Measurements:
- reading load: question plus all choices, in characters
- longest choice
- shared stimulus
- negation (NOT/EXCEPT)
- digits
- the exam's `expectedSeconds`
- difficulty mix

Three items per type (10th, 50th and 85th length percentile) were then read by hand.
No question content was changed.

## Current game filter (`chDraw` in `app/app.js`)

The game draws only from these 12 types:
- Word meaning, Sentence completion, Error recognition, Sentence structure
- Word analogy, Symbolic logic / abstract reasoning
- Number sequence, Basic operations
- Constitution, RA 6713, Environment, Peace and human rights

It keeps an item only when all of these hold:
- it has no shared passage, table or chart
- it has at least 4 choices
- question plus choices is at most 240 characters

That leaves 1,616 items. Each timer is the exam's `expectedSeconds`, clamped to 10–180 s, with a median of about 55–60 s.

## Per-type findings

Length figures in the table are characters of question plus all choices.

| Type | Items | Median length | Longest choice (median) | At most 160 chars | Verdict |
|---|---|---|---|---|---|
| Word analogy | 230 | 75 | 9 | 230 | **Great fit.** Short, one idea, fast to read. |
| Sentence completion | 230 | 115 | 10 | 214 | **Great fit.** One-word choices, English and Filipino. |
| Number sequence | 184 | 53 | 2 | 184 | **Great fit.** Very short; some take a moment of mental work. |
| Basic operations | 230 | 55 | 3 | 229 | **Good fit.** Mental math; a few need scratch work (for example 96×75). |
| Symbolic logic / abstract | 230 | 134 | 7 | 151 | **Good fit.** Letter series are ideal. 43% are figure items: they render in the game, but their text-described choices are slower to scan. |
| Word meaning | 230 | 179 | 25 | 67 | **Fit with a stricter filter.** Short synonym or antonym items are ideal. Items whose choices are full definitions ("clear and easy to understand / long, technical and very detailed…") read slowly. |
| Error recognition | 230 | 175 | 25 | 92 | **Fit with a stricter filter.** The "[A] … [B] …" segment items work. "Which of these four sentences is wrong" items are four full sentences. |
| Sentence structure | 230 | 296 | 66 | 4 | **Poor fit.** Every item compares four full sentences, and most are long Filipino clarity items. Drop it from the game. |
| Constitution | 138 | 390 | 72 | 1 | **Poor fit as written.** Scenario questions with sentence-long, deliberately similar choices. Only about 10 short fact items exist. |
| RA 6713 | 138 | 372 | 71 | 5 | **Poor fit as written.** Same pattern; about 43 short "which norm…" items work. |
| Peace and human rights | 92 | 379 | 76 | 0 | **Poor fit as written.** About 10 short items work ("Article 3 protects…"). |
| Environment | 92 | 406 | 83 | 2 | **Poor fit as written.** About 9 short items work ("RA 9003 prohibits open burning"). |
| Word problems (not in game) | 506 | 128 | 6 | 395 | **Candidate.** Easy and medium one-step items (ratio, percent) suit Anytime rounds. Multi-step mixture and work problems (95 s in the exam) do not suit Live. |
| Assumptions and conclusions (not in game) | 322 | 278 | 43 | 20 | **Mostly poor.** Short syllogisms ("All approved… R lacks… what follows?") work. Ordering puzzles and argument-assumption items need too long. |
| Paragraph organization (not in game) | 184 | 361 | 11 | 0 | **Unsuitable.** Reordering four sentences. |
| Reading comprehension (not in game) | 276 | — | — | 0 | **Unsuitable.** Needs a passage. |
| Data interpretation (not in game) | 368 | — | — | 0 | **Unsuitable.** Needs a table or chart. |

Other findings:
- **Timers are exam timers.** A median of 55–60 s per item is long for a speed round; Kahoot defaults to 20 s. Short game types (analogy, sentence completion, sequences) would play better at about 20 s, and slower ones at about 30–45 s.
- **No negation traps.** Almost no NOT/EXCEPT stems, which suits a speed game.
- **English and Filipino are mixed** within verbal types, which suits the real exam.
- **Every item is still `needs_review`.** Automated checks are clean, but no second human review has been done. A longer round (100–200 items) shows players more unreviewed content.

## Recommended game eligibility (per type)

The rule each type would get:

| Type | Rule |
|---|---|
| Word analogy, Sentence completion, Number sequence | at most 160 chars |
| Basic operations | at most 140 chars |
| Word meaning, Error recognition | at most 200 chars and longest choice at most 30 chars |
| Symbolic logic / abstract reasoning | at most 200 chars |
| General Information types | at most 240 chars and longest choice at most 40 chars |
| Word problems (new, optional "Quick math") | easy and medium only, at most 140 chars |
| Assumptions (new, optional) | short syllogisms only; exclude ordering puzzles |
| Sentence structure, Paragraph organization, Reading comprehension, Data interpretation | excluded |

Resulting pool, measured:

| Type | Items |
|---|---|
| Word analogy | 230 |
| Sentence completion | 214 |
| Number sequence | 184 |
| Basic operations | 228 |
| Word meaning | 142 |
| Error recognition | 143 |
| Symbolic logic / abstract reasoning | 193 |
| Constitution | 9 |
| RA 6713 | 43 |
| Peace and human rights | 10 |
| Environment | 9 |
| Word problems | 266 |
| Assumptions | 32 |
| **Total** | **1,703** |

Even with Word problems and Assumptions added, the pool is larger than today's 1,616 and noticeably easier to read.

Game timer per type, instead of the exam's `expectedSeconds`:

| Timer | Types |
|---|---|
| 20 s | analogy, sentence completion, word meaning, easy number sequences |
| 30 s | error recognition, medium number sequences, easy basic operations, letter series, General Information facts |
| 45 s | figure items, quick math, syllogisms, hard number sequences, medium and hard basic operations |

Since 2026-12-25 Quick Play uses the same eligibility and timers (`chDraw(..., short)`), and the maths timers follow difficulty.

## Quantity (50 / 100 / Custom up to 200)

- A 200-item round needs about 200 fresh items across the chosen types. With the rules above, any three of the large types give 550–650 items, enough for about three 200-item rounds before repeats.
- General Information cannot carry a long round at all (71 eligible items across four types). It needs short, game-native fact items written for it. They must follow the question-bank standard: stable IDs, source, explanation, `needs_review` until checked. Do not reuse long exam scenarios.
- At today's exam timers, a 200-item live round would last up to about 3 hours. With the game timers above, it drops to about 1–1.5 hours. Show an estimated length next to big counts.

## Follow-ups

1. Implement the per-type eligibility and game timers in `chDraw`, plus the Quick math option. This is code only; no question content changes.
2. Write short General Information fact items for the game, then human-review them. (205 written on 2026-12-25 in `games-01.js`; the human review is still open.)
3. Human review of the game-eligible items should come before the main mock bank, because those items are seen most often in friends' rounds.
