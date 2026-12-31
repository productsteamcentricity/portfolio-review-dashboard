# CR-0070: the rebalancing plan typed as an amount or a percentage, and worked in units

- **Asked:** the product owner, 30 Dec 2026: "Tax calculation and rebalancing should always be done on number of units". Then: "1. So for
  rebalancing at the time, the analyst will use the amounts but the back calculation and taxation sheet should show the units accordingly
  2. Currently I have to enter the amount in the rebalancing, I should also be able to enter the percentage, it should be either or, I can
  either enter percentage or amount".
- **Status:** in review (W-298, branch `feat/plan-in-units`). It changes a calculation: merged only with the financial review's GO and the
  owner's yes.
- **Scope:** section 6 of the new dashboard, the plan's engine behind it, the Portfolio Rebalancing sheet of its workbook and the amounts of
  Portfolio Actions on its deck. The current dashboard is untouched. The tax of a plan and its slide are
  [CR-0063](CR-0063-deck-tax-impact.md); the units module both use, `engine/plan-units.ts`, came with it.

## What the analyst sees

| Where | Was | Now |
| --- | --- | --- |
| "+ Add fund" (partial sale, top-up) | "Amount" and "% Allocation" under each other; both filled in was an error: "Type an amount or a percent, not both." | two boxes side by side, equally wide; the other one fills itself at every key; the one typed last is the one that counts |
| "+ Add fund", Done with nothing typed | "Type an amount in Crore, for example 1.25." | "Type an amount or a percentage." |
| A partial sale, a top-up and a proposed fund in the table | either box; the other followed once the box was left | either box; the other follows at every key |
| A new addition | an amount only, a dash under "% Allocation" | an amount or a percentage |
| What a percentage is of | "% Allocation" on every row; "% of the amount released from this row" on a proposed fund | said at each box: "% of this holding" (a partial sale, a top-up), "% of the money released" (a proposed fund), "% of the portfolio" with its amount under it (a new addition; "(this client)" is added in a review of several clients) |
| Which of the two boxes counts | not shown | the box typed in is drawn as a box; the one worked out from it is lighter, with "=" before its figure. A screen reader says "typed" or "worked out" with each |
| A percentage with its sign | "25%" was refused | "25", "25%" and "25 %" are the same |
| Text that is no number | its message stayed while the other box was typed in, and widened the table | the text and its message go as soon as the other box writes over it; a message wraps in its column |
| Under an amount | nothing | its units, small and read only: "32,400.123 units"; one note under the table says how they are worked |
| Under the amount of a share, an ETF, a bond, a REIT or an InvIT | nothing | "7 whole units"; with their money in rupees where that is another sum than typed: "7 whole units, ₹9,10,000"; and, where the proposed funds take more: "7 whole units, ₹9,10,000: ₹40,000 less than the proposed funds take" |
| A sale or a purchase that comes to no unit at all | cannot arise | refused at its row, as the other mistakes are, in rupees: "Row 1: nothing would be sold: one unit is worth ₹1,30,337."; "nothing would be bought: ..."; of a proposed fund, with its name |
| A proposed fund, when the row's units bring less than the funds take | cannot arise | "Reduce by ₹40,000", one click, beside "Allocate the remaining" for the other side |
| The plan's line under the strip, under Portfolio Actions and the holdings after the plan on the deck, and in the workbook | nets to zero, not yet allocated, or in need of funding | the same; and, where whole units are the reason: "Listed holdings trade in whole units, which leaves ₹60,000 less to invest than planned."; and, past ₹100, what the purchases leave: "₹69,663 of the purchases buys no whole unit and stays as cash.", or, where the plan leaves no money, "... buys no whole unit and is not invested." |
| With Rebalancing, while a Partial Rebalance has nothing typed yet | offered | the row is no mistake, but the mode's checks name it: "<holding> has no amount yet. Enter an amount or a percentage, or choose Retain." |
| With Rebalancing, while a proposed fund has no amount yet, with the cash tick or without | offered | the checks name it with the holding sold: "<holding>: the proposed fund <name> has no amount yet. Enter one, or remove the fund." |
| The AI Analyst's draft, where a cut or a purchase comes to no unit | made, and counted in its figures | not made; the panel says so once: "<holding>: the draft's cut of ₹50,000 is less than half of one unit (₹1,95,429), so nothing is sold." |
| An Exit and a Partial Rebalance | no choice of when | "When to sell": "As soon as long term" (as before), "Now", "In March, once long term", "Next financial year" |

