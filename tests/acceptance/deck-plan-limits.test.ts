// covers: AC-20 E-23
// CR-0071 (D476): the adviser's plan against the review's own limits, in one count (app/src/views/plan-limits.ts). Every limit is tested on
// the portfolio after the plan by the function that tests it today; what the plan breaks, makes worse or leaves broken is listed with both
// figures and the limit, and the pair of funds it brings closer. Made-up plans on an invented book (tests/helpers/argument-books.ts
// fiveMidCapBook) under the Balanced profile and with no profile chosen: one takes a fund house and a scheme over their limits, one
// breaks nothing, one only brings two funds closer, one parks the money of three funds in a liquid fund. The rule of the closest pair on
// overlaps written by hand.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, exchange, move, type BookDeck } from '../helpers/deck-books-run.ts';
import { fiveMidCapBook } from '../helpers/argument-books.ts';
import { ctxOf } from '../helpers/commentary-checks.ts';
import { CLOSER_POINTS, WORSE_POINTS, judgedRows, pairLimit, planLimits, type PlanLimit, type PlanLimits } from '../../app/src/views/plan-limits.ts';
import { housesSide } from '../../app/src/views/rebalancing-analytics-vm.ts';
import { D030, PART2_DEFAULTS } from '../../app/src/insights/defaults.ts';
import type { Store } from '../../app/src/ui/store.ts';

const name = (re: RegExp): string => fiveMidCapBook().book.find((b) => re.test(b.name))!.name;
const AXIS = name(/^Axis Large Cap/), LIQUID = name(/^Axis Liquid/), SOLD = [/^Sundaram Mid Cap/, /^Canara Rob Mid Cap/, /^Tata Mid Cap/].map(name);
/** A Nifty 50 index fund of the app's own list that the book does not hold; the book holds another one. */
const INDEX = '360 ONE ELSS Tax Saver Nifty 50 Index Fund-Reg(G)';
const each = (...fs: Array<(s: Store) => void>) => (s: Store): void => { for (const f of fs) f(s); };
const make = {
  // three Mid Cap funds sold whole into one Large Cap fund: its house and the scheme go over their limits
  house: () => deckOfBook(fiveMidCapBook(), { channel: 'release', profile: 1, rebalance: each(...SOLD.map((n) => exchange(n, AXIS))) }),
  // a fifth of one equity fund into another: no class, house or scheme moves over a limit, and no fund is new
  quiet: () => deckOfBook(fiveMidCapBook(), { channel: 'release', profile: 1, rebalance: move(name(/^SBI Midcap/), 2000, [[name(/^DSP Large Cap/), 10000]]) }),
  // one equity fund sold whole into a second Nifty 50 index fund: the two index funds hold the same shares
  closer: () => deckOfBook(fiveMidCapBook(), { channel: 'release', profile: 1, rebalance: exchange(name(/^SBI Midcap/), INDEX) }),
  // the three Mid Cap funds sold whole into the liquid fund of the same house as the Large Cap fund
  liquid: () => deckOfBook(fiveMidCapBook(), { channel: 'release', profile: 1, rebalance: each(...SOLD.map((n) => exchange(n, LIQUID))) }),
} as const;
const kept = new Map<string, Promise<BookDeck>>();
const deck = (k: keyof typeof make): Promise<BookDeck> => { let d = kept.get(k); if (!d) kept.set(k, d = make[k]()); return d; };
const inputOf = (d: BookDeck) => { const s = d.store.get(); return { holdings: s.review!.holdings, records: s.lookthrough.result?.holdings ?? null, unit: s.review!.displayUnit, profile: s.ipsProfile, overrides: s.ipsAdjust.overrides }; };
const limitsOf = (d: BookDeck): PlanLimits => planLimits(inputOf(d), d.store.get().afterPlan ?? null)!;
/** The same plan read with no risk profile chosen: the figures after the plan do not depend on the profile. */
const withoutProfile = (d: BookDeck): PlanLimits => planLimits({ ...inputOf(d), profile: null }, d.store.get().afterPlan ?? null)!;
const two = (v: number): number => Math.round(v * 100) / 100;
const of = (x: PlanLimits, status: PlanLimit['status']): PlanLimit[] => x.limits.filter((l) => l.status === status);
const brief = (ls: readonly PlanLimit[]): string[] => ls.map((l) => `${l.kind} ${l.subject}`);
const figures = (l: PlanLimit): unknown[] => [l.now === null ? null : two(l.now), two(l.after), l.band, l.min, l.max];
const NO_PROFILE = [{ key: 'profile', subject: 'The ranges of the classes, the credit quality and one company', why: 'no risk profile is chosen, and the review has no limit of its own for them' }];

