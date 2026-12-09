# Map 01 — book pages 001–104 vs our bank

Range covers the book's whole Verbal Ability grammar/vocabulary block: 27 worksheets (EN + FIL) with lesson notes, ending at the start of the Reading Comprehension lesson. No answer keys or per-item explanations appear in 001–104 (keys, if any, are later in the book). Bank searches: `node` over bank.json with regexes on prompt/choices/skill (script: scratchpad\map01q.js, map01r.js). Counts are heuristic; regex hits were spot-checked and obviously false hits discounted.

## (a) Unit table

| Pages | Unit | Section | Fine-grained topic | Item format | Items | Difficulty | Lesson notes? |
|---|---|---|---|---|---|---|---|
| 001–002 | WS1 Nouns | Verbal | noun formation from verbs/adjectives (derivational suffixes, spelling traps) | sentence pair: transform word from sentence 1 into a noun for sentence 2; 2 choices | 20 | easy | no |
| 003 | WS2 Gender | Verbal | gender-marked nouns and titles (incl. borrowed titles like Fräulein/Monsieur) | fill blank, 2 choices | 20 | easy–med | yes (004) |
| 004–007 | Lesson + WS3 Grammatical number | Verbal | irregular/Latin/Greek plurals, mass vs count, collective nouns for animals | fill blank, 2 choices | 20 | easy–med | yes (004–006) |
| 008–012 | Lesson + WS4 Verbs | Verbal | verb classes (intransitive, linking/ascriptive, reflexive), modals (can/may, may/might, had to), feel/seem | fill blank, 2 choices | 20 | med | yes, usage guidelines |
| 013–018 | Lesson + WS5 Tenses | Verbal | principal parts, irregular verbs, 12-tense table; perfect/progressive choice in context | fill blank, 2 choices | 20 | med | yes, tense table |
| 019–022 | Lesson + WS6 Pronouns | Verbal | 9 pronoun kinds, case (I/me, they/them), reflexive, indefinite, demonstrative, possessive with joint/separate ownership | fill blank, 2 choices | 20 | easy–med | yes |
| 023–025 | Lesson + WS7 Adjectives | Verbal | proper adjectives, adj vs noun/adverb form, degree (comparative/superlative), order of adjectives, spelling | fill blank, 2 choices | 20 | easy | yes |
| 026–027 | Lesson + WS8 Adverbs | Verbal | identify the adverb in a sentence | 2 choices | 20 | easy | yes |
| 028–032 | Lesson + WS9 Prepositions | Verbal | prepositions of time/place/direction; prepositional idioms (in view of vs with a view to, by/in the name of) | fill blank, 2 choices | 20 | easy–med | yes, idiom list |
| 033–035 | Lesson + WS10 Conjunctions | Verbal | coordinating/subordinating/correlative; identify the conjunction | 2 choices | 20 | easy | yes |
| 036–037 | Lesson + WS11 Interjections | Verbal | identify the interjection | 2 choices | 20 | very easy | yes |
| 038–039 | Lesson + WS12 Articles | Verbal | a/an/the/zero article, linked sentences sharing context | fill blank, 2 choices incl. "(no article)" | 15 | med | yes |
| 040–044 | Lesson + WS13 Subject-verb agreement | Verbal | ~29 SVA rules (either/neither, along with, amounts as singular, some/all/none of + count/mass, inverted "here comes") | choose verb in parentheses (2) | 20 | med | yes, 29-rule table |
| 045–052 | Lesson + WS14 Sentence construction | Verbal | run-on, fragment, misplaced/dangling modifier; choose the best of 4 near-identical sentences | 4 full-sentence choices | 20 | med | yes |
| 053 | WS15 Sentence structure | Verbal | classify simple/compound/complex/compound-complex | 4-label classification | 10 | med | yes (045–046) |
| 054–056 | Lesson + WS16 Affixes | Verbal | prefix/suffix word building from a bracketed root | open cloze: write correct form of [root] | 20 | med | yes |
| 057–064 | Lesson + WS17 Punctuation | Verbal | colon before list, serial comma, quotation punctuation, interjection comma, dates, apostrophes, brackets/dashes | choose correctly punctuated sentence (4) | 20 | med | yes, long |
| 065–074 | Lesson + WS18 Correct usage | Verbal | commonly confused words (all together/altogether, compose/comprise, dual/duel, healthful/healthy, historic/historical, leave/let, luxuriant/luxurious, respectively/respectfully, who's/whose, fewer/less) | fill blank, 2 choices | 20 | med | yes, glossary |
| 075–078 | Lesson + WS19 Error identification (EN) | Verbal | segmented sentence, choose erroneous segment or "No error" | A–D segments + No error (5) | 20 | med | yes, strategy + checklist |
| 079 | WS20 Pagtukoy sa mali (FIL) | Verbal | nang/ng, maaga/nang maaga, rito/dito, segment error + "Walang mali" | segments + Walang mali | ~10 | med | no |
| 080–084 | Lesson + WS21 Synonyms (EN) | Verbal | synonym of underlined word in sentence; word-attack strategies | 4 choices | 10 | med–hard | yes, strategies |
| 085 | WS22 Kasingkahulugan (FIL) | Verbal | Filipino deep-vocabulary synonyms (e.g. alibugha) | 4 choices, underlined in sentence | 10 | hard | no |
| 086 | WS23 Antonyms (EN) | Verbal | antonym of underlined word | 4 choices | 10 | med–hard | lesson on 081 |
| 087 | WS24 Kasalungat (FIL) | Verbal | Filipino antonyms of literary words | 4 choices | 10 | hard | no |
| 088–094 | Lesson + WS25 Analogy (EN) | Analytical (book files under Verbal) | single-word A:B::C:? and paired-word A:B::?:? ; knowledge analogies (scientist:field, element:Latin name, solo:one) | 5 choices (a–e) | ~18 (10 single + ~8–10 paired) | med–hard | yes: DTR, parallelism (part-of-speech), eliminate |
| 095–097 | WS26 Analohiya (FIL) | Analytical | Filipino single-word and paired-word analogy | 5 choices | ~10 + | med | no |
| 098–103 | Lesson + WS27 Paragraph organization | Verbal | order 3 sentences from published prose; topic/concluding sentence, transitions | fixed 5 permutations (2-3-1, 1-2-3, 3-1-2, 1-3-2, 2-1-3) | ~7 | med–hard | yes, worked example |
| 104 | Reading comprehension lesson (start) | Verbal | 5 RC skills: details, vocab in context, main idea, inference/prediction | lesson only | 0 | — | yes |

## (b) Topic coverage

| Topic | Section | Book items | Our items (heuristic; example ids) | Verdict |
|---|---|---|---|---|
| Noun formation (derive noun from verb/adj) | Verbal | 20 | 0 (prompt/choices with shared stem; same-prefix choice sets = 1 false hit) | missing |
| Gender of nouns / titles | Verbal | 20 | 0 (regex governess/actress/widower/hostess/monsieur…) | missing |
| Irregular & foreign plurals, mass/count | Verbal | 20 | ~2 incidental (v08-q040, v12-q045 use "criteria") | missing |
| Collective nouns (animal groups; collective + verb) | Verbal | lesson + few | ~5 collective-subject SVA (v06-q033) | thin |
| Modals (can/may, may/might, had to, would have) | Verbal | ~10 | 4 (v04-q033, v05-q035) | thin |
| Irregular verbs / principal parts (lie/lay, swum…) | Verbal | lesson + few | 0 real hits | missing |
| Tense choice (perfect/progressive in context) | Verbal | 20 | ~9 Sentence completion with tense choices (v04-q032, v06-q033) | thin |
| Pronoun case, reflexive, who/whom | Verbal | 20 | ~6 (v09-q045 who/whom, v02-q057 reference) | thin |
| Adjective degree / order / form | Verbal | 20 | ~4 double-comparative errors (v15-q042) ; order 0 | thin |
| Adverb identification / adj-vs-adv form | Verbal | 20 | ~1 | missing (low exam value) |
| Prepositions & prepositional idioms | Verbal | 20 + idiom list | 0 with preposition choice sets; "between five" error v02-q047 | missing |
| Conjunctions / connectors | Verbal | 20 | ~100 connector-choice items (EN contrast/addition subtopics, FIL Dahil/kaya errors v02-q050) | covered (ours richer) |
| Interjections | Verbal | 20 | 0 | missing (low exam value) |
| Articles (a/an/the/zero) | Verbal | 15 | 0 | missing |
| Subject-verb agreement | Verbal | 20 + 29 rules | ~15–20 (v01-q052, v03-q045, v05-q032) | thin |
| Best/correct sentence (run-on, fragment, modifier) | Verbal | 20 | ~78 best-sentence + 11 modifier + comma splice (v01-q061, v03-q053) | covered |
| Sentence type classification | Verbal | 10 | 0 EN; FIL payak/tambalan 0 real | missing |
| Affixes / word building | Verbal | 20 (open cloze) | 0 | missing (format gap: open cloze unusable as-is) |
| Punctuation (choose correctly punctuated) | Verbal | 20 | ~10, almost all comma splice (v03-q054, v05-q051) | thin |
| Commonly confused words | Verbal | 20 + glossary | ~5 (v02-q047 between/among, v03-q046 it's) | thin |
| Error ID EN, segment + "No error" | Verbal | 20 | 100 EN error items but choices are single words, never a "No error" option (v01-q051) | format gap |
| Error ID FIL (nang/ng, rito/dito, raw/daw) | Verbal | ~10 | ~65 orthography hits of 100 FIL (v01-q032, v01-q056) | covered (no "Walang mali" option) |
| Synonyms EN (underlined in sentence) | Verbal | 10 | ~80 caps-word-in-context (v04-q022, v04-q023) | covered |
| Synonyms FIL | Verbal | 10 | ~94 (v01-q029, v02-q026) | covered |
| Antonyms EN | Verbal | 10 | 0–1 in Word meaning (199 syn : 1 ant) | missing |
| Antonyms FIL (kasalungat) | Verbal | 10 | 0 | missing |
| Analogy single-word EN | Analytical | ~10 | 200, all "X is to Y as Z is to ___", 4 choices (v01-q121) | covered (4 vs 5 choices) |
| Analogy paired-word (choose the pair) | Analytical | ~10 | 0 (no choices containing ":" / "is to") | format gap |
| Analogy FIL | Analytical | ~10 | 0 | missing |
| Knowledge analogies (scientist:field, element:Latin symbol, numeric prefixes solo/duet/trio) | Analytical | ~8 | ~4 creator:work (v04-q123, v07-q122); science/number 0 | thin |
| Paragraph organization | Verbal | ~7 | 160, all 4 roman-numeral sentences, 4 choices (v01-q035, v01-q067) | covered (format differs: book 3 sentences, fixed 5 permutations) |
| RC skills (details, vocab, main idea, inference) | Verbal | lesson only here | 240 RC; detail ~41, infer ~19, main idea ~11, vocab-in-context ~4 (v07-q079) | covered; vocab-in-context thin |

## (c) Top 5 gaps

1. **Antonyms (EN + FIL) — essentially zero.** Word meaning is 199 synonyms : 1 antonym. CSE vocabulary sets routinely mix "opposite in meaning" items, and the reversal trap (picking the synonym) is a skill users must practise. Cheap fix: tag a share of new Word meaning items as antonym, both languages.
2. **Error identification lacks the "No error" option and segment format.** All 200 of our error items ask "which word is wrong" with 4 word choices, so there is always an error. The exam format (segments A–D + No error) tests the harder judgment "is anything wrong?". Add segmented items where some answers are "No error"/"Walang mali".
3. **Paired-word and Filipino analogies missing; no 5-choice analogies.** The book drills choose-the-pair (A:B :: ?:?) and Filipino analogies; we have 0 of both. Also missing: knowledge-based relations (discoverer:field, element:Latin name) and the "parallelism" check (part-of-speech must match), which the book teaches as an elimination rule.
4. **Core grammar fill-ins absent: articles, prepositions/prepositional idioms, pronoun case, irregular plurals, noun gender, irregular verb forms.** Our Sentence completion is ~100 connector/vocabulary items; grammar-form completion appears only via ~20 SVA/tense items. These are classic low-difficulty CSE items; a bank without them under-trains the easy marks.
5. **Commonly confused words and punctuation are thin (~5 and ~10).** Book has a full glossary of confusable pairs (compose/comprise, historic/historical, respectively/respectfully, fewer/less) and a punctuation set beyond comma splices (colon before list, quotation punctuation, dates, apostrophes). These double as good Error-recognition distractors.

Also worth noting (lower priority): sentence-type classification (simple/compound/complex/compound-complex, payak/tambalan/hugnayan/langkapan) is 0; subject-verb agreement edge rules (amount-as-singular, "some/all/none of" + count vs mass, inverted "here comes") are thin.

### Quality ideas to copy (ideas only)
- **Near-miss misspelling distractors** (book pairs the right word with a plausible misspelling, e.g. -ance vs -ence). Useful for word-form items.
- **Same-root distractors**: choices that are all forms of one root (noun vs adjective vs adverb), forcing part-of-speech judgment.
- **Linked-context article items**: consecutive sentences share context so the second mention needs "the" — tests discourse reference, not memorized rules.
- **Rule tables as explanations**: SVA's numbered rule list lets each explanation cite "rule N"; our explanations could name the rule (e.g. "nearer-subject rule for neither…nor").
- **Analogy method notes**: "define the relationship in a sentence", "check parallel parts of speech", "eliminate grammatically mismatched pairs" — good explanation template for our analogy items.
- **Fixed-permutation paragraph choices** (same 5 orderings every item) — cheap to author, but our 4-sentence version is harder and closer to the current exam; keep ours, maybe add short 3-sentence warm-ups.
- Book uses real published prose for paragraph ordering; ours uses office-process paragraphs — fine, but vary genre (narrative, descriptive) for realism.

## (d) Unreadable / skipped pages

- No page skipped; no photos opened (format was identifiable from text in every case).
- OCR is two-column-merged or garbled on 018, 022, 032, 061–064, 077–079 (error-ID segment underlines lost; exact segment boundaries unknown), 085, 095–097, 100. Item counts there are estimates.
- 083 and 094, 097 are short continuation fragments; 100 is a partial worked example (describing an object's features) whose figure context is unclear.
- 104 is the start of the Reading Comprehension lesson; RC practice items begin after this range.
- No answer key or per-item explanation pages in 001–104, so answer correctness of book items was not checked.
