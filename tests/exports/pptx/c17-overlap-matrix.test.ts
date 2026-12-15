// covers: E-59 DA-14 KI-002 KI-401 KI-402
// C-17 overlap matrix (A33, plan M4c). Known answers by hand (tests/exports/xlsx/analytics-sample.ts): funds A and B have one
// company in common, Infosys, min(40, 20) = 20.00%: the pair prints 20.00% and takes the 15% to under 35% fill. Fills of the
// deck design system (§2.1) on the owner's cut-offs of 7 Dec 2026, 15, 35 and 50 (the screen's, W-85): 14.99% under 15;
// 34.99% the 15 to 35 fill; 35.00% the 35 to 50 fill; 50.00% the top fill; the diagonal its own fill. A matrix of 12 funds
// runs over two blocks of columns, no fund or pair dropped. W-85: the list of the hybrid funds ticked is on the
// slide, by name, or by count when 30 hybrid funds' names do not fit.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../xlsx/analytics-sample.ts';
import { selectOverlap } from '../../../app/src/engine/overlap.ts';
import { buildOverlapVM } from '../../../app/src/views/overlap.ts';
import type { OverlapCellVM, OverlapVM } from '../../../app/src/views/overlap-vm.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { notCoveredSentence, C17_BANDS, C17_DIAGONAL, C17_INDEX_LINE, C17_LEGEND_LEAD, c17Fill, c17Included, hybridNotePointer, renderC17 } from '../../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import { assertContentArea, assertLint, deckOf, lib, MARKER } from './sheet-deck.ts';

