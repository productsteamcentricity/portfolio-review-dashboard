# CR-0063: the tax of the rebalancing plan on the client deck of the new dashboard

- **Asked:** the owner, 29 Dec 2026, on reading a generated deck beside one of his own: the taxation impact is missing from the review
  altogether (his point 6).
- **Status:** in review (W-289, branch `feat/deck-tax-impact`, 30 Dec 2026). **A calculation on the deck:** it is merged only with the
  financial review's GO and the owner's own yes.
- **Scope:** the new dashboard's deck: one new file of the tax engine, one addition to its rule file, one slide, one sentence under
  Portfolio Actions, one sentence of Rebalance and Why, one row of the slide picker. The current dashboard, the screens, the workbook,
  the Review Only deck and the Taxation slides (C-34 to C-38) stay as they are. The bundle of the current dashboard is byte for byte
  the same.

## Why a deck had no tax slide

1. The Taxation slides C-34 to C-38 are built, but they are analyst toggles, off by default (CR-0035), and they need the transactions
   file of section 1. A deck made without that file, or without ticking them, has none of them. They describe the holdings as they
   stand (gains not yet realised, by term), not what a plan does.
2. Nothing in the engine worked out the tax of a plan: Portfolio Actions (C-27) printed "Tax and exit load: not assessed." on every deck.
3. The catalogue's slide for it, C-39, was not built.

## What changes

| Where | Was | Now |
| --- | --- | --- |
| Rebalancing section, straight after Portfolio Actions | no slide | **Cost and Tax Impact** (C-39), one slide (two where the text has no room under the table at 9 pt: rule 14), in every With Rebalancing deck whose plan sells a holding with purchase lots on file. On by default; the picker can leave it out |
| the slide's table | - | "TAX ON THE SALES OF THE PLAN, BY INVESTOR (₹ LAKH)": a row an investor and a total: value redeemed, long-term gains, short-term gains, losses set off, exemption applied, gains at slab rate (not in the tax), tax before surcharge and cess, surcharge and cess, tax with surcharge and cess. One investor alone: his row, no total |
| the slide's text | - | "HOW THE ESTIMATE IS MADE AND WHAT IT LEAVES OUT": first, where something is left out, the holdings not included, by name with their sale value and the reason; then how it is worked (on the number of units sold, the oldest units first; the date of the values; which holdings are worked on value, each under its reason, and that their split between long and short term is approximate; the rates met, the exemption and how much of it is taken as used, set-off per investor); surcharge and cess; gains at the slab rate and the slab rate the set-off was ordered with; what else is outside the estimate |
| the slide's footnote | - | "Estimates at the values of (date), worked on the number of units sold, oldest first, on purchase lots rebuilt from the transactions on file. Planning estimates, not tax advice." Where no sale is on units: "... worked on value, oldest purchase first, ...", with "(no units on file)" where that is the reason of every sale |
| Portfolio Actions, the footnote, with a figure | "Tax and exit load: not assessed." | "Estimated tax on the sales, on units, oldest first: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate. Exit load: not assessed." (the amounts of the example below) |
| Portfolio Actions, without the transactions file | "Tax and exit load: not assessed." | "Tax on the sales: not assessed, as the transactions file is not loaded. Exit load: not assessed." |
| Portfolio Actions, a plan that sells nothing | "Tax and exit load: not assessed." | "No holding is sold, so no tax or exit load arises." |
| Portfolio Actions, a plan that sells only at a loss | "Tax and exit load: not assessed." | "Estimated tax on the sales, on units, oldest first: nil. Exit load: not assessed."; the slide says "The sales realise no gain, so no tax arises on them." and that whether the losses can be carried forward is not assessed |
| Portfolio Actions, with a figure and the slide left out by the analyst (D460) | "Tax and exit load: not assessed." | the figure with its basis in short: "Estimated tax on the sales, on units, oldest first: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate. Basis: other income taken as nil for the surcharge; the yearly exemption taken as unused; not tax advice. Exit load: not assessed." Beside sales on units, the basis first counts the holdings worked on value ("Basis: 3 holdings worked on value; ..."). Where the footnote has no room for the basis: "Tax on the sales: not shown here. Exit load: not assessed.", and the adviser is told after the download to tick Cost and Tax Impact |
| Portfolio Actions, a valuation date in a tax year the rule table does not hold yet (from 1 Apr 2027) | "Tax and exit load: not assessed." | "Tax on the sales: not assessed, as the tax rules for the year of the valuation date are not confirmed yet. Exit load: not assessed."; no slide |
| Rebalance and Why (C-55), last sentence, in a deck with a figure | "The tax and the exit load of each sale are not assessed here and are to be confirmed before an order is placed." | "The tax on the sales is estimated on the slide Cost and Tax Impact; the exit load is not assessed and is to be confirmed before an order is placed." Where the estimate leaves some sales out: "The tax is estimated for the sales that could be assessed, on the slide Cost and Tax Impact; ...". Where the analyst left the slide out: "... under Portfolio Actions; ...". Without a figure: the sentence as it was |
| the slide picker, C-39 without a figure | "not built" | the reason, for the analyst: "Load the transactions file in section 1 (Uploads and inputs) to work out the tax of the plan"; or that the review has no date, that no holding sold has purchase lots on file, or that the plan sells nothing |

