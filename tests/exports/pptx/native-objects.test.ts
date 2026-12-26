// covers: AC-20 DA-17 DA-31
// CR-0035: the native objects of the client-ready deck (native-objects.ts), on a TEST-ONLY deck built in memory and read back as
// zip/XML: each kind of chart is one native chart with an embedded workbook, its labels and the palette; a KPI strip is one table of
// one row; an insight line is one text box. PowerPoint is never started.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { chartDetail, slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { faultLines, packageFaults, readPackage } from '../../helpers/pptx-package.ts';
import { orderFaults } from '../../helpers/bar-chart-checks.ts';
import { addChartPanel, addInsightLine, addKpiStrip, addNativeChart, CHART_PALETTE, insightLineHeight, type NativeChartSpec } from '../../../app/src/exports/pptx/native-objects.ts';
import { postprocessDeck, type PostprocessSpec } from '../../../app/src/exports/pptx/postprocess.ts';
import { colour, contrastRatio, FONT } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { PptxPresentation, PptxSlide } from '../../../app/src/exports/pptx/pptxgen-types.ts';

const lib = loadPptxGenJS();
const BOX = { x: 13, y: 100, w: 458, h: 245 };

async function slideOf(draw: (s: PptxSlide) => PostprocessSpec['charts']): Promise<{ slide: Slide; bytes: Uint8Array }> {
  const pptx = new lib.PptxGenJS() as PptxPresentation;
  pptx.layout = 'LAYOUT_WIDE';
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  const charts = draw(pptx.addSlide());
  const bytes = await postprocessDeck((await pptx.write({ outputType: 'uint8array' })) as Uint8Array, { now: '2026-12-26T00:00:00Z', charts }, lib.JSZip);
  assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
  return { slide: (await slideInventory(bytes, lib.JSZip)).slides[0]!, bytes };
}

const chart = (o: Partial<NativeChartSpec> & Pick<NativeChartSpec, 'kind'>): NativeChartSpec => ({
  objectName: 'T-01 chart', altText: 'a test chart', box: BOX, categories: ['One', 'Two', 'Three'], series: [{ name: 'Share', values: [71.5, 24.2, 4.3] }], ...o,
});

for (const kind of ['bar', 'column'] as const) {
  test(`${kind}: one native chart, a label on every bar, all categories, a breach in red, two axes, the schema's order`, async () => {
    const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind, alerts: [0] }))]);
    assert.deepEqual(slide.shapes.map((x) => x.kind), ['chart']);
    const c = slide.charts[0]!;
    const d = chartDetail(c.xml);
    assert.equal(d.bar!.dir, kind === 'bar' ? 'bar' : 'col');
    assert.equal(d.bar!.grouping, 'clustered');
    assert.equal(d.bar!.axIds.length, 2, 'the stray third axis id is gone');
    assert.deepEqual(c.categories, ['One', 'Two', 'Three']);
    assert.deepEqual(c.values, [71.5, 24.2, 4.3]);
    assert.deepEqual(c.pointColours, [colour('negative'), colour('gold'), colour('gold')]);
    assert.match(c.xml, /<c:showVal val="1"\/>/);
    assert.match(c.xml, /formatCode="0\.00&quot;%&quot;"/);
    assert.ok(c.embedding);
    assert.deepEqual(orderFaults(c.xml), []);
  });
}

test('several series: one colour each from the palette, named by the legend', async () => {
  const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind: 'column', series: [{ name: 'Now', values: [1, 2, 3] }, { name: 'Then', values: [3, 2, 1] }] }))]);
  const d = chartDetail(slide.charts[0]!.xml);
  assert.deepEqual(d.series.map((s) => [s.name, s.colour]), [['Now', colour('gold')], ['Then', colour('tan')]]);
  assert.ok(slide.charts[0]!.legend);
});

test('100% stacked: two-decimal labels that read on their fill, none under 2%', async () => {
  const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind: 'stacked100', categories: ['One', 'Two'], series: [58, 23, 9, 5, 5].map((v, i) => ({ name: `Class ${i}`, values: [v, i === 0 ? 98.7 : i === 1 ? 1.3 : 0] })) }))]);
  const d = chartDetail(slide.charts[0]!.xml);
  assert.equal(d.bar!.grouping, 'percentStacked');
  assert.deepEqual(d.series.map((s) => s.colour), CHART_PALETTE.map(colour));
  assert.deepEqual(d.series[0]!.labels.map((l) => l.text), ['58.00%', '98.70%']);
  assert.deepEqual(d.series[1]!.labels.map((l) => l.text), ['23.00%', null]);
  for (const s of d.series) for (const l of s.labels) if (!l.deleted) assert.ok(contrastRatio(l.colour!, s.colour!) >= 3.5, `${s.name}: ${l.colour} on ${s.colour}`);
});

