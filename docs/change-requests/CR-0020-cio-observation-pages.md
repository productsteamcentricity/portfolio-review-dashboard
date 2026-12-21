# CR-0020: CIO observation pages on the new dashboard and the current dashboard (pages 1 and 2)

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

## The current dashboard (part B; in review)

- **Status:** built on a local branch (`feat/cio-live-r4`), stacked on CR-0027; it waits for CR-0027 and for the owner's word
  before a pull request. The new dashboard's pages above are unchanged by it.
- **Where:** "Portfolio Observations" opens the Portfolio Update section and "Funds doing the same job" follows the Overlap tab;
  both are in the right-hand list and the slide picker. The scope is the page's look-through scope (Family Level or one client,
  the Analytics tab's buttons, also on page 1); the IPS profile is the IPS tab's and the cost the cost section's. In the deck,
  page 1 is the first slide of Portfolio Update and page 2 follows the Overlap Matrix; the workbook ends with the new
  dashboard's two sheets.
- **One engine:** the new dashboard's engine, its selection, language and view-models are built into the current page's engine
  block as `ENGINE.insights` (`tools/patches/2026-12-21-cr0020-cio-engine.js`; the bundle `tools/patches/assets/`, built by
  `scripts/build-insights-legacy.mjs` in ES2015 syntax, a fresh build checked equal in CI). Only the adapter differs
  (`app/src/insights/legacy-adapter.ts`): it copies the current page's own figures into the engine's facts.
- **The allocation rows** (equity, debt, REITs and InvITs, commodities) are read by the one rule both IPS tables use (CR-0027:
  market value with each hybrid's equity and debt sleeve, the debt sleeve at most what the equity sleeve leaves; a hybrid with
  no split on file and a holding with no asset class on no row, both amounts stated under the IPS table). The adapter imports
  it from `app/src/engine/ips.ts` (`allocationBasisOf`, `allocationShares`) on the page's own holdings and sleeves, so the
  pages print the rows of the page's own IPS tab and of the new dashboard's.
- **Returns:** a fund is read against a benchmark only where the new dashboard's performance table names one for its category
  (`app/src/engine/returns/performance.ts` `namesBenchmarkFor`); otherwise no reading is made against a benchmark and the
  reason is named. A client's funds are read in the family's performance sheet, as on the new dashboard.
- **Holdings:** rows of one client, instrument, product and distributor are one holding, as both readers make them (two or three
  folios of one scheme): its value and invested value summed (the invested value only when every folio has one), its XIRR
  weighted by market value, its earliest purchase date. The adapter imports the new reader's arithmetic
  (`app/src/ingest/merge-folios.ts`), so no two rows share one holding id (W-239). A Direct plan beside the Regular plan, a
  segregated portfolio beside its scheme and one scheme held by two clients stay separate holdings.
- **The screen and the deck:** each item with its evidence, an edit and an "In the deck" tick, as on the new dashboard. The
  earlier observation cards sit collapsed under one heading; while page 1 is in the deck their slides are left out, and
  ticking Observations in the slide list adds them (D262). The foot of the slides names the scope and the date. Page 2's
  slides carry every category and every fund, each row measured, what does not fit continuing on the next slide; the first
  six pairs and companies print with a line saying how many of how many.
- **Browsers:** the two tabs need Edge or Chrome 79, Firefox 68 or Safari 14, or a later version (KI-543). On an older browser the
  two tabs say that the CIO pages could not be loaded, the earlier cards are not collapsed, and every other tab, slide and sheet
  is byte for byte as on the page without these pages (`tools/cio-load-probe.js`, also run on the base page).
- **Edits, ticks and evidence** are family data: loading another family's file or removing the file clears them (KI-001;
  `tools/browser-checks/family-isolation.js` names the two tabs, and the regression runs the same check headless).
- **Parity with the new dashboard** (`tests/parity/cio-pages.parity.test.ts`, `cio-pages-ledger.json`): on every scope the
  current page offers (the family and each client) of both parity books and of a book with a scheme in two folios and another in
  three, the two pages print the same items, figures and order, the evidence panels equal, apart from two recorded differences:
  the equity coverage the sector item reads (CP-04, KI-542), and the high-grade share of credit, which the current page has no
  rating bucket for and does not state (CP-07). The new dashboard's adviser scopes have no counterpart on the current page.
  The holdings and their returns equal the new dashboard's field by field on every scope (`tests/parity/cio-folios.parity.test.ts`).
- **Checks:** `tools/regression/CR-0020-cio-pages.js`; `tests/parity/cio-live-ips.test.ts` (no CIO sentence contradicts the
  same scope's IPS rows, or the IPS and Asset Allocation slides of the same deck); the adapter and deck-plan unit tests.

## Open follow-ups

- Page 1's order when a direct-share concentration and a fund-house cap are both present: the overlap finding is to be sized by
  its overlapped money, measured on all ten books before it is kept (delegated decision D267).
- The cost section assumes a fee for a PMS only when its match is confirmed; a PMS matched as proposed is counted with neither a
  disclosed nor an assumed fee, and the page says so. A change request of its own.
- The supporting pages (fund quality, cost, debt, PMS and AIF) are separate change requests.
- The current dashboard: the coverage base of the sector item differs between the dashboards (KI-542).
