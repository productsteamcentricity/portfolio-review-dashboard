# CR-0057: the owner's points on the client deck, joined into one deck

- **Asked (the owner, 28 Dec 2026):** the Review Snapshot, the Portfolio Observations, the rebalancing pages and the cost page of the client deck
  are to be client-ready, and to read as one deck: no slide says something another slide, or the plan, does not bear out.
- **Status:** in review (W-283, 28 Dec 2026).
- **Scope:** the PowerPoint deck of the new dashboard, and the screen and workbook lines the records below name. No engine calculation changes,
  no fetched data, and the current dashboard's `index.html` is unchanged.

## What is joined

| Record | What it brings |
| --- | --- |
| [CR-0050](CR-0050-review-snapshot-design.md) | the Review Snapshot as the designed slide, in every deck |
| [CR-0051](CR-0051-deck-observations-argument.md) | the Portfolio Observations as one argument, with the combined insights |
| [CR-0052](CR-0052-rebalancing-analytics.md) | Portfolio Analytics before and after the plan, Rebalance and Why, and their workbook sheet |
| [CR-0054](CR-0054-debt-analytics-chart.md) | Debt Analytics: the credit ratings as a doughnut with its legend, and one colour for each credit category |
| [CR-0055](CR-0055-cost-one-slide.md) | Cost Efficiency on one slide |

This record holds only what makes them one deck.

## How they are joined

| Point | Rule | Where |
| --- | --- | --- |
| One lead | the finding that opens the Portfolio Observations opens "Our view" and the rows of the Review Snapshot. It is chosen once, by `leadAt`, among the items the slide prints: a finding the analyst unticks opens neither slide. Where no finding leads, it is the first that needs attention. A company found twice, by its limit and as shares the funds hold too, is one row: the one of the finding that leads | `openingOf` in `app/src/commentary/page1.ts`; `Lead` and `leadOf` in `kinds.ts` |
| The words of the lead | fees and duplication: the sentences of CR-0050. A breach of a limit, or crowding: the words of its own row, and it always has one. An equity-led portfolio with little or no debt behind it: a sentence of its own (below). A neutral overall view is no point to act on: our view then takes the first row | `ofLead` in `snapshot-design.ts` |
| One weighted figure | the Review Snapshot averages nothing: its figures are those of Portfolio Analytics, now and after the plan | `app/src/views/snapshot-measures.ts`, an adapter over `weighted-analytics.ts` |
| One name a figure | "3Y rolling return (weighted)" is the average rolling return, "3Y return (weighted)" the trailing one, and neither stands for the other; "3Y Sharpe ratio (weighted)" on both slides, because the risk table's ratios are of the three years to its date | `RETURN_LABEL`, `SHARPE_LABEL` in `weighted-analytics.ts` |
| One limit for a comparison | two weighted figures are compared only where the parts of the value they cover differ by no more than ten points | `COVERAGE_GAP`, `comparable` in `weighted-analytics.ts` |
| A figure left out has its reason | a weighted figure that covers under half of the value of the equity mutual funds, or uneven parts of the value before and after the plan, is not on the Review Snapshot, and the footnote says so | `leftOutOf` in `snapshot-design.ts` |
| No share of a zero total | where the total of the deck's scope (the family, a client or an adviser) is zero by the rule of every total (W-153) or below zero, the Review Snapshot has no weighted figure, and its footnote gives that one reason | the renderer of C-07 in `screen-deck.ts` |
| Review Only says nothing of a plan (AC-03) | the observation on what the adviser's plan does (CR-0051) is read With Rebalancing only: a plan kept in the review leaves the Review Only screen, deck and workbook as they are without one | `cioExtrasOf` in `ui/store.ts` |
| A holding of no class | a portfolio service bought from the list is "Not classified" in Portfolio Analytics, Rebalance and Why and the Rebalancing Analytics sheet, as on every slide of the plan (CR-0049); on the Review Snapshot "not classified" | `views/weighted-analytics.ts`, `xlsx/sheets/rebalancing-analytics.ts` |

