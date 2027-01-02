// CR-0074 (D482): the units of a purchase without a price (a switch-in, as a rule), worked out as the rest of the units on
// file. The owner, 30 Dec 2026: "Tax calculation and rebalancing should always be done on number of units".
//
//   units of the purchase = units on file + units sold since - units of the other purchases
//   its price             = its amount / those units (the cost of a unit, stamp duty included, as for any other row)
//
// This is arithmetic on a COMPLETE history: a unit bought before the file begins, or a bonus that is not in it, would be given
// to this purchase. So the rule holds only where all of this is true, and lots.ts keeps the rupee ledger otherwise:
//   - exactly one purchase has no price, and every sale has a price and an amount (else the units cannot be told apart);
//   - no row of the fund has a type that is not known (a dividend reinvestment among them: it may have moved units), and
//     every holding of the fund has units and an invested value on file;
//   - it is not a share (`shares`): a bonus or a split of a share is common, and the file often does not show it;
//   - the rest is above zero;
//   - the price is within reason: not more than a quarter below the lowest price of the fund's other rows (purchases and sales:
//     the lowest divided by 1.25), nor above 1.25 times the highest of them and of the value of one unit today. Units the file does not
//     show (a split, a bonus) make the price too low, and they lower today's value of a unit too, so today's value is no
//     floor here (after the last row it is one below, widened by the years). Where the fund has no other row, every unit on file is this purchase's and there is nothing to compare: the
//     cost below decides alone;
//   - the price also agrees with the rows nearest in date, the one before and the one after it (after the last of them: the value
//     of one unit today): within 1.25 times either way for the same day, and wider by REST_PRICE_YEAR for each year between. In a
//     fund held for ten years the lowest price of all is no test of this year's purchase (review V-293, follow-up 1);
//   - lots.ts then runs the ledger with it: no sale beyond the units held at its date, and the cost of the lots still open
//     within 1% (REST_COST_BAND, the ledger's own band) of the invested value. Missing purchases fail here: their cost is in
//     the invested value and not in the file.
// The price of the other scheme of a switch is never read: it is no price of this fund. A small bonus, or a purchase of
// under 1% of the cost, or reinvested units, that are not in the file can pass these tests (KI-601). Pure.

import type { Transaction } from '../../model/transactions.ts';
import type { DayNumber } from '../../model/value.ts';

/** The purchase, the units it gets and the cost of a unit that gives. */
export type UnitsRest = { row: Transaction; day: DayNumber; units: number; price: number };

/**
 * Why the units of a purchase without a price could not be worked out: several such purchases; a sale without a price or an
 * amount; a history or a portfolio file that is not complete (a row of unknown type, a blank, purchases missing); a price
 * that is not believable (the rest at or below zero among them); or a share.
 */
export type UnitsRestWhy = 'several' | 'sale' | 'incomplete' | 'price' | 'share';

/** The price may be this many times above the highest, or below the lowest, of the prices it is compared with. */
export const REST_PRICE_BAND = 1.25;
/** How much wider that is for each year between the purchase and the row it is compared with. */
export const REST_PRICE_YEAR = 1.4;
/** The cost of the open lots agrees with the invested value within this share (the band the ledgers reconcile within). */
export const REST_COST_BAND = 0.01;

const EPS = 1e-9;
const YEAR = 365.25;
/** Is the price believable beside the rows nearest in date: the one before, the one after? */
function besideNearest(day: DayNumber, price: number, rows: ReadonlyArray<{ day: number; price: number }>): boolean {
  return [-1, 1].every((way) => {
    const side = rows.filter((r) => (r.day - day) * way >= 0);
    if (side.length === 0) return true;
    const gap = Math.min(...side.map((r) => Math.abs(r.day - day))), band = REST_PRICE_BAND * REST_PRICE_YEAR ** (gap / YEAR);
    return side.filter((r) => Math.abs(r.day - day) === gap).every((r) => price >= r.price / band && price <= r.price * band);
  });
}
const sum = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);

/**
 * The rule on the trades of one ledger to the as-on date (`asOn`). `units`, `invested` (rupees) and `value` (rupees) are those of the
 * portfolio file for the same holdings, null where one of them has none; `partial`: the history holds what cannot be placed;
 * `shares`: the holding is a company's shares.
 */
export function unitsRestOf(trades: readonly Transaction[], file: { asOn: DayNumber; units: number | null; invested: number | null; value: number | null; partial: boolean; shares: boolean }): { rest: UnitsRest } | { why: UnitsRestWhy } {
  const px = (t: Transaction): number | null => (t.price.kind === 'value' && t.price.v > 0 ? t.price.v : null);
  const amount = (t: Transaction): number => Math.abs(t.amountRupees);
  const buys = trades.filter((t) => t.direction === 'in'), sales = trades.filter((t) => t.direction === 'out');
  const open = buys.filter((t) => px(t) === null);
  if (open.length !== 1) return { why: 'several' };
  if (sales.some((t) => px(t) === null || amount(t) <= EPS)) return { why: 'sale' };
  if (file.shares) return { why: 'share' };
  const row = open[0]!;
  if (file.partial || file.units === null || file.invested === null || amount(row) <= EPS) return { why: 'incomplete' };
  const unitsOf = (xs: readonly Transaction[]): number => sum(xs.map((t) => amount(t) / px(t)!));
  const units = file.units + unitsOf(sales) - unitsOf(buys.filter((t) => t !== row));
  if (!(units > EPS)) return { why: 'price' };
  const price = amount(row) / units;
  const rows = [...buys, ...sales].filter((t) => t !== row).map((t) => ({ day: t.day as number, price: px(t)! })), others = rows.map((r) => r.price);
  if (others.length > 0) {
    const today = file.value !== null ? file.value / file.units : 0;
    if (price < Math.min(...others) / REST_PRICE_BAND || price > Math.max(today, ...others) * REST_PRICE_BAND) return { why: 'price' };
    if (!besideNearest(row.day, price, today > 0 ? [...rows, { day: file.asOn, price: today }] : rows)) return { why: 'price' };
  }
  return { rest: { row, day: row.day, units, price } };
}
