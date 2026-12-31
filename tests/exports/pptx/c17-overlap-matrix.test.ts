// covers: E-59 DA-14 KI-002 KI-401 KI-402
// C-17 overlap matrix on one slide (CR-0038). Known answers by hand (tests/exports/xlsx/analytics-sample.ts): funds A and B have one
// company in common, Infosys, min(40, 20) = 20.00%: the pair prints 20.00% and takes the 15% to under 35% fill. Fills on the owner's
// cut-offs of 7 Dec 2026, 15, 35 and 50 (the screen's, W-85): 14.99% under 15; 34.99% the 15 to 35 fill; 35.00% the 35 to 50 fill;
// 50.00% the top fill; the diagonal its own fill. Equity funds only; one slide holds 22; beyond that the largest by value and
// the pair with the highest overlap, and the footnote says how many of how many.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { sample } from '../xlsx/analytics-sample.ts';
import { selectOverlap } from '../../../app/src/engine/overlap.ts';
import { buildOverlapVM } from '../../../app/src/views/overlap.ts';
import type { OverlapCellVM, OverlapVM } from '../../../app/src/views/overlap-vm.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { colour, contrastRatio } from '../../../app/src/exports/pptx/chrome.ts';
import { C17_BANDS, C17_DARK, C17_DIAGONAL, C17_LEGEND, c17Capacity, c17Fill, c17Grid, c17Included, c17Renderer, renderC17 } from '../../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';