describe('CR-0071: the plan against the review\'s own limits', () => {
  test('today\'s side is the review\'s own: each row this count reads is the IPS row of the review\'s facts, figure and verdict', async () => {
    const d = await deck('quiet'), s = d.store.get(), i = inputOf(d), ips = ctxOf(d).facts.detail?.ips;
    const facts = ips && ips.kind === 'value' ? ips.v.rows : [], mine = judgedRows(i.holdings, s.afterPlan!.curScope, i.records, i.profile!, i.overrides);
    assert.equal(mine.size, 13);
    for (const [key, x] of mine) {
      const row = facts.find((r) => r.key === key)!;
      assert.ok(row, key);
      if (x.actual === null) assert.equal(row.actual, null, key);
      else { assert.ok(row.actual !== null && Math.abs(row.actual - x.actual) < 1e-9, `${key}: ${row.actual} and ${x.actual}`); assert.equal(row.breach, x.dev !== 0, key); }
    }
    // this book today: equity above its range and debt below it, the largest issuer above the limit for one; every house and scheme inside
    assert.deepEqual([...mine].filter(([, x]) => x.actual !== null && x.dev !== 0).map(([k]) => k), ['effEq', 'effDebt', 'snIssuer']);
  });

  test('a plan that takes one fund house and one scheme over their limits: both are listed with the share before, the share after and the limit', async () => {
    const d = await deck('house'), s = d.store.get(), x = limitsOf(d), after = s.afterPlan!;
    assert.deepEqual(x.count, { breaks: 2, worse: 0, closer: 0, left: 3 });
    assert.deepEqual(brief(of(x, 'breaks')), ['house Axis', `scheme ${AXIS}`]);
    const [house, scheme] = of(x, 'breaks') as [PlanLimit, PlanLimit];
    const cmv = (re: (n: string) => boolean): number => s.review!.holdings.filter((h) => re(h.instrumentName) && h.cmv.kind === 'value').reduce((t, h) => t + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
    // the house: its share of the mutual fund money today (the Fund Houses table's own row), and after the plan: the mutual fund money
    // is the same, and the house's funds hold the value of the three funds more
    const today = housesSide(after.curScope?.amc, s.review!.holdings, s.review!.displayUnit)!, then = housesSide(after.postScope?.amc, after.outcome.after, s.review!.displayUnit)!;
    const axis = today.rows.find((r) => r.name === 'Axis')!.pct!;
    assert.equal(today.capPct, 20);
    assert.ok(today.rows.every((r) => r.above !== true), 'no house is above the cap today');
    assert.equal(house.now, axis);
    assert.ok(Math.abs(house.after - axis * (1 + cmv((n) => SOLD.includes(n)) / cmv((n) => /^Axis /.test(n)))) < 1e-9, `${house.after}`);
    assert.deepEqual(figures(house), [15.97, 42.72, '0-20%', 0, 20]);
    // the houses listed are the houses the Fund Houses table itself marks above the cap after the plan
    assert.deepEqual(x.limits.filter((l) => l.kind === 'house').map((l) => l.subject), then.rows.filter((r) => r.above === true).map((r) => r.name));
    // the scheme: its share of the portfolio today, and with the value of the three funds sold into it
    const total = cmv(() => true), was = (cmv((n) => n === AXIS) / total) * 100, now = (cmv((n) => n === AXIS || SOLD.includes(n)) / total) * 100;
    assert.ok(Math.abs(scheme.now! - was) < 1e-9 && Math.abs(scheme.after - now) < 1e-9, `${scheme.now} ${was}; ${scheme.after} ${now}`);
    assert.deepEqual(figures(scheme), [8.46, 35.21, '0-10%', 0, 10]);
    // what was outside before and is no further outside: said as left, with the same figure on both sides
    assert.deepEqual(brief(of(x, 'left')), ['class Equity', 'class Debt', 'issuer Government of India']);
    assert.deepEqual(of(x, 'left').map(figures), [[97.12, 97.12, '40-60%', 40, 60], [2.88, 2.88, '40-60%', 40, 60], [15.89, 15.89, '0-15%', 0, 15]]);
    assert.deepEqual(x.notJudged, []);
  });

  test('a plan that breaks nothing adds nothing: no limit is broken or made worse, and no pair is closer', async () => {
    const x = limitsOf(await deck('quiet'));
    assert.deepEqual(x.count, { breaks: 0, worse: 0, closer: 0, left: 3 });
    assert.deepEqual(brief(x.limits), ['class Equity', 'class Debt', 'issuer Government of India']);
    assert.deepEqual(x.notJudged, []);
  });

  test('a plan that only brings two funds closer: the pair, what it has in common after the plan, and the closest pair of today', async () => {
    const d = await deck('closer'), x = limitsOf(d), [pair] = of(x, 'closer');
    assert.deepEqual([x.count.breaks, x.count.worse, x.count.closer], [0, 0, 1]);
    assert.ok(pair);
    assert.deepEqual([pair.kind, pair.key, pair.band, pair.max], ['pair', 'pair', null, null]);
    assert.equal(pair.subject, `${name(/^Axis Nifty 50 Index/)} and ${INDEX}`);
    // two funds on one index hold the same shares: all of it in common. The second is new, so the pair has no figure today
    assert.deepEqual([pair.now, pair.after], [null, 100]);
    assert.deepEqual(pair.was, { subject: `${AXIS} and ${name(/^Axis Nifty 50 Index/)}`, pct: 62.1, funds: [AXIS, name(/^Axis Nifty 50 Index/)] });
    assert.ok(pair.after - pair.was!.pct >= CLOSER_POINTS);
  });

  test('money parked in a liquid fund: with a profile the scheme is above the limit of the Single Scheme row, which counts every scheme; a limit the plan mends is not listed', async () => {
    const x = limitsOf(await deck('liquid'));
    assert.deepEqual(x.count, { breaks: 2, worse: 0, closer: 0, left: 2 });
    assert.deepEqual(brief(of(x, 'breaks')), ['house Axis', `scheme ${LIQUID}`]);
    assert.deepEqual(of(x, 'breaks').map(figures), [[15.97, 42.72, '0-20%', 0, 20], [0.16, 26.9, '0-10%', 0, 10]]);
    // equity comes down towards its range and debt up towards its own, and both are still outside: left, no worse
    assert.deepEqual(brief(of(x, 'left')), ['class Equity', 'class Debt']);
    assert.deepEqual(of(x, 'left').map(figures), [[97.12, 70.38, '40-60%', 40, 60], [2.88, 29.62, '40-60%', 40, 60]]);
    // the largest issuer of the debt is inside its limit after the plan (it is above it today): nothing is said of it
    assert.ok(!x.limits.some((l) => l.kind === 'issuer') && x.notJudged.length === 0);
  });

  test('with no risk profile chosen the review\'s own four limits are read, the fund house against the cap of its table; the classes, the ratings and one company are not judged', async () => {
    assert.deepEqual([PART2_DEFAULTS.b5TopLinePct, PART2_DEFAULTS.f1IssuerMinPctOfDebt, PART2_DEFAULTS.b3SectorMaxPctOfEquity], [10, 15, 35]);
    const x = withoutProfile(await deck('house'));
    assert.deepEqual(x.count, { breaks: 2, worse: 0, closer: 0, left: 1 });
    assert.deepEqual(x.limits.map((l) => `${l.status} ${l.kind} ${l.subject}`), ['breaks house Axis', `breaks scheme ${AXIS}`, 'left issuer Government of India']);
    assert.deepEqual(x.limits.map(figures), [[15.97, 42.72, '0-20%', 0, 20], [8.46, 35.21, '0-10%', 0, 10], [15.89, 15.89, '0-15%', 0, 15]]);
    assert.deepEqual(x.notJudged, NO_PROFILE);
    // money waiting in a liquid fund is no concentration to the review's finding on the largest line: with no profile the scheme is not
    // listed, at 26.90% of the portfolio; the house still is
    const y = withoutProfile(await deck('liquid'));
    assert.deepEqual(y.count, { breaks: 1, worse: 0, closer: 0, left: 0 });
    assert.deepEqual([brief(y.limits), y.limits.map(figures)], [['house Axis'], [[15.97, 42.72, '0-20%', 0, 20]]]);
    assert.deepEqual(y.notJudged, NO_PROFILE);
  });

  test('without a plan there is no count', async () => {
    const d = await deck('quiet');
    assert.equal(planLimits(inputOf(d), null), null);
    assert.ok(WORSE_POINTS === 0.1 && CLOSER_POINTS === 5);
  });

  test('at the edges nothing is claimed: a largest line that names nothing, a bought fund without a company list, no look-through after the plan', async () => {
    const d = await deck('quiet'), i = inputOf(d), after = d.store.get().afterPlan!, scope = after.postScope!;
    const said = (x: PlanLimits, key: string) => x.notJudged.find((n) => n.key === key);
    // a line written by hand, 60.00% of its table, at the top of a table of the look-through after the plan
    const line = (label: string) => ({ key: `made:${label}`, label, kind: 'component', cr: { kind: 'value', v: 1 }, pct: { kind: 'value', v: 60 } });
    const topped = (block: 'equity' | 'debt', series: 'sectors' | 'companies' | 'issuers', label: string) => {
      const b = scope[block] as never as Record<string, { lines: unknown[] }>;
      return { ...after, postScope: { ...scope, [block]: { ...b, [series]: { ...b[series], lines: [line(label), ...b[series]!.lines] } } } } as never;
    };
    // it is passed over, and the largest line that names something is judged: the count is the plan's own, as without the line
    for (const [block, series, label] of [
      ['equity', 'sectors', 'Cash & Equivalents'], ['equity', 'sectors', 'Others'], ['equity', 'companies', 'Cash & Equivalents'], ['debt', 'issuers', 'Clearing Corporation of India Ltd.'],
    ] as const) assert.deepEqual(planLimits(i, topped(block, series, label)), planLimits(i, after), label);
    // the same line with a sector's name is the sector above the limit: not held today, and today's largest sector beside it
    const named = planLimits(i, topped('equity', 'sectors', 'Made-up Sector'))!.limits.find((l) => l.key === 'snSector')!;
    assert.deepEqual([named.status, named.kind, named.subject, named.now, named.after, named.was?.subject], ['breaks', 'sector', 'Made-up Sector', null, 60, 'Bank']);
    // a fund the plan buys, with no company list: it is in no pair, and that is said
    const bought = { holdingId: 'made:bought', code: 'sleeve-not-in-analytics', reason: 'made up', cmv: { kind: 'value', v: 1 } };
    const blind = planLimits(i, { ...after, postScope: { ...scope, overlap: { ...scope.overlap, notCovered: [...scope.overlap.notCovered, bought] } } } as never)!;
    assert.deepEqual(blind.notJudged, [{ key: 'pair', subject: 'The closest pair of funds', why: 'a fund the plan buys has no company list on record, so what it has in common with the other funds is not known' }]);
    // no look-through of the portfolio after the plan: what today's look-through tests is listed with the reason, and nothing of it is judged
    const why = 'the look-through of the plan could not be read';
    const dark = planLimits(i, { ...after, postScope: null, postHoldings: null, ltError: why } as never)!;
    assert.deepEqual(said(dark, 'snAMC'), { key: 'snAMC', subject: 'Single AMC exposure', why });
    assert.deepEqual(said(dark, 'pair'), { key: 'pair', subject: 'The closest pair of funds', why });
    assert.deepEqual(dark.notJudged.map((n) => n.key), ['effEq', 'effDebt', 'reit', 'commodity', 'snStock', 'snSector', 'snIssuer', 'rtSOV', 'rtAAA', 'rtAAp', 'rtAA', 'rtUR', 'snAMC', 'pair']);
    assert.ok(dark.notJudged.every((n) => n.why.length > 0));
    assert.deepEqual([dark.limits, dark.count], [[], { breaks: 0, worse: 0, closer: 0, left: 0 }]);
  });
});

describe('CR-0071: the closest pair of funds, on overlaps written by hand', () => {
  /** An overlap of the funds named, each pair with what it has in common, percent; `hybrid`: the funds that are hybrid. */
  const overlap = (labels: readonly string[], pairs: ReadonlyArray<readonly [number, number, number]>, hybrid: readonly number[] = []) => ({
    funds: labels.map((label, index) => ({ index, sourceKey: `key:${label}`, label, ...(hybrid.includes(index) ? { hybrid: true } : {}) })),
    pairs: pairs.map(([a, b, v]) => ({ a, b, pct: { kind: 'value', v }, commonCompanies: 1 })), unavailable: pairs.length > 0 ? null : { kind: 'missing' }, notCovered: [],
  }) as never;
  const today = overlap(['Fund A', 'Fund B', 'Fund C'], [[0, 1, 41.5], [0, 2, 22], [1, 2, 9]]);
  const bought = (common: number, hybrid: readonly number[] = []) => overlap(['Fund A', 'Fund B', 'Fund C', 'Fund D'], [[0, 1, 41.5], [0, 2, 22], [1, 2, 9], [0, 3, common], [1, 3, 30], [2, 3, 12]], hybrid);

  test('five points or more above the closest pair of today: the pair, its figure, and the closest pair of today', () => {
    assert.deepEqual(pairLimit(today, bought(46.5)), { kind: 'pair', status: 'closer', key: 'pair', subject: 'Fund A and Fund D', funds: ['Fund A', 'Fund D'], band: null, min: null, max: null, now: null, after: 46.5, was: { subject: 'Fund A and Fund B', pct: 41.5, funds: ['Fund A', 'Fund B'] } });
    assert.equal(pairLimit(today, bought(46.49)), null);
    // the closest pair of today is still the closest: nothing is said
    assert.equal(pairLimit(today, bought(35)), null);
    assert.equal(pairLimit(today, today), null);
  });

  test('a pair of two funds held today has its figure of today', () => {
    const now = overlap(['Fund A', 'Fund B', 'Fund C'], [[0, 1, 20], [0, 2, 18], [1, 2, 9]]), then = overlap(['Fund A', 'Fund B', 'Fund C'], [[0, 1, 20], [0, 2, 30], [1, 2, 9]]);
    assert.deepEqual(pairLimit(now, then), { kind: 'pair', status: 'closer', key: 'pair', subject: 'Fund A and Fund C', funds: ['Fund A', 'Fund C'], band: null, min: null, max: null, now: 18, after: 30, was: { subject: 'Fund A and Fund B', pct: 20, funds: ['Fund A', 'Fund B'] } });
  });

  test('two plans of one scheme are one fund: a switch of plan brings no two funds closer', () => {
    const then = overlap(['Fund A', 'Fund B', 'Made Flexi Cap Fund-Reg(G)', 'Made Flexi Cap Fund(G)-Direct Plan'], [[0, 1, 41.5], [0, 2, 22], [1, 2, 9], [0, 3, 22], [1, 3, 9], [2, 3, 100]]);
    assert.equal(pairLimit(today, then), null);
  });

  test('a hybrid fund is in no pair that is compared, as in the review', () => {
    // Fund D is hybrid: its 90.00% with Fund A is not the closest pair
    assert.equal(pairLimit(today, bought(90, [3])), null);
    const x = pairLimit(overlap(['Fund A', 'Fund B', 'Fund H'], [[0, 1, 12], [0, 2, 80], [1, 2, 70]], [2]), overlap(['Fund A', 'Fund B', 'Fund H', 'Fund D'], [[0, 1, 12], [0, 2, 80], [1, 2, 70], [0, 3, 17], [1, 3, 8], [2, 3, 60]], [2]));
    assert.deepEqual([x?.subject, x?.after, x?.was], ['Fund A and Fund D', 17, { subject: 'Fund A and Fund B', pct: 12, funds: ['Fund A', 'Fund B'] }]);
  });

  test('where no pair is compared today, a pair is given from the review\'s own band for a high overlap, and it has no pair of today', () => {
    const one = overlap(['Fund A'], []), high = D030.pairHighPct;
    assert.equal(high, 35);
    assert.deepEqual(pairLimit(one, overlap(['Fund A', 'Fund D'], [[0, 1, high]])), { kind: 'pair', status: 'closer', key: 'pair', subject: 'Fund A and Fund D', funds: ['Fund A', 'Fund D'], band: null, min: null, max: null, now: null, after: 35 });
    assert.equal(pairLimit(one, overlap(['Fund A', 'Fund D'], [[0, 1, high - 0.01]])), null);
    assert.equal(pairLimit(null, overlap(['Fund A', 'Fund D'], [[0, 1, 60]]))?.after, 60);
    // no pair after the plan: nothing
    assert.equal(pairLimit(today, one), null);
    assert.equal(pairLimit(today, null), null);
  });
});
