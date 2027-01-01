// covers: CR-0076 D490 E-45 E-114
// CR-0076 (D527): the tables print a market cap as a share of the equity look-through, in which the cash of arbitrage funds is a line of its
// own. What JUDGES the mix of sizes reads the shares alone, share / (100 less that cash): the glance, the SWOT, the Snapshot's card, its
// strip of what the plan changes, and the line of the Asset Allocation slide. By hand, on the invented funds of
// tests/helpers/arbitrage-world.ts; 65 of Theta Arbitrage are cash:
//   mid caps    Mike 4, Delta 1, Theta 5     base 4 + 3.25 = 7.25    6.62 / 36.41 / 12.14 and cash 44.83    of the shares 12 / 66 / 22
//   large caps  Quebec 1, Delta 1, Theta 9   base 1 + 5.85 = 6.85    14.60 and cash 85.40                   of the shares 100
//   debt only   Delta 3, Theta 2             base 1.3, all of it cash: nothing is said about sizes

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { OverviewVM } from '../../../app/src/views/overview-vm.ts';
import { deckAssetInsight } from '../../../app/src/commentary/insight-lines.ts';
import { snapshotDesign, type DesignSources, type SnapshotDesign } from '../../../app/src/commentary/snapshot-design.ts';
import { SWOT_QUADRANTS, swotOf, type SwotBook } from '../../../app/src/observations/swot.ts';
import { equityVM } from '../../../app/src/views/lookthrough.ts';
import { glanceVM, swotBookOf, type SwotInputs } from '../../../app/src/views/swot-vm.ts';
import { arbRow, arbRun, BOOK, BOOK_WITHOUT, DELTA, HOTEL, MIKE, PAPA, QUEBEC, SIERRA, THETA } from '../../helpers/arbitrage-world.ts';

type Book = Parameters<typeof arbRun>[0];
const MID = [arbRow(MIKE, 4), arbRow(DELTA, 1), arbRow(THETA, 5)], LARGE = [arbRow(QUEBEC, 1), arbRow(DELTA, 1), arbRow(THETA, 9)], DEBT = [arbRow(DELTA, 3), arbRow(THETA, 2)];
const without = (b: Book): Book => b.filter((r) => r.name !== THETA);

const figure = (v: number, text = `${v.toFixed(2)}%`) => ({ key: 'x', value: { kind: 'value', v }, display: { text, marker: null } });
const overview = {
  charts: { asset: { slices: [{ category: 'Equity', pct: figure(60) }, { category: 'Debt', pct: figure(40) }] } },
  kpis: [['cmv', 12], ['invested', 10], ['gain', 2], ['absReturn', 20]].map(([id, v]) => ({ id, figure: figure(v as number) })),
  allocation: { rows: [{ kind: 'asset', label: 'Equity', pct: figure(60) }, { kind: 'asset', label: 'Debt', pct: figure(40) }] },
} as unknown as OverviewVM;
const equityOf = (f: ScopeLookthrough) => equityVM(f, { unit: 'crore', holdingLabel: () => 'a fund', deck: true });
const side = (b: Book): DesignSources['now'] => ({ equity: equityOf(arbRun(b).family), debt: null, amc: null, overlap: null, funds: b.length });
const nil = { roll3y: null, sharpe: null, dc: null };
/** The Snapshot of a book, and with `then` the strip beside a plan that leaves the portfolio with that book. */
const design = (b: Book, then: Book | null = null): SnapshotDesign => snapshotDesign({
  scope: 'family', unit: 'crore', overview, client: null, now: side(b), returns: { headline: { fund: figure(0), bench: { value: { kind: 'missing' } } } }, run: null, lead: null, regularGap: () => null, plans: [],
  adviser: then === null ? null : { plan: { name: 'the plan', moves: new Map(), newHouses: new Map() }, after: side(then), totals: { portfolio: 12e9, portfolioAfter: 12e9, released: 1e9, freshMoney: 0 }, kept: null, company: () => null, equity: null, share: () => null },
  measures: { before: nil, after: then === null ? null : nil },
} as unknown as DesignSources);
const inputs = (b: Book): { scope: ScopeLookthrough; inp: SwotInputs } => {
  const r = arbRun(b);
  return { scope: r.family, inp: { review: { ...r.review, asOn: { kind: 'missing', status: 'NOT AVAILABLE', reason: 'none' } }, lookthrough: { result: r.result, error: null }, scopeKey: 'family', performance: null, irrReturns: null, mode: 'RB' } as unknown as SwotInputs };
};
const glance = (b: Book): string => glanceVM(inputs(b).inp, new Set())!.result.asset.find((x) => x.id === 'A1')!.rb.replace(/^.*?(?:\. (?=Within)|$)/, '');
const swotBook = (b: Book): SwotBook => { const { scope, inp } = inputs(b); return swotBookOf(inp, scope)!; };
/** The SWOT's sentences by id. */
const swot = (b: SwotBook): Record<string, string> => { const r = swotOf(b); return Object.fromEntries(SWOT_QUADRANTS.flatMap((q) => r[q].map((s) => [s.id, s.rb]))); };
const caps = (d: SnapshotDesign): string | null => { const c = d.cards.find((x) => x.id === 'caps'); return c ? `${c.figure}: ${c.text}` : null; };
const large = (d: SnapshotDesign): string | null => { const m = d.strip.measures.find((x) => x.id === 'large'); return m ? `${m.label} ${m.before} ${m.after}` : null; };
const inside = (b: Book): string => deckAssetInsight(overview, equityOf(arbRun(b).family), null)!.replace(/^.*?(?:\. (?=Within)|$)/, '');

