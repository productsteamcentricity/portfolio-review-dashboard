// covers: E-71 E-127 DA-24 BR-7.3 KI-034 KI-073 AC-11 M3
// Slide C-22 performance-sheet (deck-design-system.md §4, §2.3, §5; Q-45) on the synthetic family of the performance
// view-model's tests (family-a, matched by the page's matcher against the committed reference data): the tables of the
// buckets in the view-model's order, the group order of Q-45, the columns (no 2Y on the screen's Debt MF; the deck's own is in deck-rebalancing-views.test.ts), every column centred except
// the names, the benchmark rows' style, each plan's own date in the footnote (KI-034), a missing benchmark series never an
// all-dash row (KI-073, AC-11), pagination, the figures the view-model's, the text lint, and the frame builder with its
// preview marker. CR-0039: short tables share a slide, the title names the slide's tables, no figure carries a percent sign.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PerformanceResult } from '../../../app/src/engine/returns/performance.ts';
import { buildPerformanceVM, RETURNS_NOTE, type PerformanceVM } from '../../../app/src/views/performance.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C22_NAMES, C22_TITLE, c22Groups, c22Renderer, c23NoData, c23Renderer, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { buildDeckManifest, planDrift } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { plannedComponents, SLIDE_MANIFEST } from '../../../app/src/exports/pptx/manifest.ts';
import { buildDeckFromIds } from '../../../app/src/exports/pptx/frame-build.ts';
import { c23VM } from '../../../app/src/exports/pptx/screen-deck.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { embeddedDayText, tableDayText } from '../../helpers/embedded-dates.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER, spaced } from './sheet-deck.ts';
import { NOW, standardVM } from './sample-vm.ts';

const W = nodeWiring();
const { review } = reviewOf(W, fixtureById('family-a'));
const { holdings } = resolveHoldings(review.holdings, committedMatchContext());
const RES = W.performance!(holdings, { blocks: {}, dates: {} }) as PerformanceResult;
const opts = { logo: null, measure: cambria, previewMarker: null };
const foot = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';
const titleOf = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome title')!.text;
/** A figure as the deck prints it: without its percent sign, a dash "NA". */
const bare = (t: string): string => (t === MISSING_MARKER ? 'NA' : t.replace(/%$/, ''));
const head = (h: string): string => h.replace(/\((Cr|L)\.?\)/, (_a, u: string) => `(\u20b9 ${u})`);
const GROUP = 'D9D9D9';
const isGroup = (r: Slide['tables'][number]['rows'][number]): boolean => r.cells[0]!.fill === GROUP;
/** The tables of a deck in order, each piece with its slide. */
const pieces = (slides: readonly Slide[]) => slides.flatMap((s) => s.tables.map((t) => ({ s, t })));

