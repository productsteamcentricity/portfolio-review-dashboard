# CR-0065: fewer slides, part 2: the analytics of a plan on one slide each, the market update on six, a tick for each divider

- **Asked (the owner, 29 Dec 2026, on a deck of the new dashboard):** "always strive to reduce the number of slides in a review and
  try to fit similar concepts/pieces in the same slide. Then optimize the slide for space." His own deck of September has the
  analytics before a plan on one slide and the analytics after it on one: the tiles on top, the categories and the funds on the same
  page. The Moderator's rulings: the three arrangements of that slide and the pairing (30 Dec), D472 (the five section dividers stay,
  on by default; each gets a tick).
- **Status:** in review (W-292, 30 Dec 2026).
- **Scope:** the new dashboard's deck (Pre- and Post-Rebalancing Portfolio Analytics, the Market Update slides, the slide picker)
  and their tests. No calculation changes: every figure, every row and every sentence of a slide is the one printed before; one
  line of words is new, under a fund table that goes on to a further slide (section 8). The current dashboard's `index.html` and
  its insights bundle are unchanged. The table fit (`fit.ts`) changes for one table only, the Rebalancing Holding Sheet (section 7).

## 1. Pre- and Post-Rebalancing Portfolio Analytics: one slide each

| Funds of the side | Before | Now |
| --- | --- | --- |
| up to 16 | one slide: the tiles, the two tables side by side, the paragraphs under both | the same |
| 17 to 25 (24 with a score) | one slide: the funds take the whole height of their column under the tiles; the paragraphs stand under the categories | the same |
| 26 to 29 (25 to 28 with a score) | two slides: the categories and the paragraphs, then every fund on a slide of its own | **one slide**: the funds run down the whole slide; the tiles stand over the categories only |
| more | two slides or more, likewise | the first slide with as many funds as it holds, then **"(2/2)" with only the rows that are left** |
| The two slides of a plan | one arrangement **and as many slides**: a side with more funds than a slide holds made both sides two slides | one arrangement; **each side takes only the slides its own funds need** |
| The paragraphs | 13, 12 or 11 pt | 13, 12 or 11 pt; 10 or 9 pt only where that alone keeps a side on one slide |

The numbers are measured, before and now, on a book of one asset class with eleven categories, names of one line and three
paragraphs of the usual length; long names, more categories or longer paragraphs take room and lower them.

Rules (`components/C-54-weighted-analytics.ts`):

- **Three arrangements of one slide.** The two with the tiles across the slide are tried first, then the third; each with the
  categories 600 pt wide and then 650 pt (the other way round with a Screener score, whose fifteen columns want the width):
  1. *beside*: the tiles across the slide, the categories left and the funds right, the paragraphs across the slide under both;
  2. *column*: the tiles across the slide, the funds down the whole height under them, the paragraphs under the categories;
  3. *tall*: the funds from the top of the slide to its foot, the tiles over the categories only (as tall as their lines need in
     that width, `kpiStripNeed`), the paragraphs under the categories. The text of every tile starts at one height there, so that
     the figures stand level (section 8).
  The first that holds both tables on the slide is taken, first with the paragraphs at 13, 12 or 11 pt, and only then at 10 or 9 pt.
- **The floor is the deck's:** no table under 9 pt type and no row under 12.8 pt (`fit.ts`, unchanged); the paragraphs never under
  9 pt. A slide of 29 funds has 30 lines of 12.9 pt.
- **More funds than a slide holds:** the first slide keeps its tiles, categories and paragraphs and takes as many funds as fit; the
  rest stand on further slides of funds alone, in as few columns and slides as hold them, the count in the title ("(1/2)", "(2/2)").
  A further slide never has fewer than eight lines (`restLeast`), so that it is not left mostly blank: the first slide gives up lines
  for it, and the rows of a further slide grow to 32 pt at the most. 30 funds are 23 and 8 lines; 40 are 25 and 16.
- **A fund table that goes on says so under it,** on every slide but its last: "23 of 30 lines, continued on the next slide" (section 8).
- **One arrangement for the two slides of a plan,** so that the reader finds each part at the same place before and after. Where both
  sides fit one slide, it is the first arrangement that holds both; else the arrangement with the fewest slides over the two sides.
  Each side then has the slides its own funds need: a plan that goes from 30 funds to 16 has two slides before and one after.
