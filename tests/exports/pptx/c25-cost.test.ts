// covers: E-60 U-27 OD-9
// C-25 Portfolio cost analysis (W-175): the slide prints section 9's view-model (views/cost-vm.ts `slide`) cell for cell; a
// long name wraps and is never cut; many schemes page with the header and the grand total on every page and a group
// never left without a row (CR-0039: as the holdings sheet); a book with no priced scheme still gives one page with the total; and the screen
// deck carries C-25 with the plan and distributor chosen in section 9. Invented names.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import { portfolioCost, type ErTable } from '../../../app/src/engine/cost.ts';
import { buildCostVM, COST_SLIDE_COLS, type CostVM } from '../../../app/src/views/cost-vm.ts';
import { C25_NAMES, renderC25 } from '../../../app/src/exports/pptx/components/C-25-cost-analysis.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { footnoteLines } from '../../helpers/deck-checks.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { stripTop } from '../../../app/src/exports/pptx/client-table.ts';
import { assertContentArea, assertLint, deckOf, spaced } from './sheet-deck.ts';

const present = (v: number) => ({ kind: 'value' as const, v, unit: 'crore' });
let n = 0;
/** A holding as the engine reads it (only the fields engine/cost.ts reads are meaningful). */
function h(name: string, cmv: number, o: { key?: string; cls?: 'MF' | 'PMS' | 'AIF' | 'EQUITY'; dist?: string; cat?: string } = {}): Holding {
  n++;
  return {
    id: `h${n}` as HoldingId, instrumentName: name, categoryLabel: o.cat ?? 'Flexi Cap Fund', distributorLabel: o.dist ?? 'Vela Adviser North',
    inclusion: { status: 'included' }, cmv: present(cmv),
    instrument: o.cls ? { productClass: o.cls, nameKey: name, ...(o.key ? { vendorKey: o.key } : {}), resolution: { method: 'name-match', confidence: o.key ? 'exact' : 'unmatched' } } : null,
  } as unknown as Holding;
}
const TABLE: ErTable = { 'Kappa Flexi Cap Fund-Reg(G)': { r: 0.0175, d: 0.0065 }, 'Lambda Liquid Fund-Reg(G)': { r: 0.0025, d: 0.0015 } };
const vmOf = (hs: Holding[], dist: string | null = null): CostVM => buildCostVM(portfolioCost(hs, { plan: 'regular', distributor: dist, overrides: {} }, TABLE));
const tableText = (s: Slide): string[][] => s.tables.find((t) => t.name === C25_NAMES.table)!.rows.map((r) => r.cells.map((c) => c.text));
const costTable = (s: Slide) => s.tables.find((t) => t.name === C25_NAMES.table)!;
const HEAD = COST_SLIDE_COLS('crore');
const slideCells = (vm: CostVM): string[][] => vm.slide.rows.map((r) => (r.kind === 'group' ? [r.label, '', '', '', ''] : [...r.cells]));