test('Regular: every bucket\'s table in order, the view-model\'s rows, columns and figures, centred but the names', async () => {
  const vm = buildPerformanceVM(RES, 'regular');
  const { inv, result } = await deckOf((p) => renderC22(p, vm, opts));
  assert.equal(result.pages, inv.slides.length);
  const groups = c22Groups(vm.buckets);
  assert.deepEqual(groups.flatMap((g) => g.tables.map((b) => b.key)), ['Equity MF', 'Hybrid MF', 'Debt MF', 'PMS', 'AIF', 'SIF', 'Direct Equity'], 'every bucket once, in order');
  assert.ok(groups.length < vm.buckets.length && groups.every((g) => g.tables.length <= 3), 'short tables share a slide');
  assert.equal(inv.slides.length, groups.length, 'this family: one slide a group');
  groups.forEach((g, i) => {
    const s = inv.slides[i]!;
    const names = g.tables.map((b) => b.key).join(', ').replace(/, ([^,]*)$/, ' and $1');
    assert.equal(titleOf(s), `${C22_TITLE}: ${names}`.toUpperCase());
    // KI-034: the footnote opens with each table's plan and its own data's date
    assert.ok(foot(s).startsWith(g.tables.map((b) => `${b.title}.`).join(' ')), foot(s));
    assert.ok(foot(s).includes(RETURNS_NOTE) && foot(s).includes(' in %.'), foot(s));
    assert.equal(s.tables.length, g.tables.length);
    assertContentArea(s);
    assertLint(s);
    assert.equal(s.notes, '');
    g.tables.forEach((b, j) => {
      const t = s.tables[j]!;
      assert.equal(t.name, C22_NAMES.table(j));
      assert.deepEqual(t.rows[0]!.cells.map((c) => spaced(c.text)), [g.tables.length > 1 ? b.key : 'Instrument Name', ...b.leadHeads.map(head), ...b.cols, ...b.tailHeads.map(head)]);
      // D212: the scheme's facts; a benchmark row has none ("-"), a group row prints nothing
      b.rows.forEach((r, k) => {
        const texts = t.rows[k + 1]!.cells.map((c) => c.text);
        const n = b.leadHeads.length + b.cols.length + b.tailHeads.length;
        const want = r.kind === 'group' ? Array.from({ length: n }, () => '') : [
          ...(r.kind === 'fund' ? r.lead.map((x) => bare(x.text)) : b.leadHeads.map(() => '-')), ...b.cols.map((c) => bare(r.cells[c]!.text)),
          ...(r.kind === 'fund' ? r.tail.map((x) => bare(x.text)) : b.tailHeads.map(() => '-'))];
        assert.deepEqual(texts.slice(1), want, `${b.key} row ${k + 1}`);
        assert.ok(texts[0]!.startsWith(r.name));
      });
      for (const row of t.rows.slice(1)) {
        assert.equal(row.cells[0]!.align, 'l');
        for (const c of row.cells.slice(1)) assert.equal(c.align, 'ctr');
      }
      for (const c of t.rows[0]!.cells) assert.equal(c.align, 'ctr');
    });
  });
  const table = (key: string) => { const i = groups.findIndex((g) => g.tables.some((b) => b.key === key)); return inv.slides[i]!.tables[groups[i]!.tables.findIndex((b) => b.key === key)]!; };
  // CR-0018: the PMS and AIF pages say their own date
  assert.ok(pieces(inv.slides).some(({ s }) => foot(s).includes(`PMS, as on ${tableDayText('pms')}.`) && foot(s).includes(`AIF, as on ${tableDayText('aif')}.`)));
  assert.ok(foot(inv.slides[0]!).startsWith(`Equity MF, Regular plans, as on ${embeddedDayText('MF_PERF')}.`));
  // Q-45: the equity groups in the brief's order; no 2Y on Debt MF only.
  const eq = table('Equity MF');
  assert.deepEqual(eq.rows.slice(1).filter(isGroup).map((r) => r.cells[0]!.text), ['Large Cap Funds', 'Diversified Funds', 'Mid Cap Funds', 'Small Cap Funds']);
  // W-133 (D84 (a), the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the
  // Thematic and Sectoral Funds group holds only the unmatched Sample Unknown Opportunities Fund, so it is not drawn.
  assert.ok(!table('Debt MF').rows[0]!.cells.some((c) => c.text === '2Y'), 'Debt MF has no 2Y');
  assert.ok(table('PMS').rows[0]!.cells.some((c) => c.text === '2Y'), 'PMS keeps 2Y');
  // §2.3: a benchmark row honey, italic, brown; a negative red.
  const bench = eq.rows.find((r) => r.cells[0]!.text === 'NIFTY 100 - TRI')!;
  assert.equal(bench.cells[0]!.fill, 'FFF8E1');
  assert.ok(bench.cells[0]!.runs.every((r) => r.italic && r.colour === '5C3E17'));
  // Every negative figure of every table, so it follows the month's data.
  const negatives = pieces(inv.slides).flatMap(({ t }) => t.rows.slice(1).flatMap((r) => r.cells.slice(1))).filter((c) => /^-[0-9]/.test(c.text));
  assert.ok(negatives.length > 0, 'a table has a negative figure');
  for (const c of negatives) assert.equal(c.runs[0]!.colour, '931621', c.text);
  // Cross-output: every figure is the view-model's.
  assert.ok(result.figures.length > 0);
  for (const f of result.figures) {
    const [name, row, col] = f.cell.split(':') as [string, string, string];
    const r = vm.buckets.find((b) => b.key === f.bucket)!.rows[f.row]!;
    const t = inv.slides[f.page - 1]!.tables.find((x) => x.name === `C-22 ${name}`)!;
    assert.equal(t.rows[Number(row)]!.cells[Number(col)]!.text, bare(r.kind === 'group' ? '' : r.cells[f.tenor]!.text));
  }
  // A missing figure is "NA", which the footnote explains.
  assert.ok(eq.rows.some((r) => r.cells.some((c) => c.text === 'NA')));
  assert.ok(foot(inv.slides[0]!).includes('NA: not available.'));
});

