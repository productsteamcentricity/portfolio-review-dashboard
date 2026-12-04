// covers: E-124 U-67 U-56 REQ-014 AC-19 KI-001 E-135 M13
// The catalogue's gate joins the export gate (M13, owner rulings of 4 Dec 2026, 17:44 IST). F5 "Only the dashboard
// (Recommended)": a Blocking result has no control and blocks the downloads, naming itself, while it stands. F2 "Analyst
// acknowledges (Recommended)": while BOTH High checks did not run and are not ticked, the downloads are blocked with that
// reason; one tick naming both checks and why, an audit entry, cleared with the review and when a reason changes. The
// review's own gate (gateOf, I-42) and the catalogue's are both required: neither can clear the other's refusal. Known
// answers of the ticket, item 3; synthetic files (syn-standard, irr-matched).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import { catalogueGateOf, createStore, exportGateOf } from '../../../app/src/ui/store.ts';
import type { Store } from '../../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { irrFixtures } from '../../fixtures/make-irr-files.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { buildCataloguePanel, notRunTickReason } from '../../../app/src/views/validation-panel.ts';
import { sectionErrorOf, sectionErrorReason } from '../../../app/src/views/error-card.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';

const book = fixtureById('syn-standard');
const UN = 'validate.unmatched-above-5pct';
const IRR = 'validate.irr-not-reconciled';
const TICK_REASON = notRunTickReason([{ ruleId: UN, reason: 'matching has not run for every included holding' }, { ruleId: IRR, reason: 'no IRR file read' }]);

/** No match report: the wiring has no matcher, so the unmatched check cannot run; no IRR file. */
function noMatchWiring(): Wiring {
  const { matchHoldings: _m, ...w } = nodeWiring();
  return w as Wiring;
}
function accepted(wiring: Wiring, asOn = true): Store {
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
  store.dispatch({ type: 'accept' });
  if (asOn) store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const panelOf = (store: Store) => { const s = store.get(); return buildCataloguePanel(s.catalogue.outcomes, catalogueGateOf(s), s.catalogue.error); };

describe('F2: both High checks not run', () => {
  test('no IRR data and no match report: the downloads are blocked and the reason names both checks', async () => {
    const store = accepted(noMatchWiring());
    assert.equal(store.get().match, null);
    const gate = exportGateOf(store.get());
    assert.equal(gate.canExport, false);
    assert.deepEqual(gate.reasons, [TICK_REASON]);
    // W-51b: neutral check names (V-55 finding 2)
    assert.equal(TICK_REASON, 'Two High checks did not run: the unmatched-holdings check (matching has not run for every included holding) and the IRR reconciliation check (no IRR file read). Tick that you know this in section 1, Validation.');
    await assert.rejects(store.exportDeck(), /Export refused: Two High checks did not run/);
    const tick = panelOf(store).tick!;
    assert.equal(tick.ticked, false);
    assert.equal(tick.checks.length, 2);
    assert.equal(tick.checks[1]!.text, 'The IRR reconciliation check did not run: no IRR file read.');
  });

  test('after the tick: allowed, one audit entry (rule ids, count, fingerprint; no person, no instrument)', async () => {
    const store = accepted(noMatchWiring());
    const log0 = store.get().exportLog.length;
    store.dispatch({ type: 'catalogue-not-run-tick' });
    store.dispatch({ type: 'catalogue-not-run-tick' }); // a second tick changes nothing
    const s = store.get();
    assert.equal(s.exportLog.length, log0 + 1);
    const e = s.exportLog.at(-1)!;
    assert.equal(e.kind, 'validation-decision');
    assert.deepEqual(Object.keys(e.detail).sort(), ['count', 'decision', 'fingerprint', 'ruleIds']);
    assert.deepEqual([e.detail['decision'], e.detail['ruleIds'], e.detail['count']], ['acknowledged-not-run', `${UN} ${IRR}`, 2]);
    assert.equal(exportGateOf(s).canExport, true);
    assert.equal(panelOf(store).tick!.ticked, true);
    await store.exportWorkbook();
  });

  test('then an IRR file arrives and reconciles: the tick is no longer needed and not shown as standing', () => {
    const store = accepted(noMatchWiring());
    store.dispatch({ type: 'catalogue-not-run-tick' });
    store.dispatch({ type: 'irr-picked', fileName: 'irr-matched.xlsx', bytes: irrFixtures().find((f) => f.id === 'irr-matched')!.bytes });
    store.dispatch({ type: 'irr-accept' });
    const s = store.get();
    const irr = s.catalogue.outcomes!.find((o) => o.ruleId === IRR)!;
    assert.equal(irr.status, 'passed', 'irr-matched reconciles');
    assert.equal(s.catalogue.notRunRecord, null, 'the old tick is dropped');
    assert.equal(catalogueGateOf(s)!.notRunTick.needed, false);
    assert.equal(panelOf(store).tick, null, 'no tick box, none shown as standing');
    // the unmatched check is still listed as not run, with its reason; only one not run needs no tick (default awaiting the owner)
    assert.ok(panelOf(store).notRun.some((n) => n.ruleId === UN));
    assert.ok(!exportGateOf(s).reasons.includes(TICK_REASON));
    assert.equal(exportGateOf(s).canExport, true);
  });

  // A changed reason gives another fingerprint (severity-gate-f2.test.ts); the store drops such a tick through the same path
  // as the IRR file above (notRunTick.staleRecord).
  test('KI-001: Remove and a failed review clear the tick; a new review needs it again', () => {
    const w = noMatchWiring();
    let fail = false;
    const store = accepted({ ...w, computeReview: (req) => { if (fail) throw new Error('engine failed'); return w.computeReview(req); } });
    store.dispatch({ type: 'catalogue-not-run-tick' });
    fail = true;
    store.dispatch({ type: 'family-label', label: 'Another Family' });
    assert.equal(store.get().review, null);
    assert.equal(store.get().catalogue.notRunRecord, null);
    const again = accepted(w);
    again.dispatch({ type: 'catalogue-not-run-tick' });
    again.dispatch({ type: 'remove' });
    assert.equal(again.get().catalogue.notRunRecord, null);
    // W-51b (V-56 L4): a new base file in the SAME store needs the tick again
    again.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
    again.dispatch({ type: 'accept' });
    again.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
    assert.equal(again.get().catalogue.notRunRecord, null);
    assert.equal(catalogueGateOf(again.get())!.notRunTick.needed, true);
    assert.equal(exportGateOf(again.get()).canExport, false);
    again.dispatch({ type: 'catalogue-not-run-tick' });
    again.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
    again.dispatch({ type: 'accept' });
    again.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30) });
    assert.equal(exportGateOf(again.get()).canExport, false, 'after a tick, a new file in the same store asks again');
  });
});

