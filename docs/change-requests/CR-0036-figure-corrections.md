# CR-0036: figure corrections for decks and screens

- **Asked:** the owner, 26 Dec 2026 (section 6.1 of his brief on the client deck; his card answer: the corrections apply to both
  dashboards, on screen and in decks).
- **Status:** in review (W-260, branch `fix/deck-data-corrections`, on `origin/main` `63b723c` with CR-0035's branch at `c8d10f4`).
- **Why:** a metric has one definition, is calculated once, and every slide, sheet, screen and sentence reads it.

## The rules (both dashboards)

| Item | Rule |
| --- | --- |
| 1. Cap for one fund house | One value, 20% of the mutual fund book, read by the fund-house tab and slide, the IPS Single AMC row, the observations, the CIO pages, the discussion points and the AI Analyst. Judged at four decimals of a percentage point: on the cap is inside, only above it is a breach (closes KI-353). An analyst's own limit in the IPS section stays his. |
| 3. Peer group | A fund is read against the funds of its own category; a Value fund against the Value funds. The averages and medians a fund is judged against are of the active funds of its category: index funds and ETFs are left out (the owner's ruling of 26 Dec 2026, "Leave them out", KI-569), in the MF Analysis tab, slides and sentences and in the AI Analyst's risk medians and its 3Y and 5Y return medians (D313); the benchmark rows of the returns table are not funds and count in no median. A scheme is passive when the returns table files it on its Index sheet or its name or category holds the word Index, ETF, BeES or Exchange Traded. The label gives the number of funds averaged. An index fund or ETF that is held is read against its own index: no colour, no verdict. A category with no active fund prints a dash. A risk record whose standard deviation is more than 2.9 times its category's median and whose alpha is more than 40 points below it is read as not on file (23 ETF records of the 30 Nov 2026 file); so is a three-year rolling return more than 18 points below its category's median (4 more): out of every average, and NA for the fund itself. |
| 4. Benchmarks | One category-to-benchmark map, the Performance table's: Large & Mid Cap on Nifty LargeMidcap 250 TRI, Multi Cap on Nifty 500 Multicap 50:25:25 TRI. A "Value / Contra" category reads Nifty 500 TRI. A sentence sets each fund against its own category's line, never another category's row of the same group. An index with no risk figures on file prints NA, never another index's figures. An index fund or ETF is read against its own index, named by the scheme's name in the index returns table, total return series only; where that series is not on file there is no gap and no sentence. The benchmark rows of the Performance tables' groups stay, as reference lines of the group. |
| 5. Risk table | The legend says which way is better for each column; a figure that prints the same as the average is not coloured; a count names the funds over five years old with no three-year rolling return. |
| 6. Laggards | Ranked on the return against the benchmark: XIRR less benchmark XIRR where the holding has both, else the three-year, else the one-year return less the category benchmark's. Only lines behind their benchmark are listed. Liquid and overnight funds are left out, and so are index funds and ETFs (D312). |
| 6b. Index funds behind their index | D312 and D313, the Moderator's decisions of 26 Dec 2026, for the owner to overturn. The gap of an index fund or ETF to its own total return index is its cost and tracking difference by construction. It gives no laggard verdict, no call for a review and no count of funds or holdings behind a benchmark, in the observations, the SWOT, the laggards, the CIO pages and the AI Analyst; where such funds are left out of a count the sentence speaks of active funds. The tables, the tracking table first, still print the gap; the finding on tracking is information and needs no attention. No tolerance is applied to it. The AI Analyst gives an index fund no performance verdict. |
| 6c. Released money | D316, the Moderator's decision of 27 Dec 2026, for the owner to overturn. A holding with a verdict from none of the AI Analyst's three signals Fund Score, Performance and Risk-reward (most index funds and ETFs) is no top-up destination: its composite rests on overlap, manager, weight, tax and impact alone. Its rationale says that it is not scored against active peers. The action on the holding itself follows the same rules as before, so one above the 10% weight cap, or with a high overlap, can still be trimmed. |
| 6d. Overlap with a holding that nothing judges | D317, the Moderator's decision of 27 Dec 2026, for the owner to overturn. A very high overlap is softened from red to amber for the stronger fund of a pair. When either fund has no verdict from Fund Score, Performance and Risk-reward there is no comparison: the overlap is reported, and is red only for a fund whose own quality score is under 50, otherwise amber. A pair of two judged funds is read as before. |
| 7. Cost | A fund is costed at the ratio of the plan held. With no ratio on file for that plan it reads NA and is left out of the weighted cost, and the value covered is stated; with no ratio at all the cost is NA, in the IPS row too. A name the Expense Ratio file lists is priced from its own row, or from the row of the same scheme and plan under another option (the weekly payout of a Regular plan is the Regular plan); never from another plan or scheme its name resembles. One portfolio cost, in basis points, everywhere. |
| 8. XIRR of several holdings | The pooled transactions of the holdings, when those with transactions hold 90% of the value or more, else NA; the Grand Total, the Fund IRR sheet, the Analytics screen and the benchmark XIRR too. No average of XIRRs is printed (in place of the owner's ruling of 23 Dec 2026 on the Grand Total). The AI Analyst judges the gap at the two decimals it prints; a position of several folios with no one XIRR keeps its return evidence only when every folio passes the same test against its own benchmark. |
| 10. Performance sheets | Regular plan figures for every fund; a fund held in the Direct plan is marked, and the note says so. A scheme with only a Direct plan shows that plan's figures and is marked too. |
| 11. Counts | Stock positions: the company lines of the equity looked through, holding by holding; companies: the different ones among them. Fund pairs: the funds with a company list, without hybrid funds and without PMS and AIF strategies; the overlap matrix opens with them ticked, and the sentence on the highest overlap reads them. The AI Analyst's own highest overlap counts hybrid funds, and its label says so. |
| 12. Debt averages | Modified duration and yield to maturity are weighted over the debt funds and the debt part of hybrid funds, and each label says so. |

## One data layer

`app/src/metrics/metrics.ts` names each metric, its unit and basis, and reads it once. `tests/parity/metric-consistency.test.ts`
puts three seeded books through both dashboards whole and reads every statement of a metric back from the deck, the workbook and
the screens; two statements of one metric that differ fail it. Round 2 adds the XIRR of every total and subtotal, the portfolio cost with its rupees
a year, and the benchmark and gap of each fund. Two gaps are registered and counted
(`tests/helpers/metric-gaps.ts`): MG-1, the equity share in the commentary (the asset class alone, or with the equity inside hybrid
funds), and MG-2, the plan a finding quotes for a fund held in the Direct plan (KI-565, KI-566).

## Not on file

No SD, Sharpe, Sortino or rolling return is on file for Nifty LargeMidcap 250 TRI and Nifty 500 Multicap 50:25:25 TRI (KI-567).
No three-year rolling return is on file for 25 funds more than five years old (KI-568).

## Tests

- `tests/parity/figure-rules.parity.test.ts`: the rules and the printed figures, item by item, on both dashboards.
- `tests/parity/metric-consistency.test.ts` with `tests/helpers/metric-statements.ts` and `tests/helpers/metric-gaps.ts`.
- `tests/parity/figure-rules-2.parity.test.ts` and `tests/unit/engine/risk-on-file.test.ts` (round 2): the rules on every scheme of the
  reference data and on a second seeded book, `tests/fixtures/deck-data-book-2.ts`; the second fails when a monthly file puts a risk
  record near a cut.
- The same file holds the tests of D312 and D313 and of the base of the disclosed cost. The side-by-side kit has a covered book, whose
  totals have an XIRR (`tests/side-by-side/run.ts`).
- Fix round 4: the test of D317 in `tests/parity/figure-rules-2.parity.test.ts` (both dashboards, three books, the quality score worked again in the test).
- Fix round 3: the test of D316 in the same file (both dashboards, two books). Restated, each with its reason beside it:
  `tools/regression/KI-032`, `KI-061`, `LP16-KI051` and `tests/unit/engine/irr-aggregate.test.ts` (item 8's cover rule, D316, item 7's
  one cost function).
- `tests/fixtures/deck-data-book.ts`: the seeded book, with an IRR file, with a holding left out of it, and without one.

## Changes

- `index.html`: main's page `3B5F960279AA82F1CC3C4CEA03F0070A` + `2026-12-26-w260-1` to `-99` and `-99a` → `945EACB7536FCBF1A51909F2250E7F64` (15,881,966 → 15,910,382 bytes, SHA-256
  `adb3733b9d01d921f79e219942a6dc20eb2e44ee655a25b4b609aa6afd4e06cf`); a second run writes nothing. The insights bundle is `insights-82ee9dd6.js`.
- Records: KI-353 closed, KI-565 to KI-575 opened, CHANGELOG, PROJECT_STATE, the parity matrix (E-23, E-29, E-30, E-33, E-35, E-39,
  E-40, E-55, E-57, E-92, U-26).
