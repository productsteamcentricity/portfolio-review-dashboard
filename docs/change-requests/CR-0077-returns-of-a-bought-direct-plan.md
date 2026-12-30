# CR-0077: the returns of a Direct plan that a plan buys

- **Asked (the Moderator, 30 Dec 2026):** a fault found during [CR-0064](CR-0064-scheme-and-house.md). A Direct plan that the rebalancing plan buys had no returns after the
  plan, though the Direct list of the fund returns has them. A move from the Regular to the Direct plan is common advice, so its page must not be empty.
- **Status:** in review (W-306, 30 Dec 2026).
- **Scope:** the new dashboard's after-plan figures: `engine/returns/performance.ts` (which plan's record a holding is read at) and `views/performance.ts` (its notes), the 2Y return of the deck's debt table (`data/performance-sources.ts`), the order of a slide's footnote
  (`C-22-performance-sheet.ts`), and the marks beside the names on the Rebalancing screen and on the workbook's Proposed Funds sheet. The current
  dashboard's `index.html` and its insights bundle are unchanged. No formula changes.

## 1. The cause

The matcher gives a held Direct plan the key of its scheme's Regular plan, and the engine then finds the Direct record. A fund bought from the app's list keeps the key of that list, so a
Direct plan bought has a Direct key. The engine looked that key up among the Regular plans, found nothing, and read the line as a fund with no record.

## 2. What each output showed, and shows now

An invented portfolio; the schemes and their returns are those of the committed fund returns.

| Case | After-plan figures (Post-Rebalancing Portfolio Analytics, workbook) | Performance: Proposed Funds (slide, screen, workbook) |
| --- | --- | --- |
| A Regular fund switched to its own Direct plan | before: "-"; now: the Direct plan's | before: "No performance data for"; now: a row at the Direct plan's figures |
| A new Direct fund | before: "-", or a part of the scheme's value where the family holds its Regular plan; now: the Direct plan's | the same |
| A new Regular fund | the Regular plan's; not changed | the Regular plan's; not changed |
| A Direct plan already held | the Direct plan's; not changed | not a proposed fund; one that is topped up: section 6 |

The weighted average returns after the plan covered only a part of the value, so the slide said that before and after "cannot be compared". They now cover the lines the plan buys.
The Rebalancing Holding Sheet (C-28) and Portfolio Actions (C-27) give amounts and no returns: they are not changed.

## 3. The rules

1. A line is read at the plan its name says. For a line bought from the Direct list that is the record of that list, by its own key: no name is matched.
2. One decision (`mfPlanRead`) for the weighted average returns, the after-plan analytics and Portfolio Quants, and the same one for the performance tables.
3. On Performance: Proposed Funds the row of a Direct plan bought is marked, and a note says "in the Direct plan: the figures are that plan's", with their date where it is not
   the table's. The rest of the table is Regular plans. The note gives no number of schemes: a slide with several tables prints it once. A held Direct plan beside a bought one is not said to be shown "as for every fund of this table".
   On a slide with several tables (also of the Performance Sheet) each mark has one note, for the rows of all the tables: the number of schemes with only a Direct plan is their
   sum, and where one table's note leaves out "as for every fund of this table" the slide's does. When the two lines of the footnote are short of room this comes first: what the
   tables are, the holdings with no row, as a count at least, the benchmarks' date and, where a row is shaded, what the shading says: a tint never stands without its word (D537). To make room for it, tables of one
   plan and date then share one sentence ("Equity MF, Hybrid MF and Debt MF, Regular plans, as on 15 Dec 2026."). After that come the marks' notes, if need be in their short form ("d Direct plan held: the Regular
   plan's figures." and "† Only a Direct plan: that plan's figures."); then those holdings by name; then the notes in full and the rest. On 240 random invented books of that sheet no
   count, date or mark's note is lost; in two of them, with two or more reasons for a missing row on one slide, a holding's name gives way to its count.
4. A scheme that the Regular list itself carries as a Direct plan (12 today) is read as before.
5. A fund in neither list has no figure. The other plan's figure is never used in its place.

**Over the whole Direct list:** of 1,773 Direct names, 12 are also in the Regular list, 1,737 have one Regular plan of the same name and that plan leads back to the same Direct
name, and 24 have none (retirement and children's plans mostly). Each reads its own record when bought, 26 of them without a return to show: 15 have none on file, and 11 only a since-inception figure that is not shown. 96 have returns on file and still no row on Performance: Proposed Funds: overseas funds of funds,
children's and retirement plans, whose kind the lists do not give. Their Regular plans have none either.

6. The 2Y return of a debt fund bought in its Direct plan is the Direct list's.
7. A retirement plan stays without a table, as its Regular plan does: the Direct list keeps those that hold shares on its sheet "Debt Oriented", where they would stand against a bond index.

## 4. What does not move

A review without a plan, and a review whose plan buys only Regular plans: every figure of the deck and the workbook is the same (section 5). The one
thing that can differ is the footnote of a Performance Sheet slide (rule 3): one note for a mark that two tables gave in two forms or counted apart, and what stays when the
footnote is full.

## 5. Tests

`tests/unit/returns/bought-direct.test.ts` (hand-worked figures) and `tests/acceptance/deck-bought-direct.test.ts` (the four cases on the deck and in the workbook).

## 6. Not done

- Performance: Proposed Funds shows a held Direct plan that is topped up at the Regular plan's figures, marked, as the Performance Sheet does (CR-0036). A Direct plan that is bought is shown at its own.
- The 96 Direct plans with returns on file and no table (section 3).
- The date in the note is the Direct list's. Where only one of the two lists is replaced by an upload, it is also said of a scheme the Regular list itself carries as a Direct plan, whose
  figures are of the Regular list's date. Today both lists are of one date.
- A move of a scheme to its own Direct plan raises its return by the plan's lower cost alone; no slide says so yet.
- A Screener pack scores Regular plans, so a Direct plan bought has no score, and the slide says so.