describe('C-25: the Portfolio cost slide', () => {
  test('cell for cell the view-model: tiles, header, groups, subtotals, the total; a scheme with no ratio is not given, left out of the average, with its sentence (OD-9, CR-0036, CR-0068)', async () => {
    const hs = [
      h('Kappa Flexi Cap Fund-Reg(G)', 0.6, { cls: 'MF', key: 'Kappa Flexi Cap Fund-Reg(G)' }),
      h('Lambda Liquid Fund-Reg(G)', 0.3, { cls: 'MF', key: 'Lambda Liquid Fund-Reg(G)', cat: 'Liquid' }),
      h('Orion Value PMS', 0.5, { cls: 'PMS', key: 'Orion Value PMS', cat: 'Multi Cap' }),
      h('Unmatched Sigma Fund', 0.1),
    ];
    const vm = vmOf(hs);
    // hand-worked: (0.0175 x 0.6 + 0.0025 x 0.3 + 0.015 x 0.5) / 1.4 = 0.01875 / 1.4 = 133.93 bps on 1.4 of 1.5 Cr
    assert.equal(vm.slide.kpis[0]!.text, '134 bps', 'CR-0043: whole basis points');
    const { inv, result } = await deckOf((pptx) => renderC25(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
    assert.equal(result.pages, 1);
    const s = inv.slides[0]!;
    assertContentArea(s);
    assertLint(s);
    const t = tableText(s);
    assert.deepEqual(t[0]!.map(spaced), HEAD);
    assert.deepEqual(t.slice(1), slideCells(vm));
    assert.deepEqual(t.slice(1).map((r) => r[0]), ['MF', 'Kappa Flexi Cap Fund-Reg(G)', 'Lambda Liquid Fund-Reg(G)', 'MF Subtotal', 'PMS', 'Orion Value PMS', 'PMS Subtotal', 'Other', 'Unmatched Sigma Fund', 'Other Subtotal', 'TOTAL WEIGHTED AVG COST (COVERS 93.3% OF THE VALUE)']);
    assert.deepEqual(t.at(-1), ['TOTAL WEIGHTED AVG COST (COVERS 93.3% OF THE VALUE)', '1.50', '100.00%', '', '134 bps']);
    // the two figures of the strip; the expense ratio in % is the weighted cost again and is not printed
    const strip = s.tables.find((x) => x.name.startsWith(C25_NAMES.kpis))!.rows[0]!.cells.map((c) => c.text).join(' ');
    for (const k of vm.slide.kpis) assert.equal(strip.includes(k.text), k.id !== 'pct', `${k.id} in ${strip}`);
    const foot = s.shapes.find((x) => x.name === 'chrome footnote')!.text;
    assert.ok(foot.includes('One instrument has no fee on record: Not given, left out of the cost (contribution NA).'), foot);
    // CR-0041: both figures cover only the part with a ratio: 1.4 of 1.5 Cr, worked by hand; the same words on the screen and the slide
    const covers = 'The weighted cost and the annual cost cover only the 93.3% of the value that has a ratio.';
    assert.ok(foot.endsWith(covers), foot);
    assert.ok(vm.notes.includes(covers) && vm.slide.notes.includes(covers));
    assert.equal(vm.kpis.find((k) => k.id === 'coverage')!.text, '93.3%', 'the share is the coverage the screen shows');
    assert.ok(footnoteLines(s) <= 2, `${footnoteLines(s)} footnote lines`);
    assert.ok(cambria.lines(covers, 10.8, false, 360) <= 2, 'two lines at the most in a screen column of 480 pixels (0.9rem)');
  });

  test('one unit of money in a deck (CR-0043): a deck in lakh has its amounts in lakh, from the unrounded value; the screen\'s rows do not change', async () => {
    const r = portfolioCost([h('Kappa Flexi Cap Fund-Reg(G)', 0.123456, { cls: 'MF', key: 'Kappa Flexi Cap Fund-Reg(G)' })], { plan: 'regular', distributor: null, overrides: {} }, TABLE);
    const [cr, lakh] = [buildCostVM(r), buildCostVM(r, 'lakh')];
    assert.deepEqual({ ...lakh, slide: null }, { ...cr, slide: null });
    const { inv } = await deckOf((pptx) => renderC25(pptx, lakh, { logo: null, measure: cambria, previewMarker: null }));
    assert.deepEqual(tableText(inv.slides[0]!).map((x) => x[1]!.replace(/\u00a0/g, () => ' ')), ['CMV (\u20b9 Lakh)', '', '12.35', '12.35', '12.35']);
    assert.deepEqual(lakh.slide.kpis.map((k) => k.text), ['175 bps', '1.750%', '\u20b90.22 L'], '1.75% of 12.3456 lakh is 0.216');
    assert.equal(cr.slide.kpis[2]!.text, '\u20b90.00 Cr');
  });

  test('a weighted cost just below a half rounds once: 104.496 bps is 104, never 105 by way of 104.50', () => {
    const r = portfolioCost([h('Kappa Flexi Cap Fund-Reg(G)', 1, { cls: 'MF', key: 'Kappa Flexi Cap Fund-Reg(G)' })], { plan: 'regular', distributor: null, overrides: {} }, { 'Kappa Flexi Cap Fund-Reg(G)': { r: 0.0104496, d: 0.0065 } });
    assert.equal(buildCostVM(r).slide.kpis[0]!.text, '104 bps');
    assert.deepEqual(buildCostVM(r).slide.rows.at(-1), { kind: 'total', cells: ['TOTAL WEIGHTED AVG COST', '1.00', '100.00%', '', '104 bps'] });
  });

  test('the sentence on what the cost covers is absent when every holding has a ratio, and when none has', () => {
    const priced = h('Kappa Flexi Cap Fund-Reg(G)', 0.6, { cls: 'MF', key: 'Kappa Flexi Cap Fund-Reg(G)' });
    for (const hs of [[priced], [h('Unmatched Sigma Fund', 0.1)]]) for (const x of [vmOf(hs).notes, vmOf(hs).slide.notes]) assert.ok(!x.some((t) => /cover only/.test(t)), x.join(' | '));
  });

  test('a long name wraps inside its cell; many schemes page with the header and the total on each page', async () => {
    const long = 'Kappa Flexi Cap Fund of the Very Long Invented Name Series With Many Words For Wrapping Across Lines, Second Edition Of The Same Invented Series With Yet More Words-Reg(G)'.repeat(2);
    const hs = [h(long, 2, { cls: 'PMS', key: long }), ...Array.from({ length: 60 }, (_, i) => h(`Orion Invented PMS Strategy ${i + 1}`, 1 + i / 100, { cls: 'PMS', key: `P${i}` })),
      ...Array.from({ length: 8 }, (_, i) => h(`Sigma Invented AIF ${i + 1}`, 0.5, { cls: 'AIF', key: `A${i}` }))];
    const vm = vmOf(hs);
    const { inv, result } = await deckOf((pptx) => renderC25(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
    assert.ok(result.pages >= 2, `${result.pages} pages`);
    const want = slideCells(vm);
    // the grand total closes every page: read once, every row is there in order
    // a page that starts inside a group repeats the group's row first (V-231): no page opens without its group
    const pageRows = inv.slides.map((s) => tableText(s).slice(1));
    const groups = new Set(vm.slide.rows.filter((r) => r.kind === 'group').map((r) => (r.kind === 'group' ? r.label : '')));
    pageRows.forEach((rows, i) => assert.ok(groups.has(rows[0]![0]!) && rows[0]![1] === '', `slide ${i + 1} opens with ${rows[0]![0]}`));
    let open = '';
    const repeats = new Set<string[]>();
    for (const rows of pageRows) rows.forEach((r, k) => { if (groups.has(r[0]!) && r[1] === '') { if (k === 0 && r[0] === open) repeats.add(r); open = r[0]!; } });
    assert.ok(repeats.size >= 1, 'a group runs over a page');
    const flat = pageRows.flat();
    const once = flat.filter((r, i) => !repeats.has(r) && (r[0] !== 'TOTAL WEIGHTED AVG COST' || i === flat.length - 1));
    assert.deepEqual(once.map((r) => r[0]), want.map((r) => r[0]), 'every row once, in order');
    inv.slides.forEach((s, i) => {
      assertContentArea(s);
      assertLint(s);
      const tt = tableText(s);
      assert.deepEqual(tt[0]!.map(spaced), HEAD);
      assert.equal(tt.at(-1)![0], 'TOTAL WEIGHTED AVG COST');
      assert.equal(s.tables.some((x) => x.name.startsWith(C25_NAMES.kpis)), i === 0, 'the tiles on the first page only');
      assert.ok(Math.abs(costTable(s).y - stripTop(i === 0)) < 0.05);
      assert.notEqual(tt.at(-2)![1], '', `slide ${i + 1} does not end with a group header`);
    });
    const first = costTable(inv.slides[0]!);
    const longRow = first.rows.find((r) => r.cells[0]!.text === long)!;
    assert.ok(longRow.h > first.rows[1]!.h + 5, 'the long name takes more than one line');
  });

  test('a book with no ratio at all: NA, one page with the tiles and the total', async () => {
    const vm = vmOf([h('Unmatched Sigma Fund', 0.4)]);
    const { inv, result } = await deckOf((pptx) => renderC25(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
    assert.equal(result.pages, 1);
    assert.deepEqual(tableText(inv.slides[0]!).slice(1), [
      ['Other', '', '', '', ''], ['Unmatched Sigma Fund', '0.40', '100.00%', 'Not given', 'NA'], ['Other Subtotal', '0.40', '100.00%', '', 'NA'],
      ['TOTAL WEIGHTED AVG COST', '0.40', '100.00%', '', 'NA']]);
    assert.deepEqual(vm.slide.kpis.map((k) => k.text), ['NA', 'NA', 'NA'], 'an average of nothing is NA, no cost of nil (CR-0036)');
  });

  test('the distributor chosen re-bases the slide and names it in the footnote', async () => {
    const hs = [h('Kappa Flexi Cap Fund-Reg(G)', 0.6, { cls: 'MF', key: 'Kappa Flexi Cap Fund-Reg(G)' }), h('Lambda Liquid Fund-Reg(G)', 0.4, { cls: 'MF', key: 'Lambda Liquid Fund-Reg(G)', dist: 'Vela Adviser South' })];
    const vm = vmOf(hs, 'Vela Adviser South');
    const { inv } = await deckOf((pptx) => renderC25(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
    const s = inv.slides[0]!;
    assert.equal(s.shapes.find((x) => x.name === 'chrome title')!.text, 'PORTFOLIO COST ANALYSIS');
    assert.ok(s.shapes.find((x) => x.name === 'chrome footnote')!.text.includes('Filtered to distributor: Vela Adviser South (weights re-based to this distributor).'));
    assert.deepEqual(tableText(s).at(-1), ['TOTAL WEIGHTED AVG COST', '0.40', '100.00%', '', '25 bps']);
  });
});
