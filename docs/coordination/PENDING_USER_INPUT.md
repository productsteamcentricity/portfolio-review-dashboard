# Pending owner input

Collected during the window of 2 Dec 2026 by the Moderator; brought up to date 3 Dec 2026. A question is open until the
owner answers it. A default is **the Moderator's default, pending the owner**: it is not the owner's ruling, and silence
is not approval. Nothing here changes the preview as it stands.

## Open

| # | Question | Why it is essential | Impact on the dashboard | Recommendation (the Moderator's) | Affected module | Can other work go on? |
|---|---|---|---|---|---|---|
| 3 | The live-page defects the look-through comparison found (KI-343 to KI-348), for example four equity schemes with "Commodities" in the name dropped from the equity look-through: fix now on the live page, or leave for the new app? | They affect the page analysts use now | Live-page figures | Have the live-page lane size each one, then set the order | Live page | Yes |
| 4 | KI-325: a quotation mark or bar across a well-formed bracket is read as written and can take an alias line's fund. Leave it, or make the fallback decline for any name with such marks? | The Moderator accepted it on record | Constructed names only; no official or fund-table name affected (0 of 116,476) | Leave it (the Moderator's default, pending the owner) | New app matching | Yes |
| 5 | A screenshot of the symbol beside the Moderator chat | The tools cannot see the screen | None on the product | Send one when convenient | Project organisation | Yes |
| 6 | Should any of the five merges of 2 Dec (PRs #87 to #91) be reviewed again by the new reviewer chats? | Their reviews were done by independent review agents the Moderator launched, both reviewer chats being over their size limit (the Moderator's default, pending the owner) | Assurance only | Say which, if any | All five | Yes |

| 7 | Arbitrage funds: is the floor at 0 for every arbitrage fund (the words named eight), and where does the floored amount go (today off debt and cash)? Where does a positive figure come from each month for a fund with no futures legs? | The words named eight funds | Allocation shares of 12 funds on the October 2026 data | The floor for all, the amount off debt and cash (the Moderator's default, awaiting the owner) | Look-through | Yes |
| 8 | Overlap: the five colour bands, the 99.5% line, the start state, gross or net holdings for hybrid and arbitrage funds, the 200-row cap on the pairs list | No document gives them | The overlap screen | As built and marked as defaults (awaiting the owner) | Section 4 | Yes |
| 9 | The 20% fund-house limit: tested on the exact share or on the figure printed to two decimals | 20.004% prints 20.00% and counts as above | Section 2 | The exact share (a default awaiting the owner) | Section 2 | Yes |
| 10 | Catch-all sector lines ("Others", sector not given): may they rank among the largest sectors; gross or net of hedges for concentration figures; does a short position count | A sentence could call a portfolio "a 2-sector portfolio" | Observation figures and the "Top three sectors" line | Never ranked; gross base named (defaults awaiting the owner) | Sections 3 and 4 | Yes |
| 11 | Tax, NE-LT-1: a lot with a loss on one figure, a loss on both, or equal taxes; keep the year's-total figure beside the per-lot figure | The owner's ruling "Dashboard picks the lower" does not say what the lower is for these cases | Old-law sales 2004 to 2014 | Not computed until answered | Tax | Yes |
| 12 | Tax, mergers: the analyst says case by case; always a merger; always a switch. Which cost for a same-day chain of switches | The export looks the same for a merger and a switch | Capital-gains statement | Not computed until the analyst answers (a default awaiting the owner) | Tax | Yes |
| 13 | Tax 8: the rule for equity bought before 1 Feb 2018, and the source of the 31 Jan 2018 prices | The owner said "Build it: I will send the rule" | Tax | Wait for the rule | Tax | Yes |
| 14 | Drawdown: a gilt index fund that is not target maturity, and a gilt ETF (Gilt or Composite); a portfolio of only the bullion index series (blend figure or nothing); the bullion series on a different basis (with or without a note); a class missing one series | Not covered by the rulings | Drawdown slide | As built and marked | Section 4 | Yes |
| 15 | Classifier: the Multi Cap benchmark; benchmarks for bonds, fixed deposits, REITs and InvITs, unlisted shares, gold bonds and P2P; PMS and AIF category benchmarks; the label and class of market-linked debentures; liquidity of fixed deposits and SIFs; which asset class may be filled in when the base file gives none | None documented | The overview notice and benchmark lines | Wait for the owner | Classification | Yes |
| 16 | Observations: fewer than 6 on a slide; what makes an input stale and after how many days; three rule-bank sentences that read like advice; a withheld observation's threat pointer; what the overlap rule's fund weight is the weight of; whether tiny lines count in "tail under 1%" | The rule bank is silent | Section 3 | Wait for the owner | Observations | Yes |
| 17 | Deck: the disclaimer wording (Q-07); the cover artwork; the logo below the footnote line; what a single-section download carries; the closing slide | Without the wording only a marked preview deck can be built | Decks | Wait for the owner | Decks | Yes |
| 18 | Validation: message wording (six); if the two blocking checks cannot run, may a review go ahead with them listed as not run; F2 and F5 | No source | Validation panel | Wait for the owner | Validation | Yes |
| 19 | The Excel library (SheetJS 0.20.2): the vendor publishes no checksum; accept what was verified (KI-363) or have IT confirm the file | The card promised a published checksum | Preview page | Accept, with the follow-ups | New app | Yes |
| 20 | Dates the Moderator asked for: the tax questions by 7 Dec, acceptance of test build 1 by 8 Dec, the drawdown index choices by 9 Dec, a real Screener pack by 10 Dec, the release decision (D-024) by 20 Dec | The two-week plan | The 17 Dec core | Answer by the date | All | Yes |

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
| 3 Dec 2026 | Hybrid funds whose equity and debt exceed 100% (question 1 of 2 Dec) | first "Check if the cash position shows negative, if yes then subtract it from equities ..."; later "Yes, keep them", "Reduce debt/cash", "Show gross and net" | Replaced by the third round: the vendor's negative rows are kept; all 239 records add up to 100 (PR #95) |
| 3 Dec 2026 | A gold bond in the look-through (question 2 of 2 Dec) | "Excluded by design" | PR #94 |