The sentence added to "Our view": "little or no debt is held directly to absorb a decline in its equity", with the reason "Without a sufficient debt
reserve, equity may have to be sold after a decline." It is used where the debt held is less than what a 10% decline in equity prices would
take off the portfolio, the condition of the overall view of the Portfolio Observations. "Directly", because the debt inside hybrid funds is not in that count. The
Observations keep "held in debt" beside the amount: it is the value of the asset class Debt, debt mutual funds included, and "held directly" names the
bonds on the debt slides.

Two rows of the Review Snapshot never printed, because a word of their fixed text is one the deck refuses. Their words are now:

| Row | Before | Now |
| --- | --- | --- |
| One debt issuer above its limit (CIO-F1) | "Debt is held for safety, so no one name should be able to harm it." | "Debt is held for safety, and one large name can undo it."; the reason in "Our view": "One large name can undo the safety of the debt." |
| More funds than separate ideas (CIO-A1) | "Another equity fund would mostly buy the same shares again, for one more fee." | "Another equity fund would mostly add the same shares again, for one more fee." |

The row on one company (CIO-B1) no longer speaks of several holdings where the company is held one way: as shares, through one fund, or as debt; or
in one line only (a hybrid fund with its shares and its debt).

| Held one way | Words |
| --- | --- |
| Above the limit for one stock | "One company above its limit"; in "Our view" "too much of it rests on one company", as before |
| Not above it | "A large amount in one company", without "No single line of the holdings shows the full amount."; in "Our view" "a large amount rests on one company" |
| The reason, for both | "The result of one company can move the whole portfolio." |

"Our view", and the headline of the row on the return, name the basis where they compare the portfolio with its benchmarks, as every other sentence of
the deck does. The comparison is the XIRR since purchase, and nothing else:

| Before | Now |
| --- | --- |
| "The portfolio is ahead of its benchmarks, but ..." | "The portfolio is ahead of its benchmarks since purchase, but ..." |
| "The portfolio is ahead of its benchmarks, and no part of it calls for a change." | "The portfolio is ahead of its benchmarks since purchase, and no part of it calls for a change." |
| "The portfolio trails its benchmarks, and ..." | "The portfolio trails its benchmarks since purchase, and ..." |
| "The return trails the benchmark" (headline of a row) | "The return since purchase trails the benchmark" |

## What changes in the files

Against the decks before these records: the slides C-07, C-16, C-27, C-44, C-47 and the chart of C-48; new C-54 and C-55; C-46 and the
second Review Snapshot (after the plan) are gone. In the workbook: Portfolio Observations, Read Me and Controls, Audit Log, the new Rebalancing
Analytics, and **Fund Quality and Risk**, where the column on the deck reads "No" in place of "Yes", because C-46 is withdrawn (CR-0052).
A book in which no holding has a known or assumed fee has no C-47 any more (CR-0055).

## What the client deck no longer prints

Read on built decks and workbooks of two synthetic books with a plan, before and after this change, with the default slides and with every slide ticked:
every figure of the old decks was looked for in the new ones. "Workbook" names the sheet that has the fact.

**Printed before in a deck as it opens, and now in the workbook only**

| | No longer on a slide | What the slide has instead | Workbook |
| --- | --- | --- | --- |
| a | Portfolio Actions, for each holding sold: the share of the holding sold, the words Exit and Partial Rebalance, the full rationale | the owner's six columns (CR-0052): the amount, beside the amount held for a part sold; the shading and its note for a holding sold whole; a short reason | Portfolio Rebalancing |
| b | Portfolio Actions, for a holding added to: the word Top-Up, the amount held beside it, the share it adds | "Add to existing fund", the fund and the amount added; the amount held is in the list of holdings | Portfolio Rebalancing (the word and the share) |

