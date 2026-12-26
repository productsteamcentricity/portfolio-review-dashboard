// covers: KI-001 U-26 E-40
// M4b V5 (W-33): the overlap screen's choices in the store (funds ticked, the "pairs at or above" threshold, the quick-select
// chips). They belong to one scope of one look-through: cleared on a new base file, on Remove, on a failed review (KI-001), and
// when another scope is picked. An index the scope's overlap does not have, or a threshold outside 0 to 100, is refused (the
// engine's selectOverlap would throw on it). The look-through sweep book (public scheme names, synthetic clients) has funds
// with company lists in every scope.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring } from '../../../app/src/ui/wiring.ts';
import { createStore, NO_OVERLAP, overlapFundCount, scopeKeys } from '../../../app/src/ui/store.ts';
import { tickedFunds } from '../../../app/src/engine/overlap.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { sweepBook } from '../../helpers/lookthrough.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const bytes = bookBytes(loadSheetJS(), sweepBook());
function accepted(wiring: Wiring = nodeWiring()) {
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'lt-sweep.xlsx', bytes });
  store.dispatch({ type: 'accept' });
  assert.equal(store.get().upload.stage, 'review');
  assert.ok(overlapFundCount(store.get()) >= 2, 'the family has funds with a company list');
  return store;
}
/** A choice that differs from NO_OVERLAP in every part. */
function choose(store: ReturnType<typeof accepted>): void {
  store.dispatch({ type: 'overlap-fund', index: 0, on: false });
  store.dispatch({ type: 'overlap-threshold', pct: 45 });
  store.dispatch({ type: 'overlap-chips', chips: ['assetClass:Equity'], selected: [1, 2] });
  const o = store.get().overlap;
  assert.deepEqual(o, { selected: [1, 2], thresholdPct: 45, chips: ['assetClass:Equity'] });
}

describe('W-33: the overlap choices in the store', () => {
  test('a fund unticked from "every equity fund" leaves the others ticked; ticked again it is back; every equity fund is null again', () => {
    const store = accepted();
    const n = overlapFundCount(store.get());
    assert.equal(store.get().overlap, NO_OVERLAP);
    // CR-0036 (item 11): no choice made is every equity fund, the pairs every count of pairs reads; the hybrids start unticked
    const equity = tickedFunds(store.get().lookthrough.result!.scopes.find((x) => x.basis.key === store.get().scopeKey)!.overlap, null);
    assert.ok(equity.length < n && equity.includes(1));
    store.dispatch({ type: 'overlap-fund', index: 1, on: false });
    assert.equal(store.get().overlap.selected!.length, equity.length - 1);
    assert.ok(!store.get().overlap.selected!.includes(1));
    store.dispatch({ type: 'overlap-fund', index: 1, on: true });
    assert.equal(store.get().overlap.selected!.length, equity.length);
    store.dispatch({ type: 'overlap-funds', selected: [] });
    assert.deepEqual(store.get().overlap.selected, []);
    store.dispatch({ type: 'overlap-funds', selected: null });
    assert.equal(store.get().overlap.selected, null);
  });

  test('an index the scope does not have and a threshold outside 0 to 100 are refused', () => {
    const store = accepted();
    const n = overlapFundCount(store.get());
    const before = store.get().overlap;
    store.dispatch({ type: 'overlap-fund', index: n, on: true });
    store.dispatch({ type: 'overlap-fund', index: -1, on: false });
    store.dispatch({ type: 'overlap-threshold', pct: 101 });
    store.dispatch({ type: 'overlap-threshold', pct: Number.NaN });
    assert.equal(store.get().overlap, before);
    store.dispatch({ type: 'overlap-funds', selected: [n + 5, 3, 3, 1] });
    assert.deepEqual(store.get().overlap.selected, [1, 3]);
  });

  test('KI-001: a new base file clears the choice', () => {
    const store = accepted();
    choose(store);
    store.dispatch({ type: 'file-picked', fileName: 'lt-sweep.xlsx', bytes });
    assert.equal(store.get().overlap, NO_OVERLAP);
    store.dispatch({ type: 'accept' });
    assert.equal(store.get().overlap, NO_OVERLAP);
  });

  test('KI-001: Remove clears the choice', () => {
    const store = accepted();
    choose(store);
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().overlap, NO_OVERLAP);
  });

  test('KI-001: a failed review clears the choice', () => {
    const w = nodeWiring();
    let fail = false;
    const store = accepted({ ...w, computeReview: (req) => { if (fail) throw new Error('engine failed'); return w.computeReview(req); } });
    choose(store);
    fail = true;
    store.dispatch({ type: 'family-label', label: 'Another Family' });
    assert.equal(store.get().review, null);
    assert.equal(store.get().overlap, NO_OVERLAP);
  });

  /* W-37 (review V-27 F3): a recomputed look-through (same review kind, same scope) clears the choice: old fund indexes would
     tick other funds of the new result. Each test changes one input; each fails if the store keeps the choice. */
  test('W-37: a monitor upload that recomputes the look-through (the loaded file unchanged) clears the choice', () => {
    const w = nodeWiring();
    const { matchHoldings: _m, ...noMatch } = w;
    const fakeMonitor = { kind: 'mf-regular', fileName: 'synthetic-monitor.xlsx', bytes: 1, sha256: 'synthetic', date: '31 Oct 2026', schemes: 0, benchmarks: 0, blocks: { MF_PERF: {} } };
    const store = accepted({ ...noMatch, loadMonitor: () => fakeMonitor as never });
    choose(store);
    const before = store.get();
    store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'synthetic-monitor.xlsx', bytes: new Uint8Array(1) });
    const after = store.get();
    assert.equal(after.scopeKey, before.scopeKey, 'the same scope');
    assert.notEqual(after.lookthrough.result, before.lookthrough.result, 'the look-through is computed again');
    assert.equal(after.overlap, NO_OVERLAP);
  });

  test('W-37: a label change that recomputes the look-through clears the choice', () => {
    const store = accepted();
    choose(store);
    const before = store.get();
    store.dispatch({ type: 'family-label', label: 'Another Synthetic Family' });
    const after = store.get();
    assert.ok(after.review !== null && after.scopeKey === before.scopeKey);
    assert.notEqual(after.lookthrough.result, before.lookthrough.result);
    assert.equal(after.overlap, NO_OVERLAP);
  });

  test('the overlap follows the scope picker: another scope starts from every fund; an acknowledgement tick keeps the choice', () => {
    const store = accepted();
    choose(store);
    store.dispatch({ type: 'acknowledge', resultId: 'any-result' });
    assert.deepEqual(store.get().overlap.selected, [1, 2], 'the same look-through: the choice stays');
    const client = [...scopeKeys(store.get())].find((k) => k.startsWith('client:'))!;
    store.dispatch({ type: 'scope-picked', key: client });
    assert.equal(store.get().overlap, NO_OVERLAP);
    assert.equal(overlapFundCount(store.get()), store.get().lookthrough.result!.scopes.find((s) => s.basis.key === client)!.overlap.funds.length);
  });
});
