# CR-0028: the XIRR of a row of several holdings is the XIRR of their pooled transactions, on both dashboards

- **Asked:** 22 Dec 2026, the owner's rulings "Compute a true XIRR" and "Covered part above 90%" (KI-535).
- **Status:** built on `feat/sleeve-xirr`, on `release/batch-4`; both dashboards; in review; goes live on the owner's
  "release".
- **Review:** the financial-domain review before Gate B (CLAUDE.md rule 7).

## The rule (both dashboards)

1. **Which rows.** The asset class rows, the product rows under them and the Grand Total of each client's holdings table, on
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
6. **No average under the XIRR label.** The value-weighted average of the holdings' XIRRs is no longer shown on any of these
   rows, with or without the IRR file.
7. **The Grand Total** follows the same rule over the client's holdings. The since-inception XIRR of the client and the
   family, with redeemed instruments, stays on the Fund IRR sheet (OD-4), and the client note says the instruments in no
   row of the sheet count there.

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
A client with a fully redeemed scheme: on the reviewer's case the Grand Total is 14.48% (the schemes held today), where the
Fund IRR sheet's since-inception figure is 22.25%. The owner ruled on 23 Dec 2026 ("Only schemes held today"): the Grand Total and the asset class rows are the XIRR of the schemes held today,
as built; the Fund IRR sheet keeps the since-inception figure.

## Decisions for the Moderator to overturn

- The BMXIRR follows the XIRR's rule (the rulings name the XIRR).
- The Grand Total is the holdings' pooled XIRR; on the current dashboard it was the client's XIRR over all its flows, the
  redeemed instruments' included, which stays on the Fund IRR sheet.
- Instruments that are redeemed or join no holding are on no row (before, the current dashboard placed them by the file's
  asset and product labels).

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
On `release/batch-5` the side-by-side kit (`tests/side-by-side/legacy.ts`) reads a client's transaction XIRR and BMXIRR from
the Fund IRR sheet's client row, for a client the page joins (exactly or by a name variant, KI-032), and no longer from
the client's Grand Total row, which is now the pooled XIRR of the schemes held today. On release/batch-5's page the kit
reads the same clients and the same figures either way.

## Follow-up (not in this change)

Recorded as known issues, not built (review V-217):

- KI-547: the AI Analyst's merged positions and the contribution lines keep a value-weighted Fund XIRR (the additive
  contribution needs it); they are not yet labelled as such.
- KI-548: an instrument whose benchmark gives no rate leaves the pooled benchmark only; its fund flows stay in the pooled
  XIRR, so the two can rest on different shares (stated by the per-side note).
- KI-549: the reason for a row with a negative market value reads "or none" on the new dashboard only.
