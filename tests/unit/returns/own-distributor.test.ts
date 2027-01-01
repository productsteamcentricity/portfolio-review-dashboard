// covers: E-142 KI-594
// CR-0080 on the new dashboard, from the two files as they are loaded (invented; tests/fixtures/irr-join-book.cjs, valued to 30 Nov 2026): a fund
// that one client holds through several distributors. Each holding its own XIRR, the fund's line the fund's own figure over all of them, every total
// each transaction once; and the cases that cannot be told apart, which keep the fund's figure. The answers are worked by hand: a purchase at the
// rate r is worth invested x (1 + r)^3 three years later. The rule is run against the current page's over generated funds by
// tests/parity/own-distributor.parity.test.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { ReviewScopeReturns } from '../../../app/src/engine/returns/review-returns.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { computeHoldingsSheets } from '../../../app/src/engine/aggregate/holdings-sheet.ts';
import { applyHoldingReturns } from '../../../app/src/engine/returns/holding-returns.ts';
import { distributorKey } from '../../../app/src/engine/returns/own-distributor.ts';
import { returnsForReview } from '../../../app/src/engine/returns/review-returns.ts';
import { buildHoldingsVM } from '../../../app/src/views/holdings.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the fixture is JavaScript
const T = createRequire(import.meta.url)('../../fixtures/irr-join-book.cjs') as Any;
const { P, Q, FUND, DIST } = T as { P: string; Q: string; FUND: Record<string, string>; DIST: Record<string, [string, string]> };
const ALPHA = DIST.alpha![0], BETA = DIST.beta![0];
const r2 = (v: Value<number>): number | string => (v.kind === 'value' ? Math.round(v.v * 100) / 100 : v.reason);

function load(book: Any, o?: Any) {
  const f = T.files(loadSheetJS(), book, o), w = nodeWiring(), l = w.loadIrrFile!(f.irr, 'irr.xlsx');
  if (!('irr' in l)) throw new Error(l.kind);
  const loaded = reviewOf(w, { id: 'own-distributor', bytes: f.base }, { asOn: ymdToDay(2026, 11, 30)! } as never).review;
  const review = applyHoldingReturns(loaded, l.irr), returns = returnsForReview(loaded, l.irr);
  const rows = (fund: string): Any[] => review.holdings.filter((h) => h.instrumentName === fund).map((h) => [h.clientLabel, h.distributorLabel, r2(h.xirr), r2(h.bmXirr)]);
  const totals = (client: string): Any[] => computeHoldingsSheets(review.holdings, { flows: returns.holdingFlows ?? null }).find((s) => s.clientLabel === client)!.rows.filter((x) => x.level !== 'item').map((x) => [x.label, r2(x.xirr), r2(x.bmXirr)]);
  return { loaded, review, returns, rows, totals, irr: l.irr };
}
const scopeOf = (x: ReturnType<typeof load>, label: string): ReviewScopeReturns => x.returns.scopes.find((s) => s.label === label)!;
/** The XIRR of purchases three years old, by hand: [invested, XIRR, BMXIRR]. */
const pooled = (rows: ReadonlyArray<readonly [number, number, number]>, k: 1 | 2): number =>
  Math.round(((rows.reduce((s, r) => s + r[0] * (1 + r[k] / 100) ** 3, 0) / rows.reduce((s, r) => s + r[0], 0)) ** (1 / 3) - 1) * 1e4) / 100;
const A = [1.2, 18, 12] as const, B = [0.8, 6, 9] as const, F = [1, 14, 11] as const;

