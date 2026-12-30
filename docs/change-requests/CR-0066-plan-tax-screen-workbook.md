# CR-0066: the tax of the rebalancing plan on the screen and in the workbook of the new dashboard

- **Asked:** the owner, 29 and 30 Dec 2026: the taxation impact was missing from the review altogether (his point 6); "tax calculation
  and rebalancing should always be done on number of units"; "for rebalancing at the time, the analyst will use the amounts but the
  back calculation and taxation sheet should show the units accordingly".
- **Status:** in review (W-293, branch `feat/plan-tax-screen-workbook`, 30 Dec 2026). **A calculation on the screen and in a file:**
  it is merged only with the financial review's GO and the owner's own yes.
- **Scope:** the new dashboard only: section 6 (Rebalancing) gains a block, the With Rebalancing workbook gains a sheet, and the plan's
  tax can take a surcharge rate entered by the analyst. The figures are those of the slide Cost and Tax Impact
  ([CR-0063](CR-0063-deck-tax-impact.md)): the same engine, the same view-model, no second calculation. The current dashboard and its
  bundle are byte for byte the same.

## What changes

| Where | Before | Now |
|---|---|---|
| Section 6, under the plan's table | nothing on tax (the figure was in the deck only) | a block **Tax of this plan**: the sentence that names the figure, the table of the slide (a row an investor and the total, in ₹ Lakh), how the estimate is made and what it leaves out in the slide's own sentences, and one click away every sale with the units sold and the purchases they are taken from |
| The same block, with no figure | nothing | one line: what to load ("Load the transactions file in section 1 (Uploads and inputs) to work out the tax of the plan."), or that the rules of the tax year are not confirmed, or that no holding is sold |
| Workbook, With Rebalancing, the plan sells something | no sheet | a sheet **Tax of the plan** (after Rebalancing Analytics): by investor, gains by tax class, sales with their purchase lots, what is not included, how the estimate is made |
| Workbook, the plan sells and there is no figure | nothing | no sheet, and a line in Read Me and Controls: "Sheet left out: Tax of the plan: the transactions file is not loaded." (or the other cause) |
| The surcharge of the plan's tax | always the band the plan's own gains reach, other income taken as nil | the same, unless the analyst has entered the investor's surcharge rate: then that rate, never above the cap on capital gains; the slide, the block and the sheet say which was used |
| Section 7, the harvest's assumptions | slab rate, exemption already used | one more field beside them: the surcharge rate for the tax of the rebalancing plan (empty by default; no figure of section 7 reads it) |

## The rules

1. **One source.** The block, the sheet and the slide read one view-model (`views/plan-tax-vm.ts`) and, behind the table, one reading
   of the engine's result (`views/plan-tax-detail.ts`). The table's lines are printed by one function for all three
   (`planTaxLines`): the slide and the block show the same cells; the sheet gives each figure in rupees and, beside it, the figure
   as the slide prints it. The screen asks the store for the plan's tax with the function the files use (`planTaxOfState`): one
   object, not a second calculation. A test builds one plan through the store and compares the three.
2. **The back calculation is in units.** For every sale: the units sold (the plan's amount at the value of one unit, to 0.001 unit;
   every unit on file for a holding sold whole) and the value of one unit; then every purchase lot the units are taken from, oldest
   first: bought on, units taken, the lot's cost of one unit, the value of one unit, cost, value, gain, long or short term, tax class.
   A lot's gain is its units times the value of a unit less its own cost of a unit. A holding with no units on file is worked on
   value and says so: no units and no price of a unit are shown for it.
3. **What is in no figure is shown as such.** A sale whose holding has no purchase lots on file stands with its value and the reason and
   has no lot under it. A lot still in its lock-in or with no holding period is listed and marked "in no figure". A lot with no cost on
   file has no cost and no gain: never a gain of its whole value. A purchase before 1 Feb 2018 is marked "on actual cost".
4. **Adding up.** The sales of an investor add up to his value redeemed. Between a sale and its lots stand its parts: the long-term
   and the short-term purchases of one tax record of the holding (a holding split at 1 Apr 2023 has two records). The lots of a part
   add up to it. An investor's long-term gains are the long-term parts that close at a gain, added up, and his short-term gains the
   short-term parts; the parts that close at a loss add up to his losses, set off or not. This is how the engine pools them, so the
   rows of the sheet add up to the figures of the slide. The table "Gains by tax class" gives each class and term before losses and
   what the set-off leaves to tax, with its rate. The lines by investor follow: losses set off, losses not set off, exemption
   applied, gains at the slab rate, tax, surcharge with its rate, cess with its rate, tax with both.
5. **Amounts.** The sheet is in rupees to the paisa, in units as on file (shown to three decimals) and in the cost and value of a
   unit to four decimals; the block prints the same. The table of the slide stays in ₹ Lakh in all three. A figure that is not known
   is a blank cell in the sheet and "NA" on the screen, never zero.
