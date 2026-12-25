# CR-0033: the IPS share rows against their bands, one rule on both dashboards

- **Asked:** the Moderator's decisions D274 and D280, applying the owner's ruling "Only above is a breach" (22 Dec 2026) to the IPS
  share rows; the open point KI-550 (review V-220, found by W-251).
- **Status:** merged 25 Dec 2026, PR #288 (W-257, branch `fix/ips-share-rows` from `origin/main` `9892c9c`). Follow-ups:
  [CR-0034](CR-0034-share-beside-edge.md).
- **Why:** one rule for one row on both dashboards, on the IPS tab, the IPS slide and the CIO pages, and a printed figure and distance
  on the side of the verdict, as CR-0029 set for the cost row.

## The rule (both dashboards)

| What | Rule |
| --- | --- |
| The verdict | the share at four decimals of a percentage point, half away from zero, steady against binary noise (CR-0029's rounding), against both edges of its band: above the top or below the bottom is outside, on an edge is inside. Against 40-60%: 60, 60.00004 and 39.99996 inside; 60.0001 and 39.9999 outside. A share that is on the edge as a sum of weights is on it |
| Portfolio Actual | two decimals; for a share outside its band whose distance would then print as nil, or whose figure would not print beyond the edge, four: "60.0040%" |
| Status | "Within", or the signed distance beyond the edge at two decimals; in the case above, at four from the four-decimal figure: "+0.0040%", "-0.0040%" |
| CIO pages | the rows' verdicts are the IPS table's; the five limits they judge (stock, sector, fund house, scheme, issuer; decision D270) and the debt issuer table use the same four decimals; a share printed beside a limit it is above prints at one decimal, or two, or four, the first that shows it above |

**The exact cut.** The rounding adds a ten-millionth of the figure (CR-0029), so the cut is not 0.00005 points everywhere. Above
the top of a band a share is outside from 0.0000495 points above an edge of 5%, 0.000044 above 60% and 0.00004 above 100%; below the
bottom, from 0.0000505 points below an edge of 5% to 0.00006 below 100%. A share 0.0001 points beyond any edge is outside.

**Whose decision.** The owner's ruling is "Only above is a breach". Applying it to these rows at four decimals (D274, D280) is the
Moderator's decision; the owner can overturn it.

The cost row (CR-0029) and the years row (modified duration, KI-563) keep their rules and their prints. The category allocation table of
CR-0025 follows in CR-0034.

## Where

- **New dashboard:** `app/src/engine/ips.ts` (`ipsDeviation`, `roundShare4`), `app/src/views/ips-vm.ts` (`shareTexts`, read by
  `ipsActualText` and `ipsStatusText`): section 2's IPS table and slide C-12. CIO pages: `app/src/insights/exposure.ts`
  (`aboveIpsMax`), `app/src/insights/language/format.ts` (`sharePctBeside`, with an edge a share is below) and the discussion point
  on an allocation row (`app/src/insights/language/bank/stage3-points.ts`).
- **Current dashboard:** `tools/patches/2026-12-25-w257-ips-share-rows.js`: in the UI script's `window.getIPSData`, `ipsShareTexts`
  (the same function), read by `fmtActual` and `getDeviation`, so by the IPS tab and the IPS slide. The insights bundle is rebuilt
  from `app/src` (`tools/patches/assets/insights-e8609fa6.js`) and swapped by the same script: every share row of its adapter
  (`app/src/insights/legacy-adapter.ts`) is judged through `ipsDeviation`.

## Measured, the functions of main `9892c9c` against these

- **Every percent band a profile of either dashboard carries (27), 67,002,649 shares:** every 0.000001 points around each edge,
  the neighbouring binary numbers, and 2,000,000 random shares a band. 1,656,678 of them lie within 0.005 points beyond an edge.
  Current dashboard: the verdict differs on 25,355, the printed share on 1,628,002, the printed distance on 1,653,357; new
  dashboard: 1,628,002 of each; the CIO pages' limit helper: 816,735. **Outside those 0.005 points: none, on either dashboard.**
- **The two dashboards against each other:** 1,653,357 of those shares read differently before, none after; the CIO rows' verdict
  is the IPS table's on all; no share outside its band prints a nil distance or a figure equal to the edge.
- **The cost row and the years row:** 16,800,014 values, no difference.
- **The committed test portfolios** (262 books of the shared fixtures, by family, client and advisor, 1,402 scopes, 63 of
  them, malformed on purpose, read on the new dashboard only; and the books the related test files build): the rows that
  differ belong to nine books of the seeded both-dashboards sweep (9, 20, 32, 35, 62, 64, 73, 75, 79), all within 0.005 points
  beyond an edge. In five of them (32, 35, 62, 73, 75) the new dashboard's row is now outside its band, as the current one's
  was, and both print it at four decimals; in 9 the current dashboard's print alone changes; in 20, 64 and 79 a share of 100%
  and a binary hair or 0.00003 points is inside on the current dashboard too.

| Band | Share | Current dashboard, before | New dashboard, before | Both, after |
| --- | --- | --- | --- | --- |
| 0-60% | 60 | 60.00%, Within | 60.00%, Within | 60.00%, Within |
| 0-60% | 60 and a binary hair | 60.00%, +0.00% | 60.00%, Within | 60.00%, Within |
| 0-60% | 60.00004 | 60.00%, +0.00% | 60.00%, Within | 60.00%, Within |
| 0-60% | 60.0001 | 60.00%, +0.00% | 60.00%, Within | 60.0001%, +0.0001% |
| 0-60% | 60.004 | 60.00%, +0.00% | 60.00%, Within | 60.0040%, +0.0040% |
| 0-60% | 60.006 | 60.01%, +0.01% | 60.01%, +0.01% | 60.01%, +0.01% |
| 40-60% | 39.996 | 40.00%, -0.00% | 40.00%, Within | 39.9960%, -0.0040% |
| 40-60% | 39.994 | 39.99%, -0.01% | 39.99%, -0.01% | 39.99%, -0.01% |

## Tests

- `tests/unit/engine/ips-share-rule.test.ts`: the shared functions beside the current page's own, at both edges of a band, at a band
  with one edge that can be crossed, a nil band, below zero and at an analyst's own band with decimals; on every band a profile
  carries, sums of weights on each edge and a grid of 0.00001 points around it; the CIO pages' helper and print.
- `tests/integration/w257-ips-share-rows.test.ts`: Equity at 50, 60, 60.00004, 60.0001, 60.004, 60.006 and 75% with Debt the rest,
  and a sum of holdings a binary hair above 60%, on both dashboards whole: the IPS tab, the IPS slide and the CIO pages.
- `tests/unit/insights/w240-limit-edge.test.ts`: each of the five CIO limits at 0.00004, 0.0001, 0.004 and 0.006 points above too.
- Pins that state the rule and follow it: `tests/integration/w240-release-follow-ups.test.ts`,
  `tests/integration/w247-cio-followups.test.ts`, `tests/unit/insights/w238-stage3-follow-ups.test.ts` (a share 0.004 points above a
  limit is above it and prints so: "25.0040%").

## Changes

- `index.html`: main's page `75C6A78BC65B0E59346D86ABFBDB8510` + `2026-12-25-w257-ips-share-rows.js` →
  `2932E18B0CDD17E7D994669E1BF921AB` (15,879,867 → 15,881,265 bytes, SHA-256
  `650a6c7a1eb6aaabab012d685954ce7e415a3d00eb266400937ff92c12f773c9`); a second run writes nothing.
- Records: KI-550 closed, CHANGELOG, PROJECT_STATE, the parity matrix (E-51, U-17), CR-0020's sentence on the five limits.