test('two tables whose benchmarks have different dates: the footnote says whose date each is', async () => {
  const vm = structuredClone(buildPerformanceVM(RES, 'regular'));
  vm.buckets = vm.buckets.filter((b) => b.key === 'PMS' || b.key === 'AIF').map((b, i) => ({ ...b, notes: [`Benchmarks as on ${15 + i} Dec 2026.`] }));
  const { inv } = await deckOf((p) => renderC22(p, vm, opts));
  assert.equal(inv.slides.length, 1);
  for (const x of ['PMS benchmarks as on 15 Dec 2026.', 'AIF benchmarks as on 16 Dec 2026.']) assert.ok(foot(inv.slides[0]!).includes(x), foot(inv.slides[0]!));
});

test('Direct: the MF footnotes carry the Direct plans and their own date (KI-034)', async () => {
  const vm = buildPerformanceVM(RES, 'direct');
  const { inv } = await deckOf((p) => renderC22(p, vm, opts));
  assert.ok(foot(inv.slides[0]!).startsWith(`Equity MF, Direct plans, as on ${embeddedDayText('MF_PERF_DIRECT')}.`));
  const names = inv.slides[0]!.tables[0]!.rows.slice(1).map((r) => r.cells[0]!.text);
  vm.buckets[0]!.rows.forEach((r, i) => assert.ok(names[i]!.startsWith(r.name)));
  assert.ok(inv.slides.some((s) => foot(s).includes(`PMS, as on ${tableDayText('pms')}.`)));
});

test('KI-073, AC-11: a benchmark series not in the data is the screen\'s note, never an all-dash row', async () => {
  const res = structuredClone(RES);
  const g = res.regular[0]!.groups[0]!;
  g.missingBenchmarks = [...g.missingBenchmarks, 'Synthetic Large Cap Index TRI'];
  g.benchmarks = [];
  const vm = buildPerformanceVM(res, 'regular');
  const { inv } = await deckOf((p) => renderC22(p, vm, opts));
  const s = inv.slides[0]!;
  assert.ok(vm.buckets[0]!.notes.some((x) => x.includes('Synthetic Large Cap Index TRI (Large Cap Funds)')), 'the screen names it');
  assert.ok(!s.tables[0]!.rows.some((r) => r.cells[0]!.text.includes('Synthetic Large Cap Index TRI')));
  for (const sl of inv.slides) {
    for (const row of sl.tables.flatMap((t) => t.rows.slice(1))) {
      const figs = row.cells.slice(1);
      if (figs.every((c) => c.text === '')) continue; // a group row
      assert.ok(!figs.every((c) => c.text === 'NA' || c.text === '-'), `an all-dash row: ${row.cells[0]!.text}`);
    }
  }
});

test('a bucket longer than a page runs over pages; a group row never ends a page', async () => {
  const res = structuredClone(RES);
  const eq = res.regular[0]!;
  const g = eq.groups[1]!;
  const f = g.funds[0]!;
  g.funds = Array.from({ length: 30 }, (_x, i) => ({ ...f, name: `Synthetic Diversified Fund ${String(i + 1).padStart(2, '0')}` }));
  const vm = buildPerformanceVM(res, 'regular');
  const { inv } = await deckOf((p) => renderC22(p, vm, opts));
  const eqSlides = inv.slides.filter((s) => titleOf(s).startsWith('PERFORMANCE SHEET: EQUITY MF'));
  assert.ok(eqSlides.length >= 2);
  assert.deepEqual(eqSlides.map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text), eqSlides.map((s, i) => titleOf(s).replace(/ \(\d+\/\d+\)$/, ` (${i + 1}/${eqSlides.length})`)));
  // W-43b (F4): a continuation page's first row is its group row repeated; without it, every view-model row once.
  const all = eqSlides.flatMap((s, i) => s.tables[0]!.rows.slice(i === 0 ? 1 : 2).map((r) => r.cells[0]!.text));
  assert.deepEqual(all, vm.buckets[0]!.rows.map((r) => r.name));
  for (const s of eqSlides) {
    const rows = s.tables[0]!.rows;
    assert.notEqual(rows[rows.length - 1]!.cells[0]!.fill, GROUP, 'a group row ends a page');
    assert.ok(['Instrument Name', 'Equity MF'].includes(rows[0]!.cells[0]!.text), 'the header on every page');
    assertContentArea(s);
  }
});

