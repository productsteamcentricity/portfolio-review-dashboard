// covers: E-124 REQ-014 AC-19 M13
// F2 (the owner, 4 Dec 2026, 17:44 IST, "Analyst acknowledges (Recommended)"): when BOTH High checks of catalogue 1 (unmatched
// holdings, IRR reconciliation) did not run, the review cannot be produced until the analyst ticks that they know; the tick
// is a record over the two checks and their reasons, and a changed reason needs a new tick. Only one of them not run: the
// ruling does not cover it, so no tick is needed (default awaiting the owner). A Blocking result stays blocking with or
// without the tick (F5). Synthetic outcomes only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { notRun, outcome, make, type CheckOutcome } from '../../../app/src/engine/validate/catalogue-1.ts';
import { acknowledgeNotRun, F2_CHECKS, notRunFingerprintOf, severityGateOf } from '../../../app/src/engine/validate/severity-gate.ts';

const UN = 'validate.unmatched-above-5pct';
const IRR = 'validate.irr-not-reconciled';
const AT = '2026-12-04T12:00:00.000Z';
const both = (irrReason = 'no IRR file read'): CheckOutcome[] => [
  notRun(UN, 'matching has not run for every included holding'), notRun(IRR, irrReason), outcome('validate.young-holding-xirr', []),
];

describe('F2: both High checks not run', () => {
  test('the two checks are the unmatched and IRR checks', () => {
    assert.deepEqual([...F2_CHECKS], [UN, IRR]);
  });

  test('no tick: the gate cannot produce, waits for the analyst and names both checks with their reasons', () => {
    const g = severityGateOf(both());
    assert.equal(g.notRunTick.needed, true);
    assert.equal(g.notRunTick.record, null);
    assert.deepEqual(g.notRunTick.checks, [{ ruleId: UN, reason: 'matching has not run for every included holding' }, { ruleId: IRR, reason: 'no IRR file read' }]);
    assert.equal(g.canProduce, false);
    assert.equal(g.state, 'needs-acknowledgement');
  });

  test('after the tick: the gate can produce; the record holds the checks, the fingerprint and the time, no person', () => {
    const rec = acknowledgeNotRun(severityGateOf(both()), AT)!;
    assert.deepEqual(Object.keys(rec).sort(), ['acknowledgedAt', 'fingerprint', 'ruleIds']);
    assert.deepEqual(rec.ruleIds, [UN, IRR]);
    assert.equal(rec.fingerprint, notRunFingerprintOf(severityGateOf(both()).notRunTick.checks));
    const g = severityGateOf(both(), [], [], rec);
    assert.equal(g.notRunTick.record, rec);
    assert.equal(g.notRunTick.staleRecord, null);
    assert.equal(g.canProduce, true);
    assert.equal(g.state, 'clear');
  });

  test('a changed reason: the old tick no longer counts (stale) and a new one is needed', () => {
    const rec = acknowledgeNotRun(severityGateOf(both()), AT)!;
    const g = severityGateOf(both('no fund flows in any scope, so nothing was reconciled'), [], [], rec);
    assert.equal(g.notRunTick.needed, true);
    assert.equal(g.notRunTick.record, null);
    assert.equal(g.notRunTick.staleRecord, rec);
    assert.equal(g.canProduce, false);
  });

  test('the IRR check then runs and reconciles: no tick needed, and the old tick is not standing (stale)', () => {
    const rec = acknowledgeNotRun(severityGateOf(both()), AT)!;
    const ran = [notRun(UN, 'matching has not run for every included holding'), outcome(IRR, [], ['no reconcile rule defined (D13); only distributor splits checked'])];
    const g = severityGateOf(ran, [], [], rec);
    assert.equal(g.notRunTick.needed, false);
    assert.equal(g.notRunTick.record, null);
    assert.equal(g.notRunTick.staleRecord, rec);
    assert.equal(g.canProduce, true);
    assert.equal(acknowledgeNotRun(g, AT), null, 'nothing to tick');
  });

  test('only one of the two not run: no tick needed (default awaiting the owner), still listed as not run', () => {
    const g = severityGateOf([outcome(UN, []), notRun(IRR, 'no IRR file read')]);
    assert.equal(g.notRunTick.needed, false);
    assert.equal(g.canProduce, true);
    assert.deepEqual(g.notRun, [{ ruleId: IRR, reason: 'no IRR file read' }]);
  });

  test('a Blocking result: blocked with or without the tick', () => {
    const b = make('test.blocking', 'Blocking', { kind: 'file', sourceId: 's' as never }, 'B.', 1);
    const outcomes = [...both(), outcome('test.blocking', [b])];
    const rec = acknowledgeNotRun(severityGateOf(outcomes), AT)!;
    for (const g of [severityGateOf(outcomes), severityGateOf(outcomes, [], [], rec)]) {
      assert.equal(g.state, 'blocked');
      assert.equal(g.canProduce, false);
    }
  });

  test('severityGate without outcomes needs no tick', () => {
    const g = severityGateOf([]);
    assert.deepEqual(g.notRunTick, { needed: false, checks: [], fingerprint: null, record: null, staleRecord: null });
  });
});
