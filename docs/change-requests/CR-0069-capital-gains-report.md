# CR-0069: a place for the capital gains report

- **Asked (the owner, 30 Dec 2026):** a place in the new dashboard to add the capital gains report, to use it for the tax of the year and to verify the
  transactions that took place in the year.
- **Status:** in review (W-297, 30 Dec 2026).
- **Scope:** the new dashboard's section 1, section 7 and workbook, and their tests. The reader of the report, the tax rules and the tax engine are those of
  the approved design ([capital-gains-upload.md](../new-build/capital-gains-upload.md)) and are not changed. Two pure functions are new:
  `engine/tax/sales-check.ts` (the sales one by one, and their check) and `engine/tax/report-year.ts` (the engine's rows of a year added up by term). The current
  dashboard's `index.html` and its insights bundle are unchanged; so is the deck, but for the exemption of section 3 below.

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
| Only in the report; only in the transactions file | with the reason: the investor, the scheme, or a sale on that date is not in the other file. A sale of the same units and amount within a week under another date is pointed out |
| Not compared | the two sides have nothing in common (the report gives the units only and the file an amount without a price, or a side gives neither); the row says which side gives what |
| Waiting for your answer | repeated rows not answered; the row says which count agrees with the transactions file |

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
  none is applied, and the reason is given; a sale the check points to under another date is not one left out. An investor without a sale in either file keeps the marked
  default. The deck's Taxation slides take the same figures, as they always did; where the report cannot say the exemption used, the client's slide says only that, and the screen
  tells the analyst what to do.
- **A loss realised in the year and left after set-off** is in no figure of the harvest. One sentence beside its table and on its slide gives each investor's amount, that it is realised already and not
  counted, and that it would lower the tax shown and can lower the saving (where the gains at one rate exceed both losses together, both taxes fall alike and the saving stays).
- What the check finds missing from the report is named with the gains, one line for each kind: a sale only in the transactions file (its gain is in no figure), a sale with more units there (the gain on
  the rest is in no figure), and a sale the check points to under another date, of which it says "perhaps": "if it is another sale, its gain is not in these figures".
- Where the rows do not add up to the report's own totals, this block and the sheet say so too, in the words of section 1, and the Audit Log counts the totals that differ.
- What rests on a usual class, a missing cost or a merger is listed under "To confirm". An investor of the report who is not of this review is shown apart, in no sum.
- Without the report the deck and the workbook are as before, and so is section 7, but for one line on the screen that says where to load it.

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
covers the sales. Under them stand the answer of the check, the realised gains and the tax per investor, how the tax is worked out, what to confirm and the notes. The Source Register, the
Read Me and the Audit Log name the report, with each answer about repeated rows. A workbook of an adviser's scope leaves the sheet out and says why: the report names
investors.

## 6. Words that changed

| Place | Before | Now |
| --- | --- | --- |
| Section 1, Source register | Capital-gains statement | Capital gains report |
| Section 1, Templates | four templates | five: "Download a blank capital gains template" |
| Section 1 and 7, what is still to come | the capital-gains statement | no longer listed |
| Section 7, the harvest's assumptions, with a report | they change only the harvest | a slab rate typed here also serves the gains already realised, and the exemption changes only the harvest |
| the same, with a report | enter the part already used this tax year, by gains realised earlier in the year or held elsewhere | the part already used this tax year is read from the capital gains report. Type over it where gains that are not in the report used more of it |
| Section 7, without a report, on the screen | nothing | For the gains already realised this year, with their tax, and a check of the year's sales, load and accept the capital gains report in section 1 (Uploads and inputs). |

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
  - The harvest does not set the losses it would book against the gains already realised in the year, which they would shelter too, so the saving it shows can be too low.