- **The legend of the fund table** names the tints of the rows the slide itself holds, on a first slide and on a further one.
- **Many categories** (the categories and the paragraphs leave no room for funds beside them): as before, the categories across the
  slide with the paragraphs, then every fund on slides of their own.
- **The headings of two neighbouring columns stand apart:** a table takes the wider cell margins (5 or 4 pt a side) whenever they
  hold it in the same type as the narrow ones (2 pt); before, it took the narrow ones as soon as the wider ones did not allow
  9.5 pt, and in LibreOffice the headings of the fourteen columns then read as one line of words.
- **A single paragraph has its room.** The height kept for the paragraphs was measured as none when there was exactly one, so a
  table that filled its slide left that paragraph no room. It is now the height of its lines (`textNeed`); two paragraphs or more
  are measured as before. Rebalance and Why (C-55) takes its measure from the same function.

## 2. The market update: six slides for the month's eight

| Slides of the month | Before | Now |
| --- | --- | --- |
| Equity Update (two) | two slides | two slides (see "Not done") |
| Debt Update, Overall Market Update | one slide each | the same |
| Commodity Update (two line charts) | two slides, a chart on each | **one slide**: the two charts one above the other, each as wide as before |
| Recent Market Updates (a table with its bullets; further bullets) | two slides | **one slide**: the table, its bullets, the further bullets under them, the source lines and the note at the foot |

Rules (`components/C-04-market-update.ts`, `c04Sheets`):

- Two of the month's slides share a deck slide only when the second follows the first under the same title, and both are kept in
  the deck (section 8). A slide the analyst left out is left out as before, and the other of its pair stands alone as before.
- **Two line charts:** each keeps the width it has on a slide of its own (12.2 in), so its months, their labels and the figure at
  every point stand as they did; its height is 2.97 in for 6.05 in, and its name over it is 18 pt for 24 pt.
- **Recent Market Updates:** the table, its bullets and the further bullets are set in the largest share of their own sizes (16, 13
  and 16 pt) at which all of it holds over the source lines, every row and every paragraph whole: 100%, 95%, 90%, 85%, 80%, 75%,
  70%. Never under 70%, which is the least a slide of its own sets a text in when its text grows, and never under 9 pt. Room left
  over goes to the rows of the table, then between the paragraphs. Where the texts do not hold even so, the two keep a slide each.
- **All the bullets of that slide have one size wherever one holds** (section 8), so that the ten read as one list. This month's
  hold at 75%: the table at 12 pt and all ten bullets at 11 pt.
- Nothing of a slide is dropped, and the order of the month's slides is kept.
- **Section 8** shows the month's slides one by one, as before. Its lead says: "In the deck, two slides with the same title share
  one slide where both fit."

## 3. A tick for each section divider

| | Before | Now |
| --- | --- | --- |
| A divider's row in the slide picker | an empty tick that could not be set, and no words | **a tick that works**, ticked; no words beside the title, as beside any ticked slide |
| Unticked | | the row reads "Left out of the selected slides"; "Download the selected slides" leaves that divider out and lists it under what is not in the deck: "The section divider is unticked in the slide picker" |

Rules:

- **The defaults are unchanged:** all five dividers are in a deck as before (a section with a slide in the deck opens with its
  divider; never two dividers in a row; none in a download of one section).
- A divider still follows its section: ticked, it is in the selected slides only where a ticked slide sits in its section.
- The tick acts on "Download the selected slides" only, as the tick of any slide does: the full deck and the download of a section
  are as before.
- The tick of a whole section leaves the divider's own tick as it is. The count "n slides selected of m that can be picked" counts
  slides, not dividers, as before.

## 4. Slides before and after

