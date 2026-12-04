// covers: E-124 REQ-014 AC-19
// Validation catalogue part 2: the severity gate and the outlier checks. Synthetic inputs; every figure is worked.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CATALOGUE_2, UNREGISTERED_CHECKS, checkExtremeXirr, checkHoldingValueOutliers, checkReferenceChangeOutliers, checkTinyHoldings,
  runCatalogue2, type OutlierGroup, type OutlierInput, type OutlierParams,
} from '../../../app/src/engine/validate/catalogue-2.ts';
import { runCatalogue1, type CatalogueInput } from '../../../app/src/engine/validate/catalogue-1.ts';
import { acknowledge, fingerprintOf, severityGate, severityGateOf } from '../../../app/src/engine/validate/severity-gate.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { ValidationResult } from '../../../app/src/model/validation.ts';

const prov = { sources: [], method: 'test' };
const sid = 'src' as OutlierInput['sourceId'];

// ---- severity gate ----
const res = (id: string, severity: ValidationResult['severity'], message = 'm', count = 1): ValidationResult => ({
  id, ruleId: id.split(':')[0]!, scope: { kind: 'file', sourceId: sid }, message, severity,
  blocksPublication: severity === 'Blocking', resolution: severity === 'High' ? 'analyst-decision' : 'none', status: 'open', count,
});

describe('severity gate (AC-19; architecture section 16 severity table)', () => {
  test('no findings: clear and producible', () => {
    const g = severityGate([]);
    assert.equal(g.state, 'clear');
    assert.equal(g.canProduce, true);
  });
  test('warnings and information only: warnings-only, still producible, items listed', () => {
    const g = severityGate([res('a:1', 'Warning'), res('b:1', 'Information')]);
    assert.equal(g.state, 'warnings-only');
    assert.equal(g.canProduce, true);
    assert.equal(g.warnings.length, 1);
    assert.equal(g.information.length, 1);
  });
  test('one High unacknowledged: needs acknowledgement and blocks until then', () => {
    const g = severityGate([res('h:1', 'High'), res('w:1', 'Warning')]);
    assert.equal(g.state, 'needs-acknowledgement');
    assert.equal(g.canProduce, false);
    assert.deepEqual(g.awaitingAcknowledgement.map((r) => r.id), ['h:1']);
  });
  test('one High acknowledged with its record: producible; the record holds no person', () => {
    const h = res('h:1', 'High');
    const rec = acknowledge(h, '2026-12-03T10:00:00.000Z');
    assert.deepEqual(Object.keys(rec).sort(), ['acknowledgedAt', 'fingerprint', 'resultId']);
    const g = severityGate([h], [rec]);
    assert.equal(g.canProduce, true);
    assert.equal(g.state, 'clear');
    assert.equal(g.acknowledged.length, 1);
    assert.equal(g.awaitingAcknowledgement.length, 0);
  });
  test('a High that changes after acknowledgement needs a new acknowledgement', () => {
    const rec = acknowledge(res('h:1', 'High', 'covers 7.0%'), '2026-12-03T10:00:00.000Z');
    for (const changed of [res('h:1', 'High', 'covers 7.1%'), res('h:1', 'High', 'covers 7.0%', 2)]) {
      const g = severityGate([changed], [rec]);
      assert.equal(g.state, 'needs-acknowledgement');
      assert.deepEqual(g.staleRecords, [rec]);
    }
    const scoped = { ...res('h:1', 'High', 'covers 7.0%'), scope: { kind: 'holdings', holdingIds: ['x'] } } as ValidationResult;
    assert.equal(severityGate([scoped], [rec]).state, 'needs-acknowledgement');
  });
  test('the same result gives the same fingerprint; an id of another result does not clear', () => {
    assert.equal(fingerprintOf(res('h:1', 'High')), fingerprintOf(res('h:1', 'High')));
    const rec = acknowledge(res('h:1', 'High'), 't');
    assert.equal(severityGate([res('h:2', 'High')], [rec]).state, 'needs-acknowledgement');
  });
  test('status "acknowledged" on a High result without a record does not clear it; a record never clears Blocking', () => {
    const h = { ...res('h:1', 'High'), status: 'acknowledged' as const };
    assert.equal(severityGate([h]).state, 'needs-acknowledgement');
    const b = res('b:1', 'Blocking');
    const g = severityGate([b], [acknowledge(b, 't')]);
    assert.equal(g.state, 'blocked');
    assert.equal(g.canProduce, false);
    assert.deepEqual(g.blocking.map((r) => r.id), ['b:1']);
  });
  test('Blocking outranks High; not-run checks are listed and never block; inputs are not changed', () => {
    const rs = [res('h:1', 'High'), res('b:1', 'Blocking')];
    const before = JSON.stringify(rs);
    assert.equal(severityGate(rs).state, 'blocked');
    assert.equal(JSON.stringify(rs), before);
    const g = severityGateOf([{ ruleId: 'r', status: 'not-run', reason: 'no input', results: [] }]);
    assert.equal(g.state, 'clear');
    assert.deepEqual(g.notRun, [{ ruleId: 'r', reason: 'no input' }]);
  });
});

