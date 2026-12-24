# CR-0028: the XIRR of an asset or product row of several holdings is the XIRR of their pooled transactions, on both dashboards

- **Asked:** 22 Dec 2026, the owner's rulings "Compute a true XIRR" and "Covered part above 90%" (KI-535); 23 Dec
  2026, "Only schemes held today" (the sleeve rows) and then, for the Grand Total row, "Keep the Grand Total as it is today".
- **Status:** built on `feat/sleeve-xirr`, joined to main `352eabec`; both dashboards; in review; goes live on the owner's
  "release".
- **Review:** the financial-domain review before Gate B (CLAUDE.md rule 7).

## The rule (both dashboards)

1. **Which rows.** The asset class rows and the product rows under them of each client's holdings table, on
   the screen, the client sheets of the workbook and the client holdings slides of the deck; and the SWOT sentences that
   name a sleeve's XIRR (the standout sleeve, the largest sleeve that caps upside).
2. **A row of one holding** shows that holding's XIRR and BMXIRR, as the holding's own row does.
3. **A row of several holdings** shows the XIRR of the pooled transactions of its holdings that have transactions in the
   IRR file: every flow of those holdings' instruments, on its own date, and the closing values on the file's date, solved
   once (actual/365, the same solver as the Fund IRR sheet). An instrument held in two folios of the row is pooled once.
   The BMXIRR is the same over the benchmark flows.
4. **Coverage by market value.** The share is the market value of the row's holdings that have transactions over the row's
   market value. At 100% the figure is shown. From 90% up to 100% the figure is shown with its share stated: the cell
   carries the partial marker and the dagger, and the dagger note names the row and its share (rounded down, so 99.6% reads
   99%). Under 90% the cell is blank and the note gives the share and says it is under 90%.
5. **No figure, with the reason, where:** no IRR file is loaded; none of the row's holdings has transactions; the share is
   under 90%; the pooled flows give no rate of return (flows of one sign, or one date, or no root); a holding on the row has
   a market value below zero or the row's market value is zero (NOT COMPARABLE). The rows of one reason share one note.
6. **No average on these rows.** The value-weighted average of the holdings' XIRRs is not shown on an asset or product row,
   with or without the IRR file.
7. **The Grand Total is not one of these rows** (the owner's ruling of 23 Dec 2026, "Keep the Grand Total as it is today"). It
   is what it is on main, on each dashboard: with the IRR file the client's XIRR and BMXIRR over all its transactions,
   redeemed instruments included (on the new dashboard blank with the reason where the file's flows do not cover all of the
   client's holdings, that dashboard's own rule); without a file, or for a client the file does not hold, the holdings'
   figures weighted by market value, with the share of value stated where a holding has none. It has no 90% test. So it is
   not the pool of the rows above it, and the caption and the notes say which figure it is.

Unchanged: each holding's own row; the Fund IRR sheet and its outputs; the CIO sleeve returns (already the XIRR of pooled
flows); the AI Analyst's merged positions and the contribution lines, which keep their value-weighted figures (follow-up
below).

8. **Round 2 (review V-217).** (a) The 90% test is made in whole paisa of market value (integers), so a share of exactly
   90.00% is shown and 89.9991% is not; the printed share always agrees with the verdict (shown 90% to 99%, refused 89% or
   less). (b) A holding counts as covered on a side only when its own flows on that side give a rate: a purchase with no
   Closing row is not pooled into the XIRR, and an instrument whose benchmark flows give no rate leaves the pooled
   benchmark (OD-4, D14, as the Fund IRR sheet does). Each side has its own share; where the benchmark side's differs, the
   dagger note names it ("Equity BMXIRR on 92% of its value"). Where a holding's transactions give no rate, the reason says
   so ("the transactions of 1 of its holdings give no rate of return, so they do not count").

