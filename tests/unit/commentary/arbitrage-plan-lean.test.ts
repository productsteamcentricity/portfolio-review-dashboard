// covers: CR-0076 D490
// W-304: whether a plan leans to a sector (exports/pptx/screen-deck.ts deckPlans; the Snapshot and the Observations then do not say "choose the next
// fund outside it"). A plan leans to a sector where the shares held have more of it after the plan, or where a fund the plan adds to has more
// of it inside its shares than they have. An arbitrage fund's shares are cash, so it leans to none, and its cash is no part of the shares held
// (D530). The invented world of tests/helpers/arbitrage-world.ts, by hand: of the 4.6 Crore of shares of BOOK Bank is 2.7 (58.70%), IT 1.3
// (28.26%) and Auto 0.6 (13.04%); Theta Arbitrage's shares are 50, 30 and 20, all of Hotel Aggressive's are Bank and all of Sierra
// Arbitrage's, whose record cannot be split, IT.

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

  test('money from the bond fund into Theta Arbitrage leans to nothing, though its shares hold more IT and Auto than the shares held', () => {
    assert.deepEqual(SECTORS.map(adviser(BOOK, at(BOOK, { [DELTA]: 2, [THETA]: 3 }))), [false, false, false]);
  });
  test('money from a fund of shares leans as the sale alone does: the shares left are the same with the bond fund in its place', () => {
    /* 1.5 of Papa sold: Bank 1.95 of 3.1 = 62.90%, IT 27.42%, Auto 9.68% */
    for (const into of [{ [THETA]: 3.5 }, { [DELTA]: 4.5 }]) assert.deepEqual(SECTORS.map(adviser(BOOK, at(BOOK, { [PAPA]: 1.5, ...into }))), [true, false, false]);
  });

  test('another fund still leans: by what it holds, and by the share after the plan', () => {
    /* Bank 2.76 of 4.66 = 59.23%; Hotel, which the plan adds to, is all Bank */
    assert.deepEqual(SECTORS.map(adviser(BOOK, at(BOOK, { [DELTA]: 0.9, [HOTEL]: 1.1, [THETA]: 4 }))), [true, false, false]);
    /* the bond fund's money into Quebec: Bank 3.3 of 5.6 = 58.93%, IT 1.7 = 30.36%, Auto 10.71% */
    assert.deepEqual(SECTORS.map(adviser(BOOK, at(BOOK, { [DELTA]: 2, [QUEBEC]: 2 }))), [true, true, false]);
  });

  test('an arbitrage fund whose record cannot be split counts as held, and leans as its shares do', () => {
    /* 1.0 more of Papa beside it: IT from 2.0 of 5.3 = 37.74% to 2.37 of 6.37 = 37.21%, less, and Sierra's shares are all IT. Bank from 50.94%
       to 50.24%, less; Auto from 11.32% to 12.56% */
    const book = [...BOOK, arbRow(SIERRA, 1)];
    assert.deepEqual(SECTORS.map(adviser(book, at(book, { [PAPA]: 4, [DELTA]: 0.9, [SIERRA]: 1.1, [THETA]: 3 }))), [false, true, true]);
  });

  test('the AI Analyst\'s draft reads the funds the same way', () => {
    const r = arbRun(BOOK), plan = (to: string, sector: string) => deckPlans({ review: r.review, lookthrough: r.result, scenario: { after: null, aiAnalyst: { recs: [
      { action: 'Exit', members: [{ id: idOf(r, DELTA) }], destinations: [{ kind: 'Top-Up', name: to, holdingIds: [idOf(r, to)], amcKey: 'x', amc: 'X' }] },
    ] } } } as unknown as Inp, ['C-40'])[0]!.shift!.leansTo(sector);
    /* Theta's shares are 30 of IT, against 28.26 of the shares held: as held it would lean */
    assert.deepEqual([plan(THETA, 'IT'), plan(HOTEL, 'Bank')], [false, true]);
  });
});
