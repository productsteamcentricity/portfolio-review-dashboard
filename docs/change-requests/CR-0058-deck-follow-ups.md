# CR-0058: what the joined deck left open

- **Asked (the Moderator, 29 Dec 2026):** the follow-ups of [CR-0057](CR-0057-deck-owner-points.md): two figures the deck no longer prints go into
  the workbook; four places where two slides say the same thing in two ways, or say more than is true; and two checks that did not see enough.
- **Status:** in review (W-284, 29 Dec 2026).
- **Scope:** the deck and the workbook of the new dashboard, and its tests. No engine calculation changes: every figure already had its function. The
  current dashboard's `index.html` and its insights bundle are unchanged.

## Two figures, in the workbook

Lines c and d of CR-0057's list "now nowhere" are out of date with this record: both facts are in the workbook.

| Figure | Where | How |
| --- | --- | --- |
| The share of each fund house before and after the plan, and how many houses are above the cap | sheet Rebalancing Analytics, table "Fund houses, % of mutual funds", With Rebalancing only | the rows of the Fund Houses slide (`buildAmcVM`) for the review and for the holdings after the plan; the last column says whether a house is above the cap, and the row "Number of houses above the cap of 20% for one house" counts them |
| The ten largest stocks together, as a share of the equity | sheet Equity Analytics, row "The 10 largest companies together" | the engine's own figure (`top10`); with fewer companies the name says how many |

Rebalancing Analytics, because it is the one sheet that has everything before and after the plan and is written only with a plan that moves
money. The sheet Fund Houses is in a Review Only workbook too, which says nothing of a plan (AC-03).

The note of Equity Analytics on what it leaves out: before, "The ten largest companies together and the two largest sectors together (figures of the
observations, not shown on the screen) are not in this sheet."; now "The two largest sectors together (a figure of the observations, not shown on the screen)
are not in this sheet."

## The words of the deck

**One band for the return against the benchmarks.** The Portfolio Observations call a difference of up to 0.25% a year, either way, close to
the benchmarks. The Review Snapshot called any difference ahead or behind. It now reads the same band (`INDEX_OUTCOME`), on the same printed difference:

| Inside the band | Before | Now |
| --- | --- | --- |
| A little behind | a row under "Needs attention", "The return since purchase trails the benchmark" | no row |
| The first card of "What is working" | a little ahead: "Earned since purchase (XIRR), against X% for the same money in the benchmarks."; a little behind or level: the gain on the money invested | "Earned since purchase (XIRR), close to the X% for the same money in the benchmarks." |
| "Our view" | "The portfolio is ahead of its benchmarks since purchase", "it has earned less than its benchmarks since purchase", or "The portfolio trails its benchmarks since purchase" | "The portfolio is close to its benchmarks since purchase" |

A negative return is no success, as before: neither the card nor our view then speaks of the benchmarks.

**One company held one way** (as shares, through one fund, or as debt) that is **not** above its limit. The row prints from 2% of the
portfolio, so its words may not say "large", nor "the whole portfolio":

| Place | Before | Now |
| --- | --- | --- |
| Headline | "A large amount in one company" | "Exposure to one company" |
| "Our view" | "a large amount rests on one company" | "it is exposed to one company" |
| Its reason | "The result of one company can move the whole portfolio." | "The result of one company reaches the portfolio through this exposure." |

Above the limit the words stay, the stronger reason among them.

**One debt issuer above its limit.** The row and our view said one thing twice. The row keeps "Debt is held for safety, and one large name can undo
it."; the reason in our view: before, "One large name can undo the safety of the debt."; now "A default by that issuer would affect more of the debt than
the limit allows."

**What the plan does with the houses above the cap** was printed by the Portfolio Observations and, where the analyst also ticks the earlier
Portfolio Insights, by its "at a glance": both close on the same houses with the same function. Where the Observations of the deck have the
sentence, the glance ends after "... are each above the 20% cap for one house."; without the Observations it still says what the plan does.

## The checks

- **A name with a number in it** (`tests/parity/both-dashboards.ts`). Two texts with a number in both were compared by the number alone, so "360 ONE
  Liquid" passed as "360 ONE Flexicap". The words are now compared too. Not in a sentence (more than twelve words and a full stop): there
  the figures are compared and the wording is each page's own. What only writes a figure is no word: its unit, the mark of a partial figure,
  "to" for a dash.
- **The Snapshot against the Observations** (`stanceFaults` in `tests/helpers/snapshot-checks.ts`): ahead, close to or behind, wherever the Snapshot says
  it (our view, a card, a row), on every book that prints both, and failing on another word.
- **A return without a benchmark's return.** The check of the Snapshot's return took any figure printed on three other slides. It is now held to the
  portfolio's own return in the transactions; a return that no transactions give is a fault.

### What comparing the words uncovered

On ten runs of six parity books no other fund, house or figure was found. The three differences in names and labels:

| Where | Current page | New dashboard | |
| --- | --- | --- | --- |
| Workbook, base-file sheet, fund house | "360 ONE" | "360" | decided: the sheet has the label of the file (BD-19) |
| Workbook, AI Analyst, the note of the cap applied | "20%" | "20% of the mutual-fund book" | the sentences of the AI Analyst (BD-03) |
| Deck, tax classes, ELSS, long term after | "More than 12 months (3-yr lock-in)" | "More than 12 months; 3-year lock-in per instalment" | the wording; no entry names it, so the comparison of the book of real names reports it |

In sentences, which the rule leaves to each page, two more were read by eye:

- AI Analyst: which of two overlapping funds is "the weaker of the two" can be the other one. It rests on the composite score, and without a
  Screener pack the new dashboard has no fund score to put in it (BD-03).
- The drafted rationale of a sale has no closing "Reallocation suggested to ..." (D69 W7, BD-27; BD-30 for the other books).

## Decisions

The Moderator's to confirm, listed for the owner to overturn.

| No. | Decision |
| --- | --- |
| D425 | the fund houses before and after the plan are in Rebalancing Analytics, not in Fund Houses |
| D426 | inside the band the return is a card under "What is working" and no row: it is no fault to act on |
| D427 | "through this exposure", not "through this holding": the row not above its limit prints for two lines of one company |
| D428 | the sentence on the plan stays on the Portfolio Observations |
| D429 | in the parity check a sentence is compared by its figures only |

## Digests

Re-taken once, in Asia/Kolkata and UTC. Only workbooks moved, and of their sheets only Equity Analytics (the row of the largest companies and the
note): the two-families workbooks (two in each of three files), two in W-144b, 97 in W-153, and the 11 of the parity books. No deck of those books and no
view-model moved. The new table of Rebalancing Analytics is in none of them, for none has a plan that moves money.

## Not checked

- The words of a sentence of the two dashboards against each other (D429).
- The Snapshot compares the two returns also where the benchmark's covers part of the flows; the Observations then say nothing of it, and so
  there is nothing to hold the Snapshot's words against. As before this change.
- PowerPoint itself was not opened: the slides were looked at as LibreOffice draws them.
