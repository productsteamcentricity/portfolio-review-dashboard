# CR-0042: the client-ready deck of the new dashboard, layout faults seen in PowerPoint

- **Asked:** a first look at the landed slides of [CR-0035](CR-0035-client-ready-deck.md), [CR-0037](CR-0037-deck-cover-names-profile.md)
  and [CR-0038](CR-0038-client-ready-deck-analytics.md) in PowerPoint itself found faults a reader of the deck would see.
- **Status:** in review (W-265, branch `fix/deck-visual-fixes`, 27 Dec 2026).
- **Scope:** layout and words of the slides below, in the new dashboard's deck only. No calculation, figure, screen, workbook or
  current dashboard change.

## What changes

| Slide | Was | Now |
| --- | --- | --- |
| C-16 Debt analytics (and proposed) | PowerPoint drew the doughnut's leader lines through the first letters of long labels and left some labels without one | no leader lines: a small part's label names its rating and its share, and the legend has its colour. The doughnut stands higher where the legend takes several rows. On a book of many small ratings the labels left of the ring were cut: the small parts now end at 6 o'clock, and a name that does not fit beside the ring is left to the legend, its share printed. No two parts share a colour, and "Other ratings" has its own (`brown`) |
| C-15 Equity analytics (and proposed) | the longest bar of the sectors could run under its own figure | the axis ends past the longest bar by more than the width of its label |
| C-17 Overlap matrix (and proposed) | "The same fund" had a brown of the scale, and the two top bands looked alike | the diagonal is a grey outside the scale (`#BFBFBF`), "50% and above" a darker brown (`#8C6A43`); the legend has the same fills. The type is up to two points smaller where that keeps the names whole and the figures off the cell's edges |
| C-10 Distributor level, C-09 Client level | a part too thin for its label had its share nowhere on the slide | on such a slide the table prints the share after the amount of each asset class, in brackets, the header says "% in brackets" and the footnote what they are of. Other slides keep the plain table |
| C-09, C-10 | the Total of "% of total CMV" was empty; the footnote counted the columns ("3 distributors.") | the Total reads 100.00%; the count is gone. Holdings that name no client or distributor are still counted |
| C-11 AMC allocation | "Not a mutual fund, in no share: n holdings, x Crore." | "Weights normalised to the Mutual Fund book (100%); n holdings that are not mutual funds, ₹x Crore, are not in it.", one sentence with the one that stood first |
| C-18 MF equity overview | the Total repeated the unit its column's header names | the Total is a number like the rows above it |
| C-08, C-15, C-16, C-18 | the second and later KPI cards had no left line | every card has its four lines |
| C-02 Title | a second title page the analyst could tick | in no deck and not in the picker. It stays in the catalogue (`deck-manifest.ts`), which the current dashboard's insights bundle carries; `client-plan.ts` `IN_NO_DECK` names it |

What only C-02 printed, on a slide: the family label, and at a client's or an adviser's scope that scope's name on the front page. The
file's name and its title property still hold the scope's position, and the slides that name the scope still do.

## Not changed

- The pies of C-08 keep their leader lines: PowerPoint draws them clean.
- The table slides of [CR-0039](CR-0039-deck-table-slides.md): their KPI strips (C-20, C-25) keep the lines they had, so the second and later cards there have no
  left line.
- The insight line of Equity Analytics (Proposed): none, as decided when the insight was added (W-187).
- The labels on the lines and small bars of the Market Update charts: they need a place per label, not one setting.
- The bar charts of C-11 and C-18, and the bars C-16 draws when a rating is negative, have no fixed axis end. They were not seen to
  touch a figure; the option (`headRoom`) is there for them.

## Tests

`tests/exports/pptx/`: `native-objects` (leader lines, head room, card lines, colours), `c15-analytics-equity` (its axis), `c16-analytics-debt` (many small ratings), `c17-overlap-matrix` (the grey, the steps between the
bands, the air and the whole names), `c09-alloc-client` (thin parts, ten clients), `c10-alloc-advisor`, `c11-amc-allocation`,
`c19-mf-analysis`, `client-plan` (C-02). `tests/integration/cross-output.test.ts` checks each share in brackets against its amounts, and the
parity reader compares the amount. `c02-title.test.ts` is removed with its slide. The pinned decks and workbooks move for these reasons
alone (the notes at each pin).
