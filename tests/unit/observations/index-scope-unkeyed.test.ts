// covers: E-131 Q-30 M5b
// W-60 item 1 (review V-56b F1): the scope-level index result carries the share of the equity that could not be compared
// (no company key), as the fund and sleeve rows already do (`unkeyedShare`). Path index.scopeUnkeyed[<index>]: the engine's
// IndexComparison.unkeyed of the scope's overlap, copied: { book, proxy }, each a share 0 to 1. No figure changes.
// The synthetic family of index-paths.test.ts: Papa (1 cr) lists 60 of its equity by company, Quebec (3 cr) 48; by market value
// (60 x 1 + 48 x 3) / 4 = 51 of the family's equity is listed, so 0.49 could not be compared. The proxy here lists 90% of its
// own equity by company (keyedShare 0.9), so 0.10 of the proxy's could not be compared.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PresentValue, Value } from '../../../app/src/model/value.ts';
import { present } from '../../../app/src/engine/value.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { reviewOf, WORLD } from '../../helpers/lookthrough-world.ts';
import { lookthroughOf } from '../../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { indexResultsOf, INDEX_NAMES, chooseProxy, type IndexProxy } from '../../../app/src/engine/lookthrough/index-proxy.ts';
import { composeRun } from '../../../app/src/observations/compose.ts';
import { evaluateRules } from '../../../app/src/observations/framework.ts';
import { OBSERVATION_THRESHOLDS } from '../../../app/src/observations/thresholds.ts';
import { pctText } from '../../../app/src/observations/rules/div-08.ts';
import { DIV_09 } from '../../../app/src/observations/rules/div-09.ts';
import { FUNDS_BY_CATEGORY_INDEX, INDEX_PATHS, INDEX_UNKEYED_PATHS, indexMetricsOf, indexPath, observationInputOf, SCOPES_DIFFER, SLEEVES_BY_CATEGORY_INDEX } from '../../../app/src/observations/adapter.ts';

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
  holdings: { weights: new Map([[KEY.hdfc, 20], [KEY.infy, 20], [KEY.cummins, 5]]), keyedPct: 45, keyedShare: 0.9 }, asOn: day, footnote: 'Nifty 500: proxied by Test Nifty 500 Index Fund-Reg(G)',
};
const noProxy = (index: string): IndexProxy => ({ index, choice: chooseProxy(index, []), holdings: null, asOn: day, footnote: `${index}: not available: no proxy fund` });
const proxies = INDEX_NAMES.map((i) => (i === 'Nifty 500' ? proxy500 : noProxy(i)));
const results = indexResultsOf(family.basis.key, family.equity, itemsFor(review.holdings), proxies);
const v = <T>(x: Value<unknown>): T => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as PresentValue<T>).v; };
const P = (i: string) => `index.scopeUnkeyed[${i}]`;

describe('W-60 item 1: the scope\'s unkeyed share on the index paths', () => {
  const input = observationInputOf(family, 'RO', '2026-10-31', undefined, undefined, results);

  test('index.scopeUnkeyed[Nifty 500] is the engine\'s { book, proxy }, copied: 0.49 of the family\'s equity and 0.10 of the proxy\'s', () => {
    const u = v<{ book: number; proxy: number }>(input.metrics[P('Nifty 500')]!);
    const engine = results.byIndex.find((e) => e.proxy.index === 'Nifty 500')!.overlap.unkeyed;
    assert.deepEqual(u, engine, 'copied, not recomputed');
    assert.ok(Math.abs(u.book - 0.49) < 1e-9, String(u.book));
    assert.ok(Math.abs(u.proxy - 0.1) < 1e-9, String(u.proxy));
  });

  test('no figure changes: index.overlap and index.activeShare are the same objects as without the new path', () => {
    const o = input.metrics[indexPath('overlap', 'Nifty 500')]!;
    assert.equal(o, results.byIndex.find((e) => e.proxy.index === 'Nifty 500')!.overlap.overlap);
    assert.equal(INDEX_PATHS.length, 18, 'the three kinds of path per index are unchanged');
    assert.equal(INDEX_UNKEYED_PATHS.length, INDEX_NAMES.length);
  });

  test('an index with no proxy: missing, "not available: no proxy fund"', () => {
    const m = input.metrics[P('Nifty 50')]!;
    assert.ok(m.kind === 'missing' && /not available: no proxy fund/.test(m.reason), JSON.stringify(m));
  });

  test('a scope figure below coverage_silent still says how much could not be compared (the engine knows both sides)', () => {
    const low = indexResultsOf(family.basis.key, family.equity, itemsFor(review.holdings), [proxy500], { coverageSilent: 1.5 });
    const m = indexMetricsOf(low, family.basis.key);
    assert.equal(m[indexPath('overlap', 'Nifty 500')]!.kind, 'missing');
    assert.ok(Math.abs(v<{ book: number }>(m[P('Nifty 500')]!).book - 0.49) < 1e-9);
  });

  test('the scope refusal covers the new path: the family\'s result on a client\'s view is refused', () => {
    const m = observationInputOf(clientA, 'RO', '2026-10-31', undefined, undefined, results).metrics;
    for (const p of INDEX_UNKEYED_PATHS) {
      const x = m[p]!;
      assert.ok(x.kind === 'missing' && x.reason.includes(SCOPES_DIFFER), `${p}: ${JSON.stringify(x)}`);
    }
    void B;
  });
});

