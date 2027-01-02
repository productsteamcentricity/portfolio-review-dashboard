// covers: E-142 KI-600
// CR-0089: XIRR and BMXIRR in the view of one distributor, from the two files as they are loaded (invented; tests/fixtures/irr-join-book.cjs, valued to
// 30 Nov 2026). The view pools the transactions that are its own, also of a fund held through two distributors. The answers do not come from the app: each
// is solved below from the book's own rows, filtered by the distributor's code, and the first ones are also worked by hand (a purchase at the rate r is
// worth invested x (1 + r)^3 three years later).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { HoldingFlowIndex } from '../../../app/src/engine/returns/sleeve-xirr.ts';
import type { ReviewScopeReturns } from '../../../app/src/engine/returns/review-returns.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { applyHoldingReturns } from '../../../app/src/engine/returns/holding-returns.ts';
import { flowsOfScope, returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { sleeveXirr } from '../../../app/src/engine/returns/sleeve-xirr.ts';
import { buildReturnsVM } from '../../../app/src/views/returns.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the fixture is JavaScript
const T = createRequire(import.meta.url)('../../fixtures/irr-join-book.cjs') as Any;
const { P, Q, FUND, DIST } = T as { P: string; Q: string; FUND: Record<string, string>; DIST: Record<string, [string, string]> };
const [ALPHA, BETA, GAMMA] = [DIST.alpha![0], DIST.beta![0], DIST.gamma![0]];
const two = (x: number): number => Math.round(x * 100) / 100;
const r2 = (v: Value<number>): number | string => (v.kind === 'value' ? two(v.v) : v.reason);

function load(book: Any, o?: Any) {
  const f = T.files(loadSheetJS(), book, o), w = nodeWiring(), l = w.loadIrrFile!(f.irr, 'irr.xlsx');
  if (!('irr' in l)) throw new Error(l.kind);
  const loaded = reviewOf(w, { id: 'distributor-view', bytes: f.base }, { asOn: ymdToDay(2026, 11, 30)! } as never).review;
  const returns = returnsForReview(loaded, l.irr), review = applyHoldingReturns(loaded, l.irr);
  const view = (label: string): ReviewScopeReturns => returns.scopes.find((s) => s.label === label)!;
  const total = (label: string): Any[] => { const r = view(label).result; return [r2(r.fund.xirr), r2(r.bench.xirr)]; };
  return { returns, review, view, total, irr: l.irr };
}

/** The XIRR of rows of the book, without the app: halving the interval on the sum of a x (1 + r)^(days before the close / 365). */
function solve(rows: ReadonlyArray<{ d: number; a: number }>): number {
  let lo = -0.9999, hi = 50;
  const worth = (r: number): number => rows.reduce((s, t) => s + t.a * (1 + r) ** (t.d / 365), 0);
  for (let i = 0; i < 300; i++) { const m = (lo + hi) / 2; if (worth(m) > 0) lo = m; else hi = m; }
  return two(lo * 100);
}
const pooled = (rows: ReadonlyArray<readonly [number, number]>): number => two(((rows.reduce((s, [inv, r]) => s + inv * (1 + r / 100) ** 3, 0) / rows.reduce((s, [inv]) => s + inv, 0)) ** (1 / 3) - 1) * 100);

/** Every line of a view against the book's rows of that distributor: the whole, each client, asset class, product and fund. */
function everyLine(x: ReturnType<typeof load>, book: Any, code: string): number {
  const mine = (rows: Any[], n: { level: string; label: string; clientLabel: string | null }, funds?: Set<string>): Any[] => rows.filter((t) => t.dist === DIST[code]![1]
    && (n.level === 'portfolio' || t.client === n.clientLabel) && (!funds || funds.has(t.name)));
  const { tree } = x.view(DIST[code]![0]).result;
  const fundsUnder = (key: string): Set<string> => new Set(tree.filter((n) => n.level === 'instrument' && n.key.startsWith(key)).map((n) => n.label));
  for (const n of tree) {
    const at = { level: n.level, label: n.label, clientLabel: n.clientId === null ? null : x.review.clients.find((c) => c.id === n.clientId)!.label }, of = fundsUnder(n.key);
    const fund = mine(book.fund, at, of), bench = mine(book.bench, at, of);
    assert.deepEqual([n.fund.flows, n.bench.flows], [fund.length, bench.length], `${code}, ${n.level} ${n.label}: its own transactions, each once`);
    assert.deepEqual([r2(n.fund.xirr), r2(n.bench.xirr)], [solve(fund), solve(bench)], `${code}, ${n.level} ${n.label}`);
  }
  return tree.length;
}
/** The flows of a fund over every view are the fund's in the whole portfolio. */
const flowsIn = (s: ReviewScopeReturns, fund: string): number => s.result.tree.filter((n) => n.level === 'instrument' && n.label === fund).reduce((t, n) => t + n.fund.flows, 0);

describe('CR-0089: the view of one distributor', () => {
  test('a fund through two distributors: each view its own transactions, by hand', () => {
    const b = T.join([T.held(P, FUND.mid, 'alpha', 1.2e7, 18, 12), T.held(P, FUND.mid, 'beta', 0.8e7, 6, 9), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.held(Q, FUND.liquid, 'beta', 0.4e7, 6, 6.2)]);
    const x = load(b);
    assert.deepEqual(x.total(ALPHA), [pooled([[1.2, 18], [1, 14]]), pooled([[1.2, 12], [1, 11]])]);
    assert.deepEqual(x.total(ALPHA), [16.22, 11.55]);
    assert.deepEqual(x.total(BETA), [6, pooled([[0.8, 9], [0.4, 6.2]])]);
    assert.equal(everyLine(x, b, 'alpha') + everyLine(x, b, 'beta'), 6 + 9);
    for (const d of [ALPHA, BETA]) assert.deepEqual([x.view(d).result.reconciliation.reasons, x.view(d).benchCoverage.share, x.view(d).result.reconciliation.notInView], [[], 1, undefined]);
    /* the screen's model, which the slides and the workbook read */
    const vm = buildReturnsVM(x.returns, x.review).scopes.find((s) => s.label === ALPHA)!;
    assert.deepEqual([vm.headline.fund.display.text, vm.headline.bench.display.text, vm.headline.flowsText], ['16.22%', '11.55%', '4 fund flows from 1 Dec 2023 to 30 Nov 2026']);
  });

  test('instalments, sales and a fund sold out at both: every line of every view, and together every transaction once', () => {
    const V = FUND.value!, H = T.HELD as number, lot = [3e5, H], sip = [1, 2, 3, 4].map((i) => [2e4, 400 + 30 * i]);
    const b = T.join([
      T.byUnits(P, V, [['alpha', H, 'Purchase', [lot]], ['alpha', 300, 'Redemption', [[1e5, H]]], ['alpha', 0, 'Closing Market Value', [[2e5, H]]],
        ...sip.map((s) => ['beta', s[1], 'Purchase', [s]]), ['beta', 0, 'Closing Market Value', sip]], [['alpha', [[2e5, H]], null, null], ['beta', sip, null, null]]),
      T.sold(P, FUND.flexiIdcw, 'alpha', 5e6, 2555, 1825, -10, 9), T.sold(P, FUND.flexiIdcw, 'beta', 3e6, 1460, 600, 7, 8),
      T.held(P, FUND.mid, 'gamma', 1e7, 9, 8), T.sold(P, V, 'gamma', 2e6, 900, 500, 11, 10), T.held(Q, FUND.flexi, 'beta', 2e7, 13, 12),
    ]);
    const x = load(b), views = [ALPHA, BETA, GAMMA].map(x.view), family = x.returns.scopes[0]!;
    for (const code of ['alpha', 'beta', 'gamma']) assert.ok(everyLine(x, b, code) > 4, code);
    for (const fund of [V, FUND.flexiIdcw!, FUND.mid!, FUND.flexi!]) {
      assert.equal(views.reduce((s, v) => s + flowsIn(v, fund), 0), flowsIn(family, fund), fund);
      assert.ok(flowsIn(family, fund) > 0);
    }
    assert.equal(views.reduce((s, v) => s + v.result.fund.flows, 0), b.fund.length);
    /* a closed position stays in the view's total since inception, as in the whole portfolio's, and is listed */
    assert.deepEqual(views.map((v) => v.result.reconciliation.redeemed.map((r) => [r.instrumentName, r.flows])), [[[FUND.flexiIdcw, 2]], [[FUND.flexiIdcw, 2]], [[V, 2]]]);
    for (const v of views) assert.equal(v.benchCoverage.share, 1);
  });

  test('a client with one distributor: the same figures in that view as in the whole portfolio', () => {
    const x = load(T.join([T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.held(P, FUND.mid, 'alpha', 2e7, 9, 10), T.sold(P, FUND.liquid, 'alpha', 3e6, 1460, 1095, 5, 6)]));
    const [family, client, view] = x.returns.scopes as [ReviewScopeReturns, ReviewScopeReturns, ReviewScopeReturns];
    for (const s of [family, client]) assert.deepEqual({ ...view.result, scope: null, unassigned: null }, { ...s.result, scope: null, unassigned: null });
    assert.deepEqual(x.total(ALPHA), [solve(x.irr.fund.map((t) => ({ d: t.day === undefined ? 0 : ymdToDay(2026, 11, 30)! - t.day, a: t.amountRupees }))), r2(family.result.bench.xirr)]);
  });

  test('a fund that is not told apart: the reason, no total, and none of the other distributor\'s transactions', () => {
    const book = (): Any => T.join([T.held(P, FUND.mid, 'alpha', 1.2e7, 18, 12), T.held(P, FUND.mid, 'beta', 0.8e7, 6, 9), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.held(P, FUND.debt, 'beta', 1e7, 8, 7)]);
    const H = T.HELD as number, lot = [2e5, H];
    const cases: Array<[string, (b: Any) => Any, RegExp]> = [
      ['a row with no distributor', (b) => { b.fund[0].dist = null; return b; }, /or some under none, and the transactions do not show which are whose$/],
      ['a row with no price', (b) => { b.fund[0].price = null; return b; }, /under more than one distributor/],
      ['units that went from one to the other', (b) => T.join([b, T.byUnits(P, FUND.value, [['alpha', H, 'Purchase', [lot]], ['alpha', 100, 'Transfer Out', [lot]], ['beta', 100, 'Transfer In', [lot]], ['beta', 0, 'Closing Market Value', [lot]]], [['beta', [lot], 12, 9]])]), /^Krishna Value Fund.*: its flows are under more than one distributor/],
    ];
    for (const [what, change, why] of cases) {
      const x = load(change(book()));
      for (const d of [ALPHA, BETA]) {
        const r = x.view(d).result;
        assert.equal(r.reconciliation.reasons.length, 1, what);
        assert.match(r.reconciliation.reasons[0]!, why, what);
        assert.deepEqual([r.fund.gap, r.bench.gap], ['not-reconciled', 'not-reconciled'], what);
      }
      assert.equal(typeof x.total('Family')[0], 'number', `${what}: the whole portfolio has its figure`);
    }
    /* all of the fund's rows under one distributor and a row of it at each in the base file */
    const one = book();
    for (const t of [...one.fund, ...one.bench]) if (t.name === FUND.mid) t.dist = DIST.alpha![1];
    const x = load(one);
    assert.match(x.view(ALPHA).result.reconciliation.reasons[0]!, /its flows are under one distributor and a holding of it is with another$/);
    const beta = x.view(BETA).result;
    assert.equal(beta.fund.gap, 'under-coverage', 'the other holding has no transactions of its own there: 0.95 of 2.2 Cr is not 90%');
    assert.deepEqual(beta.reconciliation.notInView?.map((id) => x.review.holdings.find((h) => h.id === id)!.instrumentName), [FUND.mid]);
    assert.ok(buildReturnsVM(x.returns, x.review).scopes.find((s) => s.label === BETA)!.notes.some((n) => n.id === 'not-in-view' && n.text.endsWith(`under none: ${FUND.mid}.`)));
    /* the sleeves of that view pool none of the fund either (SWOT, CIO pages) */
    const held = x.review.holdings.filter((h) => h.distributorLabel === BETA), sleeve = (f: HoldingFlowIndex | null) => sleeveXirr(held, f).fund.kind;
    assert.deepEqual([sleeve(flowsOfScope(x.returns, 'family')), sleeve(flowsOfScope(x.returns, x.view(BETA).key))], ['value', 'missing']);
  });

  test('benchmark rows under the other distributor: the reason, never a benchmark over other money (review V-297)', () => {
    const book = (): Any => T.join([T.held(P, FUND.mid, 'alpha', 1.2e7, 18, 12), T.held(P, FUND.mid, 'beta', 0.8e7, 6, 9), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.held(Q, FUND.liquid, 'beta', 0.4e7, 6, 6.2)]);
    const WHY = /^Kaveri Midcap Fund.*: its benchmark rows under one distributor do not match its fund rows there$/;
    const ofAlpha = (b: Any): number => solve(b.bench.filter((t: Any) => t.dist === DIST.alpha![1]));
    const moved = (which: (t: Any) => boolean): Any => { const b = book(); for (const t of b.bench) if (t.name === FUND.mid && t.dist === DIST.beta![1] && which(t)) t.dist = DIST.alpha![1]; return b; };
    assert.equal(ofAlpha(book()), 11.55);
    const reason = (x: ReturnType<typeof load>, d: string): void => { const r = x.view(d).result; assert.deepEqual([r.fund.gap, r.bench.gap, r.reconciliation.reasons.length], ['not-reconciled', 'not-reconciled', 1]); assert.match(r.reconciliation.reasons[0]!, WHY); };
    const purchase = moved((t) => t.a < 0), all = moved(() => true), closing = moved((t) => t.a > 0);
    assert.deepEqual([ofAlpha(purchase), ofAlpha(all)], [0.59, 10.88], 'what the view showed');
    for (const b of [purchase, closing]) { const x = load(b); reason(x, ALPHA); reason(x, BETA); }
    /* with every row under Alpha, Beta has no benchmark rows to mix: its fund figure stands, its benchmark is not covered */
    const x = load(all), beta = x.view(BETA).result;
    reason(x, ALPHA);
    assert.deepEqual([r2(beta.fund.xirr), beta.bench.gap, beta.reconciliation.reasons], [6, 'under-coverage', []]);
    assert.deepEqual([purchase, all, closing].map((b) => load(b).total('Family')[0]), [12.82, 12.82, 12.82], 'the whole portfolio pools every row');
    /* a few units of a long plan: the money agrees within the tolerance, the number of rows does not */
    const plan = [...Array(99)].map((_x, i) => [1e3, 400 + 7 * i]);
    const sip = T.join([book(), T.byUnits(P, FUND.value, [['alpha', T.HELD, 'Purchase', [[2e5, T.HELD]]], ['alpha', 0, 'Closing Market Value', [[2e5, T.HELD]]], ...plan.map((s) => ['beta', s[1], 'Purchase', [s]]), ['beta', 0, 'Closing Market Value', plan]], [['alpha', [[2e5, T.HELD]], null, null], ['beta', plan, null, null]])]);
    assert.deepEqual(load(sip).view(ALPHA).result.reconciliation.reasons, []);
    sip.bench.find((t: Any) => t.name === FUND.value && t.dist === DIST.beta![1] && t.a < 0).dist = DIST.alpha![1];
    for (const d of [ALPHA, BETA]) assert.match(load(sip).view(d).result.reconciliation.reasons[0]!, /^Krishna Value Fund.*benchmark rows/);
  });

  test('benchmark rows of an account whose fund rows are not in the file: not in the other distributor\'s view', () => {
    const b = T.join([T.held(P, FUND.mid, 'alpha', 1.2e7, 18, 12), T.sold(P, FUND.mid, 'beta', 2e6, 900, 500, 11, 4), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.held(P, FUND.debt, 'beta', 1e7, 8, 7)]);
    b.fund = b.fund.filter((t: Any) => !(t.name === FUND.mid && t.dist === DIST.beta![1]));
    const x = load(b);
    assert.deepEqual(x.total(ALPHA), [16.22, 11.55]);
    assert.notEqual(r2(x.returns.scopes[1]!.result.tree.find((n) => n.label === FUND.mid)!.bench.xirr), 12, 'the client\'s view has them, as before');
  });

  test('a holding without a distributor in the base file: the reason, which names the base file, never the whole fund (review V-297)', () => {
    const b = T.join([T.held(P, FUND.mid, 'alpha', 1e7, 18, 12), T.held(P, FUND.mid, 'beta', 1e7, 6, 9), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11)]);
    const own = b.fund.filter((t: Any) => t.dist === DIST.alpha![1]);
    b.base[1].dist = '';
    const WHY = 'Kaveri Midcap Fund - Regular Plan - Growth (Sample Client P): a holding of it has no distributor in the base file; add it there';
    const split = load(b);
    for (const d of [ALPHA, BETA].filter((l) => split.returns.scopes.some((s) => s.label === l))) assert.deepEqual(split.view(d).result.reconciliation.reasons, [WHY], 'the report under two distributors');
    for (const t of [...b.fund, ...b.bench]) t.dist = DIST.alpha![1];
    assert.deepEqual([solve(b.fund), solve(own)], [12.89, 16.03], 'what the view showed, and its own two holdings');
    const x = load(b), r = x.view(ALPHA).result;
    assert.deepEqual([r.fund.gap, r.bench.gap, r.reconciliation.reasons], ['not-reconciled', 'not-reconciled', [WHY]]);
    assert.equal(x.total('Family')[0], 12.89, 'the whole portfolio as before');
  });

  test('a fund sold out with this distributor and held elsewhere is not "Redeemed" (review V-297 F1)', () => {
    const b = T.join([T.held(P, FUND.mid, 'alpha', 1e7, 18, 12), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.sold(P, FUND.mid, 'beta', 2e6, 900, 500, 11, 10), T.sold(P, FUND.value, 'beta', 2e6, 900, 500, 9, 8), T.held(P, FUND.debt, 'beta', 1e7, 8, 7)]);
    const x = load(b), vm = buildReturnsVM(x.returns, x.review);
    const words = (d: string): Any => { const s = vm.scopes.find((v) => v.label === d)!; return [s.tree.filter((n) => n.redeemedText !== null).map((n) => [n.label, n.redeemedText]).sort(), s.notes.find((n) => n.id === 'redeemed')?.text]; };
    assert.deepEqual(words(BETA), [[[FUND.mid, 'No current holding with this distributor'], [FUND.value, 'Redeemed']],
      '1 instrument has flows and no current holding; it stays in the since-inception figures: Krishna Value Fund - Regular Plan - Growth (Sample Client P). 1 instrument has flows and no current holding with this distributor; it stays in the since-inception figures: Kaveri Midcap Fund - Regular Plan - Growth (Sample Client P).']);
    assert.deepEqual(words(ALPHA), [[], undefined]);
    assert.match(words('Family')[1], /^1 instrument has flows and no current holding; it stays in the since-inception figures: Krishna/);
  });

  test('a small holding whose transactions are another\'s: the pooled figure of the rest from 90% of the value (CR-0085)', () => {
    const b = T.join([T.held(P, FUND.flexi, 'beta', 3e7, 14, 11), T.held(P, FUND.mid, 'beta', 1e6, 6, 9), T.held(P, FUND.debt, 'alpha', 1e7, 8, 7)]);
    for (const t of [...b.fund, ...b.bench]) if (t.name === FUND.mid) t.dist = null;
    const x = load(b);
    assert.deepEqual(x.total(BETA), [14, 11]);
    assert.equal(x.view(BETA).result.reconciliation.notInView?.length, 1);
  });

  test('two distributors of one name and two ARNs stay two', () => {
    const [one, other] = ['Sample Distributor (ARN-00001)', 'Sample Distributor (ARN-00002)'];
    const book = (written: [string, string]): Any => {
      const b = T.join([T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11), T.held(P, FUND.mid, 'beta', 2e7, 6, 9), T.held(P, FUND.debt, 'gamma', 1e7, 8, 7)]);
      for (const h of b.base) h.dist = h.dist === ALPHA ? one : h.dist === BETA ? other : h.dist;
      for (const t of [...b.fund, ...b.bench]) t.dist = t.dist === DIST.alpha![1] ? written[0] : t.dist === DIST.beta![1] ? written[1] : t.dist;
      return b;
    };
    const told = load(book([one, 'SAMPLE DISTRIBUTOR (ARN-2)']));
    assert.deepEqual([told.total(one), told.total(other), told.total(GAMMA)], [[14, 11], [6, 9], [8, 7]], 'the report states the ARN');
    const not = load(book(['Sample Distributor', 'Sample Distributor']));
    for (const d of [one, other]) {
      const r = not.view(d).result;
      assert.equal(r.fund.gap, 'not-reconciled');
      assert.equal(r.reconciliation.reasons.length, 2);
      assert.match(r.reconciliation.reasons[0]!, /its flows name a distributor that may be more than one of this portfolio's$/);
    }
    assert.deepEqual(not.total(GAMMA), [8, 7], 'no other view is touched');
    /* both through one fund, each ARN stated on every row: whose each row is is known, the accounts are told apart by the name alone (review V-297 F3) */
    const same = T.join([T.held(P, FUND.mid, 'alpha', 1e7, 18, 12), T.held(P, FUND.mid, 'beta', 1e7, 6, 9)]);
    for (const h of same.base) h.dist = h.dist === ALPHA ? one : other;
    for (const t of [...same.fund, ...same.bench]) t.dist = t.dist === DIST.alpha![1] ? one : other;
    for (const d of [one, other]) assert.match(load(same).view(d).result.reconciliation.reasons.join(), /: its flows are under distributors of one name with different ARNs, which this page does not tell apart within one fund$/);
    /* one with no second ARN in the files: the name is enough */
    const b = book(['Sample Distributor', 'x']);
    for (const h of b.base) if (h.dist === other) h.dist = GAMMA;
    for (const t of [...b.fund, ...b.bench]) if (t.dist === 'x') t.dist = DIST.gamma![1];
    assert.deepEqual(load(b).total(one), [14, 11]);
  });
});
