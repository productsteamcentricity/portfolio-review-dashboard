# CR-0027: the IPS allocation rows on market value, with the hybrid sleeves, on both dashboards

- **Asked:** the owner's decision OD-13 of 19 Oct 2026 (`docs/audits/2026-10-19-decisions.md`; PRD R-IP-1; KI-066): "Measure on
  CMV, including the hybrid sleeves. With no unlisted holdings, show a dash, not a breach." The new dashboard has measured this way
  since its IPS section (`app/src/engine/ips.ts`); round 1 (21 Dec 2026, W-228) made the current dashboard's rows the same. Round 2
  (21 Dec 2026, W-234, the Moderator's ruling D268 on the review V-209) makes both dashboards place a holding on an allocation row only
  by its own split on file: a hybrid with no split on file is on no row and its amount is stated, and a hybrid's debt sleeve is capped.
  Round 3 (22 Dec 2026, W-237, the review V-209's round 2 follow-ups R2-1 and R2-2) weighs the cash row's debt cash on the debt the
  Debt row counts, and states the holdings in no IPS asset class. Round 4 (22 Dec 2026, W-245, on `release/batch-4`) builds the
  owner's three rulings of 22 Dec 2026 on arbitrage funds (below).
- **Status:** in review, in one combined release, `release/batch-4` (CR-0020 stages 2 and 3 and the current dashboard's pages 1
  and 2, CR-0022, CR-0025 and CR-0027 together), until the Moderator marks it published; built on `fix/cr0027-ips-market-value`
  from `feat/live-batch-3` (on CR-0024's single-scheme row), main merged in (round 3: main c5875a1, with the CIO observation pages
  of CR-0020). Goes live only on the owner's word.
- **Why:** one rule for one table on both dashboards; the CIO observation pages measure allocation on market value too, so the
  IPS slide and those pages read one allocation.

## The rule (both dashboards)

| Row | Measure |
| --- | --- |
| Equity | the Equity class's market value plus each Hybrid holding's equity sleeve, over the book |
| Debt | the Debt class's market value plus each Hybrid holding's debt sleeve, over the book |
| REITs/ INVITs, Commodities | the class's market value, over the book |
| Listed Equity | the listed equity plus the hybrid equity sleeves, over Equity |
| Unlisted Equity | the unlisted equity over Equity; a dash with no unlisted holding |
| Direct Unlisted investment, Unlisted investment through funds | their shares of the unlisted equity; a dash with no unlisted holding |
| International Equity | the international equity over Equity |
| Cash & Cash Equivalent | the equity look-through's cash share weighed by Equity, plus the debt look-through's cash share weighed by Debt, over the book; each holding's debt cash share weighs by the debt the Debt row counts for it (round 3) |

- A Hybrid holding's **equity sleeve** is the part of its market value the look-through reads as equity, at its own split
  (HYBRID_ANALYTICS). Its **debt sleeve** is min(the vendor's debt weight, 100 minus the equity weight) of its market value
  (D268 B), so that a holding never counts for more than its value: the vendor's debt rows of an arbitrage or equity-savings
  fund can add up to more than what its equity leaves (Axis Arbitrage: 66.5124% equity, 100.1033% debt).
- A Hybrid holding with **no equity and debt split on file** (neither sleeve: a hybrid SIF, for which there is no SIF look-through;
  a fund of funds, which the look-through leaves out by design; a fund with no record) is on no allocation row (D268 A). Its
  market value is stated once, under the IPS table on the screen and on the IPS slide, in the same words on both dashboards:
  "Hybrid funds with no equity and debt split on file: Rs X Cr (Y% of the portfolio), on no row." Nothing is printed when the
  amount is zero.
- A holding in **no asset class the IPS rows read** (not Equity, Debt, Hybrid, REITs/InvITs or Commodity: an AIF filed under
  "Others"; on the new dashboard, an asset label that is no class name, IP-06) is on no allocation row either (round 3, R2-2). Its
  market value is stated after the first sentence, in the same words on both dashboards: "Holdings with no asset class for the IPS
  rows: Rs X Cr (Y% of the portfolio), on no row." Nothing is printed when the amount is zero.
- So the four allocation rows + the unsplit hybrids + the holdings in no IPS class = 100% on every scope. A dash has no status.
- **The cash row on the counted debt (round 3, R2-1).** The debt look-through mixes each fund's debt at the vendor's weight; an
  arbitrage fund's debt rows can add up to more than its equity leaves (Axis Arbitrage 100.1033% on 66.5124% equity), and most of
  them are cash. Each holding's debt cash share now weighs by the debt the Debt row counts for it (a Hybrid holding: its capped
  sleeve), so a fund's cash never rests on more debt than is counted. Hard book 2: 8.50% on the current dashboard and 8.38% on the
  new, both Within (round 2: 8.49% and 13.20%, Balanced +3.20). What is left between the two, 0.12 point, is the vendor's negative
  cash row of Aditya Birla SL Arbitrage (-1.512554% of the scheme), which only the new look-through reads (LT-23; KI-541).
- Every other IPS row reads as before.

## Round 4: arbitrage funds (the owner's rulings of 22 Dec 2026; KI-540 closed)

The owner's answers, 22 Dec 2026:
1. "Should an arbitrage fund's hedged equity count as equity for the IPS bands?" "Count as debt".
2. "When a fund in the Arbitrage category has no hedged share stated in its portfolio data, how should it count?" "Whole fund as
   debt" (it counts fully on the Debt row, and a stated line under the IPS table says how much was counted this way).
3. "Should the same treatment apply to the hedged equity of other hybrid funds that hedge (equity savings, balanced advantage)?"
   "Arbitrage funds only".
He also confirmed that a figure exactly at a limit is inside the band: "Only above is a breach" (the rule since V-184 F1).

The rule, the same on both dashboards (`app/src/engine/ips.ts` `allocationBasisOf`, imported by the CIO pages' adapter; the
current page's `getIPSData` measures the same):
- **An arbitrage fund** is a holding whose category names arbitrage and that is no fund of funds (the look-through's own test, on
  its name and category), in the Equity, Debt or Hybrid class (`isArbitrageFund`). The category is the base file's category
  column, the field both dashboards already read for a fund's category (the look-through's routing reads an arbitrage category as
  a hybrid on both). Never by the name alone. In the reference data the SEBI category "Arbitrage Fund" holds 42 regular-plan
  schemes (MF_PERF) and HYBRID_ANALYTICS 40 arbitrage records; the 25 "income plus arbitrage" funds of funds are not caught.
- **The hedge stated in its portfolio data:** the vendor's short futures legs and sold options of the scheme (HYBRID_NEGATIVE_ROWS,
  read by the new dashboard's look-through only, KI-342). The fund keeps on Equity its gross equity less the legs, at least 0 (legs
  larger than the shares hedge all of them); the rest of its value counts on Debt. 12 of the 40 arbitrage records list legs; for 9
  the legs are at least the shares, and 3 keep a remainder of 0.0020% to 0.1029% of the scheme.
- **No hedge stated** (no legs; the arbitrage flag alone states none): the whole fund counts on Debt. The current dashboard's
  reference data holds no legs, so there every arbitrage fund counts whole (KI-541).
- A fund filed as Debt was on Debt already and stays whole there. A fund filed as Equity or Hybrid leaves its class: no fund
  counts for more than its value, and the four rows + the two stated amounts = 100% on every scope.
- **Other hybrid funds** (equity savings, balanced advantage, multi asset and the like, hedged or not) are not changed.
- **The stated line,** under the IPS table and on the IPS slide (C-12 and the current deck's IPS slide, its last page), after the
  other two, in the same words on both dashboards, only when there is an amount: "Arbitrage funds counted as debt for these rows:
  Rs X Cr (Y% of the portfolio)." X is every arbitrage fund's value the Debt row counts. It is not split into the part by a
  stated hedge and the part counted whole: the current dashboard holds no legs, so the split would differ between the dashboards.
- **The rows that follow:** Listed Equity reads the equity the rule leaves (an Equity-class arbitrage fund adds only that);
  Unlisted and International Equity divide by the new Equity. **The cash row is not changed:** an arbitrage fund's equity counted on
  Debt is not cash, so the cash row keeps round 3's measures (each fund's sleeves as before).
- **What keeps its own classification:** the asset allocation tables, the look-through (its effective equity net of hedges, the
  scope allocation), the holdings, CR-0025's category allocation and the tax tables. The CIO pages' allocation sentences (CIO-E2)
  read the IPS rows on both dashboards and so follow the rule (`tests/unit/insights/cio-ips-rows.test.ts`).
- Hand-worked (`tests/unit/engine/ips-arbitrage.test.ts`, `tools/regression/CR-0027-ips-market-value.js` 24b2 to 24b4):
  hard book 2: Equity (4.0 + 0.68916) / 11 = 42.63%, Debt (3.0 + 2.0 + 1.0 + 0.31084) / 11 = 57.37% on both dashboards (round 3:
  60.55% and 39.45%; current page's Conservative band 0-20%: +40.55 to +22.63 points, the rest being the large cap fund; Balanced:
  Equity +0.55 to Within, Debt -0.55 to Within); "Rs 3.00 Cr (27.27% of the portfolio)"; the cash row 8.50% and 8.38% as in round 3.
  Hard book 5 (9.0 Cr: a liquid fund 3.0, Motilal Oswal Arbitrage 2.0 with legs, Kotak Arbitrage 1.0 without, Edelweiss Arbitrage
  0.5 filed as Equity, Axis Balanced Advantage 1.0, an index fund 1.0, an income plus arbitrage fund of funds 0.5): Equity 47.40% in
  round 3, now 19.70% on the new dashboard and 19.68% on the current (Conservative 0-20%: Within on both), Debt 74.74% and 74.76%,
  the fund of funds on no row as before; "Rs 3.50 Cr (38.87%)" and "(38.89%)": the 0.002058 Cr between them is Motilal Oswal's
  stated unhedged equity, which only the new dashboard reads (KI-541).
- Where: `tools/patches/2026-12-22-cr0027-ips-round4-arbitrage.js` (stacked on round 3's; round 3's slide line is rewritten, so
  round 3's script rerun on the result stops without writing); `app/src/engine/ips.ts` (`isArbitrageFund`,
  `statedUnhedgedEquityPct`, `ArbitrageFund`, `allocationBasisOf`, `ipsArbitrage`), `app/src/insights/legacy-adapter.ts`
  (`allocationRows`), `app/src/views/ips-vm.ts` (`arbitrageSentence`, `IpsVM.arbitrage`), the IPS group and C-12; the insights
  bundle rebuilt.

## Where

- Current dashboard, two scripts in file-name order:
  - `tools/patches/2026-12-21-cr0027-ips-market-value.js` (round 1): engine, `computeReview`'s analytics pass: `noteFund` also adds
    each holding's exposure to an array by the holding's position (`equityAnalytics.sleeveCr`, `debtAnalytics.sleeveCr`, crore;
    ENGINE's surface is unchanged); UI script, `window.getIPSData`: the Equity and Debt measure; the three unlisted rows.
  - `tools/patches/2026-12-22-cr0027-ips-cash-unclassed.js` (round 3, stacked on round 2's; round 2's slide line is rewritten, so
    round 2's script rerun on the result stops without writing, as the patch library documents): engine, the debt analytics also
    keeps each holding's debt cash (`debtAnalytics.cashCr`, rating group "Cash & Equivalents", by position, crore); `getIPSData`:
    the cash row's debt cash share on the counted debt, the holdings in no IPS class (`unclassed`, `unclassedNote`); `renderIPS` and
    the IPS slide's last page print the second sentence.
  - `tools/patches/2026-12-21-cr0027-ips-unsplit-hybrid.js` (round 2, stacked on round 1's, so that round 1's reviewed script
    stays as it was reviewed): `getIPSData`: a Hybrid holding with neither sleeve adds its value to the unsplit amount; the debt
    sleeve is capped at the holding's value less its equity sleeve; REITs and Commodities are their classes; `getIPSData` returns
    `unsplitHybrid` and `unsplitNote`; `renderIPS` prints the sentence under the table; the IPS slide prints it on its last page.
    The Debt Analytics tab, its rating and issuer shares and the debt averages are not changed: only the IPS reads the cap.
- New dashboard: `app/src/engine/ips.ts` (`allocationBasis`, `ipsUnsplitHybrid`), `app/src/views/ips-vm.ts` (`unsplitSentence`,
  `IpsVM.unsplit`, first in C-12's footnote), `app/src/ui/components/ips-table.tsx` (a paragraph under the table, not in the folded
  notes), `app/src/exports/pptx/components/C-12-ips-compliance.ts` (the sentence protected in the footnote). Round 3:
  `engine/ips.ts` `debtCashShare` and `ipsUnclassed`; `engine/lookthrough/debt.ts` and `model/lookthrough.ts` (the debt block's
  `cashByHolding`, additive); `views/ips-vm.ts` `unclassedSentence`, `IpsVM.unclassed`; the IPS group and C-12 print it after the
  first sentence.
- **Readers of these rows:** the IPS tab and the IPS slide on each dashboard (C-12 on the new one). No workbook sheet, AI Analyst
  input or observation sentence reads them on either dashboard (`getIPSData`'s `classCMV` and `window.IPS_PROFILES` have no
  reader). The CIO observation pages (CR-0020, on main since PR #280) read the IPS table's allocation rows (CIO-E2, through the
  adapter's `ipsFrom`), so their sentences move with these rows: on the two parity books and the eight representative books (25
  scopes) three sentences move, all on sweep-1: the family's overall view words its debt sentence differently (27.9%, unchanged), and
  client B's overall view and "Needs attention" item read Commodities 16.0% (was 26.6%, "Rs 59.7 lakh above the top of its
  band"). On the deck families, family-a-fifty's C-44 reads Commodities 14.9% (was 23.9%). `tests/unit/insights/cio-ips-rows.test.ts`
  checks that no CIO sentence contradicts an IPS allocation row of the same scope.

## Measured both ways

Every IPS row (value and status, five profiles) of every scope (the family and each client) of every parity and fixture book, on
both dashboards: the IPS parity books (family-a, family-b and their variants, the synthetic book's variants, the look-through sweep,
the IPS cases), the books of `tests/parity/both-books.ts` (family-b, lakh, real-names), the sweep families sweep-1 to sweep-30 and the
review's hard books: 77 books, 254 scopes, 7,112 rows a dashboard. The new dashboard's client scopes are the book cut to the client.

- **Round 2 against round 1.** Current dashboard: 142 rows move (Commodities 72, Debt 44, the cash row 26, which weighs by Debt);
  no Within becomes a breach on any profile; a breach becomes Within 47 or 48 times a profile; 48 scopes cross. New dashboard: 96
  rows move (Commodities 75, Debt 11, the cash row 10); a breach becomes Within 50 to 52 times a profile; Within becomes a breach
  twice, on the Balanced profile, both on hard book 2, whose Debt reads 39.45% (below 40%) where it read 54.74%; 52 scopes cross.
  No other row moves on either dashboard.
- **Round 2 against main.** Current dashboard: 1,463 rows move, all of them the rows of the table above; Balanced: Within to a breach
  122, a breach to Within 284. New dashboard: as against round 1 (round 1 did not change it).
- **After round 2** the allocation rows of the two dashboards are equal on every scope but the books IP-05 and IP-06 name; Debt is
  equal on all 254 scopes. The cash row still differs on the sweep books and on hard book 2 (the new look-through's debt cash
  share, LT-23).
- Hand-worked (`tools/regression/CR-0027-ips-market-value.js`, `tests/unit/engine/ips-unsplit-hybrid.test.ts`): family-a's Equity is
  (6.4079 + 0.5427 x 29.0029%) / 8.7443 Cr = 75.08%. Sweep-1's Commodities are the Gold and Silver holdings, 1.586261 / 34.986614 Cr =
  4.53% (round 1: 7.54%, with a hybrid SIF of 1.050222 Cr added; before CR-0027: 25.93%), and the sentence states the SIF: "Rs 1.05
  Cr (3.00% of the portfolio)". Hard book 1b's Commodities are its gold alone, 0.5 / 10.5 = 4.76% (round 1: 33.33%). Hard book 2's
  Debt is (3.0 + 2.0 x 33.4876% + 1.0 x 35.8703% + 1.0 x 31.084%) / 11 = 39.45% on both dashboards (round 1: 39.59% on the current
  dashboard, its rows adding to 100.14%; 54.74% on the new, adding to 115.29%).

- **Round 3 against round 2** (78 books with hard book 4, 256 scopes, 7,168 rows a dashboard): only the cash row moves. Current
  dashboard: 18 rows, by 0.01 to 0.08 point, up or down (a hybrid's cash now weighs by its capped sleeve), no verdict
  crosses. New dashboard: 10 rows, all lower (0.01 to 4.82 points); a breach becomes Within on three scopes (the look-through sweep's
  client C at +0.63 and hard book 2's family and client at +3.20, on the Moderately Conservative, Balanced and Moderately
  Aggressive profiles); nothing becomes a breach.
- **Round 3 against main.** Current dashboard: 1,463 rows move (the rows of the table above), 208 scopes cross; Balanced: Within to a
  breach 122, a breach to Within 284. New dashboard: 97 rows move (Commodities 75, Debt 11, the cash row 11), 53 scopes cross;
  Balanced: Within to a breach 2 (hard book 2's Debt), a breach to Within 53.
- **After round 3** the allocation rows of the two dashboards are equal on every scope but the odd-label books (IP-06, 8 rows); the
  cash row differs on the sweep books by 0.01 to 0.34 point and on hard book 2 by 0.12 point (the negative cash rows, LT-23, KI-541),
  on the odd-label books (IP-06) and where there is no look-through (IP-04). The identity holds on every scope of both dashboards.
- **Round 4 against round 3** (79 books with hard book 5, 258 scopes, 7,224 rows a dashboard; the five bands of the current
  dashboard's table, of which the new dashboard's three profiles are the Conservative, Balanced and Aggressive columns): the same
  74 rows move on each dashboard (Equity 28, Debt 28, International Equity 12, Unlisted Equity 6, which divide by Equity); the cash
  row and every other row do not move. 11 scopes change verdict on at least one profile, the same 11 on both dashboards (hard books
  2 and 5, family and client, the real-names book's client C and six sweep families' scopes): Conservative, a breach becomes Within
  twice (hard book 5) and nothing becomes a breach; Balanced, Within to a breach 4, a breach to Within 10; Moderately Aggressive
  10 and 3; Aggressive 3 and 0 (less equity: the arbitrage funds' shares leave Equity). 28 scopes hold an arbitrage fund.
- **After round 4** the allocation rows of the two dashboards are equal on every scope but the odd-label books (IP-06, 8 rows, as
  before) and hard book 5 (4 rows: Motilal Oswal Arbitrage's stated unhedged equity, KI-541); the stated amount differs on hard
  book 5 only. The identity holds on every scope of both dashboards.

## Parity of the two dashboards

`tests/parity/ips.parity.test.ts`: the allocation rows are equal on every run but IP-05 (books the current dashboard's reader does
not read) and IP-06 (labels that are no class name: Equity, Commodities and the cash row). IP-07 (the sweep's look-through) now names
only the rows that still differ: the rating rows, the single issuer and the cash row (LT-23); its Debt row is equal. A new test
checks, on every scope of every book and of the hard books, on both pages, that the four allocation rows + the unsplit hybrids + the
holdings in no IPS class (as the page states them) = 100%, and that the second sentence is printed exactly when that amount is not zero,
in the same words on both pages. `tests/parity/both-books.ts` still leaves out a hybrid whose stored weights add up to
more than 105: the IPS rows no longer need it, but the debt look-through's mixes and the cash row of such a fund still differ (LT-23,
the owner's ruling of 3 Dec 2026). `tests/parity/both-dashboards-ledger.json` BD-04 names only the cash row of the sweep families.

## Tests

`tools/regression/CR-0027-ips-market-value.js` (a hand-built model for each part of the rule; family-a, sweep-1, hard book 2 (rows and
the cash row) and hard book 4 by hand; the tab and the slide print both sentences once each); `tests/unit/engine/ips-unsplit-hybrid.test.ts` (the hard books on
both dashboards, hard book 2's cash row and hard book 4 by hand); `tests/unit/insights/cio-ips-rows.test.ts` (the CIO sentences against
the IPS rows); `tests/unit/views/ips-controls.test.ts` and `tests/exports/pptx/c12-ips.test.ts` (the sentence under the table and
on C-12); the IPS parity test; `tools/regression/KI-146-ips-actuals.js`.
