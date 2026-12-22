# CR-0020: CIO observation pages on the new dashboard (pages 1 and 2; stages 2 and 3)

- **Asked:** 18 Dec 2026 (the owner's order for a CIO-grade reading of a portfolio: what needs attention, what is right, what
  must be confirmed first, each traceable to its evidence).
- **Status:** pages 1 and 2 in review on `main` (brought there as one squashed change with its review fixes,
  `release/cio-pages-r7`). Stages 2 and 3 (the eight further pages below) in review on `release/cio-screens-r1`, brought over
  from their working branch as one squashed change on top of `main`, with the points the reviews left open; not released until
  the owner asks. New dashboard only: `index.html` and `data/` are unchanged.
- **Why:** the review meeting needs the few matters that deserve the room's time, said in plain words, sized, and shown with the
  holdings and figures they rest on, in place of a list of rule cards.

## What the pages are

| Page | Where | What it carries |
| --- | --- | --- |
| 1, Portfolio observations | section 3 of the screen; slide C-44; a workbook sheet | An overall view, then "Needs attention" (numbered), "What is right", "To confirm" and "For information"; "Nothing to report" only when a group is empty |
| 2, Funds doing the same job | section 4 of the screen, with the overlap analysis; slide C-45; a workbook sheet | An opening reading, then tables of the equity funds with their readings, the categories, the closest pairs and the companies held through the most funds |

Every item can be edited by the analyst, opened to its evidence (the holdings and figures it used, each with its source and
date), and ticked in or out of the deck. An edit is kept for the family it was made on; the slide and the sheet print the
analyst's text in place of the engine's. The earlier observation slides (C-13, C-14) stay available and are off by default when the CIO pages are
in the deck (delegated decision D262).

## The eight further pages (stages 2 and 3)

| Page | Where | Slide |
| --- | --- | --- |
| Fund quality and risk | section 5, with MF Analysis | C-46 |
| Cost efficiency | section 9, at the top of the Portfolio Cost | C-47 |
| Debt portfolio | section 4, at the top of the debt look-through | C-48 |
| PMS and AIF | section 5, with the first PMS or AIF group of the performance tables | C-49 |
| Economic look-through | section 4, with the equity look-through | C-50 |
| Liquidity and cash flow | section 5, after the holdings | C-51 |
| Discussion points | section 3, after Portfolio observations | C-52 |
| Data and methodology | section 9, after the Portfolio Cost | C-53 |

Each page reads the scope on screen, states its readings in plain words with the tables and the chart they rest on (a cell with
no figure is a dash with its reason, the reasons listed once under the table), and has one workbook sheet with every column of
its tables and their bases. As on pages 1 and 2, every item can be edited and ticked in or out of the deck; a page with nothing
ticked has no slide. With the eight pages unticked the decks are byte for byte the ones of pages 1 and 2 alone, and so is
the workbook written without the eight sheets (`tests/integration/w240-eight-pages-unticked.test.ts`, against main's pins). The
discussion points are questions for the meeting, ordered as page 1 orders its items; the liquidity page places each holding by
how soon it can be sold, and a holding whose terms are not on file is "not placed", never guessed. The pages that cannot be drawn
say so on screen, with the fault under the note and in the Audit Log.

Reviewed: the stage 2 screens, slides and sheets (one review of code and finance, with a check of its fixes); the stage 3
calculations and wording (one review with three rechecks); the stage 3 screens, slides and sheets (one review with a check of
its fixes). The points they left open were closed on the release branch: a reason printed once after "Not read" on the stage 2
slides; the sentence on several fund houses carries the rounding note its table carries; a share beside a limit it crosses by
less than the rounding prints the decimals that show it (on all ten pages, the evidence panel and the debt issuer table); a fault
in the supporting pages is shown; the tracking table names the sign of each gap column; the sheets drop only the text with a rank
word and take a share's unit from the model; the deck picker names the sections that compute each set of pages. A limit of the
CIO pages is breached only above it (decision D270): a figure exactly at the limit, at the two decimals the verdict is decided
at, is inside it, for the stock, sector, fund-house, scheme and issuer limits alike, and a share printed beside a limit, at two
decimals at most, never reads against that verdict. The data and methodology page reads the cost's coverage on the facts the
cost pages read (the funds the cost section prices by an expense ratio: read where the ratio is disclosed, not read where a fund
with no ratio is counted at nil), so every page that states a coverage of one reading states the same figure or names its base.

## How an observation is made

- **One engine** (`app/src/insights/`): the facts of the scope are computed once from the dashboard's own model; 25 tests
  (`tests/cio-*.ts`: allocation against the profile's bands, concentration by holding, issuer, fund house and sector, overlap and
  funds doing the same job, laggards against benchmark and peers, cost, liquidity of cash-like funds, data checks on the returns
  on file) each return findings with their figures, base, coverage and evidence rows.
- **Selection** (`select.ts`): findings are sized and ordered, small matters stay off the page, related findings can be folded
  into one item, and several fund houses above the cap are one item that names each house with its own share and amount (D264).
- **Language** (`language/`): each sentence is built from a clause bank, never free text. A lint (`language/lint.ts`) refuses,
  among others, an unfilled template mark, a share printed on two different bases, a figure repeated in two sentences, an
  inference that is not marked as one, and a paragraph over its length. A reading made from the same
  returns as another is said to be so; "against its category" is said only where every fund named rests on a category rank.
- **Missing data** is never estimated (rule 3): a test that lacks an input does not fire; it states the gap, and a figure that
  covers part of the value concerned states its coverage.
- **Scope:** every figure is computed from the scope on screen (family, client or advisor); a client's page never carries another
  client's figure.

## Checks

- Unit tests for every test of the engine, the selection, the language lint and the pages; ten synthetic books (the two parity
  books and eight representative portfolios, each built around one matter) pin the page texts; the deck and workbook pins.
- The figures on the screen, the slide and the sheet are the same view-model; the evidence rows are compared with the findings'
  own figures.
- One independent review of code and finance for each round; its follow-ups are either fixed here or listed below.

## Open follow-ups

- Page 1's order when a direct-share concentration and a fund-house cap are both present: the overlap finding is to be sized by
  its overlapped money, measured on all ten books before it is kept (delegated decision D267).
- The cost section assumes a fee for a PMS only when its match is confirmed; a PMS matched as proposed is counted with neither a
  disclosed nor an assumed fee, and the page says so. A change request of its own.
- The same pages on the current dashboard are a separate change request.
- How a cell with no figure looks on screen (a dash with a small reason code) against the slide (the code in brackets) is the
  owner's to rule (review V-207 F6).
- A figure beside a limit in rupees or basis points (the cost ceiling, the minimum ticket, the sub-scale floor) keeps its usual
  rounding: [KI-539](../KNOWN_ISSUES.md).
