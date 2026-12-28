# CR-0056: the IRR of every fund when only the base file is uploaded

- **Asked (the owner, 28 Dec 2026):** "If someone has just uploaded the base file template, then the current/live dashboard is not picking up
  the irr numbers for all the funds. Fix this issue".
- **Status:** in review (W-282, branch `fix/base-file-irr`, 28 Dec 2026).
- **Scope:** both dashboards. A calculation: it goes to the financial reviewer.

## What was wrong

1. **A fund on more than one row.** The template has a row per purchase and no folio column. The rows of one fund of one client are one holding,
   and since CR-0036 (27 Dec 2026) a holding whose rows state different XIRRs showed none, because an average of XIRRs is not an XIRR. The
   transactions of an IRR file gave it one; with the base file alone it stayed blank, on the screen, the slides and in the workbook.
2. **One fund held by two clients** at different XIRRs: each client's table was right, the family's line on Fund IRR was blank.
3. **The current dashboard only:** 12.5% typed into Excel is stored as 0.125 with a percent format, and was read as 0.125%.

## The rule

**One XIRR per holding, computed from its own rows, never an average.** Each row's invested value is paid in on its purchase date; the sum of the
rows' market values is the value on the valuation date. The rate is found by the solver each dashboard already has (actual/365, annualised under
one year too, as every other XIRR of the page).

**The guard.** It is computed only where the rows are plain purchases, which the file itself proves: every row has its purchase date, both
amounts and an XIRR, and the row's XIRR computed the same way is the file's to 0.05 percentage points (`ROWS_XIRR_TOL`: 0.005 for the file's two
decimals, the rest about one day's difference of date on a holding of a year). Otherwise nothing is computed and the holding is listed row by row
with the file's own figures.

**The benchmark XIRR** the same way: the same flows, each row's end value its invested value grown at the row's own BMXIRR over days / 365. It
needs a BMXIRR on every row. Where the file states none for the holding, the XIRR stands and the benchmark is blank.

**The date** is, in this order: the file's Valuation Date column (the template has none); the date the file's rows imply; the page's as-on date.
A plain purchase implies its date: days = 365 x ln(market value / invested) / ln(1 + XIRR). A row whose rounded XIRR leaves that open by more than 2
days (`ROWS_DATE_LOOSE`: a tiny return, a very old purchase) is not asked. The rows agree when more than half of those asked are within 3 days
of their median (`ROWS_DATE_SPREAD`) and their purchase dates are more than 6 days apart: absolute returns all imply 365 days, so rows of one
purchase date prove nothing. Of the days within that spread, the one at which most of them give the file's XIRR is taken. It is used for this
computation only: the as-on date, taxation and everything else stay as set.

**What comes first:** an IRR file's transactions, where the holding is joined to them (as before); then the figure all rows agree on (as
before); then the computed figure; then the rows one by one.

**One fund held by several clients:** the family's line pools all their rows under the same guard; else it prints the figures of the file
("12.50% / 18.00%"; more than three as the lowest and the highest).

**Not changed:** asset, product and Grand Total rows show NA without an IRR file (the owner's rule of 26 Dec 2026), and a contribution is
the allocation times the line's XIRR.

## Worked example (synthetic, for the financial reviewer)

One fund, three purchases of ₹10,00,000, valued to 30 Nov 2026.

| Purchase date | Days | Market value (₹) | XIRR in the file | Row's own XIRR | BMXIRR | Benchmark end value (₹) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 Dec 2023 | 1,095 (3 years) | 13,31,000 | 10.00% | 1.331^(1/3) - 1 = 10.00% | 8.00% | 10,00,000 x 1.08^3 = 12,59,712 |
| 30 Nov 2024 | 730 (2 years) | 13,22,500 | 15.00% | 1.3225^(1/2) - 1 = 15.00% | 11.00% | 10,00,000 x 1.11^2 = 12,32,100 |
| 30 Nov 2025 | 365 (1 year) | 11,25,828 | 12.58% | 1.125828 - 1 = 12.5828% | 14.92% | 10,00,000 x 1.1492 = 11,49,200 |
| Together | | 37,79,328 | | | | 36,41,012 |

- **The guard:** the largest difference is 12.5828 - 12.58 = 0.0028 points, within 0.05.
- **The XIRR is 12.00%:** 10,00,000 x (1.12^3 + 1.12^2 + 1.12) = 10,00,000 x (1.404928 + 1.2544 + 1.12) = 37,79,328, the value exactly. The average of the
  three figures by market value would say 12.52%.
- **The benchmark is 10.00%:** at 10%, 10,00,000 x (1.331 + 1.21 + 1.1) = 36,41,000 against 36,41,012; the 12 rupees come from the rounding of 14.92%
  and move the rate by 0.0002 points.
- **The implied date:** row 1: 365 x ln(1.331) / ln(1.10) = 1,095 days after 1 Dec 2023; row 2: 365 x ln(1.3225) / ln(1.15) = 730 days after 30 Nov
  2024; row 3: 365 x ln(1.125828) / ln(1.1258) = 365.1 days after 30 Nov 2025. All three give 30 Nov 2026. With 3 Dec 2026 typed on the page the
  fund still shows 12.00%, "to 30 Nov 2026, the valuation date implied by the base file".

## What a user sees

- One line per fund with its XIRR and BMXIRR, and under the table "XIRR computed from the base file's purchase rows for 1 holding of several
  rows, to 30 Nov 2026." The Fund IRR page has the same sentence.
- Where it cannot be computed: the fund's rows one by one, with the reason under the table. The rows add up to the holding, which is still one
  holding in every count.
- A blank cell in the file stays blank. Nothing is estimated.

## What makes a real file fail the guard

A dividend paid out, a partial redemption or a switch inside a row; a row that is itself several purchases (a monthly plan on one line); an
absolute return printed for a holding under one year; an exit load or a tax in the vendor's XIRR; a vendor that counts days another way; a row with
no purchase date; and a wrong as-on date where the rows do not imply one.

## For the owner

1. The same method could give the asset, product and Grand Total rows from the base file alone. They stay NA under his rule of 26 Dec 2026;
   his decision.
2. A file that holds plain fractions (0.125 with no percent format) is still read as 0.125% on the current dashboard, as before (KI-005); the new
   dashboard asks the analyst.

## Changes

- Current dashboard: `tools/patches/2026-12-28-w282-1-base-file-irr.js` (`rowsXirr`, `rowsImpliedDay`, `baseAoa`).
- New dashboard: `app/src/engine/returns/rows-xirr.ts`, applied in `holding-returns.ts`.
- Tests: `tools/regression/CR-0056-base-file-irr.js`, `tests/parity/base-file-irr.parity.test.ts`, `tests/fixtures/rows-xirr-book.cjs`.
