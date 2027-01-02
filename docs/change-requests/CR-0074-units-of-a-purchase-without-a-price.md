# CR-0074: the units of a purchase without a price (new dashboard)

- **Asked:** the product owner, 30 Dec 2026: "Tax calculation and rebalancing should always be done on number of units".
- **Status:** in review (W-331, branch `feat/tax-switch-units`, 1 Jan 2027; planned as W-302). **It changes a calculation:** merged only with the
  financial review's GO and the owner's yes.
- **Scope:** the new dashboard's tax lots, and so every reader of them: section 7, the tax of a plan ([CR-0063](CR-0063-deck-tax-impact.md),
  [CR-0066](CR-0066-plan-tax-screen-workbook.md), [CR-0067](CR-0067-plan-in-stages.md)), the slides and the workbook. The current dashboard, `data/` and the
  insights bundle are untouched.

Every name and figure here is invented.

## What was wrong

The transactions file gives a purchase as an amount and a price; the units are the one over the other. A switch-in, as a rule, has no price. One such row put the
whole holding on a ledger of rupees: each purchase was worth its share of the cost, at the holding's average gain, so the split between long and short term was
only approximate, and the unit columns were empty.

## The rule (D482)

Where exactly **one** purchase of a fund has no price, its units are the rest:

    units on file + all units sold - units of the other purchases

and the cost of its unit is its amount over those units (stamp duty included, as in any other row). The holding is then on units like every other: first in, first
out, each purchase at its own cost and its own holding period.

The arithmetic is right only on a complete history: units bought before the file begins, or a bonus that is not in it, would be given to this purchase. So the
holding stays on value, as before, unless all of this is true:

1. one purchase has no price, and every sale has a price and an amount;
2. no row of the fund is of a type that is not known (a dividend reinvestment is such a row), none is a bonus, a transfer in or the switch-in of a possible merger, and
   every holding of the fund has its units and its invested value on file;
3. the rest is above zero;
4. **the price is within reason:** at least the lowest price of the fund's other purchases and sales divided by 1.25, and at most 1.25 times the highest of them and
   of today's value of a unit. Units that are missing (a bonus, a split) only ever make the price too low, and they lower today's value too, so today's value
   is a ceiling and never the floor. With no other row there is nothing to compare: every unit on file is this purchase's, and test 5 decides;
   **And it agrees with the rows nearest in date** (added 2 Jan 2027, review V-293): with the one before and the one after the purchase, and after the last of them with today's value of a unit, within
   1.25 times for the same day, widened by 1.4 times for each year between. Example: 10,000 units at ₹50 in 2016, a bonus of one for one in 2019 that is not in the file, a switch-in of 10,000 units at
   ₹250 in March 2026, now ₹260. The rest would be 20,000 units at ₹125: above 50 / 1.25, and the cost agrees, but seven months later a unit is worth ₹260. Refused: the holding stays on value;
5. no sale takes more units than were held, and **the cost of the lots still open is the invested value within 1%** (the band the ledgers use). A purchase that is
   missing from the file fails here: its cost is in the invested value and not in the file;
6. it is not a company's share: a bonus or a split of a share is common and often not in the file.

The price of the other scheme of the switch is never read. Folios that tell holdings apart have each their own rest; a fund on two rows with nothing to tell them
apart has one, shared by units (OD-15).

## Worked by hand

As on 30 Sep 2026, an equity fund, 20,000 units on file, invested ₹25,00,000, worth ₹32,00,000 (₹160 a unit).

| Purchase | Amount | Price | Units | Value | Gain | Term |
|---|---|---|---|---|---|---|
| 10 Jan 2024 | ₹10,00,000 | ₹100 | 10,000 | ₹16,00,000 | ₹6,00,000 | long (over 12 months) |
| 1 Mar 2026, switch-in | ₹15,00,000 | none | 20,000 + 0 - 10,000 = **10,000**, so ₹150 | ₹16,00,000 | ₹1,00,000 | short |

₹150 is between 100 / 1.25 = 80 and 160 x 1.25 = 200, and 10,00,000 + 15,00,000 is the invested value.

