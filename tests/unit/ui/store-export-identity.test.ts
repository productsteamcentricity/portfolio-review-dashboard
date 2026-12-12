// covers: W-7 U-45 U-46 M9a KI-001
// W-72: a download is saved, and audited, only if EVERYTHING it is made from is the same at the save as at the click. One
// test per input of the picker's deck (the Screener pack added and removed, a monitor uploaded, an observation edit made and
// reverted, the review mode, a pick, the label, the logo): no file, no audit entry, busy cleared, the next click works. The
// control (nothing changes: saved and audited once) and the no-ops (opening a section, a failed upload that changed nothing,
// a pick during a full deck) still save. The same rule for the section 2 slide and the workbook. Synthetic data only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Wiring, ScreenerPort, ExportResult } from '../../../app/src/ui/wiring.ts';
import { createStore, deckInputsOf, deckSourceCheck, deckSourceOf, EXPORT_STALE, type DeckDownload, type Store } from '../../../app/src/ui/store.ts';
import { createScreenerStore, memoryBackend } from '../../../app/src/services/screener-store.ts';
import { currentPackOf, performanceWithPack } from '../../../app/src/data/performance-sources.ts';
import { sha256Hex } from '../../../app/src/services/sha256.ts';
import { fixedClock } from '../../../app/src/services/clock.ts';
import type { AcceptedPack } from '../../../app/src/ingest/screener-pack/types.ts';
import { fakeWiring, memoryPrefs, sampleBytes, AS_ON_30_SEP_2026 } from '../../helpers/sample-review.ts';
import { FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { DECK_STALE } from '../../../app/src/exports/pptx/screen-deck.ts';
import { deckPlanOf, effectivePicks } from '../../../app/src/views/deck-picker-vm.ts';

function pack(cycle: string): AcceptedPack {
  const bytes = new TextEncoder().encode(JSON.stringify({ records: [{ scheme_code: 700002, returns: { return_1y_pct: 10, return_3y_pct: 12.5, return_5y_pct: null, returns_as_on_date: '2026-10-31' }, status: {} }] }));
  return {
    summary: { sha256: sha256Hex(new TextEncoder().encode(`w72-${cycle}`)), fileName: `synthetic_${cycle}.zip`, kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle,
      exporterVersion: null, counts: { 'funds.json': 1 }, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: { returns: '2026-10-31' }, warnings: [] },
    files: [{ name: 'funds.json', bytes, sha256: sha256Hex(bytes), records: 1 }],
    validationReport: null,
  };
}

const result = (kind: 'pptx' | 'xlsx'): ExportResult => ({ kind, fileName: `f.${kind}`, bytes: 1, sha256: 'x', audit: { at: '2026-12-07T10:00:00Z', kind: 'export', summary: 's', detail: {} } });

type Ctx = { store: Store; saved: string[]; hold: () => () => void; pick: (p: AcceptedPack) => Promise<void> };

/** A reviewed store whose downloads wait for `hold`'s release and ask stillCurrent before "saving" (recorded in `saved`). */
async function ready(o: { withPack?: boolean } = {}): Promise<Ctx> {
  const packs = createScreenerStore(memoryBackend(), { now: fixedClock('2026-12-07T10:00:00Z'), sha256: sha256Hex });
  const { wiring } = fakeWiring();
  let gate: Promise<void> = Promise.resolve();
  const saved: string[] = [];
  const w: Wiring = {
    ...wiring,
    performance: (holdings, uploads, p) => performanceWithPack(holdings, uploads, p ?? null, FILE_BLOCK_TEXT),
    loadMonitor: (kind, bytes, fileName) => ({ kind, fileName, bytes: bytes.length, sha256: 'm', date: '31-10-2026', schemes: 0, benchmarks: 0, blocks: { MF_PERF: {} } }),
    exportFrameDeck: async (_input, _req, _logo, stillCurrent) => {
      await gate;
      if (stillCurrent && !stillCurrent()) return { kind: 'stale', reason: DECK_STALE };
      saved.push('deck');
      return { kind: 'deck', result: result('pptx'), slideIds: [] };
    },
    exportDeck: async (_review, _vm, _logo, stillCurrent) => {
      await gate;
      if (stillCurrent && !stillCurrent()) return null;
      saved.push('slide');
      return result('pptx');
    },
    exportWorkbook: async (_review, _vm, _returns, _extra, stillCurrent) => {
      await gate;
      if (stillCurrent && !stillCurrent()) return null;
      saved.push('workbook');
      return result('xlsx');
    },
  };
  let next: AcceptedPack | null = null;
  const port: ScreenerPort = {
    intake: async () => { await packs.offer(next!); return { status: 'stored' } as never; },
    state: () => packs.state(),
    removeCurrent: () => packs.removeCurrent(),
    currentPack: () => currentPackOf(packs),
  };
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [], screener: port });
  const pick = (p: AcceptedPack) => { next = p; return store.screenerPick(p.summary.fileName, new Uint8Array(1)); };
  if (o.withPack) await pick(pack('2026-11-15'));
  store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  const hold = () => {
    let release: () => void = () => undefined;
    gate = new Promise<void>((r) => { release = r; });
    return release;
  };
  return { store, saved, hold, pick };
}

