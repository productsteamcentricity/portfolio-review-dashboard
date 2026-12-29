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
| Rebalancing section, straight after Portfolio Actions | no slide | **Cost and Tax Impact** (C-39), one slide, in every With Rebalancing deck whose plan sells a holding with purchase lots on file. On by default; the picker can leave it out |
| the slide's table | - | "TAX ON THE SALES OF THE PLAN, BY INVESTOR (₹ LAKH)": a row an investor and a total: value redeemed, long-term gains, short-term gains, losses set off, exemption applied, gains at slab rate (not in the tax), tax before surcharge and cess, surcharge and cess, tax with surcharge and cess. One investor alone: his row, no total |
| the slide's text | - | "HOW THE ESTIMATE IS MADE AND WHAT IT LEAVES OUT": how it is worked (oldest units first, the date of the values, the rates met, the exemption and how much of it is taken as used, set-off per investor); surcharge and cess; gains at the slab rate and the slab rate the set-off was ordered with; holdings not included, by name with their sale value and the reason; what else is outside the estimate |
| the slide's footnote | - | "Estimates at the values of (date), on purchase lots rebuilt from the transactions on file. Planning estimates, not tax advice." |
| Portfolio Actions, the footnote, with a figure | "Tax and exit load: not assessed." | "Estimated tax on the sales: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate. Exit load: not assessed." (the amounts of the example below) |
| Portfolio Actions, without the transactions file | "Tax and exit load: not assessed." | "Tax on the sales: not assessed, as the transactions file is not loaded. Exit load: not assessed." |
| Portfolio Actions, a plan that sells nothing | "Tax and exit load: not assessed." | "No holding is sold, so no tax or exit load arises." |
| Rebalance and Why (C-55), last sentence, in a deck with a figure | "The tax and the exit load of each sale are not assessed here and are to be confirmed before an order is placed." | "The tax on the sales is estimated on the slide Cost and Tax Impact; the exit load is not assessed and is to be confirmed before an order is placed." Where the estimate leaves some sales out: "The tax is estimated for the sales that could be assessed, on the slide Cost and Tax Impact; ...". Where the analyst left the slide out: "... under Portfolio Actions; ...". Without a figure: the sentence as it was |
| the slide picker, C-39 without a figure | "not built" | the reason, for the analyst: "Load the transactions file in section 1 (Uploads and inputs) to work out the tax of the plan"; or that the review has no date, that no holding sold has purchase lots on file, or that the plan sells nothing |

Where the input is missing there is no slide and no estimate: one line under Portfolio Actions says what is missing, and the picker
says what to load. A deck that gives the tax says on no slide that the tax is not assessed (the Moderator's decision D459): a test
reads every sentence of the deck for it.

## The rules

Engine: `app/src/engine/tax/plan-tax.ts` (`planTax`). It adds one step, the part-sale, and then runs the tax engine's own roll-up
(`holdings-rollup.ts`) and set-off (`harvest.ts`) on the lots sold. No rate is typed in it or in the slide.

1. **What is sold.** For each holding the plan reduces: the amount taken out, as the plan's outcome holds it. The lots are the open
   lots of section 7 (`lots.ts`), at the values of the review's tax date (the valuation date of the portfolio file, else the as-on date).
2. **Oldest units first.** A sale takes the holding's lots by purchase date, the oldest first; the last lot it reaches is sold in part,
   by value, its cost and units in the same part. A holding sold whole gives every lot whole. Each lot keeps the term the engine gave
   it (long, short, locked) and its tax class.
3. **Per investor.** The set-off and the exemption run for each investor (PAN) alone, never across the family. A family's row is the
   investors added up.
4. **Set-off, exemption and rates** are the tax engine's (`harvest.ts`, the rule table of `rules.ts`): long-term losses against
   long-term gains only, short-term losses against any gain, the loss first against the gain taxed highest; the yearly exemption on
   long-term equity gains, less the amount section 7 holds as used already (nil unless the analyst entered one: the slide says which);
   the rate of each class and term as on the tax date. For the order of set-off the slab rate is section 7's (30% unless the analyst
   entered another: the slide says which).
5. **Gains at the slab rate** (a debt fund bought from 1 Apr 2023, for one) have no tax figure: they are shown in their own column,
   "not in the tax", and the text says so. They are never counted as nil without a word.
6. **Surcharge.** Other income is not known and is counted as nil. The surcharge is the rate of the band that the investor's gains of
   the plan, after set-off and before the exemption, reach on their own, and never above the cap on capital gains (15%). The bands are
   in `rules.ts` (`SURCHARGE_BANDS`, `surchargeBandFor`): nil up to Rs 50 lakh, 10% above Rs 50 lakh, 15% above Rs 1 crore, 25% above
   Rs 2 crore, 37% above Rs 5 crore, for FY 2023-24 to FY 2026-27. **Source, for the financial review:** the surcharge table of the
   design, `docs/new-build/capital-gains-upload.md` section 10.7, rows "FY 2023-24 to FY 2025-26" and "FY 2026-27 (tax year, 2025
   Act)", which name their own sources (the budget memoranda; the tax reckoner for the tax year 2026-27, sheet "Tax Slabs &
   Surcharge"). The cap and its categories are the rule table's (`surchargeCapFor`), as before. Marginal relief at a threshold is not
   applied (the design says the app does not apply it); the slide says so. A year with no row has no surcharge figure, and the tax
   then stands "before surcharge and cess".
