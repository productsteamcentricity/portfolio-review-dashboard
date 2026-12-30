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
| An Exit and a Partial Rebalance | no choice of when | "When to sell": "As soon as long term" (as before), "Now", "In March, once long term", "Next financial year" |

Units are never typed.

## The rules

1. **What is typed is kept** as it was typed, an amount in paise or a percentage to two decimals, and is what the plan holds. Everything
   else is worked from it each time. A box typed in counts, also where the figure typed is the very one the box showed; a box only passed
   through with the Tab key changes nothing.
2. **A sale is a number of units.** What is typed for a sale becomes units at once, to the nearest 0.001, never more than held; a holding sold
   whole is every unit on file. The amount is then those units times the value of one unit: the market value of the holding over its units
   in the base file, which has no column for the NAV. So the amount worked can differ from the amount typed by less than the value of
   0.001 unit.
3. **Nobody is refused for that difference.** A row is accepted or refused on what was typed. Money typed to take the whole of a sale, in
   proposed funds, top-ups or new additions, takes the whole of what the units come to, so a plan that nets to zero as typed nets to zero
   to the paisa. A part of it is as typed; what is left is what the units leave.
4. **One fund in several accounts** ("All clients"): the units of the whole sale are shared by the units each account holds, by largest remainder.
5. **After the plan** each holding has its units: held, less sold, plus bought. What is bought keeps its amount to the paisa; its units are
   that amount at the review's value of one unit. A fund not held yet has no value of a unit on file: its amount only, with "units at the
   NAV of the day of purchase".
6. **Without units on file** (a PMS, an AIF, a deposit, a gap in the file) a holding is worked in rupees, as before, and the note says so once.
   In a row over accounts with and without units each account takes its share by value first.
7. **The tax takes the plan's units** (`engine/tax/plan-tax.ts`), not a second conversion of its amount.
8. **"When to sell" moves no figure.** It is kept with the row for the plan in stages; left as it is, each unit is sold once it is long term.

Money at the workbook and on Portfolio Actions is the money the units come to, so the rows add up to the totals beside them. Portfolio Actions
stays in amounts: it has no new column.

## Worked by hand (invented figures)

- **One fund in two accounts,** 4,000.125 and 1,000.375 units at Rs 250 a unit: Rs 10,00,031.25 and Rs 2,50,093.75, together
  Rs 12,50,125.00. Typed as Rs 5,00,050.00 or as 40.00%: 2,000.200 units, 1,600.050 from the first and 400.150 from the second.
- **An amount that is no whole number of thousandths:** Rs 1,00,000.00 in 1,234.5678 units, Rs 81.00 a unit. Rs 33,333.33 typed is 411.523
  units, worth Rs 33,333.37; 823.0448 units worth Rs 66,666.63 stay. A proposed fund typed as Rs 33,333.33 takes the Rs 33,333.37.
- **A new addition typed as 5%** for a client whose portfolio is Rs 7.00 Crore: Rs 0.35 Crore.

## The workbook

The Portfolio Rebalancing sheet has, under the plan, one line for each holding it changes: units held, value per unit, folio, units sold, units
bought, units left, and a note where there are none. "% Allocation" is filled in for a new addition too, and one line says what the
percentages are of: "% Allocation is a share of the holding; for a New Addition, of the portfolio of the client it names."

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
   differ in print only where 0.001 unit is worth more than the screen's last decimal. The units under the amount leave while another
   figure is typed and come back worked from it.
7. An action changed from a partial sale to a top-up, or back, keeps the figure as typed; changed to Retain or to a top-up, the row loses
   its "When to sell".

## Not done here

- No order, no cut-off time, no stamp duty and no exit load is worked: the units are those of the review's values, not of a transaction.
- The units bought of a fund not held yet, and the units after a switch between plans of one fund: the NAV of the day is not in the file.
- "When to sell" changes nothing yet outside the plan in stages.
- The current dashboard keeps its plan in amounts.

## Tests

`tests/unit/engine/scenario.test.ts` (hand figures; over 2,000 generated plans with awkward units; 1,000 sales whose money is typed again and
nets to zero), `tests/unit/views/worksheet-vm.test.ts` (the boxes, the units, the workbook's sheet by hand),
`tests/unit/ui/s6-rebalancing-render.test.ts`, `tests/unit/ui/store-scenario.test.ts`, `tests/unit/tax/plan-tax.test.ts` (the plan's own
units), and `tests/browser/worksheet.cdp.mjs` in the built page by keyboard.
