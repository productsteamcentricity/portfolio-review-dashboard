// covers: E-124 REQ-052 E-19
// Validation catalogue part 1, review fixes (V-10 Gate B, five "should fix" items and two notes). Synthetic inputs only.
// Every figure is worked in the test.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkIrrReconciled, checkUnmatched, checkWeightedReturnCoverage, checkYoungHoldingXirr, type CatalogueInput,
} from '../../../app/src/engine/validate/catalogue-1.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';

const prov = { sources: [], method: 'test' };
const num = (v: number, unit: 'cr' | 'pct' | 'days' = 'cr') => present(v, unit, prov);
const gone = () => missing(STATUS.NOT_AVAILABLE, 'test');

type H = { id: string; cmv: number; conf: 'exact' | 'unmatched'; pc?: string; xirr?: number | null; days?: number | null };
const holding = (h: H): unknown => ({
  id: h.id,
  instrument: { productClass: h.pc ?? 'MF', nameKey: h.id, resolution: { method: 'none', confidence: h.conf } },
  cmv: num(h.cmv),
  xirr: h.xirr == null ? gone() : num(h.xirr, 'pct'),
  holdingDays: h.days == null ? gone() : num(h.days, 'days'),
  inclusion: { status: 'included' },
});
const input = (hs: H[], total: number, extra: Partial<CatalogueInput> = {}): CatalogueInput => ({
  holdings: hs.map(holding) as CatalogueInput['holdings'],
  totals: { cmv: num(total) } as CatalogueInput['totals'],
  returns: null, lookthrough: null, weightedReturns: null,
  sourceId: 'src' as CatalogueInput['sourceId'],
  ...extra,
});

describe('fix 1: the 5% boundary is exact for decimals', () => {
  test('0.07 of 1.40 is exactly 5.00% and passes', () => {
    assert.equal(checkUnmatched(input([{ id: 'a', cmv: 1.33, conf: 'exact' }, { id: 'b', cmv: 0.07, conf: 'unmatched' }], 1.4)).status, 'passed');
  });
  test('4.99, 5.00 and 5.01 with awkward decimals', () => {
    const run = (un: number, total: number) => checkUnmatched(input([{ id: 'a', cmv: total - un, conf: 'exact' }, { id: 'b', cmv: un, conf: 'unmatched' }], total));
    assert.equal(run(0.616, 12.34).status, 'passed'); // 4.99%
    assert.equal(run(0.617, 12.34).status, 'passed'); // exactly 5.00%
    assert.equal(run(0.618, 12.34).status, 'failed'); // 5.008%
    assert.equal(run(1.6675, 33.35).status, 'passed'); // exactly 5.00%
    assert.equal(run(1.6676, 33.35).status, 'failed');
    assert.equal(run(0.0698, 1.4).status, 'passed');
    assert.equal(run(0.0702, 1.4).status, 'failed');
  });
  test('a failing share just above 5% is not printed as 5%', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 11.722, conf: 'exact' }, { id: 'b', cmv: 0.618, conf: 'unmatched' }], 12.34));
    assert.match(o.results[0]!.message, /5\.00[0-9]*% of the market value/);
    assert.doesNotMatch(o.results[0]!.message, / 5\.0% /);
  });
});

describe('fix 2: negative unmatched rows never net off', () => {
  test('+7 and -2 of 100 gives 7%, fails, and the negative row is reported separately', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 95, conf: 'exact' }, { id: 'b', cmv: 7, conf: 'unmatched' }, { id: 'c', cmv: -2, conf: 'unmatched' }], 100));
    assert.equal(o.status, 'failed');
    assert.match(o.results[0]!.message, /7\.0% of the market value/);
    assert.equal(o.results[0]!.count, 1);
    assert.ok(o.notes?.some((n) => /1 unmatched holding has a negative market value/.test(n)));
  });
  test('a lone negative unmatched row passes but is reported', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 110, conf: 'exact' }, { id: 'b', cmv: -10, conf: 'unmatched' }], 100));
    assert.equal(o.status, 'passed');
    assert.ok(o.notes?.some((n) => /negative market value/.test(n)));
  });
});

