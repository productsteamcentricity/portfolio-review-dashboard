# CR-0072: holdings, contributors and laggards on one basis

- **Asked:** the Moderator's ticket W-300 of 30 Dec 2026: what a client asks who reads Portfolio Holdings beside Contributors and Laggards. What still needs the owner's
  word is under "Not done".
- **Status:** in review (W-300, 30 Dec 2026). The choices below are confirmed by the Moderator (D526).
- **Scope:** the new dashboard: the slides, the workbook and the screen. The current dashboard's `index.html` and its insights bundle are unchanged, so its Contributors
  and Laggards keep the rules of [CR-0036](CR-0036-figure-corrections.md).

Every figure below is of the invented test books.

## 1. Portfolio Holdings: the gain is the unrealised one, and named so

The gain of a holding is its market value less the amount invested in the units still held (OD-18). The yearly return in the same row comes from the file, and the file counts
units sold earlier too. A row can so show 12.00% a year beside a loss.

| Place | Before | Now |
| --- | --- | --- |
| The column on slide C-21, on the screen (section 5) and in the workbook's client sheets | "Total Gain/Loss" | "Unrealised Gain/Loss" |
| The workbook's status column | "Total Gain/Loss Status" | "Unrealised Gain/Loss Status" |
| The foot, where a row prints a return as a file gives it | (nothing) | "The file's XIRR also counts units sold earlier, so it can differ in sign from the unrealised gain." |
| The note on the mark (a), where the note on (c) stands before it | the same source and date a second time | "a: absolute return (held under one year), and its benchmark the same way, from the same rows to the same date." |

A return computed from the purchase rows of the file (marks c and a, [CR-0056](CR-0056-base-file-irr.md)) is of the units still held, like the gain, so a table of such rows
alone does not say the clause. No figure moves.

Not changed here: "Total Gain/Loss" on slide C-34 (Long and short term gains) and in section 7, which belong to the capital gains work.

## 2. Portfolio Holdings: a fund's folios stand together

The holdings of a product were in the order of their own value. Two folios at one distributor are one holding and stood together already; a fund held at two distributors, or in
two plans, stood in two places of the table. The funds are now in the order of their whole value, and a fund's holdings stand next to each other, the largest first. A Regular and a
Direct plan of one scheme are one fund. Asset classes and products keep their order, and so do the sheets' totals.

On the slide a page does not end inside a fund of up to eight rows, unless keeping it whole takes a slide more.

| A sheet of the test book, Rs Lakh | Before | Now |
| --- | --- | --- |
| Equity funds, the Bandhan fund in two folios, the Axis Flexi Cap at two distributors, Axis Value in two plans | Axis Large Cap 90, Bandhan Flexi Cap 40 and 25, Axis Flexi Cap 50, Mirae Asset Large Cap 35, Axis Value 30, Axis Flexi Cap 12, Axis Value (Direct) 6 | Axis Large Cap 90, Bandhan Flexi Cap 40 and 25, Axis Flexi Cap 50 and 12, Axis Value 30 and (Direct) 6, Mirae Asset Large Cap 35 |

## 3. Contributors and Laggards: one line for a fund, one basis for a list

**One line for a fund.** The lines were by the holding's name, so a Regular and a Direct plan of one scheme were two lines. They are one, under the scheme's plain name where the
names differ.

**One figure for a line.** Where a fund's folios have one XIRR together (from the transactions, or from their purchase rows), the row printed it, but its contribution was added up
folio by folio at their own XIRRs. The contribution is now the line's allocation times the XIRR the row prints. Worked by hand: Rs 40 Lakh grown to 48.40 (10.00% a year) and
Rs 10 Lakh grown to 14.40 (20.00% a year) over two years are Rs 50 Lakh grown to 62.80: (62.80 / 50) to the power of a half, less one, is 12.07%. At 31.40% of the portfolio that is
3.79 points; folio by folio it was 3.86.

**Folios with no one XIRR.** The row prints their own ("11.80% / 9.10%") and their contributions are added up, as before. Such a fund was left out of the laggards. It is now
ranked by its folios' own gaps to the benchmark, weighted by market value, when the folios with a gap hold at least 90% of its value (the rule of the XIRR of several holdings,
[CR-0028](CR-0028-sleeve-xirr.md)). Worked by hand: Rs 40 Lakh 2.80 behind and Rs 25 Lakh 4.10 behind are (40 x 2.80 + 25 x 4.10) / 65 = 3.30 behind. No average of XIRRs is printed.

**One basis for the laggards.** A line without a benchmark XIRR was ranked by its three-year, else its one-year, return less its category's, beside lines ranked since purchase.
Every line of the list is now on one basis:

- since purchase: XIRR less benchmark XIRR; the rule for every file that gives benchmark XIRRs;
- over three years: the 3Y return less the category benchmark's, only where the lines with an XIRR and a benchmark XIRR hold less than half of the value either basis can rank, and
  less than the three-year returns do.

A line without a figure on the list's basis is not ranked, and the foot counts it. The one-year return ranks nothing.

