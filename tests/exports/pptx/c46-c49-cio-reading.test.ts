// covers: CR-0020 D257 D239 D-026 D-029 AC-03 AC-20
// W-211: the slides of the four supporting CIO pages, C-46 Fund quality and risk, C-47 Cost efficiency, C-48 Debt portfolio
// and C-49 PMS and AIF (exports/pptx/components/C-46-cio-reading.ts), on the synthetic parity book sweep-1 through the store
// with the page's reference data served (as tests/integration/w205-cio-refs-store.test.ts does). Known answers:
//   - every ticked item's text is in the slide's text box word for word, numbered under "Needs attention"; an unticked item
//     is not printed; the analyst's edit prints in place of the engine's text;
//   - the tables are real tables (a:tbl) with the screen's seven columns and the view-model's cells (a dash with its reason's
//     code; the reasons once under the table); long tables continue on further slides "(n/N)", never in a smaller type;
//   - the chart is one native chart with its workbook (CR-0048; no picture part); every object inside the content area; the deck's text lint and the
//     advice guard pass; no rank or score anywhere;
//   - a page whose only line is "Nothing to report" makes no slide; the four slides sit with their sections in the deck plan.
// Synthetic books only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const REPO = path.resolve(import.meta.dirname, '..', '..', '..');
const FILES: Record<string, string> = { HYBRID_ROWS: 'data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json', RATING_MAP: 'data/owner/rating-map.json' };
const blockText = (id: string): string | null => {
  const n = id.replace(/^refdata-/, '');
  const p = path.join(REPO, FILES[n] ?? path.join('data', 'refdata', `${n}.json`));
  return fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : null;
};
(globalThis as { document?: unknown }).document = { getElementById: (id: string) => { const t = blockText(id); return t === null ? null : { textContent: t }; } };
const { readBlock } = await import('../../../app/src/data/refdata.ts');
for (const n of ['MF_ER_TABLE', 'FUND_MGR', 'FUND_MGR_META', 'STOCK_RET', 'MF_RISK', 'MF_BENCHMARKS', 'MF_PERF', 'VINTAGE'] as const) assert.ok(readBlock(n));
const { performanceSourcesFrom } = await import('../../../app/src/data/performance-sources.ts');
assert.ok(performanceSourcesFrom().BENCH);
const { cioStage2OfState, cioStateOf, createStore, deckInputsOf } = await import('../../../app/src/ui/store.ts');
const { cioStage2PageVM, s2DeckPage, slideNotes, STAGE2_IDS, S2_VISIBLE_COLUMNS } = await import('../../../app/src/views/cio-stage2-vm.ts');
const { cioEditOf } = await import('../../../app/src/views/cio-pages-vm.ts');
const { C46_IDS, renderC46 } = await import('../../../app/src/exports/pptx/components/C-46-cio-reading.ts');
const { cambria } = await import('../../../app/src/exports/pptx/measure.ts');
const { FIT } = await import('../../../app/src/exports/pptx/fit.ts');
const { lintText } = await import('../../../app/src/exports/pptx/text-lint.ts');
const { ADVICE_WORDS } = await import('../../../app/src/observations/compose.ts');
const { buildDeckManifest } = await import('../../../app/src/exports/pptx/deck-manifest.ts');
const { deckPlanOf } = await import('../../../app/src/views/deck-picker-vm.ts');
const { assertContentArea, assertLint, deckOf, MARKER } = await import('./sheet-deck.ts');
const { nodeWiring } = await import('../../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../../helpers/sample-review.ts');
const { acknowledgeAllCatalogue } = await import('../../helpers/catalogue-ack.ts');
const { bookById } = await import('../../parity/both-books.ts');

const clean = (t: string): boolean => lintText([{ text: t, context: 'text' }]).length === 0;
const OPTS = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Nov 2026' };
const NO_RANK = /\brank|\bscore/i;

function storeOf(id: string) {
  const b = bookById(id as never);
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  return store;
}
const store = storeOf('sweep-1');
const b = cioStage2OfState(store.get());
assert.ok(b && !('why' in b));
const bundle = b as Exclude<typeof b, null | undefined | { why: string }>;

