// covers: U-59 U-61 KI-001 BR-5.1 BR-8.6 E-135
// Section 3 in the store (A28): the review mode (Portfolio Review Only by default; With Rebalancing refused before M8, the
// review untouched) and the analyst's edits of observation text. An edit or a switch is an audit entry carrying the rule,
// hashes and counts, never the text (audit-log.ts: no instrument or client name in an entry), and no person. Edits are cleared
// with the review (KI-001): a new base file, Remove, a failed review. Synthetic book syn-standard.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import { createStore, NO_OBSERVATIONS, switchMode } from '../../../app/src/ui/store.ts';
import { auditModeSwitch, auditNameLeaks, auditObservationEdit } from '../../../app/src/services/audit-log.ts';
import { fixedClock } from '../../../app/src/services/clock.ts';
import { fixtureById, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';

const book = fixtureById('syn-standard');
function accepted(wiring: Wiring = nodeWiring()) {
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
  store.dispatch({ type: 'accept' });
  assert.equal(store.get().upload.stage, 'review');
  return store;
}
const GENERATED = 'Fund Alpha and Fund Beta share 41.26% of their holdings.';
const editAction = (text: string, key = 'DIV-03@1:family:a|b') =>
  ({ type: 'observation-edit' as const, key, scopeKey: 'family', ruleId: 'DIV-03', fingerprint: 'fp1_00000000000000aa', textGenerated: GENERATED, text });

describe('the review mode (U-59)', () => {
  test('Portfolio Review Only by default; With Rebalancing is refused and the review is unchanged (same fingerprint, no audit entry)', () => {
    const store = accepted();
    const before = store.get();
    assert.equal(before.observations.mode, 'RO');
    store.dispatch({ type: 'review-mode', mode: 'RB' });
    const after = store.get();
    assert.equal(after.observations.mode, 'RO');
    assert.equal(after.review, before.review);
    assert.equal(after.review!.fingerprint, before.review!.fingerprint);
    assert.equal(after.lookthrough, before.lookthrough);
    assert.deepEqual(after.exportLog, before.exportLog);
  });

  test('a switch (with every check met, as the M8 plan will allow) changes the mode only and is a mode-switch audit entry', () => {
    const now = fixedClock('2026-12-04T10:00:00.000Z');
    const r = switchMode(NO_OBSERVATIONS, 'RB', [], now);
    assert.equal(r.obs.mode, 'RB');
    assert.deepEqual(r.audit, auditModeSwitch(now, 'RO', 'RB'));
    assert.equal(r.audit?.kind, 'mode-switch');
    assert.deepEqual(switchMode(NO_OBSERVATIONS, 'RB', ['a check not met'], now), { obs: NO_OBSERVATIONS, audit: null });
    assert.deepEqual(switchMode(NO_OBSERVATIONS, 'RO', [], now), { obs: NO_OBSERVATIONS, audit: null });
  });
});

describe('the analyst\'s edits (U-61)', () => {
  test('an edit is kept with its fingerprint and time; the review is unchanged; the audit entry holds hashes, not the text', () => {
    const store = accepted();
    const review = store.get().review;
    store.dispatch(editAction('An analyst wording about Fund Alpha.'));
    const s = store.get();
    const e = s.observations.edits['DIV-03@1:family:a|b']!;
    const { type: _t, ...want } = editAction('An analyst wording about Fund Alpha.');
    assert.deepEqual({ ...e, editedAt: typeof e.editedAt }, { ...want, editedAt: 'string' });
    assert.equal(s.review, review);
    const entry = s.exportLog.at(-1)!;
    assert.equal(entry.kind, 'edit');
    assert.equal(entry.detail['ruleId'], 'DIV-03');
    assert.deepEqual(auditNameLeaks(s.exportLog, ['Fund Alpha', 'analyst wording', '41.26']), []);
    assert.notEqual(entry.detail['beforeHash'], entry.detail['afterHash']);
  });

  test('the same text as the composer\'s removes the edit (a revert, audited); an empty text is refused', () => {
    const store = accepted();
    store.dispatch(editAction('Edited.'));
    store.dispatch(editAction('   '));
    assert.equal(store.get().observations.edits['DIV-03@1:family:a|b']?.text, 'Edited.');
    store.dispatch(editAction(GENERATED));
    assert.deepEqual(store.get().observations.edits, {});
    assert.deepEqual(store.get().exportLog.map((x) => x.detail['action']), ['edited', 'reverted']);
    store.dispatch(editAction('Edited again.'));
    store.dispatch({ type: 'observation-revert', key: 'DIV-03@1:family:a|b' });
    assert.deepEqual(store.get().observations.edits, {});
  });

  test('KI-001: a new base file clears the edits', () => {
    const store = accepted();
    store.dispatch(editAction('Edited.'));
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
    assert.deepEqual(store.get().observations, NO_OBSERVATIONS);
  });

  test('KI-001: Remove clears the edits', () => {
    const store = accepted();
    store.dispatch(editAction('Edited.'));
    store.dispatch({ type: 'remove' });
    assert.deepEqual(store.get().observations, NO_OBSERVATIONS);
  });

  test('KI-001: a failed review clears the edits', () => {
    const w = nodeWiring();
    let fail = false;
    const store = accepted({ ...w, computeReview: (req) => { if (fail) throw new Error('engine failed'); return w.computeReview(req); } });
    store.dispatch(editAction('Edited.'));
    fail = true;
    store.dispatch({ type: 'family-label', label: 'Another Family' });
    assert.equal(store.get().review, null);
    assert.deepEqual(store.get().observations, NO_OBSERVATIONS);
  });

  test('a new as-on date keeps the edit (the screen then flags it if the evidence changed)', () => {
    const store = accepted();
    store.dispatch(editAction('Edited.'));
    const asOn = store.get().asOn;
    store.dispatch({ type: 'as-on', day: (asOn ?? 20000) - 1 });
    assert.equal(store.get().observations.edits['DIV-03@1:family:a|b']?.text, 'Edited.');
  });

  test('no review: an edit is refused', () => {
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch(editAction('Edited.'));
    assert.deepEqual(store.get().observations, NO_OBSERVATIONS);
  });

  test('the audit maker: rule, action, hashes and lengths; no text', () => {
    const now = fixedClock('2026-12-04T10:00:00.000Z');
    const a = auditObservationEdit(now, { ruleId: 'CON-01', action: 'edited', before: 'abc', after: 'abcd' });
    assert.equal(a.kind, 'edit');
    assert.equal(a.at, '2026-12-04T10:00:00.000Z');
    assert.deepEqual(Object.keys(a.detail).sort(), ['action', 'afterChars', 'afterHash', 'beforeChars', 'beforeHash', 'field', 'ruleId']);
    assert.deepEqual([a.detail['beforeChars'], a.detail['afterChars'], a.detail['field']], [3, 4, 'observation-text']);
  });
});