const s = sample();
const family = s.lt.scopes.find((x) => x.basis.key === 'family')!;
function vmOf(): OverlapVM {
  const all = family.overlap.funds.map((f) => f.index);
  return buildOverlapVM({ result: family.overlap, selection: selectOverlap(family.overlap, { selected: all, thresholdPct: 0 }), holdings: s.review.holdings, unit: 'crore' });
}
const footOf = (s: Slide): string => s.shapes.find((x) => x.name === 'chrome footnote')!.text;
const matrixOf = (sl: Slide) => sl.tables.find((t) => t.name === 'C-17 matrix')!;
const draw = (vm: OverlapVM) => deckOf((pptx) => renderC17(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' }));
const pctCell = (v: number): Pick<OverlapCellVM, 'kind' | 'figure'> => ({ kind: 'pair', figure: { key: 'k', value: { kind: 'value', v, unit: 'pct', prov: { sources: [], method: 'test' } }, shown: { kind: 'value', v, unit: 'pct', prov: { sources: [], method: 'test' } }, display: { text: `${v.toFixed(2)}%`, marker: null, footnoteStatus: null, negative: false }, notes: [] } });

/** The view-model with `n` funds: the real pair cell copied into every pair (labels made up), fund 1 the largest. */
function wide(vm: OverlapVM, n: number): OverlapVM {
  const pair = vm.matrix.cells[0]!.find((c) => c.kind === 'pair')!;
  const self = vm.matrix.cells[0]!.find((c) => c.kind === 'self')!;
  const f0 = vm.funds[0]!;
  const funds = Array.from({ length: n }, (_x, i) => ({ ...f0, index: i, number: i + 1, label: `Made Up Fund ${i + 1}`, selected: true, cmv: { ...f0.cmv, value: { kind: 'value' as const, v: n - i, unit: 'crore', prov: { sources: [], method: 'test' } } as never } }));
  const cells = funds.map((_r, r) => funds.map((_c, c) => (r === c ? { ...self, key: `overlap.cell.${r}.${c}`, row: r, col: c } : { ...pair, key: `overlap.cell.${r}.${c}`, row: r, col: c, figure: { ...pair.figure!, key: `overlap.cell.${r}.${c}` } })));
  return { ...vm, funds, matrix: { fundIndexes: funds.map((f) => f.index), cells }, pairs: [], hybridFundIndexes: [], notCovered: [] };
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

  test('CR-0042: the diagonal is a grey, outside the scale; the bands get darker by a visible step, and the legend shows the same fills', () => {
    const rgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    assert.equal(new Set(rgb(C17_DIAGONAL)).size, 1, 'a neutral grey');
    const fills = C17_BANDS.map((b) => b.fill);
    for (const f of fills) assert.ok(new Set(rgb(f)).size > 1, 'no band is grey');
    fills.slice(1).forEach((f, i) => assert.ok(contrastRatio(fills[i]!, f) >= 1.3, `${fills[i]} to ${f}: ${contrastRatio(fills[i]!, f)}`));
    assert.ok(contrastRatio(fills[2]!, fills[3]!) >= 1.8, 'the two top bands');
    for (const f of [...fills, C17_DIAGONAL]) assert.ok(Math.max(contrastRatio(f, colour('textBody')), contrastRatio(f, colour('white'))) >= 4.5, `a figure reads on ${f}`);
    assert.deepEqual(C17_LEGEND.map((l) => l.fill), [...fills, C17_DIAGONAL]);
  });

  test('CR-0042: "100.00%" keeps air in its cell, and the names are whole, where a size up to two points smaller gives both', () => {
    const names = Array.from({ length: 12 }, (_x, i) => `${i + 1}. A Made Up Large Cap Fund-Reg(G)`);
    const g = c17Grid(12, names, cambria)!;
    assert.ok(g.percent && g.colW - cambria.width('100.00%', g.size, false) >= 6.9, `${g.colW} at ${g.size}`);
    for (const n of names) assert.ok(cambria.width(n, g.size, false) <= g.nameW - 11, n);
  });

  test('A and B: 20.00% with the 15 to 35 fill; numbered funds and columns; the legend once, above; every cell bordered; the dark panel', async () => {
    const vm = vmOf();
    assert.ok(c17Included(vm));
    const { inv, result } = await draw(vm);
    assert.equal(result.pages, 1);
    const sl = inv.slides[0]!;
    assert.equal(sl.shapes.find((o) => o.name === 'chrome title')!.text, 'OVERLAP MATRIX');
    const m = matrixOf(sl);
    assert.deepEqual(m.rows[0]!.cells.map((c) => c.text), ['Fund', '1', '2']);
    assert.deepEqual(m.rows.slice(1).map((r) => r.cells.slice(1).map((c) => c.text)), [['100.00%', '20.00%'], ['20.00%', '100.00%']]);
    assert.ok(m.rows.slice(1).every((r, i) => r.cells[0]!.text === `${i + 1}. ${vm.funds[i]!.label}`));
    assert.equal(m.rows[1]!.cells[2]!.fill, C17_BANDS[1].fill.slice(1));
    assert.equal(m.rows[1]!.cells[1]!.fill, C17_DIAGONAL.slice(1));
    assert.equal(m.rows[0]!.cells[0]!.fill, C17_DARK.ground.slice(1));
    for (const r of m.rows) for (const c of r.cells) for (const e of ['L', 'R', 'T', 'B'] as const) assert.deepEqual(c.borders[e], { width: 0.5, colour: C17_DARK.line.slice(1) });
    const legend = sl.shapes.filter((o) => o.name === 'C-17 legend');
    assert.equal(legend.length, 1);
    for (const b of C17_LEGEND) assert.ok(legend[0]!.text.includes(b.label), b.label);
    assert.ok(legend[0]!.y + legend[0]!.h <= m.y + 0.1);
    assert.equal(sl.tables.length, 1);
    assert.equal(cambria.lines(footOf(sl), 8, false, 931), 1, 'a footnote of one line');
    assert.ok(footOf(sl).includes('20.00%'), footOf(sl));
    assert.equal(sl.notes, '');
    assertContentArea(sl);
    assertLint(sl);
    assert.ok(sl.xml.includes(MARKER));
  });

  test('every count of funds one slide holds: all of them, each pair once, at no less than the least size, long names cut', async () => {
    const most = c17Capacity(cambria);
    assert.equal(most, 22);
    for (const n of [3, 8, 14, most]) {
      const vm = wide(vmOf(), n);
      const { inv, result } = await draw({ ...vm, funds: vm.funds.map((f) => ({ ...f, label: `${f.label} ${'Of A Very Long Synthetic Name '.repeat(6)}`.trim() })) });
      assert.deepEqual([result.pages, result.shown, result.of], [1, n, n]);
      assert.equal(new Set(result.figures.map((f) => f.key)).size, n * (n - 1));
      const m = matrixOf(inv.slides[0]!);
      assert.equal(m.rows.length, n + 1);
      for (const r of m.rows.slice(1)) assert.ok(r.cells[0]!.text.endsWith('...'), r.cells[0]!.text);
      for (const r of m.rows) for (const c of r.cells) for (const x of c.runs) assert.ok(x.size! >= 9, `${n}: ${x.size}`);
      assert.ok(!footOf(inv.slides[0]!).startsWith('Showing'));
      assertContentArea(inv.slides[0]!);
    }
    assert.ok(c17Grid(most, ['1. A name'], cambria) && !c17Grid(most + 1, ['1. A name'], cambria));
  });

  test('more funds than the slide holds: the largest by value and the pair with the highest overlap, and the footnote counts both', async () => {
    const n = c17Capacity(cambria) + 8;
    const vm = wide(vmOf(), n);
    // The two smallest funds overlap the most.
    const top = pctCell(61.5).figure!;
    for (const [r, c] of [[n - 2, n - 1], [n - 1, n - 2]] as const) vm.matrix.cells[r]![c] = { ...vm.matrix.cells[r]![c]!, figure: { ...top, key: `overlap.cell.${r}.${c}` } };
    const { inv, result } = await draw(vm);
    assert.deepEqual([result.pages, result.shown, result.of], [1, 22, n]);
    const names = matrixOf(inv.slides[0]!).rows.slice(1).map((r) => r.cells[0]!.text);
    assert.deepEqual([names[0], names[19], names[20], names[21]], ['1. Made Up Fund 1', '20. Made Up Fund 20', `21. Made Up Fund ${n - 1}`, `22. Made Up Fund ${n}`]);
    assert.ok(footOf(inv.slides[0]!).startsWith(`Showing 22 of ${n} equity funds with a company list, the largest by value and the pair with the highest overlap.`), footOf(inv.slides[0]!));
    // The highest pair among the largest: the plain sentence.
    const plain = await draw(wide(vmOf(), n));
    assert.ok(footOf(plain.inv.slides[0]!).startsWith(`Showing 22 of ${n} equity funds with a company list, the largest by value.`));
  });

  test('CR-0038: the hybrid funds are not in the deck\'s matrix; with fewer than two equity funds every fund stays and the measure is said', async () => {
    const vm = wide(vmOf(), 4);
    const mixed = await draw({ ...vm, hybridFundIndexes: [1] });
    assert.deepEqual(matrixOf(mixed.inv.slides[0]!).rows.slice(1).map((r) => r.cells[0]!.text), ['1. Made Up Fund 1', '2. Made Up Fund 3', '3. Made Up Fund 4']);
    // M1 of review V-230, D306: the highest overlap names its basis, and the funds left out are counted
    const foot = footOf(mixed.inv.slides[0]!);
    assert.match(foot, /^Highest overlap among the equity funds: Made Up Fund \d and Made Up Fund \d at 20\.00%\. 1 hybrid fund is not shown\./);
    assert.ok(footOf((await draw({ ...wide(vmOf(), 5), hybridFundIndexes: [1, 3] })).inv.slides[0]!).includes(' 2 hybrid funds are not shown.'));
    // The closest pair is the equity funds' own, whatever a hybrid fund overlaps.
    const near = wide(vmOf(), 4);
    for (const [r, c] of [[0, 1], [1, 0]] as const) near.matrix.cells[r]![c] = { ...near.matrix.cells[r]![c]!, figure: { ...pctCell(61.5).figure!, key: `overlap.cell.${r}.${c}` } };
    const own = footOf((await draw({ ...near, hybridFundIndexes: [1] })).inv.slides[0]!);
    assert.ok(own.startsWith('Highest overlap among the equity funds: ') && own.includes('20.00%') && !own.includes('61.50%'), own);
    const post = await deckOf((p) => c17Renderer({ ...vm, hybridFundIndexes: [1] }, 'Family', cambria, undefined, { title: '', lead: [] })(p, { id: 'C-17:post' } as never, { logo: null, previewMarker: MARKER } as never));
    assert.match(footOf(post.inv.slides[0]!), /^Highest overlap among the equity funds: .* 1 hybrid fund is not shown\./);
    const all = await draw({ ...vm, hybridFundIndexes: [1, 2, 3] });
    assert.ok(footOf(all.inv.slides[0]!).startsWith('Highest overlap: '), 'every fund is in it');
    assert.doesNotMatch(footOf(all.inv.slides[0]!), /not shown/);
    assert.equal(matrixOf(all.inv.slides[0]!).rows.length, 5);
    assert.ok(footOf(all.inv.slides[0]!).includes(vm.measureNote), footOf(all.inv.slides[0]!));
  });

  test('funds without a company list are counted, not named; nothing goes to the slide notes', async () => {
    const vm = vmOf();
    const nc = { key: 'overlap.notcovered.x', holdingId: 'x' as never, label: 'Made Up Debt Fund', cmv: vm.matrix.cells[0]![1]!.figure!, reason: 'no company list' };
    const sl = (await draw({ ...vm, notCovered: [nc] })).inv.slides[0]!;
    assert.ok(footOf(sl).includes('1 other holding has no company list and is not shown.') && !footOf(sl).includes('Made Up Debt Fund'), footOf(sl));
    assert.equal(sl.notes, '');
  });

  test('CR-0076: where an arbitrage fund is held the footnote says once that they are left out, also on the proposed slide; without one it says nothing of them', async () => {
    const said = 'Arbitrage funds are left out: their shares are counted as cash.';
    const vm = { ...vmOf(), arbitrageNote: said };
    const now = footOf((await draw(vm)).inv.slides[0]!);
    assert.equal(now.split(said).length - 1, 1, now);
    const post = await deckOf((p) => c17Renderer(vm, 'Family', cambria, undefined, { title: '', lead: [] } as never)(p, { id: 'C-17:post' } as never, { logo: null, previewMarker: MARKER } as never));
    assert.equal(footOf(post.inv.slides[0]!).split(said).length - 1, 1);
    assert.doesNotMatch(footOf((await draw(vmOf())).inv.slides[0]!), /arbitrage/i);
  });

  test('the proposed portfolio: the same slide, "(PROPOSED)" in the title', async () => {
    const { inv } = await deckOf((pptx) => c17Renderer(vmOf(), 'Family', cambria, undefined, { title: '', lead: ['Synthetic lead sentence.'] } as never)(pptx, { id: 'C-17:post' } as never, { logo: null, previewMarker: MARKER } as never));
    assert.deepEqual([inv.slides.length, inv.slides[0]!.shapes.find((o) => o.name === 'chrome title')!.text], [1, 'OVERLAP MATRIX (PROPOSED)']);
  });

  test('fewer than two funds ticked: no slide', () => {
    const vm = vmOf();
    assert.equal(c17Included({ ...vm, matrix: { fundIndexes: [0], cells: [[vm.matrix.cells[0]![0]!]] } }), false);
    assert.equal(c17Included(null), false);
  });
});