describe('C-46, C-48 and C-49 on sweep-1', () => {
  // CR-0055: Cost Efficiency (C-47) is one slide of its own: c47-cost-efficiency.test.ts and w281-cost-one-slide.test.ts
  test('the layout of the tables no longer draws Cost Efficiency', async () => {
    const page = s2DeckPage(cioStage2PageVM(bundle, 'cost', cioStateOf(store.get())), clean)!;
    await assert.rejects(deckOf((p) => renderC46(p, 'C-47', page, OPTS)), /one slide of its own/);
  });
  for (const pid of STAGE2_IDS.filter((x) => x !== 'cost')) {
    test(`${C46_IDS[pid]} ${pid}: the ticked text word for word, real tables of the screen's columns, a native chart, no picture`, async () => {
      const vm = cioStage2PageVM(bundle, pid, cioStateOf(store.get()));
      const page = s2DeckPage(vm, clean);
      if (!page) { assert.ok(vm.nothingOnly); return; }
      const id = C46_IDS[pid];
      const { inv, result } = await deckOf((p) => renderC46(p, id, page, OPTS));
      assert.equal(inv.slides.length, result.pages);
      const text = inv.slides[0]!.shapes.find((o) => o.name === `${id} text`)?.text ?? '';
      page.sections.forEach((s) => s.items.forEach((it, i) => assert.ok(text.includes(s.kind === 'attention' ? `${i + 1}. ${it.text}` : it.text), `${s.kind} ${i + 1}`)));
      // CR-0043: on the debt and the PMS and AIF page a share of one decimal prints two; it is the screen's figure still
      const screen = (t: string, own: string): boolean => t === own || (/^-?[\d,]+\.\d%$/.test(own) && /^-?[\d,]+\.\d\d%$/.test(t) && Math.abs(parseFloat(t.replace(/,/g, '')) - parseFloat(own.replace(/,/g, ''))) <= 0.0501);
      page.tables.forEach((t, i) => t.rows.forEach((r, j) => r.cells.forEach((c, k) => { const own = vm.tables[i]!.rows[j]!.cells[k]!.text; assert.ok(pid === 'debt' || pid === 'alternates' ? screen(c.text, own) : c.text === own, `${c.text} for ${own}`); })));
      for (const t of page.tables) {
        const got = inv.slides.flatMap((s) => s.tables.filter((x) => x.name === `${id} ${t.id} table`));
        assert.ok(got.length > 0, `${t.id} drawn`);
        for (const g of got) assert.equal(g.rows[0]!.cells.length, t.visible, 'the screen\'s columns');
        assert.ok(t.visible <= S2_VISIBLE_COLUMNS);
        const body = got.flatMap((g) => g.rows.slice(1).map((r) => r.cells.map((c) => c.text)));
        assert.deepEqual(body, t.rows.map((r) => r.cells.slice(0, t.visible).map((c) => (c.code ? 'NA*' : c.text))), `${t.id}: every row, in order`);
        // CR-0086: the reasons of the cells the slide shows, and no other
        const own = slideNotes(t);
        if (own.length > 0) assert.ok(inv.slides.some((s) => s.shapes.some((o) => o.name === `${id} ${t.id} reasons` && own.every((x) => o.text.includes(x.text)))), 'the reasons once under the table');
      }
      if (vm.charts.length > 0) assert.ok(inv.slides[0]!.charts.some((c) => c.name === `${id} chart` && c.embedding !== null) && inv.slides[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text.includes(vm.charts[0]!.source.split(' Data as on ')[0]!), 'CR-0041: the chart\'s source is in the footnote');
      for (const s of inv.slides) {
        assertContentArea(s); assertLint(s); assert.doesNotMatch(s.xml, /<p:pic\b/);
        for (const o of s.shapes.filter((x) => x.name === `${id} text`)) for (const r of o.runs) assert.ok(r.size === null || (r.size >= FIT.text.min && r.size <= 14));
        const all = [...s.shapes.filter((o) => o.hasText).map((o) => o.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), s.notes];
        for (const x of all) { assert.doesNotMatch(x, ADVICE_WORDS, x.slice(0, 80)); assert.doesNotMatch(x, NO_RANK, x.slice(0, 80)); }
      }
      if (result.pages > 1) assert.match(inv.slides[1]!.shapes.find((o) => o.name === 'chrome title')!.text, /\(2\/\d+\)$/);
    });
  }
  test('an edit prints in place of the engine\'s text; an unticked item is not printed', async () => {
    const s = store.get();
    const vm = cioStage2PageVM(bundle, 'alternates', cioStateOf(s));
    const it = vm.sections.flatMap((x) => x.items)[0]!;
    store.dispatch({ type: 'cio-edit', ...cioEditOf(it, vm.scopeKey, 'The analyst words this reading herself.') });
    let page = s2DeckPage(cioStage2PageVM(bundle, 'alternates', cioStateOf(store.get())), clean)!;
    let d = await deckOf((p) => renderC46(p, 'C-49', page, OPTS));
    const t1 = d.inv.slides[0]!.shapes.find((o) => o.name === 'C-49 text')!.text;
    assert.ok(t1.includes('The analyst words this reading herself.') && !t1.includes(it.generated));
    store.dispatch({ type: 'cio-tick', key: it.key, on: false });
    page = s2DeckPage(cioStage2PageVM(bundle, 'alternates', cioStateOf(store.get())), clean)!;
    d = await deckOf((p) => renderC46(p, 'C-49', page, OPTS));
    assert.ok(!(d.inv.slides[0]!.shapes.find((o) => o.name === 'C-49 text')?.text ?? '').includes('The analyst words this reading herself.'));
    store.dispatch({ type: 'cio-tick', key: it.key, on: true });
    store.dispatch({ type: 'cio-revert', key: it.key });
  });
  test('the deck plan: each slide with its section; a page with nothing to say is absent with its reason', () => {
    acknowledgeAllCatalogue(store, { earlierCards: false });
    const inp = deckInputsOf(store.get(), 'compute')!;
    const plan = deckPlanOf(inp);
    const ids = plan.manifest.sections.flatMap((s) => s.slides.map((x) => ({ id: x.id, sec: s.id, included: x.dataPresent })));
    const at = (id: string) => ids.find((x) => x.id === id)!;
    assert.equal(at('C-46'), undefined, 'CR-0052: Fund Quality and Risk is in no deck');
    assert.equal(at('C-49').sec, 'holdings-performance');
    assert.equal(at('C-48').sec, 'holdings-performance'); assert.equal(at('C-47').sec, 'annexure');
    for (const pid of STAGE2_IDS.filter((x) => x !== 'quality')) {
      const vm = cioStage2PageVM(bundle, pid, cioStateOf(store.get()));
      assert.equal(at(C46_IDS[pid]).included, !vm.nothingOnly, pid);
    }
    const order = ids.map((x) => x.id);
    assert.ok(order.indexOf('C-16:current') < order.indexOf('C-48') && order.indexOf('C-17:current') < order.indexOf('C-49') && order.indexOf('C-25') < order.indexOf('C-47'));
    assert.ok(buildDeckManifest({ mode: 'RB', data: {} }).sections.some((s) => s.slides.some((x) => x.id === 'C-49')), 'in both review modes');
  });
});
