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
| Rebalancing section, straight after Cost and Tax Impact | no slide | **What to Sell, and When** (C-32), one slide, in every With Rebalancing deck in which the plan's tax has a figure and a sale has a later date. The picker can leave it out, and add it where no sale has a later date (D508) |
| the slide's table | - | "UNITS TO SELL ON EACH DATE, BY FUND (VALUE, GAIN AND TAX IN ₹ LAKH)": instrument, NAV, units and value on each date, units and value on all dates, gain, the tax of each financial year, rationale. A line for each investor of a family over his sales, and a total. A gold outline marks the columns of each date (Q-37) |
| the slide's text | - | "WHAT THE DATES CHANGE": the tax if everything is sold now, the tax on the dates, and the difference in rupees and as a share of the money that waits; in rupees, the part of the difference that is surcharge alone, with the words that it is not certain; the gains at the slab rate, which have no tax figure and are in neither total; what else is not in the tax; how the dates are set. Where everything is sold now: "THE TAX OF SELLING NOW", the tax and why nothing waits. In a deck without Cost and Tax Impact also how the tax is worked |
| the slide's footnote | - | what the NAV is and its date ("NAV or price", also over the column, where a sale is no mutual fund), "confirm the dealing day", what is assumed for the year whose rules are not confirmed, how the tax is shared over the funds, the exit load |
| Rebalance and Why, in a deck where this slide alone gives the tax (Cost and Tax Impact left out, and no room for its basis under Portfolio Actions) | "The tax and the exit load of each sale are not assessed here ..." | "The tax on the sales is estimated on the slide with the date of each sale; the exit load is not assessed ..." (D459: no slide says "not assessed" beside one that gives the tax; the slide is named by what it shows, for the commentary refuses the word "sell" of its title) |
| the slide picker, C-32 | an analyst's tick, "not built" | on by default; not ticked where no sale has a later date, with the reason under it ("Every sale is set to now: the tax is on Cost and Tax Impact."); without a figure the reason, as for Cost and Tax Impact (load the transactions file, for one) |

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
6. **A stage is a number of units**: to 0.001, and whole units of what trades on an exchange (exchange-traded funds, shares, listed bonds,
   REITs and InvITs; D487, `unitStep` of `engine/plan-units.ts`). The units of a sale are the plan's own; its lots say which of them go when.
   Every stage but the last ends on such a step and the last takes the rest, so that the stages are the sale, unit for unit. **The unit a date
   falls inside** goes with the later stage, so that no part of a unit is sold before its date; where its younger part would wait for no gain
   it goes with the first. The value on a date is its units at the review's value of one unit; the gain of a lot is its units times the value of
   one unit less its cost of one unit. Where a purchase has no price on file the lots are kept in rupees: each date then sells the units its
   share of the value stands for, on the same steps. A holding with no units on file is worked on value alone. The row says either.
7. **The tax** is worked for each investor and each financial year apart, with the engine's own set-off, exemption, surcharge and cess
   (CR-0063). The surcharge band of a year is read on that year's own gains; where a surcharge rate is entered for the investor, that rate
   takes its place in every year and for selling everything now, never above the cap on capital gains (D469, D512).
8. **The next financial year**: by its own rules, with its own exemption, once the rule table holds it. Until then the rates of the
   review's year are used and no exemption is assumed; the column's head says "at today's rates" and the footnote that its rules are not
   confirmed. Where the review's own year is not confirmed there is no tax figure and no slide.
9. **The tax of one fund** is its share of its investor's tax, by the gains that are taxed. A fund at a loss bears none ("Nil"); a gain at
   the slab rate has no figure ("Slab rate"), as on Cost and Tax Impact. Where the losses take all of that gain the fund bears none ("Nil");
   where only a part of a fund's gain is at the slab rate, its row says that this part is not in its tax.
10. **Units inside a lock-in on the review's date** cannot be sold now, so they are in neither of the two figures; their value stands in
    the row.
