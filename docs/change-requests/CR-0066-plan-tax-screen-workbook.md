# CR-0066: the tax of the rebalancing plan on the screen and in the workbook of the new dashboard

- **Asked:** the owner, 29 and 30 Dec 2026: the taxation impact was missing from the review altogether (his point 6); "tax calculation
  and rebalancing should always be done on number of units"; "for rebalancing at the time, the analyst will use the amounts but the
  back calculation and taxation sheet should show the units accordingly".
- **Status:** in review (W-293, branch `feat/plan-tax-screen-workbook`, 30 Dec 2026). **A calculation on the screen and in a file:**
  it is merged only with the financial review's GO and the owner's own yes. The tax group is joined on this branch: the plan in
  stages ([CR-0067](CR-0067-plan-in-stages.md)) and the plan in units ([CR-0070](CR-0070-plan-in-units.md)) are merged into it, and
  rules 19 to 23 are what the join itself adds.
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
| A surcharge rate entered below the one the plan's own gains reach (D519) | used without a word | used, and the screen says under the box, in the block and in section 7: "Below the 10% that the gains of this plan reach on their own: the tax may be higher." Not on the client's slide |
| The table as printed (slide, block, sheet) | the hundredths the investors' rounded figures miss their total by stood on ONE row: in a family of eight alike investors one read 0.79 beside seven at 0.83 | spread, one hundredth a row: no investor's figure stands more than 0.01 from its own rounded figure, and the total keeps its own |
| The notes (slide, block, sheet) | a fund sold by eight investors was named eight times, once an investor; the holdings worked on value took a sentence a reason | a fund is named once, with the number of its investors ("... (8 investors, ₹5.60 L)"); one sentence names the holdings worked on value, each reason with its own |
| A holding left out for a folio with no units in the portfolio file | "as the transactions on file do not account for the units held" | "as the portfolio file leaves the units of a folio blank" |
| A sale whose amount comes to no unit, as an investor's only sale | the investor under "Client" with "NA" in every cell, and "not assessed" beside "no tax arises" | the investor under his name, gains of nothing and a tax of nil; the note names the sale; the figure reads "nil, excluding 1 sale that comes to no unit" |
| A plan that sells what trades on an exchange (an ETF, a share, a listed bond, a REIT, an InvIT) | new with the plan in units ([CR-0070](CR-0070-plan-in-units.md), D487) | the sale is in whole units, as the plan gives them, and the note on how the estimate is made says "to the nearest 0.001 unit, or whole unit for what trades on an exchange" |
| A holding of a few large units, of which 0.001 is worth more than ₹100 (the plan keeps it in rupees, D487) | would have read "worked on value: no units on file", which is untrue of it | "worked on value: 0.001 unit is worth more than ₹100", on the slide, in the block and in the sheet; no sentence calls its split by term approximate |
| Cost and Tax Impact, where a sale of the plan has a later date (the join) | the tax of selling everything now; the two ways were compared on What to Sell, and When only | a second table, "All now, or in stages": the value sold and the tax of each financial year, the gains by term, the tax with surcharge and cess and the difference, each figure the plan in stages' own; "NA" where a figure is not known. In a deck that also holds What to Sell, and When it stands only where it adds no slide; in a deck without that slide always, with that slide's words on the dates and the tax (D529) |
| A surcharge rate entered, and the same sales in stages (the join) | the plan's tax took it; the plan in stages did not | one mapping of the analyst's entries for both: one entry moves Cost and Tax Impact, What to Sell, and When, the block and the sheet alike |
| An investor's figures on What to Sell, and When (the join) | the hundredth the investors' rounded figures miss their total by stood on the largest investor, who could read 10.01 there and 10.00 on Cost and Tax Impact | rounded by the rule of Cost and Tax Impact (a hundredth a row): one value on both slides |
| The slide picker after the plan is edited (the join) | could keep the rows of the With Rebalancing slides, and the line under Cost and Tax Impact, of the plan before the edit until another input moved | follows the plan at once |
| The slide picker, where the basis of the figure does not fit the footnote of Portfolio Actions | the adviser was told after the download | a line under Cost and Tax Impact says it before: "Without this slide the deck does not print the estimated tax of the plan: its basis does not fit the footnote of Portfolio Actions." |

