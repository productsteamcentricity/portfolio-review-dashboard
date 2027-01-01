# CR-0080: each holding shows the XIRR of its own transactions

- **Asked (the owner, 30 Dec 2026):** "In the current dashboard, when I have uploaded the base file, the Xirr show as blank "-". When I have uploaded
  the cashflow report wrong values are being shown. Check and correct the issue, this has been highlighted yesterday as well".
- **Status:** the current dashboard: W-310, branch `fix/xirr-join`, 30 Dec 2026 (live since 31 Dec). The new dashboard: in review (W-326, branch
  `feat/next-own-distributor`, 1 Jan 2027; "The new dashboard" below).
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

**The distributor.** Where the report's transactions of a fund carry two or more distributors, each row takes the transactions of its own, provided that
every one of the distributors is a whole account; otherwise the rows share the fund's figure, as before. A change of distributor is no sale:
after one, the purchase stands under the first distributor and the value under the second, and the row must keep its XIRR since the purchase. A
report writes a change in several ways or not at all, so all of this must be true (`irrOwnFlows`, one function of the page):

1. **Every row its own.** Each row of the fund names exactly one distributor of the report, which has a Closing row; no two rows name the same one; no
   transaction, on the fund's side or the benchmark's, is without one.
2. **Whole accounts.** At every distributor of the fund, one the client left included, the units bought less the units sold are the units of its Closing
   rows (none without one), within 1.5% of the larger of units bought and units held. Units are amount over price, on the fund's side. A
   dividend payout, known by its transaction type, moves no units; any other row without a price leaves the units unknown, and the rows share.
   The 1.5% lets a sale net of a 1% exit load pass.
3. **No units that moved.** Units that left one distributor did not come to another within 7 days, within 1.5%: any row, or the sum of several, against any
   row or the sum of several, whatever the report calls them.
4. **The base file agrees.** Where the base file states an XIRR for a row, the row's own figure is no farther from it than the fund's is. Both are taken on
   the base file's date, and an absolute return under a year is read as a rate a year, as in the check below.

The two files' distributors are compared without the "(ARN-...)", case, spaces and full stops. The XIRR and the benchmark XIRR are always over the
same distributors. A folio number is not used: one folio can stand under two distributors.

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

A fund whose units move (Krishna Value: 2,00,000 units bought through Alpha at ₹50 on 1 Dec 2023, ₹75 a unit on 22 Aug 2026, ₹70.2464 on 30 Nov
2026, so 12.00% a year since the purchase; one row in the base file, through Beta):

| What the report has | The row's own transactions would give | Shown |
| --- | --- | --- |
| the purchase under Alpha, the value under Beta | nothing: a value and no purchase | 12.00% |
| the same, and 2,000 units bought through Beta 200 days before the end | 4,40,680% | 11.97%, the fund's over both purchases |
| Transfer Out under Alpha and Transfer In under Beta on 22 Aug 2026 | -21.26%, since the move | 12.00% |
| no move: 2,00,000 units through Alpha, and as many bought through Beta two years before the end; a row each | 12.00% and 10.58% | 12.00% and 10.58%, each its own |

## The new dashboard (W-326)

The join was right there already; the rule on the distributor was missing. `app/src/engine/returns/own-distributor.ts` is `irrOwnFlows`, condition for condition.

The invented book with the fund on two rows and the Flexi Cap fund beside it (purchases of 1 Dec 2023, no third distributor), XIRR / BMXIRR:

| Row | By hand | Current page | New dashboard before | New dashboard now |
| --- | --- | --- | --- | --- |
| Kaveri Midcap through Alpha | 18.00 / 12.00 | 18.00 / 12.00 | 13.50 / 10.82 | 18.00 / 12.00 |
| Kaveri Midcap through Beta | 6.00 / 9.00 | 6.00 / 9.00 | 13.50 / 10.82 | 6.00 / 9.00 |
| Category Mid Cap Fund: ((1.2 x 1.18^3 + 0.8 x 1.06^3) / 2)^(1/3) - 1, and with 1.12 and 1.09 | 13.50 / 10.82 | 13.50 / 10.82 | 13.50 / 10.82 | 13.50 / 10.82 |
| Equity, Mutual Funds, Grand Total | 13.67 / 10.88 | 13.67 / 10.88 | 13.67 / 10.88 | 13.67 / 10.88 |

- **Where it is read.** A holding's figure is decided in one place (`holding-returns.ts`), so the screen, the client's slide, the workbook, the CIO pages and the SWOT read the
  same. The AI Analyst takes the fund's rows together (13.50 against 10.82), as on the current page.
- **The totals** (product, category, asset class, entity) pool the flows of their rows, each once. Flows of a distributor that no row carries are in none of them any more: with the
  third, sold-out distributor in the report they were in the totals of the holdings tables before.
- **The Fund IRR section** is unchanged: the fund's line and its line among the contributors are the fund's own figure over all its distributors (13.23% with the third). A note there and
  in the workbook names a distributor that has flows of a held fund and no holding of it.
- **The view of one distributor:** among its contributors a holding shows its own figure. The view's own total is as before (KI-600).
- **Rows that cannot be told apart** share the fund's figure, as on the current page and as before. Neither dashboard has a note for it.
- **No check line:** the sentence on the status line that compares the transactions with the base file is the current page's only.


## Limits

- **A report that names one distributor for a fund held on two rows** gives both rows the fund's figure. The check names a row whose base-file XIRR is more
  than a point away.
- **A report that writes one side of a move only** (a Transfer Out, and nothing at the second distributor): the rows share the fund's figure, which then
  counts the moved value twice, as before. The check names the row where the base file states its XIRR.
- **A true sale at one distributor and a purchase of as many units at another in one week** is read as a move: the rows share the fund's figure.
- **A reinvesting option at several distributors:** reinvested units are not in the report, so its accounts are not whole and its rows share.
- **A fund that joins no instrument** keeps the base file's figure, and the note under the table counts it.
- **The tax lots are unchanged.** They match by the exact name and always did. A fund held through two distributors has one set of lots
  against two rows, so its units do not reconcile and it stands under "not reconciled" on the Taxation tab, as before (KI-596).

## Changes

- `index.html`, by `tools/patches/2026-12-30-w310-1-irr-join.js` and `2026-12-30-w310-3-whole-accounts.js` (anchored; a second run writes nothing).
- `app/src/insights/legacy-adapter.ts` (a holding's figures off its row) and the insight bundle built from it, `insights-567d957d.js` ->
  `insights-64503d1e.js`, by `tools/patches/2026-12-30-w310-2-insights-bundle.js`. Every book with one distributor a fund gives the same output to
  the byte.
- `tools/regression/CR-0080-irr-join.js` (fails on the page before; its section 5 has the ways a move is written, by hand),
  `tests/parity/irr-join.parity.test.ts` (both joins over 3,000 generated books and the 559 cases of the guarded join), `tools/check-invariants.js`
  (three exported names).
- The new dashboard (W-326): `own-distributor.ts` (new), `holding-returns.ts`, `sleeve-xirr.ts`, `scope.ts`, `review-returns.ts`, `rows-xirr.ts` in `app/src/engine/returns/`,
  one note in `app/src/views/returns.ts`. `tests/unit/returns/own-distributor.test.ts` (by hand) and `tests/parity/own-distributor.parity.test.ts` (generated funds with
  moves, payouts and instalments, and an invented book to every output, on both dashboards).
- `data/` is untouched. Known issues closed here: KI-593, KI-594 (the current dashboard; the new one by W-326), KI-595; filed: KI-596, KI-600 (W-326).