// ---- outliers ----
// 30 points: 13 at -1, 13 at +1, 3 at 0, and one test point X. Median 0 and MAD 1 whatever X is beyond 1 in size, so
// with scale 1 and sigma 6 a point flags at |X| >= 6 (exact in floating point).
const pts = (x: number, extraZeros = 3, prefix = 'p'): OutlierGroup['points'] => {
  const v: number[] = [...Array(13).fill(-1), ...Array(13).fill(1), ...Array(extraZeros).fill(0), x];
  return v.map((value, i) => ({ id: `${prefix}${i}`, value, source: `row ${i}` }));
};
const one: OutlierParams = { sigma: 6, minPoints: 30, madScale: 1 };
const inp = (g: OutlierGroup[] | null): OutlierInput => ({ referenceChanges: g, holdingValues: g, sourceId: sid });

describe('outlier checks (architecture lines 724-726)', () => {
  test('boundary at six sigma: just under passes, exactly at and just over flag (either side of the median)', () => {
    const run = (x: number) => checkReferenceChangeOutliers(inp([{ category: 'cat', points: pts(x) }]), one);
    assert.equal(run(5.99).status, 'passed');
    assert.equal(run(6).status, 'failed');
    assert.equal(run(6.01).status, 'failed');
    assert.equal(run(-5.99).status, 'passed');
    assert.equal(run(-6).status, 'failed');
    const o = run(7);
    assert.equal(o.results[0]!.severity, 'Warning');
    assert.equal(o.flags.length, 1);
    assert.deepEqual([o.flags[0]!.value, o.flags[0]!.z, o.flags[0]!.median, o.flags[0]!.source], [7, 7, 0, 'row 29']);
    assert.match(o.results[0]!.message, /1 of 30 monthly changes in cat is 6 or more robust standard deviations from the median 0; the furthest is 7 \(z = 7\)/);
  });
  test('default scale 1.4826: 8.89 passes, 8.90 flags (6 x 1.4826 = 8.8956)', () => {
    const run = (x: number) => checkHoldingValueOutliers(inp([{ category: 'cat', points: pts(x) }]));
    assert.equal(run(8.89).status, 'passed');
    assert.equal(run(8.9).status, 'failed');
    assert.deepEqual(run(8.9).results[0]!.scope, { kind: 'holdings', holdingIds: ['p29'] });
  });
  test('minimum points: 30 are checked, 29 are not', () => {
    assert.equal(checkHoldingValueOutliers(inp([{ category: 'c', points: pts(9, 3) }]), one).status, 'failed');
    const o = checkHoldingValueOutliers(inp([{ category: 'c', points: pts(9, 2) }]), one);
    assert.equal(o.status, 'not-run');
    assert.match(o.notes![0]!, /29 comparable points, fewer than 30/);
  });
  test('one category with too few points does not stop another from being checked, and is noted', () => {
    const o = checkHoldingValueOutliers(inp([{ category: 'small', points: pts(9, 0) }, { category: 'big', points: pts(5) }]), one);
    assert.equal(o.status, 'passed');
    assert.ok(o.notes?.some((n) => /small: 27/.test(n)));
  });
  test('zero spread and non-finite points: noted, never flagged, no NaN in any output', () => {
    const flat: OutlierGroup = { category: 'flat', points: Array.from({ length: 30 }, (_, i) => ({ id: `f${i}`, value: i === 0 ? 100 : 1, source: 's' })) };
    const o1 = checkHoldingValueOutliers(inp([flat]), one);
    assert.equal(o1.status, 'not-run');
    const bad: OutlierGroup = { category: 'bad', points: [...pts(5), { id: 'n', value: Number.NaN, source: 's' }, { id: 'i', value: Infinity, source: 's' }] };
    const o2 = checkHoldingValueOutliers(inp([bad]), one);
    assert.equal(o2.status, 'passed');
    assert.ok(o2.notes?.some((n) => /2 points are not a finite number/.test(n)));
    assert.doesNotMatch(JSON.stringify(o2), /NaN|Infinity/);
  });
  test('absent input is not-run, never passed; nothing is changed', () => {
    assert.equal(checkReferenceChangeOutliers(inp(null)).status, 'not-run');
    assert.equal(checkHoldingValueOutliers(inp([])).status, 'not-run');
    const g = [{ category: 'c', points: pts(9) }];
    const before = JSON.stringify(g);
    runCatalogue2(inp(g), one);
    assert.equal(JSON.stringify(g), before);
  });
});

