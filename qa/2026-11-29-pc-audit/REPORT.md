# PC audit of the Syorpass screens (2026-11-29)

Scope: every challenge and sign-in screen on branch `challenges` at 1536x736 (the primary Edge viewport) and
1920x1080, in headless Microsoft Edge. Phone and tablet were rechecked afterwards to confirm they did not change.
Build: branch `challenges` after 1083655 plus this change; cache keys `app.js?v=20261129-01`,
`challenge.css?v=20261129-01`.

How: `AUDIT=1 node qa/2026-11-24-challenges/check.cjs` (1536x736 and 1920x1080 only, a screenshot of every screen and of
45 hardest-to-fit questions before and after answering) and `node qa/2026-11-24-challenges/auth.cjs` (sign-in screens,
now including 1920x1080). Each screenshot was looked at, not only measured.

## Defects found and fixed

| # | Screen | Defect | Fix |
|---|---|---|---|
| 1 | Play, figure questions | Figures were drawn in near-white on white tiles (they took the dark theme's text colour). Invisible on every size. | `.gx-figure` inside the challenge screens uses the dark ink. New check fails on a light figure colour. |
| 2 | Play, analogies | On PC the row wrapped, leaving "is to ?" alone on a second line. | One line on PC; the whole question shrinks to fit (chFit now checks width too). New check fails on a wrap or overflow. |
| 3 | Play, analogies | After 2, long words broke mid-word ("SUNSCR / EEN"). | Words never break; the row shrinks as a whole. |
| 4 | Play, all | Paper card and answer tiles were sized from the screen width, so on PC a one-word answer sat in a huge tile and prompts were oversized. | Card and tiles capped at 1180px; type, letter badges and tiles rescaled; the card keeps one height for short questions so the tiles stay put; the question block is centred on tall screens. Phone layout unchanged. |
| 5 | Replay | Lanes stretched to fill the road, so two players got two giant bars; pick cards stretched to half the width. | Lanes have one height (58-90px) and the road is only as tall as its players, centred; trails are slimmer; pick cards keep a fixed width. 20 players still scroll. |
| 6 | Sign-in, Friends, cards at 1920x1080 | Cards and top bar looked small in a big empty screen. | From 1700x940 up the top bar and card pages are 25% larger. The animals stay their size so they do not cover the card. |

## Results after the fixes

| Run | Result |
|---|---|
| PC audit, 1536x736 and 1920x1080 (all screens, 45 questions answered at each size) | 269 of 271; the 2 failures are the pencil-timer timing check at 1920 in the long run. It passes on its own (34 of 34) and a direct measurement showed the pencil shrinking (1167px to 1132px over 1.2 s). |
| Sign-in screens, 5 sizes including 1920 | 57 of 57 |
| Sign-in flows | 67 of 67 |
| Tablet 748x838 / phone 390x844 | 34 of 34 / 34 of 34 |
| Question fit sweep, 3 sizes | 272 of 272 |

## Not covered

- Home, mock exams, practice, progress and review (the older shell) were not part of this audit.
- Real Edge window on the PC (headless Edge only), and zoom levels other than 100%.
- 2560px and wider screens.

Screenshots in this folder: play and answer states at both sizes, the two long analogies at 1920, the replay at both
sizes and with 20 players, Friends and sign-in at 1920.
