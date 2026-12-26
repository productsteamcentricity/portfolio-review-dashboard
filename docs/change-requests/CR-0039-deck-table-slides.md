# CR-0039: the client-ready deck of the new dashboard, batch 5: table slides

- **Asked:** the owner's brief of 26 Dec 2026 (see [CR-0035](CR-0035-client-ready-deck.md)): one native table a slide, one slide where
  one is enough, no internal wording, no slide notes.
- **Status:** in review (W-263, branch `feat/deck-tables` from `c8d10f40`, 26 Dec 2026).
- **Scope:** layout and structure of the slides below, in the new dashboard's deck only. No figure, verdict or ranking rule changes. The
  screens, the workbooks and the current dashboard are as they were.

## The slides

| Slide | Rule |
| --- | --- |
| C-45 How many funds do the same job | One slide, one table: Category, Number of Funds, Fund Names, Value, Share. Most funds first, equal counts by value. A category of two or more funds is highlighted. One takeaway line. Where the names of a very long list do not fit the slide they are cut to "A, B and N more"; the count stays whole. The pairs, companies and reading tables stay on the screen and in the workbook |
| C-24 Contributors and Laggards | One slide, two tables one above the other in the current dashboard's format, grown to fill the slide |
| C-19 Mutual Fund Analysis | One slide, every equity fund in one table with its category in a column, the benchmarks in a block at the bottom. The category average rows go; the footnote says that a colour is against the category average. A long list tightens to 9 pt and to narrower cell margins before it takes a second slide |
| C-21 Holdings | One table a client, 11 to 14 pt. The header row and the Grand Total on every page. "NA" and its note only on a page that has one |
| C-22, C-23 Performance | One table an asset group; up to three short groups share a slide. The figures without the percent sign, which the footnote states. A mark and its note only on the slide where the mark stands. A group with no fund to compare takes no slide |
| C-12, C-20, C-25 | The same table style and fit. Still analyst toggles, off by default |

On all of them: "NA" or "-" for an empty value, no em or en dash, two lines of footnote at most, empty slide notes, no text box
but the title, the takeaway line and the footnote.

## What the slides no longer say

The brief wants no methodology and no prose on a client slide. These stay on the screen or in the workbook: the reasons of a missing
XIRR and of a refused join, the clients absent from the transactions file, the coverage line and the table of drags on C-24, the
opening sentence and the three further tables on C-45, the category average rows on C-19. The source line of the XIRR stays on C-24, and
says when part of it is as given in the portfolio file.

## Decisions this replaces, for the deck only

- The notes box on the slide and the slide notes of C-21, C-22, C-24 and C-45 (D139 and later).
- The rows of the category averages on C-19; the one slide a performance bucket on C-22.
- The percent sign in each cell of C-22.

## Open

- C-45 prints the share at one decimal, as the page's view-model gives it. That model is part of the current dashboard's insights
  bundle, which this batch may not change.

## Tests

`tests/exports/pptx/c12-*`, `c19-*`, `c20-*`, `c21-*`, `c22-*`, `c24-*`, `c25-*`, `c44-c45-cio-pages.test.ts`; the expected gaps of
`tests/acceptance/deck-client-ready.test.ts` go from 51 to 37 and its object ceilings come down for nine slide types.
