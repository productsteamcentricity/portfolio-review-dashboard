// covers: E-71 E-127 DA-24 BR-7.3 KI-034 KI-073 AC-11 M3
// Slide C-22 performance-sheet (deck-design-system.md §4, §2.3, §5; Q-45) on the synthetic family of the performance
// view-model's tests (family-a, matched by the page's matcher against the committed reference data): one table per
// bucket in the view-model's order, the group order of Q-45, the columns (no 2Y on Debt MF), every column centred except
// Instrument Name, the benchmark rows' style, each plan's own date in the footnote (KI-034), a missing benchmark series
// as the view-model's note and never an all-dash row (KI-073, AC-11), a dash with its status, pagination, the figures
// equal to the view-model's strings, the text lint, and the frame builder with its preview marker.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PerformanceResult } from '../../../app/src/engine/returns/performance.ts';
import { buildPerformanceVM, RETURNS_NOTE } from '../../../app/src/views/performance.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { MISSING_MARKER } from '../../../app/src/config/formats.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C22_NAMES, c22Renderer, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { buildDeckManifest, planDrift } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { plannedComponents, SLIDE_MANIFEST } from '../../../app/src/exports/pptx/manifest.ts';
import { buildDeckFromIds } from '../../../app/src/exports/pptx/frame-build.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { embeddedDayText, tableDayText } from '../../helpers/embedded-dates.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER } from './sheet-deck.ts';
import { NOW, standardVM } from './sample-vm.ts';

const W = nodeWiring();
const { review } = reviewOf(W, fixtureById('family-a'));
const { holdings } = resolveHoldings(review.holdings, committedMatchContext());
const RES = W.performance!(holdings, { blocks: {}, dates: {} }) as PerformanceResult;
const opts = { logo: null, measure: cambria, previewMarker: null };
const foot = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '';
const label = (s: Slide): string => s.shapes.find((o) => o.name === C22_NAMES.sectionLabel)!.text;

