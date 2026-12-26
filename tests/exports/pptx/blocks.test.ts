// covers: DA-30 E-52
// Building blocks (deck-design-system.md §3): the KPI tile (geometry, cream fill, 0.75 pt grey85 outline, gold
// strip, value 13.5 pt bold, label 7.5 pt #555555, a negative value in #931621, a marker as a superscript of the
// same size), the section label, the chart panel, and the insight box kept for M5.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { insightBox, kpiGeometry } from '../../../app/src/exports/pptx/blocks.ts';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { shapeNamed, slideInventory, type Shape, type Slide } from '../../helpers/slide-inventory.ts';
import { buildDeck, fig, standardParts, standardVM } from './sample-vm.ts';

const near = (a: number, b: number, what: string): void => assert.ok(Math.abs(a - b) <= 0.05, `${what}: ${a} is not ${b}`);
function at(s: Shape, x: number, y: number, w: number, h: number): void {
  near(s.x, x, `${s.name} x`);
  near(s.y, y, `${s.name} y`);
  near(s.w, w, `${s.name} w`);
  near(s.h, h, `${s.name} h`);
}

test('KPI tile geometry: 154 x 47.5 with a 4 pt strip, the value at +6/+6 and the label at +6/+28', () => {
  assert.deepEqual(kpiGeometry(13, 76), {
    tile: { x: 13, y: 76, w: 154, h: 47.5 },
    strip: { x: 13, y: 76, w: 154, h: 4 },
    value: { x: 19, y: 82, w: 142, h: 22 },
    label: { x: 19, y: 104, w: 142, h: 15 },
  });
});

test('C-08\'s KPI strip: one native table row at (13, 76.3), 475.2 x 47.5, the rupee sign and the unit (CR-0038)', async () => {
  const { inv } = await buildDeck(standardVM());
  const slide = inv.slides[0] as Slide;
  const strip = shapeNamed(slide, 'C-08 kpi strip');
  at(strip, 13, 76.3, 475.2, 47.5);
  assert.equal(strip.kind, 'table');
  assert.ok(!slide.shapes.some((x) => / kpi \w+ (tile|strip|value|label)$/.test(x.name)), 'no loose boxes');
  const cells = slide.tables.find((t) => t.name === 'C-08 kpi strip')!.rows[0]!.cells.filter((c) => c.text !== '');
  assert.deepEqual(cells.map((c) => c.runs.map((r) => [r.text, r.size, r.bold, r.colour, r.font])), [
    ['₹3.40 Cr', 'Invested Value'], ['₹4.00 Cr', 'Current Market Value'], ['₹0.60 Cr', 'Unrealised Gain/Loss'],
  ].map(([v, l]) => [[v, 13.5, true, '000000', 'Cambria'], [l, 7.5, false, '777777', 'Cambria']]));
});

test('a negative KPI value is #931621, the sign before the rupee sign; a marker of an incomplete figure is not on the slide', async () => {
  const parts = standardParts();
  parts.kpi.gain = fig('totals.gain', -0.25, '-0.25');
  parts.kpi.invested = fig('totals.invested', 2.8, '2.80', { marker: 'p', coverage: 0.825 });
  const { inv } = await buildDeck(standardVM(parts));
  const cells = (inv.slides[0] as Slide).tables.find((t) => t.name === 'C-08 kpi strip')!.rows[0]!.cells.filter((c) => c.text !== '');
  assert.deepEqual([cells[0]!.runs[0]!.text, cells[2]!.runs[0]!.text, cells[2]!.runs[0]!.colour], ['₹2.80 Cr', '-₹0.25 Cr', '931621']);
});

test('chart panels: rounded, #FBF7F1, 0.75 pt grey85, the 11 pt bold title in the panel itself; the section label is one text box', async () => {
  const { inv } = await buildDeck(standardVM());
  const slide = inv.slides[0] as Slide;
  const label = shapeNamed(slide, 'C-08 section label');
  at(label, 13, 144.5, 475.2, 18);
  assert.equal(label.text, 'Allocation by Asset Class & Product');
  for (const r of label.runs) assert.deepEqual([r.size, r.bold, r.colour], [11, true, '000000']);
  for (const [id, y, h, title] of [
    ['asset', 72, 210, 'Asset Allocation by Asset Class (% of total CMV)'],
    ['liquidity', 290, 205, 'Liquidity Structure (% of total CMV)'],
  ] as const) {
    const panel = shapeNamed(slide, `C-08 ${id} panel`);
    at(panel, 504, y, 443, h);
    assert.equal(panel.geom, 'roundRect');
    assert.equal(panel.fill, 'FBF7F1');
    assert.deepEqual(panel.line, { width: 0.75, colour: 'D9D9D9' });
    assert.equal(panel.text, title);
    for (const r of panel.runs) assert.deepEqual([r.size, r.bold, r.colour], [11, true, '000000']);
  }
});

test('insight box (kept for M5): sand, 0.75 pt gold outline, 6.5 pt gold bar, label 8.5 pt bold gold, text 9.5 pt', async () => {
  const lib = loadPptxGenJS();
  const pptx: PptxPresentation = new lib.PptxGenJS();
  pptx.layout = 'LAYOUT_WIDE';
  insightBox(pptx.addSlide(), { x: 13, y: 420, w: 475, h: 60 }, { label: 'INSIGHT', text: 'A synthetic sentence.', name: 'insight' });
  const bytes = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
  const slide = (await slideInventory(bytes, lib.JSZip)).slides[0] as Slide;
  const box = shapeNamed(slide, 'insight');
  at(box, 13, 420, 475, 60);
  assert.deepEqual([box.geom, box.fill, box.line], ['roundRect', 'F4EEE6', { width: 0.75, colour: 'BD9568' }]);
  const bar = shapeNamed(slide, 'insight bar');
  at(bar, 13, 420, 6.5, 60);
  assert.equal(bar.fill, 'BD9568');
  const text = shapeNamed(slide, 'insight text');
  assert.deepEqual(text.runs.map((r) => [r.text, r.size, r.bold, r.colour]), [
    ['INSIGHT  ', 8.5, true, 'BD9568'],
    ['A synthetic sentence.', 9.5, false, '222222'],
  ]);
});