describe('fix 3: other-route holdings are not unmatched', () => {
  test('10 of 100 in a bond or other-class holding passes and is counted as left out', () => {
    // The route comes from the matcher (MatchReport.entries), not from the class: any class on route 'other' is left out.
    const routes = { matchRoutes: new Map([['a', 'MF'], ['b', 'other']]) as unknown as CatalogueInput['matchRoutes'] };
    for (const pc of ['BOND', 'OTHER', 'EQUITY']) {
      const o = checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 10, conf: 'unmatched', pc }], 100, routes));
      assert.equal(o.status, 'passed', pc);
      assert.ok(o.notes?.some((n) => /1 holding on a route with nothing to match against/.test(n)), pc);
    }
  });
  test('an unmatched fund of the same size still fails', () => {
    assert.equal(checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 10, conf: 'unmatched', pc: 'PMS' }], 100)).status, 'failed');
  });
  test('only other-route holdings unmatched: nothing was checkable, the check passes with a note, not a failure', () => {
    const o = checkUnmatched(input([{ id: 'b', cmv: 100, conf: 'unmatched', pc: 'BOND' }], 100, { matchRoutes: new Map([['b', 'other']]) as unknown as CatalogueInput['matchRoutes'] }));
    assert.notEqual(o.status, 'failed');
  });
});

describe('fix 4: the IRR check does not pass when nothing was checked', () => {
  const scope = (key: string, flows: number, reconciled = true) => ({ key, result: { fund: { flows }, reconciliation: { reconciled, reasons: [] } } });
  const rets = (scopes: unknown[]) => ({ sourceId: 'irr', scopes }) as unknown as CatalogueInput['returns'];
  test('zero scopes is not-run', () => {
    const o = checkIrrReconciled(input([], 1, { returns: rets([]) }));
    assert.equal(o.status, 'not-run');
    assert.ok(o.reason);
  });
  test('a scope with no fund flows is not-run, with the reason', () => {
    const o = checkIrrReconciled(input([], 1, { returns: rets([scope('family', 0)]) }));
    assert.equal(o.status, 'not-run');
    assert.match(o.reason!, /no fund flows/);
  });
  test('one scope with flows and reconciled passes; the scope without flows is reported', () => {
    const o = checkIrrReconciled(input([], 1, { returns: rets([scope('family', 4), scope('client:x', 0)]) }));
    assert.equal(o.status, 'passed');
    assert.ok(o.notes?.some((n) => /1 scope has no fund flows/.test(n)));
    assert.equal(checkIrrReconciled(input([], 1, { returns: rets([scope('family', 4, false)]) })).status, 'failed');
  });
});

describe('fix 5: an XIRR with unknown holding days is counted', () => {
  test('400 days known next to an XIRR with unknown days is not-run, naming the count', () => {
    const o = checkYoungHoldingXirr(input([{ id: 'a', cmv: 1, conf: 'exact', xirr: 5, days: 400 }, { id: 'b', cmv: 1, conf: 'exact', xirr: 5, days: null }], 2));
    assert.equal(o.status, 'not-run');
    assert.match(o.reason!, /1 holding with an XIRR has no holding days/);
  });
  test('a young holding beside an unknown one fails and the message counts the unknown', () => {
    const o = checkYoungHoldingXirr(input([{ id: 'a', cmv: 1, conf: 'exact', xirr: 5, days: 100 }, { id: 'b', cmv: 1, conf: 'exact', xirr: 5, days: null }], 2));
    assert.equal(o.status, 'failed');
    assert.match(o.results[0]!.message, /1 more holding with an XIRR has no holding days/);
  });
});

describe('notes: wording', () => {
  const w = (share: number, excluded: number) => ({ scope: 'family', tenor: '3y', value: num(11, 'pct'), coverage: { share, basis: 'mf-value', included: 10 - excluded, excluded } });
  test('0.99996 is not printed as 100.0%', () => {
    const o = checkWeightedReturnCoverage(input([], 1, { weightedReturns: [w(0.99996, 1)] as unknown as CatalogueInput['weightedReturns'] }));
    assert.equal(o.status, 'failed');
    assert.doesNotMatch(o.results[0]!.message, /100\.0%/);
    assert.match(o.results[0]!.message, /99.9%/);
  });
  test('singular grammar: 1 of 10 items has no figure', () => {
    const o = checkWeightedReturnCoverage(input([], 1, { weightedReturns: [w(0.9, 1)] as unknown as CatalogueInput['weightedReturns'] }));
    assert.match(o.results[0]!.message, /1 of 10 items has no figure/);
  });
});
