// covers: E-25 KI-535
// CR-0028 round 2 (review V-217): the sleeve rule of app/src/engine/returns/sleeve-xirr.ts on hand-built flows (day
// numbers, rupees; every year 365 days):
//   - the 90% test in whole paisa: covered 0.01 and 0.26 Cr beside 0.03 Cr without transactions is exactly 90.00% and
//     shown (in floating point (0.01 + 0.26) / 0.30 is 0.8999999999999999); 3.6 of 4.00004 Cr (89.9991%) is not, and its
//     reason says 89%;
//   - a holding whose own fund flows give no rate (a purchase with no Closing row) is not covered and its flows are not
//     pooled: before, its purchase was pooled into the row and the figure (-29.1695% here) was shown at 100% coverage;
//   - an instrument whose benchmark flows give no rate leaves the pooled benchmark (OD-4, D14), the benchmark side
//     carrying its own share.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { sleevePct, sleeveShareOk, sleeveXirr, type HoldingFlowIndex } from '../../../app/src/engine/returns/sleeve-xirr.ts';

const CR = 1e7;
const h = (id: string, cmv: number, xirr: number | null = 10): Holding => ({
  id: id as HoldingId,
  cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 'test' } },
  xirr: xirr === null ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'test' } : { kind: 'value', v: xirr, unit: 'pct', prov: { sources: [], method: 'test' } },
  bmXirr: { kind: 'value', v: 9, unit: 'pct', prov: { sources: [], method: 'test' } },
} as unknown as Holding);
const fl = (...xs: Array<[number, number]>) => xs.map(([y, cr]) => ({ day: (y * 365) as never, amount: cr * CR }));
const v = (x: { kind: string; v?: number }): number | null => (x.kind === 'value' ? x.v! : null);

describe('CR-0028 round 2: the sleeve rule', () => {
  test('exactly 90.00% is shown, by integers; the share printed agrees with the verdict', () => {
    const flows: HoldingFlowIndex = { byHolding: { a: ['ka'], b: ['kb'] }, fund: { ka: fl([0, -0.01], [2, 0.01]), kb: fl([1, -0.2], [2, 0.26]) }, bench: {} };
    const r = sleeveXirr([h('a', 0.01), h('b', 0.26), h('c', 0.03)], flows);
    /* 0.01 y^2 + 0.20 y = 0.27: y = (-0.2 + sqrt(0.0508)) / 0.02 */
    assert.ok(v(r.fund) !== null && Math.abs(v(r.fund)! - ((-0.2 + Math.sqrt(0.0508)) / 0.02 - 1) * 100) < 1e-6, JSON.stringify(r.fund));
    assert.equal(sleevePct(r.coverage!, true), '90%');
    assert.ok(sleeveShareOk(270000000, 300000000) && !sleeveShareOk(269999999, 300000000));
  });

  test('89.9991% is refused and reads 89%', () => {
    const flows: HoldingFlowIndex = { byHolding: { a: ['ka'], b: ['kb'] }, fund: { ka: fl([0, -1], [2, 1.3]), kb: fl([1, -2], [2, 2.3]) }, bench: {} };
    const r = sleeveXirr([h('a', 1.3), h('b', 2.3), h('c', 0.40004)], flows);
    assert.ok(r.fund.kind === 'missing' && r.fund.reason === 'its holdings with transactions hold 89% of its value, under 90%', JSON.stringify(r.fund));
    assert.equal(sleevePct(3.6 / 4.00004, false), '89%');
    assert.equal(sleevePct(0.8999999999999999, false), '89%', 'a share refused never reads 90%');
    assert.equal(sleevePct(0.99999, true), '99%', 'a share shown under the whole never reads 100%');
  });

  test('a holding whose own flows give no rate is not covered: the row falls to 50%, blank with the reason (was -29.1695% at 100%)', () => {
    /* H: -1 Cr at year 0, 1.21 Cr closing at year 2 (10%); S: a purchase of 1 Cr at year 1 and no Closing row */
    const flows: HoldingFlowIndex = { byHolding: { a: ['kh'], b: ['ks'] }, fund: { kh: fl([0, -1], [2, 1.21]), ks: fl([1, -1]) }, bench: { kh: fl([0, -1], [2, 1.21]), ks: fl([1, -1]) } };
    const r = sleeveXirr([h('a', 1.21), h('b', 1.2, null)], flows);
    assert.ok(r.fund.kind === 'missing' && r.fund.status === STATUS.NOT_AVAILABLE, JSON.stringify(r.fund));
    assert.equal(r.fund.kind === 'missing' ? r.fund.reason : '', 'its holdings with transactions hold 50% of its value, under 90%; the transactions of 1 of its holdings give no rate of return, so they do not count');
    /* the same holdings fall short on both sides: one reason, so one note */
    assert.ok(r.bench.kind === 'missing' && r.fund.kind === 'missing' && r.bench.reason === r.fund.reason, JSON.stringify(r.bench));
    /* the benchmark side alone short (its own words) when its holdings differ: S's benchmark closes, H's does not */
    const other = sleeveXirr([h('a', 1.21), h('b', 1.2, null)], { ...flows, bench: { kh: fl([0, -1]), ks: fl([1, -1], [2, 1.1]) } });
    assert.equal(other.bench.kind === 'missing' ? other.bench.reason : '', 'its holdings with benchmark flows hold 49% of its value, under 90%; the benchmark flows of 1 of its holdings give no rate of return, so they do not count');
  });

  test('beside a large covered holding, a small one with no rate leaves the share above 90%: the figure is the covered part\'s', () => {
    const flows: HoldingFlowIndex = { byHolding: { a: ['kh'], b: ['ks'] }, fund: { kh: fl([0, -1], [2, 1.21]), ks: fl([1, -0.05]) }, bench: {} };
    const r = sleeveXirr([h('a', 1.21), h('b', 0.05, null)], flows);
    assert.ok(v(r.fund) !== null && Math.abs(v(r.fund)! - 10) < 1e-6, 'H alone: 10%');
    assert.ok(r.fund.kind === 'value' && Math.abs(r.fund.coverage! - 1.21 / 1.26) < 1e-12);
  });

  test('a benchmark with no rate leaves the pooled benchmark; each side has its own share', () => {
    /* B's benchmark has no closing value: before, its -0.08 Cr was pooled and the BMXIRR fell (6.0727%) at 100% */
    const flows: HoldingFlowIndex = {
      byHolding: { a: ['ka'], b: ['kb'] },
      fund: { ka: fl([0, -1], [2, 1.21]), kb: fl([1, -0.08], [2, 0.1]) },
      bench: { ka: fl([0, -1], [2, 1.21]), kb: fl([1, -0.08]) },
    };
    const r = sleeveXirr([h('a', 1.21), h('b', 0.1)], flows);
    assert.ok(Math.abs(v(r.fund)! - ((-0.08 + Math.sqrt(5.2464)) / 2 - 1) * 100) < 1e-6, 'the XIRR over both, at 100%');
    assert.equal(r.coverage, 1);
    assert.ok(Math.abs(v(r.bench)! - 10) < 1e-6, 'the BMXIRR over A alone');
    assert.ok(r.bench.kind === 'value' && Math.abs(r.bench.coverage! - 1.21 / 1.31) < 1e-12 && Math.abs(r.benchCoverage! - 1.21 / 1.31) < 1e-12);
  });
});
