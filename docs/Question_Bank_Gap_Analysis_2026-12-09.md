# Question bank gap analysis (2026-12-09)

Compares our 3,400-item Professional bank (20 versions x 170) with a published
CSE reviewer book the owner photographed (416 pages). The book was used only to
learn which topics and question formats exist. No book questions, passages or
explanations were copied, and none may be. New items stay original and
`needs_review`.

Method: page text was split into four ranges and mapped by topic and format;
each topic was counted in our bank with keyword searches, then the largest gaps
were re-checked by hand. Counts are approximate. Per-range maps:
`qa/2026-12-09-bank-gap/map-01..04.md`.

## Status

- 2026-12-11: Mock 21 (`app/question-bank/version-21.js`) adds at least one original item for every P1 and P2 gap below, except pie and histogram stimulus kinds (stand-ins: a percent-share table and a score-range bar chart).
- 2026-12-11: a `pie-table` stimulus kind now draws pie charts; Mocks 22 and 23 repeat every gap format with new content and use it for one data set each.
- 2026-12-22: quality pass on existing items (giveaway and silly choices, repeats across mocks, difficulty labels, law checks). See `docs/Repo_Current_State.md` and `qa/2026-12-22-question-quality/`.

## Verdict

- **Breadth is fine.** Every official 2026 Professional skill is covered with
  80+ items, keys are balanced (A 842 / B 858 / C 852 / D 848), the correct
  choice is the uniquely longest only 16% of the time, and duplicates are near
  zero.
- **Depth has holes.** Several question *formats* the book drills never appear
  in our bank, so a user could score well here and still meet unfamiliar item
  types on exam day. That is the main quality risk.
- **Where we beat the book:** scenario-based Bill of Rights, RA 6713 and UDHR
  items, data-interpretation tables, and standard word problems.
- All 3,400 items are still `needs_review`; nothing has human sign-off.

## Gaps, by priority

Our count is from the bank; book count is the approximate number of practice
items in the reviewer.

### P1: missing formats (exam-day surprise risk)

| Gap | Skill | Ours | Book |
|---|---|---|---|
| Antonyms (English and Filipino); all 200 word-meaning items are in-context synonyms | Word meaning | 0-2 | ~40 |
| "No error" / "Walang mali" option in error items | Error recognition | 2 | most error items |
| Choose-the-pair analogies (A:B :: ?:?) and Filipino analogies | Word analogy | 0 | ~30 |
| Flowcharts | Symbolic logic | 0 | ~10 |
| Made-up-language decoding ("in a certain code...") | Symbolic logic | 0 | ~10 |
| Ranking chains ("A is taller than B...") | Assumptions/conclusions | ~12 | ~15 |
| Words-to-algebra, linear equations, "one number is k more than m times another" | Basic ops / word problems | 0-4 | ~45 |
| Pie charts, histograms, "which statement is false" | Data interpretation | 0 | ~12 |

### P2: missing facts (General Information)

| Gap | Ours | Note |
|---|---|---|
| PD 1586 / ECC, RA 6969, RA 9729 Climate Change Act, RA 9512, National Greening Program | 0-1 each | environment scope beyond 9003/8749/9275 |
| Recent rights laws (e.g. RA 11596 child marriage, RA 11648, RA 11862), women/gender laws (RA 9710, 11313, 7877) | 0 | peace and human rights |
| NTF-ELCAC / Barangay Development Program | 0 | peace and human rights |
| Constitution hard facts (Supreme Court size, terms, term limits, amendment process) and "which Article covers X" | ~0-3 | currently scenario-heavy |

Verify every law fact against the law text: the book itself has errors (it
lists a US farm law as a Philippine environment law).

### P3: thin grammar and arithmetic drills

Articles, prepositions and idioms, pronoun case, irregular plurals and verbs,
commonly confused words (lie/lay, affect/effect), punctuation beyond comma
splices, Filipino ng/nang and rin/din, GCF/LCM (1 item), original price from a
percent (0), missing value from an average (1), meeting/opposite-direction
motion (~0-4).

### Out of scope unless we add the Subprofessional exam

Clerical checking, spelling and alphabetizing (~60 book items).

## Ideas worth borrowing (as ideas, not text)

- Explanations that name the analogy relationship and the logic rule used.
- Step tables for numerical solutions.
- Distractors built from the most common slip (sign error, wrong base for a
  percent, reversed ratio).

## Open question

The book uses 5 choices in several sections; our bank uses 4. Not changed:
confirm the current exam's choice count from an official source before acting.
