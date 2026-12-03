// covers: KI-001 U-25 U-58 R-AN-5
// M4b V3 (W-29): the store keeps the look-through of every scope beside the accepted review, and one scope key for section 4
// (look-through and returns). Nothing of the previous family stays (KI-001): the look-through and the scope are cleared on a
// new base file, on Remove and on a failed review; a failure of the look-through engine alone never blocks the review. The
// Node wiring reads the committed blocks as the page does (data/lookthrough-sources.ts). Synthetic book syn-standard.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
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

describe('W-29b: the fix round (V-22 follow-ups)', async () => {
  const { ratingMapForLookthrough, ratingMapOrReason } = await import('../../../app/src/data/lookthrough-sources.ts');
  const { scopeOptions } = await import('../../helpers/render-tsx.ts').then((m) => m.loadTsx(path.join(REPO, 'app/src/ui/components/scope-picker.tsx'))) as {
    scopeOptions: (lt: unknown, returns: unknown, clients?: unknown) => { key: string; label: string }[];
  };

  test('F4: a rating map that is refused or absent is said so, and section 4 prints that reason, not "no look-through data"', () => {
    const refused = (id: string): string | null => (id === 'refdata-RATING_MAP' ? '{"version":""}' : null);
    const absent = (): string | null => null;
    const unreadable = (id: string): string | null => (id === 'refdata-RATING_MAP' ? '{not json' : null);
    assert.deepEqual(ratingMapOrReason(refused), { reason: 'the rating map on this page was refused (rating map: no version), and the look-through needs it' });
    assert.deepEqual(ratingMapOrReason(absent), { reason: 'this page carries no rating map, which the look-through needs' });
    assert.deepEqual(ratingMapOrReason(unreadable), { reason: 'the rating map on this page is not readable data, and the look-through needs it' });
    /* the wiring throws the reason; the store keeps it for section 4 ("could not be computed: <reason>") */
    const w = nodeWiring();
    const store = accepted({ ...w, lookthrough: (review, o) => { ratingMapForLookthrough(refused); return w.lookthrough!(review, o); } });
    assert.deepEqual(store.get().lookthrough, { result: null, error: 'the rating map on this page was refused (rating map: no version), and the look-through needs it' });
    assert.ok(store.get().review, 'the review stands');
  });

  test('F6: two clients relabelled alike are told apart by their names in the base file; still alike, they are numbered', () => {
    const store = accepted();
    const [a, b] = store.get().review!.clients;
    store.dispatch({ type: 'client-label', clientId: b!.id, label: a!.displayLabel ?? a!.label });
    const s = store.get();
    const labels = scopeOptions(s.lookthrough.result, null, s.review!.clients).filter((o) => o.key.startsWith('client:')).map((o) => o.label);
    assert.deepEqual(labels, [`Client: ${a!.label} (in the base file: ${a!.label})`, `Client: ${a!.label} (in the base file: ${b!.label})`]);
    assert.equal(new Set(labels).size, labels.length);
    /* without the base file's names (a returns-only list) the alike options are numbered */
    const alike = { scopes: [{ key: 'client:1', pickerLabel: 'Client: Same' }, { key: 'client:2', pickerLabel: 'Client: Same' }] };
    assert.deepEqual(scopeOptions(null, alike).map((o) => o.label), ['Client: Same (1 of 2)', 'Client: Same (2 of 2)']);
  });

  test('F7: an acknowledgement tick reuses the look-through; a label commit, a new date or a new file computes it again', () => {
    const w = nodeWiring();
    let calls = 0;
    const store = accepted({ ...w, lookthrough: (review, o) => { calls++; return w.lookthrough!(review, o); } });
    assert.equal(calls, 1);
    const before = store.get().lookthrough;
    store.dispatch({ type: 'acknowledge', resultId: 'any-result' });
    assert.ok(store.get().acknowledged.includes('any-result'), 'the tick went through a new review');
    assert.equal(calls, 1, 'no recompute on an acknowledgement tick');
    assert.equal(store.get().lookthrough, before, 'the same result');
    store.dispatch({ type: 'family-label', label: 'Another Family' });
    assert.equal(calls, 2, 'a label commit renames the scopes: computed again');
    store.dispatch({ type: 'as-on', day: (store.get().asOn as number) - 1 });
    assert.equal(calls, 3, 'a new as-on date: computed again');
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
    store.dispatch({ type: 'accept' });
    assert.equal(calls, 4, 'a new base file: computed again');
  });
});

// W-32 Part 1 d (V-22b follow-up 1): the look-through's memo key must hold the loaded file and the monitors. Each test
// changes that input alone, so it fails if the key forgets it: a monitor through a wiring that does not re-match (the loaded
// file stays the same object), and the same base file picked again (a new family shares the empty labels and answers).
describe('W-32: the look-through memo key', () => {
  const fakeMonitor = (kind: 'mf-regular') => ({ kind, fileName: 'synthetic-monitor.xlsx', bytes: 1, sha256: 'synthetic', date: '31 Oct 2026', schemes: 0, benchmarks: 0, blocks: { MF_PERF: {} } });
  test('a monitor alone (the loaded file unchanged) computes the look-through again', () => {
    const w = nodeWiring();
    let calls = 0;
    const { matchHoldings: _m, ...noMatch } = w;
    const store = accepted({ ...noMatch, loadMonitor: (kind) => fakeMonitor(kind as 'mf-regular') as never, lookthrough: (review) => { calls++; return w.lookthrough!(review); } });
    assert.equal(calls, 1);
    const loaded = store.get().upload.loaded;
    store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'synthetic-monitor.xlsx', bytes: new Uint8Array(1) });
    assert.equal(store.get().upload.loaded, loaded, 'the loaded file is the same object: only the monitors changed');
    assert.equal(calls, 2, 'a new monitor: computed again');
  });
  test('the same base file picked again (labels, answers, date, monitors and holdings alike) computes the look-through again', () => {
    const w = nodeWiring();
    let calls = 0;
    const store = accepted({ ...w, lookthrough: (review, o) => { calls++; return w.lookthrough!(review, o); } });
    const before = store.get();
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: book.bytes });
    store.dispatch({ type: 'accept' });
    const after = store.get();
    assert.equal(after.labels, before.labels, 'a new family shares the empty labels');
    assert.equal(after.answers, before.answers, 'and the empty answers');
    assert.equal(after.monitors, before.monitors);
    assert.notEqual(after.upload.loaded, before.upload.loaded, 'only the loaded file is new');
    assert.equal(calls, 2, 'a new loaded file: computed again');
  });
});