## The rules

1. **One source.** The block, the sheet and the slide read one view-model (`views/plan-tax-vm.ts`) and, behind the table, one reading
   of the engine's result (`views/plan-tax-detail.ts`). The table's lines are printed by one function for all three
   (`planTaxLines`): the slide and the block show the same cells; the sheet gives each figure in rupees and, beside it, the figure
   as the slide prints it. The screen asks the store for the plan's tax with the function the files use (`planTaxOfState`): one
   object, not a second calculation. A test builds one plan through the store and compares the three.
2. **The back calculation is in units.** For every sale: the units sold (the plan's own units, rule 17: its amount at the value of
   one unit, to 0.001 unit, or in whole units for what trades on an exchange; every unit on file for a holding sold whole) and the
   value of one unit; then every purchase lot the units are taken from, oldest first: bought on, units taken, the lot's cost of one
   unit, the value of one unit, cost, value, gain, long or short term, tax class. A lot's gain is its units times the value of a unit
   less its own cost of a unit. A holding worked on value says so with its reason (rules 13 and 17): no units are shown for its
   purchases.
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
   **Below the plan's own band (D519).** Other income as a rule adds to the gains of the plan, so a rate entered below the one those
   gains reach on their own is likely to understate the tax. The rate is used as entered, and the screen says so under the box, in
   the block of section 6 and in section 7 (`surchargeBelow`): "Below the 10% that the gains of this plan reach on their own: the
   tax may be higher." The rate named is the one the estimate would use with nothing entered: the band the gains reach, at most the
   cap. Nothing is said where the entry is equal or above (a rate above the cap is held to it, which is what the gains alone bear),
   where nothing is entered, and where the band is not known (no surcharge step). The client's slide and the sheet do not carry the
   line: they name the rate used, as before.
