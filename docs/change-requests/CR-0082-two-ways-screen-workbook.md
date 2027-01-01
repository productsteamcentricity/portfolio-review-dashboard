# CR-0082: the two ways of the plan's sales, "All now" beside "In stages", on the screen and in the workbook of the new dashboard

- **Asked:** the Moderator, 30 Dec 2026, after the join of the tax group: the deck compares the tax of selling everything now with
  the tax of the same sales on their dates ([CR-0067](CR-0067-plan-in-stages.md)), while the screen and the workbook show the tax of
  selling now only. The analyst cannot see before the export what the client's slides will say, and the numbers behind those slides
  stand nowhere he can check them. The owner's rule of 30 Dec 2026 holds here too: the tax is worked on the number of units, and the
  taxation sheet shows the units.
- **Asked with it:** the Moderator, 30 Dec 2026, from the financial review of the join (V-274, GO with follow-ups): six small
  points that stand in the same files, on the client's slides Cost and Tax Impact and What to Sell, and When. They are the second
  part of this record ("From the review of the join").
- **Status:** in review (W-312; joined by W-322, branch `feat/tax-two-ways-join`). **Figures on the screen, in a file and on a
  client's slide:** it is merged only with the financial review's GO and the owner's own yes.
- **Scope:** the new dashboard only: the block "Tax of this plan" of section 6 and the sheet "Tax of the plan" of the With
  Rebalancing workbook ([CR-0066](CR-0066-plan-tax-screen-workbook.md)), and for the six points the two slides of the plan's tax.
  The first part works no figure anew (every figure is one the engine or a slide's view-model already holds) and changes no
  sentence and no cell of a slide. The second part changes the slides in the six points it names, and adds no sentence to them.
  The current dashboard and its bundle are untouched.

## What changes

| Where | Before | Now |
|---|---|---|
| Section 6, the block "Tax of this plan", where a sale of the plan has a later date | the tax of selling everything now | under the table, "All now, or in stages": the lines of all investors as the slide Cost and Tax Impact prints them (the value sold and the tax of each financial year, the gains by term, the tax with surcharge and cess, the difference); for a family, each investor's tax if sold now beside his tax of each year in stages; and the basis of the dates |
| The sheet "Tax of the plan", where a sale of the plan has a later date | the tax of selling everything now, with the back calculation in units | the same lines, a line a figure; behind them each sale, what it sells on each date, and under each date every purchase sold on it with its units and its term on that date; the tax that falls to the sale in each financial year, in rupees; the basis |
| Either, where no sale has a later date | as above | unchanged: nothing of the two ways. The sheet is equal to the sheet before, row for row |
| The slide Cost and Tax Impact | printed the lines of its second table itself | prints them through the one function the screen and the sheet use (`twoWaysLines`); its cells change only as the second part of this record says (points a to d) |

## The rules

1. **One calculation, three readers.** `views/plan-two-ways.ts` reads the plan's tax (`views/plan-tax-vm.ts`) and the plan in
   stages (`views/plan-stages-vm.ts`) and works nothing itself.
   - The lines of all investors are `stageCompare`'s, printed by `twoWaysLines`. The slide's `c39StageLines` now calls it too, so
     the slide, the block and the sheet cannot differ in a cell.
   - An investor's tax if sold now is the figure Cost and Tax Impact prints for him (`planTaxLines`), and his tax of each year in
     stages the figure What to Sell, and When prints (the investor's line of that slide). Neither is rounded a second time.
   - The store gives section 6 the stages by the reading the files use (`planStagesOfState`, beside `planTaxOfState`).
2. **"NA" is never "Nil".** On the screen the words are the slides': "NA" for a figure that is not known, 0.00 for a figure that
   rounds to nothing, "-" for an amount of exactly nothing, for what selling everything now sells in a later year and for a year
   in which nothing is sold, "Nil" for a tax of exactly nothing, "Slab rate" for a tax of gains at the slab rate, an empty cell
   for a side that has no figure of its kind (rule 10 has the marks of nothing).
3. **The sheet: a figure, or a blank cell with the slide's word.** As in the sheet's lines "By investor": an amount of nothing is
   the figure 0, whatever mark the slide prints for it; a figure the slide does not have ("NA", "Slab rate") is a blank cell, and
   the note beside it says "On the slide: NA" (or "Slab rate"). A figure that is not known is never a zero. A side that has no
   figure of its kind has no line. An investor's lines carry the names of the lines of all investors ("Tax 2026-27: in stages"),
   so that one filter gives the family and each investor; the investors' total is the line of all investors and is not said twice.
4. **Only where a sale has a later date.** Where every unit is sold now (the adviser has set every sale to now, or none gains by
   waiting) the two ways are one (D508): the block draws nothing of them and the sheet has no line of them.
5. **The basis, in the slide's own words.** `stagesAlone` (the words Cost and Tax Impact prints in a deck without What to Sell,
   and When): the dates and how they are set, the value of a unit used for every date, the day in March, what is assumed of the
   later year (this year's rates, no exemption, where its rules are not confirmed); then that slide's paragraph on the tax, with
   its cautions (a surcharge that is not certain, a loss that is not carried over).
6. **A date set by the adviser is said.** Where "When to sell" is set on a sale:
   - the basis has one more paragraph, "When to sell, as set in the plan.", which names the sales under each word set ("Now",
     "In March, once long term", "Next financial year"): a fund once a word, with its investor where several investors sell it,
     at most five funds a word and then how many more;
   - on the sheet the sale's own line says "When to sell: Now" (or the other word), before that slide's remark on the sale;
   - the paragraph on the dates says, in the slide's words, that a date set in the plan stands.
7. **The sheet shows the units (the owner's rule).** Under "In stages, by date", in the columns the sheet already has:
   - a line "Sale, in stages" for each sale: the units the plan sells, the value of a unit, the value and the gain, and in the
     note why it goes when it goes, as What to Sell, and When says it in its row (units at a loss that do not wait, a part still
     short term on the last date, purchases not on file, units in a lock-in, a sale worked on value);
   - a line for each date, named by it as that slide names it ("Sold now, 30 Sep 2026", "Sold about 25 Mar 2027", "Sold from
     6 May 2027"): the units, the value and the gain of that date, and the day from which the units that waited are long term;
   - under it a line for each purchase, named by the same date ("Purchase sold about 25 Mar 2027"): bought on, units, cost and
     value of a unit, cost, value, gain, its term ON THAT DATE, its tax class. Units stand on every such line of a sale worked on
     units; a sale worked on value (no units on file, a purchase without a price) has none, as in the sales above it;
   - a line for each financial year with the tax that falls to the sale, in rupees (the investor's tax shared over his sales by
     their taxed gain, as the slide's footnote says); gains at the slab rate, which are in no tax figure, are named with their
     amount. Where the slide says "Slab rate" for the sale in that year, the amount is a blank cell with that word, never 0 (V-290).
8. **The sheet keeps its columns.** The new lines stand in the 17 columns of the sheet, after the sales and before "Not
   included"; the basis follows the notes. A sheet of a plan without a later date is therefore as it was.

## The example, by hand

One investor sells an exchange-traded fund whole: 3,000 units worth ₹1,000 each, bought 1,000 at a time at ₹400 on 15 Jun 2021,
at ₹700 on 10 Mar 2026 and at ₹900 on 5 May 2026; the review is of 30 Sep 2026.

- **All now:** the first purchase is long term (gain 6,00,000), the other two short term (3,00,000 and 1,00,000). Tax
  (6,00,000 - 1,25,000) x 12.5% + 4,00,000 x 20% = 1,39,375; with cess 1,44,950: 1.45.
- **In stages:** 1,000 units now; 1,000 about 25 Mar 2027 (long term from 11 Mar 2027); 1,000 from 6 May 2027 (long term from that
  day). Each purchase is long term on the date it is sold. 2026-27: (9,00,000 - 1,25,000) x 12.5% = 96,875, with cess 1,00,750:
  1.01. 2027-28, at today's rates and with no exemption assumed: 1,00,000 x 12.5% = 12,500, with cess 13,000: 0.13. In all 1.14,
  0.31 less.
- **The block** shows the seven lines of the slide's second table, and the basis.
- **The sheet** gives the 21 figures of those lines (three amounts of nothing are 0 there, where the slide prints "-": the value
  and the tax of selling now in 2027-28, and the short-term gains in stages); the
  sale of 3,000 units; three lines of 1,000 units each, named by their dates, each with its purchase (units 1,000, "Long term");
  and the two taxes, 1,00,750 and 13,000.

## From the review of the join (V-274): six points

| Point | Before | Now |
|---|---|---|
| a. Units still inside a lock-in (D539) | "Value redeemed" of the investors' table counted the plan's whole amount; the second table of the slide and What to Sell, and When counted what can be sold; the first paragraph says such units are "in no figure" | one value everywhere: what can be sold. The units in a lock-in are in no value of either table, of the block and of the sheet; the block and the sheet show them on a line of their own, outside every total |
| b. An amount of exactly nothing in the second table | 0.00, where the investors' table of the same slide says "Nil" or "-" | the mark the investors' table gives it: "Nil" on a line of a tax, "-" on any other line; 0.00 only for an amount that rounds to nothing |
| c. The years of the tax in stages | the hundredth their roundings miss the tax in all by stood on the largest year | a hundredth a year, by the year nearest to rounding the other way: the rule of the investors (rule 11 of CR-0066) |
| d. The line of the gains at the slab rate in the second table | "Gains at the slab rate, in no tax figure", under "Short-term gains", which holds them already | "Of these, at the slab rate, in no tax figure" |
| e. The type of the text on Cost and Tax Impact | measured before the table's: with many investors the figures could stand at 9 pt under a text of 12 pt | the text gives way first: it is measured a type smaller while the investors' table would be set under it, down to 10 pt, and it is drawn no larger than that table's figures (never under 10 pt for that reason alone) |
| f. A deck without What to Sell, and When | the paragraph "In stages." held that slide's sentence on the value of a unit, which begins with the name of a column this slide does not have ("NAV: ...") | that sentence is left out of the slide; the block and the sheet keep it (they show the value of a unit) |

9. **What can be sold, in every value (D539).** `planSaleSold` (`engine/tax/plan-tax.ts`) is the one meaning: the plan's amount
   less the value of its units still inside a lock-in. The investor's and the family's "Value redeemed" add it up, and the value
   of the locked units stands apart (`locked`). The plan in stages already left those units out, so the two tables of the slide
   and the two slides now read one value, and the sentence "... cannot be sold yet and are in no figure" is true of every figure.
   - On the screen and on the sheet a sale is what is sold: its units and its value are those that can be sold, and "Sold whole"
     is said only where nothing is locked. Under it, where there are such units, a line "In lock-in: not sold, in no figure" with
     their number and their value; a purchase still in its lock-in is named "Purchase in lock-in".
   - Among an investor's lines the locked value stands straight under "Value redeemed", only where there is some: a sheet of a
     plan without such units is row for row as it was.
   - *By hand (the book of CR-0067):* the second investor's plan names ₹42,60,000. Of the tax saver fund's 9,000 units, 4,000,
     bought on 20 Nov 2025 and worth ₹3,60,000, are still in their lock-in: ₹39,00,000 can be sold. Both tables and What to Sell,
     and When read 39.00 for him and 210.50 in all (before: 42.60 and 214.10 in the investors' table beside 210.50 in the second).
   - *By hand (the book of the things left out, CR-0063):* the plan names ₹19,20,000; 100 units of the tax saver fund, worth
     ₹15,000, are locked: "Value redeemed" 19.05, and the ₹15,000 on its own line.
10. **One mark for nothing on the slide.** `stageCompare` says which sides of a line are an amount of exactly nothing (under
    half a paisa), and `twoWaysLines` prints them as the investors' table does: "Nil" on a line of a tax (the tax of a year, the
    tax in all, the parts of a tax), "-" on a line of a value or of gains, in the column of the difference too. A figure that only
    rounds to nothing stays 0.00. "-" also stands where a way sells nothing in a year, so is taxed on nothing there: a later year
    if everything is sold now, and a year in which the stages sell nothing. "NA" is still never "Nil". On the sheet a mark of
    nothing is the figure 0, as before.
11. **The years add up by the investors' rule.** `yearTaxes` takes `planTaxColumn`; the old way stays only where a hundredth a
    year cannot take the miss. The sales under a year are spread as before.
    *By hand:* a tax of ₹62,400 for 2026-27 and ₹9,490 for 2027-28 is ₹71,890, 0.72. Rounded alone the years are 0.62 and 0.09.
    ₹9,490 is nearer to 0.10 than ₹62,400 is to 0.63, so the slide reads 0.62 and 0.10 (before: 0.63 and 0.09). On the book
    with gains at the slab rate, ₹1,39,750 and ₹45,500 of ₹1,85,250 read 1.40 and 0.45 (before: 1.39 and 0.46).
12. **"Of these, at the slab rate, in no tax figure".** Every class taxed at the slab rate is always short term in the rule
    table, so the line stands under "Short-term gains" as a part of them. The line keeps its old name wherever a gain at the
    slab rate is not short term: it would then be no part of the line above it.
13. **The figures are not the smallest thing on the slide.** In the layout of Cost and Tax Impact the text was measured at
    12 pt first and the table took what was left. Now a type of the text is passed over while the investors' table would be set
    under it, down to 10 pt (`C39_LAYOUT.textFloor`), which leaves the table more room; and the text is drawn no larger than
    the table's figures, though never under 10 pt for that reason alone. Under 10 pt the text goes, as before, only where that
    saves a slide. The text on a slide of its own is not touched.
14. **No sentence on a column the slide does not have.** `stagesAlone` leaves the line of the value of a unit out unless it is
    asked for; the slide does not ask, the block and the sheet do.

## Decided here (mine, for the Moderator to overturn)

- **(a) The line of a sale gives what is sold, and the locked units stand under it** on a line of their own, on the screen and
  on the sheet; their value is in no total. An investor's locked value is a line of his own lines only where he has some.
- **(b) "-" for an amount of nothing that is not a tax** (a value sold, gains), as in the investors' table; the difference is
  marked like the two sides; and a year in which the stages sell nothing reads "-" for its tax, as What to Sell, and When
  prints that year.
- **(c) The figures that move:** only the years of a tax whose roundings miss their total; no investor's figure and no total.
- **(d) The old name is kept for a long-term gain at the slab rate,** which the rule table does not have today.
- **(e) Only the investors' table enters the rule:** its type depends on the room the text leaves it. The second table is sized
  for itself, so the text cannot give it room. On the synthetic family of eight of the tests the text stood at 12 pt over
  investors' figures of 9 pt and a second table of 10 pt; now the investors' figures are at 11.5 pt, the second table at 10 pt
  and the text at 10.5 pt (read from the deck's own inventory). Where the second table, not the text, is what presses the
  investors' table, the text at 10 pt can still stand beside smaller figures: it has then given way as far as it may.
- **(f) The block and the sheet keep the sentence on the value of a unit:** the basis they show is asked to name it (this
  record, rule 5).
- **No difference by investor.** The difference stands in the lines of all investors. By investor the two ways stand side by
  side as the two slides print them; a rounded difference by investor would be a figure no slide prints (confirmed by the
  Moderator on the plan of this piece).
- **One investor: no table by investor.** The lines of all investors are his.
- **The basis is drawn open, under the two tables,** in a fold of its own ("How the dates are set, and what is assumed"), before
  the fold of the plan's own basis.
- **The lines of the slide's footnote stand in the basis as that slide writes them,** a label and its sentence ("NAV: market value
  over units on 30 Sep 2026, used for every date; ..."): the wording of What to Sell, and When, on the screen and on the sheet.
- **On the sheet an amount of nothing is 0 and has no note,** also where the slide marks it "-" or "Nil": the rule the sheet's
  lines "By investor" already follow. Only a figure the slide does not have is a blank cell with the slide's word.
- **The date stands in the line's own name** ("Sold about 25 Mar 2027", "Purchase sold about 25 Mar 2027"), in the fourth
  column, not in the note at the far right: a reader who filters or sorts the purchases keeps the date beside the units.
- **A line "Sale, in stages" over the dates of each sale,** as the sales above have their line "Sale": the units, the value and
  the gain of the dates add up to it.
- **Where the sales with a set date are named,** five funds a word and then the count: a plan that sets twenty sales to now
  would otherwise fill the paragraph with names that the plan's table shows above it.

## What is not done

- No browser test: the block is drawn in the tests as the screen draws it (Preact in Node). It was looked at once (below).
- The deck gets nothing of the first part: a deck without What to Sell, and When still says the basis on Cost and Tax Impact
  (D529), and names no sale whose date the adviser has set beyond that slide's own sentence.
- **A sale on units whose amount comes to no unit** still stands in "Value redeemed" with its amount, as CR-0063 set it, though
  nothing is sold of it and the plan in stages counts nothing for it. With units to three decimals that amount is a few rupees
  at most; for what trades on an exchange in whole units it can be up to half the price of one unit. The first paragraph names
  the sale and its amount. Whether D539 takes it too is the Moderator's to say.
- **(e) Where the second table, not the text, presses the investors' table,** the figures can stay under a text of 10 pt.
  Giving that table less height is a piece of its own.
- **A purchase still in its lock-in** still prints its gain in the column "Gain" (the follow-up CR-0066 lists); it is now named
  "Purchase in lock-in".
- The Review Snapshot's line of the tax still names the tax of selling now only.
- The screen has no sale-by-sale table of the dates: the block's fold of the sales stays the back calculation of selling now;
  the dates of each sale and purchase are on the sheet.
- The files that hold stored digests of decks and workbooks were not run on this branch after these changes, and none is
  re-taken here (no open branch makes digests): which of them move is still to be read.

## At the join (W-322, 1 Jan 2027)

- **With the capital gains report (CR-0069)** the two ways read the same gains already realised, exemption and losses as the two slides. By hand on
  the units in `tests/integration/plan-with-report.test.ts`: 60,00,000 already realised by the second investor.
- **"Marginal relief is not applied" (D548)** stands once in the block and once on the sheet, in the plan's own paragraph on the surcharge.
- **Notes (CR-0086):** the two ways print no mark; `tests/integration/one-note-mark.test.ts` reads their slides, sheet and screen.
- **A plan on one date is the base's.** 11 invented books, each with no report and with four kinds of report (55), against the tree without the two
  ways: no tax, gain, loss, surcharge or exemption moves, in the engine, on the sheet or on the slides. What moves is D539 ("Value redeemed" without the
  units in a lock-in) and the name "Of these, at the slab rate, in no tax figure".
- **Several dates, by hand on the units, apart from the code.** Twenty funds of two investors, each bought in three lots at 30, 45 and 50:

| ₹ | If sold now | 2026-27 | 2027-28 |
| --- | --- | --- | --- |
| First investor: gains 9,00,107; 6,22,445; 5,29,891 | 3,40,450 | 1,81,682 | 68,886 |
| Second investor: gains 26,33,034; 21,49,867; 19,88,812 | 13,05,579 | 6,05,527 | 2,58,546 |
| Both; printed 16.46, 7.87 and 3.28 (11.15 in all) | 16,46,029 | 7,87,209 | 3,27,431 |

- An exchange-traded fund goes in whole units: 100, 60 and 41, with gains of 10,000, 3,020 and 1,244; tax 2027-28 1,244 x 12.5% x 1.04 = 162.
- **Looked at:** section 6 at 1280 and 1440 px (one fault, mended: no room above "All now, or in stages"); Cost and Tax Impact and What to Sell, and When
  of six invented families in LibreOffice: nothing cut, nothing overlapping.

## Tests

- `tests/unit/views/plan-two-ways.test.ts`: the lines and the figure behind each cell, the slide's cells equal to them; a family
  through the store (two investors, three dates, two years): by investor the figures of the two slides, worked by hand, and the
  total equal to the lines of all investors; the basis; every sale by date with its purchases, the units of a date equal to
  those of its purchases, each with its term on its date; the taxes of the sales adding up to the engine's tax of each year; a
  date set by the adviser named, with the investor where two investors sell the fund; nothing where no sale has a later date or
  a figure is missing.
- `tests/unit/ui/s6-plan-tax-block.test.ts`: the block of a family drawn: the lines, the investors, the basis, their place under
  the plan's table; a date set by the adviser in the basis; nothing of the two ways where every sale is set to now.
- `tests/exports/xlsx/plan-tax-sheet.test.ts`: the two tables after the sales and the basis after the notes; without them the
  sheet row for row as before; the lines of all investors and of each investor; each sale, its dates and its purchases with their
  units and terms; the taxes adding up to each year's; "NA" and "Slab rate" as blank cells with the slide's word beside an
  investor whose tax is nil.
- `tests/integration/plan-tax-four-readers.test.ts`: on the fifth book through the store, the full deck and the workbook: the
  block's second table is the slide's, cell for cell; the sheet's 21 figures, its lines by date and purchase and its two taxes are
  the answers worked by hand above; with 15% entered once the block and the sheet move with the slides; with every sale set to now
  the block and the sheet show nothing of the two ways.
- **The six points, each with a test that failed before its change:**
  - a: `tests/unit/tax/plan-tax.test.ts` (the engine's value, the locked value apart, `planSaleSold`),
    `tests/unit/tax/plan-tax-detail.test.ts`, `tests/unit/ui/s6-plan-tax-block.test.ts` and
    `tests/exports/xlsx/plan-tax-sheet.test.ts` (the sale, the line of the locked units, the purchases, the investor's lines),
    `tests/exports/pptx/c39-plan-tax.test.ts` and `c39-text-room.test.ts` (the slide's cell), `tests/exports/pptx/c39-two-ways.test.ts`
    (the two tables of one slide and What to Sell, and When: one value), `tests/unit/views/plan-stages-vm.test.ts` (the two
    slides without the exception it had);
  - b: `tests/unit/views/plan-stages-vm.test.ts` (which sides are exactly nothing), `tests/unit/views/plan-two-ways.test.ts` (each
    mark, and the slide's cells equal to them), `tests/exports/pptx/c39-two-ways.test.ts` (a deck: "Nil" in both tables, no 0.00),
    `tests/integration/plan-tax-four-readers.test.ts`;
  - c: `tests/unit/views/plan-stages-vm.test.ts` (the example by hand; the book with gains at the slab rate);
  - d: `tests/unit/views/plan-stages-vm.test.ts` (the line's name);
  - e: `tests/exports/pptx/c39-two-ways.test.ts` (eight investors with the two ways on the slide: the text no larger than the
    investors' figures, and not under 10 pt);
  - f: `tests/unit/views/plan-stages-vm.test.ts` and `tests/exports/pptx/c39-two-ways.test.ts` (no such sentence in the deck; the
    block and the sheet keep it: `tests/unit/views/plan-two-ways.test.ts`).