test('Regular: one page per bucket, in order, the view-model\'s rows, columns and figures, centred but the name', async () => {
  const vm = buildPerformanceVM(RES, 'regular');
  const { inv, result } = await deckOf((p) => renderC22(p, vm, opts));
  assert.equal(result.pages, vm.buckets.length);
  // W-43b (F3): the label is the view-model's bucket title, as the screen heads the table: it names the plan.
  assert.deepEqual(inv.slides.map(label), vm.buckets.map((b) => b.title));
  assert.deepEqual(inv.slides.map((s) => label(s).split(',')[0]), ['Equity MF', 'Hybrid MF', 'Debt MF', 'PMS', 'AIF', 'SIF', 'Direct Equity']);
  assert.equal(label(inv.slides[0]!), `Equity MF, Regular plans, as on ${embeddedDayText('MF_PERF')}`);
  // CR-0018: the PMS and AIF pages say their own date
  assert.equal(label(inv.slides[3]!), `PMS, as on ${tableDayText('pms')}`);
  assert.equal(label(inv.slides[4]!), `AIF, as on ${tableDayText('aif')}`);
  inv.slides.forEach((s, i) => {
    const b = vm.buckets[i]!;
    const t = s.tables[0]!;
    assert.equal(s.shapes.find((o) => o.name === 'chrome title')!.text, 'PERFORMANCE');
    assert.deepEqual(t.rows[0]!.cells.map((c) => c.text), ['Instrument Name', ...b.leadHeads, ...b.cols, ...b.tailHeads]);
    // D212: the scheme's facts as the live slide prints them; a benchmark row has none, and no column is empty for every fund
    b.rows.forEach((r, k) => {
      const texts = t.rows[k + 1]!.cells.map((c) => c.text);
      const lead = texts.slice(1, 1 + b.leadHeads.length); const tail = texts.slice(1 + b.leadHeads.length + b.cols.length);
      assert.deepEqual([lead, tail], r.kind === 'fund' ? [r.lead.map((x) => x.text), r.tail.map((x) => x.text)] : [b.leadHeads.map(() => ''), b.tailHeads.map(() => '')]);
    });
    assert.deepEqual(t.rows.slice(1).map((r) => r.cells[0]!.text), b.rows.map((r) => r.name + (r.kind === 'fund' && r.marker ? r.marker : '')));
    // §2.3, brief 7.3: every column centred except Instrument Name.
    for (const row of t.rows.slice(1)) {
      assert.equal(row.cells[0]!.align, 'l');
      for (const c of row.cells.slice(1)) assert.equal(c.align, 'ctr');
    }
    for (const c of t.rows[0]!.cells) assert.equal(c.align, 'ctr');
    // KI-034: the footnote opens with the bucket's caption, its plan and its own data's date; the returns note next.
    assert.ok(foot(s).startsWith(`${b.title}. ${RETURNS_NOTE}`), foot(s));
    assertContentArea(s);
    assertLint(s);
  });
  assert.deepEqual(vm.buckets[0]!.leadHeads, ['Inception', 'AUM (Cr.)']);
  assert.deepEqual(vm.buckets[0]!.tailHeads, ['Large Cap', 'Mid Cap', 'Small Cap', 'Others']);
  assert.deepEqual(vm.buckets[2]!.tailHeads, ['YTM', 'Avg Mat (yrs)', 'Mod Dur (yrs)']);
  // Q-45: the equity groups in the brief's order; no 2Y on Debt MF only.
  const eq = inv.slides[0]!.tables[0]!;
  const groups = eq.rows.filter((r) => r.cells[0]!.fill === 'DBC8B2').map((r) => r.cells[0]!.text);
  assert.deepEqual(groups, ['Large Cap Funds', 'Diversified Funds', 'Mid Cap Funds', 'Small Cap Funds']);
  // W-133 (D84 (a), the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the
  // Thematic and Sectoral Funds group holds only the unmatched Sample Unknown Opportunities Fund, so it is no longer
  // drawn (before: its group row and its benchmark row, with no fund row); its fund is named in the notes.
  assert.ok(!inv.slides[2]!.tables[0]!.rows[0]!.cells.some((c) => c.text === '2Y'), 'Debt MF has no 2Y');
  assert.ok(inv.slides[3]!.tables[0]!.rows[0]!.cells.some((c) => c.text === '2Y'), 'PMS keeps 2Y');
  // §2.3: a benchmark row honey, italic, brown; a negative red.
  const bench = eq.rows.find((r) => r.cells[0]!.text === 'NIFTY 100 - TRI')!;
  assert.equal(bench.cells[0]!.fill, 'FFF8E1');
  assert.ok(bench.cells[0]!.runs.every((r) => r.italic && r.colour === '5C3E17'));
  // Every negative figure of every table, so it follows the month's data: the equity table's benchmark rows had one in
  // October and November 2026 and none on 15 Dec 2026.
  const negatives = inv.slides.flatMap((s) => s.tables[0]!.rows.slice(1).flatMap((r) => r.cells.slice(1))).filter((c) => /^-[0-9]/.test(c.text));
  assert.ok(negatives.length > 0, 'a table has a negative figure');
  for (const c of negatives) assert.equal(c.runs[0]!.colour, '931621', c.text);
  // Cross-output: every figure is the view-model's string.
  for (const f of result.figures) {
    const [, row, col] = f.cell.split(':').map(Number) as [number, number, number];
    const r = vm.buckets.find((b) => b.key === f.bucket)!.rows[f.row]!;
    const d = r.kind === 'group' ? null : r.cells[f.tenor]!;
    assert.equal(inv.slides[f.page - 1]!.tables[0]!.rows[row]!.cells[col]!.text, d!.text + (d!.marker ?? ''));
  }
  // A dash is alone in its cell, and its status is in the footnote.
  const dash = eq.rows.find((r) => r.cells.some((c) => c.text === MISSING_MARKER))!;
  assert.ok(dash);
  assert.ok(foot(inv.slides[0]!).includes('A dash marks a figure that is missing: not available in supplied data.'));
});