test('KI-122 on C-22: for every length of the Diversified group, no page ends with a group row', async () => {
  // Diversified with 10 to 30 funds: for some of these lengths the next group's row (Mid Cap Funds) falls on the last
  // place of page 1 without the rule, so the test fails when the rule is removed (code review, low).
  for (let k = 10; k <= 30; k++) {
    const res = structuredClone(RES);
    const g = res.regular[0]!.groups[1]!;
    const f = g.funds[0]!;
    g.funds = Array.from({ length: k }, (_x, i) => ({ ...f, name: `Synthetic Diversified Fund ${String(i + 1).padStart(2, '0')}` }));
    const vm = buildPerformanceVM(res, 'regular');
    const { inv } = await deckOf((p) => renderC22(p, vm, opts));
    for (const s of inv.slides.filter((x) => titleOf(x).startsWith('PERFORMANCE SHEET: EQUITY MF'))) {
      const rows = s.tables[0]!.rows;
      assert.notEqual(rows[rows.length - 1]!.cells[0]!.fill, GROUP, `${k} funds: slide ${s.index} ends with the group row ${rows[rows.length - 1]!.cells[0]!.text}`);
    }
  }
});

test('F4: a continuation page repeats its group row above its first fund or benchmark row, text unchanged', async () => {
  const res = structuredClone(RES);
  const g = res.regular[0]!.groups[1]!;
  const f = g.funds[0]!;
  g.funds = Array.from({ length: 30 }, (_x, i) => ({ ...f, name: `Synthetic Diversified Fund ${String(i + 1).padStart(2, '0')}` }));
  const vm = buildPerformanceVM(res, 'regular');
  const { inv } = await deckOf((p) => renderC22(p, vm, opts));
  const eqSlides = inv.slides.filter((s) => titleOf(s).startsWith('PERFORMANCE SHEET: EQUITY MF'));
  assert.ok(eqSlides.length >= 2);
  let lastGroup: string[] | null = null;
  const own: string[] = [];
  eqSlides.forEach((s, i) => {
    const body = s.tables[0]!.rows.slice(1);
    assert.equal(body[0]!.cells[0]!.fill, GROUP, `page ${i + 1} opens with a ${body[0]!.cells[0]!.text} row, not its group`);
    body.forEach((r, k) => {
      const texts = r.cells.map((c) => c.text);
      // the repeated group row: the same text as the group it continues
      if (i > 0 && k === 0 && lastGroup && texts[0] === lastGroup[0]) { assert.deepEqual(texts, lastGroup); return; }
      if (r.cells[0]!.fill === GROUP) lastGroup = texts;
      own.push(texts[0]!);
    });
  });
  // Every view-model row once, in order, besides the repeats.
  assert.deepEqual(own, vm.buckets[0]!.rows.map((r) => r.name));
});

test('through the frame builder: the preview marker on every page; two builds byte-identical', async () => {
  const vm = buildPerformanceVM(RES, 'regular');
  const m = buildDeckManifest({ mode: 'RO', data: { 'C-22': { present: true } }, rendered: ['C-22'] });
  const o = {
    title: 'Synthetic', logo: null, mode: 'preview' as const, previewMarker: MARKER, disclaimer: null,
    content: { 'C-22': c22Renderer(vm, cambria) }, now: NOW,
  };
  const one = await buildDeckFromIds(m, ['C-22', 'C-05'], o, lib);
  const two = await buildDeckFromIds(m, ['C-22', 'C-05'], o, lib);
  assert.deepEqual(one.bytes, two.bytes);
  const inv = await slideInventory(one.bytes, lib.JSZip);
  const c22 = inv.slides.filter((s) => s.shapes.some((x) => x.name === C22_NAMES.table(0)));
  assert.equal(c22.length, c22Groups(vm.buckets).length);
  for (const s of c22) assert.equal(s.shapes.find((x) => x.name === 'chrome preview marker')!.text, MARKER);
});