9. **The two SWOT sentences that rank the sleeves (round 7; D277, the Moderator's decision of 24 Dec 2026).** S6 (the
   standout performer) and O9 (the largest sleeve, which caps upside) are stated only when the asset class sleeves that have
   a figure hold at least 90% of the scope's market value: the owner's 90% cover rule, by value, in whole paisa, exactly 90%
   counted. Below that neither is printed, and no other sentence takes its place. When they are printed their words and
   their other thresholds are as on main. A sleeve has a figure for a sentence when it has what the sentence compares: an
   XIRR and a BMXIRR for S6, an XIRR for O9. The whole of a sleeve with a figure counts, its own share being stated in the
   sentence below 100%.

## Hand-worked cases (`tools/sleeve-xirr-book.js`, synthetic)

Two schemes, each bought for 100 a year and two years before the file's date, closing 241 together: 100 x^2 + 100 x = 241,
x = 13.0951%. The same two beside a third holding of no transactions at 93.05% of the value: 13.0951% with "93%"; at
85.16%: blank, "under 90%". One holding: its own 10.0000%. A sleeve held under a year: 10.9479% annualised. A switch from
one scheme of the sleeve to the other: the two switch rows cancel, sqrt(1.26) - 1 = 12.2497%. Flows of one sign: blank. Both
dashboards give these figures, shares and blanks (`tests/parity/sleeve-xirr.parity.test.ts`,
`tools/regression/CR-0028-sleeve-xirr.js`). Round 2: exactly 90.00% (0.01 and 0.26 Cr with transactions, 0.03 Cr without):
26.9428% with "90%"; 89.9996%: blank, "89%"; a purchase with no Closing row beside a holding at 10%: 50%, blank with the
reason (round 1 showed -29.1695% at 100%); a benchmark with no Closing row on a small holding: the XIRR at 100%, the BMXIRR
10% on 92%; a family of two clients: the family's Equity sleeve pools their schemes (13.0951%, benchmark 9.6872%), and the
SWOT's S6 and O9 read the same figures on both dashboards.

## Measured both ways (CLAUDE.md rule 4)

The current dashboard before (`4d1d2ca7`) and after round 2, on the test books family-a, sweep-1, real-names, folios, lakh
and the case book, each with and without its transactions file (262 rows of several or one holding): 100 rows change, every
one from a figure to a blank. With a transactions file, the nine rows of the 85%, 89.9996% and no-Closing cases go blank; no
row of the other books changes, and no shown figure moves. Without one, 91 rows of several holdings that showed the
holdings' value-weighted average go blank with the reason. The new dashboard gives the same rows (the parity test). On
KI-048's regression book round 2 moves three rows: a Grand Total BMXIRR 11.5253% to blank, an Equity XIRR 12.4641% to
16.7630% and a Grand Total XIRR 11.2433% to 14.5469% (holdings whose own flows give no rate are no longer pooled).
These counts are round 2's, with the Grand Total on the sleeve rule; the Grand Total rows among them are back to main's values.
A client with a fully redeemed scheme: on the reviewer's case the schemes held today give 14.48% and all the transactions
22.25%. The sleeve rows are the first figure ("Only schemes held today"), the Grand Total the second, as the Fund IRR sheet.

**The Grand Total against main `0d8bef7c`:** on the nine side-by-side books and the two case books, with and without the
transactions file (53 client tables), every Grand Total XIRR and BMXIRR equals main's on each dashboard, and every asset,
product and holding row equals round 5's (`2c39c37f`).

**The SWOT sentences S6 and O9 (round 7),** on 56 test books (the side-by-side books and the case books with and without
their transactions file, the base-file fixtures without one), the family's SWOT, sentences printed:

| | main `460275e1` | round 6 (`847680a6`) | now |
|---|---|---|---|
| Current dashboard | S6 42, O9 20 | S6 19, O9 1 | S6 2, O9 1 |
| New dashboard | S6 46, O9 22 | S6 21, O9 1 | S6 2, O9 1 |

Most of these books have no transactions file, so their largest sleeve, of several holdings, has no figure. The three
sentences printed now are on the two books whose transactions cover them, the same on both dashboards, with the sleeve rule's
figures. On the new dashboard's client and advisor scopes: main S6 184, O9 30; round 6 S6 108, O9 7; now S6 66, O9 7.

