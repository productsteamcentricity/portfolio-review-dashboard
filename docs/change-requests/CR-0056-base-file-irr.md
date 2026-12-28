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
rows' market values is the value on the valuation date. The rate is found by the solver each dashboard already has (actual/365).

**The guard.** It is computed only where the rows are plain purchases, which the file itself proves: every row has its purchase date, both
amounts and an XIRR, and the row's XIRR computed the same way is the file's to 0.05 percentage points (`ROWS_XIRR_TOL`: 0.005 for the file's two
decimals, the rest about one day's difference of date on a holding of a year). Otherwise nothing is computed and the holding is listed row by row
with the file's own figures.

**A row held under 365 days** may state its absolute return (market value / invested value - 1) instead of an annualised one; many vendors do. The
guard accepts either, but the absolute one only where the valuation date is the file's own (its column, or implied by its rows): an absolute
return holds no date, so it cannot prove the date of the page.

**The benchmark XIRR** the same way: the same flows, each row's end value its invested value grown at the row's own BMXIRR over days / 365, or
by it once where the row's return is absolute (its BMXIRR is absolute too: ₹1,00,000 at 6% is ₹1,06,000 after 73 days, not ₹1,01,172). A row so small that it fits both follows what
the file's other rows under a year state; if they settle nothing the benchmark is "not available". It needs a BMXIRR on every row; a blank one
on any row leaves the benchmark "not available" and the fund's own XIRR stands.

**A holding wholly under one year** (its oldest purchase is under 365 days old) follows the file's own rows of that age:

- they state absolute returns: the holding prints its absolute return, the sum of market value / the sum invested - 1, and its benchmark the same
  way: the sum of invested x (1 + BMXIRR) / the sum invested - 1. Never an absolute figure beside an annualised one;
- they state annualised returns: the holding prints its XIRR and benchmark XIRR;
- they do not settle it (none does clearly, or both kinds appear): the rows are listed; nothing is chosen.

A holding with any purchase 365 days old or more prints its XIRR (annualised).

**The mark stands at the fund:** (c) is an XIRR (annualised) computed from the rows, (a) an absolute return, held under one year. Its meaning and the
date are in the note of the page.

**The date** is, in this order: the file's Valuation Date column (the template has none); the date the file's rows imply; the page's as-on date.
A plain purchase implies its date: days = 365 x ln(market value / invested) / ln(1 + XIRR). Two kinds of row are not asked: one whose figure is its
absolute return (it always gives 365 days), and one whose rounded XIRR leaves the days open by more than 1 (`ROWS_DATE_LOOSE`: a tiny return,
a very old purchase). The date is the **median** of the days the others give, used when at least five are asked and 80% of them are within 3 days of
it, or when three or four are asked and all are (`ROWS_DATE_MIN`, `ROWS_DATE_SHARE`, `ROWS_DATE_FEW`, `ROWS_DATE_SPREAD`). It is fixed before any row
is checked and never moved to let a row pass. Rows that do not agree imply no date: the page's date is used, the guard decides, and the note
says that the rows imply more than one. It is used for this computation only: the as-on date, taxation and everything else stay as set.

**What comes first:** an IRR file's transactions, where the holding is joined to them (as before); then the figure all rows agree on (as
before); then the computed figure; then the rows one by one.

**One fund held by several clients:** the family's line pools all their rows and is judged again on them together, so a client can read (a) while
the family's line, with an older purchase of another client, reads (c). Where the rows are refused it prints the figures of the file
("12.50% / 18.00%"; more than three as the lowest and the highest).