const exportsOf = (store: Store) => store.get().exportLog.filter((e) => e.kind === 'export').length;
const firstPick = (store: Store): string => effectivePicks(deckPlanOf(deckInputsOf(store.get())!), store.get().deckPicks)[0]!;
const EDIT = { key: 'CON-01@1:family:', scopeKey: 'family', ruleId: 'CON-01', fingerprint: 'f1', textGenerated: 'Generated text.', text: 'The analyst\'s text.' };

/** Click, change the input while the deck is pending, let it finish: no file, no audit entry, busy cleared; the next click saves. */
async function stopsTheDeck(change: (c: Ctx) => void | Promise<void>, o: { withPack?: boolean; before?: (c: Ctx) => void; download?: DeckDownload } = {}): Promise<void> {
  const c = await ready(o);
  o.before?.(c);
  const download = o.download ?? { kind: 'full' };
  const log = exportsOf(c.store);
  const release = c.hold();
  const out = c.store.exportFrameDeck(download);
  await change(c);
  release();
  assert.deepEqual(await out, { kind: 'stale', reason: EXPORT_STALE.deck });
  assert.deepEqual(c.saved, [], 'no file saved');
  assert.equal(exportsOf(c.store), log, 'no audit entry');
  assert.equal(c.store.get().busy, null);
  assert.equal(c.store.get().deckBusy, null);
  acknowledgeAllCatalogue(c.store);
  assert.equal((await c.store.exportFrameDeck(download)).kind, 'deck', 'the next click works');
  assert.deepEqual(c.saved, ['deck']);
  assert.equal(exportsOf(c.store), log + 1);
}

/** Click, do something that is not an input while the deck is pending: the deck is saved and audited once. */
async function keepsTheDeck(change: (c: Ctx) => void | Promise<void>, download: DeckDownload = { kind: 'full' }): Promise<void> {
  const c = await ready();
  const log = exportsOf(c.store);
  const release = c.hold();
  const out = c.store.exportFrameDeck(download);
  await change(c);
  release();
  assert.equal((await out).kind, 'deck');
  assert.deepEqual(c.saved, ['deck']);
  assert.equal(exportsOf(c.store), log + 1);
  assert.equal(c.store.get().busy, null);
}