11. **Both ways sell the same units at the same value, and their taxes are compared over the same gains only.** The slide says that later
    amounts move with the market. Where the stages cost more than selling everything now, it says so. Where a loss of this year finds no gain
    in it and the next year has a taxed gain, or one at the slab rate that a short-term loss could take, it says that the loss is not carried
    over in these figures.
    - **Gains at the slab rate have no tax figure, and that is not nil.** Units that are at the slab rate if sold now and long term on their
      date (a gold fund in its first 24 months) have a tax figure on the dates alone; set side by side as they are, the dates would look dearer
      by a tax that selling now bears too. So these gains stand apart: the slide gives their amount after losses, says that they are taxed at the
      investor's slab rate and are in neither total, and gives their tax on the dates, which is in the table. The difference is over the other
      gains. Gains at the slab rate both ways are named beside it with their amount. Where the other gains bear no tax (within the exemption,
      or taken by losses), the slide says "nil, excluding gains at the slab rate", the words of Portfolio Actions.
    - Where every gain is at the slab rate if sold now, the two ways are **not compared**, and only the tax on the dates is given. Where the
      gains at the slab rate differ for another reason (a loss takes them now and finds other gains on the dates), both taxes are given and
      not compared. Where a loss takes another part of the gains on the dates than now, the tax there is given with the gains it is on.
    - Where every gain on the dates is at the slab rate and the other year holds a loss alone, the dates have **no tax figure**, not nil: the
      slide says "nil" for the one year and "no figure" for the other, and the line "In stages" of the tax in all stays empty.
    - **The part of the difference that is surcharge alone** is given in rupees, as not certain: each year's band is read on that year's gains
      of the plan alone, other income taken as nil. It is the tax on the dates at the surcharge rate of selling everything now, less that tax at
      each year's own rate, with cess. Where the dates cost more, the slide gives what they would cost at that one rate. A part under ₹500 that
      is also under a hundredth of the difference is not named.
12. **The table adds up as printed** (the rule of [CR-0055](CR-0055-cost-one-slide.md)), down every column and across every row. A total keeps
    its own figure, and an investor's value is the one Cost and Tax Impact prints. What the roundings of the sales miss of it is spread over
    the amounts, a hundredth at a time, where it leaves the printed figures closest to the exact ones (`views/printed-sums.ts`): no line carries
    the roundings of the others. In a sentence an amount under a hundredth of a lakh is given in whole rupees, and the percentage is worked on
    the exact figures.

## Decided

The Moderator's decisions (D465, D470, D471, D483, D487, 30 Dec 2026, under the owner's delegation of slide questions; for him to overturn):
rules 1 to 5 and 8 to 10 above, and whole units in rule 6; the columns of the brief, with the rationale short and without "Reinvest into"; the
slide's place; units to three decimals.

The worker's choices, confirmed by the Moderator (D485):

- **One late lot moves the later date for every fund** (rule 1: the day on which every unit still to be sold is long term). The adviser can
  set that sale to "Now".
- **A "March" date that is over** is read as no date.
- **A sale whose purchase lots are not on file** keeps its units and value, on the date the adviser sets, else now, with no gain and no tax. One
  with a lot that has no cost goes by the rules, with no gain and no tax. The row says why ("purchases not on file", "no cost on file").
- **The difference is given beside what waits for it**, as a share of the value sold on the later dates; without the share where gains at the slab
  rate stand apart, for their units wait too. The slide gives no advice.
- **Room:** where a plan has many sales, first the note on how the dates are set gives way, then the funds' names lose "Regular Plan" and
  "Growth" where they stay apart, then the rationale keeps to the reason for the timing. Units and values never give way. Past that the
  table runs over a further page.

Decided by the Moderator after the financial review (D508):

- **No sale with a later date: the slide is not in the default deck** (KI-590). Its tax is then the figure of Cost and Tax Impact, and the owner
  wants fewer slides. The picker keeps it, not ticked, with the reason under it: "Every sale is set to now: the tax is on Cost and Tax Impact."
  where the plan sets every sale so, "No sale has a later date: the tax is on Cost and Tax Impact." where no unit gains by waiting. Ticked, it
  is in the full deck, in the section's and in the picked one: one block of units with the NAV, the value and the rationale of each sale, and
  the tax of selling now. With one later date the deck holds it again. Slides already picked by hand stay as picked.
- **Units on a deck from the base file alone** (KI-591): no slide of its own; kept for later, as units under the amount on Portfolio Actions.
- **One surcharge rate on both ways, where the analyst enters one** (D512; the entry is that of CR-0066, D469, beside the slab rate). An investor's
  rate holds for selling everything now and on every date, the next financial year's too. None of his difference is then surcharge alone: the
  slide says "surcharge at the rate entered" (with "at most the 15% cap on capital gains" where the entry is above it), calls nothing uncertain
  and has no line for it. Where a rate is entered for some investors of a family, the slide names them, only the others have the uncertain
  part, and it says whose it is. Without an entry nothing changes: each year's rate is read on that year's gains.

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

**The surcharge in it.** One's gains of 2027-28 alone, ₹60,000, bear no surcharge. At the 10% of selling everything now their tax would be ₹7,500 x
10% x 1.04 = ₹780 higher. So ₹780 of the ₹26,988 is surcharge alone, and the slide says that it is not certain.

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

