# CR-0019: a fund's own risk record, shares in the Rebalancing Impact, commodity-sector funds, speed, two more Market Update slides

- **Asked:** 18 Dec 2026, the owner, in four messages: the points listed for the current dashboard to be changed; the page opens
  slowly; two "Recent Market Updates" slides to be added as editable slides, "last after the current market update slides", with
  one sentence corrected by him ("October 2026").
- **Status:** built on `feat/live-cr0019`; goes live only on the owner's "publish". The new dashboard's part goes out on his
  "release".
- **Review:** one independent review of the figures and the speed changes (code and finance together): go, with follow-ups, all
  taken up in this change.

## What changes on the current dashboard

1. **MF Analysis reads a fund's own risk record** on the tab, its slide, the verdict and the drafted rebalancing rationale: the
   record whose words name the same fund, whatever the plan, option or spelling. A Regular plan does not take a Direct plan's
   record. A fund without a record of its own shows dashes. A renamed scheme reads the record of its present name, and where the
   risk data still files the record under the former name, that record; the fund's age is taken from the same record. The
   drafted rationale applies the same five-year gate as the tab. The rule is the new dashboard's (`app/src/engine/mf-analysis.ts`);
   over all 3,968 fund names of the embedded data the two dashboards pick the same record.
2. **The renamed-scheme list has one more line:** ICICI Pru Healthcare Fund is the former Pharma Healthcare & Diagnostics (P.H.D)
   Fund (same fund house, same inception date in the data). Both plans read that record.
3. **Rebalancing Impact** (screen and slide): a company, sector or issuer that is in the top list on one side of the plan only
   shows its share of the whole look-through on the other side. Rows are the two top lists, ordered by the larger share.
4. **Equity look-through and overlap:** an equity fund of commodity-sector companies ("Commodities" in its name) is looked
   through as any other equity fund: nine names of the embedded data. A fund that holds a commodity itself (gold, silver,
   bullion, precious metals, or the base file's Commodity asset class) stays out, as before. The asset allocation, the
   performance grouping and the debt analytics are unchanged.
5. **Speed, with no change to any figure, text or file:** a deck or a single slide is written with the zip library's 0 ms pauses
   sent through a message channel (sample book: 10.1 s to 1.3 s; a book of 300 holdings: 36.9 s to 6.7 s); the working copy of the
   reference data is made part by part on first use, not while the page opens (opening: 1.4 s to 1.2 s on the test PC, 9.5 s to
   7.6 s at one sixth of its speed). Proof: the engine's result, every section's text and every part of the decks and the
   workbook are equal before and after for three books, apart from the files' own time stamps.
6. **Market Update slides 7 and 8:** the two "Recent Market Updates" slides, after the six monthly ones: a table of four
   countries with an arrow per value (direction and colour kept separately) and bullets with bold and raised text. Every cell,
   arrow, bullet, source line and the note can be edited on the Market Update tab; the deck builds a PowerPoint table and text,
   never a picture. `buildtools/build_market.js --recent` reads the two-slide deck or the month's input file
   (`buildtools/inputs/recent-market-2026-12.json`).

## What changes on the new dashboard

- The same two slides in section 8 and in the deck (C-04), from the page's own data block (`data/refdata/MARKET_UPDATE.json`,
  eight slides).
- MF Analysis takes the record filed under a former name where a fund has none under its present name, and the renamed-scheme
  list's new line.
- The comparison of the two dashboards (`tests/parity`) has nine fewer entries in its ledgers: the two pages now agree there.

## Measured, both ways

- MF Analysis, equity names of the embedded data, tab: 116 Regular and 80 Direct names show dashes after the change, 3 and 11 read
  another record; then two names (ICICI Pru Healthcare Fund, both plans) read the record of the former name. Lists were kept with
  the review.
- Look-through: nine names change class, all equity funds of commodity-sector companies; no gold or silver name moves.

## Sized, not built (speed)

Reference data read through `JSON.parse`; the libraries placed after the page's shell; one render of Analytics per file load in place
of two; chart creation batched after the page is written; the post-rebalancing review computed only when a plan exists. Each needs its
own proof that no output changes.

## Tests

`tools/regression/CR-0019-figures.js`, `CR-0019-speed.js`, `CR-0019-recent-market.js`; `tests/exports/pptx/c04-recent-market.test.ts`;
`tests/unit/views/mfa-products.test.ts`; `tests/parity`.

## Patch scripts

`tools/patches/2026-12-18-cr0019-figures.js`, `2026-12-18-cr0019-speed.js`, `2026-12-18-recent-market-updates.js`. Applied in
this order to the page of the previous change they give the page of this change byte for byte.
