// covers: CR-0020 D239 KI-001 CIO-B7 CIO-E3 insights stage 3 page texts
// W-232: the four stage-3 CIO pages through the real store on the synthetic parity book sweep-1, with the page's reference
// data served. Known answers:
//   - an edit, an untick and "Show evidence" go through the store's own actions, keyed per page and scope; a scope switch
//     gives that scope's pages and keeps the edit for its own; a new base file clears them (nothing carries from one family
//     to the next);
//   - the deck plan: C-50 to C-53 sit with their sections; with no stage-3 finding and nothing ticked each is absent with
//     its reason; a ticked discussion point brings C-52 into the plan, its untick takes it out again;
//   - the full deck with one point ticked carries the point on C-52 by its number, and its row only in the points table;
//   - the workbook carries the four sheets after the four supporting page sheets, the Read Me row and the Audit Log line;
//   - each block sits where the ticket puts it (sections 3, 4, 5 and 9).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..');
const FILES: Record<string, string> = { HYBRID_ROWS: 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json', RATING_MAP: 'data/owner/rating-map.json' };
const blockText = (id: string): string | null => {
  const n = id.replace(/^refdata-/, '');
  const p = path.join(REPO, FILES[n] ?? path.join('data', 'refdata', `${n}.json`));
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};
(globalThis as { document?: unknown }).document = { getElementById: (id: string) => { const t = blockText(id); return t === null ? null : { textContent: t }; } };
const { readBlock } = await import('../../app/src/data/refdata.ts');
for (const n of ['MF_ER_TABLE', 'FUND_MGR', 'FUND_MGR_META', 'STOCK_RET', 'MF_RISK', 'MF_BENCHMARKS', 'MF_PERF', 'VINTAGE'] as const) assert.ok(readBlock(n));
const { performanceSourcesFrom } = await import('../../app/src/data/performance-sources.ts');
assert.ok(performanceSourcesFrom().BENCH);
const { cioStage3OfState, cioStateOf, createStore, deckInputsOf } = await import('../../app/src/ui/store.ts');
const { deckWords } = await import('../../app/src/commentary/observations.ts');
const { cioStage3PageVM, STAGE3_IDS } = await import('../../app/src/views/cio-stage3-vm.ts');
const { cioEditOf } = await import('../../app/src/views/cio-pages-vm.ts');
const { deckPlanOf, R_S2_UNTICKED } = await import('../../app/src/views/deck-picker-vm.ts');
const { C50_IDS } = await import('../../app/src/exports/pptx/components/C-50-cio-stage3.ts');
const { S3_SHEET } = await import('../../app/src/exports/xlsx/sheets/cio-stage3.ts');
const { S2_SHEET } = await import('../../app/src/exports/xlsx/sheets/cio-stage2.ts');
const { SHEETS } = await import('../../app/src/exports/xlsx/sheet-names.ts');
const { nodeWiring } = await import('../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../helpers/sample-review.ts');
const { acknowledgeAllCatalogue } = await import('../helpers/catalogue-ack.ts');
const { readXlsx, sheetByName, sheetTable } = await import('../helpers/xlsx-read.ts');
const { slideInventory } = await import('../helpers/slide-inventory.ts');
const { loadPptxGenJS } = await import('../helpers/pptxgenjs.ts');
const { bookById } = await import('../parity/both-books.ts');

type Bundle = import('../../app/src/views/cio-stage3-vm.ts').CioStage3;
const wiring = nodeWiring();
function storeOf(id: string) {
  const b = bookById(id as never);
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store;
}
const bundle = (s: ReturnType<ReturnType<typeof storeOf>['get']>): Bundle => { const r = cioStage3OfState(s); assert.ok(r && !('why' in r), JSON.stringify(r)); return r as Bundle; };

describe('sweep-1: the stage-3 pages through the store', () => {
  const store = storeOf('sweep-1');
  const client = store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!;
  test('edits, ticks and evidence; a scope switch keeps them for their own scope; a new family clears them', () => {
    const vm = cioStage3PageVM(bundle(store.get()), 'liquidity', cioStateOf(store.get()));
    const it = vm.sections.flatMap((q) => q.items)[0]!;
    store.dispatch({ type: 'cio-edit', ...cioEditOf(it, vm.scopeKey, 'The analyst words this line herself.') });
    store.dispatch({ type: 'cio-tick', key: it.key, on: true });
    const pts = cioStage3PageVM(bundle(store.get()), 'points', cioStateOf(store.get()));
    const p0 = pts.points[0]!;
    store.dispatch({ type: 'cio-evidence', key: p0.key, open: true });
    const vm2 = cioStage3PageVM(bundle(store.get()), 'liquidity', cioStateOf(store.get()));
    const it2 = vm2.sections.flatMap((q) => q.items).find((i) => i.key === it.key)!;
    assert.equal(it2.text, 'The analyst words this line herself.');
    assert.equal(it2.generated, it.generated);
    assert.equal(it2.inDeck, true);
    assert.equal(cioStateOf(store.get()).evidence?.[p0.key], true);
    assert.ok(p0.hasEvidence && p0.evidence.basis.startsWith('Basis: '), 'a point rests on its findings');
    // another scope: its own pages and keys; back again: the edit is there
    store.dispatch({ type: 'scope-picked', key: client.basis.key });
    const vm3 = cioStage3PageVM(bundle(store.get()), 'liquidity', cioStateOf(store.get()));
    assert.equal(vm3.scopeKey, client.basis.key);
    assert.ok(!vm3.sections.flatMap((q) => q.items).some((i) => i.text === 'The analyst words this line herself.'));
    assert.ok(!cioStage3PageVM(bundle(store.get()), 'points', cioStateOf(store.get())).points.some((x) => x.key === p0.key), 'a point key is its scope\'s');
    store.dispatch({ type: 'scope-picked', key: 'family' });
    assert.ok(cioStage3PageVM(bundle(store.get()), 'liquidity', cioStateOf(store.get())).sections.flatMap((q) => q.items).some((i) => i.text === 'The analyst words this line herself.'));
    store.dispatch({ type: 'cio-revert', key: it.key });
    store.dispatch({ type: 'cio-tick', key: it.key, on: false });
    // a new base file: nothing carries
    store.dispatch({ type: 'cio-edit', ...cioEditOf(it, vm.scopeKey, 'Kept for this family only.') });
    store.dispatch({ type: 'file-picked', fileName: 'next.xlsx', bytes: bookById('family-a' as never).base });
    store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
    assert.deepEqual(cioStateOf(store.get()).edits, {});
    assert.deepEqual(cioStateOf(store.get()).ticks, {});
  });
});

describe('sweep-1: the deck and the workbook', () => {
  test('the plan: each slide with its section; absent while unticked; a ticked point brings C-52 in, its untick takes it out', async () => {
    const store = storeOf('sweep-1');
    acknowledgeAllCatalogue(store, { earlierCards: false });
    const at = (inp: NonNullable<ReturnType<typeof deckInputsOf>>) => {
      const plan = deckPlanOf(inp);
      return plan.manifest.sections.flatMap((s) => s.slides.map((x) => ({ id: x.id, sec: s.id, included: x.dataPresent, reason: (x as { reason?: string }).reason ?? null })));
    };
    let ids = at(deckInputsOf(store.get(), 'compute')!);
    const of = (id: string) => ids.find((x) => x.id === id)!;
    assert.equal(of('C-52').sec, 'portfolio-overview'); assert.equal(of('C-50').sec, 'holdings-performance'); // CR-0035
    assert.equal(of('C-51').sec, 'holdings-performance'); assert.equal(of('C-53').sec, 'annexure');
    const order = ids.map((x) => x.id);
    assert.ok(order.indexOf('C-44') < order.indexOf('C-52') && order.indexOf('C-52') < order.indexOf('C-13'), 'C-52 after Portfolio Observations');
    assert.ok(order.indexOf('C-15:current') < order.indexOf('C-50') && order.indexOf('C-50') < order.indexOf('C-16:current'), 'C-50 after Equity analytics');
    assert.ok(order.indexOf('C-21') < order.indexOf('C-51') && order.indexOf('C-51') < order.indexOf('C-15:current'), 'C-51 after Holdings');
    assert.equal(order.filter((x) => x.startsWith('C-')).slice(-3)[0], 'C-53', 'C-53 last of the annexure, before the closing slides');
    for (const pid of STAGE3_IDS) { assert.equal(of(C50_IDS[pid]).included, false, `${pid}: no stage-3 finding on sweep-1, nothing ticked`); assert.equal(of(C50_IDS[pid]).reason, R_S2_UNTICKED); }
    // one point ticked
    const pts = cioStage3PageVM(bundle(store.get()), 'points', cioStateOf(store.get()));
    const p = pts.points.find((x) => x.n === 2)!;
    store.dispatch({ type: 'cio-tick', key: p.key, on: true });
    ids = at(deckInputsOf(store.get(), 'compute')!);
    assert.equal(ids.find((x) => x.id === 'C-52')!.included, true);
    await store.exportFrameDeck({ kind: 'full' } as never);
    const lib = loadPptxGenJS();
    const inv = await slideInventory(wiring.last.pptx!.bytes, lib.JSZip);
    const c52 = inv.slides.filter((s) => s.shapes.some((o) => o.name === 'C-52 text'));
    assert.equal(c52.length >= 1, true, 'C-52 drawn');
    const text = c52[0]!.shapes.find((o) => o.name === 'C-52 text')!.text;
    assert.ok(text.includes(`2. ${deckWords(p.text)}`), 'the point by its number');
    const rows = c52.flatMap((s) => s.tables.filter((t) => t.name === 'C-52 points.list table').flatMap((t) => t.rows.slice(1)));
    assert.deepEqual(rows.map((r) => r.cells[0]!.text), [String(p.rank)], 'its row only');
    store.dispatch({ type: 'cio-tick', key: p.key, on: false });
    ids = at(deckInputsOf(store.get(), 'compute')!);
    assert.equal(ids.find((x) => x.id === 'C-52')!.included, false);
    const absent = deckPlanOf(deckInputsOf(store.get(), 'compute')!).manifest.sections.flatMap((s) => s.slides).find((x) => x.id === 'C-52')!;
    assert.equal(absent.reason, R_S2_UNTICKED, 'its reason');
  });
  test('the workbook: the four sheets after the supporting page sheets, the items as printed, the Read Me row, the Audit Log line', async () => {
    const store = storeOf('sweep-1');
    await store.exportWorkbook();
    const wb = readXlsx(wiring.last.xlsx!.bytes);
    const names = wb.sheets.map((x) => x.name);
    const at = names.indexOf(S2_SHEET.alternates);
    assert.deepEqual(names.slice(at + 1, at + 5), STAGE3_IDS.map((p) => S3_SHEET[p]));
    const b = bundle(store.get());
    for (const pid of STAGE3_IDS) {
      const vm = cioStage3PageVM(b, pid, cioStateOf(store.get()));
      const t = sheetTable(sheetByName(wb, S3_SHEET[pid]));
      assert.deepEqual(t.filter((r) => r[0] === 'Item').map((r) => r[3]), [...vm.sections.flatMap((s) => s.items.map((i) => i.text)), ...vm.points.map((i) => i.text)], pid);
      for (const r of t) for (const c of r) if (typeof c === 'string') assert.doesNotMatch(c, /\brank|\bscore/i);
    }
    const audit = sheetTable(sheetByName(wb, SHEETS.audit));
    assert.ok(audit.some((r) => r.includes('cio-stage3') && r.some((c) => typeof c === 'string' && /^CIO stage 3 pages written: Economic look-through \d+ items/.test(c))));
    assert.ok(sheetTable(wb.sheets[0]!).some((r) => r.includes('CIO stage 3 pages sheets')));
  });
});

describe('the blocks in their sections', () => {
  test('section 3 after Portfolio Observations, section 4 with the equity look-through, section 5 after the holdings, section 9 last', () => {
    const src = (f: string): string => fs.readFileSync(path.join(REPO, 'app', 'src', 'ui', 'sections', f), 'utf8');
    const between = (f: string, a: string, x: string, b: string): void => { const t = src(f); assert.ok(t.indexOf(a) >= 0 && t.indexOf(a) < t.indexOf(x) && t.indexOf(x) < t.indexOf(b), `${f}: ${x} between ${a} and ${b}`); };
    between('s3-observations.tsx', '<CioPage1', 'page="points"', '<details class="cio-earlier"');
    between('s4-analytics.tsx', '<EquityLookthrough', 'page="lookthrough"', 'page="debt"');
    between('s5-holdings.tsx', 'vm.clients.map', 'page="liquidity"', '<S5Performance');
    between('s9-annexure.tsx', '<CostBlock vm={vm}', 'page="methodology"', 'export type CostHandlers');
  });
});
