// covers: CR-0076 E-34 E-35 E-36 E-38 E-134 KI-342
// CR-0076 (D490): what the split of an arbitrage fund does to the equity analytics, the debt analytics and the allocation of a scope,
// by hand, on the invented book of tests/helpers/arbitrage-world.ts (its head comment has the sums), through the page's own assembly
// (engine/lookthrough/review-lookthrough.ts). And what must not move: a book without such a fund, the average yield and duration, the
// other hybrid funds, the fund's own record, and a fund whose record cannot be split.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { LookthroughSeries, ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { computeDebt } from '../../../app/src/engine/lookthrough/debt.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { debtToAllocation, scopeAllocation } from '../../../app/src/engine/lookthrough/figures.ts';
import { NOT_A_HUNDRED } from '../../../app/src/engine/lookthrough/arbitrage.ts';
import { ARBITRAGE_WORLD, arbRow, arbRun, BOOK, BOOK_WITHOUT, CHI, DELTA, HOTEL, OMEGA, PAPA, QUEBEC, SIERRA, THETA, ZULU, type ArbRun } from '../../helpers/arbitrage-world.ts';
import { committedRatingMap } from '../../helpers/lookthrough.ts';

const v = (x: Value<number>): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as { v: number }).v; };
const close = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) < 1e-9, `${what} ${a} is not ${b}`);
/** The lines of a series: label, kind and Crore, nine decimals. */
const crs = (s: LookthroughSeries): Array<[string, string, number]> => s.lines.map((l) => [l.label, l.kind, Math.round(v(l.cr) * 1e9) / 1e9]);
const sums100 = (s: LookthroughSeries): void => { for (const ls of [s.lines, s.shown]) close(ls.reduce((t, l) => t + v(l.pct), 0), 100, s.dimension); };
const idOf = (r: ArbRun, name: string): string => r.review.holdings.find((h) => h.instrumentName === name)!.id;
/** The blocks of a scope by the engines themselves, every holding as held. */
const asHeld = (r: ArbRun): Pick<ScopeLookthrough, 'equity' | 'debt' | 'allocation'> => {
  const items = itemsOf(r.review.holdings, new Map(r.result.holdings.map((x) => [x.holdingId, x] as const)));
  const cmv = r.family.basis.cmv;
  return { equity: computeEquity(items, cmv), debt: computeDebt(items, committedRatingMap(), ARBITRAGE_WORLD.sources.MF_PERF), allocation: scopeAllocation(items, cmv) };
};

const run = arbRun(BOOK);
const f = run.family;
const held = asHeld(run);