describe('F5 and the order of the reasons', () => {
  test('a Blocking result (no as-on date): blocked with or without the tick, and nothing on screen clears it', () => {
    const store = accepted(noMatchWiring(), false);
    const blockingMsg = store.get().review!.issues.find((r) => r.severity === 'Blocking')!.message;
    assert.deepEqual(exportGateOf(store.get()).reasons, [blockingMsg, TICK_REASON], 'Blocking first, then the tick');
    store.dispatch({ type: 'catalogue-not-run-tick' });
    const gate = exportGateOf(store.get());
    assert.equal(gate.canExport, false);
    assert.deepEqual(gate.reasons, [blockingMsg]);
    for (const g of panelOf(store).groups) for (const i of g.items) if (i.severity === 'Blocking') assert.equal(i.canAcknowledge, false);
  });

  test('Blocking, then a section in error, then the tick, then the High results (review and catalogue)', () => {
    const store = accepted(nodeWiring(), false);
    // syn-standard matched: the unmatched check gives a High result; the IRR check alone not run needs no tick
    const s0 = store.get();
    const blockingMsg = s0.review!.issues.find((r) => r.severity === 'Blocking')!.message;
    const high = catalogueGateOf(s0)!.awaitingAcknowledgement[0]!.message;
    const err = sectionErrorOf({ id: 'analytics', n: 4, title: 'Analytics' }, 'x');
    store.dispatch({ type: 'section-error', error: err });
    assert.deepEqual(exportGateOf(store.get()).reasons, [blockingMsg, sectionErrorReason(err), high]);
    const tickStore = accepted(noMatchWiring(), false);
    tickStore.dispatch({ type: 'section-error', error: err });
    assert.deepEqual(exportGateOf(tickStore.get()).reasons, [blockingMsg, sectionErrorReason(err), TICK_REASON]);
  });

  test('neither gate clears the other: the review gate open and the catalogue not, and the reverse', () => {
    const store = accepted(nodeWiring());
    assert.equal(store.get().review!.gate.canExport, true);
    assert.equal(exportGateOf(store.get()).canExport, false, 'the catalogue High result still refuses');
    acknowledgeAllCatalogue(store);
    assert.equal(exportGateOf(store.get()).canExport, true);
    store.dispatch({ type: 'as-on', day: null });
    assert.equal(catalogueGateOf(store.get())!.canProduce, true);
    assert.equal(exportGateOf(store.get()).canExport, false, 'the review Blocking result still refuses');
  });
});
