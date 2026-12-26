// covers: CR-0020 D239 D-026 D-029 AC-03 AC-20
// CR-0020 (W-202): the slides of the two CIO pages, C-44 Portfolio Observations and C-45 how many funds do the same job.
// Known answers, over the eight fixture books (the engine's own runner) and the synthetic sweep-1 book through the store:
//   - C-44: every ticked item's text is in a text box of its part, word for word, numbered under "Needs attention"; the
//     parts unticked by default ("To confirm", "Nothing to report") are not printed until ticked; no picture part; every
//     object inside the content area; the deck's text lint and the repository's advice guard (observations/compose.ts
//     ADVICE_WORDS) pass on both slides of all eight books;
//   - paging: a page that does not fit (every part ticked and a long analyst edit) continues on further slides, never in a
//     smaller type, and at most six "Needs attention" items a slide;
//   - C-45: the funds, categories, pairs and companies are real tables (a:tbl) with the view-model's cells; the opening is
//     the engine's paragraph; the heat map is C-17's native table on its own slide, or a pointer line when the deck's
//     Overlap Matrix slide already draws every fund;
//   - no rank: with a pack-like rank in every fund's facts, no slide, table or note holds the rank figures;
//   - the deck: both slides in the Review Only and the With Rebalancing plans, in the full deck and in their sections'
//     downloads; the earlier cards (C-13, C-14) only when ticked.
// Synthetic books only.

