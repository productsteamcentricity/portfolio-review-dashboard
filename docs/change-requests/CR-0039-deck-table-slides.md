# CR-0039: the client-ready deck of the new dashboard, batch 5: table slides

- **Asked:** the owner's brief of 26 Dec 2026 (see [CR-0035](CR-0035-client-ready-deck.md)): one native table a slide, one slide where
  one is enough, no internal wording, no slide notes.
- **Status:** in review (W-263, branch `feat/deck-tables` from `c8d10f40`, 26 Dec 2026).
- **Scope:** layout and structure of the slides below, in the new dashboard's deck only. No figure, verdict or ranking rule changes. The
  screens, the workbooks and the current dashboard are as they were.

## The slides

| Slide | Rule |
| --- | --- |
| C-45 How many funds do the same job | One slide, one table: Category, Number of Funds, Fund Names, Value, Share (two decimals, as on C-18; the screen and the workbook keep one). Most funds first, equal counts by value. A category of two or more funds is highlighted. One takeaway line. Where the names of a very long list do not fit the slide they are cut to "A, B and N more"; the count stays whole. The footnote says what the deck's Overlap Matrix slide shows of these funds: how many of them are on it when it is cut to the largest, whether a fund lacks a holdings list, and the hybrid funds left out (decision D315), whether or not they are ticked on the screen (CR-0036 opens the matrix without them). Without that slide it says nothing of a matrix or of pairs. The note on the shading is the one that goes when room is short. The slide no longer draws its own copy of the matrix when the Overlap Matrix slide is unticked: the deck then has no matrix. The pairs, companies and reading tables stay on the screen and in the workbook |
| C-24 Contributors and Laggards | One slide, two tables one above the other in the current dashboard's format, grown to fill the slide. What each list leaves out is counted in the footnote with the reason, only when there is any: "Contributors: 2 holdings without an XIRR are not ranked."; "Laggards: 1 liquid or overnight fund and 2 index funds or ETFs are not ranked." The laggards are CR-0036's: the lines behind their benchmark, furthest first, with the difference in the last column (in bps under 1%); one ranked on its 3Y or 1Y return is marked, and the footnote says what the mark means |
| C-19 Mutual Fund Analysis | One slide, every equity fund in one table with its category in a column, the benchmarks in a block at the bottom. The category average rows go; the footnote says that a colour is against the average of the active funds of the fund's category and, when the slide has one, that index funds and ETFs are not compared with them and have no colour (CR-0036). A long list tightens to 9 pt and to narrower cell margins before it takes a second slide |
| C-21 Holdings | One table a client, 11 to 14 pt. The header row and the Grand Total on every page. "NA" and its note only on a page that has one. The title (decision D314, for the owner to overturn): in the deck of a review of one client "Portfolio Holdings" with the name chosen for the review, or no name when none is chosen (CR-0037); in a review of several clients, and in the deck of one client's or distributor's scope, each table's title names its own client, so that the tables can be told apart (the section label did so before) |
| C-22, C-23 Performance | One table an asset group; up to three short groups share a slide. The figures without the percent sign, which the footnote states. A mark and its note only on the slide where the mark stands. A group with no fund to compare takes no slide. The last slides' footnote counts the holdings that are in no table ("3 holdings (Rupee bonds and NCDs) have no performance table."); C-23 names the proposed funds that have no row ("No performance data for: ..."), and ends in a count when the names do not fit; the list is cut before it takes away the basis of the returns, the "NA" note, a mark's note or the benchmarks' date. A table's own holdings with no returns are named under it, or counted ("8 holdings are not matched to the return data, so their returns are not shown.") when the names do not fit |
| C-12, C-20, C-25 | The same table style and fit. Still analyst toggles, off by default. C-25: a scheme with no ratio for the plan held reads NA and is in the table (CR-0036); the total on every page, and a group that runs over a page has its row repeated at the top of the next |

On all of them: "NA" or "-" for an empty value, no em or en dash, two lines of footnote at most, empty slide notes, no text box
but the title, the takeaway line and the footnote.

## What the slides no longer say

The brief wants no methodology and no prose on a client slide. These stay on the screen or in the workbook: the reasons of a missing
XIRR and of a refused join, the clients absent from the transactions file, the coverage line and the table of drags on C-24, the
opening sentence and the three further tables on C-45, the category average rows on C-19. The source line of the XIRR stays on C-24, and
says when part of it is as given in the portfolio file.

One rule limits this (the Moderator's decision D307 under the owner's delegation, for the owner to overturn): a note stays, in plain words
and within the two lines, whenever a reader would otherwise take a part for the whole. So the counts of C-24 and C-22 and the names of
C-23 above are on the slides.

Also gone from the slides, and still on the screen:

- **C-22:** the names of the holdings that have no performance table (the slide counts them); the reasons and the benchmark note of a
  group that has no row (the slide counts its holdings).
- **C-23:** "Already held in this portfolio: ..."; the money of a proposed fund that has no performance record.
- **C-12:** the profile line under the title; the basis of Equity and of Debt; "the whole book's weighted cost (each fund at the plan it is held in)"; the
  reason of each row that is not computed (among them "BBB and below in AA & below") and the definition of one scheme. Such a row prints
  NA, and the footnote says "NA: not available".
- **C-25:** the expense ratio in % (the same figure as the bps tile).
- **C-19:** the words "shown blank" of a fund whose age is not known: the slide's sentence says NA, as its cells do.

## Decisions this replaces, for the deck only

- The notes box on the slide and the slide notes of C-21, C-22, C-24 and C-45 (D139 and later).
- The rows of the category averages on C-19; the one slide a performance bucket on C-22.
- The percent sign in each cell of C-22.

## Open

Nothing. CR-0036 is merged into this batch: a Value fund is compared with the active Value funds, and the sentence on the colours of C-19
says so.

## Tests

`tests/exports/pptx/c12-*`, `c19-*`, `c20-*`, `c21-*`, `c22-*`, `c24-*`, `c25-*`, `c44-c45-cio-pages.test.ts`; the expected gaps of
`tests/acceptance/deck-client-ready.test.ts` go from 30 (main with CR-0036) to 19 and its object ceilings come down for nine slide types.
