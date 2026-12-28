// covers: CR-0020 CIO-H1 E-108 U-48 W-7 W-8 the CIO pages through the store with the page's reference data (ticket W205 round 4)
// The store reads the CIO pages' reference data (the Expense Ratio file, fund managers, stock returns) from the page's
// embedded blocks (ui/store.ts pageCioRefs, data/refdata.ts readBlock). Under Node there is no page, so every other store test
// runs the CIO pages without them: no Regular-plan cost (CIO-H1) at all, which is why no deck or workbook pin moved with the
// fund-of-funds plan fix (bba2c6e2). Here the blocks are served from data/refdata as the built page embeds them, and the
// sweep-1 book goes through the real store: H1's rupees equal the cost section's Regular-over-Direct figure on the same
// holdings, and the page-2 opening prints the same rupees on the screen view-model, on slide C-45 and in the workbook sheet.

import { tickEverySlide } from '../helpers/every-slide.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { loadPageCioRefs } from '../helpers/cio-page-refs.ts';

// The page's embedded blocks, served and read into the store's memo now (ticket W218: whatever test runs first)
await loadPageCioRefs();

const { cioRunOfState, createStore } = await import('../../app/src/ui/store.ts');
const { cioPage2VM } = await import('../../app/src/views/cio-pages-vm.ts');
const { portfolioCost } = await import('../../app/src/engine/cost.ts');
const { SHEETS } = await import('../../app/src/exports/xlsx/sheet-names.ts');
const { nodeWiring } = await import('../helpers/node-wiring.ts');
const { memoryPrefs } = await import('../helpers/sample-review.ts');
const { acknowledgeAllCatalogue } = await import('../helpers/catalogue-ack.ts');
const { bookById } = await import('../parity/both-books.ts');
const { readXlsx, sheetByName, sheetTable } = await import('../helpers/xlsx-read.ts');
const { slideInventory } = await import('../helpers/slide-inventory.ts');
const { lib } = await import('../exports/pptx/sheet-deck.ts');

test('sweep-1 with the page\'s reference data: H1 equals the cost section; the page-2 opening prints it on screen and sheet, not on the one-table slide', async () => {
  const b = bookById('sweep-1');
  const wiring = nodeWiring();
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  acknowledgeAllCatalogue(store, { earlierCards: false });
  const r = cioRunOfState(store.get());
  assert.ok(r && !('why' in r));
  if (!r || 'why' in r) return;
  const sel = r.run.selection;
  const h1 = [...sel.ranked, ...sel.supporting, ...sel.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]).find((f) => f.testId === 'CIO-H1');
  assert.ok(h1, 'H1 runs with the Expense Ratio file');
  const rupees = (h1!.figures as { rupeesPerYear: number }).rupeesPerYear;
  // the cost section's values, and the Expense Ratio file's two ratios of each Regular holding H1 prices, the two FoFs among them
  const ER = refdataBlock('MF_ER_TABLE') as unknown as Record<string, { r: number; d: number }>;
  const hs = store.get().review!.holdings.filter((h) => h.inclusion.status === 'included');
  const reg = portfolioCost(hs, { plan: 'regular', distributor: null, overrides: {} }, ER as never);
  const funds = new Map(r.facts.funds.map((x) => [x.key, x]));
  const priced = [...new Set(r.facts.holdings.filter((h) => h.plan.kind === 'value' && h.plan.v === 'regular' && h.fundKey !== null
    && funds.get(h.fundKey)?.ter.regular.kind === 'value' && funds.get(h.fundKey)?.ter.direct.kind === 'value').map((h) => h.name))];
  for (const n of ['Quantum Nifty 50 ETF FOF-Reg(G)', 'Groww Gold ETF FOF-Reg(G)']) assert.ok(priced.includes(n), `${n}: priced in H1`);
  const section = priced.reduce((t, n) => {
    const a = reg.schemes.find((x) => x.name === n)!;
    assert.equal(a.er, ER[n]!.r, `${n}: priced at the plan held`);
    return t + a.cmv * 1e7 * (a.er! - ER[n]!.d);
  }, 0);
  assert.ok(Math.abs(rupees - section) <= 1, `H1 ${rupees}, cost section ${section}`);
  assert.ok(Math.abs(rupees - 1773466.9236) <= 1, 'the known answer: Rs 17,73,467 a year');
  const words = 'Regular plans, going by the scheme names, cost Rs 17.7 lakh a year more than Direct across the funds.';
  // the screen
  const vm = cioPage2VM(r)!;
  assert.ok(vm.mode === 'page' && vm.opening.includes(words), vm.mode === 'page' ? vm.opening : vm.text);
  // the slide
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.equal(out.kind, 'deck');
  const inv = await slideInventory(wiring.last.pptx!.bytes, lib.JSZip);
  // CR-0039: the slide is one table and one takeaway line; the page's opening sentence is on the screen and in the workbook
  const own = inv.slides.filter((s) => s.tables.some((t) => t.name === 'C-45 table'));
  assert.equal(own.length, 1);
  assert.ok(!own[0]!.shapes.some((o) => o.name === 'C-45 opening' || o.text.includes('Regular plans')));
  // the sheet
  await store.exportWorkbook();
  const t = sheetTable(sheetByName(readXlsx(wiring.last.xlsx!.bytes), SHEETS.cioPage2));
  assert.ok(t.some((row) => row[0] === 'Opening' && String(row[8]).includes(words)));
});

