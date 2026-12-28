# CR-0052: the portfolio before and after the plan, in the client-ready deck of the new dashboard

- **Asked:** the owner, 28 Dec 2026: in the Rebalancing section he also wants to see, as final outputs, the analytics of the portfolio before the
  plan, the plan as one table, the same analytics after the plan, and why the plan is made. On the same day he decided that Fund Quality and Risk
  is withdrawn.
- **Status:** in review (W-280, branch `feat/deck-rebalancing-analytics`, 28 Dec 2026).
- **Scope:** the PowerPoint deck and the Excel workbook of the new dashboard. No calculation of the engine changes; nothing on the current dashboard
  changes; the screens change in the deck's picker only.

## What changes

| Slide or sheet | Was | Now |
| --- | --- | --- |
| C-54 Portfolio Analytics, new; no plan in the deck | none | in Portfolio Holdings and Analytics, on by default: tiles (mutual funds held; weighted score, with a Screener pack only; weighted three-year return, Sharpe ratio and alpha; equity overlap with the Nifty 500), the categories with their weighted analytics, every fund with its share, and up to three paragraphs on where the drag sits, where the portfolio works and where the funds of one category differ |
| C-54:pre Pre-Rebalancing Portfolio Analytics, new; a plan that moves money | none | first in Rebalancing Opportunities, on by default: the same slide, with the holdings the plan sells whole and those it reduces shaded |
| C-27 Portfolio Actions | eight columns, the long rationale among them | six: client, instrument, amount, a short reason, proposed funds, amount and share. The reason is the adviser's own where he typed a short one (at most 48 characters), else three to five words by rule from the figures of the two analytics slides. New money stands under the proposed funds. The long rationale is in the workbook, and the footnote says so |
| C-54:post Post-Rebalancing Portfolio Analytics, new | none | the same slide for the portfolio after the plan: each tile carries the figure before it, and a weighted one what it covers on both sides; new additions, top-ups and reduced holdings are shaded apart, with the legend in the heading; paragraphs on the breadth, the weighted figures and the risk measures with the share of equity |
| C-55 Rebalance and Why, new | none | the composition before and after the plan by class and category (funds, value, share, change of each) and up to four paragraphs: the kind of change, the number of funds and their overlap, which weak category is left or reduced, what stays and that tax and exit load are not assessed |
| C-46 Fund Quality and Risk | a slide the analyst could tick | withdrawn on the owner's decision of 28 Dec 2026: in no deck and not in the picker. Its page on the screen and its sheet stay, without the tick "In the deck"; the sheet, its read-me line and the Audit Log say that it has no slide. C-47, C-48 and C-49 are not touched |
| Workbook, sheet "Rebalancing Analytics", new; With Rebalancing with a plan that moves money | none | the category table before and after, what each figure of it covers, the change of each line, and every fund, with the figures of the slides as numbers |

## What each figure is

- **Weighted:** the sum of market value times figure over the sum of market value, over the holdings that have the figure. A holding without it is
  left out, never counted as zero; a line in which none has it prints "-". Each tile says what share of the value it covers, before and after the
  plan; a cell that rests on a part of its line's value carries "*", and the workbook gives the coverage of every line.
- **1Y, 3Y, 5Y:** the trailing returns of the Performance tables, each holding at its own plan, mutual funds of every asset class. An average of the
  funds held today, not the return the investor earned.
- **Beta, SD, Alpha, Sortino, Sharpe, Down Cap., 3Y Roll:** the three-year risk record that Mutual Fund Analysis reads, equity mutual funds of five
  years or more. **A weighted average of ratios is an approximation** of the portfolio's own ratio: it leaves out what the funds' different paths take
  off the risk, so the volatility reads rather high and the Sharpe and Sortino ratios rather low. Beta, alpha and down capture
  are measured against the index of the fund's category (Nifty 100, Midcap 150 or Smallcap 250; Nifty 500 for the others), so an average mixes benchmarks;
  a note on the slide and in the sheet says so. The headings say "weighted" and the footnote "approximation".