Units are never typed.

## The rules

1. **What is typed is kept** as it was typed, an amount in paise or a percentage to two decimals, and is what the plan holds. Everything
   else is worked from it each time. A box typed in counts, also where the figure typed is the very one the box showed; a box only passed
   through with the Tab key changes nothing.
2. **A sale is a number of units.** What is typed for a sale becomes units at once, to the nearest 0.001, never more than held; a holding sold
   whole is every unit on file. The amount is then those units times the value of one unit: the market value of the holding over its units
   in the base file, which has no column for the NAV. So the amount worked can differ from the amount typed by up to half the value of
   0.001 unit, and an amount below that sells nothing.
3. **What trades on an exchange is sold and bought in whole units** (D487): shares, ETFs, bonds, REITs and InvITs. A part sale is the nearest
   whole unit, half a unit up, never more than held. A holding sold whole is every unit on file, a fraction included. A purchase is the whole
   units its amount pays for, and is worth those units (D510): in the row, in the holding after the plan, on the deck and in the workbook.
   The rest of the amount is in no holding, and is said once, past ₹100, in a sentence of its own: it stays as cash, but never more of it than
   the plan leaves over in all (D516). A plan typed to buy for more than it sells can leave less, or nothing: then the rest is not invested.
   Which holdings these are is read from the product class the matcher gives (`engine/match/exchange-traded.ts`), never from the name alone:
   the matcher gives an ETF as a mutual fund, so an ETF is known by the fund record it is matched to, or else by the file's own product. Not
   known: 0.001 unit, as a mutual fund.
4. **Money typed for the whole of a sale takes the whole of what its units come to,** in proposed funds, top-ups or new additions, at any size
   (D493), so a plan that nets to zero as typed nets to zero to the paisa; the row and the fund say which sum that is. A part of it is as
   typed; what is left is what the units leave. A row is refused only where its funds take more than what was typed and more than what the
   units come to, or where it comes to no unit (rule 11).
5. **A difference is never silent.** Where the funds are typed for another sum than whole units bring, by more than ₹100, the row says the money
   of its units in rupees, and by how much it falls short of the funds; one click mends it. The plan's line, on the screen, on the deck and in
   the workbook, never says "net to zero" then, and gives whole units as the reason where they are one: they make more than a twentieth
   of the balance, or a sale brings less than its funds take. The totals of sales and purchases are each the true ones.
6. **One fund in several accounts** ("All clients"): the units of the whole sale are shared by the units each account holds, by largest
   remainder, in whole units where the fund trades in those.
7. **After the plan** each holding has its units: held, less sold, plus bought. A mutual fund bought keeps its amount to the paisa; its units
   are that amount at the review's value of one unit. What goes in whole units is worth its units, before and after. A fund not held yet has
   no value of a unit on file: its amount only, with "units at the NAV of the day of purchase"; but a share or an ETF that is new to its
   client and held by another member has its units and their money at the value of one there. The money before the plan is the money after it
   and what is left over, to the paisa.
8. **Without units on file** (a PMS, an AIF, a deposit, a gap in the file) a holding is worked in rupees, as before, and the note says so once.
   So is a holding of which 0.001 unit is worth more than ₹100, such as a PMS given as one unit (D487): the note gives that reason. In a row
   over accounts with and without units each account takes its share by value first.
9. **The tax takes the plan's units** (`engine/tax/plan-tax.ts`), not a second conversion of its amount.
10. **"When to sell" moves no figure.** It is kept with the row for the plan in stages; left as it is, each unit is sold once it is long term.
11. **No unit is no action** (D507). A sale or a purchase whose figure comes to no unit at all is refused at its row, whatever its proposed funds
    are: less than half a share sold, less than one bought; of a mutual fund less than half of 0.001 unit. The row stays as typed, and as with
    every refused row the totals wait for it. A Partial Rebalance with nothing typed yet, or a proposed fund without an amount, is not
    refused (D511); but while there is one, With Rebalancing is not offered, and the files hold no plan and say why.
12. **What whole units alone leave over asks for nothing** (D510): the check "Tick ... or add a proposed fund" looks at the money the analyst
    left without a fund, not at what the sales or purchases in whole units leave.
