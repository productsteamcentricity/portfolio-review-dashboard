// covers: E-126 AC-16 M10 KI-001 D-026
// The page store's MF Screener data pack slot (W-45; architecture §6.9): the pack is not family data, so it survives a new
// base file, Remove of the base file and a failed review; the source register lists it at its stage; a pick while another
// pack is read is refused by name; Remove takes the current pack only; nothing is written to localStorage or the
// preferences. AC-16 on this screen: each screener-pack-bad-* kind is refused with the reason and nothing is stored; the
// same pack twice is "already loaded"; an older cycle is refused naming the stored cycle. Synthetic packs only
// (tests/fixtures/make-screener-pack.ts) over the memory backend (the real IndexedDB: tests/browser/screener-slot.cdp.mjs).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../../app/src/ui/store.ts';
import type { ScreenerPort } from '../../../app/src/ui/wiring.ts';
import { intakeScreenerPack } from '../../../app/src/services/screener-intake.ts';
import type { ScreenerStore } from '../../../app/src/services/screener-store.ts';
import { createScreenerStore, memoryBackend } from '../../../app/src/services/screener-store.ts';
import type { PackDeps } from '../../../app/src/ingest/screener-pack/types.ts';
import { sha256Hex } from '../../../app/src/services/sha256.ts';
import { fixedClock } from '../../../app/src/services/clock.ts';
import { screenerSlotView, screenerSource, screenerStatusLine } from '../../../app/src/views/screener-slot.ts';
import { fakeWiring, memoryPrefs, sampleBytes, AS_ON_30_SEP_2026 } from '../../helpers/sample-review.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { makeScreenerPack, type PackSpec } from '../../fixtures/make-screener-pack.ts';

type Json = Record<string, unknown>;
const deps: PackDeps = { JSZip: loadPptxGenJS().JSZip as unknown as PackDeps['JSZip'], sha256: sha256Hex };
/** The port as ui/wiring.ts screenerPort builds it (wiring.ts itself imports the vendored libraries, which Node cannot load). */
const screenerPort = (store: ScreenerStore, d: PackDeps): ScreenerPort => ({
  intake: (bytes, fileName, onProgress) => intakeScreenerPack(bytes, fileName, d, store, onProgress),
  state: () => store.state(),
  removeCurrent: () => store.removeCurrent(),
});
const oct = () => makeScreenerPack({ cycle: '2026-10-15', monthEnds: ['2026-09-30'] });
const nov = () => makeScreenerPack({ cycle: '2026-11-15', monthEnds: ['2026-10-31'] });
const sep = () => makeScreenerPack({ cycle: '2026-09-15', monthEnds: ['2026-08-31'] });

function setup(opt: { failReview?: boolean } = {}) {
  const { wiring } = fakeWiring();
  if (opt.failReview) wiring.computeReview = () => { throw new Error('engine failed'); };
  const { prefs, raw } = memoryPrefs();
  const backend = memoryBackend();
  const port = screenerPort(createScreenerStore(backend, { now: fixedClock('2026-12-04T10:00:00Z'), sha256: sha256Hex }), deps);
  const store = createStore({ wiring, prefs, logos: [], screener: port });
  return { store, raw, backend, port };
}

const pickBase = (store: ReturnType<typeof setup>['store']) => store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });

/** Records every localStorage call made while `fn` runs (Node has none: a spy stands in). */
async function withLocalStorageSpy(fn: () => Promise<void>): Promise<string[]> {
  const calls: string[] = [];
  const g = globalThis as Record<string, unknown>;
  const had = Object.prototype.hasOwnProperty.call(g, 'localStorage');
  const prev = g['localStorage'];
  g['localStorage'] = new Proxy({}, { get: (_t, k) => { calls.push(String(k)); return () => null; } });
  try {
    await fn();
  } finally {
    if (had) g['localStorage'] = prev;
    else delete g['localStorage'];
  }
  return calls;
}