describe('W-72: the picker\'s deck is saved only if every input is the same as at the click', () => {
  test('control: nothing changes, the deck is saved and audited once', () => keepsTheDeck(() => undefined));
  test('a Screener pack added while the deck is made', () => stopsTheDeck((c) => c.pick(pack('2026-11-15'))));
  test('the Screener pack removed while the deck is made', () => stopsTheDeck((c) => c.store.screenerRemove(), { withPack: true }));
  test('a Screener pack replaced while the deck is made', () => stopsTheDeck((c) => c.pick(pack('2026-12-15')), { withPack: true }));
  test('a monitor uploaded while the deck is made', () => stopsTheDeck((c) => c.store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'm.xlsx', bytes: new Uint8Array(3) })));
  test('an observation edit made while the deck is made', () => stopsTheDeck((c) => c.store.dispatch({ type: 'observation-edit', ...EDIT })));
  test('an observation edit reverted while the deck is made', () => stopsTheDeck(
    (c) => c.store.dispatch({ type: 'observation-revert', key: EDIT.key }),
    { before: (c) => { c.store.dispatch({ type: 'observation-edit', ...EDIT }); assert.ok(c.store.get().observations.edits[EDIT.key]); } },
  ));
  test('a pick changed while the picked deck is made', () => stopsTheDeck(
    (c) => c.store.dispatch({ type: 'deck-pick', id: firstPick(c.store), on: false }),
    { download: { kind: 'picked' } },
  ));
  test('the family label changed while the deck is made (the deck prints it, in its file name too)', () => stopsTheDeck((c) => c.store.dispatch({ type: 'family-label', label: 'Another Synthetic Label' })));
  test('the logo changed while the deck is made', () => stopsTheDeck((c) => c.store.dispatch({ type: 'logo', logo: { id: 'uploaded', label: 'Uploaded logo', dataUri: 'data:image/png;base64,AAAA', width: 1, height: 1 } })));
  test('the review mode: a source in another mode is not the same (the screen cannot switch to RB before M8)', async () => {
    const c = await ready();
    const src = deckSourceOf(c.store.get(), { kind: 'full' })!;
    const check = deckSourceCheck(src);
    assert.equal(check(deckSourceOf(c.store.get(), { kind: 'full' })), true, 'the same state reads the same');
    assert.equal(check({ ...src, input: { ...src.input, mode: 'RB' } }), false);
    assert.equal(check(null), false, 'no review at the save');
  });
});

describe('W-72 item 5: what is not an input never stops the save', () => {
  test('opening a section (a section shown without error)', () => keepsTheDeck((c) => c.store.dispatch({ type: 'section-shown', sectionId: 'analytics' })));
  test('a failed monitor upload, none in use before (the review is computed again, nothing it reads changes)', () => keepsTheDeck((c) => {
    const before = c.store.get().review;
    c.store.dispatch({ type: 'monitor-unreadable', kind: 'mf-regular', fileName: 'm.xlsx', size: 3 });
    assert.notEqual(c.store.get().review, before, 'a new review object: the check reads content, not object identity');
  }));
  test('a failed client upload, none in use before', () => keepsTheDeck((c) => c.store.dispatch({ type: 'client-upload-failed', kind: 'soa', fileName: 's.xlsx', size: 3, why: 'unreadable' })));
  test('a pick changed while the FULL deck is made (the full deck does not read the picks)', () => keepsTheDeck((c) => c.store.dispatch({ type: 'deck-pick', id: firstPick(c.store), on: false })));
});

