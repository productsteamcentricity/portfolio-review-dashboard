// covers: U-50 KI-001
// U-50 per-family reset, the state half: the port of tools/browser-checks/family-isolation.js (the legacy page's KI-001
// checks, run in a browser console) to the new store, in Node. A store, two synthetic families (tests/helpers/two-families.ts:
// "Zulu" with ZQ1- markers and every input the analyst can give it; "Yankee" with ZY2- markers), every section's view-model
// as the screen builds it, and a walker over the whole state. No export here: the files are W-9's
// (tests/workflows/w-09-family-switch.test.ts).
//
// The legacy isolation() has 11 checks. Ported, with the store's equivalent:
//   1  precondition: a scope picked and a slide ticked for family A        -> scopeKey client:<id> and deckPicks set
//   2  family B loaded                                                     -> family 2's review, its four holdings
//   4  no family-A name in any family section                              -> no marker in any section's view-model
//   5  the Taxation scope reset                                            -> scopeKey 'family' (the one scope picker)
//   8  the IRR upload cleared                                              -> irr slot empty (stage, file name, loaded)
//   9  Fund IRR no longer transaction-based                                -> irr.returns and irr.vm null
//   10 slide-picker ticks cleared                                          -> deckPicks null
// Not ported: 3 (the status line "Cleared from the previous file"): the new store has no such line; 6 and 7 (the tax
// harvest assumptions): the new app has no tax section or assumption state yet; 11 (no "Fund IRR" sheet in the export):
// an export, ported in W-9 step 9d instead.
// irrBeforeBase(): NO, the new store refuses it: an IRR file picked before a base file is accepted is not kept (store.ts
// irrReduce, `if (!base) return s`), the opposite of the legacy page; the test below asserts today's behaviour.
// removeThenReload(): YES, ported: Remove clears the IRR file and the client uploads; an IRR file picked while no base file
// is accepted is refused (as above), and one picked after the family is loaded again is kept.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, Store } from '../../app/src/ui/store.ts';
import { catalogueGateOf, createStore, deckInputsOf, reviewBar } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { dayToIso, ymdToDay } from '../../app/src/engine/dates.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { buildMatchingSection } from '../../app/src/views/matching.ts';
import { buildCataloguePanel, buildValidationPanel } from '../../app/src/views/validation-panel.ts';
import { buildSourceRegister } from '../../app/src/views/source-register.ts';
import { compositionFor, observationsVM } from '../../app/src/views/observations-vm.ts';
import { allocationVM, debtVM, equityVM } from '../../app/src/views/lookthrough.ts';
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { buildPerformanceVM } from '../../app/src/views/performance.ts';
import { clientUploadSlotView } from '../../app/src/views/client-upload-report.ts';
import { deckPlanOf, effectivePicks } from '../../app/src/views/deck-picker-vm.ts';
import {
  YANKEE, ZULU, ZQ1_CLIENT_LABEL, ZQ1_DAY, ZQ1_EDIT_TEXT, ZQ1_FAMILY_LABEL, ZQ1_IRR_FILE, ZQ1_STATEMENT_FILE,
  baseBytes, familyWiring, hits, irrBytes, shaOf, statementBytes,
} from '../helpers/two-families.ts';

const AS_ON = ymdToDay(2026, 9, 30)!;
const Z_BASE = baseBytes(ZULU);
const Y_BASE = baseBytes(YANKEE);
const Z_IRR = irrBytes(ZULU);
const Z_SOA = statementBytes(ZULU);
const F1_TEXT = ['ZQ1-', 'zq1-', 'ZQ1_', shaOf(Z_BASE), shaOf(Z_IRR), shaOf(Z_SOA), '17 Aug 2026'];
const F1_NUMS = [ZQ1_DAY, ...ZULU.values];

const newStore = (): Store => createStore({ wiring: familyWiring().w, prefs: memoryPrefs().prefs, logos: [] });
const clientId = (s: AppState, label: string): string => s.review!.clients.find((c) => c.label === label)!.id;

function loadBase(store: Store, fileName: string, bytes: Uint8Array): void {
  store.dispatch({ type: 'file-picked', fileName, bytes });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
}
const loadIrr = (store: Store): void => {
  store.dispatch({ type: 'irr-picked', fileName: ZQ1_IRR_FILE, bytes: Z_IRR });
  store.dispatch({ type: 'irr-accept' });
};

