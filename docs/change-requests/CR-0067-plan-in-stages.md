# CR-0067: the sales of a plan in stages, and what the dates do to the tax (new dashboard's deck)

- **Asked:** the owner, 29 Dec 2026: the taxation impact is missing from the review (his point 6; [CR-0063](CR-0063-deck-tax-impact.md)
  gives the tax if everything is sold on the review's date). The slide's columns are his brief's, `docs/new-build/00-owner-brief.md`,
  phase 9, slide 9: "redemption in units with INR amount; instrument, units, reference NAV/price, estimated value, timing, rationale;
  borders highlighting differences; remove the 'Reinvest into' column but keep the underlying calculation".
- **Status:** in review (W-294, branch `feat/plan-staged-sales`, 30 Dec 2026). **A calculation on the deck:** it is merged only with the
  financial review's GO and the owner's own yes.
- **Scope:** the new dashboard's deck: one new file of the tax engine, one view-model, one slide, its row in the slide picker, one field of
  the deck's input, one pointer in Rebalance and Why. The current dashboard and its bundle, the Review Only deck and the workbook stay as
  they are.
- **Rests on** CR-0063's tax of the plan, worked on the **number of units** sold (the owner, 30 Dec 2026), and its unit module
  (`app/src/engine/plan-units.ts`), the only place that turns an amount into units; and on CR-0070, the plan in units, which gives each
  sale its units and its "When to sell".

## What changes

| Where | Was | Now |
| --- | --- | --- |
| Rebalancing section, straight after Cost and Tax Impact | no slide | **What to Sell, and When** (C-32), one slide, in every With Rebalancing deck in which the plan's tax has a figure. On by default; the picker can leave it out |
| the slide's table | - | "UNITS TO SELL ON EACH DATE, BY FUND (VALUE, GAIN AND TAX IN ₹ LAKH)": instrument, NAV, units and value on each date, units and value on all dates, gain, the tax of each financial year, rationale. A line for each investor of a family over his sales, and a total. A gold outline marks the columns of each date (Q-37) |
| the slide's text | - | "WHAT THE DATES CHANGE": the tax if everything is sold now, the tax on the dates, and the difference in rupees and as a share of the money that waits; what is not in the tax; how the dates are set. Where everything is sold now: "THE TAX OF SELLING NOW", the tax and why nothing waits. In a deck without Cost and Tax Impact also how the tax is worked |
| the slide's footnote | - | what the NAV is and its date ("NAV or price", also over the column, where a sale is no mutual fund), "confirm the dealing day", what is assumed for the year whose rules are not confirmed, how the tax is shared over the funds, the exit load |
| Rebalance and Why, in a deck where this slide alone gives the tax (Cost and Tax Impact left out, and no room for its basis under Portfolio Actions) | "The tax and the exit load of each sale are not assessed here ..." | "The tax on the sales is estimated on the slide with the date of each sale; the exit load is not assessed ..." (D459: no slide says "not assessed" beside one that gives the tax; the slide is named by what it shows, for the commentary refuses the word "sell" of its title) |
| the slide picker, C-32 | an analyst's tick, "not built" | on by default; without a figure the reason, as for Cost and Tax Impact (load the transactions file, for one) |

"When to sell" in a sale's row on the Rebalancing screen (CR-0070) sets the date of that sale on the slide; it moves no other figure of the
plan. "Reinvest into" is not on the slide (the brief); where the money goes stays on Portfolio Actions, and the plan keeps the calculation.

## The rules

Engine: `app/src/engine/tax/plan-stages.ts` (`planStages`). It holds no second tax engine and no second first-in, first-out: it splits the
lots that the plan's tax took (`plan-tax.ts`) over the dates, and runs the plan's tax once for each financial year.

1. **At most three dates**, and only those a unit needs:
   - **now**, the review's date;
   - **about 25 March 2027**, the last dealing day on or before 26 March, a few days before the financial year ends, so that the sale falls
     in it. Week-ends and Good Friday are worked out by rule (26 March 2027 is Good Friday). No other holiday is known to the app, so the
     slide says "about" and "confirm the dealing day";
   - **from the first dealing day of the next financial year on which every unit still to be sold is long term**.
2. **Each unit goes on the first of these dates on which it is long term, the oldest units first.** Long term is the tax engine's own rule
   (`lots.ts`): after the anniversary, by the class's holding period.
3. **A sale at a loss does not wait.** Units that would wait but together stand at no gain do not wait either: they go with the units before
   them, or now.
4. **Units that no date makes long term** (a debt fund bought from 1 Apr 2023; a purchase too recent) gain nothing by waiting: they go now,
   or with the units before them.
5. **The adviser's date stands above rules 2 to 4.** The choice "When to sell" in a sale's row of the plan: "As soon as long term" is rules 2
   to 4 and what every new row has; "Now" is all of it now; "In March, once long term" is nothing before the March date, and units still short
   term then wait for the next financial year, which the row says; "Next financial year" is all of it then. The app does not say which fund to
   sell first.
6. **A stage is a number of units**, to 0.001. The units of a sale are the plan's own; its lots say which of them go when. Every stage but the
   last is rounded down, so that no part of a unit is sold before its date. The value on a date is its units at the review's value of one unit;
   the gain of a lot is its units times the value of one unit less its cost of one unit. Where a purchase has no price on file the lots are kept
   in rupees: each date then sells the units its share of the value stands for. A holding with no units on file is worked on value alone. The
   row says either.
7. **The tax** is worked for each investor and each financial year apart, with the engine's own set-off, exemption, surcharge and cess
   (CR-0063). The surcharge band of a year is read on that year's own gains.
8. **The next financial year**: by its own rules, with its own exemption, once the rule table holds it. Until then the rates of the
   review's year are used and no exemption is assumed; the column's head says "at today's rates" and the footnote that its rules are not
   confirmed. Where the review's own year is not confirmed there is no tax figure and no slide.
9. **The tax of one fund** is its share of its investor's tax, by the gains that are taxed. A fund at a loss bears none ("Nil"); a gain at
   the slab rate has no figure ("Slab rate"), as on Cost and Tax Impact.
10. **Units inside a lock-in on the review's date** cannot be sold now, so they are in neither of the two figures; their value stands in
    the row.
11. **Both ways sell the same units at the same value.** The slide says that later amounts move with the market. Where the stages cost
    more than selling everything now, it says so. Where a loss of this year finds no gain in it and the next year has a taxed gain, it
    says that the loss is not carried over in these figures.
12. **The table adds up as printed** (the rule of [CR-0055](CR-0055-cost-one-slide.md)): a total keeps its own figure, and what rounding
    leaves over stands on the largest line under it, down every column and across every row.

## Decided

The Moderator's decisions (D465, D470, D471, D483, 30 Dec 2026, under the owner's delegation of slide questions; for him to overturn): rules 1
to 5 and 8 to 10 above; the columns of the brief, with the rationale short and without "Reinvest into"; the slide's place; units to three
decimals.