describe('the pack is not family data', () => {
  test('it survives a new base file, Remove of the base file and the as-on date', async () => {
    const { store } = setup();
    await store.screenerRefresh();
    await store.screenerPick('pr-datapack_2026-10-15.zip', oct());
    assert.equal(store.get().screener.stored?.current?.cycle, '2026-10-15');
    pickBase(store);
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    assert.ok(store.get().review);
    assert.equal(store.get().screener.stored?.current?.cycle, '2026-10-15', 'a new base file');
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().review, null);
    assert.equal(store.get().screener.stored?.current?.cycle, '2026-10-15', 'Remove of the base file');
    pickBase(store);
    assert.equal(screenerStatusLine(store.get().screener).text, 'MF Screener data: cycle 15 Oct 2026', 'another base file');
  });

  test('it survives a failed review', async () => {
    const { store } = setup({ failReview: true });
    await store.screenerPick('p.zip', oct());
    pickBase(store);
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    const s = store.get();
    assert.equal(s.review, null);
    assert.equal(s.upload.error?.kind, 'review-failed');
    assert.equal(s.screener.stored?.current?.cycle, '2026-10-15');
  });

  test('a pack picked while a family switch happens keeps both', async () => {
    const { store } = setup();
    const p = store.screenerPick('p.zip', oct());
    pickBase(store);
    await p;
    assert.equal(store.get().upload.fileName, 'syn-standard.xlsx');
    assert.equal(store.get().screener.stored?.current?.cycle, '2026-10-15');
  });
});

describe('the source register lists the stored pack with its stage', () => {
  test('stage Review, role screener-pack, class N, the cycle as its date; none before a pack and after Remove', async () => {
    const { store } = setup();
    await store.screenerRefresh();
    assert.equal(screenerSource(store.get().screener), null);
    await store.screenerPick('pr-datapack_2026-10-15.zip', oct());
    const src = screenerSource(store.get().screener);
    assert.ok(src);
    assert.equal(src.role, 'screener-pack');
    assert.equal(src.class, 'N');
    assert.equal(src.stage, 'review');
    assert.equal(src.fileName, 'pr-datapack_2026-10-15.zip');
    assert.equal(src.id, sha256Hex(oct()));
    assert.equal(src.bytes, oct().length, 'the zip size from the intake');
    await store.screenerRemove();
    assert.equal(screenerSource(store.get().screener), null);
  });

  test('after a reload the record is rebuilt from the store (same id, name, stage)', async () => {
    const { backend } = setup();
    const port = screenerPort(createScreenerStore(backend, { now: fixedClock('2026-12-04T10:00:00Z'), sha256: sha256Hex }), deps);
    const first = createStore({ wiring: fakeWiring().wiring, prefs: memoryPrefs().prefs, logos: [], screener: port });
    await first.screenerPick('pr-datapack_2026-10-15.zip', oct());
    // a new page over the same backend
    const again = createStore({ wiring: fakeWiring().wiring, prefs: memoryPrefs().prefs, logos: [], screener: screenerPort(createScreenerStore(backend, { now: fixedClock('2026-12-04T11:00:00Z'), sha256: sha256Hex }), deps) });
    await again.screenerRefresh();
    const src = screenerSource(again.get().screener);
    assert.ok(src);
    assert.equal(src.id, sha256Hex(oct()));
    assert.equal(src.stage, 'review');
    assert.equal(screenerStatusLine(again.get().screener).text, 'MF Screener data: cycle 15 Oct 2026');
  });
});