describe('the equity analytics with an arbitrage fund of 20%', () => {
  test('its shares and cash are one line, "Cash & Equivalents", inside the 100% of the market caps and of the sectors', () => {
    close(v(f.equity.exposure), 5.9);
    assert.deepEqual(crs(f.equity.marketCap), [['Large Cap', 'component', 3.4], ['Mid Cap', 'component', 0.9], ['Small Cap', 'component', 0.3], ['Cash & Equivalents', 'not-itemised', 1.3]]);
    assert.deepEqual(crs(f.equity.sectors), [['Bank', 'component', 2.7], ['IT', 'component', 1.3], ['Auto', 'component', 0.6], ['Cash & Equivalents', 'not-itemised', 1.3]]);
    for (const s of [f.equity.marketCap, f.equity.sectors]) {
      sums100(s);
      assert.deepEqual([s.lines.at(-1)!.key, s.shown.at(-1)!.key], ['beside:cash', 'beside:cash']);
    }
    close(v(f.equity.marketCap.lines[0]!.pct), (3.4 / 5.9) * 100, 'large cap 57.63%');
    close(v(f.equity.marketCap.lines[3]!.pct), (1.3 / 5.9) * 100, 'cash 22.03%');
  });
  test('as held they were large and mid cap, banks, IT and autos: 4.36, 1.14 and 0.3 of 5.8', () => {
    close(v(held.equity.exposure), 5.8);
    assert.deepEqual(crs(held.equity.marketCap), [['Large Cap', 'component', 4.36], ['Mid Cap', 'component', 1.14], ['Small Cap', 'component', 0.3]]);
    assert.deepEqual(crs(held.equity.sectors), [['Bank', 'component', 3.3], ['IT', 'component', 1.66], ['Auto', 'component', 0.84]]);
  });
  test('no company of its, no stock position; its cash part is in the companies\' line for cash', () => {
    /* HDFC Bank 0.84 + 0.5 + 0.25; Infosys 0.84 + 0.4; Cummins 0.84; Hotel's own 0.35; Papa Small 0.3: 4.32 of 5.9 */
    assert.deepEqual(crs(f.equity.companies), [['HDFC Bank Ltd.', 'component', 1.59], ['Infosys Ltd.', 'component', 1.24], ['Cummins India Ltd.', 'component', 0.84], ['Hotel Own Company Ltd.', 'component', 0.35],
      ['Papa Small Ltd.', 'component', 0.3], [f.equity.companies.lines.at(-1)!.label, 'not-itemised', 1.58]]);
    assert.ok(crs(held.equity.companies).some(([l]) => l === 'Theta Own Company Ltd.'));
    /* Papa 4, Quebec 2, Hotel 2; as held Theta's 3 beside them, one of its own */
    assert.deepEqual([v(f.equity.positions.total), v(f.equity.positions.unique)], [8, 5]);
    assert.deepEqual([v(held.equity.positions.total), v(held.equity.positions.unique)], [11, 6]);
  });
  test('the top figures: the companies and sectors of the other funds, over the 100% that holds the cash; the cash is never one of them', () => {
    close(v(f.equity.top10.pct), (4.32 / 5.9) * 100);
    assert.equal(f.equity.top10.n, 5);
    close(v(f.equity.sectorTop2.pct), (4 / 5.9) * 100);
    assert.deepEqual([f.equity.sectorTop3.keys, f.equity.sectorTop3.n], [['Bank', 'IT', 'Auto'], 3]);
    /* a book where the cash is the largest line by far: Theta 9 against Quebec 1 */
    const most = arbRun([arbRow(QUEBEC, 1), arbRow(THETA, 9)]).family.equity;
    assert.deepEqual(crs(most.sectors), [['Bank', 'component', 0.6], ['IT', 'component', 0.4], ['Cash & Equivalents', 'not-itemised', 5.85]]);
    assert.deepEqual(most.sectorTop2.keys, ['Bank', 'IT']);
    close(v(most.sectorTop2.pct), (1 / 6.85) * 100);
  });
  test('it contributes its cash part; the gross, hedged and net equity are those of the other funds', () => {
    const c = f.equity.contributors.find((x) => x.holdingId === idOf(run, THETA))!;
    close(v(c.cr), 1.3);
    close(f.equity.contributors.reduce((s, x) => s + v(x.cr), 0), 5.9);
    assert.deepEqual([v(f.equity.effective.gross.cr), v(f.equity.effective.hedged.cr), v(f.equity.effective.net.cr), f.equity.effective.hedged.holdingIds], [4.6, 0, 4.6, []]);
    close(v(f.equity.exposure), v(f.equity.effective.gross.cr) + v(f.allocation.arbitrageCash!.cr));
    assert.deepEqual([v(held.equity.effective.gross.cr), v(held.equity.effective.hedged.cr)].map((x) => Math.round(x * 1e9) / 1e9), [5.8, 1.2]);
    close(v(f.equity.coverage.share), 1);
  });
});

