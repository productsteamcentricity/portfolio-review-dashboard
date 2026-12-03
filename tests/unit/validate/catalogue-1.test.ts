// covers: E-124 REQ-052
// Validation catalogue part 1: one triggering and one clean synthetic input per check, with the boundary where the
// architecture (section 16) gives a threshold: unmatched share above 5% (exactly 5% passes), holding days under 365.
// Hand-built objects; every figure is worked in the test.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOGUE_1, checkIrrReconciled, checkLookthroughPartial, checkUnmatched, checkWeightedReturnCoverage,
  checkYoungHoldingXirr, runCatalogue1, type CatalogueInput,
} from '../../../app/src/engine/validate/catalogue-1.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';

const prov = { sources: [], method: 'test' };
const num = (v: number, unit: 'cr' | 'pct' | 'days' = 'cr') => present(v, unit, prov);
const gone = () => missing(STATUS.NOT_AVAILABLE, 'test');

type H = { id: string; cmv: number | null; conf: 'exact' | 'unmatched' | null; xirr?: number | null; days?: number | null; incl?: boolean };
function holding(h: H): unknown {
  return {
    id: h.id,
    instrument: h.conf === null ? null : { productClass: 'MF', nameKey: h.id, resolution: { method: 'none', confidence: h.conf } },
    cmv: h.cmv === null ? gone() : num(h.cmv),
    xirr: h.xirr == null ? gone() : num(h.xirr, 'pct'),
    holdingDays: h.days == null ? gone() : num(h.days, 'days'),
    inclusion: h.incl === false ? { status: 'excluded', reasons: ['no-market-value'] } : { status: 'included' },
  };
}
function input(hs: H[], extra: Partial<CatalogueInput> = {}): CatalogueInput {
  const total = hs.filter((h) => h.incl !== false && h.cmv !== null).reduce((s, h) => s + (h.cmv ?? 0), 0);
  return {
    holdings: hs.map(holding) as CatalogueInput['holdings'],
    totals: { cmv: num(total) } as CatalogueInput['totals'],
    returns: null, lookthrough: null, weightedReturns: null,
    sourceId: 'src' as CatalogueInput['sourceId'],
    ...extra,
  };
}

describe('validate.unmatched-above-5pct (High)', () => {
  test('exactly 5% passes; just above fails with the share worked from the data', () => {
    // 5 of 100 Crore unmatched = 5.0%: not above the limit.
    assert.equal(checkUnmatched(input([{ id: 'a', cmv: 95, conf: 'exact' }, { id: 'b', cmv: 5, conf: 'unmatched' }])).status, 'passed');
    // 5.1 of 100 = 5.1%: fails.
    const o = checkUnmatched(input([{ id: 'a', cmv: 94.9, conf: 'exact' }, { id: 'b', cmv: 5.1, conf: 'unmatched' }]));
    assert.equal(o.status, 'failed');
    assert.equal(o.results.length, 1);
    const r = o.results[0]!;
    assert.equal(r.severity, 'High');
    assert.equal(r.blocksPublication, false);
    assert.equal(r.id, 'validate.unmatched-above-5pct:1');
    assert.match(r.message, /5\.1% of the market value/);
    assert.equal(r.count, 1);
  });
  test('just below passes; an excluded unmatched holding is not counted', () => {
    assert.equal(checkUnmatched(input([{ id: 'a', cmv: 95.1, conf: 'exact' }, { id: 'b', cmv: 4.9, conf: 'unmatched' }])).status, 'passed');
    assert.equal(checkUnmatched(input([{ id: 'a', cmv: 50, conf: 'exact' }, { id: 'b', cmv: null, conf: 'unmatched', incl: false }])).status, 'passed');
  });
  test('not run when matching has not run, when nothing is included, or an unmatched holding has no value', () => {
    assert.equal(checkUnmatched(input([{ id: 'a', cmv: 50, conf: null }])).status, 'not-run');
    assert.equal(checkUnmatched(input([{ id: 'a', cmv: null, conf: 'exact', incl: false }])).status, 'not-run');
    assert.equal(checkUnmatched(input([{ id: 'a', cmv: 50, conf: 'exact' }, { id: 'b', cmv: null, conf: 'unmatched' }])).status, 'not-run');
  });
});

