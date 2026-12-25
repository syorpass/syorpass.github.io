# Filipino question check, 2026-12-25

The questions that had no outside source after the 2026-12-22 pass. The old list said 436; two of those (Mock 14 items 69 and 71) are English, so 434 were checked.
This was done by AI readers and published sources. No Filipino teacher has reviewed it.

## What was done

- All 434 were answered without seeing the key. Every key held.
- `grammar-sources.json`: a source for each grammar rule and connector, and where sources disagree.
- `reading-findings.json`: 26 passages and 104 questions, with 24 facts checked.
- `01-second-answers.json`, `02-sources-and-passages.json`: the edits. `03-source-records.json`: the source written into each question (`checkedOn`, `checkedAgainst`). A source supports the rule or word the question uses, not the question itself.
- `changed-answers.json`, `changed-findings.json`: a second reader answered the 74 changed questions blind. All matched, and six wording problems were fixed in `04-second-reading.json`.
- Seven passage fixes were made in the bank files directly; the wording is in `reading-findings.json`.

## Rules that turned out wrong or disputed

- "Dahil ... kaya" and "bagaman ... ngunit" are accepted (University of Hawaii; Balarila published by KWF). Questions no longer mark them wrong.
- "Tatlong mga kahon" and "dahil sa" before a clause are disputed. No question depends on them now.
- Future events with a past verb now say that the event has not happened yet, so only the verb is wrong.
- In 30 questions the letters inside the sentence did not match the answer letters. They now use slashes.

## Still without a Filipino source (192)

- 104 passage questions and 4 on unsupported conclusions: answered from the text itself.
- 57 on clear writing: parallel forms, unclear doer, unclear pronoun, placing of "lamang" and "halos". Only English style guides or weak sources were found.
- 17 fill-ins that depend on ordinary word meaning, 4 on common connectors, 6 analogies.