describe('W-72 item 3: the section 2 slide and the workbook', () => {
  for (const [kind, run, text] of [
    ['slide', (s: Store) => s.exportDeck(), EXPORT_STALE.slide],
    ['workbook', (s: Store) => s.exportWorkbook(), EXPORT_STALE.workbook],
  ] as const) {
    test(`${kind}: the label changed meanwhile gives no file, no audit entry and says so; busy cleared; the next click works`, async () => {
      const c = await ready();
      const log = exportsOf(c.store);
      const release = c.hold();
      const out = run(c.store);
      c.store.dispatch({ type: 'family-label', label: 'Another Synthetic Label' });
      release();
      await assert.rejects(out, (err: Error) => err.message === text);
      assert.deepEqual(c.saved, []);
      assert.equal(exportsOf(c.store), log);
      assert.equal(c.store.get().busy, null);
      acknowledgeAllCatalogue(c.store);
      await run(c.store);
      assert.deepEqual(c.saved, [kind]);
      assert.equal(exportsOf(c.store), log + 1);
    });
    test(`${kind}: control and a no-op (opening a section) save it once`, async () => {
      const c = await ready();
      const log = exportsOf(c.store);
      const release = c.hold();
      const out = run(c.store);
      c.store.dispatch({ type: 'section-shown', sectionId: 'analytics' });
      release();
      await out;
      assert.deepEqual(c.saved, [kind]);
      assert.equal(exportsOf(c.store), log + 1);
    });
  }
  test('workbook: a monitor uploaded meanwhile stops it (its Performance sheet reads the monitors)', async () => {
    const c = await ready();
    const release = c.hold();
    const out = c.store.exportWorkbook();
    c.store.dispatch({ type: 'monitor-picked', kind: 'mf-regular', fileName: 'm.xlsx', bytes: new Uint8Array(3) });
    release();
    await assert.rejects(out, (err: Error) => err.message === EXPORT_STALE.workbook);
    assert.deepEqual(c.saved, []);
  });
  // W-89 (E-86): the workbook's Observations sheet reads section 3's edits (its identity compares the observations by content)
  test('workbook: an observation edit made meanwhile stops it', async () => {
    const c = await ready();
    const release = c.hold();
    const out = c.store.exportWorkbook();
    c.store.dispatch({ type: 'observation-edit', ...EDIT });
    release();
    await assert.rejects(out, (err: Error) => err.message === EXPORT_STALE.workbook);
    assert.deepEqual(c.saved, []);
    assert.equal(c.store.get().busy, null);
  });
  test('slide: the same edit does not stop it (section 2\'s slide reads no observation)', async () => {
    const c = await ready();
    const log = exportsOf(c.store);
    const release = c.hold();
    const out = c.store.exportDeck();
    c.store.dispatch({ type: 'observation-edit', ...EDIT });
    release();
    await out;
    assert.deepEqual(c.saved, ['slide']);
    assert.equal(exportsOf(c.store), log + 1);
  });
});

// W-132 (the design note's identity rule; the Moderator's decision under the owner's delegation of 10 Dec 2026, he can
// overturn it): the plan is in a deck's identity only in the With Rebalancing mode. Review Only: a plan edit while the deck is
// made leaves it saved. With Rebalancing (a hand-built state: the store refuses RB until B12): a plan edit is a change.
describe('W-132: the rebalancing plan and the deck\'s save check', () => {
  const holdingRow = (s: ReturnType<Store['get']>) => {
    const h = s.review!.holdings.find((x) => x.inclusion.status === 'included' && x.cmv.kind === 'value')!;
    return { action: 'Exit', holdingIds: [h.id], client: h.clientId!, destinations: [], rationale: '' } as never;
  };
  test('Review Only: a plan row added while the deck is made: saved and audited once', () => keepsTheDeck((c) => c.store.dispatch({ type: 'plan-row-add', row: holdingRow(c.store.get()) })));
  test('With Rebalancing: a source made before a plan edit is not the same', async () => {
    const c = await ready();
    const rb = (s: ReturnType<Store['get']>) => ({ ...s, observations: { ...s.observations, mode: 'RB' as const } });
    const check = deckSourceCheck(deckSourceOf(rb(c.store.get()), { kind: 'full' })!);
    assert.equal(check(deckSourceOf(rb(c.store.get()), { kind: 'full' })), true);
    c.store.dispatch({ type: 'plan-row-add', row: holdingRow(c.store.get()) });
    assert.equal(check(deckSourceOf(rb(c.store.get()), { kind: 'full' })), false);
    assert.equal(deckSourceCheck(deckSourceOf(c.store.get(), { kind: 'full' })!)(deckSourceOf(c.store.get(), { kind: 'full' })), true);
  });
});