describe('CR-0080: a fund through several distributors', () => {
  const x = load(T.book()), family = x.returns.scopes[0]!;

  test('each holding its own; the fund\'s line over all its distributors; the one sold out is named', () => {
    assert.deepEqual(x.rows(FUND.mid!), [[P, ALPHA, 18, 12], [P, BETA, 6, 9]]);
    assert.deepEqual(family.result.tree.filter((n) => n.level === 'instrument' && n.label === FUND.mid).map((n) => r2(n.fund.xirr)), [13.23], 'as the current page\'s Fund IRR line');
    assert.deepEqual(family.result.reconciliation.otherDistributors?.map((o) => [o.instrumentName, o.distributorLabel, o.flows]), [[FUND.mid, DIST.gamma![1], 2]]);
    assert.deepEqual(x.rows(FUND.flexiIdcw!), [[Q, BETA, 10, 11.5]], 'a fund on one row, as before');
  });

  test('the totals pool every transaction of their rows once: asset class, product and entity', () => {
    const flows = x.returns.holdingFlows!, keys = Object.values(flows.byHolding).flat();
    assert.equal(new Set(keys).size, keys.length, 'no two holdings of this book read one set of flows');
    const mid = x.review.holdings.filter((h) => h.instrumentName === FUND.mid).flatMap((h) => flows.byHolding[h.id as string]!);
    const inFile = x.irr.fund.filter((t) => t.instrumentName === FUND.mid);
    assert.equal(mid.reduce((n, k) => n + flows.fund[k]!.length, 0), inFile.length - 2, 'all the fund\'s rows but the two of the distributor sold out');
    assert.deepEqual(x.totals(P).filter((r) => r[0] === 'Equity'), [['Equity', pooled([A, B, F], 1), pooled([A, B, F], 2)]]);
    assert.equal(pooled([A, B, F], 1), 13.67);
    const cats = buildHoldingsVM(x.review, { returns: x.returns }).clients.find((c) => c.title.includes(P))!.byCategory.rows;
    assert.deepEqual(cats.filter((c) => c.asset === 'Equity').map((c) => [c.category, c.cells.xirr.text, c.cells.bmXirr.text]),
      [['Mid Cap Fund', '13.50%', '10.82%'], ['Flexi Cap Fund', '14.00%', '11.00%']], 'category');
    assert.deepEqual([pooled([A, B], 1), pooled([A, B], 2)], [13.5, 10.82]);
  });

  test('a view of one distributor: its holdings\' own figures in the contributors', () => {
    const line = (label: string): Any[] => scopeOf(x, label).result.contributions.rows.filter((r) => r.holdingIds.some((id) => x.review.holdings.find((h) => h.id === id)!.instrumentName === FUND.mid)).map((r) => [r.holdingIds.length, r2(r.xirr)]);
    assert.deepEqual([line(ALPHA), line(BETA)], [[[1, 18]], [[1, 6]]]);
    assert.deepEqual(line(family.label), [[2, 13.23]], 'over the family, one line: the fund\'s own figure, as on the current page');
  });

  const lot = [2e5, T.HELD] as const, V = FUND.value!;
  test('a change of distributor is no sale: the holding keeps the fund\'s figure, in one row or in several, and where no row writes it', () => {
    for (const rows of [
      [['alpha', T.HELD, 'Purchase', [lot]], ['alpha', 100, 'Transfer Out', [lot]], ['beta', 100, 'Transfer In', [lot]], ['beta', 0, 'Closing Market Value', [lot]]],
      [['alpha', T.HELD, 'Purchase', [lot]], ['alpha', 100, 'Redemption', [lot]], ['beta', 97, 'Purchase', [[1e5, T.HELD]]], ['beta', 95, 'Purchase', [[1e5, T.HELD]]], ['beta', 0, 'Closing Market Value', [lot]]],
      [['alpha', T.HELD, 'Purchase', [lot]], ['beta', 0, 'Closing Market Value', [lot]]],
    ]) for (const stated of [null, 12]) assert.deepEqual(load(T.join([T.byUnits(P, V, rows, [['beta', [lot], stated, 9]])])).rows(V).map((r) => r[1]), [BETA]);
    const x1 = load(T.join([T.byUnits(P, V, [['alpha', T.HELD, 'Purchase', [lot]], ['beta', 0, 'Closing Market Value', [lot]]], [['beta', [lot], null, null]])]));
    assert.deepEqual(x1.rows(V), [[P, BETA, 12, 9]], 'never the closing value alone');
    assert.equal(x1.returns.holdingFlows!.wholeOf, undefined);
  });

  test('rows that cannot be told apart share the fund\'s figure: no distributor column, a blank one, a price missing, the base file nearer to the fund\'s', () => {
    const shared = [[P, ALPHA, pooled([A, B], 1), pooled([A, B], 2)], [P, BETA, pooled([A, B], 1), pooled([A, B], 2)]];
    const two = (change?: (b: Any) => void): Any => { const b = T.join([T.held(P, FUND.mid, 'alpha', 1.2e7, 18, 12), T.held(P, FUND.mid, 'beta', 0.8e7, 6, 9), T.held(P, FUND.flexi, 'alpha', 1e7, 14, 11)]); change?.(b); return b; };
    assert.deepEqual(load(two()).rows(FUND.mid!), [[P, ALPHA, 18, 12], [P, BETA, 6, 9]], 'told apart');
    assert.deepEqual(load(two(), { drop: 'DISTRIBUTOR' }).rows(FUND.mid!), shared);
    assert.deepEqual(load(two(), { dropBench: 'DISTRIBUTOR' }).rows(FUND.mid!), shared, 'the benchmark side alone');
    assert.deepEqual(load(two((b) => { b.fund[0].dist = null; })).rows(FUND.mid!), shared);
    assert.deepEqual(load(two((b) => { b.fund[0].price = null; })).rows(FUND.mid!), shared);
    assert.deepEqual(load(two((b) => { b.base[0].x = b.base[1].x = 13.5; })).rows(FUND.mid!), shared);
    for (const o of [undefined, { drop: 'DISTRIBUTOR' }]) assert.deepEqual(load(two(), o).totals(P).at(-1)!.slice(1), [13.67, 10.88], 'the total is the same either way: each transaction once');
  });

  test('the two files write one distributor in two ways', () => {
    assert.equal(distributorKey('Beta Securities Ltd. (ARN-00002)'), distributorKey('BETA  SECURITIES LTD'));
    assert.notEqual(distributorKey('Beta Securities Ltd.'), distributorKey('Alpha Securities Ltd.'));
    assert.equal(distributorKey(null), '');
  });
});