Where the input is missing there is no slide and no estimate: one line under Portfolio Actions says what is missing, and the picker
says what to load. A deck that gives the tax says on no slide that the tax is not assessed (the Moderator's decision D459): a test
reads every sentence of the deck for it.

## The rules

Engine: `app/src/engine/tax/plan-tax.ts` (`planTax`). It adds one step, the part-sale, and then runs the tax engine's own roll-up
(`holdings-rollup.ts`) and set-off (`harvest.ts`) on the lots sold. No rate is typed in it or in the slide.

1. **What is sold: a number of units.** The owner's rule of 30 Dec 2026: "Tax calculation and rebalancing should always be done on
   number of units"; the analyst plans in amounts and the working shows the units. For each holding the plan reduces, the plan's
   outcome holds the amount taken out. The units sold are that amount at the value of one unit (the holding's market value over its
   units in the portfolio file, unrounded), to the nearest 0.001 unit (since CR-0070 the plan's own units, whole ones for what trades
   on an exchange: [CR-0066](CR-0066-plan-tax-screen-workbook.md), rule 17) and never more than held; a holding sold whole is every unit on
   file, with every decimal the file gives (`engine/plan-units.ts`: the value of a unit, the units of an amount, the amount of a
   number of units; the pieces that put the units into the plan itself and into its stages read the same three steps). The lots are
   the open lots of section 7 (`lots.ts`), at the values of the review's tax date (the valuation date of the portfolio file, else the
   as-on date); their units add up to the units on file.
