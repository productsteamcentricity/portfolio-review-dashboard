// covers: E-124 U-67 REQ-052 REQ-014 KI-001 E-135 M13
// The validation catalogue part 1 in the store (M13): after an accepted review it runs over the review, the look-through,
// the returns and the weighted returns, with the matcher's routes (MatchReport.entries); its High results are acknowledged
// through severity-gate.ts `acknowledge` (a record with the result's fingerprint) and an audit entry each; it is cleared
// with the review (KI-001): a new base file, Remove, a failed review. Synthetic book syn-standard (its funds are fictitious,
// so every one is unmatched: 6 holdings, 100.0% of the market value, on the MF route).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import { catalogueGateOf, createStore, matchRoutesOf, NO_CATALOGUE } from '../../../app/src/ui/store.ts';
import { fingerprintOf } from '../../../app/src/engine/validate/severity-gate.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { buildCataloguePanel } from '../../../app/src/views/validation-panel.ts';

const book = fixtureById('syn-standard');
function accepted(wiring: Wiring = nodeWiring()) {
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const UNMATCHED = 'validate.unmatched-above-5pct';
const IRR = 'validate.irr-not-reconciled';

describe('the catalogue after an accepted review', () => {
  test('nothing before a review; after it every check of catalogue 1 has an outcome, with the routes of the match report', () => {
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    assert.equal(store.get().catalogue, NO_CATALOGUE);
    assert.equal(catalogueGateOf(store.get()), null);
    const s = accepted().get();
    const outcomes = s.catalogue.outcomes!;
    assert.deepEqual(outcomes.map((o) => o.ruleId), [UNMATCHED, IRR, 'validate.lookthrough-partial', 'validate.young-holding-xirr', 'validate.weighted-return-coverage']);
    assert.equal(matchRoutesOf(s)!.size, s.match!.entries.length);
    const un = outcomes[0]!;
    assert.equal(un.status, 'failed');
    assert.equal(un.results[0]!.severity, 'High');
    assert.match(un.results[0]!.message, /^6 holdings with no instrument match are 100\.0% of the market value, above the 5% limit\./);
    assert.ok(!(un.notes ?? []).some((n) => /was not supplied/.test(n)), 'the routes were supplied');
    assert.deepEqual([outcomes[1]!.status, outcomes[1]!.reason], ['not-run', 'no IRR file read']);
    const gate = catalogueGateOf(s)!;
    assert.equal(gate.state, 'needs-acknowledgement');
    assert.deepEqual(gate.awaitingAcknowledgement.map((r) => r.id), [`${UNMATCHED}:1`]);
  });

  test('on screen: the High card with Acknowledge, every check with its outcome, not run with its reason (never passed)', () => {
    const s = accepted().get();
    const panel = buildCataloguePanel(s.catalogue.outcomes, catalogueGateOf(s), s.catalogue.error);
    const high = panel.groups.find((g) => g.severity === 'High')!;
    assert.equal(high.effect, 'Export after acknowledgement');
    assert.equal(high.items.length, 1);
    assert.equal(high.items[0]!.canAcknowledge, true);
    assert.equal(high.items[0]!.statusText, 'Open: acknowledge to export');
    const irr = panel.checks.find((c) => c.ruleId === IRR)!;
    assert.equal(irr.statusText, 'Not run: no IRR file read');
    assert.ok(panel.notRun.some((n) => n.ruleId === IRR && n.reason === 'no IRR file read'));
    assert.equal(panel.checks.find((c) => c.ruleId === 'validate.young-holding-xirr')!.statusText, 'Passed');
    assert.match(panel.stateText, /^Waiting for the analyst: .* \d checks? did not run \(listed below; a check that did not run has not passed\)\.$/);
    assert.equal(panel.wordingNote, 'The wording of these checks is a default awaiting the owner.');
  });

  test('Acknowledge: a record with the result fingerprint and one audit entry (rule, id, count; no message, no name)', () => {
    const store = accepted();
    const r = catalogueGateOf(store.get())!.awaitingAcknowledgement[0]!;
    const log0 = store.get().exportLog.length;
    store.dispatch({ type: 'catalogue-acknowledge', resultId: r.id });
    const s = store.get();
    assert.equal(s.catalogue.records.length, 1);
    assert.equal(s.catalogue.records[0]!.fingerprint, fingerprintOf(r));
    assert.equal(s.exportLog.length, log0 + 1);
    const e = s.exportLog.at(-1)!;
    assert.equal(e.kind, 'validation-decision');
    assert.deepEqual([e.detail['ruleId'], e.detail['resultId'], e.detail['decision'], e.detail['count']], [UNMATCHED, r.id, 'acknowledged', 6]);
    assert.ok(!JSON.stringify(e).includes(r.message));
    const gate = catalogueGateOf(s)!;
    assert.equal(gate.awaitingAcknowledgement.length, 0);
    assert.equal(gate.acknowledged.length, 1);
    // a second click, or a result that does not await it, changes nothing
    store.dispatch({ type: 'catalogue-acknowledge', resultId: r.id });
    store.dispatch({ type: 'catalogue-acknowledge', resultId: 'validate.lookthrough-partial:1' });
    assert.equal(store.get().exportLog.length, log0 + 1);
  });

  test('the record survives a recomputed review (a label) and keeps clearing the unchanged result', () => {
    const store = accepted();
    const r = catalogueGateOf(store.get())!.awaitingAcknowledgement[0]!;
    store.dispatch({ type: 'catalogue-acknowledge', resultId: r.id });
    const before = store.get().review;
    store.dispatch({ type: 'family-label', label: 'Another Family' });
    assert.notEqual(store.get().review, before);
    assert.equal(catalogueGateOf(store.get())!.awaitingAcknowledgement.length, 0);
  });
});

describe('KI-001: the catalogue goes with the review', () => {
  const ackd = (wiring?: Wiring) => {
    const store = accepted(wiring);
    store.dispatch({ type: 'catalogue-acknowledge', resultId: `${UNMATCHED}:1` });
    assert.equal(store.get().catalogue.records.length, 1);
    return store;
  };
  test('a new base file clears outcomes and records', () => {
    const store = ackd();
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
    assert.equal(store.get().catalogue, NO_CATALOGUE);
    store.dispatch({ type: 'accept' });
    assert.equal(store.get().catalogue.records.length, 0);
    assert.equal(catalogueGateOf(store.get())!.awaitingAcknowledgement.length, 1);
  });
  test('Remove clears them', () => {
    const store = ackd();
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().catalogue, NO_CATALOGUE);
  });
  test('a failed review clears them', () => {
    const w = nodeWiring();
    let fail = false;
    const store = ackd({ ...w, computeReview: (req) => { if (fail) throw new Error('engine failed'); return w.computeReview(req); } });
    fail = true;
    store.dispatch({ type: 'family-label', label: 'Another Family' });
    assert.equal(store.get().review, null);
    assert.equal(store.get().catalogue, NO_CATALOGUE);
  });
});
