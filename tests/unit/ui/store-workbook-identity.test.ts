// covers: U-26 KI-386 KI-389
// W-118b1: the workbook's identity (what it is recognised by at the save) holds the scope picked on the page and section 4's
// overlap choice (the funds ticked and the threshold), in the deck identity's own form. A workbook made for one scope or
// overlap choice is never saved for another: a change of either while it is made stops the save with the existing sentence,
// and no file and no audit entry. D19 and D24 are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he
// can overturn them). The real store and wiring; the downloads wait for a release. The look-through sweep book: three
// synthetic clients and two distributors (advisers). No sheet changes in this piece (W-118b2): the golden pins hold the bytes.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring, ExportResult } from '../../../app/src/ui/wiring.ts';
import { createStore, deckSourceCheck, deckSourceOf, EXPORT_STALE, overlapFundCount, scopeKeys, workbookSourceCheck, type AppState, type Store } from '../../../app/src/ui/store.ts';
import { DECK_STALE } from '../../../app/src/exports/pptx/screen-deck.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs, AS_ON_30_SEP_2026 } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { sweepBook } from '../../helpers/lookthrough.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const bytes = bookBytes(loadSheetJS(), sweepBook());
const result = (kind: 'pptx' | 'xlsx'): ExportResult => ({ kind, fileName: `f.${kind}`, bytes: 1, sha256: 'x', audit: { at: '2026-12-11T10:00:00Z', kind: 'export', summary: 's', detail: {} } });

type Ctx = { store: Store; saved: string[]; hold: () => () => void; clients: string[]; advisers: string[] };

function ready(): Ctx {
  let gate: Promise<void> = Promise.resolve();
  const saved: string[] = [];
  const w: Wiring = {
    ...nodeWiring(),
    exportWorkbook: async (_review, _vm, _returns, _extra, stillCurrent) => {
      await gate;
      if (stillCurrent && !stillCurrent()) return null;
      saved.push('workbook');
      return result('xlsx');
    },
    exportFrameDeck: async (_input, _req, _logo, stillCurrent) => {
      await gate;
      if (stillCurrent && !stillCurrent()) return { kind: 'stale', reason: DECK_STALE };
      saved.push('deck');
      return { kind: 'deck', result: result('pptx'), slideIds: [] };
    },
  };
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'lt-sweep.xlsx', bytes });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  const keys = [...scopeKeys(store.get())];
  const clients = keys.filter((k) => k.startsWith('client:'));
  const advisers = keys.filter((k) => !k.startsWith('client:') && k !== 'family');
  assert.equal(clients.length, 3, 'three synthetic clients');
  assert.equal(advisers.length, 2, 'two synthetic advisers');
  assert.equal(store.get().scopeKey, 'family');
  assert.ok(overlapFundCount(store.get()) >= 3, 'the family has funds with a company list');
  const hold = () => {
    let release: () => void = () => undefined;
    gate = new Promise<void>((r) => { release = r; });
    return release;
  };
  return { store, saved, hold, clients, advisers };
}

const exportsOf = (store: Store) => store.get().exportLog.filter((e) => e.kind === 'export').length;

/** Each identity read from a state, as the store reads it at the click: is a later state the same file? */
const workbookAt = (s: AppState) => workbookSourceCheck(s);
const deckAt = (s: AppState) => { const c = deckSourceCheck(deckSourceOf(s, { kind: 'full' })!); return (now: AppState) => c(deckSourceOf(now, { kind: 'full' })); };
const word = (b: boolean) => (b ? 'current' : 'stale');