describe('validate.irr-not-reconciled (High)', () => {
  const scope = (key: string, reconciled: boolean, reasons: string[]) => ({ key, result: { fund: { flows: 3 }, reconciliation: { reconciled, reasons } } });
  const rets = (scopes: unknown[]) => ({ sourceId: 'irr', scopes }) as unknown as CatalogueInput['returns'];
  test('an unreconciled scope fails with its reasons; reconciled scopes pass', () => {
    const o = checkIrrReconciled(input([], { returns: rets([scope('family', true, []), scope('client:x', false, ['Flows exceed holdings.'])]) }));
    assert.equal(o.status, 'failed');
    assert.equal(o.results.length, 1);
    assert.equal(o.results[0]!.severity, 'High');
    assert.match(o.results[0]!.message, /client:x/);
    assert.match(o.results[0]!.message, /Flows exceed holdings\./);
    assert.equal(checkIrrReconciled(input([], { returns: rets([scope('family', true, [])]) })).status, 'passed');
  });
  test('not run without an IRR file', () => {
    assert.equal(checkIrrReconciled(input([])).status, 'not-run');
  });
});

describe('validate.lookthrough-partial (Warning)', () => {
  const cov = (share: number | null, by: 'market-value' | 'holdings' = 'market-value') => ({
    coverage: { by, share: share === null ? gone() : num(share) },
  });
  const lt = (eq: number | null, debt: number | null) => ({
    scopes: [{ basis: { key: 'family', holdingIds: ['h1'] }, equity: cov(eq), debt: cov(debt, 'holdings') }],
  }) as unknown as CatalogueInput['lookthrough'];
  test('below 100% fails per sleeve with the share; exactly 100% passes', () => {
    const o = checkLookthroughPartial(input([], { lookthrough: lt(0.875, 1) }));
    assert.equal(o.status, 'failed');
    assert.equal(o.results.length, 1);
    assert.equal(o.results[0]!.severity, 'Warning');
    assert.match(o.results[0]!.message, /87\.5% of the market value of the equity sleeve/);
    const d = checkLookthroughPartial(input([], { lookthrough: lt(1, 0.5) }));
    assert.match(d.results[0]!.message, /50\.0% of the holdings of the debt sleeve/);
    assert.equal(checkLookthroughPartial(input([], { lookthrough: lt(1, 1) })).status, 'passed');
    assert.equal(checkLookthroughPartial(input([], { lookthrough: lt(0.999999, 1) })).status, 'failed');
  });
  test('a sleeve with no holding is skipped; not run when nothing was checked or no look-through', () => {
    assert.equal(checkLookthroughPartial(input([], { lookthrough: lt(null, null) })).status, 'not-run');
    assert.equal(checkLookthroughPartial(input([], { lookthrough: lt(null, 1) })).status, 'passed');
    assert.equal(checkLookthroughPartial(input([])).status, 'not-run');
  });
});

