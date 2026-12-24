# Second question pass, 2026-12-24

797 of 3,910 questions changed. The numbered JSON files are the exact edits; applied in number order with `node scripts/patch-question-bank.mjs <file>`, they turn the 2026-12-22 bank into this one (tested on a copy).
`changed-questions.json` lists every changed question, why it changed, and the question it was too close to.
IDs, order, section counts, difficulty counts and the `needs_review` labels are the same as before.

## Before and after

| | Before | After |
|---|---|---|
| Questions too close to one in another mock | 715 found | 0 known, except the ones listed under "Left as they are" |
| Questions a test-wise person could guess | 93 found | 0 known |
| Pairs with nearly the same words (score 0.45 or more), in topics where that count means something | 378 | 39 |
| Correct choice is the longest, General Information (chance is 25%) | 33% | 24% |
| Correct choice is the longest / shortest, conclusions | 13% / 30% | 25% / 21% |

- The task expected about 100 look-alike pairs. Word counts alone miss maths questions that keep the set-up and change the numbers, so every topic was also read in full. Most of the 715 are word problems, conclusions and number sequences.
- 13 of the 93 easy ones were also look-alikes. They are listed as look-alikes, with an `alsoFixed` note.
- The word score leaves out reading, basic operations, sequences, symbols and data. Those share short instructions ("What number comes next"), so it is high there even when the questions differ.
- The 39 pairs left are 35 word problems that ask for different things (trapezoid area and rhombus area, for example) and 4 Filipino pairs from the leave-alone list.

## Checks

- **Solved without the key:** five fresh solvers answered all 797 questions. No answer differed from the key. They raised 13 notes: 12 led to a rewrite in `15-late-fixes.json`, and one was settled by the law text (RA 6713 Section 3(d) does leave out gifts from relatives). A sixth solver answered the 13 questions in that file whose text changed: again no difference, and one more giveaway (Mock 20 item 12), which was then reworded and not solved again.
- **Law and official pages:** all 135 changed General Information questions were compared with the law text on lawphil.net, or the UDHR on un.org. Rewritten ones carry `checkedOn` 2026-12-24 and `checkedAgainst`. Where only wrong choices changed, the 2026-12-22 record stays. Two of those (Mock 22 item 19 on RA 11898, Mock 23 item 13 on RA 7610) were not opened again; their correct choices did not change.
- `npm test`, `npm run audit:questions` and `node scripts/qa-render-all.cjs` (262 of 262) pass.

This is still a web and self check, not a human sign-off.

## Left as they are

- The 436 Filipino questions with no outside source (listed in `qa/2026-12-22-question-quality/README.md`). A few are close to each other: Mock 8 item 59 and Mock 16 item 58; Mock 8 item 58, Mock 15 item 57 and Mock 4 item 58; Mock 6 item 59 and Mock 13 item 59; Mock 4 item 65 and Mock 8 item 65.
- Filipino ng/nang items test one rule, so they stay alike: Mock 2 item 49, Mock 3 item 50, Mocks 4, 5, 6, 16 and 19 item 46, Mock 12 item 48, Mocks 21 and 23 item 47.
- Passages, tables and drawings, which the patch tool cannot change. Mocks 7 and 22 both have a coral passage; two of the Mock 22 questions were rewritten instead.

## Before release

The bank files are cached under `version-NN.js?v=20261222-01` in `app/index.html`. That file was outside this task, so the key still has to be raised, or returning users may keep the old questions.