**Why few of these sentences print without a transactions file:** an asset class of several holdings then has no transactions to
pool and so no figure, and the 90% cover is met only where nearly all the value is in asset classes of one holding each.
The representative CIO book 8 (Rs 25 Cr, no file) is such a case: Commodity 32% and Debt 20%, one holding each, have a figure
and Equity 48%, three funds, has none, so the cover is 52% and S6 is not printed. With the same equity in one fund every
asset class has a figure and S6 prints in main's words (`tests/unit/insights/representative/rep-8.test.ts`).

## Decisions for the Moderator to overturn

- The BMXIRR follows the XIRR's rule (the rulings name the XIRR).
- The product rows follow the asset class rows (the ruling of 23 Dec 2026 names the Grand Total row only).
- The SWOT sentences S6 and O9 name an asset class's XIRR, so they read the asset class rows' rule, not the Grand Total.
- S6 counts a sleeve with an XIRR and no BMXIRR as one without a figure, because it cannot be compared (D277 does not say).
- Instruments that are redeemed or join no holding are on no asset or product row (before, the current dashboard placed them
  by the file's asset and product labels); they count in the Grand Total, and the client note says so.

## Patch script and tests

`tools/patches/2026-12-22-cr0028-sleeve-xirr.js` (engine, exporters and UI captions) and
`tools/patches/2026-12-23-cr0028-sleeve-xirr-round2.js` (round 2: the rule's three corrections); the insights bundle rebuilt
(`insights-049c37c2.js`: the holdings captions; on `release/batch-5`, `insights-fe188727.js`, the same change on that
release's bundle). New dashboard: `app/src/engine/returns/sleeve-xirr.ts`,
`holding-returns.ts` (`holdingFlowIndexOf`), `review-returns.ts`, `engine/aggregate/holdings-sheet.ts`, `views/holdings.ts`,
`views/swot-vm.ts`, `observations/swot.ts`, `exports/pptx/screen-deck.ts`, `ui/wiring.ts`. Tests: the parity test above,
the unit tests of the holdings sheet, the holdings view, SWOT, holding returns and negative totals; the regressions KI-048,
KI-032 and the smoke review read the rule; the holdings-sheet ledger drops HS-05. Round 2: `tests/unit/returns/sleeve-xirr.test.ts`
and an M1-style test in the holdings view test; the CIO step 2 pins (25 digests, 5 more in UTC) and the deck and workbook
pins of five integration files re-pinned (no page text, view-model or section 4 digest moved). `irrHookFrom` is removed.
Round 3: `tools/patches/2026-12-24-cr0028-sleeve-xirr-round3.js` puts the Grand Total back on the current dashboard and words
the captions and notes; it is dated a day after round 2 so that it sorts after every script on main, and it needs both
earlier CR-0028 scripts. Those two and main's `2026-12-23-w251-ips-cost-ceiling.js` give the same bytes in either order. The
bundle is `insights-e486d489.js`. On the new dashboard `computeHoldingsSheets` takes a Grand Total hook (`grand`) and
`buildHoldingsVM` the review's returns. The ledger's HS-05 is back for the Grand Total row. The side-by-side kit reads a
client's XIRR from the Grand Total row again, as on main, and also stops if it is not the Fund IRR sheet's client row. Test:
`tests/parity/grand-total.parity.test.ts` with `grand-total-pins.json`.
Round 7: `tools/patches/2026-12-24-cr0028-sleeve-xirr-round4.js` (the 90% cover of S6 and O9; after the three scripts above in
file-name order) and `observations/swot.ts` (`sleevesRankable`); the insights bundle does not change. Test:
`tests/parity/swot-sleeve-cover.parity.test.ts`, on both dashboards.

## Follow-up (not in this change)

Recorded as known issues, not built (review V-217):

- KI-547: the AI Analyst's merged positions and the contribution lines keep a value-weighted Fund XIRR (the additive
  contribution needs it); they are not yet labelled as such.
- KI-548: an instrument whose benchmark gives no rate leaves the pooled benchmark only; its fund flows stay in the pooled
  XIRR, so the two can rest on different shares (stated by the per-side note).
- KI-549: the reason for a row with a negative market value reads "or none" on the new dashboard only.