describe('async intake', () => {
  test('a second pick while one is read is refused by name; the first completes', async () => {
    const { store } = setup();
    const first = store.screenerPick('first.zip', oct());
    assert.ok(store.get().screener.reading, 'reading');
    assert.equal(screenerSlotView(store.get().screener).chip, 'Reading');
    await store.screenerPick('second.zip', nov());
    assert.equal(store.get().screener.busy, 'second.zip');
    assert.match(screenerSlotView(store.get().screener).busy ?? '', /^second\.zip was not read: another pack is being read/);
    await first;
    const s = store.get().screener;
    assert.equal(s.reading, null);
    assert.equal(s.stored?.current?.cycle, '2026-10-15');
    assert.equal(s.last?.status, 'stored');
  });

  test('progress is recorded while reading', async () => {
    const { store } = setup();
    const seen: string[] = [];
    store.subscribe(() => { const p = screenerSlotView(store.get().screener).progress; if (p) seen.push(p); });
    await store.screenerPick('p.zip', oct());
    assert.ok(seen.some((t) => /^Reading p\.zip: \d+ of \d+ files checked/.test(t)), seen.join(' | '));
  });

  test('a file the browser could not read: named, nothing stored', async () => {
    const { store } = setup();
    await store.screenerRefresh();
    store.screenerUnreadable('gone.zip');
    const vm = screenerSlotView(store.get().screener);
    assert.equal(vm.chip, 'Not read');
    assert.equal(vm.failure, 'gone.zip: the browser could not read the file');
    assert.equal(store.get().screener.stored?.current ?? null, null);
  });

  test('a store that fails: the failure is shown, never as the pack\'s refusal', async () => {
    const failing: ScreenerPort = {
      intake: async () => { throw new Error('IndexedDB is not available in this browser'); },
      state: async () => ({ current: null, history: [], problems: [] }),
      removeCurrent: async () => {},
    };
    const store = createStore({ wiring: fakeWiring().wiring, prefs: memoryPrefs().prefs, logos: [], screener: failing });
    await store.screenerPick('p.zip', oct());
    const vm = screenerSlotView(store.get().screener);
    assert.equal(vm.refusal, null);
    assert.match(vm.failure ?? '', /^p\.zip: the pack could not be stored \(IndexedDB is not available/);
  });
});

describe('W-45b: the notice about a second pick', () => {
  /** A port whose intake waits for `release()`: the read stays open while a second file is picked. */
  function gated(real: ScreenerPort, how: 'real' | 'throw') {
    let release: () => void = () => {};
    const gate = new Promise<void>((r) => { release = r; });
    const port: ScreenerPort = {
      intake: async (bytes, fileName, onProgress) => {
        await gate;
        if (how === 'throw') throw new Error('IndexedDB is not available in this browser');
        return real.intake(bytes, fileName, onProgress);
      },
      state: () => real.state(),
      removeCurrent: () => real.removeCurrent(),
    };
    return { port, release };
  }
  const junk = () => new Uint8Array([1, 2, 3, 4, 5]);
  const storeOver = (port: ScreenerPort) => createStore({ wiring: fakeWiring().wiring, prefs: memoryPrefs().prefs, logos: [], screener: port });
  const PRESENT = /^second\.zip was not read: another pack is being read\. Pick it again when that one is done\.$/;
  const PAST = /^second\.zip was not read: another pack was being read at the time\. It can be picked again\.$/;

  for (const [name, first, how] of [['stored', oct, 'real'], ['refused', junk, 'real'], ['throwing', oct, 'throw']] as const) {
    test(`after a ${name} first read: its result stays, the sentence is in the past tense, busy is cleared`, async () => {
      const { port: real } = setup();
      const { port, release } = gated(real, how);
      const store = storeOver(port);
      const firstRead = store.screenerPick('first.zip', first());
      await store.screenerPick('second.zip', nov());
      assert.match(screenerSlotView(store.get().screener).busy ?? '', PRESENT, 'present tense while the first read runs');
      assert.equal(screenerSlotView(store.get().screener).skipped, null);
      release();
      await firstRead;
      const s = store.get().screener;
      const vm = screenerSlotView(s);
      assert.equal(s.reading, null);
      assert.equal(s.busy, null, 'busy is cleared when the read ends');
      assert.equal(vm.busy, null, 'no sentence in the present tense');
      assert.match(vm.skipped ?? '', PAST);
      if (name === 'stored') assert.equal(s.last?.status, 'stored');
      if (name === 'refused') assert.equal(s.last?.status, 'refused');
      if (name === 'throwing') assert.match(vm.failure ?? '', /^first\.zip: the pack could not be stored/);
    });
  }

  test('the notice goes away on the next pick', async () => {
    const { port: real } = setup();
    const { port, release } = gated(real, 'real');
    const store = storeOver(port);
    const firstRead = store.screenerPick('first.zip', oct());
    await store.screenerPick('second.zip', nov());
    release();
    await firstRead;
    assert.match(screenerSlotView(store.get().screener).skipped ?? '', PAST);
    await store.screenerPick('second.zip', nov());
    assert.equal(screenerSlotView(store.get().screener).skipped, null);
  });

  test('the notice goes away on Remove', async () => {
    const { port: real } = setup();
    const { port, release } = gated(real, 'real');
    const store = storeOver(port);
    const firstRead = store.screenerPick('first.zip', oct());
    await store.screenerPick('second.zip', nov());
    release();
    await firstRead;
    assert.match(screenerSlotView(store.get().screener).skipped ?? '', PAST);
    await store.screenerRemove();
    assert.equal(screenerSlotView(store.get().screener).skipped, null);
  });
});

describe('W-45b: the size is checked before the file is read into memory', () => {
  const LIMIT_BYTES = 400 * 1024 * 1024;
  test('a file over the limit is refused by its size alone: the reader\'s sentence, nothing read, nothing stored', async () => {
    const { store } = setup();
    await store.screenerRefresh();
    assert.equal(store.screenerTooLarge('big.zip', LIMIT_BYTES + 1), true);
    const vm = screenerSlotView(store.get().screener);
    assert.equal(vm.failure, 'big.zip: the zip is larger than 400 MB');
    assert.equal(vm.chip, 'Not read');
    assert.equal(store.get().screener.stored?.current ?? null, null);
  });
  test('a file at the limit is not refused here (the reader decides)', async () => {
    const { store } = setup();
    assert.equal(store.screenerTooLarge('edge.zip', LIMIT_BYTES), false);
    assert.equal(store.get().screener.failure, null);
  });
  test('while a pack is read the large file is a second pick, refused by name', async () => {
    const { store } = setup();
    const first = store.screenerPick('first.zip', oct());
    assert.equal(store.screenerTooLarge('big.zip', LIMIT_BYTES + 1), true);
    assert.equal(store.get().screener.busy, 'big.zip');
    await first;
    assert.equal(store.get().screener.stored?.current?.cycle, '2026-10-15');
  });
});

describe('W-45b: the older-cycle refusal names the stored cycle in the house date form', () => {
  test('"15 Oct 2026", and the cycle of the refused pack likewise; no ISO date on the slot', async () => {
    const { store } = setup();
    await store.screenerPick('a.zip', oct());
    await store.screenerPick('older.zip', sep());
    const vm = screenerSlotView(store.get().screener);
    assert.ok(vm.refusal);
    assert.match(vm.refusal.reason, /^This pack is for cycle 15 Sep 2026, older than the stored cycle 15 Oct 2026\. The stored pack is kept\.$/);
    assert.doesNotMatch(vm.refusal.reason, /\d{4}-\d{2}-\d{2}/);
  });
});

describe('W-45b: the startup refresh never overwrites a pick that finished first', () => {
  test('a refresh that read the store before the pick, and answers after it, is dropped', async () => {
    const { port: real } = setup();
    let open: () => void = () => {};
    const hold = new Promise<void>((r) => { open = r; });
    let first = true;
    const port: ScreenerPort = {
      intake: (b, n, p) => real.intake(b, n, p),
      state: async () => {
        const snapshot = await real.state();
        if (first) { first = false; await hold; }
        return snapshot;
      },
      removeCurrent: () => real.removeCurrent(),
    };
    const store = createStore({ wiring: fakeWiring().wiring, prefs: memoryPrefs().prefs, logos: [], screener: port });
    const refresh = store.screenerRefresh();
    await store.screenerPick('a.zip', oct());
    assert.equal(store.get().screener.stored?.current?.cycle, '2026-10-15');
    open();
    await refresh;
    assert.equal(store.get().screener.stored?.current?.cycle, '2026-10-15', 'the older (empty) snapshot did not overwrite the pick');
  });
});

describe('Remove', () => {
  test('removes the current pack only; the history stays', async () => {
    const { store } = setup();
    await store.screenerPick('a.zip', oct());
    await store.screenerPick('b.zip', nov());
    assert.equal(store.get().screener.stored?.current?.cycle, '2026-11-15');
    assert.equal(store.get().screener.stored?.history.length, 1);
    assert.equal(screenerSlotView(store.get().screener).canRemove, true);
    await store.screenerRemove();
    const s = store.get().screener;
    assert.equal(s.stored?.current, null);
    assert.equal(s.stored?.history.length, 1);
    assert.equal(screenerStatusLine(s).text, 'MF Screener data: not loaded');
    assert.match(screenerSlotView(s).history ?? '', /15 Oct 2026/);
  });
});

describe('nothing is written to localStorage', () => {
  test('pick, re-pick, refusal and Remove touch neither localStorage nor the preferences', async () => {
    const { store, raw } = setup();
    const calls = await withLocalStorageSpy(async () => {
      await store.screenerRefresh();
      await store.screenerPick('a.zip', oct());
      await store.screenerPick('a.zip', oct());
      await store.screenerPick('s.zip', sep());
      await store.screenerRemove();
    });
    assert.deepEqual(calls, []);
    assert.equal(raw.size, 0);
  });
});

describe('AC-16 on this screen', () => {
  const bad: Array<[string, PackSpec, RegExp]> = [
    ['wrong contract version', { editManifest: (m) => (m.contract_version = 'pr-datapack-v2') }, /contract/i],
    ['a missing file', { tamper: (b) => b.delete('changes.json') }, /changes\.json/],
    ['a count that disagrees with the manifest', { editManifest: (m) => ((m.files as Json[]).find((f) => f.name === 'funds.json')!.records = 4) }, /funds\.json/],
    ['a schema error', { edit: (f) => delete (((f.get('funds.json') as Json).records as Json[])[0]!.scheme_code) }, /funds\.json/],
    ['a SHA-256 mismatch', { tamper: (b) => { const x = b.get('funds.json')!; x[Math.floor(x.length / 2)] ^= 0x01; } }, /funds\.json/],
  ];
  for (const [label, spec, re] of bad) {
    test(`screener-pack-bad: ${label}: refused with the reason, nothing stored, "not loaded" stays`, async () => {
      const { store } = setup();
      await store.screenerRefresh();
      await store.screenerPick('bad.zip', makeScreenerPack({ cycle: '2026-10-15', monthEnds: ['2026-09-30'], ...spec }));
      const s = store.get().screener;
      assert.equal(s.last?.status, 'refused');
      const vm = screenerSlotView(s);
    assert.ok(vm.refusal);
      assert.match(`${vm.refusal.reason} ${vm.refusal.file ?? ''} ${vm.refusal.details.join(' ')}`, re);
      assert.equal(vm.refusal.kept, 'Nothing was stored.');
      assert.equal(vm.stage, 'validate');
      assert.equal(s.stored?.current ?? null, null);
      assert.equal(s.stored?.history.length, 0);
      assert.equal(screenerStatusLine(s).text, 'MF Screener data: not loaded');
      assert.match(vm.absence ?? '', /^MF Screener data pack not loaded: scores, ranks and Screener ratios are not shown\./);
    });
  }

  test('the same pack twice: "already loaded", nothing changes', async () => {
    const { store } = setup();
    await store.screenerPick('a.zip', oct());
    const before = store.get().screener.stored;
    await store.screenerPick('a.zip', oct());
    const s = store.get().screener;
    assert.equal(s.last?.status, 'already-loaded');
    assert.deepEqual(s.stored, before);
    assert.match(screenerSlotView(s).result?.heading ?? '', /^Already loaded/);
  });

  test('an older cycle: refused naming the stored cycle; the stored pack is kept', async () => {
    const { store } = setup();
    await store.screenerPick('a.zip', oct());
    await store.screenerPick('s.zip', sep());
    const s = store.get().screener;
    const vm = screenerSlotView(s);
    assert.equal(s.last?.status, 'refused');
    assert.match(vm.refusal?.reason ?? '', /15 Oct 2026/); // W-45b: was /2026-10-15/ (the ISO date)
    assert.equal(vm.refusal?.kept, 'Nothing was stored; the pack of cycle 15 Oct 2026 is kept.');
    assert.equal(vm.chip, 'Refused: the stored pack is kept');
    assert.equal(s.stored?.current?.cycle, '2026-10-15');
  });
});