describe('D527: the mix of sizes is judged on the shares alone', () => {
  test('a mid-cap fund beside an arbitrage fund: 88 of the 100 shares are mid and small caps, though only 48.55 of the table', () => {
    assert.equal(glance(MID), 'Within the equity sleeve, market-cap allocation is distributed as: 6.62% large-cap, 36.41% mid-cap, 12.14% small-cap, 44.83% cash of arbitrage funds, a mid/small-cap tilt.');
    assert.equal(caps(design(MID)), '6.62% / 36.41% / 12.14%: Large, mid and small cap share of the equity, beside 44.83% in cash of arbitrage funds. Mid and small companies lead: more room to grow, and wider swings.');
    assert.equal(inside(MID), 'Within the equity, mid caps outweigh all other sizes together.');
    assert.equal(swot(swotBook(MID)).S4, 'The equity sleeve spans Large, Mid and Small caps (6.62% large-cap, 36.41% mid-cap, 12.14% small-cap, 44.83% cash of arbitrage funds).'); // CR-0087: the mid caps are 66% of the shares held, so no risk is spread
    /* 1 of Mike beside 9 of Theta: of the table 1.75, 9.64 and 3.21; of the shares 12, 66 and 22 as before: three sizes, and no call for more large caps */
    const few = swot(swotBook([arbRow(MIKE, 1), arbRow(DELTA, 1), arbRow(THETA, 9)]));
    assert.match(few.S4!, /\(1\.75% large-cap, 9\.64% mid-cap, 3\.21% small-cap, 85\.40% cash of arbitrage funds\)/);
    assert.equal(few.O7, undefined);
  });
  test('a large-cap fund beside one: large companies lead, though they are 14.60 of the table', () => {
    assert.equal(glance(LARGE), 'Within the equity sleeve, market-cap allocation is distributed as: 14.60% large-cap, 85.40% cash of arbitrage funds, a large-cap-led construction.');
    assert.equal(caps(design(LARGE)), '14.60%: Large cap share of the equity, beside 85.40% in cash of arbitrage funds. Large companies lead, which steadies the equity in a fall.');
    assert.equal(inside(LARGE), 'Within the equity, large caps outweigh all other sizes together.');
    assert.match(swot(swotBook(LARGE)).O7!, /^In the equity sleeve, large-cap exposure can be built/);
  });
  test('debt funds only beside one: nothing is said about sizes, sectors or stocks', () => {
    assert.equal(glance(DEBT), '');
    assert.equal(caps(design(DEBT)), null);
    assert.equal(large(design(DEBT)), null);
    assert.equal(inside(DEBT), '');
    assert.equal(swotBook(DEBT).equity, null);
    const says = swot(swotBook(DEBT));
    for (const id of ['S4', 'O7', 'W3', 'T1']) assert.equal(says[id], undefined, id);
  });
  test('the SWOT\'s sentences on a sector and on a stock say the share of the shares held', () => {
    /* of 4.6: Bank 2.7, IT 1.3, Auto 0.6; HDFC Bank 1.59; the five companies 4.32 */
    const s = swot(swotBook(BOOK));
    assert.match(s.W1!, /the top 3 sectors \(Bank 58\.70%, IT 28\.26%, Auto 13\.04% = 100\.00% of the shares held, so the book effectively behaves as a three-sector portfolio\); a single stock \(HDFC Bank Ltd\., 34\.57% of the shares held\)/);
    assert.equal(s.W3, 'The top 5 stocks account for 93.91% of the shares held, concentrating returns in a narrow set of names.');
    assert.equal(s.T1, 'Concentrated exposure to Bank (58.70% of the shares held) and HDFC Bank Ltd. (34.57% of the shares held) raises drawdown risk if that segment corrects.');
    const plain = swot(swotBook(BOOK_WITHOUT));
    assert.match(plain.T1!, /^Concentrated exposure to Bank \(58\.70% of equity\) and HDFC Bank Ltd\. \(34\.57% of equity\)/);
    assert.match(plain.W3!, /93\.91% of the equity sleeve/);
  });
  test('no verdict changes with an arbitrage fund beside: each is the one the same shares get without it', () => {
    for (const b of [MID, LARGE, BOOK, [arbRow(MIKE, 1), arbRow(THETA, 9)], [arbRow(PAPA, 1), arbRow(MIKE, 1), arbRow(THETA, 2)], [arbRow(HOTEL, 2), arbRow(MIKE, 1), arbRow(DELTA, 1), arbRow(THETA, 6)]]) {
      const w = swotBook(b), o = swotBook(without(b)), what = b.map((r) => r.name).join(', ');
      assert.ok(w.equity?.beside && !o.equity!.beside, what);
      assert.deepEqual(Object.keys(swot(w)), Object.keys(swot({ ...w, equity: o.equity })), what);
      const tail = (t: string): string => t.slice(t.lastIndexOf(', ') + 2);
      assert.equal(tail(glance(b)), tail(glance(without(b))), what);
      assert.equal(caps(design(b))!.replace(/^.*?equity, beside [\d.]+% in cash of arbitrage funds\. /, ''), caps(design(without(b)))!.replace(/^.*?equity\. /, ''), what);
      assert.equal(inside(b).replace('largest size', 'largest part'), inside(without(b)), what);
    }
  });
  test('two sizes near one another: the largest of them is the largest size, the cash beside it being no size', () => {
    /* Papa 1 and Mike 1: 36 large, 48 mid, 16 small */
    const b = [arbRow(PAPA, 1), arbRow(MIKE, 1), arbRow(THETA, 2)];
    assert.equal(inside(b), 'Within the equity, mid caps are the largest size but hold less than half.');
    assert.equal(inside(without(b)), 'Within the equity, mid caps are the largest part but hold less than half.');
  });
});