describe('validate.young-holding-xirr (Warning)', () => {
  test('364 days with an XIRR fails; 365 and 366 pass', () => {
    const o = checkYoungHoldingXirr(input([{ id: 'a', cmv: 1, conf: 'exact', xirr: 12, days: 364 }, { id: 'b', cmv: 1, conf: 'exact', xirr: 9, days: 365 }, { id: 'c', cmv: 1, conf: 'exact', xirr: 9, days: 366 }]));
    assert.equal(o.status, 'failed');
    assert.equal(o.results[0]!.count, 1);
    assert.equal(o.results[0]!.severity, 'Warning');
    assert.deepEqual(o.results[0]!.scope, { kind: 'holdings', holdingIds: ['a'] });
    assert.equal(checkYoungHoldingXirr(input([{ id: 'b', cmv: 1, conf: 'exact', xirr: 9, days: 365 }])).status, 'passed');
    assert.equal(checkYoungHoldingXirr(input([{ id: 'c', cmv: 1, conf: 'exact', xirr: 9, days: 366 }])).status, 'passed');
  });
  test('a young holding without an XIRR is not flagged; unknown days or no XIRR means not run', () => {
    assert.equal(checkYoungHoldingXirr(input([{ id: 'a', cmv: 1, conf: 'exact', xirr: null, days: 10 }, { id: 'b', cmv: 1, conf: 'exact', xirr: 5, days: 400 }])).status, 'passed');
    assert.equal(checkYoungHoldingXirr(input([{ id: 'a', cmv: 1, conf: 'exact', xirr: 5, days: null }])).status, 'not-run');
    assert.equal(checkYoungHoldingXirr(input([{ id: 'a', cmv: 1, conf: 'exact', xirr: null, days: 10 }])).status, 'not-run');
    assert.equal(checkYoungHoldingXirr(input([{ id: 'a', cmv: 1, conf: 'exact', xirr: 5, days: 10, incl: false }])).status, 'not-run');
  });
});

describe('validate.weighted-return-coverage (Warning)', () => {
  const w = (tenor: string, basis: string, share: number, valuePresent = true) => ({
    scope: 'family', tenor, value: valuePresent ? num(11, 'pct') : gone(),
    coverage: { share, basis, included: 7, excluded: 3 },
  });
  const wr = (...xs: unknown[]) => xs as unknown as CatalogueInput['weightedReturns'];
  test('3Y fund return at 70% fails with counts; at 100% passes', () => {
    const o = checkWeightedReturnCoverage(input([], { weightedReturns: wr(w('3y', 'mf-value', 0.7)) }));
    assert.equal(o.status, 'failed');
    assert.match(o.results[0]!.message, /3Y weighted fund return for the scope family covers 70\.0% of its base: 3 of 10 items/);
    assert.equal(o.results[0]!.count, 3);
    assert.equal(checkWeightedReturnCoverage(input([], { weightedReturns: wr(w('3y', 'mf-value', 1), w('5y', 'mf-value', 1)) })).status, 'passed');
  });
  test('a 1Y fund return is outside the rule; a 1Y direct-equity CAGR is inside it', () => {
    assert.equal(checkWeightedReturnCoverage(input([], { weightedReturns: wr(w('1y', 'mf-value', 0.5), w('3y', 'mf-value', 1)) })).status, 'passed');
    assert.equal(checkWeightedReturnCoverage(input([], { weightedReturns: wr(w('1y', 'equity-value', 0.5)) })).status, 'failed');
  });
  test('not run when absent or when no applicable figure is present', () => {
    assert.equal(checkWeightedReturnCoverage(input([])).status, 'not-run');
    assert.equal(checkWeightedReturnCoverage(input([], { weightedReturns: wr(w('3y', 'mf-value', 0.5, false)) })).status, 'not-run');
    assert.equal(checkWeightedReturnCoverage(input([], { weightedReturns: wr(w('1y', 'mf-value', 0.5)) })).status, 'not-run');
  });
});

describe('catalogue', () => {
  test('lists five checks with stable ids and runs all of them without changing the input', () => {
    assert.deepEqual(CATALOGUE_1.map((c) => c.ruleId), [
      'validate.unmatched-above-5pct', 'validate.irr-not-reconciled', 'validate.lookthrough-partial',
      'validate.young-holding-xirr', 'validate.weighted-return-coverage',
    ]);
    const i = input([{ id: 'a', cmv: 90, conf: 'exact', xirr: 5, days: 100 }, { id: 'b', cmv: 10, conf: 'unmatched' }]);
    const before = JSON.stringify(i);
    const out = runCatalogue1(i);
    assert.deepEqual(out.map((o) => o.ruleId), CATALOGUE_1.map((c) => c.ruleId));
    assert.deepEqual(out.map((o) => o.status), ['failed', 'not-run', 'not-run', 'failed', 'not-run']);
    assert.equal(JSON.stringify(i), before);
  });
});