test('the manifest: C-22 is included only when the review has a bucket ("data"); the overview deck still plans C-08 alone', () => {
  const c22 = SLIDE_MANIFEST.sections.flatMap((s) => s.components).find((c) => c.id === 'C-22')!;
  assert.equal(c22.include, 'data');
  assert.equal(buildDeckManifest({ mode: 'RO', data: {} }).slides.find((s) => s.id === 'C-22')!.dataPresent, false);
  assert.equal(buildDeckManifest({ mode: 'RO', data: { 'C-22': { present: true } } }).slides.find((s) => s.id === 'C-22')!.built, true);
  assert.deepEqual(plannedComponents(SLIDE_MANIFEST, standardVM()).map((p) => p.component.id), ['C-08']);
  assert.deepEqual(planDrift(SLIDE_MANIFEST), []);
});

/** The result with the only holdings of a bucket unmatched: its table has no row. */
const emptied = (key: string): PerformanceResult => {
  const res = structuredClone(RES);
  for (const b of res.regular) if (b.key === key) for (const g of b.groups) for (const f of g.funds) { f.key = null; delete f.si; for (const c of b.cols) f.r[c] = { kind: 'missing', status: 'NOT AVAILABLE', reason: 'invented' } as never; }
  return res;
};

test('CR-0039 (V-231 M2b): the holdings that are in no table are counted on the last slides, only when there are any', async () => {
  const res = structuredClone(RES);
  res.leftOut = [];
  const plain = await deckOf((p) => renderC22(p, buildPerformanceVM(res, 'regular'), opts));
  for (const s of plain.inv.slides) assert.ok(!/no performance table|no returns in the data\./.test(foot(s)), foot(s));
  const other = (name: string, classLabel: string) => ({ holdingId: name, name, reason: 'other-class', classLabel }) as unknown as PerformanceResult['leftOut'][number];
  res.leftOut = [other('Sample Bond One', 'Bonds'), other('Sample Bond Two', 'Bonds'), other('Sample NCD', 'NCDs')];
  const { inv } = await deckOf((p) => renderC22(p, buildPerformanceVM(res, 'regular'), opts));
  assert.ok(foot(inv.slides.at(-1)!).includes(' 3 holdings (Bonds and NCDs) have no performance table. '), foot(inv.slides.at(-1)!));
  assert.ok(inv.slides.slice(0, -1).every((s) => !foot(s).includes('no performance table')));
  for (const s of inv.slides) { assertLint(s); assert.ok(foot(s).includes(RETURNS_NOTE), foot(s)); }
});

test('CR-0039 (V-231, item 7): a bucket with no row is counted, and no slide\'s footnote names a fund of another bucket', async () => {
  const vm = buildPerformanceVM(emptied('Hybrid MF'), 'regular');
  const hybrid = vm.buckets.find((b) => b.key === 'Hybrid MF')!;
  assert.equal(hybrid.rows.length, 0);
  const lost = hybrid.notShown!.flatMap((x) => x.names);
  assert.ok(lost.length > 0);
  const { inv } = await deckOf((p) => renderC22(p, { ...vm, noTable: [] }, opts));
  for (const s of inv.slides) for (const x of lost) assert.ok(!foot(s).includes(x), `${titleOf(s)}: ${foot(s)}`);
  assert.ok(foot(inv.slides.at(-1)!).includes(` ${lost.length} ${lost.length === 1 ? 'holding (Hybrid MF) has' : 'holdings (Hybrid MF) have'} no returns in the data. `), foot(inv.slides.at(-1)!));
});