The worker's choices, for the Moderator and the financial review to confirm:

- **One late lot moves the later date for every fund** (rule 1: the day on which every unit still to be sold is long term). The adviser can
  set that sale to "Now".
- **A "March" date that is over** is read as no date.
- **A sale whose purchase lots are not on file** keeps its units and value, on the date the adviser sets, else now, with no gain and no tax. One
  with a lot that has no cost goes by the rules, with no gain and no tax. The row says why ("purchases not on file", "no cost on file").
- **The slide is drawn also where every unit is sold now:** the brief's slide shows units, NAV and rationale whatever the dates; it then has
  one block of units and one sentence that waiting gains nothing.
- **The difference is given beside what waits for it**, as a share of the value sold on the later dates. The slide gives no advice.
- **Room:** where a plan has many sales, first the note on how the dates are set gives way, then the funds' names lose "Regular Plan" and
  "Growth" where they stay apart, then the rationale keeps to the reason for the timing. Units and values never give way. Past that the
  table runs over a further page.

## The example worked by hand

The synthetic book of the tests (`tests/helpers/plan-stages-book.ts`; every name, unit and amount invented), values as on 30 Sep 2026. Every
fund below is sold whole. No exemption is entered as used; the slab rate is 30%.

**The dates.** 26 March 2027 is Good Friday, so 25 March 2027. The last units bought (5 May 2026) are long term from 6 May 2027, a Thursday.

**One fund, lot by lot.** Investor One holds 2,70,000 units of a flexi cap fund at ₹50 a unit:

