// covers: CR-0076 D490
// W-304: whether a plan leans to a sector (exports/pptx/screen-deck.ts deckPlans; the Snapshot and the Observations then do not say "choose the next
// fund outside it"). A plan leans to a sector where the equity holds more of it after the plan, or where a fund the plan adds to has more of it
// inside its shares than the equity has. An arbitrage fund's shares are cash, so it leans to none. The invented world of
// tests/helpers/arbitrage-world.ts, by hand: Bank is 45.76% of the equity of BOOK (2.7 of 5.9 Crore), 50% of Theta Arbitrage's shares and all
// of Hotel Aggressive's; IT is 22.03% of the equity and all of Sierra Arbitrage's, whose record cannot be split.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckPlans } from '../../../app/src/exports/pptx/screen-deck.ts';
import { arbRow, arbRun, BOOK, DELTA, HOTEL, PAPA, QUEBEC, SIERRA, THETA } from '../../helpers/arbitrage-world.ts';

type Inp = Parameters<typeof deckPlans>[0];
type Book = Parameters<typeof arbRun>[0];
/** The same rows with other values, Crore, so that each holding keeps its identity. */
const at = (book: Book, cr: Record<string, number>): Book => book.map((r) => (cr[r.name] === undefined ? r : { ...r, mv: cr[r.name]! * 1e7 }));
const idOf = (r: ReturnType<typeof arbRun>, name: string): string => r.review.holdings.find((h) => h.instrumentName === name)!.id;

/** The adviser's plan that turns `before` into `then`, as the deck reads it. */
function adviser(before: Book, then: Book): (sector: string) => boolean {
  const a = arbRun(before), b = arbRun(then), value = (r: ReturnType<typeof arbRun>, id: string): number => { const h = r.review.holdings.find((x) => x.id === id)!; return h.cmv.kind === 'value' ? h.cmv.v : 0; };
  assert.deepEqual(a.review.holdings.map((h) => h.id), b.review.holdings.map((h) => h.id), 'the same holdings before and after');
  const changes = a.review.holdings.map((h) => ({ holdingId: h.id, before: value(a, h.id), after: value(b, h.id) }));
  const after = { plan: { rows: [] }, outcome: { after: b.review.holdings, changes, totals: b.review.totals }, curScope: a.family, postScope: b.family, postHoldings: b.result.holdings };
  const plan = deckPlans({ review: a.review, lookthrough: a.result, scenario: { after, aiAnalyst: null } } as unknown as Inp, ['C-27'])[0]!;
  return plan.shift!.leansTo;
}

describe('CR-0076: a plan that adds to an arbitrage fund leans to no sector', () => {
  const SECTORS = ['Bank', 'IT', 'Auto'];

  test('the adviser\'s plan: money from the bond fund, or from Papa, into Theta Arbitrage leans to nothing, though its shares hold more of each sector', () => {
    assert.deepEqual(SECTORS.map(adviser(BOOK, at(BOOK, { [DELTA]: 2, [THETA]: 3 }))), [false, false, false]);
    assert.deepEqual(SECTORS.map(adviser(BOOK, at(BOOK, { [PAPA]: 1.5, [THETA]: 3.5 }))), [false, false, false]);
  });

  test('another fund still leans: by what it holds, also where the cash of Theta makes the share of the sector smaller, and by the share after the plan', () => {
    /* Bank 2.76 of 7.26 = 38.02%, less than now; Hotel, which the plan adds to, is all Bank */
    assert.deepEqual(SECTORS.map(adviser(BOOK, at(BOOK, { [DELTA]: 0.9, [HOTEL]: 1.1, [THETA]: 4 }))), [true, false, false]);
    /* the bond fund's money into Quebec: Bank 3.3 of 6.9 = 47.83%, IT 1.7 of 6.9 = 24.64%, Auto less */
    assert.deepEqual(SECTORS.map(adviser(BOOK, at(BOOK, { [DELTA]: 2, [QUEBEC]: 2 }))), [true, true, false]);
  });

  test('an arbitrage fund whose record cannot be split counts as held, and leans as its shares do', () => {
    /* IT from 2 of 6.6 = 30.30% to 2.07 of 7.32 = 28.28%: less, and Sierra's shares are all IT */
    const book = [...BOOK, arbRow(SIERRA, 1)];
    assert.deepEqual(SECTORS.map(adviser(book, at(book, { [DELTA]: 1.9, [SIERRA]: 1.1, [THETA]: 3 }))), [false, true, false]);
  });

  test('the AI Analyst\'s draft reads the funds the same way', () => {
    const r = arbRun(BOOK), plan = (to: string) => deckPlans({ review: r.review, lookthrough: r.result, scenario: { after: null, aiAnalyst: { recs: [
      { action: 'Exit', members: [{ id: idOf(r, DELTA) }], destinations: [{ kind: 'Top-Up', name: to, holdingIds: [idOf(r, to)], amcKey: 'x', amc: 'X' }] },
    ] } } } as unknown as Inp, ['C-40'])[0]!.shift!.leansTo('Bank');
    assert.deepEqual([plan(THETA), plan(HOTEL)], [false, true]);
  });
});