// W-60c B3 (a): the rows of the category-index paths carry the PROXY's unmatched part from the engine's unkeyed.proxy, apart from
// the row's own (unkeyed.book). Here the proxy lists 90% of its equity by company: 0.10 on every row, whatever the row's coverage.
describe('W-60c B3 (a): proxyUnkeyedShare on the category rows is the engine\'s unkeyed.proxy', () => {
  test('the Flexi Cap sleeve and its funds: proxyUnkeyedShare 0.10 (copied), unkeyedShare the row\'s own', () => {
    // coverage_silent 0.3 here (an engine option), so Quebec (0.48 of its equity listed) has a figure and the sleeve is present
    const low = indexResultsOf(family.basis.key, family.equity, itemsFor(review.holdings), proxies, { coverageSilent: 0.3 });
    const m = observationInputOf(family, 'RO', '2026-10-31', undefined, undefined, low).metrics;
    const rows = [...v<Array<{ kind: string; key: string; proxyUnkeyedShare?: number; unkeyedShare?: number; coverage?: number }>>(m[FUNDS_BY_CATEGORY_INDEX]!), ...v<Array<{ kind: string; key: string; proxyUnkeyedShare?: number; unkeyedShare?: number }>>(m[SLEEVES_BY_CATEGORY_INDEX]!)];
    const engine = low.byIndex.find((e) => e.proxy.index === 'Nifty 500')!.rows;
    assert.ok(rows.length >= 3, JSON.stringify(rows));
    for (const r of rows) {
      const e = engine.find((x) => x.kind === r.kind && x.key === r.key)!;
      assert.equal(r.proxyUnkeyedShare, e.comparison.unkeyed.proxy, r.key);
      assert.equal(r.unkeyedShare, e.comparison.unkeyed.book ?? undefined, r.key);
      assert.ok(Math.abs(r.proxyUnkeyedShare! - 0.1) < 1e-9, `${r.key}: ${r.proxyUnkeyedShare}`);
    }
  });

  // A proxy that really is partly unmatched: it lists 70% of its equity by company (keyedShare 0.7), so 30.00% of the proxy's
  // portfolio cannot be matched, below coverage_qualify 0.8. The sleeve (Papa 1 cr + Quebec 3 cr, both with a company list) is
  // made to fire by a table whose sleeve threshold is 100 (a test table; the shipped value is unchanged). The proxy sentence prints
  // the engine's unkeyed.proxy, 30.00%, and the sleeve's own part (unkeyed.book, 49.00%) in its own clause; the combined coverage
  // is never printed.
  test('a sleeve whose proxy is partly unmatched: the proxy sentence prints the engine\'s proxy figure (30.00%)', () => {
    const proxy70: IndexProxy = { ...proxy500, holdings: { ...proxy500.holdings!, keyedShare: 0.7 } };
    const r70 = indexResultsOf(family.basis.key, family.equity, itemsFor(review.holdings), INDEX_NAMES.map((i) => (i === 'Nifty 500' ? proxy70 : noProxy(i))), { coverageSilent: 0.3 });
    const input = observationInputOf(family, 'RO', '2026-10-31', undefined, undefined, r70);
    const table = { ...OBSERVATION_THRESHOLDS, values: { ...OBSERVATION_THRESHOLDS.values, sleeve_active_share_low_pct: 100 } };
    const c = composeRun(evaluateRules([DIV_09], input, table), [DIV_09]);
    const engine = r70.byIndex.find((e) => e.proxy.index === 'Nifty 500')!.rows.find((x) => x.kind === 'sleeve')!.comparison;
    assert.ok(Math.abs(engine.unkeyed.proxy! - 0.3) < 1e-9, String(engine.unkeyed.proxy));
    const t = c.shown[0]!.text!.parts.evidence;
    assert.match(t, new RegExp(`; ${pctText(engine.unkeyed.book! * 100).replace('.', '\\.')} of the sleeve is cash or holdings that cannot be matched to a listed company, and counts as different from the index; 30\\.00% of the proxy fund's portfolio is cash or holdings that cannot be matched to a listed company\\.$`));
    const cov = engine.activeShare.kind === 'value' ? engine.activeShare.coverage : undefined;
    assert.ok(cov !== undefined && !t.includes(pctText(cov * 100)), `the combined coverage ${cov} is not printed: ${t}`);
  });
});