7. **Cess** is the rule table's rate for the year (4%), on tax plus surcharge.
8. **What is left out, and said:** a holding whose units the transactions on file do not account for, one with no tax class, a
   portfolio service, an alternative fund: each is counted, named with its sale value and the reason, and is in no gain and no tax.
   Units still in their lock-in, and a holding whose cost is not on file, are said the same way.
9. **Exit load** is in no reference data of the app: "not assessed", said once on the slide and once under Portfolio Actions.
10. **Not known is not nil:** a figure the engine cannot give prints "NA"; an amount of nothing prints "-"; a tax of nothing "Nil".

## Decided

The Moderator's decisions (D457 and D459, 30 Dec 2026, under the owner's delegation of slide questions; for him to overturn): rules
3, 5, 6, 8 and 9 above; the figure led with is the tax with surcharge and cess, the tax before them beside it; the columns of the
table; no staged plan and no buy-back in this piece; the sentence of Rebalance and Why.

The worker's choices, for the Moderator and the financial review to confirm:

- **The income that picks the band** is the gains after set-off and before the yearly exemption, the slab-rate gains among them (the
  exemption lowers the tax, not the income).
- **A gain outside the capped categories** (a crypto gain) with a band above the cap: the surcharge depends on the tax regime, which
  is not known here, so the figure is not given and the tax stands before surcharge and cess.
- **Gains are printed before losses**, with the losses set off in their own column, so that a row can be followed: gains, less the
  losses set off, less the exemption, less the gains left at the slab rate, is the amount taxed at the rates named in the text.
- **One unit, ₹ Lakh, named once in the table's heading.** A sentence gives an amount with its own unit ("₹10.21 L", "₹1.80 Cr").
- **The table adds up as printed** (the rule of [CR-0055](CR-0055-cost-one-slide.md)): where the investors' rounded figures miss
  their total by a hundredth or two, the miss stands on the largest of them and the total keeps its own figure; "Surcharge and cess"
  is the printed tax with them less the printed tax before them. The miss is rounding alone: at most half a hundredth of a lakh
  (₹500) for each investor of the family, so the largest row of a family of eight can stand a few hundredths from its own rounded
  figure. A miss larger than rounding explains is never moved.
- **The object count** of the slide is ten: the six of every page (title band, rule, foot band, logo, title, footnote), two headings,
  the table and the text box.
- **In the picker** the catalogue's entry C-39 ("Tax impact of the plan") is shown as "Cost and tax impact". The catalogue file and
  the list of built slides that the current dashboard's bundle carries are not edited; the new dashboard's own list
  (`client-plan.ts`, `DRAWN_HERE`) says that it draws C-39.
- **The analyst leaves the slide out:** the figure stays under Portfolio Actions, and Rebalance and Why says "under Portfolio
  Actions" in place of "on the slide Cost and Tax Impact".

## The example worked by hand

The synthetic book of the tests (`tests/helpers/plan-tax-book.ts`; every name and amount invented), values as on 30 Sep 2026, tax
year 2026-27. No exemption is entered as used; the slab rate is 30%.

**One fund, lot by lot.** Investor One holds 3,20,000 units of a flexi cap fund worth ₹1,60,00,000 (₹50 a unit), bought in three lots:

| Lot | Units | Price | Cost | Value | Term on 30 Sep 2026 |
| --- | --- | --- | --- | --- | --- |
| 15 Jun 2021 | 2,00,000 | ₹20 | ₹40,00,000 | ₹1,00,00,000 | long |
| 20 Nov 2024 | 80,000 | ₹40 | ₹32,00,000 | ₹40,00,000 | long (over 12 months) |
| 10 Mar 2026 | 40,000 | ₹45 | ₹18,00,000 | ₹20,00,000 | short |

The plan sells 75% of it: ₹1,20,00,000. Oldest first: the first lot whole (₹1,00,00,000, gain ₹60,00,000), then ₹20,00,000 of the
second, which is half of it (40,000 units, cost ₹16,00,000, gain ₹4,00,000). The third lot is not touched. Long-term gain
₹64,00,000; no short-term unit is sold.

**One investor's set-off and exemption.** Investor One also sells, whole:

- a small cap fund bought on 12 Jan 2026 for ₹30,00,000, worth ₹27,00,000: a short-term loss of ₹3,00,000;
- a corporate bond fund bought on 1 Aug 2024 for ₹20,00,000, worth ₹25,00,000: a gain of ₹5,00,000 at the slab rate.

