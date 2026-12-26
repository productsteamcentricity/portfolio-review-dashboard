# CR-0036: figure corrections for decks and screens

- **Asked:** the owner, 26 Dec 2026 (section 6.1 of his brief on the client deck; his card answer: the corrections apply to both
  dashboards, on screen and in decks).
- **Status:** in review (W-260, branch `fix/deck-data-corrections`, on `origin/main` `63b723c`).
- **Why:** a metric has one definition, is calculated once, and every slide, sheet, screen and sentence reads it.

## The rules (both dashboards)

| Item | Rule |
| --- | --- |
| 1. Cap for one fund house | One value, 20% of the mutual fund book, read by the fund-house tab and slide, the IPS Single AMC row, the observations, the CIO pages, the discussion points and the AI Analyst. Judged at four decimals of a percentage point: on the cap is inside, only above it is a breach (closes KI-353). An analyst's own limit in the IPS section stays his. |
| 3. Peer group | A fund is read against the funds of its own category; a Value fund against the Value funds. Index funds and ETFs in a category's peer set stay, as for every category. |
| 4. Benchmarks | One category-to-benchmark map, the Performance table's: Large & Mid Cap on Nifty LargeMidcap 250 TRI, Multi Cap on Nifty 500 Multicap 50:25:25 TRI. An index with no risk figures on file prints NA, never another index's figures. |
| 5. Risk table | The legend says which way is better for each column; a figure that prints the same as the average is not coloured; a count names the funds over five years old with no three-year rolling return. |
| 6. Laggards | Ranked on the return against the benchmark: XIRR less benchmark XIRR where the holding has both, else the three-year, else the one-year return less the category benchmark's. Only lines behind their benchmark are listed. Liquid and overnight funds are left out. |
| 7. Cost | A fund is costed at the ratio of the plan held. With no ratio on file for that plan it reads NA and is left out of the weighted cost, and the value covered is stated; with no ratio at all the cost is NA. One portfolio cost, in basis points, everywhere. |
| 8. XIRR of several holdings | The pooled transactions of the holdings, when those with transactions hold 90% of the value or more, else NA; the Grand Total and the benchmark XIRR too. No average of XIRRs is printed (in place of the owner's ruling of 23 Dec 2026 on the Grand Total). |
| 10. Performance sheets | Regular plan figures for every fund; a fund held in the Direct plan is marked, and the note says so. |
| 11. Counts | Stock positions: the company lines of the equity looked through, holding by holding; companies: the different ones among them. Fund pairs: the funds with a company list, without hybrid funds and without PMS and AIF strategies; the overlap matrix opens with them ticked, and the sentence on the highest overlap reads them. |
| 12. Debt averages | Modified duration and yield to maturity are weighted over the debt funds and the debt part of hybrid funds, and each label says so. |

## One data layer

`app/src/metrics/metrics.ts` names each metric, its unit and basis, and reads it once. `tests/parity/metric-consistency.test.ts`
puts three seeded books through both dashboards whole and reads every statement of a metric back from the deck, the workbook and
the screens; two statements of one metric that differ fail it. Two gaps are registered and counted
(`tests/helpers/metric-gaps.ts`): MG-1, the equity share in the commentary (the asset class alone, or with the equity inside hybrid
funds), and MG-2, the plan a finding quotes for a fund held in the Direct plan (KI-565, KI-566).

## Not on file

No SD, Sharpe, Sortino or rolling return is on file for Nifty LargeMidcap 250 TRI and Nifty 500 Multicap 50:25:25 TRI (KI-567).
No three-year rolling return is on file for 25 funds more than five years old (KI-568).

## Tests

- `tests/parity/figure-rules.parity.test.ts`: the rules and the printed figures, item by item, on both dashboards.
- `tests/parity/metric-consistency.test.ts` with `tests/helpers/metric-statements.ts` and `tests/helpers/metric-gaps.ts`.
- `tests/fixtures/deck-data-book.ts`: the seeded book, with an IRR file, with a holding left out of it, and without one.

## Changes

- `index.html`: main's page `3B5F960279AA82F1CC3C4CEA03F0070A` + `2026-12-26-w260-1` to `-8` → `7078642605B1D241CEEC6FF6CD126A06` (15,881,966 → 15,888,501 bytes, SHA-256
  `58b9cef7a1dcc6ee46894709c42cb6601ef6086fc37f15fa29d5f4473a1e1211`); a second run writes nothing. The insights bundle is `insights-f96dddd1.js`.
- Records: KI-353 closed, KI-565 to KI-572 opened, CHANGELOG, PROJECT_STATE, the parity matrix (E-23, E-29, E-30, E-33, E-35, E-39,
  E-40, E-55, E-57, E-92, U-26).
