# CR-0050: the Review Snapshot as the designed slide

- **Asked (the owner, 28 Dec 2026):** the Review Snapshot is the most important slide of the review and comes out as a written slide; it is to
  come out in the designed format always. With a rebalancing it carries the plan's changes; without one it speaks of the portfolio as a whole.
- **Status:** in review (W-277, branch `feat/deck-snapshot-design`, 28 Dec 2026).
- **Scope:** the PowerPoint deck of the new dashboard, slide C-07, and the slide picker's row of the slide that goes. No calculation, no
  other slide, no sheet and no change of the current dashboard.

## The slide

| Part | What it holds |
| --- | --- |
| Our view | one verdict in bold and one plain reason, across the top |
| What is working | four cards, each a large figure and what it means: the return since purchase against the same money in the benchmarks (or the gain on the money invested), the mix of asset classes, the mix of company sizes, and with a plan the share in funds the plan leaves alone with their return, otherwise the strongest thing the findings say is right |
| What needs attention | up to six rows, the most important first: a large figure with a caption, a headline, one or two sentences, and a tag: IN THE PLAN, what the plan does about it, or NEXT STEP |
| The strip at the foot | WHAT THE PLAN CHANGES, four measures before and after; or WHERE THE PORTFOLIO STANDS, the same measures once; and the next steps |
| The footnote | the dates, the sources and the coverage of the weighted figures, two lines at the most |

## What changes

| Where | Was | Now |
| --- | --- | --- |
| C-07 Review Snapshot, in every deck, Review Only and With Rebalancing | one text box of labelled lines (CR-0041) | the slide above, drawn in native shapes; fewer than six findings make taller rows, never filler |
| C-07:post Review Snapshot (Proposed), in a deck with a plan (CR-0047) | a second slide of lines, now and after the plan | gone from the deck and the picker: the plan's changes are on the one Review Snapshot |
| A holding whose asset class the base file does not name, on C-07 | the internal word "unknown" | "not classified" |

What does not change: every other slide, the workbook's figures, the screen but for the one row of the picker, the findings and their
sentences on Portfolio Observations, and the file `index.html`. The workbook's Audit Log names the deck's slides and digest, so that line moves.

## Where the figures come from

Each figure is one the deck already has: the overview, Equity Analytics, Debt Analytics, AMC Allocation, the Overlap Matrix, the findings'
own facts and the plan's result. None is worked out on the slide. A figure the data cannot give is left out: never a zero, never a guess.
The findings are the ones of Portfolio Observations, read by their kind (`app/src/commentary/kinds.ts`), never by their text.

The weighted return, Sharpe and downside capture are averages of the **equity mutual funds only**, by value, an approximation of the
portfolio's own ratios: each is labelled "weighted" and the footnote says how much
of the portfolio's value they cover at the least. They come through one
function, `weightedMeasures` in `app/src/views/snapshot-measures.ts`, which reads `views/weighted-analytics.ts`, the figures of
Portfolio Analytics (CR-0057). The return is the three-year average rolling return of MF Analysis,
labelled "3Y rolling return (weighted)" here and there; the trailing return is another figure, "3Y return (weighted)", and is not on this slide.
A weighted pair whose coverage before and after the plan differs by more than ten points of the portfolio is left out, as on the rebalancing slides.

## Decisions (the worker's, for the Moderator and the owner to overturn)

