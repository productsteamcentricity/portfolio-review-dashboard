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
import { addChartPanel, addHeading, addInsightLine, addKpiStrip, addNativeChart, addNativeScatter, CHART_OTHERS, CHART_PALETTE, insightLineHeight, KPI_STRIP_LAYOUT, kpiStripNeed, niceAxis, paletteColour, placeNumbers, type NativeChartSpec } from '../../../app/src/exports/pptx/native-objects.ts';
import { labelsOnOneLine, postprocessDeck, type PostprocessSpec } from '../../../app/src/exports/pptx/postprocess.ts';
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
  assert.deepEqual(c.labels.map((l) => [l.text, l.position]), [['One \n71.50%', 'ctr'], ['Two 24.20%', 'outEnd'], ['Three 4.30%', 'outEnd']]);
  assert.match(c.xml, /<c:showLeaderLines val="1"\/><c:leaderLines>/);
  assert.equal(c.legend, null, 'the labels name every slice');
  assert.match(c.xml, /<a:br>/, 'the name and the share stand on two lines');
  const one = await slideOf((s) => [addNativeChart(s, chart({ kind: 'pie', categories: ['Open Ended'], series: [{ name: 'L', values: [100] }] }))]);
  assert.deepEqual(one.slide.charts[0]!.labels.map((l) => l.deleted), [false]);
});

test('CR-0054: a doughnut with its legend at the right: the parts in the order given from twelve o\'clock, no label on a slice, a line to a part with its share, ring and legend apart and inside the chart', async () => {
  const partColours = ['#1F2A38', '#BD9568', '#DBC8B2'];
  const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind: 'doughnut', categories: ['Small', 'Large', 'Middle'], series: [{ name: 'S', values: [4.5, 71.3, 24.2] }], legendRight: true, partColours }))]);
  const c = slide.charts[0]!;
  assert.deepEqual(c.categories, ['Small - 4.50%', 'Large - 71.30%', 'Middle - 24.20%']);
  assert.deepEqual(c.values, [4.5, 71.3, 24.2]);
  assert.deepEqual(c.pointColours, partColours.map((x) => x.slice(1)));
  assert.equal(c.labels.filter((l) => l.text).length, 0);
  assert.match(c.xml, /<c:firstSliceAng val="0"\/>/);
  assert.deepEqual(orderFaults(c.xml).filter((x) => x.includes('c:legend')), [], 'the legend\'s children in the schema\'s order');
  const box = (part: string): number[] => ['x', 'y', 'w', 'h'].map((k) => Number(new RegExp(`<c:${k}\\s+val="([^"]+)"`).exec(part)![1]));
  const [px, py, pw, ph] = box(/<c:plotArea>[\s\S]*?<\/c:layout>/.exec(c.xml)![0]);
  const [lx, ly, lw, lh] = box(/<c:legend>[\s\S]*?<\/c:layout>/.exec(c.xml)![0]);
  assert.ok(px! > 0 && py! >= 0 && py! + ph! <= 1 && px! + pw! < lx! && lx! + lw! <= 1 && ly! >= 0 && ly! + lh! <= 1, [px, py, pw, ph, lx, ly, lw, lh].join());
});

test('doughnut: shares on the ring, no label position (PowerPoint allows none there)', async () => {
  const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind: 'doughnut' }))]);
  const c = slide.charts[0]!;
  assert.match(c.xml, /<c:doughnutChart>/);
  assert.doesNotMatch(c.xml, /<c:dLblPos/);
  assert.deepEqual(c.labels.map((l) => l.text), ['71.50%', '24.20%', 'Three 4.30%'], 'a small part is named outside the ring');
  // CR-0042: PowerPoint draws them through the labels' first letters and leaves some out
  assert.match(c.xml, /<c:showLeaderLines val="0"\/><\/c:dLbls>/);
  assert.doesNotMatch(c.xml, /<c:leaderLines>/);
  assert.ok(c.legend);
});