describe('the strip "What the plan changes": the large caps of the shares held', () => {
  const at = (b: Book, cr: Record<string, number>): Book => b.map((r) => (cr[r.name] === undefined ? r : { ...r, mv: cr[r.name]! * 1e7 }));
  test('money from the bond fund into the arbitrage fund sells no share, and the share of the large caps does not move', () => {
    /* 3.4 of 4.6 before and after; of the table 57.63% and then 3.4 of 6.55 = 51.91% */
    assert.equal(large(design(BOOK, at(BOOK, { [DELTA]: 2, [THETA]: 3 }))), 'Large caps, of the shares held 73.91% 73.91%');
    assert.equal(large(design(BOOK_WITHOUT, [...at(BOOK_WITHOUT, { [DELTA]: 2 }), arbRow(THETA, 1)])), 'Large caps, of the shares held 73.91% 73.91%', 'the arbitrage fund is new');
  });
  test('shares sold for it do move it: 1.0 of the flexi cap fund leaves 2.8 of 3.6', () => {
    assert.equal(large(design(BOOK, at(BOOK, { [PAPA]: 2, [THETA]: 3 }))), 'Large caps, of the shares held 73.91% 77.78%');
  });
  test('the arbitrage fund sold whole: the same words, for the first side had it', () => {
    assert.equal(large(design(BOOK, [...at(BOOK_WITHOUT, { [DELTA]: 5 })])), 'Large caps, of the shares held 73.91% 73.91%');
  });
  test('a side with nothing but that cash, no measure; no arbitrage fund on either side, the words of before', () => {
    assert.equal(large(design(BOOK, DEBT)), null);
    assert.equal(large(design(BOOK_WITHOUT, at(BOOK_WITHOUT, { [PAPA]: 2, [DELTA]: 4 }))), 'Large cap share 73.91% 77.78%');
    assert.equal(large(design(BOOK_WITHOUT)), 'Large cap share 73.91% null');
    /* a fund whose record cannot be split counts as held: its shares are shares, and there is no cash in the base */
    assert.match(large(design([...BOOK_WITHOUT, arbRow(SIERRA, 1)]))!, /^Large cap share /);
  });
});
