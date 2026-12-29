// covers: CR-0020 D239 D-026 D-029 AC-03 AC-20
// CR-0020 (W-202): the slides of the two CIO pages, C-44 Portfolio Observations and C-45 how many funds do the same job.
// Known answers, over the eight fixture books (the engine's own runner) and the synthetic sweep-1 book through the store:
//   - C-44 (CR-0041): every ticked item's text is a bullet of the slide's one text box, word for word; the
//     parts unticked by default ("To confirm", "Nothing to report") are not printed until ticked; no picture part; every
//     object inside the content area; the deck's text lint and the repository's advice guard (observations/compose.ts
//     ADVICE_WORDS) pass on both slides of all eight books;
//   - paging: a page that does not fit (every part ticked and a long analyst edit) continues on further slides, never under
//     12 pt;
//   - C-45 (CR-0039): ONE slide, one real table (a:tbl) of the categories with their funds' names, the most funds first, the
//     view-model's figures, a category of two funds or more shaded, and one insight line; no pairs, companies, prose or matrix;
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
import { type CioRun, cioPage1VM, cioPage2VM, type CioState, NO_CIO } from '../../../app/src/views/cio-pages-vm.ts';
import { renderC44 } from '../../../app/src/exports/pptx/components/C-44-portfolio-observations.ts';
import { observationBullets } from '../../../app/src/commentary/slide.ts';
import { c45MatrixLine, C45_NAMES, C45_ON_C17, c45Insight, c45Names, c45Rows, renderC45 } from '../../../app/src/exports/pptx/components/C-45-funds-same-job.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { lintText } from '../../../app/src/exports/pptx/text-lint.ts';
import { isPart } from '../../helpers/commentary-checks.ts';
import { ADVICE_WORDS } from '../../../app/src/observations/compose.ts';
import { buildDeckManifest } from '../../../app/src/exports/pptx/deck-manifest.ts';
import type { OverlapVM } from '../../../app/src/views/overlap-vm.ts';
import { assertContentArea, assertLint, deckOf, MARKER, spaced, tableSizes, lib } from './sheet-deck.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { cioWordedRunOfState, cioStateOf, createStore, deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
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

/** CR-0051: a text without the headings of the parts ("Recommended Direction"): they are the page's own words, no advice. */
const unheaded = (t: string): string => t.split('\n').filter((l) => !isPart(l)).join('\n');
describe('C-44 Portfolio Observations', () => {
  const bullets = (vm: Parameters<typeof observationBullets>[0]) => observationBullets(vm, clean);
  for (const c of CASES) {
    test(`${c.id}: the ticked items word for word, one bullet each, in one text box; no picture; lint and the advice guard pass`, async () => {
      const r = book(c.id);
      const vm = cioPage1VM(r)!;
      const page = bullets(vm);
      assert.ok(!page.bullets.some((s) => s.kind === 'confirm' || s.kind === 'nothing'), 'unticked by default');
      const { inv, bytes, result } = await deckOf((p) => renderC44(p, page, OPTS));
      assert.equal(inv.slides.length, result.pages);
      const boxes = inv.slides.flatMap((s) => s.shapes.filter((o) => o.name === 'C-44 text').flatMap((o) => o.text.split('\n'))).filter((t) => !isPart(t)); // CR-0051: without the headings of the parts
      assert.deepEqual(boxes, page.bullets.map((x) => x.text), 'CR-0041: a bullet an item, printed whole');
      for (const s of inv.slides) { assertContentArea(s); assertLint(s); assert.doesNotMatch(s.xml, /<p:pic\b/); assert.equal(s.shapes.filter((o) => o.name.startsWith('C-44')).length, 1); }
      for (const t of textsOf(inv).map(unheaded)) assert.doesNotMatch(t, ADVICE_WORDS, `${c.id}: "${t.slice(0, 80)}"`);
      assert.ok(bytes.length > 0);
      // every part ticked: "To confirm" and "Nothing to report" print too, and the advice guard still passes
      const all = bullets(cioPage1VM(r, allTicked(r))!);
      const d2 = await deckOf((p) => renderC44(p, all, OPTS));
      for (const s of d2.inv.slides) { assertContentArea(s); assertLint(s); }
      for (const t of textsOf(d2.inv).map(unheaded)) assert.doesNotMatch(t, ADVICE_WORDS);
      assert.equal(all.bullets.length, vm.sections.reduce((n, s) => n + s.items.length, 0));
    });
  }

  test('paging: a long page continues on further slides, never under 12 pt', async () => {
    const r = book('case-1');
    const st = allTicked(r);
    const vm0 = cioPage1VM(r, st)!;
    const first = vm0.sections.find((s) => s.kind === 'attention')!.items[0]!;
    const long = Array.from({ length: 160 }, (_x, i) => `The analyst notes point ${i + 1} on this matter in plain words.`).join(' ');
    const edited: CioState = { ...st, edits: { [first.key]: { key: first.key, scopeKey: vm0.scopeKey, ruleId: first.testIds.join(', '), fingerprint: first.fingerprint, textGenerated: first.generated, text: long, editedAt: '2026-12-18T10:00:00.000Z' } } };
    const page = bullets(cioPage1VM(r, edited)!);
    assert.ok(page.bullets.some((b) => b.text === long && !('see' in b)), 'an analyst\'s own words are printed as written, and nothing after them (CR-0061)');
    const { inv, result } = await deckOf((p) => renderC44(p, page, OPTS));
    assert.ok(result.pages >= 2, `${result.pages} slides`);
    for (const s of inv.slides) {
      assertContentArea(s);
      const sizes = s.shapes.filter((o) => o.name === 'C-44 text').flatMap((o) => o.runs.map((x) => x.size));
      for (const z of sizes) assert.ok(z === null || z >= 12, `size ${z}`);
    }
    assert.match(inv.slides[1]!.shapes.find((o) => o.name === 'chrome title')!.text, /\(2\/\d+\)$/);
    // the long edit is printed whole across its pieces
    const printed = result.printed.flat().filter((e) => e.kind === 'attention').map((e) => e.text).join(' ');
    assert.ok(printed.includes(long.slice(0, 200)) && printed.includes(long.slice(-60)));
  });
});

