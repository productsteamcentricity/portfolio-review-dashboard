# CR-0027: the IPS allocation rows on market value, with the hybrid sleeves, on both dashboards

- **Asked:** the owner's decision OD-13 of 19 Oct 2026 (`docs/audits/2026-10-19-decisions.md`; PRD R-IP-1; KI-066): "Measure on
  CMV, including the hybrid sleeves. With no unlisted holdings, show a dash, not a breach." The new dashboard has measured this way
  since its IPS section (`app/src/engine/ips.ts`); round 1 (21 Dec 2026, W-228) made the current dashboard's rows the same. Round 2
  (21 Dec 2026, W-234, the Moderator's ruling D268 on the review V-209) makes both dashboards place a holding on an allocation row only
  by its own split on file: a hybrid with no split on file is on no row and its amount is stated, and a hybrid's debt sleeve is capped.
- **Status:** in review; built on `fix/cr0027-ips-market-value` from `feat/live-batch-3` (on CR-0024's single-scheme row), main
  merged in. Goes live only on the owner's word.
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
| Cash & Cash Equivalent | the look-through's cash shares weighed by Equity and Debt, over the book |

- A Hybrid holding's **equity sleeve** is the part of its market value the look-through reads as equity, at its own split
  (HYBRID_ANALYTICS). Its **debt sleeve** is min(the vendor's debt weight, 100 minus the equity weight) of its market value
  (D268 B), so that a holding never counts for more than its value: the vendor's debt rows of an arbitrage or equity-savings
  fund can add up to more than what its equity leaves (Axis Arbitrage: 66.5124% equity, 100.1033% debt).
- A Hybrid holding with **no equity and debt split on file** (neither sleeve: a hybrid SIF, for which there is no SIF look-through;
  a fund of funds, which the look-through leaves out by design; a fund with no record) is on no allocation row (D268 A). Its
  market value is stated once, under the IPS table on the screen and on the IPS slide, in the same words on both dashboards:
  "Hybrid funds with no equity and debt split on file: Rs X Cr (Y% of the portfolio), on no row." Nothing is printed when the
  amount is zero.
- So the four allocation rows add up to 100% less that amount, and less any holding the IPS has no class row for (an AIF filed
  under "Others"; on the new dashboard, an asset label that is no class name, IP-06). A dash has no status. Every other IPS row
  reads as before.

**Open question (not built, KI-540):** an arbitrage fund's equity sleeve is its gross equity, the shares it holds (64% to 77% for
the arbitrage funds of the reference data), most of it hedged by short futures. Both dashboards count that gross equity as Equity
for the IPS bands, so a Conservative book that holds arbitrage funds can show an equity breach. The reference data carries no
equity split net of the hedges for the IPS rows, and OD-13 does not settle whether hedged equity counts. The CIO page's equity
sentence reads net of hedges. This is the owner's question; until he answers, the rows read the gross equity.

## Where

- Current dashboard, two scripts in file-name order:
  - `tools/patches/2026-12-21-cr0027-ips-market-value.js` (round 1): engine, `computeReview`'s analytics pass: `noteFund` also adds
    each holding's exposure to an array by the holding's position (`equityAnalytics.sleeveCr`, `debtAnalytics.sleeveCr`, crore;
    ENGINE's surface is unchanged); UI script, `window.getIPSData`: the Equity and Debt measure; the three unlisted rows.
  - `tools/patches/2026-12-21-cr0027-ips-unsplit-hybrid.js` (round 2, stacked on round 1's, so that round 1's reviewed script
    stays as it was reviewed): `getIPSData`: a Hybrid holding with neither sleeve adds its value to the unsplit amount; the debt
    sleeve is capped at the holding's value less its equity sleeve; REITs and Commodities are their classes; `getIPSData` returns
    `unsplitHybrid` and `unsplitNote`; `renderIPS` prints the sentence under the table; the IPS slide prints it on its last page.
    The Debt Analytics tab, its rating and issuer shares and the debt averages are not changed: only the IPS reads the cap.
- New dashboard: `app/src/engine/ips.ts` (`allocationBasis`, `ipsUnsplitHybrid`), `app/src/views/ips-vm.ts` (`unsplitSentence`,
  `IpsVM.unsplit`, first in C-12's footnote), `app/src/ui/components/ips-table.tsx` (a paragraph under the table, not in the folded
  notes), `app/src/exports/pptx/components/C-12-ips-compliance.ts` (the sentence protected in the footnote).
- **Readers of these rows:** the IPS tab and the IPS slide on each dashboard (C-12 on the new one). No workbook sheet, AI Analyst
  input or observation sentence reads them on either dashboard (`getIPSData`'s `classCMV` and `window.IPS_PROFILES` have no
  reader). The CIO observation pages (CR-0020) are not on main yet; their allocation rows read the same rule when they land.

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

## Parity of the two dashboards

`tests/parity/ips.parity.test.ts`: the allocation rows are equal on every run but IP-05 (books the current dashboard's reader does
not read) and IP-06 (labels that are no class name: Equity, Commodities and the cash row). IP-07 (the sweep's look-through) now names
only the rows that still differ: the rating rows, the single issuer and the cash row (LT-23); its Debt row is equal. A new test
checks, on every scope of every book and of the hard books, on both pages, that the four allocation rows add up to 100% less the
unsplit hybrids and the holdings in no IPS class. `tests/parity/both-books.ts` still leaves out a hybrid whose stored weights add up to
more than 105: the IPS rows no longer need it, but the debt look-through's mixes and the cash row of such a fund still differ (LT-23,
the owner's ruling of 3 Dec 2026). `tests/parity/both-dashboards-ledger.json` BD-04 names only the cash row of the sweep families.

## Tests

`tools/regression/CR-0027-ips-market-value.js` (a hand-built model for each part of the rule; family-a, sweep-1 and hard book 2 by
hand; the tab and the slide print the sentence once each); `tests/unit/engine/ips-unsplit-hybrid.test.ts` (the three hard books on
both dashboards); `tests/unit/views/ips-controls.test.ts` and `tests/exports/pptx/c12-ips.test.ts` (the sentence under the table and
on C-12); the IPS parity test; `tools/regression/KI-146-ips-actuals.js`.
