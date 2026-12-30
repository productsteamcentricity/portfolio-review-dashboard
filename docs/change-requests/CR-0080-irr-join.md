# CR-0080: each holding shows the XIRR of its own transactions

- **Asked (the owner, 30 Dec 2026):** "In the current dashboard, when I have uploaded the base file, the Xirr show as blank "-". When I have uploaded
  the cashflow report wrong values are being shown. Check and correct the issue, this has been highlighted yesterday as well".
- **Status:** in review (W-310, branch `fix/xirr-join`, 30 Dec 2026).
- **Scope:** a calculation: it goes to the financial reviewer. This part is the current dashboard. With the base file alone every fund has its
  XIRR since CR-0056.

## What was wrong (the current dashboard, with a cash flow report loaded)

1. **The option.** A holding was matched to an instrument of the report by a name matcher that drops the plan and option words. The Growth and the
   IDCW option of a scheme were then one name, and the first in the report answered for both. A client who had moved from one option to the
   other could read the sold option's XIRR on the holding, and the asset, product and Grand Total rows, the Fund IRR page, the
   observations and the AI Analyst's advice followed it.
2. **The distributor.** One fund held through two distributors stands on two rows. Both rows printed the XIRR of all the fund's transactions
   together.
3. **A report removed or replaced.** A holding on one row kept the XIRR of the earlier report until the base file was loaded again.
4. **Nothing on the screen said so.** The base file states an XIRR for the same rows, and no line compared the two.

## The rule

**The join** is the new dashboard's (`matcherJoin`, `app/src/engine/returns/scope.ts`), as one named function of the page (`irrNameJoin`). It decides
all the holdings of a client together:

1. An equal name joins, spacing and case aside.
2. A name so taken is closed to the other holdings, except to the same fund spelt another way.
3. Any other holding joins only an instrument whose stated plan, option, payout, numbers and ISIN agree with its own and whose distinctive words are the
   same. Two candidates join nothing. A name that states no plan is never read as Direct.
4. An instrument that two different holdings reach in step 3 joins neither.

A holding that joins nothing **keeps the base file's figure**: never another fund's, never a blank where the base file states one. The
name matcher itself and its other readers (performance, analytics, ranks) are unchanged.

**The distributor.** Where the report's transactions of a fund carry two or more distributors, each row takes the transactions of its own. The
two files are compared without the "(ARN-...)", case, spaces and full stops. This holds only when all of these are true; otherwise the rows share
the fund's figure, as before:

- every row of the fund names exactly one distributor of the report, and that distributor has a Closing row;
- no two rows name the same one;
- no transaction of the fund, on the fund's side or the benchmark's, is without a distributor.

The XIRR and the benchmark XIRR are always over the same distributors. A folio number is not used: one folio can stand under two distributors.

**Totals** (asset, product, Grand Total) pool the transactions of their rows, each once. The transactions of a distributor that no row carries are in no
row; the note under the table counts them, with the amounts.

**The Fund IRR page and the "client-level XIRR" of a drafted rationale** speak of the fund: they stay the fund's own figure over all its distributors.

**The CIO pages** read a holding's XIRR off its row. They read it off the report's instrument line before, which is the same figure wherever
a fund stands on one row a client.

**The check.** With a cash flow report loaded, the status line on the screen names each holding whose XIRR from the transactions is more than 1.00
percentage point outside what the base file states for its rows, the widest gap first, five at most:

> Check: the XIRR of 1 holding differs from the base file's by more than 1 point: Nilgiri Flexi Cap Fund - Regular Plan - Growth 14.00% against 11.70%.

- Nothing is said when all agree. The line is on the screen only, never on a slide or in the workbook.
- A row held under a year that states its absolute return is compared by the rate a year of its own date and values ("annualised").
- The two files may end on different dates. Up to 31 days apart, a difference that is gone when the transactions are valued as the base file values
  them, on its date, is not named. Further apart, one sentence says that the figures are not checked.

## Worked example (invented, for the financial reviewer)

The book is `tests/fixtures/irr-join-book.cjs`, valued to 30 Nov 2026. Each purchase still held was made on 1 Dec 2023, 1,095 days before.

| Client P | Transactions | Closing value (₹) | XIRR | On the page before |
| --- | --- | --- | --- | --- |
| Nilgiri Flexi Cap, Growth | 1,00,00,000 invested | 1,00,00,000 x 1.14^3 = 1,48,15,440 | 14.00% | -10.00% |
| The same scheme, IDCW (sold) | 50,00,000 on 2 Dec 2019; 40,50,000 back on 1 Dec 2021 | none | -10.00%, in no row | |
| Kaveri Midcap through Alpha | 1,20,00,000 invested | 1,20,00,000 x 1.18^3 = 1,97,16,384 | 18.00% | 13.23% |
| Kaveri Midcap through Beta | 80,00,000 invested | 80,00,000 x 1.06^3 = 95,28,128 | 6.00% | 13.23% |
| Kaveri Midcap through Gamma (left) | 20,00,000 on 1 Dec 2021; 24,20,000 back on 1 Dec 2023 | none | in no row, counted in the note | |

- **Equity:** (1,48,15,440 + 1,97,16,384 + 95,28,128) / 3,00,00,000 = 1.468665, and 1.468665^(1/3) - 1 = **13.67%**. The page showed 9.46%.
- **Kaveri Midcap on the Fund IRR page**, over its three distributors: **13.23%**, as before.
- **A Direct plan whose Regular plan was sold:** the report has only the Regular plan, so the holding keeps the base file's 6.50%.

## Limits

- **A report that names one distributor for a fund held on two rows** gives both rows the fund's figure. The check names a row whose base-file XIRR is more
  than a point away.
- **A fund that joins no instrument** keeps the base file's figure, and the note under the table counts it.
- **The tax lots are unchanged.** They match by the exact name and always did. A fund held through two distributors has one set of lots
  against two rows, so its units do not reconcile and it stands under "not reconciled" on the Taxation tab, as before (KI-596).

## Changes

- `index.html`, by `tools/patches/2026-12-30-w310-1-irr-join.js` (anchored; a second run writes nothing).
- `app/src/insights/legacy-adapter.ts` (a holding's figures off its row) and the insight bundle built from it, `insights-567d957d.js` ->
  `insights-64503d1e.js`, by `tools/patches/2026-12-30-w310-2-insights-bundle.js`. Every book with one distributor a fund gives the same output to
  the byte.
- `tools/regression/CR-0080-irr-join.js` (fails on the page before), `tests/parity/irr-join.parity.test.ts` (both joins over 3,000 generated books and the 559
  cases of the guarded join), `tools/check-invariants.js` (two exported names).
- `data/` is untouched. Known issues closed here: KI-593, KI-594 (the current dashboard), KI-595; filed: KI-596.