/** The labels moved by hand: each one's place in its own chart, in points from its natural one. */
const offsets = (xml: string): Array<{ idx: number; x: number; y: number }> =>
  [...xml.matchAll(/<c:dLbl><c:idx val="(\d+)"\/><c:layout><c:manualLayout><c:x val="([-\d.]+)"\/><c:y val="([-\d.]+)"\/>/g)].map((m) => ({ idx: Number(m[1]), x: Number(m[2]) * BOX.w, y: Number(m[3]) * BOX.h }));

test('CR-0042: no two places of the palette share a colour, nor the one of the gathered parts', () => {
  const all = Array.from({ length: 40 }, (_x, i) => paletteColour(i));
  assert.equal(new Set([...all, colour(CHART_OTHERS)]).size, 41);
});

test('many small slices: the largest first, the small ones side by side on the right, their labels outside and a line height apart', async () => {
  const values = [2, 60, 3, 28, 1, 4, 2];
  const names = ['Alpha', 'Beta', 'Gamma', 'Delta', 'Epsilon', 'Zeta', 'Eta'];
  for (const kind of ['pie', 'doughnut'] as const) {
    const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind, categories: names, series: [{ name: 'S', values }], labelSize: 10 }))]);
    const c = slide.charts[0]!;
    assert.deepEqual(c.categories, ['Beta', 'Delta', 'Zeta', 'Gamma', 'Alpha', 'Eta', 'Epsilon']);
    assert.deepEqual(c.values, [60, 28, 4, 3, 2, 2, 1]);
    assert.equal(c.pointColours[0], colour(CHART_PALETTE[1]!), 'a slice keeps the colour of its place in the list given');
    assert.equal(new Set(c.pointColours).size, 7, 'seven slices, seven colours');
    const moved = offsets(c.xml);
    assert.deepEqual(moved.map((m) => m.idx), [2, 3, 4, 5, 6]);
    assert.ok(moved.every((m) => m.x > 0), 'to the right of the slice');
    // Where each label ends up: the natural place on the circle plus the offset.
    const plot = /<c:plotArea>[\s\S]*?<\/c:layout>/.exec(c.xml)![0];
    const at = (tag: 'y' | 'h'): number => Number((tag === 'y' ? /<c:y\s+val="([^"]+)"/ : /<c:h\s+val="([^"]+)"/).exec(plot)![1]);
    const [top, h] = [at('y') * BOX.h, at('h') * BOX.h];
    const start = Number(/<c:firstSliceAng val="(\d+)"/.exec(c.xml)![1]);
    const radius = kind === 'pie' ? h / 2 + 10 : (h / 2) * 0.775;
    const ys = moved.map((m) => {
      const before = c.values.slice(0, m.idx).reduce((a: number, v) => a + (v as number), 0) + (c.values[m.idx] as number) / 2;
      return top + h / 2 - radius * Math.cos(((start + before * 3.6) * Math.PI) / 180) + m.y;
    });
    ys.forEach((y, i) => { assert.ok(y > 0 && y < BOX.h, `${kind} ${i}: inside the chart`); if (i > 0) assert.ok(y - ys[i - 1]! >= 12.9, `${kind}: labels ${i - 1} and ${i} are ${y - ys[i - 1]!} pt apart`); });
  }
});

