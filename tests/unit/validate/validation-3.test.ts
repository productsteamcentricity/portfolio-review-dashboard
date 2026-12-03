// covers: E-124 REQ-052 REQ-014 E-19 AC-19
// Validation catalogue part 3: follow-ups F1, F3, F4, F6, F7, F8, F9 of the V-19 Gate B review. Synthetic inputs only;
// every figure is worked in the test.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { checkIrrReconciled, checkUnmatched, pctBeside, type CatalogueInput } from '../../../app/src/engine/validate/catalogue-1.ts';
import { checkExtremeXirr, checkHoldingValueOutliers, checkTinyHoldings, type OutlierGroup } from '../../../app/src/engine/validate/catalogue-2.ts';
import { acknowledge, fingerprintOf, severityGate } from '../../../app/src/engine/validate/severity-gate.ts';
import { missing, present } from '../../../app/src/engine/value.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { ValidationResult } from '../../../app/src/model/validation.ts';

const prov = { sources: [], method: 'test' };
const num = (v: number, unit: 'cr' | 'pct' | 'days' = 'cr') => present(v, unit, prov);
type H = { id: string; cmv: number; conf: 'exact' | 'unmatched'; pc?: string; xirr?: number };
const holding = (h: H): unknown => ({
  id: h.id,
  instrument: { productClass: h.pc ?? 'MF', nameKey: h.id, resolution: { method: 'none', confidence: h.conf } },
  cmv: num(h.cmv), xirr: h.xirr === undefined ? missing(STATUS.NOT_AVAILABLE, 'test') : num(h.xirr, 'pct'),
  holdingDays: missing(STATUS.NOT_AVAILABLE, 'test'), inclusion: { status: 'included' },
});
const input = (hs: H[], total: number, routes?: Record<string, string>, extra: Partial<CatalogueInput> = {}): CatalogueInput => ({
  holdings: hs.map(holding) as CatalogueInput['holdings'],
  totals: { cmv: num(total) } as CatalogueInput['totals'],
  returns: null, lookthrough: null, weightedReturns: null, sourceId: 'src' as CatalogueInput['sourceId'],
  ...(routes ? { matchRoutes: new Map(Object.entries(routes)) as unknown as CatalogueInput['matchRoutes'] } : {}),
  ...extra,
});

describe('F1: the unmatched check excludes on the route, not the class', () => {
  test('an unlisted share (class EQUITY, route other) of 10 in 100 does not give High', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 10, conf: 'unmatched', pc: 'EQUITY' }], 100, { a: 'MF', b: 'other' }));
    assert.equal(o.status, 'passed');
    assert.ok(o.notes?.some((n) => /1 holding on a route with nothing to match against/.test(n)));
  });
  test('an unmatched mutual fund of 10 in 100 still gives High', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 10, conf: 'unmatched', pc: 'MF' }], 100, { a: 'MF', b: 'MF' }));
    assert.equal(o.status, 'failed');
  });
  test('a class label no longer decides: an unmatched ETF-class holding on the MF route counts', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 10, conf: 'unmatched', pc: 'ETF' }], 100, { a: 'MF', b: 'MF' }));
    assert.equal(o.status, 'failed');
  });
  test('no routes supplied: every unmatched holding counts, and the note says the route was not known', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 10, conf: 'unmatched', pc: 'BOND' }], 100));
    assert.equal(o.status, 'failed');
    assert.ok(o.notes?.some((n) => /route of 1 unmatched holding was not supplied/.test(n)));
  });
});

describe('F3: the acknowledgement fingerprint carries the computed rupee sums', () => {
  const fp = (un: number, total: number) => {
    const r = checkUnmatched(input([{ id: 'a', cmv: total - un, conf: 'exact' }, { id: 'b', cmv: un, conf: 'unmatched' }], total, { a: 'MF', b: 'MF' })).results[0]!;
    return { r, f: fingerprintOf(r) };
  };
  test('7.00 of 100 and 7.04 of 100 differ (both read 7.0%)', () => {
    const a = fp(7, 100), b = fp(7.04, 100);
    assert.equal(a.r.message, b.r.message);
    assert.notEqual(a.f, b.f);
  });
  test('7 of 100 and 14 of 200 differ (same share)', () => {
    assert.notEqual(fp(7, 100).f, fp(14, 200).f);
  });
  test('the same figures give the same fingerprint, and the sums are in the result (whole rupees)', () => {
    assert.equal(fp(7, 100).f, fp(7, 100).f);
    const figures = (fp(7, 100).r as unknown as { figures: Record<string, string> }).figures;
    assert.deepEqual(figures, { unmatchedRupees: '70000000', totalRupees: '1000000000' });
  });
});

describe('F4: the IRR check says when no reconcile rule is defined', () => {
  const scope = (flows: number, reconciled = true) => ({ key: 'family', result: { fund: { flows }, reconciliation: { reconciled, reasons: [] } } });
  const rets = (scopes: unknown[]) => ({ sourceId: 'irr', scopes }) as unknown as CatalogueInput['returns'];
  test('a reconciled scope passes only with the explicit note', () => {
    const o = checkIrrReconciled(input([], 1, undefined, { returns: rets([scope(3)]) }));
    assert.equal(o.status, 'passed');
    assert.ok(o.notes?.some((n) => n === 'no reconcile rule defined (D13); only distributor splits checked'));
  });
  test('a failing scope still fails and carries the same note', () => {
    const o = checkIrrReconciled(input([], 1, undefined, { returns: rets([scope(3, false)]) }));
    assert.equal(o.status, 'failed');
    assert.ok(o.notes?.some((n) => /no reconcile rule defined \(D13\)/.test(n)));
  });
});

