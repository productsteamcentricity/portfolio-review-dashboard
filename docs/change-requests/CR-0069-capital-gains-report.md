# CR-0069: a place for the capital gains report

- **Asked (the owner, 30 Dec 2026):** a place in the new dashboard to add the capital gains report, to use it for the tax of the year and to verify the
  transactions that took place in the year.
- **Status:** in review (W-297, 30 Dec 2026).
- **Scope:** the new dashboard's section 1, section 7 and workbook, the tax of the rebalancing plan wherever it stands (section 8), and their tests. The reader of the
  report and the tax rules are those of the approved design ([capital-gains-upload.md](../new-build/capital-gains-upload.md)) and are not changed. Two pure functions are new:
  `engine/tax/sales-check.ts` (the sales one by one, and their check) and `engine/tax/report-year.ts` (the engine's rows of a year added up by term). The harvest and the tax of
  a plan (`harvest.ts`, `plan-tax.ts`, `plan-stages.ts`) take what the report says of this tax year as an optional input: without it no figure and no word moves. The current
  dashboard's `index.html` and its insights bundle are unchanged; so is the deck without a report.

Every name and figure here is invented.

## 1. The place: section 1, beside the transactions (IRR) file

"Capital gains report (optional)": For the tax of the year, and to check the year's sales against the transactions file.

- It works as the slot beside it: Upload, Validate, Preview, Review; accept, replace, remove, with the keyboard and with a name on every control. It waits for a
  base file, because the report is read against the review's investors; another base file clears it.
- "Download the blank template" stands there at every stage, and in the Templates group.
- What the read found is said in plain words: how many sales in how many rows, each investor (one who is not of the review is named as such), the financial
  years covered, what was left out and why, and whether the rows add up to the report's own totals row.
- A file with nothing in it is called blank, and the template as it comes too: "Refused: the file is blank: the sheet "Capital Gains" has its column headings and no row under them."
- Where the report writes a row of a sale more than once, it asks how to count it (every row as stated, or each repeated row once), sale by sale or for all. Until the
  answer, no total of that year is given.
- The report stays in the browser's memory. It is not stored and not logged, and a PAN in it, or in the name of its file, is removed as the file is read.
- **The names of the family's other files** follow the same rule (the base file, the transactions file, a statement and a bonds file): "Base_[PAN removed]_Sep.xlsx". The PAN goes
  before the page keeps the name, so the slots, the review bar, the import reports, the source register, the workbook and a deck cannot show it. A vendor's monitor keeps its name.
  A name with five letters, four digits and a letter in a row is taken for a PAN too ("Review2026v2"): it is shown shorter, and nothing else changes.

## 2. The check of the year's sales: section 7

The owner's rule of 30 Dec 2026: tax is always worked on the number of units. So the check compares units first, and then the amount.

- **One sale** is one investor, one scheme and one date. The rows of its lots are added up on either side. A switch out and a systematic withdrawal or transfer are
  sales; a transfer out moves units and sells none, so it is left out and counted.
- An investor is joined as the engine's reconciliation joins him; a scheme by its name, never to another plan or option, and two schemes never to one.
- One line answers on top: "62 of 64 sales agree; 2 are only in the report." The sales that need a look come first, with both sides' units and amounts and the
  difference of each; those that agree stand under one fold.
- A capital gains report holds sales only, so purchases are not checked by it; the block says so.

### When a sale agrees (D473)

1. The units agree within 0.001 for each row of the report. Where the transactions file gives an amount and a price and no units, its units are the one divided by the
   other, so the rounding of that price and amount is allowed too.
2. Where units had to be worked out so, the sale also agrees when its units and its amount are both within 0.01%, or ₹1 when that is more: the size of a charge
   such as securities transaction tax. The row still shows the difference.
3. Anything larger is a difference: units first, then rupees. An amount lower by up to 3% is pointed out as the size of an exit load, as a hint and never as a
   finding. Where both files state units, the first line stands alone; where one has none (a product priced in rupees), the amount is checked and the row says so.

One worked sale of each kind (`unitsRuleBook` in `tests/fixtures/make-cg-sales.ts`):

| Kind | Report | Transactions file | Apart | Allowed | Result |
| --- | --- | --- | --- | --- | --- |
| rounding | 10,000.000 units at 25.1234: ₹2,51,234.00 | ₹2,51,234.00 at 25.12: 10,001.354 units | 1.354 units | 0.001, and 1.991 for half a paisa in the price and in the amount | agrees |
| a small charge | 1,200.000 units at 260.1234: ₹3,12,148.08 | ₹3,12,144.96 at 260.1234: 1,199.988 units | 0.012 units, ₹3.12 | 0.01%: 0.120 units, ₹31.21 | agrees; "The files are ₹3.12 apart, within 0.01%" |
| an exit load | 500.000 units at 60.50: ₹30,250.00 | ₹29,947.50 at 60.50: 495.000 units | 5.000 units, ₹302.50 | 0.01% | "Units differ by 5.000"; hint: lower by 1.00%, the size of an exit load |
| a real difference | 300.000 units at 120: ₹36,000.00 | ₹24,000.00 at 120: 200.000 units | 100.000 units, ₹12,000.00 | 0.01% | "Units differ by 100.000" |

### The results

| Result | When |
| --- | --- |
| Agrees | as above; on the units alone where the report states no amount, and the row says so |
| Units differ; the amount differs | with how much, in units and in rupees |
| Only in the report; only in the transactions file | with the reason: the investor, the scheme, or a sale on that date is not in the other file. A sale of the same units and amount within a week under another date is pointed out; so is one on the same date under another name of the scheme |
| Not compared | the two sides have nothing in common (the report gives the units only and the file an amount without a price, or a side gives neither); the row says which side gives what |
| Waiting for your answer | repeated rows not answered; the row says which count agrees with the transactions file |

- **A fund or its house renamed** gives one sale two names. Where the one sale only in the report and the one sale only in the transactions file have the same investor, date, units and amount,
  each row names the other: "perhaps this one under another name". It is not said where a file gives no units (two funds are often sold for one round amount), where a name states another plan or
  option, or where more than one sale fits. The two names are not joined, and the two results stay two.
- A row of the report whose units times the sale price less the cost price do not give the gain it states (beyond ₹1 or 0.01% of the sale) is named with its sale, and
  the sale stands with those that need a look.
- A merger of schemes is a movement of units, so it is in the check; it is no sale for tax and is in no total. One line beside the count says so: "1 of the 15 is a merger of schemes: units
  exchanged, counted here but no sale for tax."
- Sales after the review's date are left out of both files and counted.
- A sale of an investor who is not of this review is named as its file spells the name. A PAN that a cell of the transactions file holds beside a name, or in a scheme, is left out of what the check
  prints, on the screen and on the sheet.
- **Without the transactions file** the block lists the report's own sales of the year: totals per investor and scheme, each opening its sales, and one line on what
  to load for the check.

## 3. The gains already realised, and the tax: section 7

- Per investor: short and long term gains and losses, the net, the exemption used and what is left of it, and the indicative tax with its surcharge and cess. Whether a
  gain is long or short term follows the tax rules, not the report's own split; where the two differ a note gives both.
- The year is the review's own; where the report covers more, a choice of year stands above both blocks and serves both. Where it holds no sale in the review's year, the
  last year it covers is shown and a line says so.
- **No rate is assumed.** The slab rate is asked for in place where a gain is taxed at it, and the tax waits for it. Without a surcharge rate the total is "before surcharge",
  and where it is typed for some investors only, the family's total names those it leaves out; a rate above 25% waits for the tax regime. Where the rules of the year hold the
  surcharge to 15% on a part of the tax, the note beside the typed rate says so, and on which part: "limited to 15% on the tax at 12.5% and 20%". The slab rate typed here is the one of the
  harvest table, and the other way round.
- **The harvest table** starts from the exemption the report leaves: "(from the capital gains report)" stands beside it. It is held to the paisa, and a sentence prints whole rupees. What the analyst types stands over it. Where the
  check of the review's own year finds a sale of the investor only in the transactions file, or a sale with more units there than in the report, the exemption used is not known,
  none is applied, and the reason is given; a sale the check points to under another date or another name is not one left out. (The engine's own rule for a year not held whole goes by the name of a scheme; it is told which schemes the check found under another name, where every sale of the scheme was found.) An investor without a sale in either file keeps the marked
  default. The deck's Taxation slides take the same figures, as they always did; where the report cannot say the exemption used, the client's slide says only that, and the screen
  tells the analyst what to do. A reason that holds for several investors is said once, with their names.
- **A loss realised in the year and left after set-off** is set off first in the harvest, for the same investor alone: section 8.
- What the check finds missing from the report is named with the gains, one line for each kind: a sale only in the transactions file (its gain is in no figure), a sale with more units there (the gain on
  the rest is in no figure), and a sale the check points to under another date or another name, of which it says "perhaps": "if it is another sale, its gain is not in these figures".
- Where the rows do not add up to the report's own totals, this block and the sheet say so too, in the words of section 1, and the Audit Log counts the totals that differ.
- What rests on a usual class, a missing cost or a merger is listed under "To confirm". An investor of the report who is not of this review is shown apart, in no sum.
- **The way there.** In a review of many holdings the two blocks stand several screens down. With a report accepted, a line at the top of section 7 leads to each: "From the capital gains report, further
  down: Gains already realised this year and Check of the year's sales (3 of 64 do not agree)." A sale that is not compared, or waits for an answer, is counted apart ("1 is not checked"). A press scrolls to the
  block; the section stays. In section 1 a link beside "Accepted: section 7 shows ..." leads to section 7.
- Without the report no figure changes, on the screen, in the deck or in the workbook. The words that change without one are in section 6.

## 4. A year worked by hand

Sample Client A, Tax year 2026-27 up to 30 Sep 2026 (`workedBook` in the same file):

| Sale | Report | Transactions file | The check |
| --- | --- | --- | --- |
| Bluechip, 15 May 2026 | two lots, 1,000 + 200 units at 260: ₹3,12,000; cost ₹1,00,000 + ₹25,000; long term gain ₹1,87,000 | ₹3,12,000 at 260: 1,200 units | agrees |
| Midcap, 10 Jun 2026 | 300 units at 120: ₹36,000; cost ₹30,000; short term gain ₹6,000 | ₹24,000 at 120: 200 units | units differ by 100.000, the amount by ₹12,000.00 (33.33%: no exit load) |
| Contra, 3 Aug 2026 | 500 units at 60: ₹30,000; cost ₹45,000; long term loss ₹15,000 | a purchase of the scheme, no sale | only in the report |
| Focused, 1 Sep 2026 | none | ₹3,000 at 30: 100 units | only in the transactions file |

The line on top: "1 of 4 sales agrees; 1 differs in units, 1 is only in the report and 1 is only in the transactions file."

The tax: net gain 1,87,000 + 6,000 − 15,000 = ₹1,78,000. Long term: 1,87,000 less the loss of 15,000 is 1,72,000; less the exemption of 1,25,000 is 47,000, at 12.5%
₹5,875. Short term: 6,000 at 20% is ₹1,200. Tax ₹7,075, cess at 4% ₹283, total **₹7,358 before surcharge**. With a surcharge rate of 15% typed: ₹1,061.25,
cess ₹325.45, total ₹8,461.70; a rate of 25% typed gives the same, because all of this tax is at 12.5% and 20%, and the note says so. The sales of the report use the exemption whole. As the transactions file has a sale that the report leaves out (Focused), the block says that
its gain is not counted, and the harvest table takes the exemption used as not known and applies none.

## 5. The workbook

A workbook made while a report is accepted has the sheet **Tax and Transactions** (sheet 15 of the architecture): the year's sales, one row each, with the result, both sides'
units and amounts, the difference in units, in rupees and in percent, the cost and gain of the report, and the row numbers of each file, so that a row can be looked up. The filter
covers the sales. Under them stand the answer of the check, the realised gains and the tax per investor, how the tax is worked out, what to confirm and the notes; the workbook has no harvest, so the
sheet speaks of none. The Source Register, the
Read Me and the Audit Log name the report, with each answer about repeated rows. A workbook of an adviser's scope leaves the sheet out and says why: the report names
investors.

## 6. Words that changed

| Place | Before | Now |
| --- | --- | --- |
| Section 1, Source register | Capital-gains statement | Capital gains report |
| Section 1, Templates | four templates | five: "Download a blank capital gains template" |
| Section 1 and 7, what is still to come | the capital-gains statement | no longer listed |
| Section 7, the harvest's assumptions, without a report (untrue since the plan's tax reads them) | Assumptions for this harvest ...; they change only the harvest. | The slab rate and the exemption serve this harvest and the tax of the rebalancing plan, the surcharge rate the plan's tax alone. |
| the same, with a report | they change only the harvest | ... the surcharge rate the plan's tax; both rates also serve the tax on the gains already realised. |
| the same, both | slab-rate gains get no tax figure | In the harvest and the plan ... slab-rate gains get no tax figure there. (The realised gains have one, at the slab rate entered.) |
| the same, with a report | enter the part already used this tax year, by gains realised earlier in the year or held elsewhere | the part already used this tax year is read from the capital gains report. Type over it where gains that are not in the report used more of it |
| Section 7, without a report, on the screen | nothing | For the gains already realised this year, with their tax, and a check of the year's sales, load and accept the capital gains report in section 1 (Uploads and inputs). |
| the same place, with a report | nothing | From the capital gains report, further down: Gains already realised this year and Check of the year's sales (3 of 64 do not agree). |
| Section 1, beside the accepted report | nothing | Go to section 7 (Taxation) |
| The third tile of section 7 and of the slide Taxation: Long Term vs Short Term, with and without a report | Total Gain/Loss | Unrealised Gain/Loss |
| Section 7, the harvest, and its slide, with and without a report: no exemption for several investors, for one reason | the reason once for each investor | the reason once, with their names |

## 7. Not done here

- **No slide.** The figures for one are ready: `realisedOfReviewYear` in `ui/cg-views.ts` gives the year of the review, per investor and in all, in rupees, and nothing when
  the report holds no sale in it.
- **Not asked on the screen**, and stated under "To confirm" where they matter: whether a merger of schemes was a switch the investor chose, a class other than the usual one, and
  marks on a lot (gift, inheritance, joint holders). The engine takes each answer already.
- Losses brought forward, other income and the income levels at which a surcharge starts are not counted; the notes say so.
- The engine's comparison of gains per scheme and year between the two files (`reconcile.ts`) is used for the exemption and is not shown.
- Giving an investor another name under Review inputs does not read an accepted report again; the slot says to load it again.
- **For a later piece** (the review of this change, and what was seen on the way):
  - The reader of the transactions file keeps a PAN that a cell holds beside a name, where the readers of the base file and of the report take it out. The returns section's note on clients without a
    holding names them from that file. To take it out at read also changes how the names of the two files join, so it needs its own review.
  - Where the value of 31 January 2018 stands for the cost, the check shows the report's own gain and the working the smaller one, with a general note only; the sale itself should say it.
  - A loss is carried forward for "eight tax years" also in the words for FY 2025-26, where the design has "eight assessment years".
  - A redemption that was reversed and made again in one file counts the units of all three rows. The reader warns of the signs, and `reconcile.ts` does the same.
  - A sale on 31 March in one file and on 1 April in the other gets no pointer to the other date, because the search stays inside the year.
  - The harvest slide of a large family has a sentence for each investor's rates; the slab rate could be said once, with a list of names and amounts.
  - A loss the harvest or the plan would book, set against the gains already realised in the year, is a sentence and no figure (section 8), so the saving shown can be too low.
  - The analyst cannot choose the surcharge from a list of the income levels; a rate is typed. The band is read in one function, so that a chosen one can take its place.
  - The name of a file that holds the month, the year and a word with no space between them can look like a PAN and is then cut (section 1). The fourth letter of a PAN is one of ten; to ask for that, in
    the names of files only, would spare more than half of such names.
  - Nothing says how far the report goes: one whose last sale is of 31 July reads "to 30 Sep 2026", and without the transactions file nothing shows that two months may be missing. "The last sale in the
    report is of 31 Jul 2026." could stand in section 1 and under the net gain.

## 8. The report in the tax to come (D497, D502, D508)

The report counts in every figure of a sale still to come this tax year, through one input (`views/tax-vm.ts`, `taxOfReport`, and for a plan `views/plan-tax-vm.ts`, `planTaxContextOf`): the
harvest of section 7 and its slide, the slide Cost and Tax Impact with its two ways, the sentence under Portfolio Actions, the block "Tax of this plan" of section 6, the workbook's sheet
"Tax of the plan", and the slide What to Sell, and When.

- **The exemption already used** is the report's for an investor with a sale of this tax year in it. What the analyst types stands over it; an investor without such a sale keeps "taken as unused". Each
  reader says which of the three it is. Where the report cannot say the amount, no exemption is applied for that investor and the reason is given.
- **A loss realised this year and left after its own set-off** is set off with the losses of the holdings, or of the plan: a short-term loss against short- and long-term gains, first the one taxed highest;
  a long-term loss against long-term gains only; before the exemption, which is applied to what is left; for the same investor alone; in this tax year alone. In section 7 the tax before harvesting already
  counts it, so the saving is that of the holdings' own losses. What of it finds no gain is named with the rule on carrying it forward, and is in no figure.
- **The surcharge band** of an investor's tax of the plan is read on the gains the report holds of him this tax year, after their own set-off and before the exemption, together with the plan's gains after
  set-off: they are a part of his income that is known. His own alone, and this tax year alone: the sales of the next one are read on their own gains. A rate typed for him stands over it.
- **What the plan adds to the tax on the gains already realised.** The plan can take those gains to a higher band too. That tax is in no figure of the plan; it is said with its amount beside the plan's own
  surcharge (slide, block and sheet): their tax before surcharge as the report gives it, times the step between the two bands, with cess. The cap of 15% holds it back on the gains at 12.5% and 20%, as on
  the plan's. The amount is given only where every part of it is known. It is not where a slab rate is not entered, a question about repeated rows is open, the gain of a row is not known, the
  transactions file has a sale the report leaves out, or gains at the slab rate reach a band above 15% (there the other income and the tax regime decide): then the sentence stands without an amount.
  With a rate typed for the investor nothing is said, because that rate is the rate of both. In a family two or three investors each have their amount; more of them are named with one amount for all. On
  What to Sell, and When it is said only where selling now and selling on the dates differ in it.
- **Not counted, and said with the reason:** a loss the report gives for two names under one PAN (the tax is worked out for each name), or for one name under two PANs (it cannot be said whose loss it is),
  and a loss of an investor of whom the transactions file holds a sale that the report leaves out (a gain it leaves out may have taken the loss). In the first two cases the gains are not counted for the
  band either, and no exemption is taken from the report.
- **The other way round** is one sentence and no figure: a loss of the holdings or of the plan that finds no gain could be set against gains already realised this year; the sentence gives the most by which
  the gains still taxed would fall. Of such a loss section 7 does not say that it "cannot be set off this year".
- **The next tax year's sales** (What to Sell, and When) start with a whole exemption or none, by that slide's own rule, and without the loss: a loss is carried forward by a return that is filed, which is
  not reckoned here.
- **Two tax years are never mixed.** Only sales of the tax year of the review's date count, up to that date. A report without one, of an earlier year or with later sales alone, changes no figure and no word
  of a file; the block of section 6 says which tax year the report counts for, or that it holds nothing of it.
- **One entry for an investor's surcharge rate:** typed beside the realised gains, in the harvest table or in the block of section 6, it is the same entry, as the slab rate already was.
- **Without a report** no figure changes, in the page, the deck and the workbook, and no word but those of section 6 that say so.

| Where | Before | Now, with a report that counts |
| --- | --- | --- |
| Section 7, harvest, and its slide | "These figures do not count them: set off first, they would lower the tax shown and can lower the saving." | "They are set off first, so the tax before harvesting already counts them." |
| the same, a loss that could meet a gain already realised | "₹4.00 L of losses cannot be set off this year. It can be carried forward ..." | "₹4.00 L of losses find no gain among the holdings. What is left of them at the end of the year can be carried forward ..." |
| Section 7, gains already realised | "the harvest below does not count them" | "the harvest below sets them off first" |
| Cost and Tax Impact, block, sheet | "taken as unused so far this year, as no amount was entered" | "used already in Tax year 2026-27, from the capital gains report: ..." |
| the same, the surcharge | "by the size of these gains alone" | "by the size of these gains and of those already realised this year, as in the capital gains report" |
| the same, where the plan takes the gains already realised to a higher band | nothing | "With the plan the gains already realised reach a higher surcharge band too: about ₹0.50 L more tax on them, not in this figure."; without the amount: "... the surcharge this adds to their tax is not in this figure." |
| What to Sell, and When, where the two ways differ in it | nothing | "The gains already realised this year reach a higher surcharge band too, which is in no figure here: about ₹0.45 L more tax on them if everything is sold now, none if sold on these dates." |
| the same, a loss that meets no gain of the plan | "whether they can be carried forward is not assessed" | "what is left of them at the end of the year can be carried forward for up to eight tax years, when the return is filed by the due date" |
| Under Portfolio Actions, and the basis on What to Sell, and When | "the yearly exemption taken as unused" | "the yearly exemption less the amount used, from the capital gains report"; "losses already realised this year set off too, from the capital gains report"; "the gains already realised this year counted and other income taken as nil for the surcharge" |
| Cost and Tax Impact, "Also outside this estimate" | "Gains already booked this tax year and losses brought forward are not counted" | "Of the gains already realised this tax year only the exemption used, the losses left and, for the surcharge, their size are counted: the tax on them is not in this figure, and all the gains and losses of the year set off together could be taxed less. Losses brought forward are not counted" |
| Beside a surcharge rate typed below the band | "Below the 10% that the gains of this plan reach on their own: the tax may be higher." | "Below the 10% that the gains of this plan and those already realised this year reach: the tax may be higher." |

**By hand,** the plan of the record [CR-0063](CR-0063-deck-tax-impact.md), Sample Investor Two: long-term gains 12,00,000, short-term gains 50,000, a long-term loss of 2,00,000 (rupees).

| The report holds, sold in June 2026 | Long-term gains taxed | Tax | With surcharge and cess of 4% |
| --- | --- | --- | --- |
| nothing | 12,00,000 - 2,00,000 - 1,25,000 = 8,75,000 | 1,09,375 + 10,000 = 1,19,375 | 1,24,150 |
| a long-term gain of 1,00,000 | 10,00,000 - 25,000 = 9,75,000 | 1,21,875 + 10,000 = 1,31,875 | 1,37,150 |
| a long-term gain of 2,00,000 | 10,00,000 (no exemption is left) | 1,25,000 + 10,000 = 1,35,000 | 1,40,400 |
| a long-term loss of 3,00,000 | 12,00,000 - 5,00,000 - 1,25,000 = 5,75,000 | 71,875 + 10,000 = 81,875 | 85,150 |
| a short-term loss of 1,50,000 | 50,000 of it meets the short-term gain; 12,00,000 - 2,00,000 - 1,00,000 - 1,25,000 = 7,75,000 | 96,875 | 1,00,750 |
| a long-term gain of 60,00,000 | 10,00,000; the band at 60,00,000 + 10,50,000 = 70,50,000: 10% | 1,35,000 | (1,35,000 + 13,500) x 1.04 = 1,54,440 |
| a long-term gain of 95,00,000 | 10,00,000; the band at 1,05,50,000: 15% | 1,35,000 | (1,35,000 + 20,250) x 1.04 = 1,61,460 |
| a long-term gain of 39,50,000 | 10,00,000; the band at 50,00,000, not above it: nil | 1,35,000 | 1,40,400 |

Sample Investor One is not in the report: 8,97,325 in every row. On its dates, the plan of [CR-0067](CR-0067-plan-in-stages.md), Sample Investor Two with 60,00,000 realised: all sold now 2,04,490; on the dates 1,93,050
this tax year and, in the next one by its own gains alone, 6,500. Of the 4,940 less, 650 is surcharge alone.

What the same plan (gains of 10,50,000 after losses) adds to the tax on the gains already realised:

| Realised | Their band alone | With the plan | Their tax before surcharge | More tax on them, with cess |
| --- | --- | --- | --- | --- |
| long term, 39,50,100 | none | 50,00,100: 10% | (39,50,100 - 1,25,000) x 12.5% = 4,78,137.50 | x 10% x 1.04 = 49,726.30 |
| long term, 95,00,000 | 10% | 1,05,50,000: 15% | (95,00,000 - 1,25,000) x 12.5% = 11,71,875 | x 5% x 1.04 = 60,937.50 |
| long term, 1,95,00,000 | 15% | 2,05,50,000: 25%, held to 15% on these gains | 24,21,875 | nil: nothing is said |
| at the slab rate, 1,95,00,000, the rate entered or not | 15% | 15%: the plan's 10,50,000 are capped gains, which the bands above 15% leave out, so 1,95,00,000 count for them before and after | known or not | nil: nothing is said (D549) |
| at the slab rate, 45,00,000, the rate not entered | none | 55,50,000: 10% | not known | the sentence without an amount |
| the same, 30% entered | none | 55,50,000: 10% | 13,50,000 | x 10% x 1.04 = 1,40,400 |

On the dates of the plan of CR-0067 (14,00,000 of gains sold now, 13,50,000 of them this tax year on the dates), 36,20,000 realised, long term: now 50,20,000, the 10% band: (36,20,000 - 1,25,000) x 12.5% x 10% x 1.04 =
45,435; on the dates 49,70,000, no band: nil.

## 9. At the join (W-319, 31 Dec 2026)

- **D548: "Marginal relief is not applied."** stands at the end of the paragraph on the tax of What to Sell, and When wherever a surcharge is in one of its figures, or a higher band on the gains already realised is
  named. Just past a limit the law takes a part of the surcharge back, and the app does not. Where the paragraph follows on Cost and Tax Impact (a deck without the other slide), that slide says it once.
- **Section 7 and the sheet Tax and Transactions (W-320)** say it too, once each, after the line on the cess, where a surcharge on the gains already realised is in a figure. Without a surcharge rate typed there is none, and nothing is said.
- **D549: gains at the slab rate past 2 crore.** The 25% and 37% bands are read on income without the gains that the 15% cap holds (`engine/tax/rules.ts`, SURCHARGE_BANDS). So the band above the cap is read at the
  gains at the slab rate alone: those already realised, after their own set-off, and those the plan's losses leave of its own. Only the plan's own slab-rate gains can move it. Where they do, the slide, the block
  and the sheet say: "The plan can take the gains already realised at the slab rate to a surcharge band above the 15% cap on capital gains: what this adds to their tax is not in this figure." A plan that sells
  slab-rate funds only has no tax figure and had no paragraph on the surcharge; it has the sentence now, ending "in no figure here". On What to Sell, and When the same is said where the two ways differ in it.
  No amount, as the other income and the tax regime decide it. No figure changes, no surcharge and no amount of a lift.
  - **Mended by W-320 before it was published (V-284):** the band was read on all the gains together, so the sentence stood where a capped gain alone passed 2 crore, and was missing where the plan sold slab-rate funds only.
  - **By hand,** one investor, no other income, each fund sold whole with a gain of 1,00,00,000 (the equity fund long term, the debt fund at the slab rate):

| Already realised | The plan sells | Gains at the slab rate, without and with the plan | Said | Tax of the plan |
| --- | --- | --- | --- | --- |
| equity, long term, 1,50,00,000; debt 5,00,000 | the equity fund | 5,00,000 and 5,00,000 | no | 1,00,00,000 x 12.5% x 1.15 x 1.04 = 14,95,000 |
| debt 1,95,00,000 | the equity fund | 1,95,00,000 and 1,95,00,000 | no | (1,00,00,000 - 1,25,000) x 12.5% x 1.15 x 1.04 = 14,76,312.50 |
| debt 1,95,00,000 | the debt fund | 1,95,00,000 and 2,95,00,000: 25% | yes | no figure |
| debt 1,95,00,000 | both | 1,95,00,000 and 2,95,00,000: 25% | yes | 14,76,312.50 |
| debt 4,50,00,000 | the equity fund | 4,50,00,000 and 4,50,00,000: 25% both | no | 14,76,312.50 |

  - **Not said, because the gains at the slab rate are not known whole** (nothing is guessed): a question about repeated rows is open; the gain of a row is not known; the transactions file has a sale the report leaves
    out; a short-term loss already realised can meet gains at the slab rate or others, and waits for the slab rate, which decides it. Nor where a surcharge rate is entered (it is the rate of both) or the slab rate entered is nil.
  - **Not done:** a plan that sells slab-rate funds only and takes the gains already realised to a band of 10% or 15% is still not told so, as before.
- The browser test presses the links with the mouse too, at a desktop's and a phone's width.
