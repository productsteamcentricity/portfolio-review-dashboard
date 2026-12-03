# Resource efficiency log

Weekly usage is a hard constraint (PD-70). Figures are readings of the app's usage tool or sizes the chats reported
themselves; none is estimated. The weekly allowance resets 9 Dec 2026, 12:30 IST.

## Readings (weekly, all models / strongest model where read)

| When (IST) | All models | Strongest | Note |
|---|---|---|---|
| 29 Nov, about 02:15 | limit reached | - | every chat stood still until 2 Dec |
| 2 Dec 17:20 | 1% | not read | window opens |
| 2 Dec 17:37 | 4% | not read | |
| 2 Dec about 18:25 | 11% | not read | |
| 2 Dec 19:42 | 16% | not read | |
| 2 Dec 21:25 | 23% | 29% | all agent work stopped |
| 3 Dec 11:58 | 23% | 30% | |
| 3 Dec, start of records round 12 | 24% | 31% | |

## What drove it

- The restart woke very large chats (about 508,000 to 750,000 tokens), and a new engine chat reached about 371,000
  within its first hour. Each step of a large chat reads its whole context again.
- Reviews in fresh agents cost about 190,000 to 480,000 tokens each.
- The Moderator chat itself ended the window at about 434,000 tokens, over the project's 300,000 limit.

## What was changed

- Lean rules from 2 Dec: no acknowledgements; batched steps; short gate files; a context budget of 300,000 tokens, then a
  successor; the cheapest capable model for mechanical work; heavy runs in the foreground; CI counted as evidence; no
  take of main unless asked; one records round a day.
- Build and fix work moved to the cheaper strong model; reviews stay on the strongest; records on a cheaper model.
- No messages to oversized chats; fresh agents instead of long chats.
- A full stop of agent work at 21:25 IST on 2 Dec.

## Ceiling

- The owner on 3 Dec 2026: "Hold at 80%". The Moderator's reading and pacing (not the owner's words): the same for the
  strongest model's reading, about 10 points a day, and usage read before each review routing and merge.
- The account is shared with another project of the owner's, whose use counts toward the same figure.

## Refused by the app in the window (not worked around)

- Opening reviewer chats and the M4 overlap chat (offered to the owner as cards instead).
- Keeping the PC awake.