test('Direct: the MF footnotes carry the Direct plans and their own date (KI-034)', async () => {
  const vm = buildPerformanceVM(RES, 'direct');
  const { inv } = await deckOf((p) => renderC22(p, vm, opts));
  assert.ok(foot(inv.slides[0]!).startsWith(`Equity MF, Direct plans, as on ${embeddedDayText('MF_PERF_DIRECT')}.`));
  // W-43b (F3): the page's label says which plan's returns it shows; the row names stay the view-model's.
  assert.equal(label(inv.slides[0]!), `Equity MF, Direct plans, as on ${embeddedDayText('MF_PERF_DIRECT')}`);
  assert.deepEqual(inv.slides[0]!.tables[0]!.rows.slice(1).map((r) => r.cells[0]!.text), vm.buckets[0]!.rows.map((r) => r.name + (r.kind === 'fund' && r.marker ? r.marker : '')));
  assert.ok(foot(inv.slides[3]!).startsWith(`PMS, as on ${tableDayText('pms')}.`));
});

test('KI-073, AC-11: a benchmark series not in the data is the note, never an all-dash row', async () => {
  const res = structuredClone(RES);
  const g = res.regular[0]!.groups[0]!;
  g.missingBenchmarks = [...g.missingBenchmarks, 'Synthetic Large Cap Index TRI'];
  g.benchmarks = [];
  const vm = buildPerformanceVM(res, 'regular');
  const { inv } = await deckOf((p) => renderC22(p, vm, opts));
  const s = inv.slides[0]!;
  const text = `${foot(s)} ${s.notes}`;
  assert.ok(text.includes('Benchmark returns not in the data, so not shown: Synthetic Large Cap Index TRI (Large Cap Funds).'), text);
  for (const sl of inv.slides) {
    for (const row of sl.tables[0]!.rows.slice(1)) {
      const figs = row.cells.slice(1);
      if (figs.every((c) => c.text === '')) continue; // a group row
      assert.ok(!figs.every((c) => c.text === MISSING_MARKER), `an all-dash row: ${row.cells[0]!.text}`);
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
  const eqSlides = inv.slides.filter((s) => label(s).startsWith('Equity MF'));
  assert.ok(eqSlides.length >= 2);
  assert.deepEqual(eqSlides.map((s) => s.shapes.find((o) => o.name === 'chrome title')!.text), eqSlides.map((_s, i) => `PERFORMANCE (${i + 1}/${eqSlides.length})`));
  assert.equal(label(eqSlides[1]!), `Equity MF, Regular plans, as on ${embeddedDayText('MF_PERF')} (continued)`);
  // W-43b (F4): a continuation page's first row is its group row repeated; without it, every view-model row once.
  const all = eqSlides.flatMap((s, i) => s.tables[0]!.rows.slice(i === 0 ? 1 : 2).map((r) => r.cells[0]!.text));
  assert.deepEqual(all, vm.buckets[0]!.rows.map((r) => r.name));
  for (const s of eqSlides) {
    const rows = s.tables[0]!.rows;
    assert.notEqual(rows[rows.length - 1]!.cells[0]!.fill, 'DBC8B2', 'a group row ends a page');
    assert.equal(rows[0]!.cells[0]!.text, 'Instrument Name', 'the header on every page');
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
    for (const s of inv.slides.filter((x) => label(x).startsWith('Equity MF'))) {
      const rows = s.tables[0]!.rows;
      assert.notEqual(rows[rows.length - 1]!.cells[0]!.fill, 'DBC8B2', `${k} funds: slide ${s.index} ends with the group row ${rows[rows.length - 1]!.cells[0]!.text}`);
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
  const eqSlides = inv.slides.filter((s) => label(s).startsWith('Equity MF'));
  assert.ok(eqSlides.length >= 2);
  const GROUP = 'DBC8B2';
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
    title: 'Synthetic', logo: null, artwork: null, coverText: null, mode: 'preview' as const, previewMarker: MARKER, disclaimer: null,
    content: { 'C-22': c22Renderer(vm, cambria) }, now: NOW,
  };
  const one = await buildDeckFromIds(m, ['C-22', 'C-05'], o, lib);
  const two = await buildDeckFromIds(m, ['C-22', 'C-05'], o, lib);
  assert.deepEqual(one.bytes, two.bytes);
  const inv = await slideInventory(one.bytes, lib.JSZip);
  const c22 = inv.slides.filter((s) => s.shapes.some((x) => x.name === C22_NAMES.table));
  assert.equal(c22.length, vm.buckets.length);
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