13. **The AI Analyst's draft makes no cut of no unit** (D514). Before it takes a part of a holding or puts money into one, it asks the plan's own
    engine what that comes to. A cut of no unit is not made: the holding is retained, its reasons say why, and the money released and
    placed, the number of sales, the fund houses after and the slide follow. A purchase of no unit is not made: its money is unplaced; an
    Exit left with no fund to go into is retained, as any other is (OD-14). Of a fund nobody holds no one can tell: as drafted. A draft
    without such a cut is the same as before, to the character. A cut the draft places whole is placed to the paisa: what the amounts of its
    funds round short goes to the largest that has room for it under its caps, or else to the last one placed, so that the plan nets to zero as
    the draft does.

Money at the workbook and on Portfolio Actions is the money the units come to, so the rows add up to the totals beside them. Portfolio Actions
stays in amounts: it has no new column.
The amounts of its rows and proposed funds are rounded and grouped as the totals under them, by the one function, so a printed amount can differ
by 0.01 from before: 0.075 prints 0.08, where it printed 0.07.

## Worked by hand (invented figures)

- **One fund in two accounts,** 4,000.125 and 1,000.375 units at Rs 250 a unit: Rs 10,00,031.25 and Rs 2,50,093.75, together
  Rs 12,50,125.00. Typed as Rs 5,00,050.00 or as 40.00%: 2,000.200 units, 1,600.050 from the first and 400.150 from the second.
- **An amount that is no whole number of thousandths:** Rs 1,00,000.00 in 1,234.5678 units, Rs 81.00 a unit. Rs 33,333.33 typed is 411.523
  units, worth Rs 33,333.37; 823.0448 units worth Rs 66,666.63 stay. A proposed fund typed as Rs 33,333.33 takes the Rs 33,333.37.
- **A new addition typed as 5%** for a client whose portfolio is Rs 7.00 Crore: Rs 0.35 Crore.
- **A share,** 50 at Rs 1,30,000. Rs 9,70,000 typed is 7.46 of them: 7 are sold, Rs 9,10,000. A proposed fund typed as Rs 9,70,000 takes those
  Rs 9,10,000, and the plan nets to zero. One typed as Rs 9,50,000 takes Rs 40,000 more than the sale brings: the row, the plan's line, the
  deck and the workbook say so. Rs 10,00,000 typed is 7.69 of them: 8, Rs 10,40,000; with Rs 9,50,000 in a fund, Rs 90,000 is left where
  Rs 50,000 was to stay.
- **An ETF bought in three lots,** 4,000 units at Rs 100, 3,500 at Rs 160 and 2,500 at Rs 220, now Rs 250 a unit. Rs 20,00,100 typed is
  8,000.4 units: 8,000 are sold, Rs 20,00,000, the oldest first: 4,000, 3,500 and 500. The tax slide, Portfolio Actions and the workbook
  read these 8,000 units: Rs 9,15,000 long term, Rs 15,000 short term, a tax of Rs 1,01,750 and Rs 1,05,820 with cess.

- **Shares bought,** Rs 1,30,337 each, 40 held (Rs 52,13,480): Rs 2,00,000 typed is 1, Rs 1,30,337, and Rs 69,663 is over; 41 are held,
  Rs 53,43,817. Beside a sale of Rs 2,00,000 the Rs 69,663 stays as cash; beside one of Rs 1,50,000.25, Rs 19,663 of it; without a sale it is
  not invested. Rs 1,30,336.99 is refused. Rs 60,000 of a sale of them is 0.46 of one, and is refused.
- **A sale into a REIT held,** Rs 384.72 a unit: of Rs 5,00,000 released, 1,299 units, Rs 4,99,751.28, and Rs 248.72 stays as cash.

## The workbook

The Portfolio Rebalancing sheet has, under the plan, one line for each holding it changes: units held, value per unit, folio, units sold, units
bought, units left, and a note where there are none. "% Allocation" is filled in for a new addition too, and one line says what the
percentages are of: "% Allocation is a share of the holding; for a New Addition, of the portfolio of the client it names." The money of an
Exit, of a row typed as a percentage and of the totals has every digit of what the units come to, as the money typed always had; before,
these cells held the screen's two decimals. "% Allocation" is the percentage that money is of the holding (or, beside a proposed fund, of the
money released), never the one typed: 7 of 40 shares print 17.50, also where 18.61 was typed; Portfolio Actions prints the same one beside a
proposed fund. A line under the units says which holdings are worked in whole ones, and there the line on the units promises 0.001 unit for a
fund's units only.