describe('checks that need a threshold the documents do not give (not registered)', () => {
  const h = (id: string, cmv: number, xirr: number | null) => ({
    id, instrument: null, cmv: present(cmv, 'cr', prov), xirr: xirr === null ? missing(STATUS.NOT_AVAILABLE, 't') : present(xirr, 'pct', prov),
    inclusion: { status: 'included' },
  });
  const book = (...hs: unknown[]) => ({ holdings: hs as CatalogueInput['holdings'], totals: { cmv: present(100, 'cr', prov) } as CatalogueInput['totals'] });
  test('extreme XIRR: 999.99 and 1000 pass, 1000.01 fails, either sign, for a limit given by the caller', () => {
    const run = (x: number) => checkExtremeXirr(book(h('a', 1, x)), 1000).status;
    assert.equal(run(999.99), 'passed');
    assert.equal(run(1000), 'passed');
    assert.equal(run(1000.01), 'failed');
    assert.equal(run(-1000.01), 'failed');
    assert.equal(checkExtremeXirr(book(h('a', 1, null)), 1000).status, 'not-run');
  });
  test('tiny holdings: below 1% of 100 Cr flags; exactly 1% and above pass', () => {
    const run = (c: number) => checkTinyHoldings(book(h('a', c, null)), 1).status;
    assert.equal(run(0.99), 'failed');
    assert.equal(run(1), 'passed');
    assert.equal(run(1.01), 'passed');
    assert.equal(checkTinyHoldings(book(), 1).status, 'not-run');
  });
  test('neither is in the catalogue or in runCatalogue2', () => {
    const ids = CATALOGUE_2.map((c) => c.ruleId);
    assert.deepEqual(ids, ['validate.outlier-reference-change', 'validate.outlier-holding-value']);
    for (const u of UNREGISTERED_CHECKS) assert.ok(!ids.includes(u.ruleId));
    assert.deepEqual(runCatalogue2(inp(null)).map((o) => o.ruleId), ids);
    for (const c of CATALOGUE_2) assert.equal(c.wording, 'default awaiting the owner');
  });
});

describe('an empty book', () => {
  // M13 (W-51): F2 ruled by the owner on 4 Dec 2026 ("Analyst acknowledges"): with both High checks not run the gate now
  // waits for the analyst's tick (severity-gate-f2.test.ts); before the ruling this test expected 'clear'.
  test('every check of both parts is not-run with a reason, and the gate waits for the F2 tick (not passed)', () => {
    const empty: CatalogueInput = {
      holdings: [], totals: { cmv: missing(STATUS.NOT_AVAILABLE, 't') } as CatalogueInput['totals'],
      returns: null, lookthrough: null, weightedReturns: null, sourceId: sid,
    };
    const all = [...runCatalogue1(empty), ...runCatalogue2(inp(null)), checkExtremeXirr(empty, 1000), checkTinyHoldings(empty, 1)];
    assert.equal(all.length, 9);
    for (const o of all) {
      assert.equal(o.status, 'not-run', o.ruleId);
      assert.ok(o.reason, o.ruleId);
    }
    const g = severityGateOf(all);
    assert.equal(g.state, 'needs-acknowledgement');
    assert.equal(g.notRunTick.needed, true);
    assert.equal(g.notRun.length, 9);
  });
});