/** Family 1 with every per-family input: labels, the IRR file, the statement and its typed date, an edit, a scope, the overlap
 * choice and a slide unticked in the deck picker. */
function zulu(store: Store): void {
  loadBase(store, ZULU.baseFileName, Z_BASE);
  store.dispatch({ type: 'family-label', label: ZQ1_FAMILY_LABEL });
  store.dispatch({ type: 'client-label', clientId: clientId(store.get(), ZULU.clientTwo), label: ZQ1_CLIENT_LABEL });
  loadIrr(store);
  store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: ZQ1_STATEMENT_FILE, bytes: Z_SOA });
  store.dispatch({ type: 'client-upload-date', day: ZQ1_DAY });
  const s = store.get();
  const card = observationsVMOf(s).groups.flatMap((g) => g.items).find((c) => c.text !== null)!;
  store.dispatch({ type: 'observation-edit', key: card.key, scopeKey: s.scopeKey, ruleId: card.ruleId, fingerprint: card.fingerprint, textGenerated: card.text!, text: ZQ1_EDIT_TEXT });
  store.dispatch({ type: 'scope-picked', key: `client:${clientId(store.get(), ZULU.clientOne)}` });
  store.dispatch({ type: 'overlap-funds', selected: [0, 1] });
  store.dispatch({ type: 'overlap-threshold', pct: 20 });
  const first = effectivePicks(deckPlanOf(deckInputsOf(store.get())!), store.get().deckPicks)[0]!;
  store.dispatch({ type: 'deck-pick', id: first, on: false });
}

function observationsVMOf(s: AppState) {
  const asOn = s.review!.asOn as { kind: 'value'; v: number };
  return observationsVM(compositionFor(s.lookthrough, s.scopeKey, s.observations.mode, dayToIso(asOn.v as never), { performance: s.performance, holdings: s.review!.holdings }).composition, s.observations.edits);
}

/** Every section's view-model as the screen builds it from the state (sections 1 to 5, the deck picker and the review bar). */
function sectionVMs(s: AppState): Record<string, unknown> {
  const review = s.review!;
  const opts = { unit: review.displayUnit, holdingLabel: (id: string) => review.holdings.find((h) => h.id === id)?.instrumentName ?? 'Holding without a name' };
  const scopes = s.lookthrough.result?.scopes ?? [];
  const slotCtx = { baseAccepted: true, merge: s.clientUploads.merge, lookthrough: s.lookthrough.result, lookthroughError: s.lookthrough.error, holdings: review.holdings, soaDate: s.clientUploads.soaDate, soaDateRefused: s.clientUploads.soaDateRefused ?? null };
  return {
    bar: reviewBar(s),
    s1Validation: buildValidationPanel(review.issues),
    s1Catalogue: buildCataloguePanel(s.catalogue.outcomes, catalogueGateOf(s), s.catalogue.error),
    s1Matching: buildMatchingSection(s.match, review.holdings),
    s1Sources: buildSourceRegister(review.sources),
    s1Soa: clientUploadSlotView('soa', s.clientUploads.soa, slotCtx as never),
    s1Bonds: clientUploadSlotView('bonds', s.clientUploads.bonds, slotCtx as never),
    s2: s.vm,
    holdings: buildHoldingsVM(review),
    s3: observationsVMOf(s),
    s4: scopes.map((sc) => ({
      key: sc.basis.key, equity: equityVM(sc, opts as never), debt: debtVM(sc, opts as never), allocation: allocationVM(sc, opts as never),
      overlap: buildOverlapVM({ result: sc.overlap, selection: selectOverlap(sc.overlap, { selected: sc.overlap.funds.map((f) => f.index), thresholdPct: s.overlap.thresholdPct }), holdings: review.holdings, unit: review.displayUnit }),
    })),
    s5Returns: s.irr.vm,
    s5Performance: s.performance ? buildPerformanceVM(s.performance as never) : null,
    deckPlan: deckPlanOf(deckInputsOf(s)!),
  };
}