2. **Oldest units first.** The units sold are taken from the holding's lots by purchase date, the oldest first; the last lot reached
   gives the units still to take. A lot's value sold is the units taken at the value of one unit, and its gain is the units taken
   times the value of one unit less the lot's own cost of one unit. A holding sold whole gives every unit of every lot. Each lot keeps
   the term the engine gave it (long, short, locked) and its tax class. **A holding whose lots are kept in rupees** is worked on value as before, the amount taken from the oldest purchases first, for
   one of two reasons, each said of its own holdings: the portfolio file gives no units for it ("worked on value: no units on file"),
   or its units are on file and a purchase carries no price in the transactions on file, so the units of each purchase are not known
   ("worked on value: a purchase without a price in the transactions file (a switch-in, as a rule)"). The slide names the holdings
   under their reason, both where both occur, and says that for a holding worked on value the split of the gain between long and
   short term is approximate (each purchase is taken at the holding's average gain). With the slide left out, the short basis under
   Portfolio Actions counts them ("3 holdings worked on value"); where every sale is on value the sentence itself says so. (A
   third reason since CR-0070, D487: a holding the plan keeps in rupees because 0.001 of its unit is worth more than ₹100. Its
   purchases are known in units, and its split is not called approximate: CR-0066, rule 17.) The
   sentence under Portfolio Actions says "on units, oldest first": its footnote has little room, and the figure is printed only
   with its basis (rule 13). **How far the units
   can move a figure:** the value sold of a sale stands within the value of half a thousandth of a unit of the plan's amount, and its
   gain within the value of a thousandth of a unit of the gain worked on the amount (a test holds both; the bound on the gain holds
   while a lot's cost of one unit is not above three times its value). The tax follows the gains, with one exception that is the
   rule's and not the units': with no marginal relief, a gain within a rupee of a surcharge threshold changes the surcharge by more.
   The column "Value redeemed" stays the plan's own amount, the figure Portfolio Actions shows. (Since
   [CR-0082](CR-0082-two-ways-screen-workbook.md), D539: less the value of its units still inside a lock-in, which cannot be sold.)
3. **Per investor.** The set-off and the exemption run for each investor (PAN) alone, never across the family. A family's row is the
   investors added up.
4. **Set-off, exemption and rates** are the tax engine's, from two tables. The rate of each class and term, and the holding period
   that makes a lot long term, are the class table's (`classify.ts`, `data/refdata/TAX_RULES.json`, read by `holdings-rollup.ts` and
   `harvest.ts`): one rate a class, with no years. The yearly exemption, the cess and the cap on the surcharge are the dated
   rule table's (`rules.ts`, `data/owner/tax-rules.json`); the surcharge bands stand in `rules.ts` itself (`SURCHARGE_BANDS`,
   rule 6), not yet in the owner's file. For the tax year 2026-27 the tables agree. **A year the dated
   table does not hold** (its exemption, cess or bands still to be confirmed: every valuation date from 1 Apr 2027 until its row is
   added) **has no tax of a plan at all**: no slide, no figure, and one line says that the rules of that year are not confirmed
   (`planRulesOpen`); never a rate from one table beside "not available" from the other. The set-off (`harvest.ts`): long-term
   losses against long-term gains only, short-term losses against any gain, the loss first against the gain taxed highest; the
   yearly exemption on long-term equity gains, less the amount section 7 holds as used already (nil unless the analyst entered one:
   the slide says which). For the order of set-off the slab rate is section 7's (30% unless the analyst entered another: the slide
   says which).
5. **Gains at the slab rate** (a debt fund bought from 1 Apr 2023, for one) have no tax figure: they are shown in their own column,
   "not in the tax", and the text says so. They are never counted as nil without a word.
6. **Surcharge.** Other income is not known and is counted as nil. The surcharge is the rate of the band that the investor's gains of
   the plan, after set-off and before the exemption, reach on their own, and never above the cap on capital gains (15%). The bands are
   in `rules.ts` (`SURCHARGE_BANDS`, `surchargeBandFor`): nil up to Rs 50 lakh, 10% above Rs 50 lakh, 15% above Rs 1 crore, 25% above
   Rs 2 crore, 37% above Rs 5 crore, for FY 2023-24 to FY 2026-27. **Source, for the financial review:** the surcharge table of the
   design, `docs/new-build/capital-gains-upload.md` section 10.7, rows "FY 2023-24 to FY 2025-26" and "FY 2026-27 (tax year, 2025
   Act)", which name their own sources (the budget memoranda; the tax reckoner for the tax year 2026-27, sheet "Tax Slabs &
   Surcharge"). The cap and its categories are the rule table's (`surchargeCapFor`), as before. Marginal relief at a threshold is not
   applied (the design says the app does not apply it); the slide says so, and that the band is taken on the gains "after losses and
   before the exemption". A year with no row has no tax of a plan (rule 4).
7. **Cess** is the rule table's rate for the year (4%), on tax plus surcharge.
8. **What is left out, and said:** a holding whose units the transactions on file do not account for, one with no tax class, a
   portfolio service, an alternative fund: each is counted, named with its sale value and the reason, and is in no gain and no tax.
   Units still in their lock-in, and a holding whose cost is not on file, are said the same way.
9. **Exit load** is in no reference data of the app: "not assessed", said once on the slide and once under Portfolio Actions.
10. **Not known is not nil:** a figure the engine cannot give prints "NA" (the tax of an investor whose every gain is at the slab
    rate among them); an amount of nothing prints "-"; a tax of nothing "Nil" on the slide and "nil" in a sentence.
11. **Units bought before 1 Feb 2018** keep their actual cost: the engine does not apply the value of 31 Jan 2018 (no data holds
    it), so the gain and the tax on those lots may be overstated. Where the plan sells such lots the slide gives their number and
    sale value and says so in the tax tab's own sentence (one text for both, `TAX_GRANDFATHER_NOTE`).
