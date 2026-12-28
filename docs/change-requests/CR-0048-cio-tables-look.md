# CR-0048: the client-ready deck of the new dashboard, the look of the four additional tables

- **Asked:** [CR-0045](CR-0045-deck-acceptance.md) found the slides Fund Quality and Risk (C-46), Cost Efficiency (C-47), Debt Portfolio
  (C-48) and PMS and AIF (C-49) not fit for a client: charts drawn from shapes, names printed over each other, half-empty last pages, and
  values in Crore beside fees in lakh. [CR-0047](CR-0047-deck-followups.md) turned them off by default until they are drawn again.
- **Status:** in review (W-273, branch `feat/deck-cio-tables-rebuild`, 28 Dec 2026).
- **Scope:** the look of these four slides of the new dashboard's deck. No calculation, sentence, name, count or order of rows changes; the
  screen, the workbook and the current dashboard stay as they are. The four slides stay off by default.

## What changes

| Slide | Was | Now |
| --- | --- | --- |
| all four | a chart of rectangles, ellipses, lines and text boxes | one native chart with its data in a sheet, in a panel whose title names the chart and its unit; a loss in red |
| all four | sentences at 9 pt; tables at 9 pt, ending where the rows end | sentences at 12 to 14 pt; tables sized to the page in the deck's one table style |
| all four | the tables run on from page to page, the last page with what was left | the arrangement of the tables, in their order, with the fewest pages of which none is blank in its lower part |
| C-46, risk and return chart | the names of the funds beside the points, over each other | the points are numbered in the order of the funds in the chart, and a small table beside the chart names each number |
| C-46 of a book with fewer than three funds to plot | no chart, an empty lower half | the total row's value and share as a strip, and the funds' shares of the portfolio as a chart: figures the table prints |
| C-47 | the values in the deck's unit, the fees in rupees, the chart in rupees or lakh | everything in ₹ Lakh, the unit named in the headers and in the chart's title |

## Decided

- **Numbers and a key, not names:** names fit a chart of a few funds only. A number is short enough to stand clear of every point and every
  other number, the same device serves every book, and the names stay in a table an analyst can edit. The sheet behind the chart names each
  point too.
- **C-47 in ₹ Lakh whatever the deck's unit** (the Moderator, D356, on the owner's brief): a yearly fee in Crore prints as 0.01 or 0.00. An
  amount of C-47 is the unrounded figure in Lakh at the deck formatter's two decimals. The acceptance test compares a holding's value on
  C-47 with the other slides as the same amount across the two units, and reads the slide's fees in Lakh.
- **A page is filled to 72% or more** where the book has the lines for it: the acceptance reports a page from 30% blank. Each page of a table
  over several slides takes its own row height. Some small books still leave C-46 about half blank, because
  there is no more to print: a book with one equity fund and no risk and return chart is one case, not the only one (corrected on
  28 Dec 2026: the review found six more small books of the synthetic spread).
- **The reasons under a table** ("Not read: ...") stand under every page that prints one of their marks and under the table's last page.
- The stage-3 pages C-50 to C-53 keep the renderer of `C-46-cio-reading.ts` and do not change.

## The code

`C-46-cio-tables.ts` lays the four slides out with the deck's own helpers (`fit.ts`, `client-table.ts`, `native-objects.ts`).
`native-objects.ts` gains the one chart it lacked, `addNativeScatter`; `postprocess.ts` writes that chart's part in the schema's order, which the
library does not. `fit.ts` gains `ownLevel`, the row height of each page by itself. `commentary/fund-quality.ts` gains `deckCost`, the unit of C-47 in one constant.

## Tests

`tests/exports/pptx/fit.test.ts` (each page filled), `tests/exports/pptx/native-objects.test.ts` (the scatter, its sheet, no number on a point or another number), `tests/exports/pptx/cio-tables.test.ts`
(every printed figure of C-47 from the unrounded one; the arrangement of the tables), `tests/exports/pptx/c46-c49-cio-reading.test.ts`, and the
acceptance of CR-0045, whose eleven open lines on the look of these slides are closed. The most objects on one slide fell from 63, 49, 34 and 43 to 12, 11, 12 and 9.