| Lot | Units | Price | Long term from | Sold | Value | Gain |
| --- | --- | --- | --- | --- | --- | --- |
| 15 Jun 2021 | 2,00,000 | ₹20 | 16 Jun 2022 | now | ₹1,00,00,000 | ₹60,00,000 |
| 10 Mar 2026 | 40,000 | ₹45 | 11 Mar 2027 | about 25 Mar 2027 | ₹20,00,000 | ₹2,00,000 |
| 5 May 2026 | 30,000 | ₹48 | 6 May 2027 | from 6 May 2027 | ₹15,00,000 | ₹60,000 |

**The same fund alone, with each choice of "When to sell".** Everything now: (60,00,000 - 1,25,000) x 12.5% + 2,60,000 x 20% = ₹7,86,375;
surcharge 10% (gains of ₹62,60,000) and cess 4%: ₹8,99,613.

| When to sell | Now | About 25 Mar 2027 | From 6 May 2027 | Tax 2026-27 | Tax 2027-28 | Together |
| --- | --- | --- | --- | --- | --- | --- |
| As soon as long term | 2,00,000 | 40,000 | 30,000 | 60,75,000 x 12.5%, surcharge and cess: ₹8,68,725 | 60,000 x 12.5% and cess: ₹7,800 | ₹8,76,525 |
| Now | 2,70,000 | - | - | ₹8,99,613 | - | ₹8,99,613 |
| In March, once long term | - | 2,40,000 | 30,000 | ₹8,68,725 | ₹7,800 | ₹8,76,525 |
| Next financial year | - | - | 2,70,000 | - | 62,60,000 x 12.5%, surcharge and cess: ₹8,95,180 | ₹8,95,180 |

**What else One sells, all of it now:** a small cap fund, 15,000 units at ₹100 (10,000 of 3 Feb 2025 at ₹80, long term, gain ₹2,00,000; 5,000 of
20 Jul 2026 at ₹101, a loss of ₹5,000, so they do not wait); a corporate bond fund of 1 Aug 2024, gain ₹2,50,000 at the slab rate, which no
date makes long term; a value fund of 12 Jan 2026 at a loss of ₹1,00,000, which does not wait though it would be long term by March.

**One, everything now.** Long-term gains ₹62,00,000; short-term gains ₹2,00,000 + ₹60,000 = ₹2,60,000; the bond fund's ₹2,50,000. The losses
of ₹1,05,000 go first against the gain taxed highest, the bond fund's. (62,00,000 - 1,25,000) x 12.5% = ₹7,59,375; 2,60,000 x 20% = ₹52,000;
together ₹8,11,375. The gains after the losses are ₹66,05,000, above ₹50 lakh: surcharge 10%, ₹81,137.50. Cess 4%: ₹35,700.50.
**₹9,28,213.**

**One, in stages.** 2026-27: long-term gains ₹60,00,000 + ₹2,00,000 + ₹2,00,000 = ₹64,00,000: (64,00,000 - 1,25,000) x 12.5% = ₹7,84,375;
surcharge ₹78,437.50; cess ₹34,512.50: **₹8,97,325**. 2027-28, at the rates of 2026-27 and with no exemption: 60,000 x 12.5% = ₹7,500, no
surcharge, cess ₹300: **₹7,800**. Together **₹9,05,125**, ₹23,088 less.

**Investor Two** sells a mid cap fund (40,000 units of 10 Feb 2022 at ₹25 and 10,000 of 5 May 2026 at ₹50, at ₹55 a unit), 5,000 units of a tax
saver fund of 14 Mar 2022 (₹60, at ₹90; 4,000 more units, ₹3,60,000, are inside their lock-in) and a focused fund worth ₹7,00,000 with no
purchase on file. Now: (13,50,000 - 1,25,000) x 12.5% + 50,000 x 20% = ₹1,63,125, cess ₹6,525: **₹1,69,650**. In stages: ₹1,53,125 and cess,
**₹1,59,250**, then 50,000 x 12.5% and cess, **₹6,500**: together ₹1,65,750, ₹3,900 less.

**The family:** ₹10,97,863 now, ₹10,70,875 in stages (₹10,56,575 for 2026-27 and ₹14,300 for 2027-28): ₹26,988 less. The value that waits is
₹20,00,000 + ₹20,50,000 = ₹40,50,000.

**The tax of a fund:** One's ₹8,97,325 of 2026-27 over long-term gains of ₹62,00,000 (flexi cap) and ₹2,00,000 (small cap): ₹8,69,284 and
₹28,041. The ₹7,800 of 2027-28 is the flexi cap fund's alone.