- **Two three-year returns:** "3Y return (weighted)" is the trailing one; "3Y rolling return (weighted)", in the narrow column "3Y Roll", is the average of
  the three-year returns a year over the daily windows ending in the two years to the date of the ratios. The Review Snapshot uses the same two names.
- **Score:** the MF Screener's, only from a pack the analyst uploads (D-026); without one there is no tile and no column, and no slide speaks of a score
  or of the Screener (AC-16's rule, which stands); the workbook's Read Me says "MF Screener: Not loaded."
- **After the plan:** the same record of the funds then held, at the same prices: a past record, not a forecast, as the slide says.
- **A total at or below zero:** no share and no weighted figure exists. Values that cancel are zero by the engine's own rule (`moneyTotal`), never what
  floating point leaves of them; the slides and the sheet are left out and the deck picker gives the review's own reason. A line of the table worth
  zero or less keeps its amount and share and has no weighted figure. Holdings below zero carry no weight in a line above zero;
  a fund below zero is outside the fund book, as elsewhere in the review, and stands on the line of its product.
- **Funds:** mutual fund schemes, each once whatever its folios, clients or plans.

## A worked example

Made-up figures, in lakh; the test "the worked example of the record" replays it.

| Holding | Before | After | 3Y | Alpha | SD |
| --- | ---: | ---: | ---: | ---: | ---: |
| Equity fund A | 30 | 42 | 12 | 2 | 14 |
| Equity fund B, sold | 20 | 0 | 9 | -1 | 13 |
| Equity fund C | 10 | 18 | 10 | 0.5 | 15 |
| Equity fund D, no ratio on file | 15 | 15 | 11 | none | none |
| Debt fund | 15 | 15 | 7 | none | none |
| Strategy (PMS) | 10 | 10 | none | none | none |

- **3Y return (weighted), before:** (30 x 12 + 20 x 9 + 10 x 10 + 15 x 11 + 15 x 7) / 90 = 910 / 90 = 10.11%, over 90% of the value.
  **After:** (42 x 12 + 18 x 10 + 15 x 11 + 15 x 7) / 90 = 954 / 90 = 10.60%, over 90%.
- **Alpha (weighted), before:** (30 x 2 - 20 x 1 + 10 x 0.5) / 60 = 45 / 60 = 0.75%, over 60%. **After:** (42 x 2 + 18 x 0.5) / 60 = 93 / 60 = 1.55%, over 60%.
- **SD (weighted), before:** (420 + 260 + 150) / 60 = 13.83%. **After:** (588 + 270) / 60 = 14.30%. An approximation: no correlation between the funds is taken in.

## What the sentences may say

A weighted average of the funds' figures is not the portfolio's own figure: it moves with the mix as well as with the funds. So a sentence says that a
weighted figure is higher or lower, never that the record or the risk of the portfolio is better or worse. The limits below are named constants in
`app/src/commentary/rebalancing-analytics.ts` and `short-reasons.ts`; the owner may change any of them.

| Constant | Value | What it decides |
| --- | --- | --- |
| `COVERAGE_GAP` | 10% of the value | two weighted figures whose coverage differs by more are not compared; the slide names them and says why |
| `MATERIAL_SHIFT` | 1% of the portfolio | a class or category that moves by this much is a change of allocation; "consolidation" also needs fewer funds. Every category is tested, debt and hybrid too; when a holding has no category the sentence says "no equity category" |
| `MATERIAL_CUT` | a quarter of its share | a weak category (weighted alpha at or under -`ALPHA_LEAST`) is "reduced" from here on; its alpha after the plan is quoted whether it is better or worse, or the line says why it is not |
| `SHARPE_GAP` | 0.25 | funds of one category this far apart "have different records"; funds of two categories are never compared |
| `ALPHA_LEAST` | 0.50% a year (proposed; the engine has no such limit) | a weighted alpha nearer to zero is not called a drag, a gain or a weak record |
| `JUDGED_LEAST` | half of the category's value | under it nothing is said of the category's alpha; above it the sentence gives the part that is known |
| `STRONGER_SHARPE` | 0.10 (proposed) | the least gap in the three-year Sharpe ratio for "Stronger fund"; its alpha must not be lower |
| `SMALL_HOLDING_PCT` | 1% of the portfolio | a sale under it may read "Consolidate small holding" |
| `SHORT_REASON_MAX` | 48 characters | a typed reason up to this length stands in the table as typed |

The slides before and after the plan have one arrangement and as many slides: one for up to about 16 funds, two for up to 30. The two-line footnote
says what a weighted figure is, that `*` rests on a part of the value and that alpha, beta and down capture mix benchmarks; the definitions in full are
in the sheet. A switch between two plans of one scheme (Regular to Direct) is no change of fund: it has no tint, the footnote says so, and its short
reason is "Switch to the Direct plan". A Direct plan has no score, and the footnote says that too.

A plan that raises the share of equity says so beside the averages of the risk measures. The overlap between the funds is quoted on both sides, and also when it rises.

## Columns and figures left out, and the data they need

| Left out | Why | Data request |
| --- | --- | --- |
| Up-market capture ("Up Cap. %") | in no block of the reference data; the table has the down-market capture alone | the three-year up-market capture ratio of every fund, from the source of the down-market capture |
| Beta, SD, Alpha, Sortino, Sharpe, Down Cap. and 3Y Roll of hybrid funds | the risk table holds equity categories only: a dash, never a zero | the risk table of the hybrid categories, each fund against its category's index |
| The same seven columns of debt funds | as above | the risk table of the debt categories, each fund against its category's index |
| Returns and ratios of PMS, AIF and direct shares | other sources, dates and methods than the funds' trailing returns, so not averaged with them | none now |
| Score, without a loaded MF Screener file | the score is the file's own and is never kept in the page; the column and the tile are absent, and no slide has the word (AC-16) | none: the analyst loads the file |
| Rank in category | not in the four slides; AI Analyst Rebalancing prints it | none |
| Overlap with the index's own list of companies | the index is read through the holdings of its largest index fund, and the footnote says so | the constituents and weights of the Nifty 500 |
| Tax and exit load | not estimated in a plan; to be confirmed before an order | none |

## What does not change

Every other slide (C-47 to C-49 as CR-0048 draws them), sheet and screen, the current dashboard, `index.html`, the reference data and the insights bundle.

## Decided

- PMS, AIF, shares and bonds have a value and a share, and no weighted figure: their returns come from other sources and by other methods.
- The change of a share is written as the deck writes every difference ("+2.50%", under one percent in bps), and is the difference of the two printed shares.
- An index fund or ETF is not judged by its alpha: its category is left out of the paragraphs on what drags and what works.
- The short reason stands on tan with bold black text, as the owner decided for this column (D-031).
- No tax or exit load is estimated: the slide says that both are to be confirmed before an order is placed.
- Money released and placed in no fund is no holding: the figures after the plan leave it out and the footnote names the amount.
- A plan that only retains prints Portfolio Analytics without a plan.
- The four slides are in a deck of the family scope only, as the plan is.
- The category table before and after on the screen's section 6 is a later piece: the screen has no table of these columns yet.
- New slides stand in `client-plan.ts` `DECK_ONLY` (`drawn`), and the sheet's name in its own file: the catalogue, the list of renderers and the sheet names are
  carried in the current dashboard's insights bundle, which must stay as it is.

## Tests

`tests/unit/w280-weighted-analytics.test.ts` (the averages, coverage and counts by hand, the sentences with their conditions, the short reasons, the lines of the tables),
`tests/exports/pptx/c54-fund-paging.test.ts` (30 and 100 funds with short, long and unbroken names: every fund once, the slide pages and never throws; the fifteen columns with a score),
`tests/acceptance/deck-rebalancing-analytics.test.ts` (each synthetic book with and without a plan: every cell and tile is the view-model's, the figures before the plan are one set on
every slide with a seeded fault for each comparison, the sheet has the slides' figures, totals add up, the tints are the plan's, the layout), and the checks of the whole decks
(`deck-acceptance`, `deck-client-ready`, `deck-commentary`, `deck-plan-advice`).