describe('the debt analytics with an arbitrage fund of 20%', () => {
  test('its debt papers and debt funds alone, 35 of 100: without the cash that stands against its short futures', () => {
    close(v(f.debt.exposure), 4.1);
    close(v(held.debt.exposure), 5.4);
    assert.deepEqual(new Map(crs(f.debt.ratings).map(([l, , cr]) => [l, cr])), new Map([['AAA', 1.8], ['AA+', 0.9], ['A1+', 0.4], ['SOV', 0.4], ['Cash & Equivalent', 0.3], ['Non-credit items', 0.3]]));
    assert.deepEqual(new Map(crs(f.debt.sectors).map(([l, , cr]) => [l, cr])), new Map([['Finance', 2.7], ['Others', 0.6], ['Bank', 0.4], ['G-Sec', 0.4]]));
    assert.ok(!f.debt.issuers.lines.some((l) => l.key === 'rest:not-itemised'));
    close(v(f.debt.issuers.lines.find((l) => l.label === 'HDFC Bank Ltd.')!.cr), 0.4);
    /* the corporate bond fund's own cash stays; the arbitrage fund has none left here */
    assert.deepEqual(f.debt.cashByHolding.map((c) => [c.holdingId, Math.round(c.cashCr * 1e9) / 1e9]).filter(([, cr]) => (cr as number) > 0), [[idOf(run, DELTA), 0.3]]);
    for (const s of [f.debt.ratings, f.debt.ratingGroups, f.debt.sectors]) sums100(s);
  });
  test('the average yield and duration do not move by a digit: they read the holdings as held (his ruling of 17 Dec 2026)', () => {
    assert.deepEqual([f.debt.ytm, f.debt.modifiedDuration], [held.debt.ytm, held.debt.modifiedDuration]);
    /* on the debt part of 0.7 instead of the 0.8 the live page's rule takes they would be 6.81 against 6.79 and 2.67 against 2.62 */
    close(v(f.debt.ytm.value), (3 * 7 + 0.4 * 6.8 + 0.8 * 6) / 4.2);
  });
  test('a fund of nothing but shares and cash does not belong to the debt analytics', () => {
    const r = arbRun([arbRow(DELTA, 1), arbRow(ZULU, 1)]);
    assert.deepEqual(r.family.arbitrage!.funds, [{ holdingId: idOf(r, ZULU), cashPct: 100, debtPct: 0, debt: null }]);
    assert.deepEqual([r.family.debt.contributors.map((c) => c.holdingId), r.family.debt.exclusions], [[idOf(r, DELTA)], []]);
    /* covered whole: the fund is not missing from the debt analytics, it has no debt */
    assert.deepEqual([v(r.family.debt.coverage.share), v(r.family.debt.coverage.eligibleCr), v(r.family.debt.exposure)], [1, 1, 1]);
    close(v(r.family.allocation.debt.cr), 2);
    /* held alone, the scope has no debt analytics; its equity analytics are all cash */
    const alone = arbRun([arbRow(ZULU, 1)]).family;
    assert.equal(alone.debt.exposure.kind, 'missing');
    assert.deepEqual(crs(alone.equity.sectors), [['Cash & Equivalents', 'not-itemised', 1]]);
  });
});

describe('the allocation', () => {
  test('the whole fund is debt and cash, its shares and cash named apart; nothing of it in the figures beside the total', () => {
    const a = f.allocation;
    assert.deepEqual([a.netEquity, a.debt, a.otherDerivatives, a.notLookedThrough, a.excess, a.total].map((x) => Math.round(v(x.cr) * 1e9) / 1e9), [4.6, 5.4, 0, 0, 0, 10]);
    close(v(a.arbitrageCash!.cr), 1.3);
    assert.deepEqual(a.arbitrageCash!.holdingIds, [idOf(run, THETA)]);
    assert.deepEqual([a.grossEquity, a.shortFutures, a.soldOptions, a.flagHedged, a.arbitrageFloor].map((x) => Math.round(v(x.cr) * 1e9) / 1e9), [4.6, 0, 0, 0, 0]);
    /* the debt block's 4.1 and the 1.3 of cash are the line's 5.4 */
    const d = debtToAllocation(f.debt.exposure, a);
    assert.deepEqual([d.exposure, d.cash!, d.floor, d.flag, d.other, d.line].map((x) => Math.round(v(x) * 1e9) / 1e9), [4.1, 1.3, 0, 0, 0, 5.4]);
  });
  test('no net equity also where its shares are more than its legs: 35 of 100 before, none now', () => {
    const r = arbRun([arbRow(QUEBEC, 1), arbRow(CHI, 1)]);
    const was = asHeld(r).allocation;
    assert.deepEqual([v(was.netEquity.cr), v(was.debt.cr)].map((x) => Math.round(x * 1e9) / 1e9), [1.35, 0.65]);
    assert.deepEqual([v(r.family.allocation.netEquity.cr), v(r.family.allocation.debt.cr), v(r.family.allocation.total.cr)], [1, 1, 2]);
    close(v(r.family.allocation.arbitrageCash!.cr), 0.74);
    close(v(r.family.debt.exposure), 0.26);
  });
});