**As printed (₹ Lakh, the units beside each value left out here):**

| | Now, 30 Sep 2026 | About 25 Mar 2027 | From 6 May 2027 | All dates | Gain | Tax 2026-27 | Tax 2027-28, at today's rates |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Investor One | 136.50 | 20.00 | 15.00 | 171.50 | 66.05 | 8.98 | 0.07 |
| Flexi cap | 100.00 | 20.00 | 15.00 | 135.00 | 62.60 | 8.70 | 0.07 |
| Small cap | 15.00 | - | - | 15.00 | 1.95 | 0.28 | - |
| Corporate bond | 12.50 | - | - | 12.50 | 2.50 | Slab rate | - |
| Value | 9.00 | - | - | 9.00 | -1.00 | Nil | - |
| Investor Two | 33.50 | - | 5.50 | 39.00 | 14.00 | 1.59 | 0.07 |
| Mid cap | 22.00 | - | 5.50 | 27.50 | 12.50 | 1.41 | 0.07 |
| Tax saver | 4.50 | - | - | 4.50 | 1.50 | 0.18 | - |
| Focused | 7.00 | - | - | 7.00 | NA | NA | - |
| Total | 170.00 | 20.00 | 20.50 | 210.50 | 80.05 | 10.57 | 0.14 |

By rule 12: the investors' 8.97 and 1.59 are a hundredth short of 10.57, which stands on the larger, 8.98, and in it on the flexi cap fund;
0.08 and 0.07 are a hundredth over 0.14.

**Stages that cost more.** An investor sells a value fund at a short-term loss of ₹5,00,000 and a flexi cap fund with a gain of ₹4,00,000 whose
units are long term only from 6 May 2027. Now the loss takes the whole gain: no tax. In stages the loss finds no gain in 2026-27, and 4,00,000 x
12.5% with cess is ₹52,000 in 2027-28. The slide says "₹0.52 L more than selling everything now" and that the loss is not carried over here. With
the loss long term it takes no short-term gain: ₹83,200 now, ₹52,000 in stages.

## The lines for Cost and Tax Impact

`stageCompare` (`views/plan-stages-vm.ts`) gives "All now" beside "In stages" and the difference: value sold in each year, long-term gains,
short-term gains, tax of each year, tax with surcharge and cess. The slide C-39 does not print them yet (its own piece).

## What is not done

- **The column "In stages" on Cost and Tax Impact.**
- **A loss booked and bought back** (tax-loss harvesting); **stamp duty**; **gains already booked this year** (the capital gains report is a
  piece of its own); **a loss carried from one year into the next**.
- **Exit load:** no reference data holds it: "not assessed", said once.
- **Holidays other than Good Friday.**
- **The transition plan by tax cost and timing (C-33)**, with thresholds an analyst sets.
- **The workbook and the screen** show nothing of the stages.

## Tests

- `tests/unit/tax/plan-stages.test.ts`: the March date from 2026 to 2030; the first long-term day of every tax class against `lots.ts`; the
  example above, units, values, gains and tax; units at a loss, units no date helps, units long term between March and the year's end, a date on
  a week-end; the adviser's three choices; units to 0.001; the plan's own units; part of a holding; a purchase without a price; no units on
  file; lots not known; a next year the rule table holds; a review year it does not hold.
- `tests/unit/views/plan-stages-vm.test.ts`: every row and column adding up as printed, the words of each paragraph and of the footnote,
  stages that cost more, one date, one investor, one sale, twenty sales, each of the four choices of "When to sell" set on the plan through
  the store, sales with no gain on file, a purchase without a price, the lines for Cost and Tax Impact, why there is no slide.
- `tests/exports/pptx/c32-redemption.test.ts`: through the real store and deck: the slide's place, the brief's columns, every cell against the
  table above, the rationale beside Portfolio Actions', the gold outline of each date, one native table and one text box inside the content
  area, twenty sales on one page at 9 pt or more, sixty over several, no slide without the transactions file.
  The page is held together on every deck: each row as high as its longest cell also as LibreOffice reads a head over two rows, the table above the
  text, the text inside its box. A deck in which this slide alone gives the tax: its basis is on it, and Rebalance and Why points to it.
- `tests/exports/pptx/deck-frame.test.ts`: the order of the rebalancing section and the list of toggles.