describe('W-118b1: the workbook identity holds the scope and the overlap choice, as the deck identity does', () => {
  test('the sequence: workbook and deck read alike at every step', () => {
    const { store, clients } = ready();
    const [a, b] = clients as [string, string];
    const rows: Array<[string, string, string]> = [];
    const step = (what: string, built: { wb: (s: AppState) => boolean; deck: (s: AppState) => boolean }, expected: 'current' | 'stale') => {
      const s = store.get();
      rows.push([what, word(built.wb(s)), word(built.deck(s))]);
      assert.equal(word(built.wb(s)), expected, `workbook: ${what}`);
      assert.equal(word(built.deck(s)), expected, `deck: ${what}`);
    };
    const build = () => ({ wb: workbookAt(store.get()), deck: deckAt(store.get()) });
    let built = build();
    step('built at family scope', built, 'current');
    store.dispatch({ type: 'scope-picked', key: a });
    step('switched to client 1', built, 'stale');
    built = build();
    step('built at client 1', built, 'current');
    store.dispatch({ type: 'scope-picked', key: b });
    step('switched to client 2', built, 'stale');
    store.dispatch({ type: 'scope-picked', key: a });
    step('back to client 1 (by content: the same file)', built, 'current');
    store.dispatch({ type: 'scope-picked', key: 'family' });
    built = build();
    step('built at family scope again', built, 'current');
    store.dispatch({ type: 'overlap-fund', index: 0, on: false });
    step('an overlap fund unticked (every fund -> all but one)', built, 'stale');
    built = build();
    store.dispatch({ type: 'overlap-fund', index: 0, on: true });
    step('ticked again (the full list is not the "every fund" null: by content a different choice)', built, 'stale');
    store.dispatch({ type: 'overlap-fund', index: 0, on: false });
    step('unticked again: the choice as built', built, 'current');
    store.dispatch({ type: 'overlap-threshold', pct: 45 });
    step('the threshold changed', built, 'stale');
    built = build();
    store.dispatch({ type: 'overlap-chips', chips: ['assetClass:Equity'], selected: store.get().overlap.selected });
    step('a chip only (the funds ticked unchanged): chips are not read', built, 'current');
    step('nothing changed', built, 'current');
    assert.equal(rows.length, 12);
  });

  test('the mode is still in the workbook identity (PR #193): a state in another mode is not the same workbook', () => {
    const { store } = ready();
    const s = store.get();
    const check = workbookAt(s);
    assert.equal(check(s), true);
    assert.equal(check({ ...s, observations: { ...s.observations, mode: 'RB' } }), false);
    assert.equal(check({ ...s, scopeKey: [...scopeKeys(s)].find((k) => k.startsWith('client:'))! }), false, 'the scope key alone');
    assert.equal(check({ ...s, overlap: { ...s.overlap, thresholdPct: s.overlap.thresholdPct + 1 } }), false, 'the threshold alone');
    assert.equal(check({ ...s, overlap: { ...s.overlap, chips: ['assetClass:Equity'] } }), true, 'the chips alone: not read');
  });
});

/** Click the workbook (and, beside it, the deck) at the state the store holds; change during the save; release. */
async function duringSave(c: Ctx, change: () => void): Promise<{ workbook: 'current' | 'stale'; deck: 'current' | 'stale' }> {
  const log = exportsOf(c.store);
  let release = c.hold();
  const wb = c.store.exportWorkbook();
  const before = { scope: c.store.get().scopeKey, overlap: c.store.get().overlap };
  change();
  release();
  let workbook: 'current' | 'stale' = 'current';
  try { await wb; } catch (err) {
    assert.equal((err as Error).message, 'The workbook was not saved: something it is made from changed while it was being prepared. Make the workbook again.');
    assert.equal((err as Error).message, EXPORT_STALE.workbook);
    workbook = 'stale';
  }
  assert.equal(c.store.get().busy, null);
  assert.equal(exportsOf(c.store), log + (workbook === 'current' ? 1 : 0), 'an audit entry only for a saved workbook');
  // the deck, from the same state as the workbook's click
  c.store.dispatch({ type: 'scope-picked', key: before.scope });
  if (before.overlap.selected !== c.store.get().overlap.selected) c.store.dispatch({ type: 'overlap-funds', selected: before.overlap.selected });
  if (before.overlap.thresholdPct !== c.store.get().overlap.thresholdPct) c.store.dispatch({ type: 'overlap-threshold', pct: before.overlap.thresholdPct });
  release = c.hold();
  const dk = c.store.exportFrameDeck({ kind: 'full' });
  change();
  release();
  const out = await dk;
  if (out.kind === 'stale') assert.deepEqual(out, { kind: 'stale', reason: EXPORT_STALE.deck });
  return { workbook, deck: out.kind === 'stale' ? 'stale' : 'current' };
}