| | On value (before) | On units (now) |
|---|---|---|
| Long term: value, gain | ₹12,80,000, ₹2,80,000 | ₹16,00,000, ₹6,00,000 |
| Short term: value, gain | ₹19,20,000, ₹4,20,000 | ₹16,00,000, ₹1,00,000 |
| All sold: tax with cess | 19,375 + 84,000, + 4% = ₹1,07,510 | 59,375 + 20,000, + 4% = ₹82,550 |
| Half sold: tax with cess | 19,375 + 14,000, + 4% = ₹34,710 | 59,375, + 4% = ₹61,750 |

(Long term at 12.5% above ₹1,25,000, short term at 20%.) The total gain is the same; its terms are not. The tax can rise or fall.

## The count before the code

On the books the repository's tax, integration and deck tests build (201 books, 1,229 holdings): 53 holdings were on value for this reason, 4 different ones. In 2 of the 4 (51 of the 53)
there is one such purchase, and it is the only purchase: the rule applies and no amount moves, the units are shown. The other 2 have two such purchases and stay.

No such book mixes a purchase with a price and one without, so the rule was tried on answers that are known: in each of the 484 different holdings whose units agree, one price at a
time was hidden and the units compared with the true ones.

| Tried | Cases | Rule used | Units right |
|---|---|---|---|
| The only purchase, history complete | 332 | 327 | 327 |
| One of several purchases, history complete | 457 | 392 | 392 |
| Another purchase missing from the file | 1,108 | 15 | 7; in the other 8 the missing row is under 1% of the cost, or a bonus row |
| A bonus of one for one missing | 430 | 2 | 0 |
| A bonus of one for two missing | 430 | 23 | 0 |
| A bonus of one for ten missing | 430 | 228 | 0 |

A missing purchase is caught; a missing bonus is not always (KI-601), which is why shares are left out. With a band of 1.5 in place of 1.25, 28 more complete holdings would be on units, one of them
wrongly (its file sells more than it holds), and twice as many of the one-for-two bonuses would pass.

The review's 1,100 random books (V-293), before and after the test of the nearest dates: of 100 complete books the rule is used in 82, all right, both times. Incomplete books it still
accepts: a bonus of one for ten 55, now 45; one for five 39, now 30; one for two 12, now 5; one for one 11, now 6; reinvested units without cost 33, now 20; an old purchase of 0.95% of the cost 57, now 55.
With the test of the nearest dates alone all 100 complete books would be used, but also 28 of the one for two and 19 of the one for one: both tests stay, and a complete book that is refused stays on
value as before (an old switch-in of a fund that has risen many times since, for one). In the incomplete books that pass, the new tax is nearer the truth than the old one far more often than not; but where a sale is in the file the old way gave no figure, and the new one can be wrong. So every place says
that the file is taken as complete.

## What is said

- **Section 7:** one note names the holdings and says how the units were worked out. A holding that stays on value has its reason: more than one purchase, or a sale, has no price, so the
  units of each cannot be told apart; or the file may not show every purchase, bonus or split.
- **Slides:** one sentence each on Taxation: Holding Detail, Cost and Tax Impact, and What to Sell, and When.
- **Workbook, "Tax of the plan", and the same block of section 6:** in the note of the sale, and in the paragraph on how the estimate is made.

## What does not move

Books without such a purchase: every lot record of six books (41 holdings) is the same to the last digit from the old engine and the new.

## Limits

- **KI-601:** a bonus (mostly a small one, or one with no other row near in date), reinvested units without cost, or a purchase of under 1% of the cost, that is not in the file can pass the tests, and its units are given to this purchase.
- **Realised gains worked from the transactions file** (E-141) keep their own ledger: a sale that reaches such a purchase is still "not computed". Nothing is taken from there into the open lots.
- **The current dashboard** keeps the value ledger.

## Changes

`app/src/engine/tax/units-rest.ts` (new: the rule), `lots.ts` (the one place that uses it), `plan-tax.ts` and `plan-stages.ts` (they hand the fact on), the views `tax-vm.ts`, `plan-tax-vm.ts`,
`plan-tax-detail.ts` and `plan-stages-vm.ts` (the words). Tests: `tests/unit/tax/units-rest.test.ts` (new), and one each in `fifo-lots`, `c34-taxation`, `c39-plan-tax` and `plan-tax-sheet`. The
on-value book of the plan's tax (`tests/helpers/plan-tax-book.ts`) now has two switch-ins without a price, so it still shows what it was made for; its figures are unchanged.