The short-term loss goes first against the gain taxed highest, the slab-rate gain (30%): ₹2,00,000 of it is left, at the slab rate,
outside the tax figure. The long-term gain of ₹64,00,000 meets no loss. Less the exemption of ₹1,25,000: ₹62,75,000 at 12.5% is
**₹7,84,375**, the tax before surcharge and cess.

**The surcharge step.** The gains after set-off are ₹64,00,000 + ₹2,00,000 = ₹66,00,000: above ₹50 lakh and not above ₹1 crore,
so 10%, under the cap of 15%. Surcharge ₹78,437.50. Cess 4% of ₹8,62,812.50 = ₹34,512.50. **Tax with surcharge and cess: ₹8,97,325.**

**Investor Two** sells a mid cap fund whole (40,000 units of 10 Feb 2022 at ₹25, worth ₹22,00,000: long-term gain ₹12,00,000;
10,000 units of 5 May 2026 at ₹50, worth ₹5,50,000: short-term gain ₹50,000), a value fund bought on 1 Sep 2023 for ₹8,00,000 and
worth ₹6,00,000 (long-term loss ₹2,00,000) and a focused fund worth ₹7,00,000 with no purchase on file (left out, named on the
slide). Long-term ₹12,00,000 less ₹2,00,000 less ₹1,25,000 = ₹8,75,000 at 12.5% = ₹1,09,375; short-term ₹50,000 at 20% = ₹10,000;
tax ₹1,19,375. Gains ₹10,50,000: no surcharge. Cess ₹4,775. Total ₹1,24,150. The loss of Two meets no gain of One.

**The family:** tax ₹9,03,750; surcharge ₹78,437.50; cess ₹39,287.50; **₹10,21,475** with surcharge and cess, on ₹2,12,50,000 redeemed.

**As printed (₹ Lakh):**

| Investor | Value redeemed | Long-term gains | Short-term gains | Losses set off | Exemption applied | Gains at slab rate | Tax before | Surcharge and cess | Tax with |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| One | 172.00 | 64.00 | 5.00 | 3.00 | 1.25 | 2.00 | 7.85 | 1.12 | 8.97 |
| Two | 40.50 | 12.00 | 0.50 | 2.00 | 1.25 | - | 1.19 | 0.05 | 1.24 |
| Total | 212.50 | 76.00 | 5.50 | 5.00 | 2.50 | 2.00 | 9.04 | 1.17 | 10.21 |

Row One, followed: 64.00 + 5.00 less 3.00 less 1.25 less 2.00 is 62.75, at 12.5%. The two taxes before surcharge and cess round to
7.84 and 1.19, a hundredth short of their total 9.04 (9.0375): by the rule above it stands on the larger, 7.85. The tests check the
engine against the rupee figures above and the slide against this table.

## What is not done

- **A staged plan** over two tax years (what to sell now and what after 31 March), and the units that turn long term month by month:
  the engine has no such step.
- **A harvest with a buy-back**, and the tax saved by it.
- **Gains already realised this tax year** and losses brought forward: the capital-gains statement is not wired to any screen.
- **Exit load** and stamp duty: no reference data holds them.
- **Marginal relief** at a surcharge threshold; an investor who is not a resident individual.
- **A table by fund** on the slide, and the lots sold in the workbook: the engine returns them (`PlanTax.sales`); nothing prints them yet.
- **The Review Snapshot's next steps** do not name the figure yet: the view-model exports it (`PlanTaxVM.headline`) for the piece that
  joins this one with the Snapshot. Its sentence "Carry out the plan in steps, with tax and exit load in view" and the Observations'
  advice to take "tax and exit load into account" are advice, not a statement that the tax is not assessed: they stay.
- **The screen** (sections 6 and 7) and the workbook show nothing of the plan's tax; neither says that it is not assessed.

## Tests

- `tests/unit/tax/plan-tax.test.ts`: the oldest lots first (whole, part, no cost), the surcharge bands at each threshold and outside
  their years, the category of each gain pool, the example above figure by figure for both investors and the family, the exemption
  entered as used, a slab rate entered that changes the order of set-off, gains above Rs 1 crore held at the cap, no file, no sale,
  no lots, one investor alone, a loss carried.
- `tests/exports/pptx/c39-plan-tax.test.ts`: through the real store and deck: the slide's place and default, every cell against the
  table above, the footing as printed, one native table and one text box inside the content area, the words (no long dash, no file
  or screen name), Portfolio Actions' footnote with a figure, without the file and with nothing sold; and D459: no sentence of a deck
  with a figure says that the tax is not assessed, with the slide and with the slide left out.
- `tests/unit/w280-weighted-analytics.test.ts`: the four forms of the last sentence of Rebalance and Why.
- `tests/exports/pptx/deck-frame.test.ts`: the order of the rebalancing section and the list of toggles.
