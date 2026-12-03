# Pending owner input

Collected during the window of 2 Dec 2026 by the Moderator; brought up to date 3 Dec 2026. A question is open until the
owner answers it. A default is **the Moderator's default, pending the owner**: it is not the owner's ruling, and silence
is not approval. Nothing here changes the preview as it stands.

## Open

| # | Question | Why it is essential | Impact on the dashboard | Recommendation (the Moderator's) | Affected module | Can other work go on? |
|---|---|---|---|---|---|---|
| 1 | Hybrid funds whose stated equity and debt weights add up to more than 100% (60 of 239 in the reference data, worst 103.9%): cap at 100, scale to 100, or show as stated with a flag? | Equity plus debt exposure of such a holding is overstated by up to 3.9% | Totals on M4's screens; the live page counts these above value too | Show as stated and flag the holding | M4 screens (wiring condition) | Yes, except screens showing these totals |
| 2 | A gold bond in the look-through: "excluded by design" (as the live page) or reported as missing data? | A choice, not a correction | The wording of one exclusion line | Keep the live page's meaning: excluded by design | M4 screens | Yes, except that line |
| 3 | The live-page defects the look-through comparison found (KI-343 to KI-348), for example four equity schemes with "Commodities" in the name dropped from the equity look-through: fix now on the live page, or leave for the new app? | They affect the page analysts use now | Live-page figures | Have the live-page lane size each one, then set the order | Live page | Yes |
| 4 | KI-325: a quotation mark or bar across a well-formed bracket is read as written and can take an alias line's fund. Leave it, or make the fallback decline for any name with such marks? | The Moderator accepted it on record | Constructed names only; no official or fund-table name affected (0 of 116,476) | Leave it (the Moderator's default, pending the owner) | New app matching | Yes |
| 5 | A screenshot of the symbol beside the Moderator chat | The tools cannot see the screen | None on the product | Send one when convenient | Project organisation | Yes |
| 6 | Should any of the five merges of 2 Dec (PRs #87 to #91) be reviewed again by the new reviewer chats? | Their reviews were done by independent review agents the Moderator launched, both reviewer chats being over their size limit (the Moderator's default, pending the owner) | Assurance only | Say which, if any | All five | Yes |

## For information; no decision asked yet

- Tax on screen has five older issues to fix first (the first: a harvest saving can show as complete when one lot was
  not computed). Tax stays off screen until then and until the open tax questions are answered.
- The Screener-content guard has not been measured again against the real packs in its final form.
- Two existing behaviours around alias line 17 have not been ruled on.
- The PC sleeps after 5 minutes idle; work runs only while it is awake.
- Earlier open questions are not repeated here: see `docs/project-control/DECISION_LOG.md` section 2 and the rows of
  `docs/KNOWN_ISSUES.md` that name an owner question (for example KI-303, KI-322, KI-324).

## Answered

| Date | Question | The owner's words | Effect |
|---|---|---|---|
| 3 Dec 2026 | Start the waiting chats (2 Dec, question 1) | "Start all four" | CHAT-021, CHAT-022, CHAT-023 and CHAT-024 started |
| 3 Dec 2026 | The weekly usage ceiling until the 9 Dec reset | "Hold at 80%" | No new piece starts once weekly usage (all models) is 80% |
