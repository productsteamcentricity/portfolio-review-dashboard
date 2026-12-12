// covers: KI-389 U-26
// W-118c (b): the deck alone, at the store: the section 4 overlap choice (a fund ticked or unticked, the threshold) changed WHILE the deck is being
// made stops the save, in the shape of W-72 (tests/unit/ui/store-export-identity.test.ts stopsTheDeck): the stale result with EXPORT_STALE.deck, no
// file, no audit entry, busy and deckBusy cleared, and the next click saves. tests/unit/ui/store-workbook-identity.test.ts (W-118b1) already asserts
// the deck leg of an unticked fund and a changed threshold beside the workbook's (its duringSave); what it does not assert for the deck is that tail,
// nor the controls below. Nothing of that file is repeated: not the sequence of identities, not the scope change. The look-through sweep book, as there:
// three synthetic clients, two advisers, funds with a company list. The real store; the wiring saves nothing real and asks stillCurrent as the browser's does.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring, ExportResult } from '../../../app/src/ui/wiring.ts';
import { createStore, EXPORT_STALE, overlapFundCount, type Store } from '../../../app/src/ui/store.ts';
import { DECK_STALE } from '../../../app/src/exports/pptx/screen-deck.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs, AS_ON_30_SEP_2026 } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { sweepBook } from '../../helpers/lookthrough.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';

const bytes = bookBytes(loadSheetJS(), sweepBook());
const result = (): ExportResult => ({ kind: 'pptx', fileName: 'f.pptx', bytes: 1, sha256: 'x', audit: { at: '2026-12-12T10:00:00Z', kind: 'export', summary: 's', detail: {} } });

type Ctx = { store: Store; saved: string[]; hold: () => () => void };

/** The lt-sweep family of store-workbook-identity.test.ts: a reviewed store whose deck waits for hold()'s release and asks stillCurrent before "saving". */
function ready(): Ctx {
  let gate: Promise<void> = Promise.resolve();
  const saved: string[] = [];
  const w: Wiring = {
    ...nodeWiring(),
    exportFrameDeck: async (_input, _req, _logo, stillCurrent) => {
      await gate;
      if (stillCurrent && !stillCurrent()) return { kind: 'stale', reason: DECK_STALE };
      saved.push('deck');
      return { kind: 'deck', result: result(), slideIds: [] };
    },
  };
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'lt-sweep.xlsx', bytes });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  assert.ok(overlapFundCount(store.get()) >= 3, 'the family has three or more funds with a company list');
  const hold = () => {
    let release: () => void = () => undefined;
    gate = new Promise<void>((r) => { release = r; });
    return release;
  };
  return { store, saved, hold };
}

const exportsOf = (store: Store): number => store.get().exportLog.filter((e) => e.kind === 'export').length;

/** Click the full deck, change the overlap choice while it is pending, let it finish: stale, no file, no audit entry, busy cleared; the next click saves. */
async function stopsTheDeck(change: (c: Ctx) => void, before: (c: Ctx) => void = () => undefined): Promise<void> {
  const c = ready();
  before(c);
  const log = exportsOf(c.store);
  const release = c.hold();
  const out = c.store.exportFrameDeck({ kind: 'full' });
  change(c);
  release();
  assert.deepEqual(await out, { kind: 'stale', reason: EXPORT_STALE.deck });
  assert.deepEqual(c.saved, [], 'no file saved');
  assert.equal(exportsOf(c.store), log, 'no audit entry');
  assert.equal(c.store.get().busy, null);
  assert.equal(c.store.get().deckBusy, null);
  acknowledgeAllCatalogue(c.store);
  assert.equal((await c.store.exportFrameDeck({ kind: 'full' })).kind, 'deck', 'the next click works');
  assert.deepEqual(c.saved, ['deck']);
  assert.equal(exportsOf(c.store), log + 1);
}

/** Click, change something that is not the deck's input (or is, and comes back to the same content): saved and audited once. */
async function keepsTheDeck(change: (c: Ctx) => void, before: (c: Ctx) => void = () => undefined): Promise<void> {
  const c = ready();
  before(c);
  const log = exportsOf(c.store);
  const release = c.hold();
  const out = c.store.exportFrameDeck({ kind: 'full' });
  change(c);
  release();
  assert.equal((await out).kind, 'deck');
  assert.deepEqual(c.saved, ['deck']);
  assert.equal(exportsOf(c.store), log + 1);
  assert.equal(c.store.get().busy, null);
  assert.equal(c.store.get().deckBusy, null);
}

describe('W-118c (b), KI-389: the overlap choice changed while the deck is made stops the deck, at the store', () => {
  test('control: nothing changes, the deck is saved and audited once', () => keepsTheDeck(() => undefined));
  test('an overlap fund unticked while the deck is made', () => stopsTheDeck((c) => c.store.dispatch({ type: 'overlap-fund', index: 0, on: false })));
  test('the overlap threshold changed while the deck is made', () => stopsTheDeck((c) => c.store.dispatch({ type: 'overlap-threshold', pct: 45 })));
  test('control: a chip change only (the funds ticked unchanged) is not an input of the deck: saved', () => keepsTheDeck(
    (c) => c.store.dispatch({ type: 'overlap-chips', chips: ['assetClass:Equity'], selected: c.store.get().overlap.selected }),
  ));
  // by hand: before the click one fund is unticked (the choice is the other funds); during the save it is ticked and unticked again: the choice at the
  // save is the same set as at the click, so by content the same deck (the way a scope switched away and back is the same: store-workbook-identity.test.ts)
  test('a fund ticked and unticked again while the deck is made: by content the same choice, saved', () => keepsTheDeck(
    (c) => { c.store.dispatch({ type: 'overlap-fund', index: 0, on: true }); c.store.dispatch({ type: 'overlap-fund', index: 0, on: false }); },
    (c) => c.store.dispatch({ type: 'overlap-fund', index: 0, on: false }),
  ));
  test('the same threshold set again while the deck is made: saved', () => keepsTheDeck(
    (c) => c.store.dispatch({ type: 'overlap-threshold', pct: c.store.get().overlap.thresholdPct }),
  ));
});
