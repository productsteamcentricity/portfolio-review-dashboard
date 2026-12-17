// covers: E-147 M10u KI-001 (this ticket item 3: accepting, replacing or removing an MF Screener data pack recomputes section 5)
// The page store over the memory pack store (services/screener-store.ts) and the port's currentPack (data/
// performance-sources.ts currentPackOf), with the page's performance line (performanceWithPack). The sample review's funds
// are not in the reference data, so the performance line here weighs one synthetic fund (Fixture B, 1 Cr) that the
// embedded MF_PERF does not list; the synthetic pack gives its code 3Y 12.50 dated the embedded table's date
// (VINTAGE.json MF_PERF).
// Known answers: no pack, no 3Y figure; the pack accepted, 12.50 from the pack; a replacing pack with 3Y 14.00, 14.00;
// removed, the performance view-model is deep-equal to the one before the first pack. A new base file and Remove clear
// section 5 as today; the pack (not family data) feeds the next review. Packs carry returns and dates only (D-026).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../../app/src/ui/store.ts';
import type { ScreenerPort } from '../../app/src/ui/wiring.ts';
import { createScreenerStore, memoryBackend } from '../../app/src/services/screener-store.ts';
import { currentPackOf, performanceWithPack } from '../../app/src/data/performance-sources.ts';
import { buildPerformanceVM } from '../../app/src/views/performance.ts';
import { present } from '../../app/src/engine/value.ts';
import { sha256Hex } from '../../app/src/services/sha256.ts';
import { fixedClock } from '../../app/src/services/clock.ts';
import type { AcceptedPack } from '../../app/src/ingest/screener-pack/types.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import { fakeWiring, memoryPrefs, sampleBytes, AS_ON_30_SEP_2026 } from '../helpers/sample-review.ts';
import { embeddedDay } from '../helpers/embedded-dates.ts';
import { FILE_BLOCK_TEXT } from '../helpers/node-wiring.ts';

const B = 'Fixture B Flexi Cap Fund-Reg(G)';
const TEXT = (id: string): string | null => {
  const raw = FILE_BLOCK_TEXT(id);
  return id.includes('FUND_RANKS_CODES') && raw !== null ? JSON.stringify({ ...(JSON.parse(raw) as object), [B]: '700002' }) : raw;
};
const fundB = { id: 'hb', instrumentName: 'Fixture B Flexi Cap Fund', product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund',
  inclusion: { status: 'included' }, clientId: null, clientLabel: null, cmv: present(1, 'cr', { sources: [], method: 'test' }),
  instrument: { productClass: 'MF', nameKey: 'fixture b', vendorKey: B, resolution: { method: 'name-match', confidence: 'exact' } } } as unknown as Holding;

function pack(r3: number, cycle: string): AcceptedPack {
  const bytes = new TextEncoder().encode(JSON.stringify({ records: [{ scheme_code: 700002, returns: { return_1y_pct: 10, return_3y_pct: r3, return_5y_pct: null, returns_as_on_date: embeddedDay('MF_PERF') }, status: { return_5y_pct: 'INSUFFICIENT_HISTORY' } }] }));
  return {
    summary: { sha256: sha256Hex(new TextEncoder().encode(`w67-${cycle}`)), fileName: `synthetic_${cycle}.zip`, kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle,
      exporterVersion: null, counts: { 'funds.json': 1 }, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: { returns: embeddedDay('MF_PERF') }, warnings: [] },
    files: [{ name: 'funds.json', bytes, sha256: sha256Hex(bytes), records: 1 }],
    validationReport: null,
  };
}

function setup(packs = createScreenerStore(memoryBackend(), { now: fixedClock('2026-12-07T10:00:00Z'), sha256: sha256Hex })) {
  const { wiring } = fakeWiring();
  const seen: Array<AcceptedPack | null | undefined> = [];
  wiring.performance = (_holdings, uploads, p) => { seen.push(p); return performanceWithPack([fundB], uploads, p ?? null, TEXT); };
  let next: AcceptedPack | null = null;
  const port: ScreenerPort = {
    intake: async () => { await packs.offer(next!); return { status: 'stored' } as never; },
    state: () => packs.state(),
    removeCurrent: () => packs.removeCurrent(),
    currentPack: () => currentPackOf(packs),
  };
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [], screener: port });
  const pick = (p: AcceptedPack) => { next = p; return store.screenerPick(p.summary.fileName, new Uint8Array(1)); };
  const review = () => {
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
  };
  return { store, pick, review, seen, packs };
}
const fig3y = (s: ReturnType<typeof setup>['store']) => {
  const v = s.get().performance!.weighted![0]!.byTenor['3y'].figure!.value;
  return v.kind === 'value' ? v.v : null;
};

describe('W-67 item 3: the pack and section 5', () => {
  test('accept, replace and remove recompute; removing restores the view-model exactly', async () => {
    const { store, pick, review, seen } = setup();
    await store.screenerRefresh();
    review();
    assert.equal(seen.at(-1), undefined, 'without a pack the line is called as before');
    const before = buildPerformanceVM(store.get().performance);
    assert.equal(fig3y(store), null);
    const catalogueBefore = store.get().catalogue;

    await pick(pack(12.5, '2026-11-15'));
    assert.equal(fig3y(store), 12.5);
    assert.equal(store.get().performance!.weighted![0]!.byTenor['3y'].items[0]!.source, 'screener-pack');
    assert.notEqual(store.get().catalogue, catalogueBefore, 'the catalogue follows the new performance');

    await pick(pack(14, '2026-12-15'));
    assert.equal(fig3y(store), 14, 'a replacing pack');

    await store.screenerRemove();
    assert.equal(store.get().screener.stored?.current ?? null, null);
    assert.deepEqual(buildPerformanceVM(store.get().performance), before);
    assert.equal('pack' in store.get().performance!, false);
  });

  test('a new base file and Remove clear section 5 as today; the kept pack feeds the next review', async () => {
    const { store, pick, review } = setup();
    await pick(pack(12.5, '2026-11-15'));
    review();
    assert.equal(fig3y(store), 12.5);
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().performance, null);
    review();
    assert.equal(fig3y(store), 12.5);
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: sampleBytes('standard') });
    assert.equal(store.get().performance, null);
  });

  test('a pack stored in an earlier session is read at startup', async () => {
    const first = setup();
    await first.pick(pack(12.5, '2026-11-15'));
    // a second page store over the same pack store (a reload): its review first, then its startup refresh
    const { store, review } = setup(first.packs);
    review();
    assert.equal(fig3y(store), null);
    await store.screenerRefresh();
    assert.equal(fig3y(store), 12.5);
  });
});