**Not changed:** asset, product and Grand Total rows show NA without an IRR file (the owner's rule of 26 Dec 2026). A contribution is still
summed holding by holding, each allocation times the holding's own XIRR; for a fund two clients hold that is not the allocation times the line's
pooled XIRR, as with an IRR file.

## Worked examples (synthetic, for the financial reviewer)

### 1. Three purchases of ₹10,00,000, valued to 30 Nov 2026

| Purchase date | Days | Market value (₹) | XIRR in the file | Row's own XIRR | BMXIRR | Benchmark end value (₹) |
| --- | --- | --- | --- | --- | --- | --- |
| 1 Dec 2022 | 1,460 (4 years) | 14,64,100 | 10.00% | 1.4641^(1/4) - 1 = 10.00% | 8.00% | 10,00,000 x 1.08^4 = 13,60,489 |
| 1 Dec 2023 | 1,095 (3 years) | 15,20,875 | 15.00% | 1.520875^(1/3) - 1 = 15.00% | 11.00% | 10,00,000 x 1.11^3 = 13,67,631 |
| 30 Nov 2024 | 730 (2 years) | 12,47,872 | 11.71% | 1.247872^(1/2) - 1 = 11.7082% | 13.00% | 10,00,000 x 1.13^2 = 12,76,900 |
| Together | | 42,32,847 | | | | 40,05,020 |

- **The guard:** the largest difference is 11.71 - 11.7082 = 0.0018 points, within 0.05.
- **The XIRR is 12.00% (c):** 10,00,000 x (1.12^4 + 1.12^3 + 1.12^2) = 10,00,000 x (1.573519 + 1.404928 + 1.2544) = 42,32,847, the value exactly. The
  average of the three figures by market value would say 12.30%.
- **The benchmark is 10.00%:** at 10%, 10,00,000 x (1.4641 + 1.331 + 1.21) = 40,05,100 against 40,05,020; the 80 rupees come from the rounding
  of 13.00% and move the rate by 0.0007 points.
- **The implied date:** row 1: 365 x ln(1.4641) / ln(1.10) = 1,460 days after 1 Dec 2022; row 2: 365 x ln(1.520875) / ln(1.15) = 1,095 days after
  1 Dec 2023; row 3: 365 x ln(1.247872) / ln(1.1171) = 729.9 days after 30 Nov 2024. Three rows are asked and all agree; the median is
  30 Nov 2026. With 3 Dec 2026 typed on the page the fund still shows 12.00%, "to 30 Nov 2026, the valuation date implied by the base file".

### 2. A holding bought in instalments, the file stating absolute returns under one year

Three instalments of ₹1,00,000. The file's date is 30 Nov 2026, its own.

| Days | Market value (₹) | Figure in the file | What it is | BMXIRR | Benchmark end value (₹) |
| --- | --- | --- | --- | --- | --- |
| 730 | 1,25,440 | 12.00% | annualised: 1.2544^(1/2) - 1 | 10.00% | 1,00,000 x 1.10^2 = 1,21,000 |
| 200 | 1,06,000 | 6.00% | absolute: 1,06,000 / 1,00,000 - 1 (annualised it is 11.22%) | 7.00% | 1,00,000 x 1.07 = 1,07,000 |
| 90 | 1,02,000 | 2.00% | absolute: 1,02,000 / 1,00,000 - 1 (annualised it is 8.36%) | 1.00% | 1,00,000 x 1.01 = 1,01,000 |
| Together | 3,33,440 | | | | 3,29,000 |

The oldest purchase is over a year old, so the holding prints its XIRR: **11.58% (c) against 10.09%**. Growing the two absolute benchmark figures over
days / 365 would have said 8.74%.

### 3. A holding wholly under one year

₹1,00,000 bought 200 days before the date, now ₹1,06,000 (benchmark 7% absolute), and ₹3,00,000 bought 90 days before it, now ₹3,06,000 (benchmark 1%
absolute).

- **The file states absolute returns (6.00%, 2.00%):** 4,12,000 / 4,00,000 - 1 = **3.00% (a)**; a plain average would say 4.00%. Benchmark: (1,07,000 +
  3,03,000) / 4,00,000 - 1 = **2.50%**.
- **The file states annualised returns (11.22%, 8.36%; benchmark 13.14%, 4.12%):** the XIRR of the same money, **9.59% (c) against 7.96%**.
- **The file mixes the two, or has no row that shows it:** the two rows are listed with the file's figures.

## What a user sees

- One line per fund with its XIRR and BMXIRR and the mark (c) or (a), on the table, the slide, the Fund IRR page and in the workbook; the note reads "c:
  XIRR (annualised) computed from the base file's purchase rows, to 30 Nov 2026."
- Where it cannot be computed: the fund's rows one by one, with the reason under the table. The rows add up to the holding, which is still one
  holding in every count.
- A blank cell in the file stays blank. Nothing is estimated.

## What makes a real file fail the guard

A dividend paid out, a partial redemption or a switch inside a row; a row that is itself several purchases (a monthly plan on one line); an exit
load or a tax in the vendor's XIRR; a vendor that counts days another way; a row with no purchase date; an absolute return in a file whose rows
imply no date (all of them under a year, for example); and a wrong as-on date where the rows do not imply one.

## For the owner

1. The same method could give the asset, product and Grand Total rows from the base file alone. They stay NA under his rule of 26 Dec 2026;
   his decision.
2. A file that holds plain fractions (0.125 with no percent format) is still read as 0.125% on the current dashboard, as before (KI-005); the new
   dashboard asks the analyst.
3. In a file that states absolute returns under one year, a fund whose oldest purchase crosses 365 days jumps from the absolute to the annualised
   figure, as the vendor's own column already does.
4. The limits above were set by the Moderator and are his to change: 0.05 points for the guard; for the implied date 3 days, 80% of at least five
   rows, or all of three or four.

## Changes

- Current dashboard: `tools/patches/2026-12-28-w282-1-base-file-irr.js` (`rowsXirr`, `rowsShort`, `rowsImpliedDay`, `baseAoa`).
  `tools/patches/2026-12-28-w282-2-insights-bundle.js` swaps the shared insight engine for its rebuild: one declaration in another place and the
  mark "c" in a list; no insight or figure changes.
- New dashboard: `app/src/engine/returns/rows-xirr.ts`, applied in `holding-returns.ts` (a holding) and `contributions.ts` (a family's line).
- Tests: `tools/regression/CR-0056-base-file-irr.js`, `tests/parity/base-file-irr.parity.test.ts`, `tests/fixtures/rows-xirr-book.cjs`.