1. **One Snapshot (D376, the Moderator's).** The proposed Snapshot is folded in.
2. **When the plan's form is used.** The adviser's plan is on a slide of the deck, the deck is the family's, and the plan moves money. A plan
   that only retains, a client's deck and an adviser's deck take the form for the portfolio as a whole.
3. **IN THE PLAN is earned.** The tag stands only where the plan's result shows that the holding, house, sector or company of the row comes
   down. Where the plan lowers one house above the cap and raises another, the row keeps a next step. A finding on the number of holdings (too many funds, close pairs, one category, small holdings, two plans, several accounts) is
   answered by exits only, never by a holding made smaller; the money of the one that leaves may go into one that stays. An asset class outside its range is answered only where the plan's share of the
   class and the row's (which counts the hybrid funds) are one figure. Where another plan of the deck does otherwise with it, the next step is worded neutrally.
4. **What leads.** "Our view" and the first row are the finding that opens the Observations. It is an input of the slide
   (`DesignSources.lead`: a kind and its group); `snapshotLead` in `app/src/commentary/snapshot-design.ts` gives it for now, with
   `leadAt` of CR-0051 over the findings this slide has, and `snapshotOf` in `app/src/exports/pptx/screen-deck.ts` passes it. When both pieces are
   on one branch that line takes the item that opens the Observations. The words for active fees and for duplication are written and
   tested. A value below its cost is said before the lead, and a return behind the benchmarks right after it. The other rows follow the
   order of the Observations (`KINDS`). A point the plans leave open is named in the next steps; the strip never says to keep things
   as they are beside one. An asset class outside its range is closed with new money only up to 20% of the value (`NEW_MONEY_MOST`); beyond
   that the row asks for a shift within the portfolio in stages.
   The old line "Furthest behind their benchmarks" is gone from this slide: those funds, with their returns and their gaps, are in the table of laggards of Contributors and
   Laggards (C-24). The row "Funds that have not kept up" counts the funds behind on two or more periods, which is another measure.
5. **One row for a kind of finding, and for a fund.** Where the same funds are behind on two tests, the more specific row stays. The sentence on one company and the one on the same company through funds do not take two rows.
6. **The strip.** Four measures at the places and widths of the design, and the next steps at theirs. With a plan the measures it moves come
   first and those it leaves alone fill up to four. The order: funds, 3Y rolling return, Sharpe, downside capture, highest overlap, largest
   house, large cap share, value, debt yield, debt duration. Alpha and the Screener score are not on the strip.
   A weighted figure stands there only when it covers at least half of the value of the equity funds.
7. **Repeated figures.** This is the page of the whole review, so it repeats figures of the Observations on purpose; the rule that no figure
   stands on two commentary slides leaves it out.
8. **Without a transactions file** the first card gives the gain on the money invested, since there is no return since purchase to give.
9. **What is working is never praise for what a row faults.** The card on the mix always stands; when a class is outside its range it
   says so and no more. The cards on the debt are left out when one issuer is above its limit. A negative return is never a card, even ahead of the benchmark.
   A share is praise only from a least size (`LEAST_PRAISE`), for the owner to set: money in funds the plan takes nothing from, 50% of the
   portfolio; money in equity funds ahead of their benchmarks, 50% of the equity fund money; high grade, 50% of the credit. Below it the next
   true card stands there; at the end of the list the value of the portfolio, so that there are four.
10. **The number of objects.** The ceiling of C-07 in the deck checks goes from 7 to 56: cards, rows, tags and measures are native shapes with
   their own text, so each can be edited. A picture of the text was ruled out, and a table cannot hold the cards beside the rows.

## Tests

- `tests/acceptance/deck-snapshot.test.ts`: every synthetic book, Review Only and With Rebalancing, a client's and an adviser's deck, and
  twelve books of the spread. The checks are in `tests/helpers/snapshot-checks.ts` and work each figure out again from the engine's result, not
  from the slide's code. Each is shown failing: a wrong headline figure in every card and row, IN THE PLAN where the plan does not do it, a
  seventh row, an empty card, a wrong measure now or after the plan, "unknown", a dash.
- `tests/unit/commentary/snapshot-design.test.ts`: the return ahead of, level with and behind the benchmark, a value under its cost, and a rule for
  every finding that can need attention.
- `tests/acceptance/deck-acceptance.test.ts` reads the new slide with the others: its figures equal those of the slides that own them.

## The checks corrected after the first run

Four checks failed on the first run. The slide was right in each; what was wrong was the check.

- A count in words read "one" in "a cap of 20% for one house" and "funds of one house" as a number of houses: too strict. Those phrases, and
  "two or more periods", and the names ("360 ONE"), are now left out before the numbers are read.
- The company held through 14 funds was compared with the first finding of its kind, not with the row's: wrong. The check now takes the
  finding that has the row's own figure.
- A wrong number put into a sentence was not refused, because only the numbers the slide itself had registered were read: too weak. Every
  number that stands before funds, companies, houses, schemes, plans, accounts, holdings or "more" is now read.
- "Brings it to 10.00%" on the row of two fund houses was accepted, because only a lower number was asked for: too weak. It now has to equal
  the share after the plan, of one house, or of the sector.