describe('F6: a share equal to the limit at six decimals is never printed as the limit', () => {
  test('1 rupee above 5% of 100 Cr prints just above 5%', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 94.9999999, conf: 'exact' }, { id: 'b', cmv: 5.0000001, conf: 'unmatched' }], 100, { a: 'MF', b: 'MF' }));
    assert.equal(o.status, 'failed');
    assert.match(o.results[0]!.message, /just above 5% of the market value/);
    assert.doesNotMatch(o.results[0]!.message, /5\.0+% /);
  });
  test('pctBeside: 5.0000001 is just above 5%; 5.0001 is 5.0001%; below the limit is never printed as the limit', () => {
    assert.equal(pctBeside(5.0000001, 5), 'just above 5%');
    assert.equal(pctBeside(5.0001, 5), '5.0001%');
    assert.equal(pctBeside(99.99999999999, 100), '99.99999%'); // floored below the limit, never read as 100%
  });
});

describe('F7: a limit that is not a finite number gives not-run', () => {
  const hs = [{ id: 'a', cmv: 50, conf: 'exact', xirr: 1000 }, { id: 'b', cmv: 50, conf: 'exact', xirr: 1 }] as H[];
  test('extreme XIRR', () => {
    for (const lim of [Number.NaN, Number.POSITIVE_INFINITY, undefined as unknown as number]) {
      const o = checkExtremeXirr(input(hs, 100), lim);
      assert.equal(o.status, 'not-run');
      assert.ok(o.reason);
    }
    assert.equal(checkExtremeXirr(input(hs, 100), 999).status, 'failed');
  });
  test('tiny holdings', () => {
    for (const lim of [Number.NaN, Number.NEGATIVE_INFINITY, undefined as unknown as number]) {
      const o = checkTinyHoldings(input(hs, 100), lim);
      assert.equal(o.status, 'not-run');
      assert.ok(o.reason);
    }
    assert.equal(checkTinyHoldings(input(hs, 100), 60).status, 'failed');
  });
});

describe('F8: wording', () => {
  test('1 holding says "Match it"; 2 say "Match them"', () => {
    const one = checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 10, conf: 'unmatched' }], 100, { a: 'MF', b: 'MF' }));
    assert.match(one.results[0]!.message, /1 holding with no instrument match is .* Match it or acknowledge/);
    const two = checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 5, conf: 'unmatched' }, { id: 'c', cmv: 5, conf: 'unmatched' }], 100, { a: 'MF', b: 'MF', c: 'MF' }));
    assert.match(two.results[0]!.message, /2 holdings with no instrument match are .* Match them or acknowledge/);
  });
  test('a negative sum under 0.005 Cr never prints -0.00', () => {
    const o = checkUnmatched(input([{ id: 'a', cmv: 90, conf: 'exact' }, { id: 'b', cmv: 10, conf: 'unmatched' }, { id: 'c', cmv: -0.004, conf: 'unmatched' }], 100, { a: 'MF', b: 'MF', c: 'MF' }));
    const note = o.notes!.find((n) => /negative market value/.test(n))!;
    assert.doesNotMatch(note, /-0\.00/);
    assert.match(note, /under 0\.01 Cr/);
  });
  test('the outlier message labels the z', () => {
    const pts = Array.from({ length: 29 }, (_, i) => ({ id: `h${i}`, value: i, source: 's' })).concat([{ id: 'x', value: 100, source: 's' }]);
    const groups: OutlierGroup[] = [{ category: 'g', points: pts }];
    const o = checkHoldingValueOutliers({ referenceChanges: null, holdingValues: groups, sourceId: 'src' as CatalogueInput['sourceId'] });
    assert.equal(o.status, 'failed');
    assert.match(o.results[0]!.message, /the furthest is 100 \(z = 7\.689\)/);
  });
});

describe('F9: acknowledgement records without a result are listed', () => {
  const res = (id: string, severity: ValidationResult['severity'], message = 'm'): ValidationResult => ({
    id, ruleId: id.split(':')[0]!, scope: { kind: 'file', sourceId: 'src' as CatalogueInput['sourceId'] }, message, severity,
    blocksPublication: false, resolution: 'analyst-decision', status: 'open', count: 1,
  });
  test('a record for an id that is not in the results appears in orphanRecords, and changes nothing else', () => {
    const gone = acknowledge(res('gone:1', 'High'), '2026-12-03T10:00:00Z');
    const live = res('h:1', 'High');
    const g = severityGate([live], [gone]);
    assert.deepEqual(g.orphanRecords, [gone]);
    assert.equal(g.canProduce, false);
    assert.equal(g.staleRecords.length, 0);
  });
  test('a record that matches a present result is not an orphan; none when there are no records', () => {
    const live = res('h:1', 'High');
    const g = severityGate([live], [acknowledge(live, 't')]);
    assert.deepEqual(g.orphanRecords, []);
    assert.deepEqual(severityGate([]).orphanRecords, []);
  });
});