test('pie: each slice says its name and share; a small one outside with a line; one slice still has its label', async () => {
  const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind: 'pie' }))]);
  const c = slide.charts[0]!;
  assert.deepEqual(c.labels.map((l) => [l.text, l.position]), [['One \n71.50%', 'ctr'], ['Two \n24.20%', 'ctr'], ['Three \n4.30%', 'outEnd']]);
  assert.match(c.xml, /<c:showLeaderLines val="1"\/>/);
  assert.match(c.xml, /<a:br>/, 'the name and the share stand on two lines');
  const one = await slideOf((s) => [addNativeChart(s, chart({ kind: 'pie', categories: ['Open Ended'], series: [{ name: 'L', values: [100] }] }))]);
  assert.deepEqual(one.slide.charts[0]!.labels.map((l) => l.deleted), [false]);
});

test('doughnut: shares on the ring, no label position (PowerPoint allows none there)', async () => {
  const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind: 'doughnut' }))]);
  const c = slide.charts[0]!;
  assert.match(c.xml, /<c:doughnutChart>/);
  assert.doesNotMatch(c.xml, /<c:dLblPos/);
  assert.deepEqual(c.labels.map((l) => l.text), ['71.50%', '24.20%', '4.30%']);
  assert.ok(c.legend);
});

test('what cannot be drawn truthfully is refused', () => {
  const never = { addChart: () => assert.fail('drawn') } as unknown as PptxSlide;
  for (const bad of [
    chart({ kind: 'pie', series: [{ name: 'S', values: [71.5, 24.2, 6] }] }),
    chart({ kind: 'doughnut', series: [{ name: 'S', values: [110, -5, -5] }] }),
    chart({ kind: 'bar', series: [{ name: 'S', values: [1, 2] }] }),
    chart({ kind: 'column', series: [{ name: 'S', values: [1, NaN, 2] }] }),
    chart({ kind: 'pie', series: [{ name: 'A', values: [100, 0, 0] }, { name: 'B', values: [100, 0, 0] }] }),
    chart({ kind: 'column', alerts: [0], series: [{ name: 'A', values: [1, 1, 1] }, { name: 'B', values: [1, 1, 1] }] }),
    chart({ kind: 'bar', categories: [], series: [] }),
  ]) assert.throws(() => addNativeChart(never, bad), RangeError);
});

test('panels: white with a 1 pt black line, or light with a 0.75 pt grey one; one object', async () => {
  const { slide } = await slideOf((s) => { addChartPanel(s, BOX, 'outlined', 'a'); addChartPanel(s, BOX, 'light', 'b'); return []; });
  assert.deepEqual(slide.shapes.map((x) => [x.geom, x.fill, x.line]), [
    ['roundRect', 'FFFFFF', { width: 1, colour: '000000' }], ['roundRect', 'FBF7F1', { width: 0.75, colour: 'D9D9D9' }],
  ]);
});

test('KPI strip: one table of one row; each cell holds the figure and, on its own line, the label; a gold band on top', async () => {
  const { slide } = await slideOf((s) => { addKpiStrip(s, { x: 13, y: 76, w: 480, h: 47.5 }, [{ value: '₹71.50 L', label: 'Invested Value' }, { value: '-₹1.00 L', label: 'Gain or Loss', negative: true }], 'T-01'); return []; });
  assert.deepEqual(slide.shapes.map((x) => x.kind), ['table']);
  const t = slide.tables[0]!;
  assert.equal(t.rows.length, 1);
  assert.deepEqual(t.rows[0]!.cells.map((c) => c.paragraphs), [2, 1, 2]);
  const [a, gap, b] = t.rows[0]!.cells;
  assert.deepEqual(a!.runs.map((r) => [r.text, r.size, r.bold]), [['₹71.50 L', 13.5, true], ['Invested Value', 7.5, false]]);
  assert.equal(b!.runs[0]!.colour, colour('negative'));
  assert.deepEqual(a!.borders.T, { width: 4.32, colour: colour('gold') });
  assert.equal(gap!.borders.B, null);
});

test('insight line: one text box holding the word and the sentence, tall enough for its lines', async () => {
  const text = 'A sentence of the slide that says what its table means for the reader. '.repeat(4).trim();
  const h = insightLineHeight(text, 400, cambria);
  const { slide } = await slideOf((s) => { addInsightLine(s, { x: 13, y: 400, w: 400, h }, text, 'T-01'); return []; });
  assert.equal(slide.shapes.length, 1);
  const s = slide.shapes[0]!;
  assert.deepEqual([s.kind, s.geom, s.fill, s.text], ['shape', 'roundRect', 'F4EEE6', `INSIGHT  ${text}`]);
  assert.ok(cambria.lines(s.text, 9.5, false, 380) * 9.5 * 1.2 <= h);
});
