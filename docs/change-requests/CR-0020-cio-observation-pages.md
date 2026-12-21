# CR-0020: CIO observation pages on the new dashboard (pages 1 and 2)

- **Asked:** 18 Dec 2026 (the owner's order for a CIO-grade reading of a portfolio: what needs attention, what is right, what
  must be confirmed first, each traceable to its evidence).
- **Status:** in review; built on a working branch and brought to `main` as one squashed change with its review fixes
  (`release/cio-pages-r7`). New dashboard only: `index.html` and `data/` are unchanged.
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
- The same pages on the current dashboard, and the supporting pages (fund quality, cost, debt, PMS and AIF), are separate change
  requests.