6. **The surcharge rate entered (D469).** One rate an investor and tax year, in percent, from 0 to 100; anything else typed clears the
   entry. Where it is entered, the plan's tax uses it in place of the band: on the gains the cap covers at most the cap (15%), and on
   a gain the cap does not cover at the rate itself. Where nothing is entered the rule of CR-0063 stands. The paragraph "Surcharge and
   cess" of the slide, the short basis under Portfolio Actions, the block and the sheet's line say which of the two was used, per
   investor where they differ; a rate entered above the cap is said to be held to it. The entry moves the slide, the block and the
   sheet together; it changes no figure of section 7.
7. **Worked once a plan.** The screen asks for the plan's tax at every draw. The result is kept and read again until the plan's
   amounts, an entry of section 7, the surcharge rate, the review or the transactions file changes: a field is taken when it is left
   or Enter is pressed (the page's rule for every field), never at each key. The rows of the sales are drawn when their fold is
   opened, not at every draw of the section: a plan can take thousands of purchases.
8. **A file follows its inputs.** The plan's tax is part of what a deck and a workbook are made from: a file made before an entry
   changed is not saved after it.
9. **No figure, one line.** Without the transactions file, without a date, with no lots for any holding sold, or in a tax year
   whose rules are not confirmed, the block prints the one line and no figure, and the workbook names the sheet as left out with the
   cause. A plan that sells nothing: the block says that no tax arises; the workbook has no such sheet and no such line.
10. **The Review Snapshot's line.** The view-model gives the line "Tax on the sales, as estimated: ..." with what the figure leaves
    out, and only for a deck that prints the figure with its basis (on Cost and Tax Impact, or under Portfolio Actions with the basis
    in short): `planTaxNextStep`. It is not drawn yet (see below).

## The example, with a surcharge rate entered

The first investor of the example of CR-0063 has a tax of ₹7,84,375 before surcharge; his gains of the plan reach the 10% band. With
15% entered for him: surcharge 7,84,375 x 15% = 1,17,656.25; cess 4% of 9,02,031.25 = 36,081.25; tax with both 9,38,112.50. The second
investor is not touched (1,24,150.00). The family: 10,62,262.50, printed as 10.62. With 37% entered the cap holds and the figures are
those of 15%. With nothing entered the figures are those of CR-0063 (8,97,325.00 and 10,21,475.00).

## Decided

- **D469 (the Moderator, 30 Dec 2026, on the approved design `docs/new-build/capital-gains-upload.md`):** the analyst may enter the
  surcharge rate of a person and year; the plan's tax then uses it, capped; else the band the plan's own gains reach.
- **Mine, for the Moderator to confirm or overturn:**
  - the block shows the table in ₹ Lakh as the slide does (one table, three readers) and the detail in rupees; the basis is open
    under the table and the sales are folded;
  - which rate was used is said in the slide's paragraph "Surcharge and cess" and in the short basis under Portfolio Actions, not in
    the slide's footnote: its two lines are full;
  - a rate entered above the cap is kept as entered and held at the cap in the figures;
  - the surcharge field of section 7 is the same component as the block's;
  - with no figure the workbook has no sheet and one line in Read Me and Controls, as for every other sheet it leaves out;
  - the slide gets no column of units: its table is by investor, and the units of different funds do not add up.
- **The worksheet's own rows are unchanged:** the ruling of 11 Dec 2026 (a manual worksheet, facts only, no tax figure in its rows)
  stands for the plan's table. The block is a part of its own under it, asked for by the owner's point 6 of 29 Dec 2026.

## What is not done

- The Review Snapshot's line is prepared (`planTaxNextStep`) and **to wire** in the snapshot's own files once that piece is committed.
- The plan itself in units, a plan in stages over two tax years and the gains already realised this year (the capital gains report)
  are other pieces; when they land, this block and this sheet read their figures from the same view-model.
- Marginal relief, exit load, STT and stamp duty: as in CR-0063, not assessed, and said.
- Section 6's wrapper that keeps the section's state is not drawn by a Node test (it uses the page's state hooks); the block and
  the worksheet with the block in its place are. A look in the browser is listed for the join.

## Tests

- `tests/unit/tax/plan-tax-detail.test.ts`: one table for the three readers; every sale with its units, parts and lots against the
  answers worked by hand; the adding up; each investor line by line with the slide's figure beside it; what is in no figure; the
  surcharge rate entered (the figures by hand, the cap, the words, the typed text); the tax worked once a plan; the Snapshot's line.
- `tests/exports/xlsx/plan-tax-sheet.test.ts`: the sheet's tables, cell by cell on the hand-worked book; the adding up; the second
  book; the cause where there is no figure.
- `tests/unit/ui/s6-plan-tax-block.test.ts`: the block drawn in Node: the table cell for cell, the paragraphs, the sales and their
  lots, the fold, the surcharge field and what stands beside it, the one line, its place in section 6.
- `tests/integration/plan-tax-three-readers.test.ts`: one plan through the real store: the slide of the built deck, the sheet of the
  built workbook and the block agree, before and after a surcharge rate is entered; without the transactions file none has a figure
  and each says why.
