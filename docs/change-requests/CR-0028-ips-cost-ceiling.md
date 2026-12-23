# CR-0028: the IPS cost row against its ceiling, one rule on both dashboards

- **Asked:** 23 Dec 2026, the owner's answer on KI-546 (review V-219): "Above 75 is a breach". The Portfolio Cost row is judged on
  the figure as computed, as the current dashboard's IPS tab judges it: 75.2 basis points against Max 75 bps is above the ceiling;
  exactly 75 is inside.
- **Status:** in review; built on `fix/ips-cost-ceiling` from `release/batch-5` (W-251). Goes live only on the owner's word.
- **Why:** one rule for one row on both dashboards, and a printed figure on the side of its verdict.

## The rule (both dashboards)

| What | Rule |
| --- | --- |
| The verdict | the cost as computed against the profile's ceiling: above it is a breach, on it or under it is inside |
| Portfolio Actual (IPS tab, IPS slide) | whole basis points; when the whole figure would sit on the ceiling while the cost is above it, the first of one to four decimals that prints it above (KI-539's rule): 75.2 prints "75.2 bps", 75.49 "75.5 bps", 75.0001 "75.0001 bps" |
| Status | "Within", or the distance above the ceiling: two decimals, or the first of three or four that is not nil ("+0.0001 bps") |
| CIO pages | CIO-H2C reads the row's verdict and figure, as before; the cost page's line on the disclosed part prints the total on the row's side |

The share and years rows keep their rules. Known limit, as KI-539's: a cost above the ceiling by under 0.00005 basis points
prints "75.0000 bps".

## Where

- **New dashboard:** `app/src/engine/ips.ts` (`ipsDeviation`, basis points on the value as computed), `app/src/views/ips-vm.ts`
  (`ipsActualText` with the row's band, `ipsStatusText`), `app/src/insights/pages-stage2.ts` (the cost page's line on the
  disclosed part). Section 2's IPS table, slide C-12 and the CIO pages read these.
- **Current dashboard:** `tools/patches/2026-12-23-w251-ips-cost-ceiling.js`: in the UI script's `window.getIPSData`, `fmtActual`
  takes the row's band and `getDeviation` prints a distance in basis points that is never nil; `renderIPS` and the exporters'
  "ips" slide hand `fmtActual` the band. Its verdict is unchanged. The insights bundle is rebuilt from `app/src`
  (`tools/patches/assets/insights-60ca9336.js`) and swapped by the same script; it differs from `insights-5b7d0cc8.js` in one line,
  `ipsDeviation`'s basis-point branch, which this page's adapter never reaches (it calls `ipsDeviation` only for the four
  allocation rows, in percent; the cost row it judges itself, on the value as computed). No CIO text of this page moves.
- **Readers of the row:** the IPS tab and the IPS slide on each dashboard, and the CIO pages (CIO-H2C, the cost page). No
  workbook sheet prints the IPS row.

## Measured

On the repository's test books (56 books of the IPS parity test, the hard IPS books and the both-dashboards books; each plan; the
family and each client: 302 scopes), the new dashboard's verdict moves where a cost is under half a basis point above a ceiling it
offers (50, 75, 110): the family-a book and its variants at Sample Client A (Direct plan, 75.16 against 75), the family-b book at
Sample Client Y (Direct, 75.25), the total-rows variant at the family (Regular, 110.35 against 110) and the hard book H2 (Direct,
50.45 against 50). Each reads above the ceiling on both dashboards.

## Tests

`tests/integration/w251-ips-cost-ceiling.test.ts`: one synthetic fund whose ratio the analyst sets, at 74.9, 75, 75.0001, 75.2,
75.49, 75.5 and 76 basis points, on both dashboards whole (the new dashboard's store, its IPS view-model, slide C-12 and its CIO
pages with stages 2 and 3; the current page's own UI script, its IPS tab, its deck's IPS slide and CIO page, and its CIO pages):
the same figure and status on the two IPS tabs and slides, and every CIO sentence on the cost against the ceiling states the
row's verdict and prints its figure. On the code before this change three of the seven fail (75.0001, 75.2, 75.49).
`tests/parity/ips.parity.test.ts` compares the current page's figure printed with the row's band, as its tab prints it.

## Changes

- Commits on `fix/ips-cost-ceiling` (W-251). `index.html`: release/batch-5's page `E1F31C84F471B01997191C73D1AF38F3` +
  `2026-12-23-w251-ips-cost-ceiling.js` → `232A15502821CB0AD8524D6EE709FD13` (15,870,478 → 15,871,750 bytes, SHA-256
  `643cd986313ee4d6249dcc8bb104928ff51653d8abab6178dc553aed5ff1c82c`); a second run writes nothing.
- Records: KI-546 closed, CHANGELOG.
