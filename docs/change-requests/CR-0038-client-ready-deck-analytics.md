# CR-0038: the client-ready deck of the new dashboard, batch 4: allocation and analytics slides

- **Asked:** the owner's brief of 26 Dec 2026 (see [CR-0035](CR-0035-client-ready-deck.md)): the allocation and analytics slides in the
  layout of the owner's own client deck, few native objects, one slide each for equity, debt and overlap.
- **Status:** in review (W-262, branch `feat/deck-analytics`, on batch 1, 26 Dec 2026).
- **Scope:** layout and wording of the slides below, in the new dashboard's deck only. No calculation, screen, workbook or current
  dashboard change. A figure on a slide is the one the slide printed before; what a slide no longer prints is listed.

## The slides

| Slide | Layout now | No longer on the slide |
| --- | --- | --- |
| C-08 Asset allocation | one KPI row with the rupee sign and the unit, the table, the insight in one box, two pie panels whose labels name every slice | the pies' legends |
| C-10 Distributor level (and C-09 client level, a toggle) | the table over a 100% stacked chart, both the full width; "-" for an empty cell, never 0.00 | the notes on rounding and marks |
| C-11 AMC allocation (across mutual funds) | one native bar chart, a house above the cap in red, the insight below. The cap is the engine's own value | the holdings count, the amounts, the cap column, the total row, the cap line |
| C-18 MF equity portfolio overview | one KPI row, the category table and a bar chart in the table's own unit (Rs Lakh or Rs Crore) | the notes on risk and rolling returns |
| C-15 Equity analytics (and proposed) | one slide: two counts, market caps, the ten largest sectors, the top 20 stocks, one insight | the amounts, the market cap of each stock, the "Other sectors" and total rows, the top-three-sectors line |
| C-16 Debt analytics (and proposed) | one slide: modified duration and yield, a doughnut of ratings, the top 20 issuers, a footnote of two lines at most | the two tables of credit buckets, the in-default table, the exposure amount, the amounts, the issuers after the 20th |
| C-17 Overlap matrix (and proposed) | one slide: a native table on the dark panel, numbered columns, one legend, a one-line footnote | hybrid funds, the share of each fund in named companies, "No company in common" beside a nil overlap, the pair counts and the index line |
| C-45 Funds doing the same job | its wording and footnote only (its layout is batch 5) | internal wording |

## Rules

- **The overlap matrix of the deck holds equity funds only.** The Overlap screen still shows the hybrid funds. A fund the engine
  marks as hybrid, an arbitrage fund among them, is not in the deck's matrix.
- **At most 22 funds fit the matrix** at the least type size. Beyond that the slide shows the 22 largest by value, always with the
  two funds that overlap most, and says "Showing 22 of n equity funds".
- **Pie and doughnut labels:** name, a space, the share at two decimals. A small slice's label stands outside with a leader line.
- **Colours of asset classes are fixed by name**, as before (KI-150).
- **Highest overlap, one basis in the deck (Moderator's decision D306, for the owner to overturn):** it is quoted among the equity funds.
  The slide says "Highest overlap among the equity funds" and, when hybrid funds were left out, their number. The figure is
  `overlapInsight` (`views/insights.ts`) on `c17Shown(...).vm` (`components/C-17-overlap-matrix.ts`). The Review Snapshot moves to it in
  batch 6.
- **C-45 says what the deck's matrix shows:** every pair of the page's funds, every pair of those with a holdings list, or, when the
  matrix is cut, the 22 largest by value. Its sentence on hybrid funds is reworded for the deck; the screen keeps its own, true there.
- **What the shares are of (C-15, C-16):** "Holdings are known for x% by value of the investments that hold equity (or debt),
  hybrid funds included; the shares are of the equity (or debt) in that part" (first written "the shares are of that part", which
  read as the whole value of the hybrid funds; before that "Shares are of the equity whose holdings are known: x% of n Crore by
  market value"). No amount: the look-through counts a hybrid fund at its whole value, which is not the Equity or Debt of the Asset
  Allocation slide. "Any hybrid fund included" stands where no hybrid fund has holdings data.
- **The market-cap mix on C-08** is printed without the screen's "(partial coverage)"; the footnote says instead that it is of the
  equity whose holdings are known.
- "Top 10 Sectors" and "Other ratings (each under 2%)" name what they hold.
- A name too long for its column ends in "...". An insight that does not fit its box is left out, never cut.
- Speaker notes are empty on these slides.

## Decisions this replaces, for the deck only

- Hybrid funds in the overlap slide with a whole-fund note (KI-401, KI-402).
- The credit buckets, the "Others" fold and the in-default line of the debt slide (design system 2.4 and row C-16, KI-384): they
  stay on screen and in the workbook.
- The second page of the equity and debt slides; the 20% cap line drawn as a shape (design system row C-11).

## Tests

`tests/exports/pptx/`: `native-objects`, `deck-notes`, `c08-asset-allocation`, `c08-wired`, `c09-alloc-client`, `c10-alloc-advisor`,
`c11-amc-allocation`, `c15-analytics-equity`, `c16-analytics-debt`, `c17-overlap-matrix`, `c19-mf-analysis`, `c44-c45-cio-pages`. In
`tests/acceptance/deck-client-ready.test.ts` 18 expected gaps are closed (51 to 33) and the object ceilings are C-08 14, C-09 to C-11 9,
C-15 15, C-16 11, C-17 9, C-18 10. PowerPoint itself has not opened these slides: that check is the owner's.

After the merge of batch 1's final state, slide C-08 is in `components/C-08-allocation-slide.ts`. `C-08-asset-allocation.ts` keeps, word for
word, the names and the layout the current dashboard's insights bundle carries, so that the committed bundle does not change
(`node scripts/build-insights-legacy.mjs --check`). Every deck comes out byte for byte as before the merge.

After the merge of batch 3 (CR-0037), the insight of C-08 names the risk profile the analyst chose, or none; the other slides above are as
before the merge.