On the test books (a preview build, the month's market update of the repository):

| Book | Before | Now | From |
| --- | --- | --- | --- |
| small | 29 | 27 | the market update |
| family | 35 | 33 | the market update |
| large | 39 | 37 | the market update |
| family, a plan that consolidates | 43 | 41 | the market update |
| large, a plan that consolidates | 48 | 45 | the market update; the analytics after the plan on one slide (the side before it has more funds than a slide holds) |
| family, a plan that switches into many funds | 49 | 46 | the market update; the analytics before the plan on one slide (the side after it has more funds than a slide holds) |

## 5. Not done

- **Equity Update keeps its two slides.** Its first slide is full: three charts, the sector line and two headings with three boxes
  each take the page from 1.05 in to 7.16 in. Its second slide is one chart of flows over thirteen months, 11.8 in wide, with a
  figure on every bar: 65.4 pt a month for figures up to 33.6 pt wide. Beside another chart, at half the width, a month would have
  32.7 pt, less than its figure. So neither slide has room for the other at the size at which its labels read today.
- **Portfolio Actions and the plan's slide after it (C-27, C-28)** are left as they are: another change adds a column to that
  table, so its width and rows move.
- **Several clients' holdings on one slide** is more than row height: the title of a holdings slide names its client, and each
  table has its own Grand Total, footnote and marks. Left as it is.
- **The table fit is touched for the Rebalancing Holding Sheet alone** (section 7): the current dashboard's bundle reaches `fit.ts`,
  and its check holds.
- **Room at the end of every line is the Rebalancing Holding Sheet's alone.** In every other table a head line may still fill its
  cell and the longest text has 0.75 pt to spare, as before. Making it the rule for all tables moves column widths on other
  slides, so it is left for a decision of its own.
- No divider is taken out by default (D472).
- **The line under a table that goes on is the fund table's alone.** The categories of a book with very many categories go on
  across slides as every paged table of the deck does, with the count in the title.

## 6. A page with nothing to show never stops the deck

Found on an invented book (30 Dec 2026): a plan that buys a fund typed in by name, in a review where no fund has a weighted figure.
After such a plan the number of mutual funds is not on record (D442) and no figure of the page is known, so Post-Rebalancing
Portfolio Analytics had no tile; the strip of tiles refused an empty list, and no deck was made.

| | Before | Now |
| --- | --- | --- |
| Post-Rebalancing Portfolio Analytics with no tile and no weighted figure | no deck: "C-54:post: no figure to show" | the slide is **left out**; the slide picker and the deck's list of what is not in it say "None of this slide's figures is known after the plan" |
| The same page with a weighted figure and no tile (a one-year return alone) | no deck | the page is drawn **without the strip**: its tables stand at the top |
| A strip of tiles given no tile (`addKpiStrip`) | an error | nothing is drawn |

Rules:

- **Nothing to show** (`c54Empty`): no tile (the number of mutual funds, the weighted score, three-year return, Sharpe ratio and
  alpha, the overlap with the index) and no weighted figure in the total line, so that every weighted cell of both tables is "-".
  The portfolio before a plan always has its number of funds, so only the page after a plan is left out so. (Section 10: a
  number of 0 carries no page either, so a page before a plan can be left out too.)
- **The other slides of the plan stay:** Pre-Rebalancing Portfolio Analytics, Portfolio Actions, Rebalance and Why and the
  Rebalancing Holding Sheet are in the deck as before.
- **Every other strip of tiles has a list that cannot be empty:** the allocation (three tiles), the equity and the debt analytics
  (two each), the MF overview (five), Portfolio quants (the number of funds at the least), the cost analysis (two), the AI
  Analyst's draft (three), Cost Efficiency (three at the least); the CIO tables draw a strip only where they have tiles.
- **Swept:** decks of one holding (a fund the reference data does not know, a known equity fund, a known debt fund, a share, a PMS,
  a bond), from the base file alone, every slide ticked, the holding sold whole into a typed fund or new money put into one: each
  deck is made.
- Not here: a plan that leaves nothing invested (the only holding sold whole, the money kept as cash) belongs to the commentary's
  sentence of the plan, in its own change.

## 7. The Rebalancing Holding Sheet: an indented name is measured as it is drawn

| | Before | Now |
| --- | --- | --- |
| A name of the holding sheet that fills its column | planned on one line and drawn on two: the table ran past the content area and over its own footnote ("Amounts in ..."), seen at 16 and 17 rows | planned as it is drawn: the table ends inside the content area, and the footnote under it is free |

Rules:

- The sheet's names stand in its SECOND column, 14 pt in under a class and 21 pt in for a holding. The fit rule counted a row's
  indent in the first column only, and the sheet told it of none.
- `fit.ts`: a table names the column its rows are indented in (`indented`). None named is the first column, so every other table
  of the deck is measured exactly as before (tested: the same result with the first column named and with none).
- `components/C-27-rebalancing.ts`: one line; the sheet's fit is told of each row's indent and of its column.
- Proven at 14 to 20 rows, with the longest name of every length from 20 to 60 characters: no cell needs more height than its row,
  and the table ends inside the content area. On the rule as it was, the same test fails at every one of the seven row counts.

### No line fills its cell

The pictures of the sheet with its names measured showed two more ways for it to stand over its footnote.

| | Before | Now |
| --- | --- | --- |
| A line of a head that fills its cell | planned there and drawn one line lower: at 14 pt the head "% Allocation after the plan" was planned on three lines, with "% Allocation" as wide as its cell to the hundredth of a point, and drawn on four; the table stood a line over its footnote (the test book at 14 and 15 rows) | every line of a head keeps 0.75 pt free at its end, and the head is drawn on the lines it was planned on |
| A long name on one line | 0.75 pt to spare whatever its length; LibreOffice, which draws the pictures the deck is checked on, drew a name of 240 pt on two lines at 11 pt (the test book at 19 rows) | 0.75 pt free, or 0.6% of the line's own width where that is more |

Rules:

- `fit.ts`: a table may ask that EVERY line of a cell keeps room at its end (`lineSlack`): the lines of a header cell and of a text
  of several lines too, not only a text on one line. The room is `FIT.slack` (0.75 pt), or `FIT.slackShare` (0.6%) of the line's own
  width where that is more. A line without that room is planned one line lower, so a row is as tall as it is drawn.
- Not asked for, a table is measured exactly as before (tested at 151 widths: the same result with `lineSlack: false` and with
  none). The Rebalancing Holding Sheet asks for it, on the same one line of `components/C-27-rebalancing.ts`.
- Measured on the test book at 14 to 20 rows: the least room at the end of a head line was under 0.75 pt at five of the seven
  row counts, and nothing at all at 14 and 15 rows; it is 0.75 pt or more at every row count now (the test counts every head's
  lines with that room free).
- Why 0.6%: LibreOffice broke that name where it had 0.75 pt to spare, 0.31% of its width. In the PDF it makes of a slide, a long
  name stands wider than the font's own widths put it at 11 pt and at 14 pt (by about 0.2%), as wide at 12 pt, and narrower at
  13 pt and at 10 pt. 0.6% is about twice the room the name was broken at. This is read from LibreOffice's pictures and PDFs, not
  from its code. PowerPoint was not run.
- Seen on pictures drawn by LibreOffice: the sheet at 14 to 20 rows and at every type size the test book meets (the nine half
  points from 14 pt down to 10 pt), each with the name that fills its column most (up to 298 pt wide, with 0.6% to spare; at
  14 pt no name of the book stands at the edge, the tightest has more): on all twelve the table ends at the foot of the content
  area and the footnote is seen. With the names measured and nothing more, the table stood 17 pt over its footnote at 14 and 15
  rows (the head) and 13 pt at 19 rows (the name).

## 8. After the review: five things the reader sees

| | Before | Now |
| --- | --- | --- |
| The row of an unticked section divider (the slide picker) | the title and an empty tick, no words | "Left out of the selected slides" beside the title |
| The tiles over the categories alone (Portfolio Analytics, the *tall* arrangement) | each tile's text centred in the tile: a tile whose second line wraps had its figure higher than its neighbours' | every tile's text starts at one height: the figures stand level |
| A fund table of Portfolio Analytics that goes on to a further slide | it ended without a total and without a word; only "(1/2)" in the title said so | under it, at the right: "23 of 30 lines, continued on the next slide" |
| Recent Market Updates on one slide | the table's two bullets at 9.5 pt, the further eight at 12 pt | all ten at 11 pt |
| Section 8, its lead and its summary | "The ... Market Update slides, as they go into the deck": eight cards, six slides | "The ... Market Update slides. In the deck, two slides with the same title share one slide where both fit."; the summary: "... before they go into the deck." |

Rules:

- **The picker** prints the words of a row's state where the row is not simply ticked: a slide that cannot be picked, one that is
  always in a deck, and now a divider that is unticked. A ticked divider has no words beside it, as before.
- **The tiles** (`addKpiStrip`, `level`): in a strip made taller because a label wraps, every tile's text starts at the top of the
  tile, at the place the text of the fullest tile has when centred. Asked for by Portfolio Analytics in its *tall* arrangement
  only; every other strip of the deck is drawn as before.
- **The line under a fund table that goes on** (`c54Continued`): the lines the reader has seen by the end of the slide, of all the
  lines of the table; the total is no line. In 9 pt italics at the right, directly under the table (under the tallest column on a
  slide of funds alone), on every slide of the table but its last. The table leaves the room of one line for it (12.8 pt), so a
  first slide whose column was full holds one line fewer: 40 funds are 25 and 16 lines (26 and 15 before). A table that ends on
  its slide has no such line and loses no room.
- **One size for the bullets** (`recentPairPlan`): the share is found as before, the largest at which the table and the bullets
  hold in their own sizes. There the sizes between the two the bullets have are tried, the largest first and none under 11 pt
  (the least of the further bullets, 70% of their 16 pt); where none holds, the smaller shares are tried for one in the same way.
  Where the bullets hold in one size at no share, each keeps its own size at the share found first, as before (the table's two
  bullets are then much longer than this month's). The same months share a slide as before, and no table is set larger than it
  was. This month: the table 12 pt as before, the bullets 11 pt (9.5 and 12 pt before).
- **The words** of section 8 and of the head comment of the component say what the deck does: two of the month's slides under one
  title share a deck slide.

Numbers in tests that moved, each with its cause:

| Test | Was | Is | Cause |
| --- | --- | --- | --- |
| `c04-market-pictures.test.ts`: slides fewer with three pictures in place of the month's slides | 5 | 3 | the month's eight slides stand on six deck slides (section 2), so three pictures replace six slides; the number had been left at the count of eight |
| `c54-fund-paging.test.ts`: 40 funds on two slides | 26 and 15 lines | 25 and 16 | the room of the line under the table |
| `c04-recent-market.test.ts`: the sizes of the shared slide | 12, 9.5 and 12 pt | 12, 11 and 11 pt | one size for the bullets |
| `deck-client-ready.test.ts`: the most objects on a slide of Portfolio Analytics | 13 | 14 | the line is one object more on a slide whose fund table goes on; every other slide of the type has 13 at the most |
| `C54_LAYOUT.textBoxBudget` (read by the editability test) | 7 | 8 | the same line |

## 9. At the join: the header cells of every table keep room at the end of their lines

Section 7 gave the Rebalancing Holding Sheet room at the end of every line. At the join of the deck's pieces the HEADER cells of
every table that `fit.ts` fits get the same room, where it is free. A header line that fills its cell may be drawn one line lower by
the program that opens the deck, and a header that breaks once more moves the whole table down, towards its footnote.

| | Before | Now |
| --- | --- | --- |
| A header cell with a line that fills its cell (less than 0.75 pt, or less than 0.6% of the line, to spare) | planned as it stood | the table is fitted a second time with that room in its header cells; the second fit stands where it costs nothing, and otherwise the table stays exactly as it was |

Rules:

- `fit.ts`, `fitTable`: a table that says nothing (`headSlack` absent) is fitted as before. If a header cell of the result has a
  line without the room at its end, the table is fitted again with the room (`headSlack: true`: a column is widened for its head,
  or the head takes a line more). The second fit stands only if it takes no smaller type, no page more, no row more on two
  lines and no more height, and fits wherever the first did: the table then takes no more of its slide than before, alone or
  beside another table. Otherwise the first fit stands, unchanged.
- `headSlack: false`: never, the table as before; `headSlack: true`: always. No component sets either. A table that asks for
  `lineSlack` (the Rebalancing Holding Sheet) keeps the room on every line already and is unchanged.
- A table whose header has the room already is the same to the last figure (tested over a run of widths: the result with the
  rule equals the result without it wherever no header line fills its cell).
- Header cells only. A long line of a body cell in the other tables keeps 0.75 pt whatever its length:
  [KI-597](../KNOWN_ISSUES.md).

Measured on decks of the test books (the three books with and without a plan, with every section ticked, a book without debt,
and the large book with 21, 28 and 35 mutual funds), before and after, table by table:

- 17 decks, 447 tables. No deck has a slide more, no table a smaller type, and no table ends lower on its slide.
- A header line that fills its cell: 78 tables before, 18 after.
- The 60 that are mended: the Consolidated Holding Sheet (37 tables: "Current Market Value (₹ Cr)" and "Invested Value (₹ Cr)"),
  the performance sheet (9: "Mod Dur (yrs)" and "Avg Mat (yrs)") and the categories table of Portfolio Analytics (14: at its small
  type the second line of "Down Cap. %" had next to nothing to spare).
- The 18 that stay as they were: the mutual fund analysis by category (8 tables: "3Y Roll." on one line) and the Consolidated
  Holding Sheet at its least type (9: "BMXIRR %"), where the room would cost one of the three; and one table the fit does not
  make (the projections of Current vs Sample, the sample's name over its column). Each of these lines has some room at its
  end, less than the rule asks for.

Not done: the tables that are not fitted by `fit.ts` (the projections table of Current vs Sample is laid out by hand); the body
cells (KI-597). PowerPoint was not run: the room is the one section 7 measured on LibreOffice's pictures.

## 10. After the review of the mends: three things the reader sees (at the join)

| | Before | Now |
| --- | --- | --- |
| The line under a fund table that goes on (section 8) | "24 of 32, continued on the next slide", beside the tile "28 Mutual funds held": the 32 are 28 funds and four lines of other products ("PMS (7 holdings)") | "24 of 32 **lines**, continued on the next slide" |
| Portfolio Analytics of a client who holds no mutual fund, where no other figure of the page is known (portfolio services only, a bond only) | drawn before a plan and in a review without one: one tile, "0 Mutual funds held", over tables of dashes | **left out**; the slide picker and the deck's list of what is not in it say "No mutual fund is held and none of this slide's figures is known" |
| The gold heading of the paragraphs where the page has no paragraph (a book of one or two young funds) | drawn, with nothing under it | not drawn; its room goes to the tables |

Rules:

- **Nothing to show** (`c54Empty`, section 6) is now also the page whose only tile would be "0 Mutual funds held": no weighted
  figure in the total line, and the overlap with the index not known. The number of funds carries the page from one fund on. A
  known overlap with the index carries it too.
- **Each page for itself.** The page of a review without a plan, the page before a plan and the page after it are each left out
  by this one rule. A client with portfolio services only who buys a known fund gets the page after the plan alone, with the
  number of funds held then; the other slides of the plan stay.
- The side as it is now is worked once for a review and its sources (`ui/store.ts`, `analyticsNowNoneOf`), not at every reading
  of the slide picker.
- **No paragraph, no heading** (`drawParagraphs`), and no room is kept for one: the tables of such a page take the height the
  heading and its gap took.
- Not changed: the workbook's Rebalancing Analytics sheet and the screen.

## Tests

`tests/exports/pptx/c54-fund-paging.test.ts` (the three arrangements by the number of funds, the split of 30 and 40 funds, one
arrangement for the two slides of a plan with the slides each side needs, the headings apart, one paragraph's room),
`tests/acceptance/deck-rebalancing-analytics.test.ts`, `tests/exports/pptx/native-objects.test.ts` (the height a strip of tiles
needs), `tests/exports/pptx/c04-market-update.test.ts` and `c04-recent-market.test.ts` (which slides share a deck slide, the sizes of
the pair, a slide left out), `tests/exports/pptx/deck-full-pages.test.ts` (the two charts on one slide),
`tests/workflows/w-07b-divider-ticks.test.ts` (the rule and the picker), `tests/acceptance/deck-client-ready.test.ts` (the outlines).
`tests/exports/pptx/deck-empty-plans.test.ts` (section 6: the decks of one holding with a typed fund, the page without a tile),
`tests/exports/pptx/c28-indented-names.test.ts` and `tests/exports/pptx/fit.test.ts` (section 7: 14 to 20 rows, every cell counted
with room free at the end of every line; the column named; the head that fills its cell, the long name, and a table that does
not ask is as before).
Section 8: `tests/workflows/w-07b-divider-ticks.test.ts` (the picker drawn: the words on the row of an unticked divider),
`tests/exports/pptx/native-objects.test.ts` (`level`), `tests/exports/pptx/c54-fund-paging.test.ts` (the line under a fund table that
goes on, in each arrangement; the tiles level), `tests/exports/pptx/c04-recent-market.test.ts` (test 8: one size, where it holds and
where each keeps its own), `tests/exports/pptx/c04-market-pictures.test.ts` (three pictures, three slides fewer).
Section 10: `tests/exports/pptx/c54-fund-paging.test.ts` (150 funds on three slides: the line on the second slide counts the first
with it, "88 of 150 lines", and the tables of the first two slides leave the line its room), `tests/exports/pptx/deck-empty-plans.test.ts`
(the six books of one holding without a plan and with one: the page is in the deck or left out with its reason; a PMS that buys a
known fund; a side with no fund and nothing known, and with the overlap known).
Section 9: `tests/exports/pptx/fit.test.ts` (over a run of widths: a table with a header line that fills its cell takes the fit with
the room where that is free and stays as it was where it would cost; a table without such a line is the same with and without
the rule).
