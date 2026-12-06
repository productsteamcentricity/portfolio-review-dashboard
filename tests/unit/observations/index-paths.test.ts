// covers: E-131 Q-30 M5b
// The adapter's index paths (app/src/observations/adapter.ts indexMetricsOf): copied from the index-proxy engine's results of
// ONE scope. A synthetic family through the real look-through (tests/helpers/lookthrough-world.ts); the proxy is built by hand.
// Papa (1 cr) lists HDFC Bank 30, Infosys 20, Cummins India 10; Quebec (3 cr, client B) Infosys 25, Cummins Inc 12, HDFC Bank 10, Nil 1.
// Family equity exposure 4: HDFC 15, Infosys 23.75, Cummins India 2.5, Cummins Inc 9, Nil 0.75 (see index-proxy.test.ts).
// Proxy HDFC 20, Infosys 20, Cummins India 5: family overlap 15 + 20 + 2.5 = 37.5, active share 62.5.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PresentValue, Value } from '../../../app/src/model/value.ts';
import { present } from '../../../app/src/engine/value.ts';
import { dayToIso } from '../../../app/src/engine/dates.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { committedRatingMap } from '../../helpers/lookthrough.ts';
import { indexResultsOf, INDEX_NAMES, chooseProxy, type IndexProxy } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { INDEX_PATHS, indexMetricsOf, indexPath, observationInputOf, SCOPES_DIFFER, type IndexActiveShareRowOut } from '../../../app/src/observations/adapter.ts';

const CR = 1e7;
const A = 'Sample Client A';
const B = 'Sample Client B';
const book = [
  bookRow({ name: 'Papa Flexi Cap Fund-Reg(G)', asset: 'Equity', client: A, dist: 'North', amc: 'HDFC', cat: 'Flexi Cap Fund', folio: 'F1', mv: 1 * CR }),
  bookRow({ name: 'Quebec Large Cap Fund-Reg(G)', asset: 'Equity', client: B, dist: 'North', amc: 'HDFC', cat: 'Flexi Cap Fund', folio: 'F2', mv: 3 * CR }),
];
const review = reviewOf(book);
const lt = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
const family = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
const clientA = lt.scopes.find((s) => s.basis.label === A)!;
const itemsFor = (hs: typeof review.holdings) => itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, WORLD)])));
const day = present(20757, 'date', { sources: ['VINTAGE'], method: 'test' });
const KEY = { hdfc: 'isin:INE040A01034', infy: 'isin:INE009A01021', cummins: 'isin:INE298A01020' };
const proxy500: IndexProxy = {
  index: 'Nifty 500',
  choice: { kind: 'proxy', index: 'Nifty 500', fundKey: 'Test Nifty 500 Index Fund-Reg(G)', aumCr: 10, candidates: 3, ruleVersion: 1 },
  holdings: { weights: new Map([[KEY.hdfc, 20], [KEY.infy, 20], [KEY.cummins, 5]]), keyedPct: 45, keyedShare: 1 }, asOn: day, footnote: 'Nifty 500: proxied by Test Nifty 500 Index Fund-Reg(G)',
};
const noProxy = (index: string): IndexProxy => ({ index, choice: chooseProxy(index, []), holdings: null, asOn: day, footnote: `${index}: not available: no proxy fund` });
const proxies = INDEX_NAMES.map((i) => (i === 'Nifty 500' ? proxy500 : noProxy(i)));
const results = indexResultsOf(family.basis.key, family.equity, itemsFor(review.holdings), proxies);
const v = <T>(x: Value<unknown>): T => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as PresentValue<T>).v; };