7. **Worked once a plan.** The screen asks for the plan's tax at every draw. The result is kept and read again until the plan's
   amounts or units (rule 18), an entry of section 7, the surcharge rate, the review or the transactions file changes: a field is taken when it is left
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
11. **The table adds up as printed, and no row is more than a hundredth from its own figure** (`planTaxPrinted`, the one function the
    slide, the block and the sheet's column "On the slide" read). Every figure is rounded for itself to a hundredth of a lakh. Where
    the investors' rounded figures miss their total, the total keeps its own figure and the miss is spread, ONE hundredth a row: the
    rows that then stand nearest to their own unrounded figures take it (the rows nearest to rounding the other way), and of rows alike
    the first. "Surcharge and cess" is printed as the tax with them less the tax before them, so those two columns choose their rows
    together, such that this difference too stays within a hundredth of its own rounded figure; where no choice of rows does that,
    two and then three hundredths are allowed, in turn (a last resort: none of the 3,000 families of the test reaches it). An amount
    of nothing keeps its mark, and
    no amount is moved across nothing. A miss larger than rounding explains (half a hundredth a row) is not moved: it is left to be
    seen. This replaces the rule of CR-0063, which put the whole miss on the largest row.
    *By hand, a family of eight alike:* each investor's tax is ₹82,500 (0.825, which rounds to 0.83) and ₹85,800 with cess (0.86); the
    family's are ₹6,60,000 (6.60) and ₹6,86,400 (6.86). Eight times 0.83 is 6.64, four hundredths over; eight times 0.86 is 6.88, two
    over. Rows 1 and 2 give a hundredth in both columns (0.82, 0.03, 0.85), rows 3 and 4 in the tax alone (0.82, 0.04, 0.86), rows 5
    to 8 in neither (0.83, 0.03, 0.86): the columns add to 6.60, 0.26 and 6.86. Before, one investor read 0.79.
    *The example of CR-0063, two investors unlike:* the taxes round to 7.84 and 1.19, a hundredth under 9.04. Given to Two it reads
    1.20 (0.00625 from ₹1,19,375) with 0.04 of surcharge and cess (0.00775 from ₹4,775); given to One it would read 7.85 (0.00625) with
    1.12 (0.0095 from ₹1,12,950). Two stands nearer, so the rows read 7.84, 1.13, 8.97 and 1.20, 0.04, 1.24.
12. **A fund is named once** (`salesNamed`: the notes of what is left out, of holdings with no cost, of sales worked on value and of
    sales that come to no unit). The sales are grouped by fund, the largest first: a fund one investor sells is named with his name
    (in a family) and the amount; a fund several investors sell is named once with their number and the amounts added ("Sample Nu
    Focused Fund (8 investors, ₹5.60 L)"); where an investor sells it from more than one holding the holdings are counted too. At
    most four funds are named, and the holdings of the others are counted ("and 3 more").
13. **One sentence for the holdings worked on value,** each reason with its own holdings: "2 holdings sold are worked on value: no
    units on file (...); a purchase without a price in the transactions file (a switch-in, as a rule) (...)." The engine gives each
    sale its reason (`PlanSale.valueWhy`), and the block and the sheet say the same words on the sale's own line.
14. **The cause of a holding left out is its own** (`planLeftOutWhy`): the engine hands on why the holding does not reconcile
    (`PlanSale.gap`). A folio merged into the holding that has no units in the portfolio file: "the portfolio file leaves the units of
    a folio blank". A holding matched on the amount invested (no units on file, or a purchase without a price) whose amount does not
    agree: "the transactions on file do not account for the amount invested". Every other gap: "the transactions on file do not
    account for the units held", as before. Holdings with one cause stand together in the sentence.
15. **A sale that comes to no unit sells nothing, and that is known.** On units, an amount under half the step of a unit takes no
    purchase. The engine then gives the investor, where it is his only sale, gains of nothing and a tax of nil (never "not known"),
    and his name from his holding. The table prints "-" and "Nil" for him; the note "Not included" names the sale ("The amount of 1
    sale, ₹..., comes to no unit of the holding, so nothing is sold of it and no gain arises: ..."), the figure reads "..., excluding
    1 sale that comes to no unit", and the sale's line in the block and the sheet reads "Worked on units: the amount comes to no unit,
    so nothing is sold". Its amount stays in the value redeemed and counts as outside the gains.
    Through the store this is no longer reached: since the plan in units ([CR-0070](CR-0070-plan-in-units.md), D507) a row whose
    amount comes to no unit makes no change of the holding at all, so the tax has no sale of it to name (what the plan's own table
    says of such a row is that piece's). The rule holds for a change handed to the engine with such an amount, as its tests do.
16. **Said before the download.** Where a deck without Cost and Tax Impact would print no figure (D460: the basis does not fit the
    footnote of Portfolio Actions), the slide picker shows one line under Cost and Tax Impact while both slides can be picked
    (`withTaxNote`, on the deck's own check `deckTaxPlace`). The message after the download stays. The line is added beside the deck's
    builder and not in `views/deck-picker-vm.ts`: the current dashboard's bundle carries that file, and it takes no new import.
17. **Whole units, and a large unit (D487, with [CR-0070](CR-0070-plan-in-units.md)).** The tax takes the units of each sale as the
    plan gives them and does not work them out again: to 0.001 unit as a rule, whole units for what trades on an exchange (an
    exchange-traded fund, a share, a listed bond, a REIT or an InvIT). The engine hands on the step of each sale on units
    (`PlanSale.unitStep`). Where the plan sells such a holding, the note reads "to the nearest 0.001 unit, or whole unit for what
    trades on an exchange"; a plan without one keeps the words of before.
    A holding of which 0.001 unit is worth more than ₹100 has its units on file, and the plan keeps it in rupees. Its tax is worked
    on value under its own reason, "0.001 unit is worth more than ₹100" (`PlanSale.valueWhy` is `large-unit`): in the one sentence
    of rule 13, and on the sale's own line in the block and in the sheet. "No units on file" is not said of it. Its purchases are
    known in units, so each is taken by its own value at its own gain: the sentence that calls the split between long and short term
    approximate is said only where a holding's purchases are kept in rupees (rule 13's two reasons), and with both kinds in one plan
    it reads "Where the units of each purchase are not known the split of the gain between long and short term is approximate." No
    units are printed for such a sale or its purchases: three decimals cannot carry them.
    *By hand, the fourth test book (one investor, as on 30 Sep 2026):*

    | Holding | The plan sells | Units | Value | Cost | Gain |
    |---|---|---|---|---|---|
    | A share: 40 at ₹6,250, bought at ₹1,000 in Nov 2023 | a quarter | 10, whole | 62,500 | 10,000 | 52,500, long term |
    | An exchange-traded fund: 200 units at ₹750, bought at ₹500 in Feb 2024 | a quarter | 50, whole | 37,500 | 25,000 | 12,500, long term |
    | A fund of 8 units at ₹2,50,000 (0.001 unit is ₹250): 4 bought at ₹1,00,000 in Feb 2022, 4 at ₹2,00,000 in May 2026 | three quarters, ₹15,00,000 | none: on value | 10,00,000, then 5,00,000 | 4,00,000, then 4,00,000 | 6,00,000, long term; 1,00,000, short term |
    | A fund: 1,000 units at ₹900, bought at ₹520 in Feb 2022 | all | 1,000.000 | 9,00,000 | 5,20,000 | 3,80,000, long term |

    Long term 10,45,000 less 1,25,000 is 9,20,000, at 12.5% = 1,15,000; short term 1,00,000 at 20% = 20,000; tax 1,35,000; the gains
    are under ₹50 lakh, so no surcharge; cess 5,400; with both 1,40,400. The table prints 25.00, 10.45, 1.00, -, 1.25, -, 1.35, 0.05
    and 1.40. An amount of ₹83,325 of the share is 13.332 shares: 13 are sold; ₹3,000 is under half a share: none is sold, and rule
    15 says so.
18. **A plan is known by its units too.** The result kept for a plan (rule 7) knew the plan by its amounts. Since the plan carries
    the units of each change, the same amounts in other units are another plan, and the kept result is found by the units as well;
    before this, such a plan read the result of the plan before it. The same units at another amount, and a sale taken back, were
    and are worked anew. The result is kept for the review, the purchase lots of the transactions file, the entries and the plan
    together: another file loaded under the same plan is another result, and so is the same fund sold by another investor.
19. **One mapping of the analyst's entries (the join, with [CR-0067](CR-0067-plan-in-stages.md)).** `planTaxInputsOf`
    (`views/plan-tax-vm.ts`) gives the entries the tax of a plan takes: section 7's own (the slab rate, the exemption already used)
    with the surcharge rate entered for each investor. The plan's tax (`planTaxOfReview`) and the same sales in stages
    (`planStagesOfReview`) both take them from it, so a rate entered once moves Cost and Tax Impact, What to Sell, and When, the
    block and the sheet together. Before the join the plan in stages took section 7's entries alone, and a rate entered did not
    reach it.
    *By hand, the fifth book* (an exchange-traded fund of 3,000 units worth ₹1,000 each, bought 1,000 at a time at ₹400 in June
    2021, at ₹700 in March 2026 and at ₹900 in May 2026, sold whole): sold now, long term 6,00,000 and short term 4,00,000; tax
    (6,00,000 - 1,25,000) x 12.5% + 4,00,000 x 20% = 1,39,375; with cess 1,44,950. In stages, 1,000 units now, 1,000 in March 2027
    and 1,000 from 6 May 2027: (9,00,000 - 1,25,000) x 12.5% = 96,875, with cess 1,00,750 for 2026-27; 1,00,000 x 12.5% = 12,500,
    with cess 13,000 for 2027-28 (this year's rates, no exemption assumed); in all 1,13,750, ₹31,200 less. With 15% entered:
    1,66,692.50 now; 1,15,862.50 and 14,950 in stages, in all 1,30,812.50, ₹35,880 less.
20. **The two ways on Cost and Tax Impact (the lines of CR-0067, printed here; D529).** Where a sale has a later date, Cost and Tax
    Impact can carry a second native table, "ALL NOW, OR IN STAGES (₹ LAKH)": Metric, All now, In stages, Difference. Where every
    sale is set to now the two ways are one (D508) and there is no second table. The lines are the plan
    in stages' own (`stageCompare`): the value sold and the tax of each financial year, the gains by term before losses, the gains
    at the slab rate where there are any, the tax with surcharge and cess, and the part of the difference that is surcharge alone.
    `c39StageLines` prints them and computes none.
    *The words.* A figure that is not known reads "NA", never "Nil" and never the mark of nothing (the tax in stages has no figure
    where the gains on the dates are at the slab rate). A figure that comes to nothing in the slide's unit reads 0.00: a line carries
    its printed figure only, and 0.00 is true of nothing and of what rounds to it. What selling everything now sells, and is taxed,
    in a later year reads "-". A side that has no figure of its kind is empty. A difference keeps the type's own colour: it is
    neither a gain nor a loss.
    *When a deck has it (D529, the Moderator's decision: fewer slides, and no pointer to another slide).* In a deck that also holds
    What to Sell, and When, which gives the same comparison with its dates, the second table stands only where it adds no slide to
    Cost and Tax Impact; where it would, the slide is as it is without it, and no sentence points to the other slide. In a deck
    without that slide (the analyst has unticked it, or the deck is of picked slides) the comparison stands nowhere else: it is
    drawn whatever room it takes, and two paragraphs in that slide's own words follow the slide's paragraphs, because a figure never
    stands without its basis in the same deck (D460). "In stages." gives the dates, how they are set, the value of a unit used for
    every date, the day in March and what is assumed of the later year (that slide's paragraph on the dates and the lines of its
    footnote on them); then comes its paragraph on the tax, which carries what the dates leave open (a surcharge that is not
    certain, a loss that is not carried over). What neither total has is not repeated: Cost and Tax Impact names it for its own
    figures (`stagesAlone`, `views/plan-stages-vm.ts`).
    *Where it stands,* in turn: (1) on the right of the text under the investors' table, the text keeping 56% of the width, at the
    first type from 12 pt down to 9 pt at which every paragraph has room; (2) where the text has no room there, under the investors'
    table for itself, at the table's left edge, and the text on a slide of its own at the full width; (3) where the table leaves it
    no room either, the table keeps its page and the two ways stand beside the text on the text's first slide. No paragraph is ever
    left off (the rule of CR-0063). *Measured at the longest text (six paragraphs), with What to Sell, and When in the deck:* 1, 2
    and 4 investors on one slide with the second table (the text at 9.5, 10 and 9 pt); 8 and 12 investors on one slide without it
    (the text at 10 and 9 pt, as before the join: place 2 would cost a slide); 16 investors on two slides with it (place 3, 11.5
    pt: the text has a slide of its own there anyway). *Without that slide in the deck (eight paragraphs),* 2 and 8 investors: two
    slides, place 2, the text at 12 pt or more.
21. **An investor reads one value on both slides** (`planTaxColumn`, `views/plan-tax-detail.ts`). What to Sell, and When printed
    its investors with the whole rounding miss on the largest of them (the rule this table had before rule 11). It now takes its
    investors' figures by rule 11's own function: a hundredth a row, by the rows nearest to rounding the other way; the old way only
    where a hundredth a row cannot take the miss. Its sales are spread under each investor as before.
    *By hand:* three investors sell ₹10,00,100, ₹5,00,400 and ₹2,00,400. Rounded, 10.00, 5.00 and 2.00 are 17.00, and the total,
    ₹17,00,900, is 17.01. The hundredth goes to the second (5.004: the first of the two nearest to rounding up), so both slides read
    10.00, 5.01 and 2.00. Before, What to Sell, and When read 10.01, 5.00 and 2.00. On the synthetic book of CR-0067 the tax of
    2027-28 is 7,800 for one investor and 6,500 for the other, 14,300 in all: 0.08 and 0.07 are a hundredth over 0.14, and the
    second, at the half, gives it: 0.08 and 0.06 (before: 0.07 each, the first nearly a hundredth from his own figure). Two
    expectations of that slide's tests moved with this.
    *Since [CR-0082](CR-0082-two-ways-screen-workbook.md):* the value is one in every case, also for a plan that names units
    still inside a lock-in (D539: neither slide counts them), and the years of the tax in stages add up by the same rule.
22. **A purchase asks nothing of the tax ([CR-0070](CR-0070-plan-in-units.md), D510).** The tax reads the sales of the plan, the
    holdings whose units go down, and nothing else. A purchase in whole units, worth its units with the rest left as cash, is in no
    line of it. On the fifth book, with all ₹30,00,000 of the sale typed into a share worth ₹7,000 (428 shares, ₹29,96,000; ₹4,000
    buys no whole share and stays as cash), the plan's tax, its sales with their purchases, the table as printed and the lines of
    the two ways are equal to those of the same sale with no purchase, and the sheet has no line of the share.
23. **The slide picker follows the plan** (the financial review's follow-up). The picker keeps its slide plan until one of the
    inputs it names moves. The plan was not among them, so after an edit of the plan the rows of the With Rebalancing slides, and
    the line of rule 16, could stay those of the plan before. The list now names the plan's fingerprint, what follows from the plan
    (the store's result after it) and the AI Analyst's draft. The deck itself was always built anew at the download.

## The example, with a surcharge rate entered

The first investor of the example of CR-0063 has a tax of ₹7,84,375 before surcharge; his gains of the plan reach the 10% band. With
15% entered for him: surcharge 7,84,375 x 15% = 1,17,656.25; cess 4% of 9,02,031.25 = 36,081.25; tax with both 9,38,112.50. The second
investor is not touched (1,24,150.00). The family: 10,62,262.50, printed as 10.62. With 37% entered the cap holds and the figures are
those of 15%. With nothing entered the figures are those of CR-0063 (8,97,325.00 and 10,21,475.00).

## Decided

- **D469 (the Moderator, 30 Dec 2026, on the approved design `docs/new-build/capital-gains-upload.md`):** the analyst may enter the
  surcharge rate of a person and year; the plan's tax then uses it, capped; else the band the plan's own gains reach.
- **D519 (the Moderator, 30 Dec 2026, a follow-up of the review of the plan in stages):** a rate entered below the band the plan's
  own gains reach understates the tax, and the screen says so beside the box, in the block and in section 7, not on the client's
  slide; only where it is so.
- **Mine, for the Moderator to confirm or overturn:**
  - the block shows the table in ₹ Lakh as the slide does (one table, three readers) and the detail in rupees; the basis is open
    under the table and the sales are folded;
  - which rate was used is said in the slide's paragraph "Surcharge and cess" and in the short basis under Portfolio Actions, not in
    the slide's footnote: its two lines are full;
  - a rate entered above the cap is kept as entered and held at the cap in the figures;
  - the surcharge field of section 7 is the same component as the block's;
  - the line of D519 stands under the box in the page's small red type (the class of a refused entry: no new style but one line that
    lets it wrap), and the field is read with it (`aria-describedby`); nil entered is an entry, so it is said of nil too;
  - with no figure the workbook has no sheet and one line in Read Me and Controls, as for every other sheet it leaves out;
  - the slide gets no column of units: its table is by investor, and the units of different funds do not add up;
  - (the join) the three places of the two ways, in turn, and the 56% of the width the text keeps beside them; in a deck without
    What to Sell, and When, two paragraphs of that slide's words and not one: its paragraph on the tax too, for the cautions it
    carries (rule 20; when a deck has the second table is the Moderator's decision, D529);
  - (the join) in that paragraph "In stages." the lines of the other slide's footnote stand as they are written there, a label and
    its sentence ("NAV: market value over units on 30 Sep 2026, used for every date; ..."), though this slide has no column of
    that name (changed by CR-0082: the slide leaves that sentence out);
  - (the join) 0.00 for a figure that comes to nothing, "-" only for a later year on the "All now" side, and no colour for a
    difference under nothing (changed by CR-0082: an amount of exactly nothing has the mark of the investors' table);
  - (the join) What to Sell, and When rounds its investors' gains and taxes by the same rule as their value, not only the value the
    two slides share: one rule on the slide;
  - (the join) the picker's list names the AI Analyst's draft with the plan: it is the same input of the deck.
- **The worksheet's own rows are unchanged:** the ruling of 11 Dec 2026 (a manual worksheet, facts only, no tax figure in its rows)
  stands for the plan's table. The block is a part of its own under it, asked for by the owner's point 6 of 29 Dec 2026.

## What is not done

- The Review Snapshot's line is prepared (`planTaxNextStep`) and **to wire** in the snapshot's own files once that piece is committed.
- The plan in stages (CR-0067) and the plan in units (CR-0070) are joined here: the deck shows the stages (rule 20) and the tax
  reads the plan's own units (rule 17). **The block of section 6 and the sheet "Tax of the plan" show nothing of the stages:** they
  give the tax of selling now only. The two ways there, with their basis, are a piece of its own:
  [CR-0082](CR-0082-two-ways-screen-workbook.md). The
  gains already realised this year (the capital gains report) are another piece.
- In a deck that holds What to Sell, and When, a family of 8 or 12 investors at the longest text has no second table on Cost and
  Tax Impact: it would cost a slide (D529), and the next slide gives the comparison.
- The lines of the two ways carry printed figures only: an exact nothing and an amount that rounds to nothing both read 0.00
  there, while the investors' table above says "-" or "Nil" of an exact nothing. (Done since, in CR-0082.)
- **Known from the financial review of this piece, and left for a piece of their own:**
  - a surcharge rate entered for an investor none of whose gains has a tax figure changes nothing, and nothing beside the box says so;
  - where the units of the portfolio file differ from the units bought within the tolerance, a purchase reads in the scaled units
    and at a cost a unit that is not its price, with no word;
  - a purchase still in its lock-in prints its gain in the column "Gain" beside "in no figure": added up, that column gives more
    than the investor's gains;
  - with rows in the plan and no result of it, the block is absent without a line.
- Marginal relief, exit load, STT and stamp duty: as in CR-0063, not assessed, and said.
- Section 6's wrapper that keeps the section's state is not drawn by a Node test (it uses the page's state hooks); the block and
  the worksheet with the block in its place are. This piece and the join did not look at the page in a browser.

## Tests

- `tests/unit/tax/plan-tax-detail.test.ts`: one table for the three readers; every sale with its units, parts and lots against the
  answers worked by hand; the adding up; each investor line by line with the slide's figure beside it; what is in no figure; the
  surcharge rate entered (the figures by hand, the cap, the words, the typed text); the tax worked once a plan, and a plan known by
  its units too (the same amounts in other units, the same units at another amount, a sale taken back, another transactions file
  loaded under the same plan, the same fund sold by one investor and then by another); the Snapshot's line.
  The printed table: families of eight and sixteen alike and the two investors of the example by hand, a column of its own, an
  investor with nothing, a miss that is not rounding, an investor with no rate; and 3,000 families drawn at random, on each of which
  every column adds up, every figure is within a hundredth of its own, every row adds across and nothing crosses nothing.
- `tests/unit/tax/plan-tax-notes.test.ts`: a fund named once (by hand, and a family of three through the store); the cause of a
  holding left out, kind by kind; each sale on value with its own reason on the screen and in the sheet; a sale that comes to no
  unit, alone and beside another investor's real sale. D487: the fourth book through the store by hand (the plan's own units and
  money taken as they are, the purchases, the tax, the words; the reason of a large unit is the plan's own, word for word); a plan
  without a holding that trades on an exchange keeps the words of before; the large
  unit alone, and beside a holding with no units on file; the nearest whole unit, no unit, and the plan's units before the amount.
- `tests/exports/xlsx/plan-tax-sheet.test.ts`: the sheet's tables, cell by cell on the hand-worked book; the adding up; a second
  sale by hand to the thousandth of a unit (the oldest purchase whole, then 1.820 units of the next, in two terms), its purchases
  adding up to the sale, the sales to the investor and the investors to the family; the fourth book (the share's rows in whole
  units; the large unit's rows with its reason and no units); the second book; the cause where there is no figure.
- `tests/exports/pptx/c39-text-room.test.ts` and `c39-plan-tax.test.ts` (CR-0063's): the family of eight on the built slide, row by
  row; the room of the notes re-measured (twelve investors now on one slide); the picker's line where a deck would print no figure.
- `tests/unit/ui/s6-plan-tax-block.test.ts`: the block drawn in Node: the table cell for cell, the paragraphs, the sales and their
  lots, the fold, the surcharge field and what stands beside it, the one line, its place in section 6. D519: the line under the box
  where the rate entered is below the plan's own (5% and nil against 10%), in the block and in section 7 through the store; nothing
  at 10%, 12%, 15% and 37%, with nothing entered, for an investor whose gains reach no band, without a surcharge step, and not in
  the words of the slide.
- `tests/integration/plan-tax-three-readers.test.ts`: one plan through the real store: the slide of the built deck, the sheet of the
  built workbook and the block agree, before and after a surcharge rate is entered; without the transactions file none has a figure
  and each says why; the fourth book (whole units, a large unit) agrees in all three, in figures and in words.
- **The join.** `tests/integration/plan-tax-four-readers.test.ts`: the fifth book through the real store, an exchange-traded fund
  sold whole and a share bought: Cost and Tax Impact (its table and the two ways), What to Sell, and When, the block and the sheet
  give the answers worked by hand; a surcharge rate of 15% entered once moves all four; the purchase in whole units leaves the tax,
  its sales and the two ways as they are without it (D510); three investors whose values miss their total read 10.00, 5.01 and 2.00
  on both slides. `tests/exports/pptx/c39-two-ways.test.ts`: the lines as printed ("NA", 0.00, "-", an empty side, the total line);
  when a deck has them and what comes with them (D529); where they stand for 1 to 16 investors at the longest text with What to
  Sell, and When in the deck (left off for 8 and 12, and nothing on the slide points elsewhere) and for 2 and 8 investors without
  it, every paragraph drawn and every cell the line's own. `tests/exports/pptx/c39-text-room.test.ts` measures the text for itself,
  as before, on a plan whose sales are all set to now. `tests/unit/views/plan-stages-vm.test.ts` and
  `tests/exports/pptx/c32-redemption.test.ts`: the words for a deck without that slide, and the two expectations rule 21 moved.
  `tests/unit/ui/deck-picker-memo.test.ts`: the picker's list names the plan, and taking the plan's rows away and putting
  them back moves the With Rebalancing rows at once; the test reads the picker's list from the source again (the line it read had
  changed with rule 16, and the file had not been run since).