const s = sample();
const family = s.lt.scopes.find((x) => x.basis.key === 'family')!;
function vmOf(): OverlapVM {
  const all = family.overlap.funds.map((f) => f.index);
  return buildOverlapVM({ result: family.overlap, selection: selectOverlap(family.overlap, { selected: all, thresholdPct: 0 }), holdings: s.review.holdings, unit: 'crore' });
}
const draw = (vm: OverlapVM) => deckOf((pptx) => renderC17(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' }));
const pctCell = (v: number): Pick<OverlapCellVM, 'kind' | 'figure'> => ({ kind: 'pair', figure: { key: 'k', value: { kind: 'value', v, unit: 'pct', prov: { sources: [], method: 'test' } }, shown: { kind: 'value', v, unit: 'pct', prov: { sources: [], method: 'test' } }, display: { text: `${v.toFixed(2)}%`, marker: null, footnoteStatus: null, negative: false }, notes: [] } });

/** The view-model with `n` funds: the real pair cell copied into every pair (labels made up), for the pagination test. */
function wide(vm: OverlapVM, n: number): OverlapVM {
  const pair = vm.matrix.cells[0]!.find((c) => c.kind === 'pair')!;
  const self = vm.matrix.cells[0]!.find((c) => c.kind === 'self')!;
  const f0 = vm.funds[0]!;
  const funds = Array.from({ length: n }, (_x, i) => ({ ...f0, index: i, number: i + 1, label: `Made Up Fund ${i + 1}`, selected: true }));
  const cells = funds.map((_r, r) => funds.map((_c, c) => (r === c ? { ...self, key: `overlap.cell.${r}.${c}`, row: r, col: c } : { ...pair, key: `overlap.cell.${r}.${c}`, row: r, col: c, figure: { ...pair.figure!, key: `overlap.cell.${r}.${c}` } })));
  return { ...vm, funds, matrix: { fundIndexes: funds.map((f) => f.index), cells }, pairs: [] };
}

describe('C-17 overlap matrix', () => {
  test('bands of the deck design system: 14.99 / 34.99 / 35.00 / 50.00 and the diagonal', () => {
    assert.equal(c17Fill(pctCell(14.99)), C17_BANDS[0].fill);
    assert.equal(c17Fill(pctCell(34.99)), C17_BANDS[1].fill);
    assert.equal(c17Fill(pctCell(35)), C17_BANDS[2].fill);
    assert.equal(c17Fill(pctCell(50)), C17_BANDS[3].fill);
    // W-62b follow-up 2: read as printed: 34.996 prints 35.00% and takes the 35 to under 50 fill; 34.994 prints 34.99%.
    assert.equal(c17Fill(pctCell(34.996)), C17_BANDS[2].fill);
    assert.equal(c17Fill(pctCell(34.994)), C17_BANDS[1].fill);
    assert.equal(c17Fill(pctCell(14.996)), C17_BANDS[1].fill);
    assert.equal(c17Fill({ kind: 'self', figure: null }), C17_DIAGONAL);
    assert.equal(c17Fill({ kind: 'pair', figure: { ...pctCell(1).figure!, value: { kind: 'missing', status: 'not available', reason: 'x' } as never } }), null);
  });

  test('A and B: 20.00% with the 15 to 35 fill; numbered funds; legend under the matrix; the index line and the largest pair on the slide', async () => {
    const vm = vmOf();
    assert.ok(c17Included(vm));
    const { inv, result } = await draw(vm);
    assert.equal(result.pages, 1);
    const sl = inv.slides[0]!;
    const m = sl.tables.find((t) => t.name === 'C-17 matrix')!;
    const texts = m.rows.flatMap((r) => r.cells.map((c) => c.text));
    assert.ok(texts.includes('20.00%') && texts.includes('100.00%'), texts.join(' | '));
    assert.ok(m.rows.slice(1).every((r, i) => r.cells[0]!.text.startsWith(`${i + 1}. `)));
    const pair = result.fills.find((f) => f.key !== undefined && vm.matrix.cells.flat().find((c) => c.key === f.key)?.kind === 'pair')!;
    assert.equal(pair.fill, C17_BANDS[1].fill);
    const legend = sl.tables.find((t) => t.name === 'C-17 legend')!;
    assert.equal(legend.rows[0]!.cells[0]!.text, C17_LEGEND_LEAD);
    // W-115d1a re-pin (D150 (M3), D151; ticket check 27 amendment 4): no pointer to the screen; the labels state the cut-offs
    assert.equal(C17_LEGEND_LEAD, 'Colours on this slide:');
    // W-62b follow-up 3: the legend names the diagonal's fill; no ".." anywhere on the slide.
    assert.equal(legend.rows[0]!.cells.at(-1)!.text, 'The same fund');
    assert.equal(legend.rows[0]!.cells.at(-1)!.fill, C17_DIAGONAL.slice(1));
    assert.ok(!sl.shapes.some((o) => /[^.][.][.](?![.])/.test(o.text)), 'no double full stop');
    assert.ok(legend.y >= m.y + m.h, 'the legend sits under the matrix');
    const foot = sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-17 notes').map((o) => o.text).join(' ');
    for (const t of ['Family.', C17_INDEX_LINE, 'Largest pair: funds 1 and 2, 20.00%.']) assert.ok(foot.includes(t), `${t} in ${foot}`);
    assert.ok(!/E-131/.test(foot));
    assertContentArea(sl);
    assertLint(sl);
    assert.ok(sl.xml.includes(MARKER));
  });

  test('12 funds: two blocks of columns, every pair printed once, every slide marked and in the content area', async () => {
    const vm = wide(vmOf(), 12);
    const { inv, result } = await draw(vm);
    assert.ok(result.pages >= 2);
    assert.equal(result.figures.length, 12 * 11, 'every pair cell, the diagonal carries no figure');
    assert.equal(new Set(result.figures.map((f) => f.key)).size, 12 * 11);
    for (const sl of inv.slides) { assertContentArea(sl); assert.ok(sl.xml.includes(MARKER)); }
  });

  test('W-62b F-B1: forced overflow: the gross basis and the coverage stay on the slide; the extra notes go to the slide notes', async () => {
    const vm = vmOf();
    const long = Array.from({ length: 12 }, (_x, i) => ({ id: `extra-${i}`, text: `A long synthetic note number ${i} that has nothing to do with any figure on this slide and only fills the footnote.` }));
    const nc = { key: 'overlap.notcovered.x', holdingId: 'x' as never, label: 'Made Up Debt Fund', cmv: vm.matrix.cells[0]![1]!.figure!, reason: 'no company list' };
    const v2: OverlapVM = { ...vm, notCovered: [nc], notes: [...vm.notes.filter((n) => n.id !== 'not-covered'), { id: 'not-covered', text: 'Funds held without a company list are not in the matrix and are in no percentage here; they are not at 0% overlap.' }, ...long] };
    const { inv } = await draw(v2);
    for (const sl of inv.slides) {
      const onSlide = sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-17 notes').map((o) => o.text).join(' ');
      assert.ok(onSlide.includes(vm.measureNote), 'the gross basis on the slide');
      assert.ok(onSlide.includes(notCoveredSentence(v2)), 'the coverage on the slide');
      assert.ok(sl.notes.includes('A long synthetic note number 11'), 'the general notes overflow to the slide notes');
      assertContentArea(sl);
    }
  });

  test('W-62b follow-up 4: laying out 300 funds costs no more than its cells against 150 funds (the renderer, before the file is written); every pair printed once', (t) => {
    // CPU time of this process, not wall time: the full suite runs test files side by side.
    // KI-448: the limit is a RATIO, not a fixed number of seconds. A fixed 5 s failed on a busy machine with the
    // renderer unchanged, because other jobs slow every size alike. 300 funds have 4.01 times the pair cells of 150;
    // a layout whose cost grows faster than its cells (the search per cell this test was written against: 8 times and
    // more) fails the ratio. The wide absolute bound only catches a renderer that is slow at every size.
    const cpuOf = (n: number): { ms: number; figures: number } => {
      const vm = wide(vmOf(), n);
      const pptx = new lib.PptxGenJS();
      const t0 = process.cpuUsage();
      const r = renderC17(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' });
      const used = process.cpuUsage(t0);
      return { ms: (used.user + used.system) / 1000, figures: r.figures.length };
    };
    cpuOf(60); // warm-up: the first call pays for compilation
    const half = Math.min(cpuOf(150).ms, cpuOf(150).ms);
    const first = cpuOf(300);
    const full = Math.min(first.ms, cpuOf(300).ms);
    t.diagnostic(`150 funds ${Math.round(half)} ms, 300 funds ${Math.round(full)} ms, ratio ${(full / half).toFixed(2)}`);
    assert.ok(full < 6.5 * half, `300 funds ${Math.round(full)} ms against 150 funds ${Math.round(half)} ms: ratio ${(full / half).toFixed(2)}, cells 4.01`);
    assert.ok(full < 20000, `${Math.round(full)} ms`);
    assert.equal(first.figures, 300 * 299);
  });

  test('W-85: the list of the hybrid funds follows the measure sentence on the slide; 30 ticked hybrid funds: by count, the names in the notes', async () => {
    const vm = vmOf();
    const named: OverlapVM = { ...vm, hybridNote: `This applies to: 2. ${vm.funds[1]!.label}.`, hybridFundIndexes: [1] };
    const { inv } = await draw(named);
    const on = inv.slides[0]!.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-17 notes').map((o) => o.text).join(' ');
    assert.ok(on.includes(vm.measureNote) && on.includes(named.hybridNote!), on);
    assertContentArea(inv.slides[0]!);
    const w = wide(vm, 30);
    const of30 = (suffix: string): OverlapVM => ({ ...w, hybridNote: `This applies to: ${w.funds.map((f) => `${f.number}. ${f.label}${suffix}`).join('; ')}.`, hybridFundIndexes: w.funds.map((f) => f.index) });
    /* 30 ticked hybrid funds with short names: the names fit and stay on the slide, the matrix in the content area */
    const fits = of30(' With A Long Synthetic Hybrid Name');
    for (const sl of (await draw(fits)).inv.slides) {
      const t = sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-17 notes').map((o) => o.text).join(' ');
      assert.ok(t.includes(fits.hybridNote!), t);
      assertContentArea(sl);
    }
    /* names too long for the note box: the pointer on the slide, the names in the notes under it */
    const long = ` ${'With A Very Long Synthetic Hybrid Scheme Name '.repeat(5)}Regular Growth`;
    for (const sl of (await draw(of30(long))).inv.slides) {
      const t = sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-17 notes').map((o) => o.text).join(' ');
      assert.ok(t.includes(hybridNotePointer(30)) && !t.includes('30. Made Up Fund 30'), t);
      assert.ok(sl.notes.includes(`30. Made Up Fund 30${long}`), 'the names in the notes under the slide');
      assertContentArea(sl);
    }
    assert.equal(hybridNotePointer(30), `This applies to 30 funds of the matrix, named in the notes under this slide.`);
    assert.equal(hybridNotePointer(1), `This applies to 1 fund of the matrix, named in the notes under this slide.`);
  });

  test('fewer than two funds ticked: no slide', () => {
    const vm = vmOf();
    assert.equal(c17Included({ ...vm, matrix: { fundIndexes: [0], cells: [[vm.matrix.cells[0]![0]!]] } }), false);
    assert.equal(c17Included(null), false);
  });
});
