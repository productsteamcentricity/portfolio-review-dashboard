# CR-0034: a share printed beside the edge it is judged against (follow-ups of CR-0033)

- **Asked:** the Moderator, 25 Dec 2026, on the follow-ups of review V-225 of [CR-0033](CR-0033-ips-share-rows.md), under D274 and
  D280 and the owner's ruling "Only above is a breach" (22 Dec 2026).
- **Status:** in review (W-258, branch `fix/ips-share-followups` from `origin/main` `28ecd9a`).
- **Why:** a sentence and the table beside it give one share on the same side of the same edge.

## The rules

| What | Rule | Example |
| --- | --- | --- |
| CIO asset allocation item and page 1's overall view (KI-545; both dashboards) | the share of a row outside its band prints at one decimal, or two, or four, the first that shows it beyond the edge | against 40% to 60%: 60.0003% prints "60.0003%", 60.004% "60.0040%", 60.006% "60.01%", 60.04% "60.04%", 60.06% "60.1%" |
| The same item, a row on an edge by the four-decimal verdict (both dashboards) | it is said to be on the edge; no amount is given, so none is negative | 60.00004%: "equity, at 60.0%, is on the top edge of its 40% to 60% band" |
| CIO look-through page, a hidden sector (KI-562; new dashboard) | the first rule, beside the limit for one sector | 35.004% beside a limit of 35.0% prints "35.0040%" |
| An analyst's own percent band of three or four decimals (new dashboard; a band typed with more is taken at four) | a share inside prints at two decimals, or at four when two would print it beyond the edge; a CIO sentence on a share beyond it, at four when two would print it inside | 33.336% against 0-33.3366%: "33.3360%", Within |
| The category allocation table of CR-0025 (new dashboard) | the share rows' rule: judged at four decimals against its range, printed at two, or at four when two would print it on the edge | 10.004% against 0% to 10%: "10.0040%", Outside range; 10.00004%: "10.00%", Within |

No category target is loaded, so the category table shows only with an analyst's own targets.

## Not changed

- **The 20% limit on one fund house** on the fund-house tab, in the observations and in the AI Analyst: whether it is tested on the
  exact share or on a rounded one is an open question to the owner (KI-353).
- **The years row:** the difference between the two dashboards is recorded with an example (KI-563).

## Measured, main `28ecd9a` against this branch

- **The IPS table's functions,** the 22 percent bands of the new dashboard's profiles, 3,960,088 shares: no difference.
- **The allocation item,** six bands, 2,268,024 shares: no verdict differs. The sentence differs on 72,781: 72,747 lie up to 0.05
  points beyond an edge (7,215 of them up to 0.005), the reach of a one-decimal print, and 34 are on an edge by the verdict.
  With an analyst's own edge of two decimals the reach is up to 0.10 points (12.15007% against 12.25%), as the edge itself is
  printed at one decimal (review V-226 F7).
- **The sector sentence,** five limits, 1,249,975 shares above them: 25,511 differ, all up to 0.05 points above the limit.
- **The category table,** five ranges, 945,020 shares: 5,150 rows differ, all within 0.005 points beyond an edge. That holds for
  ranges of up to two decimals. With three or more, a row can also go from Outside range to Within, up to 0.0017 points inside
  the edge, and from Within to Outside, up to 0.00044 points beyond it; each is a correction (review V-226 F2).
- **An analyst's own band,** 1,040,026 shares around 13 edges: no verdict differs; beside an edge of up to two decimals no print does.
- In the two sentences and the category table no share outside its band or limit prints on the edge or inside it.

## Tests

- `tests/unit/insights/w258-share-beside-edge.test.ts`: the sentences at both edges, a nil band, two rows outside, a row on an edge.
- `tests/integration/w257-ips-share-rows.test.ts`: both dashboards whole print the same sentences on the allocation, with the shares
  above and no negative amount, at ten books.
- `tests/unit/views/ips-model-profiles.test.ts`: the category table and an analyst's band of many decimals.
- `tests/parity/both-live-timers.test.ts`: the test run of the current page ends only when no timer of the page is waiting.
- `tests/parity/cio-live-ips.test.ts`: its reader of a row's status judges at four decimals, as the page does.

## Changes

- `index.html`: main's page `2932E18B0CDD17E7D994669E1BF921AB` + `2026-12-25-w258-ips-share-followups.js` (the insights bundle
  `insights-99a905b8.js`, nothing else) → `3B5F960279AA82F1CC3C4CEA03F0070A` (15,881,265 → 15,881,966 bytes, SHA-256
  `aaf7c48e22d38baff4f49cb47ee8b67d649ff80d2c759f5070126ad86503158b`); a second run writes nothing.
- Records: KI-545 and KI-562 closed, KI-563 and KI-564 opened, KI-353 and KI-561 worded, CHANGELOG, PROJECT_STATE, the parity matrix
  (E-51, U-17), CR-0033's exact cut.
