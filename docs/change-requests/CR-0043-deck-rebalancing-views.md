# CR-0043: the client-ready deck of the new dashboard, the rebalancing views and the open layout follow-ups

- **Asked:** the rebalancing slides of a client deck laid out as the client layout has them, the current and the proposed slide of a pair
  alike, and the layout points the reviews of [CR-0035](CR-0035-client-ready-deck.md) to [CR-0042](CR-0042-deck-visual-fixes.md) left open.
- **Status:** in review (W-267, branch `feat/deck-rebalancing-views`, 27 Dec 2026).
- **Scope:** layout and words of the slides below, in the new dashboard's deck only. No calculation, no screen figure, no workbook
  figure and no current dashboard change. The new dashboard's screen changes in two sentences only: the disclaimer's word below, and the
  Current vs Sample warning about its slide ("shows NA", was "shows a dash").

## What changes

| Slide | Was | Now |
| --- | --- | --- |
| C-27, the plan | "Portfolio Rebalancing", 9 pt, a dash for an empty cell, a long footnote, a total on every page | "Portfolio Actions": one table sized to the slide, the holding sold whole tinted (`#FDE9D9`), "-" or "NA" for an empty cell, the total once, two footnote lines: what the tint is, "Tax and exit load: not assessed.", whose inputs the actions are. Several proposed funds of one holding stand one to a line, each beside its own amount however long its name |
| C-15 Equity Analytics (Proposed) | no insight line | the current slide's line, from the figures after the plan |
| C-16 Debt Analytics, both | a rating's colour was its rank on the slide | a rating has one colour, so the pair compares by colour |
| C-22 Performance Sheet | nothing marks a fund the plan sells | the drawing is there (`exited`, tint `#FBE5D6`, "Shaded: sold whole in the plan."); the deck passes it once CR-0041 has landed |
| C-22 Performance Sheet, C-23 Proposed Funds, tables | Value and ELSS funds inside "Diversified Funds"; no 2Y on Debt MF; the shares under "Other" | "Value Funds" and "ELSS Funds" have their own headings after the thematic funds, each with its category's benchmark; Debt MF has the 2Y returns on file of funds and benchmarks (NA where there is none, no column when no fund has one); "Shares"; a short table is not left alone on a slide. The screen and the workbook stay as they are: the workbook's Proposed Funds sheet keeps the engine's groups and an empty 2Y for a debt fund |
| C-17 Overlap matrix, both | two to four funds gave very tall rows, the header too | the header at most 40 pt, a fund's row at most 100 pt; the footnote counts the equity funds with a company list and the other holdings without one |
| C-18 MF equity overview | a few rows left half the column blank; "% of MF Book" and "Total MF Funds" were of the equity funds only | the rows grow and the chart's panel ends with the table; "Share of Equity Funds" and "Total Equity Funds" |
| C-12 IPS, C-26 Current vs Sample | equity and debt shares differ from the asset allocation slide without a word on why | with a hybrid fund in the book: "Hybrid funds are split here into their equity and debt parts, so the shares differ from the asset allocation slide." |
| C-26 | a dash for an unknown figure; "+0.00%" in green | "NA", with its note; no change has no sign and no colour; a change under 1% in bps |
| C-04 Market Update charts | the line ran through its figures; the figures of short bars sat on the axis; one figure touched the next bar | a figure stands above a peak, under a dip and to the outer side of a slope; a short segment's stands past its bar; the columns are wider |
| C-20, C-25 | second and later KPI cards without a left line | every card has its four lines |
| C-25 | "PMS default = 150 bps" beside PMS lines shown as NA | the assumed fee is said of a PMS or AIF in the reference data; the others have no expense ratio in the data |
| C-25 beside C-12 | the weighted cost at two decimals on one, whole on the other | whole bps on both; the parts of the total keep two decimals |
| C-28 Rebalancing Holding Sheet | 7 pt, the last slide half blank | sized to its slides, the rows spread evenly; the tints named in the footnote; a change under 1% in bps |
| C-29 Rebalancing Impact | tables running on in a second column, the added-up line among the largest | one slide each for equity and debt, three tables from top to foot, the lines that are no single name last; a change under 1% in bps; "Each column normalises to 100.00%" gives way to what the shares are of and what the lines of a shortened table add to |
| Every slide | "Investements", "Small cap Fund" | "Investments", "Small Cap Fund" |
| C-48, C-49 (KI-582) | shares at one decimal beside slides at two | two decimals, from the unrounded value; the screen and the workbook keep the engine's text |
| C-05 Disclaimer | "Data and information used in this post" | "Data and information used in this presentation" |
| C-08, C-16 rings | with very many small parts the labels ran out of room | half of the small parts stand on each side of the ring |

## Decided

- C-27 is one table of eight columns, not the client deck's table with a commentary box beside it: each holding keeps its own proposed
  funds and its own rationale. A rationale too long for a slide of its own is cut at a word; the workbook has it whole.
- The proposed overlap matrix carries no advice to consolidate, as before.

## Open

- The proposed Review Snapshot, the wiring of C-22's tint and the AI Analyst's draft (C-40) beside an adviser's plan wait for CR-0041.
- C-19: a benchmark row says "Benchmark" without its category; the rows stand in the order of the categories.
- One money unit per deck on C-25, C-46 and C-47 (a small book prints Crore there): the view-model gives rounded Crore text, so the unit
  is set where the figure is made, after CR-0041.

## Tests

`tests/exports/pptx/deck-rebalancing-views.test.ts`, `tests/unit/ui/s6-rebalancing-after.test.ts` (C-27), `tests/unit/ui/w191-print-more.test.ts` (C-23 and its sheet), and the tests of the slides named.
The pinned decks move for these reasons alone.