test('bars: every category labelled, none turned, the first at the top, the axis from 0', async () => {
  const names = Array.from({ length: 25 }, (_x, i) => `Name ${i + 1}`);
  const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind: 'bar', categories: names, alerts: undefined, series: [{ name: 'S', values: names.map((_n, i) => 50 - i) }] }))]);
  const xml = slide.charts[0]!.xml;
  assert.match(xml, /<c:catAx>[\s\S]*<c:orientation val="maxMin"\/>[\s\S]*<c:tickLblSkip val="1"\/><c:noMultiLvlLbl[\s\S]*<\/c:catAx>/);
  assert.match(xml, /<c:valAx>[\s\S]*<c:min val="0"\/>/);
  const cat = /<c:catAx>[\s\S]*?<\/c:catAx>/.exec(xml)![0];
  assert.deepEqual([...new Set([...xml.matchAll(/<a:latin typeface="([^"]+)"/g)].map((m) => m[1]))], ['Cambria'], 'the hidden axis too: one font in the file');
  assert.deepEqual([...cat.matchAll(/<a:bodyPr[^>]*>/g)].map((m) => m[0]), ['<a:bodyPr rot="0" vert="horz"/>'], 'pinned level, so that PowerPoint does not turn them');
  assert.deepEqual(orderFaults(xml), []);
  const below = await slideOf((s) => [addNativeChart(s, chart({ kind: 'bar', alerts: undefined, series: [{ name: 'S', values: [5, -2, 1] }] }))]);
  assert.doesNotMatch(below.slide.charts[0]!.xml, /<c:min val/, 'a value below zero keeps its bar');
});

test('a panel with a title and a heading are one object each', async () => {
  const { slide } = await slideOf((s) => { addChartPanel(s, BOX, 'light', 'a', 'A title'); addHeading(s, BOX, 'A heading', 'b'); return []; });
  assert.deepEqual(slide.shapes.map((x) => [x.name, x.geom, x.text]), [['a', 'roundRect', 'A title'], ['b', 'rect', 'A heading']]);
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

test('CR-0042: with head room the axis ends past the longest bar by more than its label is wide; without it, or with nothing to draw, PowerPoint picks the end', async () => {
  const end = async (o: Partial<NativeChartSpec>): Promise<number | null> => {
    const { slide } = await slideOf((s) => [addNativeChart(s, chart({ kind: 'bar', labelSize: 12, headRoom: true, ...o }))]);
    assert.deepEqual(orderFaults(slide.charts[0]!.xml), []);
    const m = /<c:valAx>[\s\S]*?<c:max val="([^"]+)"/.exec(slide.charts[0]!.xml);
    return m ? Number(m[1]) : null;
  };
  const label = (v: number): number => cambria.width(`${v.toFixed(2)}%`, 12, false);
  for (const values of [[71.5, 24.2, 4.3], [9.71, 9.68, 9.6], [100, 0, 0], [0.04, 0.02, 0.01]]) {
    for (const name of ['One', 'A Long Sector Name & Ancillaries']) {
      const max = await end({ categories: [name, 'Two', 'Three'], series: [{ name: 'S', values }] });
      const plot = BOX.w - cambria.width(name, 12, false) - 24;
      assert.ok(plot * (1 - Math.max(...values) / max!) >= label(Math.max(...values)) + 5, `${name} ${values}: the axis ends at ${max}`);
      assert.ok(Math.max(...values) / max! > 0.6, 'the bars still fill the chart');
    }
  }
  assert.equal(await end({ headRoom: undefined }), null);
  assert.equal(await end({ series: [{ name: 'S', values: [0, 0, 0] }] }), null);
  assert.equal(await end({ series: [{ name: 'S', values: [5, -2, 1] }] }), null);
});

test('KPI strip: one table of one row; each cell holds the figure and, on its own line, the label; a gold band on top', async () => {
  const { slide } = await slideOf((s) => { addKpiStrip(s, { x: 13, y: 76, w: 480, h: 47.5 }, [{ value: '₹71.50 L', label: 'Invested Value' }, { value: '-₹1.00 L', label: 'Gain or Loss', negative: true }], 'T-01', true); return []; });
  assert.deepEqual(slide.shapes.map((x) => x.kind), ['table']);
  const t = slide.tables[0]!;
  assert.equal(t.rows.length, 1);
  assert.deepEqual(t.rows[0]!.cells.map((c) => c.paragraphs), [2, 1, 2]);
  const [a, gap, b] = t.rows[0]!.cells;
  assert.deepEqual(a!.runs.map((r) => [r.text, r.size, r.bold]), [['₹71.50 L', 13.5, true], ['Invested Value', 7.5, false]]);
  assert.equal(b!.runs[0]!.colour, colour('negative'));
  assert.deepEqual(a!.borders.T, { width: 4.32, colour: colour('gold') });
  assert.equal(gap!.borders.B, null);
  // CR-0042: the edge a card shares with the empty cell is drawn on both cells, so the second card has its left line too
  const edge = { width: 0.75, colour: colour('grey85') };
  assert.deepEqual([a!.borders.L, a!.borders.R, gap!.borders.L, gap!.borders.R, b!.borders.L, b!.borders.R], Array(6).fill(edge));
  // without the option (the strips of C-20 and C-25) the empty cell has no line
  const plain = await slideOf((x) => { addKpiStrip(x, { x: 13, y: 76, w: 480, h: 47.5 }, [{ value: '1', label: 'A' }, { value: '2', label: 'B' }], 'T-01'); return []; });
  const empty = plain.slide.tables[0]!.rows[0]!.cells[1]!;
  assert.deepEqual([empty.borders.L, empty.borders.R], [null, null]);
  assert.equal(gap!.borders.T, null);
});

test('CR-0065: a strip without a figure draws nothing, and stops nothing', async () => {
  const { slide } = await slideOf((s) => { addKpiStrip(s, { x: 13, y: 76, w: 480, h: 47.5 }, [], 'T-01', true); return []; });
  assert.deepEqual([slide.tables.length, slide.shapes.length], [0, 0]);
});

test('KPI strip, CR-0052: a second line under the label, in italics, for the card that has one', async () => {
  const { slide } = await slideOf((s) => { addKpiStrip(s, { x: 13, y: 76, w: 480, h: 57 }, [{ value: '0.82', label: 'Weighted Sharpe', sub: 'Before: 0.71' }, { value: '9', label: 'Funds' }], 'T-01', true); return []; });
  const [a, , b] = slide.tables[0]!.rows[0]!.cells;
  assert.deepEqual([a!.paragraphs, b!.paragraphs], [3, 2]);
  assert.deepEqual(a!.runs.map((r) => [r.text, r.size]), [['0.82', 13.5], ['Weighted Sharpe', 7.5], ['Before: 0.71', 7.5]]);
});

test('KPI strip, CR-0065: the height a strip with second lines needs in a width: its usual height while each line is one line, a line of the small type more for each line a narrow card adds', () => {
  const items = [{ value: '0.82', label: 'Weighted Sharpe', sub: 'Before the plan: 0.71' }, { value: '12.40%', label: 'Weighted three-year return', sub: 'Before the plan: 10.85%' }, { value: '9', label: 'Funds' }];
  assert.equal(kpiStripNeed(items, 480, cambria), KPI_STRIP_LAYOUT.hSub, 'wide cards: one line each, the usual height');
  assert.equal(kpiStripNeed([], 480, cambria), KPI_STRIP_LAYOUT.hSub);
  // narrow cards: the room of a card's text is its width less the margins; the longest label and its second line decide
  const w = 200, room = (w - KPI_STRIP_LAYOUT.gap * 2) / 3 - 2 * 7.2 - 0.75;
  const lines = Math.max(...items.map((k) => cambria.lines(k.label, 7.5, false, room) + (k.sub ? cambria.lines(k.sub, 7.5, false, room) : 0)));
  assert.ok(lines > 2, `${lines} lines in a card of ${room.toFixed(1)} pt`);
  assert.equal(kpiStripNeed(items, w, cambria), KPI_STRIP_LAYOUT.hSub + (lines - 2) * 7.5 * 1.2);
  // six cards with second lines have the narrower margins addKpiStrip gives them
  const six = Array.from({ length: 6 }, (_x, i) => ({ value: String(i), label: 'Weighted three-year return', sub: 'Before the plan: 10.85%' }));
  const room6 = (300 - KPI_STRIP_LAYOUT.gap * 5) / 6 - 2 * 4 - 0.75;
  assert.equal(kpiStripNeed(six, 300, cambria), KPI_STRIP_LAYOUT.hSub + (cambria.lines(six[0]!.label, 7.5, false, room6) + cambria.lines(six[0]!.sub, 7.5, false, room6) - 2) * 7.5 * 1.2);
});

test('KPI strip, CR-0065: `level`: in a strip made taller every tile\'s text starts at the top, where the fullest tile\'s stands when centred, so the figures stand level; not asked for: each tile centred, as before', async () => {
  const items = [{ value: '14', label: 'Mutual funds held', sub: 'Before: 12' }, { value: '13.15%', label: 'Three-year return (weighted)', sub: 'over 96.50% (before: not available)' }];
  const w = 190, h = kpiStripNeed(items, w, cambria);
  const room = (w - KPI_STRIP_LAYOUT.gap) / 2 - 2 * 7.2 - 0.75;
  const lines = items.map((k) => cambria.lines(k.label, 7.5, false, room) + cambria.lines(k.sub, 7.5, false, room));
  assert.ok(lines[0] === 2 && lines[1]! > 2 && h > KPI_STRIP_LAYOUT.hSub, `one tile of two lines under its figure, one of ${lines[1]}: the strip is ${h} pt tall`);
  const drawn = async (level?: boolean) => {
    const { slide } = await slideOf((s) => { addKpiStrip(s, { x: 20, y: 80, w, h }, items, 'T-01', true, level); return []; });
    const anchors = [...slide.xml.matchAll(/<a:tcPr\b([^>]*?)\/?>/g)].map((m) => /anchor="(\w+)"/.exec(m[1]!)?.[1] ?? null);
    const cells = slide.tables[0]!.rows[0]!.cells;
    assert.equal(anchors.length, cells.length);
    return [0, 2].map((i) => ({ anchor: anchors[i], top: Math.round(cells[i]!.margins[0] * 100) / 100, bottom: cells[i]!.margins[2], words: cells[i]!.runs.map((r) => r.text) }));
  };
  const [level, centred, usual] = [await drawn(true), await drawn(false), await drawn()];
  // the room over a figure and two lines centred in the usual height
  const top = Math.round((3.6 + (KPI_STRIP_LAYOUT.hSub - (13.5 + 2 * 7.5) * 1.2 - 7.2) / 2) * 100) / 100;
  assert.deepEqual(level.map((t) => [t.anchor, t.top, t.bottom]), [['t', top, 3.6], ['t', top, 3.6]], 'both tiles start at one height');
  assert.deepEqual(centred.map((t) => [t.anchor, t.top, t.bottom]), [['ctr', 3.6, 3.6], ['ctr', 3.6, 3.6]]);
  assert.deepEqual(usual, centred, 'not asked for: as before');
  assert.deepEqual(level.map((t) => t.words), centred.map((t) => t.words), 'the same words');
  // the fullest tile stands where it stood centred: the same room over its text as half of what its lines leave of the height
  assert.ok(Math.abs(top - (3.6 + (h - 7.2 - (13.5 + Math.max(...lines) * 7.5) * 1.2) / 2)) < 0.01, `${top} pt over the text of the fullest tile`);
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

// CR-0048: the scatter. Invented points.
const POINTS = [{ name: 'Fund A & B', x: 12.5, y: 10.25 }, { name: 'Fund C', x: 12.52, y: 10.2 }, { name: 'Fund D', x: 15.75, y: -1.5 }];

test('CR-0048: the values of a bar chart stand on one line each; nothing outside the labels changes', () => {
  const xml = '<c:catAx><a:bodyPr/></c:catAx><c:ser><c:dLbls><c:txPr><a:bodyPr/></c:txPr></c:dLbls></c:ser><c:dLbls><a:bodyPr/></c:dLbls>';
  assert.equal(labelsOnOneLine(xml), '<c:catAx><a:bodyPr/></c:catAx><c:ser><c:dLbls><c:txPr><a:bodyPr wrap="none"/></c:txPr></c:dLbls></c:ser><c:dLbls><a:bodyPr wrap="none"/></c:dLbls>');
});

test('scatter: one native chart in the schema\'s order, numbered points, both axes titled, the names in the sheet beside the values', async () => {
  const { slide, bytes } = await slideOf((s) => [addNativeScatter(s, { objectName: 'T-01 chart', altText: 'a test chart', box: BOX, x: 'Risk (%)', y: 'Return (% a year)', points: POINTS })]);
  assert.deepEqual(slide.shapes.map((x) => x.kind), ['chart']);
  const c = slide.charts[0]!;
  assert.equal(c.type, 'scatterChart');
  assert.deepEqual(orderFaults(c.xml), []);
  assert.deepEqual(c.labels.map((l) => l.text), ['1', '2', '3']);
  const vals = (tag: string): number[] => [...new RegExp(`<c:${tag}>([\\s\\S]*?)</c:${tag}>`).exec(c.xml)![1]!.matchAll(/<c:v>([^<]*)<\/c:v>/g)].map((m) => Number(m[1]));
  assert.deepEqual(vals('xVal'), [12.5, 12.52, 15.75]);
  assert.deepEqual(vals('yVal'), [10.25, 10.2, -1.5]);
  assert.match(c.xml, /<a:t>Risk \(%\)<\/a:t>/);
  assert.match(c.xml, /<a:t>Return \(% a year\)<\/a:t>/);
  const book = await lib.JSZip.loadAsync(await (await lib.JSZip.loadAsync(bytes)).file(c.embedding!)!.async('uint8array'));
  const sheet = await book.file('xl/worksheets/sheet1.xml')!.async('string');
  const table = await book.file('xl/tables/table1.xml')!.async('string');
  assert.match(sheet, /<row r="2"><c r="A2"><v>12\.5<\/v><\/c><c r="B2"><v>10\.25<\/v><\/c><c r="C2" t="inlineStr"><is><t>1\. Fund A &amp; B<\/t>/);
  assert.equal((sheet.match(/<row /g) ?? []).length, 4);
  assert.match(table, /ref="A1:C4"/);
  assert.deepEqual([...table.matchAll(/<tableColumn id="\d" name="([^"]*)"/g)].map((m) => m[1]), ['Risk (%)', 'Return (% a year)', 'Point']);
  assert.throws(() => addNativeScatter({} as PptxSlide, { objectName: 'x', altText: '', box: BOX, x: '', y: '', points: [] }), /nothing to draw/);
});

test('scatter: in a low chart the upright title breaks before its unit, the same words; in a high one it is one line', async () => {
  const titles = async (h: number): Promise<string[]> => {
    const { slide } = await slideOf((s) => [addNativeScatter(s, { objectName: 'T-01 chart', altText: 'a test chart', box: { ...BOX, h }, x: 'Risk (%)', y: 'Return over a long time (% a year)', points: POINTS })]);
    assert.deepEqual(orderFaults(slide.charts[0]!.xml), []);
    return [...slide.charts[0]!.xml.matchAll(/<c:title>([\s\S]*?)<\/c:title>/g)].map((m) => [...m[1]!.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => t[1]).join('|'));
  };
  assert.deepEqual(await titles(120), ['Risk (%)', 'Return over a long time|(% a year)']);
  assert.deepEqual(await titles(400), ['Risk (%)', 'Return over a long time (% a year)']);
});

test('scatter: no number stands on a point or on another number, in a crowd too', () => {
  const area = { x0: 0, x1: 500, y0: 0, y1: 200 };
  const crowd = [[100, 100], [108, 100], [104, 108], [100, 90], [300, 50], [306, 56], [495, 20], [3, 180]].map(([x, y]) => ({ x: x!, y: y! }));
  const { sides, clashes } = placeNumbers(crowd, 9, area);
  assert.equal(clashes, 0);
  assert.equal(sides.length, crowd.length);
  assert.notEqual(sides[6], 'r', 'a point at the right edge has its number inside');
  // Many points on one spot leave some number no side: it is said, not hidden.
  assert.ok(placeNumbers(Array.from({ length: 6 }, () => ({ x: 50, y: 50 })), 9, area).clashes > 0);
});

test('a round axis holds every value, with 0 on it when asked', () => {
  assert.deepEqual(niceAxis('t', [12.1, 15.9], false), { title: 't', min: 11, max: 17, step: 1, format: '0' });
  const y = niceAxis('t', [3, 14.2], true);
  assert.deepEqual([y.min, y.step, y.max], [0, 2.5, 15]);
  assert.equal(y.format, '0.0');
  assert.ok(niceAxis('t', [-1.2, 9], true).min < -1.2);
});