describe('the index paths of one scope', () => {
  const input = observationInputOf(family, 'RO', '2026-10-31', undefined, undefined, results);

  test('index.overlap[Nifty 500] is the engine\'s figure, unrounded: 37.5; its active share rows are 62.5 for the sleeve', () => {
    const o = input.metrics[indexPath('overlap', 'Nifty 500')]!;
    assert.ok(Math.abs(v<number>(o) - 37.5) < 1e-9);
    assert.equal(o, results.byIndex.find((e) => e.proxy.index === 'Nifty 500')!.overlap.overlap, 'copied, not recomputed');
    const rows = v<IndexActiveShareRowOut[]>(input.metrics[indexPath('activeShare', 'Nifty 500')]!);
    const sleeve = rows.find((r) => r.kind === 'sleeve')!;
    assert.ok(Math.abs(sleeve.activeShare! - 62.5) < 1e-9 && Math.abs(sleeve.overlap! - 37.5) < 1e-9);
    assert.ok(Math.abs(sleeve.unkeyedShare! - 0.49) < 1e-9, 'the sleeve lists 51 of its equity by company: 49% could not be compared');
    assert.deepEqual(rows.filter((r) => r.kind === 'fund').map((r) => r.label).sort(), ['Papa Flexi Cap Fund-Reg(G)', 'Quebec Large Cap Fund-Reg(G)']);
  });

  test('index.proxy[Nifty 500] names the fund, its AUM and date; an index with no proxy is "not available: no proxy fund" on all three paths', () => {
    const p = v<{ fund: string; aumCr: number; asOn: string }>(input.metrics[indexPath('proxy', 'Nifty 500')]!);
    assert.deepEqual([p.fund, p.aumCr, p.asOn], ['Test Nifty 500 Index Fund-Reg(G)', 10, dayToIso(20757)]);
    for (const kind of ['proxy', 'overlap', 'activeShare'] as const) {
      const m = input.metrics[indexPath(kind, 'Nifty 50')]!;
      assert.equal(m.kind, 'missing', kind);
      assert.match((m as { reason: string }).reason, /not available: no proxy fund/);
    }
  });

  test('every index has all three paths, and the page\'s other paths are unchanged', () => {
    for (const p of INDEX_PATHS) assert.ok(p in input.metrics, p);
    assert.equal(INDEX_PATHS.length, 18);
    const plain = observationInputOf(family, 'RO', '2026-10-31');
    // W-71: overlap.funds reads each fund's passive flag from the index results (null without them); nothing else of it changes
    const noPassive = (x: unknown) => (x && typeof x === 'object' && 'v' in x && Array.isArray((x as { v: unknown }).v)
      ? { ...x, v: ((x as { v: Array<Record<string, unknown>> }).v).map(({ passive: _p, ...rest }) => rest) } : x);
    for (const k of Object.keys(plain.metrics).filter((x) => !x.startsWith('index.'))) {
      if (k === 'overlap.funds') assert.deepEqual(noPassive(input.metrics[k]), noPassive(plain.metrics[k]), k);
      else assert.deepEqual(input.metrics[k], plain.metrics[k], k);
    }
  });

  test('a fund whose figure is missing is a row with `why`, never 0', () => {
    const low = indexResultsOf(family.basis.key, family.equity, itemsFor(review.holdings), [proxy500], { coverageSilent: 1.5 });
    const rows = v<IndexActiveShareRowOut[]>(indexMetricsOf(low, family.basis.key)[indexPath('activeShare', 'Nifty 500')]!);
    assert.ok(rows.every((r) => r.activeShare === undefined && /below coverage_silent 1\.5/.test(r.why ?? '')));
  });
});

describe('one scope: a family figure never appears on a client\'s view', () => {
  test('the family\'s results on a client\'s look-through: every index path missing, "inputs are from different scopes"', () => {
    const m = observationInputOf(clientA, 'RO', '2026-10-31', undefined, undefined, results).metrics;
    for (const p of INDEX_PATHS) {
      const x = m[p]!;
      assert.ok(x.kind === 'missing' && x.reason.startsWith(`${p}: ${SCOPES_DIFFER}`), `${p}: ${JSON.stringify(x)}`);
    }
  });
  test('an empty or absent scope key is refused, never skipped', () => {
    for (const key of ['', undefined as never]) {
      const m = indexMetricsOf(results, key);
      assert.ok(INDEX_PATHS.every((p) => m[p]!.kind === 'missing' && (m[p] as { reason: string }).reason.includes(SCOPES_DIFFER)));
    }
    const noLabel = indexMetricsOf({ ...results, scope: '' }, family.basis.key);
    assert.ok(INDEX_PATHS.every((p) => noLabel[p]!.kind === 'missing'));
  });
  test('the client\'s own results on the client\'s look-through are accepted', () => {
    const own = indexResultsOf(clientA.basis.key, clientA.equity, itemsFor(review.holdings.filter((h) => h.clientId === review.clients.find((c) => c.label === A)?.id)), [proxy500]);
    const m = observationInputOf(clientA, 'RO', '2026-10-31', undefined, undefined, own).metrics;
    assert.equal(m[indexPath('overlap', 'Nifty 500')]!.kind, 'value');
  });
  test('no results at all: every index path missing, with the caller\'s reason', () => {
    const m = indexMetricsOf(undefined, 'family', 'index results are not computed on screen');
    for (const p of INDEX_PATHS) assert.ok(m[p]!.kind === 'missing' && /index results are not computed on screen/.test((m[p] as { reason: string }).reason), p);
  });
});
