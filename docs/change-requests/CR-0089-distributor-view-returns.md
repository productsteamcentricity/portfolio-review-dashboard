# CR-0089: XIRR and BMXIRR in the view of one distributor

- **Source:** KI-600 (found by W-326); the owner's rule of 31 Dec 2026 (XIRR for each instrument, entity, category and asset class from its own transactions).
- **Status:** in review (W-341).
- **Scope:** the new dashboard (`app/src`), the view of one distributor ("Adviser: ...") with a cash flow report that has a distributor column. `index.html`, `data/` and the
  insights bundle are untouched.
- **Decision:** D559. It changes nothing of [CR-0080](CR-0080-irr-join.md) or [CR-0085](CR-0085-weighted-base-xirr.md): the view now follows them.

## Before

1. The base file writes "Sample Distributor (ARN-00000)", the report "Sample Distributor": the view found no transactions, "there are no cash flows".
2. One fund held through two distributors left the view of either without any figure, also where CR-0080 tells the transactions of the two apart.

## The rule

1. **Whose a transaction is.** The two files are compared as CR-0080 compares them (`distributorKey`: without the ARN, letter case, spaces and full stops).
   The key leaves the ARN out, so **it cannot tell two distributors of one name apart**. Where the two files state more than one ARN under one name, a transaction belongs to
   the distributor whose ARN it states; one that states no ARN belongs to nobody, and the views it may concern give the reason. The two are never joined.
2. **A fund all of whose transactions are the view's** is in the view whole, as before, without the benchmark rows the report has under another distributor whose fund rows it lacks.
   **A holding of the fund without a distributor in the base file** (review V-297, M2): no figure for the view; the reason names the fund and the base file, where the distributor is to be added.
3. **A fund with transactions of several distributors:** the view takes its own part, fund and benchmark alike, where CR-0080 tells the accounts apart (every row names a distributor,
   every distributor is a whole account in units, no units went from one to another, and the base file's XIRR does not speak against it).
   **The benchmark rows are checked against the fund's** (review V-297, M1): a part with benchmark rows is told apart only if they buy for the same money as its fund rows (within the 1.5% of the
   units), and if it has no row too many or too few (purchase, sale, payout, closing value) where another distributor of the fund has one too few or too many. Else the reason, which
   says that it is the benchmark rows. A part without any benchmark row keeps its XIRR; its benchmark is not covered (the 90% rule).
4. **Not told apart** (a blank distributor, units that do not fit, a move, one fund through two ARNs of one name, all rows under one distributor while the base file has the fund with
   another too): no guess. The view's totals are missing and the note names the fund and the reason, as before.
   For the two ARNs this holds also where every row states its ARN: CR-0080 tells the accounts of a fund apart by the name alone, and its lines are not changed here.
5. **A holding whose fund's transactions are all under another distributor or under none** counts as a holding without transactions: the view's figure stands from 90% of the market value
   (CR-0085), and a note names the holding. Before, it was counted as covered although none of its transactions was in the figure.
6. **Closed positions** stay in the view's total since inception, as in the whole portfolio's, with this distributor's transactions only: also of a fund sold out at both, and of a fund this
   distributor has sold out and another still holds. Where the client still holds the fund elsewhere, the marker and the note say "no current holding with this distributor", not "Redeemed".

Every level reads the same flows: the view's total, client, asset class, product and instrument of the Fund IRR section, the CIO pages and the sheet Fund IRR. The sleeves of
the SWOT and of the CIO pages pool the view's own holdings as well, and no longer the whole of a fund that is not told apart.

**No average here.** CR-0085 averages in the holdings tables of a client only, and leaves the Fund IRR section to the transactions. A distributor has no holdings table, so no
average by market value is shown in its view. The category is a level of the holdings tables too, not of the Fund IRR tree.

## Worked example (invented)

Purchases of 1 Dec 2023, valued on 30 Nov 2026 (three years), XIRR / BMXIRR:

| Holding | Distributor | Invested (Cr) | Its own |
| --- | --- | --- | --- |
| Kaveri Midcap | Alpha | 1.20 | 18.00 / 12.00 |
| Kaveri Midcap | Beta | 0.80 | 6.00 / 9.00 |
| Nilgiri Flexi Cap | Alpha | 1.00 | 14.00 / 11.00 |
| Godavari Liquid (another client) | Beta | 0.40 | 6.00 / 6.20 |

- **Alpha:** ((1.2 x 1.18^3 + 1 x 1.14^3) / 2.2)^(1/3) - 1 = **16.22%**; ((1.2 x 1.12^3 + 1 x 1.11^3) / 2.2)^(1/3) - 1 = **11.55%**.
- **Beta:** **6.00%**; ((0.8 x 1.09^3 + 0.4 x 1.062^3) / 1.2)^(1/3) - 1 = **8.08%**.
- Before: "there are no cash flows" in both.

## Evidence

- `tests/unit/returns/distributor-view.test.ts`: from the two files as loaded; every line of every view against a solver of the test's own over the book's rows of that distributor;
  instalments, a part sale, funds sold out; the views together have every transaction once; the cases that are not told apart; two ARNs.
- 1,600 generated books against main 4b901180: the whole portfolio and every client equal to the byte; each of the 643 views of a distributor that had a figure keeps it; a
  view that is told apart has all its own transactions and no other.
- Review V-297's books: a benchmark purchase, or every benchmark row, of Beta's Kaveri under Alpha gave Alpha 0.59% and 10.88% against 11.55% by hand; a Kaveri holding with no distributor in the base
  file gave Alpha 12.89% against 16.03% for its own two holdings. Each now has the reason.

## A view can lose a figure it had

In files that write the distributor in one way, a view whose holding and transactions disagree had a figure over another's money, or on part of its value. It now has the reason, or "under 90%". **The usual
cause is a change of distributor:** the base file has the new one, the report still the old. Of the 48 views with a figure in the review's damaged files, 32 lost it, each rightly; none that stayed changed.

## Limits

- **Each holding's own line** among the contributors shows the holding's XIRR as on every other screen (D220): where a fund is not told apart, that is the fund's figure over all its
  distributors (CR-0080).
- **A name that differs by more than case, spaces, full stops and the ARN** ("Pvt Ltd" and "Private Limited") is another distributor: the view has no transactions, and the note names its holdings.
- **A benchmark that is wrong in itself** (a wrong amount of a sale or of the closing value under the right name) is not found by this check.
- **Units moved from one distributor to another more than a week apart**, where the benchmark sheet writes the move in at the benchmark's own value: the money differs from the fund's, so the view of
  the distributor that received them has the reason and no figure (review V-297's book: 3.79% / 8.14% before this check).
- **Each holding's own line has no such check of its benchmark rows** (CR-0080, both dashboards): KI-602. A fund left out for its benchmark still counts as covered: KI-603.
- **One fund that is not told apart** leaves the whole view without totals, as before.