describe('C-45 how many funds do the same job', () => {
  for (const id of ['case-1', 'case-2', 'case-7']) {
    test(`${id}: one slide, one table: every category with its funds, the most first; lint and the advice guard`, async () => {
      const r = book(id);
      const vm = cioPage2VM(r)!;
      assert.equal(vm.mode, 'page');
      if (vm.mode !== 'page') return;
      const { inv, result } = await deckOf((p) => renderC45(p, vm, { ...OPTS, matrixLine: C45_ON_C17 }));
      assert.equal(result.pages, 1);
      const s = inv.slides[0]!;
      assert.deepEqual(s.tables.map((t) => t.name), [C45_NAMES.table]);
      const [head, ...rows] = s.tables[0]!.rows;
      assert.deepEqual(head!.cells.map((c) => spaced(c.text)), ['Category', 'Number of Funds', 'Fund Names', 'Value (₹ Crore)', 'Share of Equity Funds']);
      // each category of the view-model once, its figures the view-model's, its funds by name
      assert.equal(rows.length, vm.categories.length);
      for (const c of vm.categories) {
        const row = rows.find((x) => x.cells[0]!.text === c.category)!.cells.map((x) => x.text);
        assert.deepEqual([row[1], row[3], row[4]], [c.funds, c.value.replace(/^Rs | Cr$/g, ''), c.share]);
        assert.deepEqual(row[2]!.split(', ').sort(), vm.funds.filter((f) => f.category === c.category).map((f) => f.label).sort());
      }
      const counts = rows.map((x) => Number(x.cells[1]!.text));
      assert.deepEqual(counts, [...counts].sort((a, b) => b - a));
      rows.forEach((x, i) => assert.equal(x.cells[0]!.fill !== 'FFFFFF', counts[i]! >= 2, `${x.cells[0]!.text} shaded`));
      assert.ok(s.shapes.some((o) => o.text.endsWith(result.insight)));
      assert.ok(s.shapes.find((o) => o.name === 'chrome footnote')!.text.includes(C45_ON_C17));
      for (const t of textsOf(inv)) assert.doesNotMatch(t, /Consistent outperformer|Persistent underperformer|Overlapping exposure|sub-?scale/i);
      assert.ok(tableSizes(s)[0]! >= 9);
      assert.equal(s.notes, '');
      assertContentArea(s); assertLint(s); assert.doesNotMatch(s.xml, /<p:pic\b/);
      for (const t of textsOf(inv)) assert.doesNotMatch(t, ADVICE_WORDS);
    });
  }

  test('the insight line counts the categories with two funds or more, by hand', () => {
    const row = (category: string, count: number, value: string, share: string) => ({ category, count, names: [], value, share });
    const [a, b, c] = [row('Flexi Cap Fund', 3, '2.00', '50.0%'), row('Large Cap Fund', 2, '1.00', '25.0%'), row('Mid Cap Fund', 1, '1.00', '25.0%')];
    assert.equal(c45Insight([a, b, c]), '2 of the 3 categories hold two or more equity funds that do the same job; Flexi Cap Fund has the most, 3 funds.');
    assert.ok(c45Insight([a, c]).startsWith('1 of the 2 categories holds two'));
    assert.ok(c45Insight([a, b]).startsWith('All 2 categories hold two'));
    assert.equal(c45Names(['A Fund', 'B Fund', 'C Fund']), 'A Fund, B Fund, C Fund');
    assert.equal(c45Names(['A Fund', 'B Fund', 'C Fund'], 1), 'A Fund and 2 more', 'a category with more names than the slide has room for');
    assert.equal(c45Insight([c]), 'No category holds more than one equity fund.');
    const vm = cioPage2VM(book('case-1'))!;
    assert.ok(vm.mode === 'page' && c45Rows(vm).reduce((x, r) => x + r.names.length, 0) === vm.funds.length);
  });

  test('the eight books: the advice guard and the lint on every C-45 the engine gives', async () => {
    for (const c of CASES) {
      const vm = cioPage2VM(book(c.id))!;
      if (vm.mode !== 'page') { assert.doesNotMatch(vm.text, ADVICE_WORDS); continue; }
      const { inv } = await deckOf((p) => renderC45(p, vm, OPTS));
      for (const s of inv.slides) { assertContentArea(s); assertLint(s); }
      for (const t of textsOf(inv)) assert.doesNotMatch(t, ADVICE_WORDS, c.id);
    }
  });

  /** A matrix of `n` made up funds, those at `hybrids` hybrid. */
  const matrixOf = (n: number, o: { value?: (i: number) => number; pct?: (r: number, c: number) => number; hybrids?: number[] } = {}): OverlapVM => {
    const val = (v: number, unit: string) => ({ value: { kind: 'value', v, unit, prov: { sources: [], method: 'test' } } });
    return { hybridFundIndexes: o.hybrids ?? [], funds: Array.from({ length: n }, (_x, i) => ({ index: i, label: `Made Up Fund ${i}`, cmv: val(o.value?.(i) ?? i, 'crore') })), matrix: { fundIndexes: Array.from({ length: n }, (_x, i) => i), cells: Array.from({ length: n }, (_x, r) => Array.from({ length: n }, (_y, c) => ({ figure: val(o.pct?.(r, c) ?? r + c, 'pct') }))) } } as unknown as OverlapVM;
  };
  /** A page of the funds with these keys. */
  const pageOf = (keys: string[]) => { const p = cioPage2VM(book('case-1'))!; assert.ok(p.mode === 'page'); return { ...p, funds: keys.map((key) => ({ ...p.funds[0]!, key })) }; };
  const keysOf = (from: number, to: number): string[] => Array.from({ length: to - from }, (_x, i) => `k${from + i}`);
  const fundsOf = (n: number, product: (i: number) => string = () => 'MF', hybrids: number[] = []) => Array.from({ length: n }, (_x, i) => ({ key: `k${i}`, label: `Made Up Fund ${i}`, hybrid: hybrids.includes(i), product: product(i) }));

  test('D315: the line on the Overlap Matrix slide, by hand: no hybrid fund, one, several; a fund without a holdings list', () => {
    const line = (m: OverlapVM, page: string[], n: number): string | null => c45MatrixLine(m, pageOf(page), cambria, fundsOf(n, undefined, m.hybridFundIndexes));
    const five = keysOf(0, 5);
    assert.equal(line(matrixOf(5), five, 5), C45_ON_C17);
    assert.equal(line(matrixOf(5), [...five, 'no list'], 5), 'The Overlap Matrix slide shows the overlap of these equity funds that have a holdings list.');
    assert.equal(line(matrixOf(6, { hybrids: [5] }), five, 6), 'The Overlap Matrix slide shows the overlap of these equity funds; pairs with Made Up Fund 5, a hybrid fund, are not on it.');
    assert.equal(line(matrixOf(6, { hybrids: [5] }), [...five, 'no list'], 6), 'The Overlap Matrix slide shows the overlap of these equity funds that have a holdings list; pairs with Made Up Fund 5, a hybrid fund, are not on it.');
    assert.equal(line(matrixOf(8, { hybrids: [5, 6, 7] }), five, 8), 'The Overlap Matrix slide shows the overlap of these equity funds; pairs with the 3 hybrid funds are not on it.');
    // CR-0036: the matrix opens without the hybrid funds: those of the engine's list are named all the same
    assert.equal(c45MatrixLine(matrixOf(5), pageOf(five), cambria, fundsOf(6, undefined, [5])), 'The Overlap Matrix slide shows the overlap of these equity funds; pairs with Made Up Fund 5, a hybrid fund, are not on it.');
    // no pair of this slide's funds on it, or a matrix that is not of the equity funds
    assert.equal(line(matrixOf(5), ['k0', 'no list', 'nor this'], 5), null);
    assert.equal(line(matrixOf(3, { hybrids: [0, 1] }), ['k2', 'k0'], 3), null);
  });

  test('D315: a matrix that is cut says how many of this slide\'s funds it holds', () => {
    // 24 equity funds, the largest last and the closest pair the two largest: the slide holds k2 to k23
    const kind = (i: number): string => (i > 20 ? 'PMS' : i > 18 ? 'AIF' : 'MF');
    const line = (m: OverlapVM, page: string[], product: (i: number) => string = kind): string | null => c45MatrixLine(m, pageOf(page), cambria, fundsOf(m.funds.length, product, m.hybridFundIndexes));
    assert.equal(line(matrixOf(24), keysOf(0, 19)), 'The Overlap Matrix slide shows the 22 largest equity funds by value, PMS and AIF included; 17 of the 19 funds here are on it.');
    assert.equal(line(matrixOf(24), keysOf(2, 19)), 'The Overlap Matrix slide shows the 22 largest equity funds by value, PMS and AIF included; all 17 funds here are on it.');
    assert.equal(line(matrixOf(24), keysOf(0, 24), () => 'MF'), 'The Overlap Matrix slide shows the 22 largest equity funds by value; 22 of the 24 funds here are on it.');
    assert.equal(line(matrixOf(24, { pct: (r, c) => (r + c === 1 ? 60 : 10) }), keysOf(0, 24), () => 'MF'), 'The Overlap Matrix slide shows 22 equity funds, the largest by value and the pair with the highest overlap; 22 of the 24 funds here are on it.');
    assert.equal(line(matrixOf(24, { hybrids: [23] }), keysOf(0, 23), () => 'MF'), 'The Overlap Matrix slide shows the 22 largest equity funds by value; 22 of the 23 funds here are on it. Pairs with Made Up Fund 23, a hybrid fund, are not on it.');
  });

  test('D315: without the Overlap Matrix slide no word of a matrix or of pairs; with it the line stands whole, before the note on the shading', async () => {
    const v = pageOf([]);
    const real = cioPage2VM(book('case-1'))!;
    assert.ok(real.mode === 'page');
    const hybrid = 'Pairs with Made Up Hybrid, the one hybrid fund that the overlap matrix holds, are left out here, as on page 1; the matrix shows them.';
    const foot = async (matrixLine: string | null): Promise<string> => {
      const { inv } = await deckOf((p) => renderC45(p, { ...real, lines: [{ ...v.lines[0]!, text: hybrid }] }, { ...OPTS, matrixLine }));
      assert.equal(inv.slides.length, 1);
      if (matrixLine === null) for (const t of textsOf(inv)) assert.doesNotMatch(t, /matrix|\bpairs?\b|hybrid/i);
      return inv.slides[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text;
    };
    assert.equal(await foot(null), 'Portfolio as on 30 Nov 2026. Categories with two or more funds are shaded.');
    const said = (name: string): string => `The Overlap Matrix slide shows the overlap of these equity funds that have a holdings list; pairs with ${name}, a hybrid fund, are not on it.`;
    assert.equal(await foot(said('Made Up Hybrid')), `Portfolio as on 30 Nov 2026. ${said('Made Up Hybrid')} Categories with two or more funds are shaded.`);
    const long = Array.from({ length: 17 }, () => 'Made Up Long Name').join(' ');
    assert.equal(await foot(said(long)), `Portfolio as on 30 Nov 2026. ${said(long)}`);
  });

  test('no rank: a pack-like rank in every fund\'s facts is in no slide, table or note', async () => {
    const r0 = book('case-1');
    const funds = r0.facts.funds.map((f, i) => ({ ...f, reading: { ...f.reading, rank: { kind: 'value' as const, v: { rank: 7100 + i, of: 9137 }, unit: 'count' as const, prov: { sources: ['screener-pack'], method: 'test' } } } }));
    const facts = { ...r0.facts, funds };
    const r = { run: runInsights(facts), facts };
    const p1 = await deckOf((p) => renderC44(p, observationBullets(cioPage1VM(r, allTicked(r))!, clean), OPTS));
    const vm2 = cioPage2VM(r)!;
    const p2 = vm2.mode === 'page' ? await deckOf((p) => renderC45(p, vm2, OPTS)) : null;
    for (const d of [p1, p2]) {
      if (!d) continue;
      for (const s of d.inv.slides) assert.doesNotMatch(`${s.xml} ${s.notes}`, /9,?137|71[0-3]\d/);
    }
  });
});

describe('C-44 and C-45 in the decks of the screen (sweep-1, synthetic)', () => {
  const storeOf = (wiring = nodeWiring()): Store => {
    const b = bookById('sweep-1');
    const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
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
    if (cioWordedRunOfState(store.get(), undefined, true) == null) assert.match(peek.find((s) => s.id === 'C-44')!.reason ?? '', /first opened/);
    const plan = deckPlanOf(deckInputsOf(store.get(), 'compute')!).manifest.slides;
    assert.equal(plan.find((s) => s.id === 'C-44')!.dataPresent, true);
    assert.equal(plan.find((s) => s.id === 'C-13')!.dataPresent, false);
    assert.match(plan.find((s) => s.id === 'C-13')!.reason ?? '', /only when ticked/);
    store.dispatch({ type: 'cio-earlier-deck', on: true });
    const ticked = deckPlanOf(deckInputsOf(store.get(), 'compute')!).manifest.slides;
    assert.equal(ticked.find((s) => s.id === 'C-13')!.dataPresent, true);
    assert.deepEqual(cioStateOf(store.get()).ticks, {});
  });

  test('D309: the deck prints C-45\'s shares at two decimals, the engine\'s own figures (table and takeaway)', async () => {
    const w = nodeWiring();
    const store = storeOf(w);
    const page = ran(cioWordedRunOfState(store.get())).run.page2!;
    const out = await store.exportFrameDeck({ kind: 'section', sectionId: 'portfolio-overview' });
    assert.equal(out.kind, 'deck');
    const slide = (await slideInventory(w.last.pptx!.bytes, lib.JSZip)).slides.find((s) => s.tables.some((t) => t.name === C45_NAMES.table))!;
    const rows = slide.tables[0]!.rows.slice(1).map((r) => r.cells.map((c) => c.text));
    for (const x of slide.shapes) assert.doesNotMatch(x.text, /matrix|\bpairs?\b/i, 'D315: a deck without the Overlap Matrix slide');
    assert.ok(rows.length > 0 && rows.length === page.categories.length);
    for (const c of page.categories) assert.equal(rows.find((r) => r[0] === c.category)![4], `${c.shareOfEquityFundsPct.toFixed(2)}%`, c.category);
    if (rows[0]![1] !== '1') assert.ok(slide.shapes.some((o) => o.text.endsWith(`${rows[0]![0]} has the most, ${rows[0]![1]} funds.`)), 'the takeaway says the same count');
  });

  test('the full deck and the section downloads hold C-44 and C-45; an edit and an untick are what the deck prints', async () => {
    const store = storeOf();
    const s = store.get();
    const r = ran(cioWordedRunOfState(s));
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
});