By rule 12: the investors' 8.97 and 1.59 are a hundredth short of 10.57, which stands on the larger, 8.98; 0.08 and 0.07 are a hundredth over
0.14. Under them each miss is one hundredth, on the amount where it brings the table closest to the exact figures.

**Stages that cost more.** An investor sells a value fund at a short-term loss of ₹5,00,000 and a flexi cap fund with a gain of ₹4,00,000 whose
units are long term only from 6 May 2027. Now the loss takes the whole gain: no tax. In stages the loss finds no gain in 2026-27, and 4,00,000 x
12.5% with cess is ₹52,000 in 2027-28. The slide says "₹0.52 L more than selling everything now" and that the loss is not carried over here. With
the loss long term it takes no short-term gain: ₹83,200 now, ₹52,000 in stages.

**Gains at the slab rate if sold now, long term on the date.** Two sells a gold fund, 20,000 units of 5 May 2025 at ₹30, worth ₹45: ₹3,00,000,
short term and at the slab rate now, long term (24 months) from 6 May 2027.

- Alone: no tax figure now; 3,00,000 x 12.5% and cess = ₹39,000 on the date. Not compared.
- With the mid cap fund above: ₹1,50,150 now, ₹1,85,250 on the dates, ₹39,000 of it the gold fund's. Side by side as they stand the dates would
  read ₹35,100 dearer. Over the mid cap fund's gains, which have a figure both ways, they are 1,50,150 - 1,46,250 = ₹3,900 less.
- With both and a short-term loss of ₹1,00,000, which goes first against the gain taxed highest: ₹2,00,000 is left at the slab rate now, beside
  the same ₹1,50,150. On the dates the loss finds the mid cap fund's long-term gain in 2026-27 and the gold fund's ₹3,00,000 is taxed whole:
  ₹1,72,250, of which ₹26,000 is the tax on those ₹2,00,000. Over the same gains 1,50,150 - 1,46,250 = ₹3,900 less.
- The gold fund with a short-term loss of ₹4,00,000 alone: the loss takes the whole gain now, so the tax now is nil, and that is a figure. The
  loss finds nothing in 2026-27 on the dates, which cost ₹39,000 more.

**How much of a saving can be surcharge.** ₹35,00,000 long term now and ₹20,00,000 long term only from 6 May 2027. Now the gains of ₹55,00,000 bear 10%:
(33,75,000 x 12.5% + 20,00,000 x 20%) x 1.10 x 1.04 = ₹9,40,225. On the dates neither year reaches ₹50 lakh: ₹4,38,750 and ₹2,60,000, ₹2,41,475 less.
Of it 6,71,875 x 10% x 1.04 = **₹69,875** is surcharge alone. Two long-term gains of ₹30,00,000 with one of them set for the next year: ₹8,40,125
now, ₹7,63,750 on the dates, and all of the ₹76,375 is surcharge. Dates that cost more, with a loss of ₹55,00,000 and a gain of ₹60,00,000: ₹1,04,000
now, ₹8,58,000 in stages, ₹7,54,000 more; at the one rate, nil, ₹6,76,000 more.

**The same three with a surcharge rate of 15% entered.** The first: 8,21,875 x 1.15 x 1.04 = ₹9,82,962.50 now; ₹5,04,562.50 and ₹2,99,000 on the
dates, ₹1,79,400 less, which is 1,50,000 of tax with the same surcharge and cess. The second: ₹8,78,312.50 either way, so the date changes
nothing. The third: ₹1,19,600 now, ₹8,97,000 in stages, ₹7,77,400 more. Nothing in any of them is surcharge alone, and an entry of 25% gives the same
figures, for the cap is 15%. Two investors with the first plan's lots each and 15% entered for one of them: ₹1,79,400 and ₹2,41,475 less, together
₹4,20,875, of which ₹69,875 is surcharge alone, all of it the other investor's.

**Whole units.** 201 units of an exchange-traded fund, bought as 100.4, 60.3 and 40.3 units: long term now, by March, and from 6 May 2027. 100 go now,
60 about 25 Mar 2027 and 41 from 6 May 2027: the unit each date falls inside goes later, for its younger part gains by waiting. Where the units
bought next stand at a loss, that unit goes with the first date: of 161 units, 100.4 long term now, then 20.3 at a loss and 40.3 at a gain,
101 go now and 60 about 25 Mar 2027.

## The lines for Cost and Tax Impact