test('CR-0039 (V-231 M2a): C-23 names every proposed fund that has no row; too many names end in a count, never in nothing', async () => {
  const draw = async (vm: PerformanceVM) => (await deckOf((p) => ({ ...c23Renderer(vm, cambria)(p as never, { id: 'C-23' } as never, { logo: null, previewMarker: null } as never) as { pages: number }, overflowNotes: [] }))).inv.slides;
  const proposed = (names: readonly string[], res = RES): PerformanceVM => c23VM({
    vm: buildPerformanceVM(res, 'regular'), amounts: new Map(), empty: null, noData: names.map((name) => ({ name, text: '0.40 Crore', from: 'Sample Old Fund' })),
  });
  assert.deepEqual(c23NoData(proposed(['Sample Unlisted Scheme'], { ...RES, regular: RES.regular.slice(3, 4) })), ['Sample Unlisted Scheme'], 'the name, without the money');
  const one = await draw(proposed(['Sample Unlisted Scheme'], { ...RES, regular: RES.regular.slice(3, 4) }));
  assert.ok(one.every((s) => s.tables.length > 0), 'a table prints');
  assert.ok(foot(one.at(-1)!).includes(' No performance data for: Sample Unlisted Scheme. '), foot(one.at(-1)!));
  assert.ok(!foot(one.at(-1)!).includes('no performance table'), 'said once');
  // a fund that a bucket names (not matched to the return data) is in the same sentence
  const lost = buildPerformanceVM(RES, 'regular').buckets.flatMap((b) => (b.notShown ?? []).flatMap((x) => x.names));
  assert.ok(lost.length > 0);
  const all = await draw(proposed([]));
  const said = all.map(foot).join(' ');
  for (const x of lost) assert.equal(said.split(x).length, 2, `${x} once in ${said}`);
  const many = await draw(proposed(Array.from({ length: 40 }, (_x, i) => `Sample Unlisted Scheme Number ${i + 1}`)));
  assert.match(foot(many.at(-1)!), /No performance data for: Sample Unlisted Scheme Number 1; .* and \d+ more\./);
  // merge round 1, item 4: a long list is cut before it takes away a sentence on the figures of the slide
  const dated = { ...RES, regular: RES.regular.filter((b) => ['Equity MF', 'Hybrid MF', 'Debt MF'].includes(b.key)) };
  const figures = (s: Slide): boolean[] => [RETURNS_NOTE, 'NA: not available.', 'enchmarks as on '].map((x) => foot(s).includes(x));
  assert.deepEqual(figures((await draw(proposed([], dated))).at(-1)!), [true, true, true], 'the slide has the three sentences without a long list');
  const long = await draw(proposed(Array.from({ length: 12 }, (_x, i) => `Sample Very Long Named Unlisted Opportunities Scheme Number ${i + 1} Regular Plan Growth Option`), dated));
  assert.deepEqual(figures(long.at(-1)!), [true, true, true], foot(long.at(-1)!));
  assert.match(foot(long.at(-1)!), /No performance data for: Sample Very Long Named .* and \d+ more\./);
  for (const s of [...one, ...all, ...many, ...long]) assertLint(s);
});

test('CR-0039 (V-231, delta check, item c): C-23 reads the names from their own field, whatever the words of the notes', () => {
  const vm = c23VM({ vm: buildPerformanceVM({ ...RES, regular: RES.regular.slice(3, 4) }, 'regular'), amounts: new Map(), empty: null, noData: [{ name: 'Sample 2.50 Crore; Scheme', text: '0.40 Crore', from: 'Sample Old Fund' }] });
  assert.deepEqual(vm.noData, ['Sample 2.50 Crore; Scheme']);
  assert.deepEqual(c23NoData({ ...vm, notes: [] }), ['Sample 2.50 Crore; Scheme'], 'a name with an amount and a semicolon in it, and no note to read');
});

test('CR-0039 (V-231, delta check, item b; D307): a table\'s own holdings with no returns are counted when their names do not fit, before any later sentence', async () => {
  const vm = buildPerformanceVM(RES, 'regular');
  const why = 'are not matched to the return data, so their returns are not shown';
  const lost = Array.from({ length: 8 }, (_x, i) => `Sample Very Long Named Opportunities Fund Number ${i + 1} Regular Plan Growth Option`);
  const note = `8 holdings ${why}: ${lost.join(', ')}.`;
  const later = 'No benchmark is shown for the categories Sample Mystery Category, Sample Other Category and Sample Third Category of the invented data of this test, which is a long sentence.';
  const withNote = (key: string): PerformanceVM => ({ ...vm, noTable: [], buckets: vm.buckets.map((b) => (b.key === key ? { ...b, notes: [...b.notes, note, later], notShown: [{ note, names: lost, why }] } : { ...b, notShown: [], notes: b.notes.filter((x) => !(b.notShown ?? []).some((y) => y.note === x)) })) });
  for (const key of ['Equity MF', 'Hybrid MF']) {
    const { inv } = await deckOf((p) => renderC22(p, withNote(key), opts));
    const i = c22Groups(vm.buckets).findIndex((g) => g.tables.some((b) => b.key === key));
    const several = c22Groups(vm.buckets)[i]!.tables.length > 1;
    const f = foot(inv.slides[i]!);
    assert.ok(f.includes(`8 holdings${several ? ` (${key})` : ''} ${why}.`), f);
    assert.ok(!f.includes(lost[0]!) && f.includes(RETURNS_NOTE), f);
    assertLint(inv.slides[i]!);
  }
});