import { plainReading } from '../../../app/src/exports/pptx/deck-notes.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { case1, case2, case3, case4, case5, case6, case7, case8 } from '../../fixtures/insight-books.ts';
import { bookFacts } from '../../helpers/insight-books-run.ts';
import { runInsights } from '../../../app/src/insights/index.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { cioDeckPage1, type CioRun, cioPage1VM, cioPage2VM, type CioState, NO_CIO } from '../../../app/src/views/cio-pages-vm.ts';
import { C44_PER_SLIDE, renderC44 } from '../../../app/src/exports/pptx/components/C-44-portfolio-observations.ts';
import { C45_MATRIX_TITLE, c45MatrixLine, C45_ON_C17, deckHybridLine, renderC45 } from '../../../app/src/exports/pptx/components/C-45-funds-same-job.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { lintText } from '../../../app/src/exports/pptx/text-lint.ts';
import { ADVICE_WORDS } from '../../../app/src/observations/compose.ts';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildOverlapVM } from '../../../app/src/views/overlap.ts';
import type { OverlapVM } from '../../../app/src/views/overlap-vm.ts';
import { selectOverlap } from '../../../app/src/engine/overlap.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';
import { cioRunOfState, cioStateOf, createStore, deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { deckPlanOf } from '../../../app/src/views/deck-picker-vm.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { bookById } from '../../parity/both-books.ts';

/** The run of a CioRun that has one (the test fails on a reason). */
function ran(r: CioRun | null | undefined): Extract<CioRun, { run: unknown }> {
  assert.ok(r && !('why' in r), `no run: ${JSON.stringify(r && 'why' in r ? r.why : r)}`);
  return r as Extract<CioRun, { run: unknown }>;
}

const CASES = [case1, case2, case3, case4, case5, case6, case7, case8].map((c) => c());
const runs = new Map<string, { run: ReturnType<typeof runInsights>; facts: PortfolioFacts }>();
const book = (id: string) => {
  let r = runs.get(id);
  if (!r) { const c = CASES.find((x) => x.id === id)!; const facts = bookFacts(c.id, c.book, (c as { bonds?: unknown[][] }).bonds); r = { run: runInsights(facts), facts }; runs.set(id, r); }
  return r;
};
const clean = (t: string): boolean => lintText([{ text: t, context: 'text' }]).length === 0;
const OPTS = { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Nov 2026' };
/** Every item of page 1 ticked. */
function allTicked(r: { run: ReturnType<typeof runInsights>; facts: PortfolioFacts }): CioState {
  const vm = cioPage1VM(r)!;
  return { ...NO_CIO, ticks: Object.fromEntries(vm.sections.flatMap((s) => s.items.map((i) => [i.key, true]))) };
}
const textsOf = (inv: Awaited<ReturnType<typeof deckOf>>['inv']): string[] => inv.slides.flatMap((s) => [
  ...s.shapes.filter((o) => o.hasText).map((o) => o.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), s.notes,
]);

describe('C-44 Portfolio Observations', () => {
  for (const c of CASES) {
    test(`${c.id}: the ticked items word for word in text boxes; no picture; lint and the advice guard pass`, async () => {
      const r = book(c.id);
      const vm = cioPage1VM(r)!;
      const page = cioDeckPage1(vm, clean);
      assert.ok(!page.sections.some((s) => s.kind === 'confirm' || s.kind === 'nothing'), 'unticked by default');
      const { inv, bytes, result } = await deckOf((p) => renderC44(p, page, OPTS));
      assert.equal(inv.slides.length, result.pages);
      const boxes = inv.slides.flatMap((s) => s.shapes.filter((o) => / text$/.test(o.name) && o.name.startsWith('C-44')).map((o) => o.text)).join('\n');
      page.sections.forEach((s) => s.items.forEach((it, i) => {
        const expect = s.kind === 'attention' ? `${i + 1}. ${it.text}` : it.text;
        assert.ok(boxes.includes(expect.replace(/&/g, '&')), `${c.id} ${s.kind} ${i + 1} printed whole`);
      }));
      for (const s of inv.slides) { assertContentArea(s); assertLint(s); assert.doesNotMatch(s.xml, /<p:pic\b/); }
      for (const t of textsOf(inv)) assert.doesNotMatch(t, ADVICE_WORDS, `${c.id}: "${t.slice(0, 80)}"`);
      assert.ok(bytes.length > 0);
      // every part ticked: "To confirm" and "Nothing to report" print too, and the advice guard still passes
      const all = cioDeckPage1(cioPage1VM(r, allTicked(r))!, clean);
      const d2 = await deckOf((p) => renderC44(p, all, OPTS));
      for (const s of d2.inv.slides) { assertContentArea(s); assertLint(s); }
      for (const t of textsOf(d2.inv)) assert.doesNotMatch(t, ADVICE_WORDS);
      assert.equal(all.sections.length, vm.sections.length);
    });
  }

  test('paging: a long page continues on further slides at the same size, at most six attention items a slide', async () => {
    const r = book('case-1');
    const st = allTicked(r);
    const vm0 = cioPage1VM(r, st)!;
    const first = vm0.sections.find((s) => s.kind === 'attention')!.items[0]!;
    const long = Array.from({ length: 160 }, (_x, i) => `The analyst notes point ${i + 1} on this matter in plain words.`).join(' ');
    const edited: CioState = { ...st, edits: { [first.key]: { key: first.key, scopeKey: vm0.scopeKey, ruleId: first.testIds.join(', '), fingerprint: first.fingerprint, textGenerated: first.generated, text: long, editedAt: '2026-12-18T10:00:00.000Z' } } };
    const page = cioDeckPage1(cioPage1VM(r, edited)!, clean);
    assert.equal(page.sections.find((s) => s.kind === 'attention')!.items[0]!.text, long);
    const { inv, result } = await deckOf((p) => renderC44(p, page, OPTS));
    assert.ok(result.pages >= 2, `${result.pages} slides`);
    for (const s of inv.slides) {
      assertContentArea(s);
      const sizes = s.shapes.filter((o) => o.name.startsWith('C-44') && / text$/.test(o.name)).flatMap((o) => o.runs.map((x) => x.size));
      for (const z of sizes) assert.ok(z === null || z === typeSize('body'), `size ${z}`);
    }
    for (const pg of result.printed) assert.ok(pg.filter((e) => e.kind === 'attention').length <= C44_PER_SLIDE.attention! + 1);
    assert.match(inv.slides[1]!.shapes.find((o) => o.name === 'chrome title')!.text, /\(2\/\d+\)$/);
    // the long edit is printed whole across its pieces
    const printed = result.printed.flat().filter((e) => e.kind === 'attention').map((e) => e.text).join(' ');
    assert.ok(printed.includes(long.slice(0, 200)) && printed.includes(long.slice(-60)));
  });
});

describe('C-45 how many funds do the same job', () => {
  for (const id of ['case-1', 'case-2', 'case-7']) {
    test(`${id}: the opening, real tables with the view-model's cells, lint and the advice guard`, async () => {
      const r = book(id);
      const vm = cioPage2VM(r)!;
      assert.equal(vm.mode, 'page');
      if (vm.mode !== 'page') return;
      const { inv, result } = await deckOf((p) => renderC45(p, vm, OPTS, null, C45_ON_C17));
      assert.equal(result.matrixPages, 0);
      const opening = inv.slides[0]!.shapes.find((o) => o.name === 'C-45 opening')!;
      assert.equal(opening.text, plainReading(vm.opening));
      for (const t of textsOf(inv)) assert.doesNotMatch(t, /Consistent outperformer|Persistent underperformer|Overlapping exposure|sub-?scale/i);
      const tables = inv.slides.flatMap((s) => s.tables);
      const funds = tables.filter((t) => t.name === 'C-45 funds table').flatMap((t) => t.rows.slice(1).map((row) => row.cells.map((c) => c.text)));
      assert.deepEqual(funds, vm.funds.map((f) => [f.label, f.category, f.value, f.share, plainReading(f.reading)]), 'CR-0038: the readings in the deck\'s plain words');
      const pairs = tables.filter((t) => t.name === 'C-45 pairs table').flatMap((t) => t.rows.slice(1).map((row) => row.cells[2]!.text));
      assert.deepEqual(pairs, vm.pairs.slice(0, 6).map((p) => p.overlap));
      assert.ok(tables.some((t) => t.name === 'C-45 categories table') && tables.some((t) => t.name === 'C-45 companies table'));
      assert.ok(inv.slides.some((s) => s.shapes.some((o) => o.name === 'C-45 lines' && o.text.includes(C45_ON_C17))));
      for (const s of inv.slides) { assertContentArea(s); assertLint(s); assert.doesNotMatch(s.xml, /<p:pic\b/); }
      for (const t of textsOf(inv)) assert.doesNotMatch(t, ADVICE_WORDS);
    });
  }

  test('the eight books: the advice guard and the lint on every C-45 the engine gives', async () => {
    for (const c of CASES) {
      const vm = cioPage2VM(book(c.id))!;
      if (vm.mode !== 'page') { assert.doesNotMatch(vm.text, ADVICE_WORDS); continue; }
      const { inv } = await deckOf((p) => renderC45(p, vm, OPTS));
      for (const s of inv.slides) { assertContentArea(s); assertLint(s); }
      for (const t of textsOf(inv)) assert.doesNotMatch(t, ADVICE_WORDS, c.id);
    }
  });

  test('the hybrid funds left out: the deck does not say its matrix shows them (V-230 M2)', async () => {
    const one = 'The pair. Pairs with Made Up Hybrid, the one hybrid fund that the overlap matrix holds, are left out here, as on page 1; the matrix shows them.';
    assert.equal(deckHybridLine(one), 'The pair. Only pairs of equity funds are counted: pairs with Made Up Hybrid, a hybrid fund, are left out.');
    const three = 'Pairs with any of the three hybrid funds that the overlap matrix holds are left out here, as on page 1; the matrix shows them.';
    assert.equal(deckHybridLine(three), 'Only pairs of equity funds are counted: pairs with any of the three hybrid funds are left out.');
    // On the slide; the engine's own sentence is read on the rebalancing deck of tests/acceptance/deck-client-ready.test.ts.
    const v = cioPage2VM(book('case-1'))!;
    assert.ok(v.mode === 'page');
    const all = textsOf((await deckOf((p) => renderC45(p, { ...v, lines: [{ ...v.lines[0]!, text: one }] }, OPTS))).inv).join(' ');
    assert.doesNotMatch(all, /matrix shows them|as on page 1/);
    assert.ok(all.includes('Only pairs of equity funds are counted: pairs with Made Up Hybrid, a hybrid fund, are left out.'));
  });

  test('the line on the Overlap Matrix slide says what that slide shows (V-230 M3)', () => {
    const page = cioPage2VM(book('case-1'))!;
    assert.ok(page.mode === 'page' && page.heatFunds.length >= 2);
    const equity = (n: number, value: (i: number) => number, pct: (r: number, c: number) => number, hybrids: number[] = []): OverlapVM => {
      const val = (v: number, unit: string) => ({ value: { kind: 'value', v, unit, prov: { sources: [], method: 'test' } } });
      return { hybridFundIndexes: hybrids, funds: Array.from({ length: n }, (_x, i) => ({ index: i, label: `Made Up Fund ${i}`, cmv: val(value(i), 'crore') })), matrix: { fundIndexes: Array.from({ length: n }, (_x, i) => i), cells: Array.from({ length: n }, (_x, r) => Array.from({ length: n }, (_y, c) => ({ figure: val(pct(r, c), 'pct') }))) } } as unknown as OverlapVM;
    };
    const line = (m: OverlapVM, p = page): string | null => c45MatrixLine(m, p, cambria);
    const same = { ...page, heatFunds: page.funds.map((f) => f.key) };
    assert.equal(line(equity(22, (i) => i, () => 10), same), C45_ON_C17);
    assert.equal(line(equity(22, (i) => i, () => 10), { ...same, heatFunds: same.heatFunds.slice(1) }), 'The overlap of every pair of these funds with a holdings list is on the Overlap Matrix slide.');
    // 23 equity funds: one slide holds 22
    assert.equal(line(equity(23, (i) => i, (r, c) => (r + c === 43 ? 60 : 10)), same), 'The Overlap Matrix slide shows 22 funds, the largest by value.');
    assert.equal(line(equity(23, (i) => i, (r, c) => (r + c === 1 ? 60 : 10)), same), 'The Overlap Matrix slide shows 22 funds, the largest by value and the pair with the highest overlap.');
    // 23 funds, one of them hybrid: the 22 equity funds are all there
    assert.equal(line(equity(23, (i) => i, () => 10, [4]), same), C45_ON_C17);
    assert.equal(line(equity(3, (i) => i, () => 10, [0, 1]), same), null, 'fewer than two equity funds');
  });

  test('no rank: a pack-like rank in every fund\'s facts is in no slide, table or note', async () => {
    const r0 = book('case-1');
    const funds = r0.facts.funds.map((f, i) => ({ ...f, reading: { ...f.reading, rank: { kind: 'value' as const, v: { rank: 7100 + i, of: 9137 }, unit: 'count' as const, prov: { sources: ['screener-pack'], method: 'test' } } } }));
    const facts = { ...r0.facts, funds };
    const r = { run: runInsights(facts), facts };
    const p1 = await deckOf((p) => renderC44(p, cioDeckPage1(cioPage1VM(r, allTicked(r))!, clean), OPTS));
    const vm2 = cioPage2VM(r)!;
    const p2 = vm2.mode === 'page' ? await deckOf((p) => renderC45(p, vm2, OPTS)) : null;
    for (const d of [p1, p2]) {
      if (!d) continue;
      for (const s of d.inv.slides) assert.doesNotMatch(`${s.xml} ${s.notes}`, /9,?137|71[0-3]\d/);
    }
  });
});

describe('C-44 and C-45 in the decks of the screen (sweep-1, synthetic)', () => {
  const storeOf = (): Store => {
    const b = bookById('sweep-1');
    const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'sweep-1.xlsx', bytes: b.base });
    store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
    store.dispatch({ type: 'as-on', day: b.asOn.day });
    acknowledgeAllCatalogue(store, { earlierCards: false });
    return store;
  };

  test('both deck types list them; the earlier cards only when ticked; the run is made on first opening', () => {
    const data = { 'C-44': { present: true }, 'C-45': { present: true } } as const;
    for (const mode of ['RO', 'RB'] as const) {
      const ids = buildDeckManifest({ mode, data }).slides.map((s) => s.id);
      assert.ok(ids.indexOf('C-44') >= 0 && ids.indexOf('C-44') < ids.indexOf('C-13'), `${mode}: C-44 before the earlier cards`);
      assert.equal(ids.indexOf('C-45'), ids.indexOf('C-12') + 1, `${mode}: C-45 in Portfolio Update, after the allocations (CR-0035)`);
    }
    const store = storeOf();
    const peek = deckPlanOf(deckInputsOf(store.get())!).manifest.slides;
    if (cioRunOfState(store.get(), undefined, true) == null) assert.match(peek.find((s) => s.id === 'C-44')!.reason ?? '', /first opened/);
    const plan = deckPlanOf(deckInputsOf(store.get(), 'compute')!).manifest.slides;
    assert.equal(plan.find((s) => s.id === 'C-44')!.dataPresent, true);
    assert.equal(plan.find((s) => s.id === 'C-13')!.dataPresent, false);
    assert.match(plan.find((s) => s.id === 'C-13')!.reason ?? '', /only when ticked/);
    store.dispatch({ type: 'cio-earlier-deck', on: true });
    const ticked = deckPlanOf(deckInputsOf(store.get(), 'compute')!).manifest.slides;
    assert.equal(ticked.find((s) => s.id === 'C-13')!.dataPresent, true);
    assert.deepEqual(cioStateOf(store.get()).ticks, {});
  });

  test('the full deck and the section downloads hold C-44 and C-45; an edit and an untick are what the deck prints', async () => {
    const store = storeOf();
    const s = store.get();
    const r = ran(cioRunOfState(s));
    assert.ok(r && !('why' in r));
    const vm = cioPage1VM(r, cioStateOf(s))!;
    const items = vm.sections.find((x) => x.kind === 'attention')!.items;
    store.dispatch({ type: 'cio-edit', key: items[0]!.key, scopeKey: vm.scopeKey, ruleId: items[0]!.testIds.join(', '), fingerprint: items[0]!.fingerprint, textGenerated: items[0]!.generated, text: 'The analyst words the first matter in her own sentence.' });
    store.dispatch({ type: 'cio-tick', key: items[1]!.key, on: false });
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck', JSON.stringify(out));
    if (out.kind !== 'deck') return;
    assert.ok(out.slideIds.includes('C-44') && out.slideIds.includes('C-45'));
    assert.ok(!out.slideIds.includes('C-13') && !out.slideIds.includes('C-14'));
    const sec = await store.exportFrameDeck({ kind: 'section', sectionId: 'portfolio-overview' });
    assert.ok(sec.kind === 'deck' && sec.slideIds.includes('C-44') && sec.slideIds.includes('C-45'), 'both in Portfolio Update (CR-0035)');
  });

  test('the heat map: C-17\'s native table on its own slide, titled for page 2', async () => {
    const store = storeOf();
    const s = store.get();
    const r = ran(cioRunOfState(s));
    assert.ok(r && !('why' in r));
    const vm = cioPage2VM(r)!;
    assert.equal(vm.mode, 'page');
    const x = s.lookthrough.result!.scopes.find((sc) => sc.basis.key === 'family')!;
    const matrix = buildOverlapVM({ result: x.overlap, selection: selectOverlap(x.overlap, { selected: x.overlap.funds.map((f) => f.index), thresholdPct: 0 }), holdings: s.review!.holdings, unit: s.review!.displayUnit });
    const { inv, result } = await deckOf((p) => renderC45(p, vm, OPTS, matrix));
    assert.ok(result.matrixPages >= 1);
    const mx = inv.slides.slice(result.pages - result.matrixPages);
    for (const sl of mx) {
      assert.match(sl.shapes.find((o) => o.name === 'chrome title')!.text, new RegExp(`^${C45_MATRIX_TITLE.toUpperCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
      assert.ok(sl.tables.some((t) => t.name === 'C-17 matrix'), 'a native table');
      assert.doesNotMatch(sl.xml, /<p:pic\b/);
    }
  });
});