describe('what is said of the funds, and what is kept beside', () => {
  test('the scope names the funds with their two parts, and keeps the two blocks as held', () => {
    const [{ debt, ...parts }, ...more] = f.arbitrage!.funds as [NonNullable<typeof f.arbitrage>['funds'][number]];
    assert.deepEqual([parts, more], [{ holdingId: idOf(run, THETA), cashPct: 65, debtPct: 35 }, []]);
    // the debt part as the debt block reads it: 20 of bank papers and 15 of a debt fund, as shares of the 35
    const of = (rows: ReadonlyArray<{ label: string; pct: number }>): string[] => rows.map((x) => `${x.label} ${x.pct.toFixed(4)}`);
    assert.deepEqual([debt!.weightPct, of(debt!.ratings), of(debt!.issuers)],
      [35, ['A1+ 57.1429', 'Mutual Fund Units 42.8571'], ['HDFC Bank Ltd. 57.1429', 'Theta Liquid Fund(G)-Direct Plan 42.8571']]);
    assert.deepEqual(f.arbitrage!.notSplit, []);
    assert.deepEqual(f.arbitrage!.asHeld, { equity: held.equity, debt: held.debt });
  });
  test('the fund\'s own record is as held: 60 of shares with their companies, 100 of debt and cash', () => {
    const lt = run.result.holdings.find((x) => x.holdingId === idOf(run, THETA))!;
    assert.deepEqual([lt.equity!.weightPct, lt.equity!.companies.length, lt.debt!.weightPct, lt.sleeveSum!.shortFuturesPct], [60, 3, 100, -60]);
  });
  test('a fund whose record cannot be split counts as held, and the scope says why; the others are split', () => {
    const r = arbRun([arbRow(QUEBEC, 1), arbRow(SIERRA, 1), arbRow(THETA, 1)]);
    assert.deepEqual(r.family.arbitrage!.notSplit, [{ holdingId: idOf(r, SIERRA), reason: NOT_A_HUNDRED }]);
    assert.deepEqual(r.family.arbitrage!.funds.map((x) => x.holdingId), [idOf(r, THETA)]);
    /* Sierra's 70 of shares are large cap as before; Theta's 65 are cash */
    assert.deepEqual(crs(r.family.equity.marketCap), [['Large Cap', 'component', 1.7], ['Cash & Equivalents', 'not-itemised', 0.65]]);
    const alone = arbRun([arbRow(QUEBEC, 1), arbRow(SIERRA, 1)]);
    const h = asHeld(alone);
    assert.deepEqual([alone.family.equity, alone.family.debt, alone.family.allocation], [h.equity, h.debt, h.allocation]);
    assert.deepEqual([alone.family.arbitrage!.funds, alone.family.arbitrage!.asHeld], [[], null]);
  });
  test('a fund with no record is left out of both blocks with its reason, as before', () => {
    const r = arbRun([arbRow(QUEBEC, 1), arbRow(OMEGA, 1)]);
    assert.equal(r.family.arbitrage, undefined);
    assert.deepEqual(r.family.equity.exclusions.map((e) => [e.holdingId, e.code]), [[idOf(r, OMEGA), 'scheme-not-in-analytics']]);
  });
});

describe('a scope without an arbitrage fund is as before', () => {
  test('the same blocks and allocation, no line of cash, and no word of the rule', () => {
    const r = arbRun(BOOK_WITHOUT);
    const h = asHeld(r);
    assert.deepEqual([r.family.equity, r.family.debt, r.family.allocation], [h.equity, h.debt, h.allocation]);
    assert.deepEqual([Object.hasOwn(r.family, 'arbitrage'), Object.hasOwn(r.family.allocation, 'arbitrageCash')], [false, false]);
    assert.ok(!JSON.stringify([r.family.equity.marketCap, r.family.equity.sectors]).includes('beside:'));
  });
  test('scope by scope: a client who holds no arbitrage fund, in a family that does', () => {
    const r = arbRun([arbRow(PAPA, 3), arbRow(HOTEL, 1, { client: 'Sample Client B' }), arbRow(THETA, 2, { client: 'Sample Client C' })]);
    const by = new Map(r.result.scopes.map((s) => [s.basis.label, s]));
    assert.deepEqual([...by].filter(([, s]) => s.arbitrage).map(([k]) => k), ['Family', 'Sample Client C', 'Centricity']);
    /* client C holds the fund alone: the whole of its equity analytics is cash */
    const c = by.get('Sample Client C')!;
    assert.deepEqual(crs(c.equity.marketCap), [['Cash & Equivalents', 'not-itemised', 1.3]]);
    close(v(c.equity.marketCap.lines[0]!.pct), 100);
    assert.deepEqual([c.equity.positions.total.kind, c.equity.sectorTop2.pct.kind, c.equity.top10.pct.kind], ['missing', 'missing', 'missing']);
    close(v(c.allocation.netEquity.cr), 0);
  });
});