test('D255 on sweep-1: JM Overnight trails by 108, 88 and 72 bp against its own 13 bp ratio (plus 25: 38): it still lags', () => {
  const b = bookById('sweep-1');
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: b.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: b.asOn.day });
  if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: 'sweep-1-irr.xlsx', bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
  const r = cioRunOfState(store.get());
  assert.ok(r && !('why' in r));
  if (!r || 'why' in r) return;
  const jm = r.facts.funds.find((f) => /JM Overnight/.test(f.label))!;
  assert.equal(jm.ter.regular.kind === 'value' ? jm.ter.regular.v : null, 13);
  const sel = r.run.selection;
  const d1 = [...sel.ranked, ...sel.supporting, ...sel.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]).filter((f) => f.testId === 'CIO-D1');
  const row = d1.flatMap((f) => (f.figures as { laggards: Array<{ fund: string; gapsBps: Record<string, number> }> }).laggards).find((l) => l.fund === jm.key);
  assert.deepEqual(row?.gapsBps, { '1Y': 108, '3Y': 88, '5Y': 72 });
});

// W-205 round 5 (C): with the page's blocks the CIO cost tests (H1, H2, H2C) and the cash-fund reading of D1 run, which no
// store-built pin covered under Node (their inputs are the Expense Ratio file). On both parity books, every page-1 item resting
// on one of them prints the same text on the screen view-model, slide C-44 (when ticked) and the workbook sheet; the cost item
// itself agrees with the cost section (tests/unit/insights/cio-agreement.test.ts N1).
/** CR-0047 (D358): the one difference between the slide and the other two: a standing names its periods on the slide. */
const DECK_WORDS = ['the dearest funds that are not ahead of their benchmark.', 'the dearest funds that are not ahead of their benchmark over three and five years.'] as const;
const onSlide = (text: string): string => text.replace(DECK_WORDS[0], DECK_WORDS[1]);
for (const id of ['family-a', 'sweep-1'] as const) {
  test(`${id}: the items of H1, H2, H2C and D1 print alike on screen, slide and sheet`, async () => {
    const { cioPage1VM } = await import('../../app/src/views/cio-pages-vm.ts');
    const { cioShownStateOf, cioWordedRunOfState } = await import('../../app/src/ui/store.ts');
    const b = bookById(id);
    const wiring = nodeWiring();
    const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base });
    store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
    store.dispatch({ type: 'as-on', day: b.asOn.day });
    if (b.irr) { store.dispatch({ type: 'irr-picked', fileName: `${id}-irr.xlsx`, bytes: b.irr }); store.dispatch({ type: 'irr-accept' }); }
    acknowledgeAllCatalogue(store, { earlierCards: false });
    const r = cioRunOfState(store.get());
    assert.ok(r && !('why' in r));
    if (!r || 'why' in r) return;
    const fired = new Set(r.run.results.filter((x) => x.kind === 'fired').map((x) => x.testId));
    for (const t of ['CIO-H2', 'CIO-H2C']) assert.ok(fired.has(t), `${t} runs with the Expense Ratio file`);
    // CR-0041: the page as the new dashboard shows it, in the commentary's words
    const shown = cioWordedRunOfState(store.get());
    assert.ok(shown && !('why' in shown));
    if (!shown || 'why' in shown) return;
    const vm = cioPage1VM(shown, cioShownStateOf(store.get()))!;
    const items = vm.sections.flatMap((s) => s.items).filter((i) => i.testIds.some((t) => ['CIO-H1', 'CIO-H2', 'CIO-H2C', 'CIO-D1'].includes(t)));
    assert.ok(items.length > 0, 'a cost or laggard item on page 1');
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.equal(out.kind, 'deck');
    const inv = await slideInventory(wiring.last.pptx!.bytes, lib.JSZip);
    const norm = (s: string): string => s.replace(/\s+/g, ' ').trim();
    const slideText = norm(inv.slides.flatMap((s) => s.shapes.filter((o) => o.name.startsWith('C-44')).map((o) => o.text)).join(' '));
    await store.exportWorkbook();
    const t = sheetTable(sheetByName(readXlsx(wiring.last.xlsx!.bytes), SHEETS.cioPage1));
    const printed = t.filter((row) => row[1] === 'Item').map((row) => String(row[4]));
    const cost = items.filter((i) => i.inDeck && i.testIds.includes('CIO-H2C') && i.text.includes(DECK_WORDS[0]));
    assert.equal(cost.length, 1, 'the item whose words differ');
    // it differs by those words and no others: the screen's own text is not on the slide, nor is one with another figure or word
    assert.ok(!slideText.includes(norm(cost[0]!.text)));
    for (const [a, b] of [[/\d(?= bps)/, (x: string) => String((Number(x) + 1) % 10)], [/certain/, () => 'known']] as const) {
      const seeded = cost[0]!.text.replace(a, b);
      assert.notEqual(seeded, cost[0]!.text);
      assert.ok(!slideText.includes(norm(onSlide(seeded))), 'a seeded difference is found');
    }
    for (const it of items) {
      if (it.inDeck) assert.ok(slideText.includes(norm(onSlide(it.text))), `C-44: ${it.text}`);
      assert.ok(printed.includes(it.text), `sheet: ${it.text}`);
    }
  });
}