**Printed before in a deck as it opens, and now nowhere: on no slide and in no sheet**

| | No longer printed | What is left |
| --- | --- | --- |
| c | After the plan: the share of each large fund house, and how many houses are above the cap now and after it | the Snapshot has the share of the largest house before and after the plan, and names the houses above the cap now; Portfolio Observations says what the plan does to them. The shares now are in sheet Fund Houses |
| d | The ten largest stocks together, as one share of the equity | the shares of the 20 largest, one by one, on Equity Analytics. Sheet Equity Analytics says that it leaves this figure out |

**Printed before only where the analyst had ticked the slide**

| | No longer on a slide | What is left on slides | Workbook |
| --- | --- | --- | --- |
| e | Fund Quality and Risk, withdrawn by the owner (CR-0052). For an index fund or ETF: the index it follows and its gap to it. For each equity fund: how it reads against its peers, and its gap to its benchmark over one and three years. The chart of risk against return. The value of the funds behind their peers, with their names | the alpha and the volatility of each fund (Mutual Fund Analysis, its own basis), and the returns of each fund and of the benchmarks (Performance), from which a gap can be worked out | Fund Quality and Risk (no chart: its figures) |
| f | Cost Efficiency, one slide now (CR-0055). For each holding: the plan held, the fee a year, the ratio of the Direct plan and the cost above Direct | the five largest fees and the total above Direct; the ratio of each fund on Portfolio Cost Analysis | Cost Efficiency |

Lines c and d are in the workbook since [CR-0058](CR-0058-deck-follow-ups.md), which also changes some words of the rows below their limit.

## Decisions

The Moderator's, listed for the owner to overturn.

| No. | Decision |
| --- | --- |
| D392 | the coverage of a weighted figure is measured against the value of the equity mutual funds; under half of it, the figure is left out with its reason |
| D393 | one name for the Sharpe ratio on every slide: "3Y Sharpe ratio (weighted)" |
| D394 | the code between the pieces is written in the join, not in the pieces |
| D405 | Cost Efficiency is one slide, with a limit of 13 objects of its own in the deck's checks (CR-0055) |
| D408 | one sentence on the plan that Portfolio Observations and Portfolio Insights both print is on the current decks too: it stays out of this change and is on the follow-up list |
| D410 | the words of the two rows above, "held directly", and the total of the scope in the footnote |
| D421 | "since purchase" stays in our view where it takes a second line: the slide's own two-line form, no type smaller |
| D422 | the gap to the benchmarks is the difference of the two printed returns on the Snapshot too, as on Portfolio Observations |

## Checks

- `tests/acceptance/deck-join.test.ts`, over the synthetic books, Review Only and With Rebalancing, each shown failing on a changed text: our view
  against the first paragraph of the Observations, also with that paragraph unticked; the Sharpe ratio of the strip against the tiles of
  Portfolio Analytics; every sentence that advises or claims, on all these slides, against the plan and the figures of its deck; a figure
  left out named with its reason.
- `tests/acceptance/deck-lead.test.ts`: each group of leads on a synthetic book of its own, the opening paragraph and our view together, and
  failing on the words of another group. Two books whose lead is one company above its limit and one whose lead is one debt issuer above its
  limit; a lead of a breach, the crowding or the equity exposure without a row of its own is a fault.
- `tests/unit/snapshot-measures.test.ts`: the adapter by hand, before and after a plan, and failing on the trailing return in place of the
  rolling one.
- `tests/unit/commentary/snapshot-design.test.ts`: the lead by its group, the sentence of each group, the footnote's reasons; no fixed word of
  a row is one a client is not to read, and every finding, alone, has its row; a plan on a total of zero.
- `tests/acceptance/deck-rebalancing-analytics.test.ts`: for a plan that only retains, the picker says why C-54 before and after the plan
  and C-55 are absent.