describe('U-50: family isolation in the store (port of family-isolation.js isolation())', () => {
  test('family 1 with every input, then family 2: the seven ported checks, every section\'s view-model and the whole state', () => {
    const store = newStore();
    zulu(store);
    const a = store.get();
    // check 1 (precondition): a scope picked and a slide unticked for family 1; and the rest of its inputs are in the state
    assert.match(a.scopeKey, /^client:/);
    assert.ok(a.deckPicks !== null, 'the deck picker holds a choice');
    assert.equal(a.irr.stage, 'review');
    assert.ok(a.irr.returns !== null && a.irr.vm !== null);
    assert.equal(a.clientUploads.soaDate, ZQ1_DAY);
    assert.equal(Object.keys(a.observations.edits).length, 1);
    assert.equal(a.overlap.thresholdPct, 20);
    // positive control: the walker finds family 1 in its own view-models and state
    const vmA = sectionVMs(a);
    for (const k of ['bar', 's1Soa', 's2', 'holdings', 's4', 's5Returns']) assert.ok(hits(vmA[k], F1_TEXT, F1_NUMS).length > 0, `family 1 is found in ${k}`);
    assert.ok(hits(a, F1_TEXT, F1_NUMS).length > 0);

    loadBase(store, YANKEE.baseFileName, Y_BASE);
    const b = store.get();
    // check 2: family 2 loaded, its own four holdings
    assert.equal(b.review!.holdings.length, 4);
    assert.deepEqual(b.review!.clients.map((c) => c.label).sort(), [YANKEE.clientOne, YANKEE.clientTwo]);
    // check 4: no family-1 name, folio, file, SHA-256, date or value in any section's view-model
    const vmB = sectionVMs(b);
    for (const [k, v] of Object.entries(vmB)) assert.deepEqual(hits(v, F1_TEXT, F1_NUMS), [], `section view-model ${k}`);
    assert.ok(hits(vmB['s2'], ['ZY2-']).length > 0, 'family 2 is found in its own view-model (control)');
    // check 5: the one scope picker is back on the family
    assert.equal(b.scopeKey, 'family');
    // checks 8 and 9: the IRR slot is empty and no return is transaction-based
    assert.deepEqual([b.irr.stage, b.irr.fileName, b.irr.loaded, b.irr.error], [null, null, null, null]);
    assert.deepEqual([b.irr.returns, b.irr.vm], [null, null]);
    // check 10: the deck picker's choice is cleared
    assert.equal(b.deckPicks, null);
    // and the whole state (the store has no exported walker; a local one: two-families.ts walk)
    assert.deepEqual(hits(b, F1_TEXT, F1_NUMS), []);
    assert.deepEqual(b.observations.edits, {});
    assert.equal(b.clientUploads.soaDate, null);
    assert.deepEqual(b.labels.clients, {});
  });
});

describe('U-50: irrBeforeBase() and removeThenReload()', () => {
  test('irrBeforeBase: NO in the new store: an IRR file picked before a base file is accepted is not kept (store.ts irrReduce)', () => {
    const store = newStore();
    loadIrr(store);
    assert.deepEqual([store.get().irr.stage, store.get().irr.fileName, store.get().irr.loaded], [null, null, null], 'refused before a base file');
    loadBase(store, ZULU.baseFileName, Z_BASE);
    assert.equal(store.get().irr.stage, null, 'not kept for the first base file either');
    loadIrr(store);
    assert.equal(store.get().irr.stage, 'review', 'picked after the base file is accepted: kept');
  });

  test('removeThenReload: Remove clears the IRR file and the client uploads; an IRR file picked after the family is loaded again is kept', () => {
    const store = newStore();
    zulu(store);
    store.dispatch({ type: 'remove' });
    const r = store.get();
    assert.deepEqual([r.irr.stage, r.irr.loaded, r.clientUploads.soa, r.clientUploads.soaDate, r.scopeKey, r.review], [null, null, null, null, 'family', null]);
    assert.deepEqual(hits(r, F1_TEXT, F1_NUMS), [], 'nothing of family 1 after Remove');
    loadIrr(store);
    assert.equal(store.get().irr.stage, null, 'an IRR pick with no base file is refused');
    loadBase(store, ZULU.baseFileName, Z_BASE);
    loadIrr(store);
    assert.equal(store.get().irr.stage, 'review');
    assert.ok(store.get().irr.vm !== null, 'its returns are transaction-based again');
  });
});