12. **One list of what is left out** (`planTaxLeftOut`): holdings not assessed, holdings with no cost on file (named with their
    value), units in lock-in, units with no holding period on file, gains at the slab rate. The slide prints each one's sentence and
    the sentence under Portfolio Actions names each one after "excluding"; a test ties the two.
13. **A figure never stands without its basis in the same deck** (D460, `planTaxPlace`): with Cost and Tax Impact in the deck the
    basis is there; with that slide left out the footnote of Portfolio Actions carries the figure, what it excludes, the basis in
    short (other income taken as nil for the surcharge, the exemption taken as unused or as entered, lots bought before 1 Feb 2018,
    an estimate and not tax advice) and the exit load; if those sentences have no room in the two lines of the footnote, or would
    push out the sentence that the actionables are the adviser's inputs, the figure is not printed and the adviser is told to tick
    the slide. Rebalance and Why then says nothing of an estimate.
14. **No paragraph of the slide's text is ever left off** (`renderC39`). The text stands under the table while every paragraph has
    room there: the table keeps room for it measured at 12 pt, then at 11, 10 and 9 pt (the least type of a dense table), and the
    first of these that holds every paragraph under the whole table is taken, so that a smaller type comes before a second slide.
    Where the text has no room under the table even at 9 pt, the table keeps its slide whole and the text follows on a slide of its
    own (at 14 pt down to 9; on more than one only if it must), titled "(1/2)" and "(2/2)". The table is never split for the sake
    of the text. "Not included" is the first paragraph, so that what the figure leaves out is the last thing a layout could cost.
    The renderer counts the paragraphs it has drawn and makes no deck if one is missing. On synthetic families with the text at its
    longest (four things left out, a lot bought before 1 Feb 2018, both reasons of a sale on value): 1 investor 12.5 pt and 2
    investors 12 pt under the table, 4 investors 10 pt and 8 investors 9 pt under the table, 12 and 16 investors two slides.

## Decided

The Moderator's decisions (D457, D459 and D460, 30 Dec 2026, under the owner's delegation of slide questions; for him to overturn):
rules 3, 5, 6, 8, 9, 13 and 14 above (14: the smaller type before a second slide, and "Not included" first); the figure led with is the tax with surcharge and cess, the tax before them beside it; the columns
of the table; no staged plan and no buy-back in this piece; the sentence of Rebalance and Why; no tax of a plan for a year the rule
table does not hold.

**Open, for the owner** (from the financial review; nothing here decides them):

- Which surcharge is led with: the band the plan's own gains reach (this piece), or the 15% cap, which is higher for any investor
  whose plan gains are under Rs 1 crore.
- The surcharge bands move into the owner's rule table (`data/owner/tax-rules.json`) at its next version, with his approval; until
  then they stand in `rules.ts` with their source. They rest on the tax reckoner for 2026-27 and were not checked against the
  Finance Act here.
- Whether the value of 31 Jan 2018 is to be applied to units bought before 1 Feb 2018: no data of the app holds those values.
- Marginal relief at a surcharge threshold (without it the figure is high just above Rs 50 lakh, Rs 1 crore).
- The unused basic exemption of a resident with no other income: not set against these gains, though other income is taken as nil
  for the surcharge.
