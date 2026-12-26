# Release guide: late joining and up to 200 questions

Written 2026-12-22. **Steps 1 to 3 were done on 2026-12-22** (check: 23/23 passed). Still to do: step 4, the phone test. Step 5 is there if you need to undo it.

What your friends get:

- They can join a Live game after it starts. They come in at the current question.
- A challenge can have 5 to 200 questions. A Live game can have 5 to 100.

## 1. Update the database first

The database must go first. If the app went first, the New challenge screen would offer 50 and 100 questions and the lobby would promise late joining, but the database would refuse both. Nothing would break or get lost; people would see "A challenge has 5 to 30 questions" or "This live game has already started".

The other way around is safe: today's app keeps working with the new database.

Pick a time when nobody is playing.

1. Open [supabase.com/dashboard](https://supabase.com/dashboard), open the Syorpass project, then **SQL Editor**, then **New query**.
2. Open `supabase/challenges_late_join_and_counts.sql`, copy **everything**, paste it and press **Run**.
3. You should see **Success. No rows returned**. If you see an error, stop. Nothing was changed. Send me the message.

It changes no saved games, scores or accounts. Running it twice does no harm.

## 2. Check the database

1. Make another **New query**.
2. Copy everything from `supabase/challenges_late_join_and_counts_check.sql`, paste it and press **Run**.
3. This one ends in a red error **on purpose**, so that it leaves nothing behind. Read the text:
   - **LATE JOIN CHECK: 23/23 passed** means all is well. Go on.
   - Anything else: do step 5 (undo), and send me the text.

## 3. Update the app

Tell me **"release it"**. I put the update on `main`, which publishes the site, and check that the new version is live. It takes a few minutes. Friends who have the page open need to refresh it once.

## 4. Five-minute test with two phones

You need two phones and two different accounts (yours and a friend's, or a second account of yours). A guest can be the second player. Use mobile data on one phone if you can.

| Time | Phone A (host) | Phone B | You should see |
| --- | --- | --- | --- |
| 0:00 | Friends, New challenge, **Live**, type **5** in Custom, CREATE CHALLENGE | Log in and wait | A shows the lobby with a code |
| 0:30 | Press **START** without B | | Ready?, 3, 2, 1, then question 1 |
| 0:45 | Answer question 1 | Join with a code, type the code, JOIN | B lands in the running game, not on an error |
| 1:15 | | | The leaderboard on A lists B. B has 0 points for what they missed |
| 1:30 | Answer | Answer | Same question on both, the timers match, and the next step comes at the same moment |
| 2:15 | Answer | Answer, then refresh the page before the question ends | B lands straight back in the game, with the answer still locked in |
| 3:00 | Close the browser on the leaderboard | Wait about 15 seconds | B goes on to the next question without A |
| 3:30 | Open the game again: Friends, PLAY | Answer | A is back at the current question |
| 4:30 | Skip to the podium | Skip to the podium | The same scores on both phones |

If something looks wrong, take a screenshot of both phones and note the question number.

## 5. How to undo it

**Database:** New query, paste everything from `supabase/challenges_late_join_and_counts_undo.sql`, **Run**. You should see "Success. No rows returned". It deletes nothing. Games that already have more than 30 questions, and friends who already joined late, keep working. Only new late joins and new long challenges are refused.

**App:** tell me **"undo the friends' games app update"** and I put the previous version back. If you undo both, undo the app first.

## Good to know

- A Live game closes 3 hours after it is created. If time runs out in the middle, everyone sees the results of the questions played.
- A question a late friend missed counts as unanswered: 0 points, and it breaks a streak.
- If the host leaves, the game carries on by itself. In the lobby, only the host can start.
- A replay of 200 questions is long. It starts at double speed, and **Skip to the podium** is always there.