describe('W-118b1: a change of the scope or the overlap choice DURING a save stops the workbook (KI-389: asserted at the store)', () => {
  test('control: nothing changes, the workbook is saved and audited once', async () => {
    const c = ready();
    assert.deepEqual(await duringSave(c, () => undefined), { workbook: 'current', deck: 'current' });
    assert.deepEqual(c.saved, ['workbook', 'deck']);
  });
  test('the scope switched to a client while the workbook is made: the stop sentence, no file, no audit entry; the next click saves', async () => {
    const c = ready();
    assert.deepEqual(await duringSave(c, () => c.store.dispatch({ type: 'scope-picked', key: c.clients[0]! })), { workbook: 'stale', deck: 'stale' });
    assert.deepEqual(c.saved, [], 'no workbook handed out');
    acknowledgeAllCatalogue(c.store);
    await c.store.exportWorkbook();
    assert.deepEqual(c.saved, ['workbook'], 'the next click at the new scope saves');
  });
  test('the scope switched to an adviser while the workbook is made', async () => {
    const c = ready();
    assert.deepEqual(await duringSave(c, () => c.store.dispatch({ type: 'scope-picked', key: c.advisers[0]! })), { workbook: 'stale', deck: 'stale' });
    assert.deepEqual(c.saved, []);
  });
  test('switched to another client and back while the workbook is made: by content the same, saved (as the deck)', async () => {
    const c = ready();
    c.store.dispatch({ type: 'scope-picked', key: c.clients[0]! });
    assert.deepEqual(await duringSave(c, () => {
      c.store.dispatch({ type: 'scope-picked', key: c.clients[1]! });
      c.store.dispatch({ type: 'scope-picked', key: c.clients[0]! });
    }), { workbook: 'current', deck: 'current' });
    assert.deepEqual(c.saved, ['workbook', 'deck']);
  });
  test('an overlap fund unticked while the workbook is made', async () => {
    const c = ready();
    assert.deepEqual(await duringSave(c, () => c.store.dispatch({ type: 'overlap-fund', index: 0, on: false })), { workbook: 'stale', deck: 'stale' });
    assert.deepEqual(c.saved, []);
  });
  test('the threshold changed while the workbook is made', async () => {
    const c = ready();
    assert.deepEqual(await duringSave(c, () => c.store.dispatch({ type: 'overlap-threshold', pct: 45 })), { workbook: 'stale', deck: 'stale' });
    assert.deepEqual(c.saved, []);
  });
});

// W-132 (the design note's identity rule; the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
// overturn it): the plan is in the workbook's identity only in the With Rebalancing mode (the RO and RB rows of the truth
// table). With Rebalancing is a hand-built state: the store refuses it until B12.
describe('W-132: the rebalancing plan and the workbook\'s save check', () => {
  test('Review Only: plan rows added while the workbook and the deck are made: both saved; With Rebalancing: a plan edit is a change', async () => {
    const c = ready();
    const add = () => {
      const s = c.store.get();
      const used = new Set(s.scenario.plan.rows.flatMap((r) => ('holdingIds' in r ? r.holdingIds : [])));
      const h = s.review!.holdings.find((x) => x.inclusion.status === 'included' && x.cmv.kind === 'value' && !used.has(x.id))!;
      c.store.dispatch({ type: 'plan-row-add', row: { action: 'Exit', holdingIds: [h.id], client: h.clientId!, destinations: [], rationale: '' } as never });
    };
    assert.deepEqual(await duringSave(c, add), { workbook: 'current', deck: 'current' });
    assert.deepEqual(c.saved, ['workbook', 'deck']);
    const rb = (s: AppState): AppState => ({ ...s, observations: { ...s.observations, mode: 'RB' } });
    const check = workbookAt(rb(c.store.get()));
    assert.equal(check(rb(c.store.get())), true);
    add();
    assert.equal(check(rb(c.store.get())), false);
    assert.equal(workbookAt(c.store.get())(c.store.get()), true);
  });
});