- A fund acquired by a switch-in has its units in the portfolio file and no price in the transactions, so the units of each purchase
  are not known and it is worked on value, named, with that reason. Whether that is accepted under "always on number of units", or
  the purchase units are to come from another source (a registrar's statement, which the app does not hold).
- Units are taken to 0.001 for every holding. Whether a listed share, an ETF or a bond is to be worked in whole units. (Decided
  since, D487 with CR-0070: what trades on an exchange is sold in whole units, and the tax takes the plan's units: CR-0066, rule 17.)

The worker's choices, for the Moderator and the financial review to confirm:

- **The income that picks the band** is the gains after set-off and before the yearly exemption, the slab-rate gains among them (the
  exemption lowers the tax, not the income).
- **A gain outside the capped categories** (a crypto gain) with a band above the cap: the surcharge depends on the tax regime, which
  is not known here, so the figure is not given and the tax stands before surcharge and cess.
- **Gains are printed before losses**, with the losses set off in their own column, so that a row can be followed: gains, less the
  losses set off, less the exemption, less the gains left at the slab rate, is the amount taxed at the rates named in the text.
- **One unit, ₹ Lakh, named once in the table's heading.** A sentence gives an amount with its own unit ("₹10.21 L", "₹1.80 Cr").
- **The table adds up as printed:** where the investors' rounded figures miss their total, the total keeps its own figure and the
  miss is spread, one hundredth a row, over the rows nearest to rounding the other way; "Surcharge and cess" is the printed tax with
  them less the printed tax before them. No investor's figure stands more than a hundredth of a lakh from its own rounded figure
  ([CR-0066](CR-0066-plan-tax-screen-workbook.md), rule 11; at first the whole miss stood on the largest row, the rule of
  [CR-0055](CR-0055-cost-one-slide.md), which in a family of eight alike left one investor four hundredths from his own figure). A
  miss larger than rounding explains is never moved.
- **The object count** of the slide is ten: the six of every page (title band, rule, foot band, logo, title, footnote), two headings,
  the table and the text box. Where the text has a slide of its own, the first carries the table and its heading and the second
  the text and its heading, each with the six of every page.
- **In the picker** the catalogue's entry C-39 ("Tax impact of the plan") is shown as "Cost and tax impact". The catalogue file and
  the list of built slides that the current dashboard's bundle carries are not edited; the new dashboard's own list
  (`client-plan.ts`, `DRAWN_HERE`) says that it draws C-39.
- **The analyst leaves the slide out:** rule 13; Rebalance and Why says "under Portfolio Actions" in place of "on the slide Cost
  and Tax Impact" where the figure is printed there.
- **Where the basis has no room,** the client's footnote reads "Tax on the sales: not shown here."; the words "tick Cost and Tax
  Impact" go to the adviser in the message after the download, never onto a client's slide.
- **The move of a rounding miss** is refused when it is larger than rounding explains: more than half a hundredth an investor.

## The example worked by hand

The synthetic book of the tests (`tests/helpers/plan-tax-book.ts`; every name and amount invented), values as on 30 Sep 2026, tax
year 2026-27. No exemption is entered as used; the slab rate is 30%.

**One fund, lot by lot.** Investor One holds 3,20,000 units of a flexi cap fund worth ₹1,60,00,000 (₹50 a unit), bought in three lots:

| Lot | Units | Price | Cost | Value | Term on 30 Sep 2026 |
| --- | --- | --- | --- | --- | --- |
| 15 Jun 2021 | 2,00,000 | ₹20 | ₹40,00,000 | ₹1,00,00,000 | long |
| 20 Nov 2024 | 80,000 | ₹40 | ₹32,00,000 | ₹40,00,000 | long (over 12 months) |
| 10 Mar 2026 | 40,000 | ₹45 | ₹18,00,000 | ₹20,00,000 | short |

The plan sells 75% of it: ₹1,20,00,000, which at ₹50 a unit is **2,40,000 units**. Oldest first: the 2,00,000 units of the first
lot (2,00,000 x (₹50 less ₹20) = a gain of ₹60,00,000), then 40,000 of the 80,000 units of the second (40,000 x (₹50 less ₹40) = a
gain of ₹4,00,000). The third lot is not touched. Long-term gain ₹64,00,000; no short-term unit is sold.

Where an amount is not a whole number of thousandths of a unit, the units are rounded and the value sold follows them: ₹1,00,000.30
of a fund at ₹500 a unit is 200.0006 units, so 200.001 units are sold, worth ₹1,00,000.50.

**One investor's set-off and exemption.** Investor One also sells, whole:

- a small cap fund: 30,000 units bought on 12 Jan 2026 at ₹100, worth ₹90 a unit: 30,000 x (₹90 less ₹100) = a short-term loss of
  ₹3,00,000;
- a corporate bond fund: 2,00,000 units bought on 1 Aug 2024 at ₹10, worth ₹12.50 a unit: 2,00,000 x ₹2.50 = a gain of ₹5,00,000 at
  the slab rate.

The short-term loss goes first against the gain taxed highest, the slab-rate gain (30%): ₹2,00,000 of it is left, at the slab rate,
outside the tax figure. The long-term gain of ₹64,00,000 meets no loss. Less the exemption of ₹1,25,000: ₹62,75,000 at 12.5% is
**₹7,84,375**, the tax before surcharge and cess.

**The surcharge step.** The gains after set-off are ₹64,00,000 + ₹2,00,000 = ₹66,00,000: above ₹50 lakh and not above ₹1 crore,
so 10%, under the cap of 15%. Surcharge ₹78,437.50. Cess 4% of ₹8,62,812.50 = ₹34,512.50. **Tax with surcharge and cess: ₹8,97,325.**

**Investor Two** sells a mid cap fund whole, 50,000 units worth ₹55 a unit (40,000 units of 10 Feb 2022 at ₹25: 40,000 x ₹30 = a
long-term gain of ₹12,00,000; 10,000 units of 5 May 2026 at ₹50: 10,000 x ₹5 = a short-term gain of ₹50,000), a value fund of
20,000 units bought on 1 Sep 2023 at ₹40 and worth ₹30 a unit (a long-term loss of ₹2,00,000) and a focused fund of 10,000 units
worth ₹7,00,000 with no purchase on file (left out, named on the slide). Long-term ₹12,00,000 less ₹2,00,000 less ₹1,25,000 = ₹8,75,000 at 12.5% = ₹1,09,375; short-term ₹50,000 at 20% = ₹10,000;
tax ₹1,19,375. Gains ₹10,50,000: no surcharge. Cess ₹4,775. Total ₹1,24,150. The loss of Two meets no gain of One.

**The family:** tax ₹9,03,750; surcharge ₹78,437.50; cess ₹39,287.50; **₹10,21,475** with surcharge and cess, on ₹2,12,50,000 redeemed.

**As printed (₹ Lakh):**

| Investor | Value redeemed | Long-term gains | Short-term gains | Losses set off | Exemption applied | Gains at slab rate | Tax before | Surcharge and cess | Tax with |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| One | 172.00 | 64.00 | 5.00 | 3.00 | 1.25 | 2.00 | 7.84 | 1.13 | 8.97 |
| Two | 40.50 | 12.00 | 0.50 | 2.00 | 1.25 | - | 1.20 | 0.04 | 1.24 |
| Total | 212.50 | 76.00 | 5.50 | 5.00 | 2.50 | 2.00 | 9.04 | 1.17 | 10.21 |

Row One, followed: 64.00 + 5.00 less 3.00 less 1.25 less 2.00 is 62.75, at 12.5%. The two taxes before surcharge and cess round to
7.84 and 1.19, a hundredth short of their total 9.04 (9.0375): by the rule above one row takes it, the one that then stands nearest
to its own figures. That is Two: 1.20 for ₹1,19,375 and 0.04 of surcharge and cess for ₹4,775 (One would read 7.85 and 1.12 for
₹1,12,950, further off). The tests check the engine against the rupee figures above and the slide against this table.

**A second book** (`KINDS_BOOK`, one investor, all sold whole but a liquid fund), for what an estimate leaves out: a large cap fund
bought on 5 Jan 2017 for ₹5,00,000 and worth ₹9,00,000 (gain ₹4,00,000 on actual cost: bought before 1 Feb 2018); an ELSS of two lots
of ₹10,000, worth ₹15,000 each, the first free (gain ₹5,000) and the second still in its lock-in (in no figure); a fund worth
₹8,00,000 with no cost on file; a fund worth ₹70,000 with no purchase on file; a corporate bond fund of 1 Aug 2024 (gain ₹20,000 at
the slab rate). Long-term gains ₹4,05,000 less ₹1,25,000 = ₹2,80,000 at 12.5% = ₹35,000; no surcharge; cess ₹1,400; ₹36,400. Under
Portfolio Actions: "Estimated tax on the sales, on units, oldest first: ₹0.36 L with surcharge and cess, excluding 1 holding not assessed, 1 holding with no
cost on file, units in lock-in and gains at the slab rate. Exit load: not assessed."

## What is not done

- **The units on the slide:** the table is by investor, and the units of different funds do not add up; the units sold of each
  fund and of each lot belong to the workbook and the screen (CR-0066). **The plan itself in units** (the amount typed read back as
  units, the units carried by the plan's outcome) is another piece; until it lands the units of a sale come from its amount.
- **A staged plan** over two tax years (what to sell now and what after 31 March), and the units that turn long term month by month:
  the engine has no such step.
- **A harvest with a buy-back**, and the tax saved by it.
- **Gains already realised this tax year** and losses brought forward: the capital-gains statement is not wired to any screen.
- **Exit load**, securities transaction tax on the sales and stamp duty on the purchases: no reference data holds them, and the
  slide, whose title says "Cost", holds no cost line yet.
- **Said nowhere yet** (the financial review's smaller points): lots shared out between two holdings of one scheme where the file
  has no folio; holdings worked on cost alone because the file has no prices (each lot then has the holding's average gain, so the
  split by term is approximate); "investor" is the client name of the portfolio file, not a PAN.
- **A named investor's printed figure** could stand a few hundredths of a lakh from its own rounding in a large family; it is held
  to one hundredth since [CR-0066](CR-0066-plan-tax-screen-workbook.md) (rule 11).
- **Marginal relief** at a surcharge threshold; an investor who is not a resident individual.
- **A table by fund** on the slide, and the lots sold in the workbook: the engine returns them (`PlanTax.sales`); nothing prints them yet.
- **The Review Snapshot's next steps** do not name the figure yet: the view-model exports it (`PlanTaxVM.headline`) for the piece that
  joins this one with the Snapshot. Its sentence "Carry out the plan in steps, with tax and exit load in view" and the Observations'
  advice to take "tax and exit load into account" are advice, not a statement that the tax is not assessed: they stay.
- **The screen** (sections 6 and 7) and the workbook show nothing of the plan's tax; neither says that it is not assessed.

## Tests

- `tests/unit/engine/plan-units.test.ts`: the value of a unit, the units of an amount (to 0.001, never more than held, the whole holding
  every unit on file), the amount of a number of units, on round and on awkward figures; no figure where the file gives no units.
- `tests/unit/tax/plan-tax.test.ts`: a number of units taken from the oldest lots first (whole, part, no cost; a holding kept in
  rupees by value), the two reasons a holding is worked on value (a third synthetic book, by hand: each alone, both together, beside
  a holding on units and without one, with the slide and without it), the proof that the units move no figure further than the value of a thousandth of a unit a sale, the surcharge bands at each threshold and outside
  their years, the category of each gain pool, the example above figure by figure for both investors and the family, the exemption
  entered as used, a slab rate entered that changes the order of set-off, gains above Rs 1 crore held at the cap, no file, no sale,
  no lots, one investor alone, a loss with no gain to meet (no empty list of rates, "nil"); the second book: the figure by hand, the
  one list of what is left out read by both sentences, lots bought before 1 Feb 2018; the placing of the figure with and without
  the slide and with no room for its basis; the years the rule table holds, and a valuation date of 30 Apr 2027 (no figure).
- `tests/exports/pptx/c39-text-room.test.ts`: the text at its longest beside families of 1, 2, 4, 8, 12 and 16 invented investors,
  through the real store and deck: every paragraph of the view-model is on the slide, once and in its order, "Not included" first;
  the table whole on the first slide and above the text; the lines of the text, measured in the test, inside their box; never under
  9 pt; where the text stands for each family (under the table, or on its own slide); the same for the other books of the piece.
- `tests/exports/pptx/c39-plan-tax.test.ts`: through the real store and deck: the slide's place and default, every cell against the
  table above, the footing as printed, one native table and one text box inside the content area, the words (no long dash, no file
  or screen name), Portfolio Actions' footnote with a figure, without the file and with nothing sold; and D459: no sentence of a deck
  with a figure says that the tax is not assessed, with the slide and with the slide left out; D460: every deck that prints the
  figure prints its basis, on the slide or in the same footnote; the second book's row, footnote and sentences; a plan that sells
  only at a loss.
- `tests/unit/w280-weighted-analytics.test.ts`: the four forms of the last sentence of Rebalance and Why.
- `tests/exports/pptx/deck-frame.test.ts`: the order of the rebalancing section and the list of toggles.
