# CR-0029: the IPS cost row against its ceiling, one rule on both dashboards

- **Asked:** 23 Dec 2026, the owner's answer on KI-546 (review V-219): "Above 75 is a breach": 75.2 basis points against Max 75 bps
  is above the ceiling; exactly 75 is inside. Round 2 (the same day, review V-220, the Moderator's D273): the cost is judged at four
  decimals of a basis point, the finest the row prints, so a weighted cost of ratios all on the ceiling is on it.
- **Status:** published on 23 Dec 2026 (PR #283, main `0d8bef7`) on the owner's word; built on `fix/ips-cost-ceiling` from
  `release/batch-5` (W-251).
- **Why:** one rule for one row on both dashboards, and a printed figure on the side of its verdict.

## The rule (both dashboards)

| What | Rule |
| --- | --- |
| The verdict | the cost at four decimals of a basis point against the profile's ceiling: above it is a breach, on it or under it is inside (at Max 75: 75 and 75.00004 inside; 75.0001 and 75.2 above). The exact cut: the four-decimal rule puts the cut between 0.00003 and 0.00005 basis points above a ceiling of up to 200 bps, nearer the ceiling the higher the ceiling is; above a higher one it is 0.00003 (KI-555, the addendum below) |
| Portfolio Actual (IPS tab, IPS slide) | whole basis points; when the whole figure would sit on the ceiling while the cost is above it, the first of one to four decimals that prints it above (KI-539's rule): 75.2 prints "75.2 bps", 75.49 "75.5 bps", 75.0001 "75.0001 bps" |
| Status | "Within", or the distance above the ceiling from the four-decimal figure: two decimals, or the first of three or four that is not nil ("+0.0001 bps") |
| CIO pages | CIO-H2C reads the row's verdict and figure; its distance above is the row's where four decimals would not show the exact one; the cost page's line on the disclosed part prints the total on the row's side |

The share and years rows keep their rules.

## Where

- **New dashboard:** `app/src/engine/ips.ts` (`ipsDeviation`, `roundBp4`), `app/src/views/ips-vm.ts` (`ipsActualText` with the
  row's band, `ipsStatusText`), `app/src/insights/tests/cio-h2c.ts` (the distance above), `app/src/insights/pages-stage2.ts` (the
  cost page's line on the disclosed part). Section 2's IPS table, slide C-12 and the CIO pages read these.
- **Current dashboard:** `tools/patches/2026-12-23-w251-ips-cost-ceiling.js`: in the UI script's `window.getIPSData`,
  `getDeviation` judges the cost row at four decimals of a basis point and prints its distance as above, and `fmtActual` takes the
  row's band; `renderIPS` and the exporters' "ips" slide hand `fmtActual` the band. The insights bundle is rebuilt from `app/src`
  (`tools/patches/assets/insights-e5ee69b0.js`) and swapped by the same script: its adapter judges the cost row as the tab does
  (`app/src/insights/legacy-adapter.ts`, through `ipsDeviation`), and CIO-H2C and `ipsDeviation` are the new dashboard's.
- **Readers of the row:** the IPS tab and the IPS slide on each dashboard, and the CIO pages (CIO-H2C, the cost page). No
  workbook sheet prints the IPS row.

## Measured

On the repository's test books (56 books of the IPS parity test, the hard IPS books and the both-dashboards books; each plan; the
family and each client: 302 scopes), the new dashboard's verdict moves where a cost is under half a basis point above a ceiling it
offers (50, 75, 110): the family-a book and its variants at Sample Client A (Direct plan, 75.16 against 75), the family-b book at
Sample Client Y (Direct, 75.25), the total-rows variant at the family (Regular, 110.35 against 110) and the hard book H2 (Direct,
50.45 against 50). Each reads above the ceiling on both dashboards. Judging at four decimals moves no verdict of these books on
the current dashboard.

## Tests

`tests/integration/w251-ips-cost-ceiling.test.ts`: one synthetic fund whose ratio the analyst sets, at 74.9, 75, 75.00004, 75.0001,
75.2, 75.49, 75.5 and 76 basis points, and two funds (Rs 13,700 Cr and Rs 6,300 Cr) whose ratios are both on the ceiling, at 50,
60, 75, 90 and 110 basis points, on both dashboards whole (the new dashboard's store, its IPS view-model, slide C-12 and its CIO
pages with stages 2 and 3; the current page's own UI script, its IPS tab, its deck's IPS slide and CIO page, and its CIO pages):
the same figure and status on the two IPS tabs and slides, and every CIO sentence on the cost against the ceiling states the
row's verdict and prints its figure. The two-fund books come to a weighted cost a hair above the ceiling at 50, 60 and 90 in
binary arithmetic; both pages read them inside. `tests/parity/ips.parity.test.ts` compares the current page's figure printed with
the row's band, as its tab prints it.

## Changes

- Commits on `fix/ips-cost-ceiling` (W-251, rounds 1 and 2). `index.html`: main's page `E1F31C84F471B01997191C73D1AF38F3` +
  `2026-12-23-w251-ips-cost-ceiling.js` → `DF9D2CEC6ED46AAC0A7534B31C10438A` (15,870,478 → 15,872,275 bytes, SHA-256
  `45bb1a2ec702e55603b76eef6c06432f0871fd75d1b3a2b43bebe9924cc34a29`); a second run writes nothing.
- Records: KI-546 closed, KI-550 opened (the share rows on the current dashboard), CHANGELOG.

## Addendum, 25 Dec 2026: the rule at every ceiling from 1 to 1000 bps (KI-555, W-256; in review)

- **The rule is unchanged** and covers the whole range the new dashboard accepts for an analyst's own ceiling: on the ceiling is
  inside, a weighted cost of ratios all on the ceiling is on it, 0.0001 basis points or more above it is a breach.
- **How:** `roundBp4` (`app/src/engine/ips.ts`) is handed the ceiling the cost is judged against. The allowance it adds before it
  rounds is a ten-millionth of the figure; against a ceiling above 200 bps, which only an analyst enters, it is held at a fifth of
  the last decimal, what it is at 200 bps.
- **Against a ceiling of up to 200 bps, so at every profile's (50 to 110),** the verdict, the printed cost and the printed distance
  are unchanged for every cost from 0 to 1000 bps, and the two dashboards print the same. Measured against the functions of main
  `39657d0` and the current page's own code: every step of 0.000001 basis points within 0.1 of each profile ceiling, and 2,000,000
  random costs in each of nine bands from 0 to 1000 bps: no difference.
- **The cut above a ceiling,** in basis points:

| Ceiling | 50 | 75 | 110 | 200 | 500 | 1000 |
| --- | --- | --- | --- | --- | --- | --- |
| Cut | 0.000045 | 0.0000425 | 0.000039 | 0.00003 | 0.00003 | 0.00003 |

- **Current dashboard:** its ceilings are its profiles' five (50, 60, 75, 90, 110), with no field for another, so its IPS tab's own
  code is unchanged. Its insights bundle holds the same function and is rebuilt (`insights-0faf2632.js`), swapped by
  `tools/patches/2026-12-25-w256-ips-cost-ceiling-range.js` and `2026-12-25-w256-ips-cost-ceiling-range2.js`. `index.html`:
  `77FC6BF57297A467856CB34517FF44E0` → `75C6A78BC65B0E59346D86ABFBDB8510` (15,879,773 → 15,879,867 bytes, SHA-256
  `1c3da7f01d17893758c3bfcc1f937a497ab551b03c5e7a33d4da1baa5f3045b9`); a second run writes nothing.
- **Tests:** `tests/unit/engine/ips-cost-ceiling-range.test.ts` (every ceiling from 1 to 1000 bps, weighted costs on each, and the
  rounding against a ceiling of up to 200 bps); `tests/integration/w251-ips-cost-ceiling.test.ts` (costs of 200.02493, 230.2250292
  and 247.7550292 against Max 75 bps on both dashboards whole; an own ceiling of 500, 750 and 1000 on the new dashboard whole: its
  IPS table, slide C-12 and its CIO pages).
- **Follow-up:** KI-561 (the row's figure at an own ceiling of about 1000 bps).