| Place | Since purchase | Over three years |
| --- | --- | --- |
| Title of the slide's table | "TOP 5 LAGGARDS (By Return Since Purchase Against Benchmark)" | "TOP 5 LAGGARDS (By 3Y Return Against Category Benchmark)" |
| Last column, slide and screen | "XIRR less Benchmark" | "3Y Return less Benchmark" |
| Foot of the slide | "Every laggard: XIRR less benchmark XIRR, both since purchase." | "Every laggard: 3Y return less its category benchmark's." |
| Foot, where a row shows several XIRRs | "Where a row shows several XIRRs, its folios are weighted by market value." | the same |
| Foot, where each row has one XIRR and one brings holdings together | "A fund in several folios is one row." | the same |
| Foot, lines not ranked, after the basis | "Laggards: 2 lines with no such figure are not ranked." | the same |
| The same where no line is ranked, so the basis is not said | "Laggards: 2 lines with no return since purchase against a benchmark are not ranked." | "Laggards: 2 lines with no 3Y return against a benchmark are not ranked." |
| Workbook, "Less Benchmark Basis" | "XIRR" | "3Y" |

The foot has two lines. The date, the scope, the marks, the basis, the sentence on several XIRRs and the caveat "Contribution = % allocation x XIRR: an approximation, not an attribution."
now come first, so that they stand on every slide that needs them (KI-490); a count, the sentence on one row or the source of the XIRR gives way where the rest is long. The screen
and the workbook keep every note.

The marks "(3Y)" and "(1Y)" beside a laggard's figure, and the foot's sentence on them, are gone with the mixed list ([CR-0058](CR-0058-deck-follow-ups.md) had titled it "Since
Purchase Unless Marked").

**A fund on both lists** says why in its row of the laggards, under its name on the slide and the screen and in the workbook's note: "Also a contributor: its return is positive, but
below its benchmark."; over three years: "Also a contributor since purchase; behind its category benchmark over 3 years." It stays on both lists, since both are true: a large fund can add
the most and still trail what it is measured against.

**A contributor adds.** With fewer than five lines the list of contributors was filled with lines that add nothing or take away. A line whose contribution prints as 0.00 or less is
no contributor.

**A long name has its room.** The slide's table is measured in the face each line prints in: a name in bold, the reason under it in regular. A name that needs a second line has it
planned, and the table ends above its foot.

## 4. Before the export: what a transactions file would add

In the Downloads panel, under the scope of the deck, one quiet line while the review has no accepted transactions file:

> This review has no transactions file. With one, accepted in section 1, the deck also shows the portfolio's return since purchase against its benchmark, the long and short term gains and the
> tax on a sale.

It blocks nothing, and it goes when the file is accepted.

## What moves

Six invented books in ten forms (four of them with and without a transactions file) were built from the code before and after, every slide ticked, and every number of the
slides, of the workbook's rows (at full precision) and of the screen was compared.

| What moves | Where | Before and now |
| --- | --- | --- |
| The contribution of a fund whose holdings have one XIRR together | one line, in the one book with such a fund (two members of a family hold it): slide, screen, sheet "Fund IRR" | 1.95% to 1.94%, which is 16.62% x 11.65%, the two figures of its row; worked by hand from the made-up purchases and sales too |
| The laggards: a fund whose folios have no one XIRR is ranked | one book with such a fund, from its portfolio file alone | Bandhan Flexi Cap (11.80% / 9.10%) is second, 3.30% behind; the list has five lines, not four |
| The order of rows | the same book, with and without a transactions file: Portfolio Holdings on the slide, the screen and the client's sheet | the holdings of the fund at two distributors next to each other |

No other number moves: no value, gain, allocation, XIRR, total or gap. The words that change are those of the tables above.

## Not done

- A total gain that counts units sold (the owner's word is needed: OD-18 says that a gain is market value less invested everywhere).
- The Observations' own sentence on the largest contributors (`commentary/combined.ts`) adds up holding by holding; it is to read the same lines once both pieces are in.

## At the join (W-319, 31 Dec 2026)

- **One key for a fund, in both readers** (`engine/match/fund-key.ts`, read by `returns/scope.ts` and `aggregate/holdings-sheet.ts`): a mutual fund holding by its scheme's key (CR-0064), any
  other holding by its own name. So "X Fund - Growth" and "X Fund - Direct Plan - Growth", a payout option and a scheme under its former name are one line; a portfolio
  service and an AIF of one name stay two; a share held under two product labels is one. A line of two plans prints the scheme's name.
- **The totals are those of [CR-0085](CR-0085-weighted-base-xirr.md):** the average of an asset class, a product or the Grand Total counts the file's rows, whatever the order they stand in.
- **The foot of Portfolio Holdings** holds both sentences, on units sold and on (w). Where the two lines are full, the notes are said in fewer words first; the sentence on units sold is left
  out only where no shorter form makes room, and a dagger always has its sentence. The date the portfolio is as on goes last of all: the sentence on units sold is left out before it (V-284, W-320).
