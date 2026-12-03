// covers: KI-001 U-25 U-58 R-AN-5
// M4b V3 (W-29): the store keeps the look-through of every scope beside the accepted review, and one scope key for section 4
// (look-through and returns). Nothing of the previous family stays (KI-001): the look-through and the scope are cleared on a
// new base file, on Remove and on a failed review; a failure of the look-through engine alone never blocks the review. The
// Node wiring reads the committed blocks as the page does (data/lookthrough-sources.ts). Synthetic book syn-standard.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import { createStore, scopeKeys } from '../../../app/src/ui/store.ts';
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
const clientKey = (store: ReturnType<typeof accepted>): string => [...scopeKeys(store.get())].find((k) => k.startsWith('client:'))!;

describe('the look-through in the store (W-29)', () => {
  test('after Accept: one look-through, its scopes the family, each client and each adviser of the base file; the family picked', () => {
    const store = accepted();
    const s = store.get();
    const lt = s.lookthrough.result!;
    assert.equal(s.lookthrough.error, null);
    const kinds = lt.scopes.map((x) => x.basis.scope.kind);
    assert.equal(kinds[0], 'family');
    assert.equal(kinds.filter((k) => k === 'client').length, s.review!.clients.length);
    assert.equal(kinds.filter((k) => k === 'advisor').length, s.review!.distributors.length);
    assert.equal(s.scopeKey, 'family');
    /* each holding is resolved once for all scopes */
    assert.equal(lt.holdings.length, s.review!.holdings.filter((h) => h.inclusion.status === 'included').length);
  });

  test('a pick of a known scope is kept; a key that names no scope is refused', () => {
    const store = accepted();
    const k = clientKey(store);
    store.dispatch({ type: 'scope-picked', key: k });
    assert.equal(store.get().scopeKey, k);
    store.dispatch({ type: 'scope-picked', key: 'client:nobody' });
    assert.equal(store.get().scopeKey, k);
  });

  test('KI-001: a new base file clears the look-through and the scope', () => {
    const store = accepted();
    store.dispatch({ type: 'scope-picked', key: clientKey(store) });
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
    assert.equal(store.get().lookthrough.result, null);
    assert.equal(store.get().scopeKey, 'family');
  });

  test('KI-001: Remove clears the look-through and the scope', () => {
    const store = accepted();
    store.dispatch({ type: 'scope-picked', key: clientKey(store) });
    store.dispatch({ type: 'remove' });
    assert.deepEqual(store.get().lookthrough, { result: null, error: null });
    assert.equal(store.get().scopeKey, 'family');
  });

  test('KI-001: a failed review clears the look-through and the scope', () => {
    const w = nodeWiring();
    let fail = false;
    const store = accepted({ ...w, computeReview: (req) => { if (fail) throw new Error('engine failed'); return w.computeReview(req); } });
    store.dispatch({ type: 'scope-picked', key: clientKey(store) });
    fail = true;
    store.dispatch({ type: 'family-label', label: 'Another Family' });
    const s = store.get();
    assert.equal(s.review, null);
    assert.deepEqual(s.upload.error, { kind: 'review-failed', message: 'engine failed' });
    assert.deepEqual(s.lookthrough, { result: null, error: null });
    assert.equal(s.scopeKey, 'family');
  });

  test('a failure of the look-through engine leaves the review and says why; no wiring hook: no look-through, the review stands', () => {
    const w = nodeWiring();
    const failing = accepted({ ...w, lookthrough: () => { throw new Error('look-through failed'); } });
    assert.ok(failing.get().review);
    assert.deepEqual(failing.get().lookthrough, { result: null, error: 'look-through failed' });
    const { lookthrough: _omit, ...without } = w;
    const none = accepted(without);
    assert.ok(none.get().review);
    assert.deepEqual(none.get().lookthrough, { result: null, error: null });
  });
});