## Decisions (the Moderator's; the owner can overturn each)

1. D467: each percentage box says in plain words what it is of, as in the table above. A new addition has no holding of its own, so its
   percentage is of the portfolio of the client it names.
2. D478: a top-up's percentage stays a percentage of the holding, as on the current dashboard (D75 stands).
3. D481: the box that counts is marked, and a box typed in counts even with the figure it showed; the empty form asks for either; a
   percentage may be typed with its sign; a refused text goes when the other box writes over it.
4. D483: the March choice reads "In March, once long term", because it sells nothing earlier than its date in March, and a unit still short
   term then waits for the next year.
5. The sentence "Type an amount or a percent, not both." (D115) is gone: with both boxes filled, the one typed last counts.
6. While a figure is typed the other box shows the percentage of the base; once the box is left it shows the money of the units. The two
   differ in print only where the holding's step, 0.001 unit or a whole one, is worth more than the screen's last decimal. The units under
   the amount leave while another figure is typed and come back worked from it.
7. An action changed from a partial sale to a top-up, or back, keeps the figure as typed; changed to Retain or to a top-up, the row loses
   its "When to sell".
8. D487: what trades on an exchange is bought and sold in whole units, and a holding of which 0.001 unit is worth more than ₹100 is worked in
   rupees (rules 3 and 8). D492: the builder's choices of the first hand-back stand.
9. D493: money typed for the whole of a sale takes the whole of what its units come to, at any size; where the funds are typed for another
   sum, the difference is said at the row, in the plan's line, on the deck and in the workbook (rules 4 and 5).
10. D507: a sale or a purchase that comes to no unit is refused at its row (rule 11).
11. D510: a purchase follows its units, as a sale does; what buys no whole unit stays as cash, is said once, and needs no tick (rules 3, 7
    and 12). One client's accounts of a fund buy whole units together, so that no account's fraction is lost to the client.
12. D511: a Partial Rebalance with nothing typed yet, or a proposed fund without an amount, is no mistake at its row; the checks of With
    Rebalancing name it (rule 11).
13. D514: the AI Analyst's draft writes no row that comes to no unit, and its panel says once what it leaves out (rule 13).
14. D516: no sentence names cash that the plan does not leave (rule 3), and no page names two sums of it: with the cash tick on, what is kept is
    said as one sum, and the sentence on whole units says what of the purchases buys none.

## Not done here

- No order, no cut-off time, no stamp duty and no exit load is worked: the units are those of the review's values, not of a transaction.
- The units bought of a fund not held yet, and the units after a switch between plans of one fund: the NAV of the day is not in the file.
- "When to sell" changes nothing yet outside the plan in stages.
- An ETF that neither a fund record nor the file's product gives as one is worked to 0.001 unit. The minimum lot of a bond, a REIT or an
  InvIT is not on file: one unit is the step for each.
- The current dashboard keeps its plan in amounts.

## Tests

`tests/unit/engine/scenario.test.ts` (hand figures; over 2,000 generated plans with awkward units and shares; 1,000 sales whose money is typed
again and nets to zero; 6,000 plans of `tests/helpers/plans-by-amount.ts`, whose funds are typed as amounts beside sales of 0.1 to 3 units: none
throws, every holding is worth its units, and the money before is the money after and the cash), `tests/unit/match/exchange-traded.test.ts` and
`tests/unit/engine/plan-units.test.ts` (which holdings, and their step), `tests/unit/views/worksheet-vm.test.ts` (the boxes, the units, the
plan's line, the checks of the mode, the workbook's sheet by hand; over 1,500 generated plans, that each percentage is that of the amount beside
it; over 2,000, that the cash named is there and is named in one sum), `tests/exports/pptx/plan-whole-units.test.ts` (plans through the tax
slide, Portfolio Actions, the holdings after the plan and the workbook), `tests/unit/ai-analyst/plan.test.ts` (the draft by hand, and over
2,000 generated books: its plan is never refused, and its figures are those of its rows), `tests/unit/ui/s6-rebalancing-render.test.ts`,
`tests/unit/ui/store-scenario.test.ts`, `tests/unit/tax/plan-tax.test.ts` (the plan's own units), and `tests/browser/worksheet.cdp.mjs` in the
built page by keyboard.