`stageCompare` (`views/plan-stages-vm.ts`) gives "All now" beside "In stages" and the difference: value sold in each year, long-term gains,
short-term gains, tax of each year, tax with surcharge and cess. Where there are gains at the slab rate they have a line of their own ("in no tax
figure"); where some of them are long term on their date, their tax there stands apart and the last line is the tax on the other gains, so that
its difference is over the same gains. "Of the difference, surcharge alone" is a line where it prints as an amount. A side without a figure is
empty, never nil, and so is a difference that cannot be worked. The slide C-39 does not print these lines yet (its own piece).

## What is not done

- **The column "In stages" on Cost and Tax Impact** is drawn since the join ([CR-0066](CR-0066-plan-tax-screen-workbook.md), rules 19 to 21): that
  slide prints the lines of `stageCompare` beside its text, and the investors here are rounded by that slide's own rule (`planTaxColumn`), so
  that an investor reads one value on both. In a deck that holds this slide the lines stand there only where they add no slide; in a deck without
  this slide they always stand there, with this slide's own words on the dates and on the tax (`stagesAlone`; D529).
- **Units on a deck from the base file alone,** in the [register](../KNOWN_ISSUES.md) as KI-591.
- **The field for the surcharge rate** is CR-0066's. The engine and the words here read it (`personYear.surchargePct`); since the join
  `planStagesOfReview` takes the analyst's entries by the same mapping as the plan's tax (`planTaxInputsOf`), so a rate entered reaches both.
- **A loss booked and bought back** (tax-loss harvesting); **stamp duty**; **gains already booked this year** (the capital gains report is a
  piece of its own); **a loss carried from one year into the next**.
- **Exit load:** no reference data holds it: "not assessed", said once.
- **Holidays other than Good Friday.**
- **The transition plan by tax cost and timing (C-33)**, with thresholds an analyst sets.
- **The workbook and the screen** show nothing of the stages.
- **Known, and left as it is** (the financial review of 5f99d3d8):
  - An amount under a hundredth of a lakh stands in whole rupees beside amounts in lakh in the same sentence.
  - One exchange-traded fund held under two names on file is two sales, each in whole units of its own.
  - Cost and Tax Impact gives "gains of 0.00 L" in its headline for an investor whose gains at the slab rate are all taken by losses (its own
    piece).

## Tests

- `tests/unit/tax/plan-stages.test.ts`: the March date from 2026 to 2030; the first long-term day of every tax class against `lots.ts`; the
  example above, units, values, gains and tax; units at a loss, units no date helps, units long term between March and the year's end, a date on
  a week-end; the adviser's three choices; units to 0.001; the plan's own units; part of a holding; a purchase without a price; no units on
  file; lots not known; a next year the rule table holds; a review year it does not hold. Gains at the slab rate now and long term on the date:
  alone, beside taxed gains, beside another investor, with losses that take a part or all of them, on dates that hold no other gain, and what is
  left out or counted twice
  (nothing) at four slab rates; the part that is surcharge alone, below zero as well; a surcharge rate entered: 15%, nil, above the cap, no
  rate at all, for one of two investors, in a next year with its own rules, beside gains at the slab rate; whole units of an exchange-traded
  fund. Forty funds of invented lots, exchange-traded ones among them: every unit goes once, on whole steps, oldest first.
- `tests/unit/views/plan-stages-vm.test.ts`: every row and column adding up as printed, the words of each paragraph and of the footnote,
  stages that cost more, one date, one investor, one sale, twenty sales, each of the four choices of "When to sell" set on the plan through
  the store, sales with no gain on file, a purchase without a price, the lines for Cost and Tax Impact, why there is no slide. Each case of the
  gains at the slab rate and of the surcharge in words, amounts under a hundredth of a lakh, an investor's value against Cost and Tax Impact's.
  No sale with a later date, both ways: the picker's line and reason, the slides of the full, the section's and the picked deck, before and after
  the tick, and a date taken off again. The words where a surcharge rate is entered: for the one investor, for one of two, for each of two, in a
  family of four, above the cap, and where the dates cost more.
- `tests/exports/pptx/c32-redemption.test.ts`: through the real store and deck: the slide's place, the brief's columns, every cell against the
  table above, the rationale beside Portfolio Actions', the gold outline of each date, one native table and one text box inside the content
  area, twenty sales on one page at 9 pt or more, sixty over several, no slide without the transactions file.
  The page is held together on every deck: each row as high as its longest cell also as LibreOffice reads a head over two rows, the table above the
  text, the text inside its box. A deck in which this slide alone gives the tax: its basis is on it, and Rebalance and Why points to it.
- `tests/exports/pptx/deck-frame.test.ts`: the order of the rebalancing section and the list of toggles.
