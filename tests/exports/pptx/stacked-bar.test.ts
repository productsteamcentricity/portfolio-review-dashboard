// covers: AC-20 DA-17 (the native 100% stacked column chart that slides C-09 and C-10 will use; a building block, no slide yet)
// addPercentStackedBar (app/src/exports/pptx/stacked-bar.ts) and its label rewrite (postprocess.ts rewriteBarLabels), on
// a TEST-ONLY deck built here in memory: one slide, one chart, written by PptxGenJS and post-processed as every deck is.
// The deck is never written to disk and is in no picker. Everything is read back as zip/XML with the project's readers
// (tests/helpers/pptx-package.ts, slide-inventory.ts); PowerPoint is never started.
// Decisions served (each the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): D22
// (each entity's asset mix in percent, 100% stacked, labels one decimal) and, set 9, no label on a part under 2%.
//
// Hand example (the ticket's family, rows in ASSET_ORDER Equity, Debt, Hybrid; check F1): One holds Equity 3.00 and Debt
// 1.00 of 4.00, so 75 / 25 / 0; Two holds Equity 1.50, Debt 1.00, Hybrid 0.50 of 3.00, so 50 / 33.3333 / 16.6667;
// Three holds Debt 3.00 of 3.00, so 0 / 100 / 0. Labels: "75.0%" "25.0%" -; "50.0%" "33.3%" "16.7%"; - "100.0%" -.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { loadPptxGenJS, REPO } from '../../helpers/pptxgenjs.ts';
import { chartDetail, slideInventory, parseXml, all, kid, type Chart, type ChartDetail, type ChartSeries } from '../../helpers/slide-inventory.ts';
import { faultLines, packageFaults, rangeCells, readPackage, targets, typeOf } from '../../helpers/pptx-package.ts';
import { barChartFaults, orderFaults, type BarWant } from '../../helpers/bar-chart-checks.ts';
import { addPercentStackedBar, segmentLabel, STACKED_BAR_SIZES, SUM_TOLERANCE, type StackedBarSpec } from '../../../app/src/exports/pptx/stacked-bar.ts';
import { postprocessDeck, rewriteBarLabels, rewritePieLabels, zeroCells, tableRef, type BarLabels } from '../../../app/src/exports/pptx/postprocess.ts';
import { FONT } from '../../../app/src/exports/pptx/chrome.ts';
import { PIE_LABEL_MIN_PCT } from '../../../app/src/views/overview.ts';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';

type Tokens = { font: string; colour: Record<string, string>; category: Record<string, string>; type: Record<string, number> };
const TOKENS = JSON.parse(fs.readFileSync(path.join(REPO, 'app', 'src', 'config', 'tokens.json'), 'utf8')) as Tokens;
const hex = (token: string): string => TOKENS.colour[token]!.slice(1).toUpperCase();
const cat = (asset: string): string => hex(TOKENS.category[asset]!);
const T = TOKENS.type;
const NOW = '2026-12-11T00:00:00Z';
const lib = loadPptxGenJS();

const ASSETS = ['Equity', 'Debt', 'Hybrid', 'Commodity', 'REITs/InvITs', 'Alternatives', 'Cash', 'Unknown'];

/** A spec with the box of the allocation chart (458 x 245 pt, deck-design-system.md:120) and the pie's 2% rule. */
function spec(categories: string[], series: Array<{ name: string; values: number[] }>, o: Partial<StackedBarSpec> = {}): StackedBarSpec {
  return {
    objectName: 'T-01 mix chart', altText: 'Asset mix of each test entity (% of that entity\'s market value)',
    box: { x: 13, y: 100, w: 458, h: 245 }, categories,
    series: series.map((s) => ({ ...s, colour: TOKENS.colour[TOKENS.category[s.name] ?? 'unknown']! })),
    labelMinPct: PIE_LABEL_MIN_PCT, categoryLabelRotation: 0, ...o,
  };
}

/** The test-only deck: one slide, one chart, post-processed at a fixed clock. */
async function deckOf(s: StackedBarSpec): Promise<{ bytes: Uint8Array; labels: BarLabels }> {
  const pptx = new lib.PptxGenJS() as PptxPresentation;
  pptx.layout = 'LAYOUT_WIDE';
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.title = 'Stacked bar test deck';
  const slide = pptx.addSlide();
  const labels = addPercentStackedBar(slide, s);
  const raw = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
  return { bytes: await postprocessDeck(raw, { now: NOW, charts: [labels] }, lib.JSZip), labels };
}

/** The inventory's chart with every series and the axes (chartDetail) beside it. */
type FullChart = Chart & { seriesList: ChartSeries[]; bar: ChartDetail['bar']; catAxis: ChartDetail['catAxis']; valAxis: ChartDetail['valAxis'] };

async function chartOf(bytes: Uint8Array): Promise<FullChart> {
  const inv = await slideInventory(bytes, lib.JSZip);
  assert.equal(inv.slides.length, 1);
  const charts = inv.slides[0]!.charts;
  assert.equal(charts.length, 1);
  assert.deepEqual(inv.slides[0]!.shapes.map((x) => x.kind), ['chart'], 'the one shape is the chart frame (no picture)');
  const c = charts[0]!;
  const d = chartDetail(c.xml);
  return { ...c, seriesList: d.series, bar: d.bar, catAxis: d.catAxis, valAxis: d.valAxis };
}

const det = (c: FullChart): ChartDetail => ({ series: c.seriesList, bar: c.bar, catAxis: c.catAxis, valAxis: c.valAxis });

function want(s: StackedBarSpec): BarWant {
  return {
    categories: s.categories.map((c) => c.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')),
    series: s.series.map((x) => ({ name: x.name, colour: x.colour.replace('#', '').toUpperCase(), values: [...x.values], labels: x.values.map((v) => segmentLabel(v, s.labelMinPct)) })),
    face: FONT, labelSize: T.chartLabel!, legendSize: T.legend!, axisSize: T.chartLabel!, textColour: hex('textBody'), axisLineColour: hex('grey75'),
    categoryRotation: s.categoryLabelRotation,
  };
}

/** The embedded workbook's first sheet as cells: "R1C1" -> number or text (shared strings resolved). */
function workbookCells(xlsx: Uint8Array): Map<string, string | number> {
  const pkg = readPackage(xlsx);
  const sst = all(parseXml(pkg.text('xl/sharedStrings.xml')), 'si').map((si) => all(si, 't').map((t) => t.text).join(''));
  const out = new Map<string, string | number>();
  for (const c of all(parseXml(pkg.text('xl/worksheets/sheet1.xml')), 'c')) {
    const m = /^([A-Z]+)(\d+)$/.exec(c.attrs.r ?? '')!;
    const col = [...m[1]!].reduce((a, ch) => a * 26 + ch.charCodeAt(0) - 64, 0);
    const v = kid(c, 'v')?.text ?? '';
    out.set(`R${m[2]}C${col}`, c.attrs.t === 's' ? sst[Number(v)]! : v === '' ? '' : Number(v));
  }
  return out;
}

/** Every package check of AC-20 on the deck and its embedded workbook, the chart's part, type and relationship. */
function packageChecks(bytes: Uint8Array, c: Chart): void {
  const pkg = readPackage(bytes);
  assert.deepEqual(faultLines(packageFaults(pkg)), [], 'the deck package');
  assert.match(typeOf(pkg, c.part) ?? '', /drawingml\.chart\+xml$/);
  assert.equal(c.part, 'ppt/charts/chart1.xml');
  assert.deepEqual(targets(pkg, 'ppt/slides/slide1.xml', 'chart'), [c.part]);
  assert.deepEqual(targets(pkg, c.part, 'package'), [c.embedding]);
  assert.equal(c.embedding, 'ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx');
  assert.equal(typeOf(pkg, c.embedding!), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  for (const p of pkg.parts) assert.ok(typeOf(pkg, p) !== null, `${p} has a content type`);
  for (const rs of pkg.rels.values()) for (const r of rs) if (r.part !== null) assert.ok(pkg.parts.includes(r.part), `${r.target} exists`);
  const inner = pkg.z.files.get(c.embedding!)!;
  assert.deepEqual(faultLines(packageFaults(readPackage(inner))), [], 'the embedded workbook package');
  // The chart's caches equal the workbook's cells (AC-20, every series).
  const cells = workbookCells(inner);
  const doc = parseXml(c.xml);
  for (const ser of all(doc, 'c:ser')) {
    for (const ref of ['c:tx', 'c:cat', 'c:val']) {
      const node = kid(ser, ref)!;
      const { sheet, cells: refs } = rangeCells(all(node, 'c:f')[0]!.text);
      assert.equal(sheet, 'Sheet1');
      const pts = all(node, 'c:pt').map((p) => kid(p, 'c:v')?.text ?? '');
      assert.equal(pts.length, refs.length);
      refs.forEach((rc, i) => {
        const v = cells.get(`R${rc.r}C${rc.c}`);
        if (ref === 'c:val') assert.equal(v, Number(pts[i]), `${ref} point ${i}: cell ${String(v)}, cache ${pts[i]}`);
        else assert.equal(String(v), pts[i]);
      });
    }
  }
  assert.deepEqual(orderFaults(c.xml), [], 'the schema order of the chart part');
}

const HAND = spec(['One', 'Two', 'Three'], [
  { name: 'Equity', values: [75, (1.5 / 3) * 100, 0] },
  { name: 'Debt', values: [25, (1 / 3) * 100, 100] },
  { name: 'Hybrid', values: [0, (0.5 / 3) * 100, 0] },
]);

describe('100% stacked column chart: the hand example', () => {
  test('a native chart part with its own workbook; series, colours, values, labels by hand', async () => {
    const { bytes, labels } = await deckOf(HAND);
    const c = await chartOf(bytes);
    assert.deepEqual(barChartFaults(c, want(HAND), det(c)), []);
    packageChecks(bytes, c);
    // By hand (header).
    assert.deepEqual(labels.series.map((s) => s.points), [['75.0%', '50.0%', null], ['25.0%', '33.3%', '100.0%'], [null, '16.7%', null]]);
    assert.deepEqual(c.seriesList.map((s) => s.labels.map((l) => (l.deleted ? null : l.text))), [['75.0%', '50.0%', null], ['25.0%', '33.3%', '100.0%'], [null, '16.7%', null]]);
    assert.deepEqual(c.seriesList.map((s) => [s.name, s.colour]), [['Equity', hex('tan')], ['Debt', hex('gold')], ['Hybrid', hex('grey75')]]);
    assert.deepEqual(c.seriesList.map((s) => s.values), [[75, 50, 0], [25, 33.33333333333333, 100], [0, 16.666666666666664, 0]], 'the shares exactly, as given');
    assert.equal(c.descr, HAND.altText);
    assert.equal(c.name, 'T-01 mix chart');
    // The frame on the slide: the box in points.
    const frame = (await slideInventory(bytes, lib.JSZip)).slides[0]!.shapes[0]!;
    assert.deepEqual([frame.x, frame.y, frame.w, frame.h], [13, 100, 458, 245]);
    // The workbook holds 0 for a 0 part (PptxGenJS wrote an empty cell) and its table range has no stray apostrophe.
    const inner = readPackage(readPackage(bytes).z.files.get(c.embedding!)!);
    assert.match(inner.text('xl/worksheets/sheet1.xml'), /<c r="D2"><v>0<\/v><\/c>/);
    assert.doesNotMatch(inner.text('xl/worksheets/sheet1.xml'), /<v><\/v>/);
    assert.match(inner.text('xl/tables/table1.xml'), /\bref="A1:D4"/);
  });

  test('the legend lists the series in series order; the series are drawn bottom to top in that order', async () => {
    const c = await chartOf((await deckOf(HAND)).bytes);
    const doc = parseXml(c.xml);
    const sers = all(doc, 'c:ser');
    assert.deepEqual(sers.map((s) => [kid(s, 'c:idx')?.attrs.val, kid(s, 'c:order')?.attrs.val]), [['0', '0'], ['1', '1'], ['2', '2']]);
    assert.deepEqual(all(doc, 'c:legendEntry'), [], 'no legend entry is hidden or reordered');
    assert.deepEqual(c.seriesList.map((s) => s.name), ['Equity', 'Debt', 'Hybrid']);
  });

  test('deterministic: the same input gives the same bytes, also when PptxGenJS has counted other charts before', async () => {
    const a = (await deckOf(HAND)).bytes;
    const b = (await deckOf(HAND)).bytes;
    assert.deepEqual(Buffer.from(a), Buffer.from(b));
    // A deck with a pie first and then the bar: the bar's part is renamed 2 and its workbook 2, whatever the counter.
    const pptx = new lib.PptxGenJS() as PptxPresentation;
    pptx.layout = 'LAYOUT_WIDE';
    pptx.addSlide().addChart('pie', [{ name: 'p', labels: ['a', 'b'], values: [1, 2] }], { x: 1, y: 1, w: 2, h: 2, chartColors: ['DBC8B2', 'BD9568'], objectName: 'P pie' });
    const labels = addPercentStackedBar(pptx.addSlide(), HAND);
    const two = await postprocessDeck((await pptx.write({ outputType: 'uint8array' })) as Uint8Array, { now: NOW, charts: [labels] }, lib.JSZip);
    const pkg = readPackage(two);
    assert.ok(pkg.parts.includes('ppt/charts/chart2.xml') && pkg.parts.includes('ppt/embeddings/Microsoft_Excel_Worksheet2.xlsx'));
    assert.deepEqual(faultLines(packageFaults(pkg)), []);
    // The bar part of the two-chart deck equals the one-chart deck's part, byte for byte.
    assert.equal(pkg.text('ppt/charts/chart2.xml'), readPackage(a).text('ppt/charts/chart1.xml'));
  });
});

describe('100% stacked column chart: sizes and counts', () => {
  const evenly = (n: number, k: number, salt: number): Array<{ name: string; values: number[] }> =>
    ASSETS.slice(0, k).map((name, s) => ({ name, values: Array.from({ length: n }, (_x, i) => (k === 1 ? 100 : ((i + salt) % k === s ? 100 - (k - 1) * (100 / (2 * k)) : 100 / (2 * k)))) }));
  for (const [n, k] of [[1, 1], [1, 8], [12, 3], [30, 3], [12, 8], [30, 8]] as const) {
    test(`${n} categor${n === 1 ? 'y' : 'ies'}, ${k} series`, async () => {
      const s = spec(Array.from({ length: n }, (_x, i) => `Entity ${String(i + 1).padStart(2, '0')}`), evenly(n, k, 0), { categoryLabelRotation: n > 12 ? -45 : 0 });
      for (let i = 0; i < n; i++) assert.ok(Math.abs(s.series.reduce((t, x) => t + x.values[i]!, 0) - 100) < 1e-9);
      const { bytes } = await deckOf(s);
      const c = await chartOf(bytes);
      assert.deepEqual(barChartFaults(c, want(s), det(c)), []);
      packageChecks(bytes, c);
      assert.equal(c.seriesList.length, k);
      assert.ok(c.seriesList.every((x) => x.categories.length === n && x.labels.length === n));
      // colours: the category tokens by series name
      assert.deepEqual(c.seriesList.map((x) => x.colour), ASSETS.slice(0, k).map(cat));
    });
  }
});

describe('100% stacked column chart: segments and sums', () => {
  test('a 0 segment and a segment under 2% have no label; 2.00% has one; labels are never adjusted', async () => {
    const s = spec(['A', 'B', 'C'], [
      { name: 'Equity', values: [98.006, 97, 100] },
      { name: 'Debt', values: [1.994, 2.004, 0] },
      { name: 'Hybrid', values: [0, 0.996, 0] },
    ]);
    const c = await chartOf((await deckOf(s)).bytes);
    assert.deepEqual(barChartFaults(c, want(s), det(c)), []);
    assert.deepEqual(c.seriesList.map((x) => x.labels.map((l) => (l.deleted ? null : l.text))), [['98.0%', '97.0%', '100.0%'], [null, '2.0%', null], [null, null, null]]);
    assert.deepEqual([segmentLabel(1.994, 2), segmentLabel(2.004, 2), segmentLabel(2, 2), segmentLabel(0, 2), segmentLabel(0, 0)], [null, '2.0%', '2.0%', null, null]);
  });

  test('a category whose shares add to 99.99 or 100.01 is drawn, its labels as given; further off is refused', async () => {
    const s = spec(['Low', 'High'], [{ name: 'Equity', values: [33.33, 33.34] }, { name: 'Debt', values: [33.33, 33.34] }, { name: 'Hybrid', values: [33.33, 33.33] }]);
    const c = await chartOf((await deckOf(s)).bytes);
    assert.deepEqual(barChartFaults(c, want(s), det(c)), []);
    assert.deepEqual(c.seriesList.map((x) => x.labels.map((l) => l.text)), [['33.3%', '33.3%'], ['33.3%', '33.3%'], ['33.3%', '33.3%']]);
    assert.equal(SUM_TOLERANCE, 0.05);
    const slide = new lib.PptxGenJS().addSlide() as never;
    assert.throws(() => addPercentStackedBar(slide, spec(['X'], [{ name: 'Equity', values: [60] }, { name: 'Debt', values: [39.9] }])), /add up to 99\.9/);
    assert.throws(() => addPercentStackedBar(slide, spec(['X'], [{ name: 'Equity', values: [-1] }, { name: 'Debt', values: [101] }])), /not a share of 0 or more/);
    assert.throws(() => addPercentStackedBar(slide, spec(['X'], [{ name: 'Equity', values: [Number.NaN] }])), /not a share/);
    assert.throws(() => addPercentStackedBar(slide, spec(['X', 'Y'], [{ name: 'Equity', values: [100] }])), /1 values for 2 categories/);
    assert.throws(() => addPercentStackedBar(slide, spec([], [{ name: 'Equity', values: [] }])), /no category/);
    assert.throws(() => addPercentStackedBar(slide, spec(['X'], [])), /no series/);
    assert.throws(() => addPercentStackedBar(slide, spec(['X'], [{ name: 'Equity', values: [0] }])), /add up to 0/);
    assert.throws(() => addPercentStackedBar(slide, { ...spec(['X'], [{ name: 'Equity', values: [100] }]), labelMinPct: Number.NaN }), /label threshold/);
  });
});

describe('100% stacked column chart: text', () => {
  test('names with &, <, quotes and non-Latin letters are escaped and read back as given; long names whole', async () => {
    const long = 'Synthetic Entity With A Long Name 40 ch';
    assert.equal(long.length, 39);
    const names = ['A & B <C> "q" \'s\'', 'Ünïcödé 客户 ग्राहक', `${long}X`, 'Ctl\u0007Char', '$& $\' $$'];
    const s = spec(names, [{ name: 'Equity', values: [50, 60, 70, 80, 90] }, { name: 'Debt', values: [50, 40, 30, 20, 10] }], { categoryLabelRotation: -45, altText: 'Alt & <text>' });
    const { bytes } = await deckOf(s);
    const c = await chartOf(bytes);
    assert.deepEqual(barChartFaults(c, want(s), det(c)), []);
    packageChecks(bytes, c);
    assert.deepEqual(c.seriesList[0]!.categories, ['A & B <C> "q" \'s\'', 'Ünïcödé 客户 ग्राहक', `${long}X`, 'CtlChar', '$& $\' $$']);
    assert.equal(c.descr, 'Alt & <text>');
    assert.match(c.xml, /A &amp; B &lt;C&gt;/);
    assert.equal(c.catAxis?.rotation, -45);
    // A series name with the same characters.
    const t = spec(['X'], [{ name: 'Equity', values: [100] }]);
    t.series[0] = { ...t.series[0]!, name: 'Eq & <ui> "t"' };
    const c2 = await chartOf((await deckOf(t)).bytes);
    assert.equal(c2.seriesList[0]!.name, 'Eq & <ui> "t"');
  });

  test('fonts and sizes are declared and are tokens; colours are the tokens\'; nothing names a person or a path', async () => {
    for (const k of Object.values(STACKED_BAR_SIZES.roles)) assert.ok(typeof k === 'string' && k in T, `${String(k)} is a type token`);
    assert.deepEqual(STACKED_BAR_SIZES.roles, { 'data labels': 'chartLabel', legend: 'legend', 'category axis': 'chartLabel', 'value axis': 'chartLabel' });
    const { bytes } = await deckOf(HAND);
    const pkg = readPackage(bytes);
    const xml = pkg.text('ppt/charts/chart1.xml');
    // every typeface Cambria, every size a declared token, every colour a token
    assert.deepEqual([...new Set([...xml.matchAll(/typeface="([^"]*)"/g)].map((m) => m[1]))], [FONT]);
    assert.deepEqual([...new Set([...xml.matchAll(/\bsz="(\d+)"/g)].map((m) => Number(m[1]) / 100))], [T.chartLabel]);
    assert.equal(T.legend, T.chartLabel, 'legend and labels share 9 pt today');
    const tokenHex = new Set(Object.values(TOKENS.colour).map((h) => h.slice(1).toUpperCase()));
    for (const m of xml.matchAll(/srgbClr val="([0-9A-Fa-f]{6})"/g)) assert.ok(tokenHex.has(m[1]!.toUpperCase()), `colour ${m[1]} is a token`);
    // Text in the part: only the categories, the series names, the labels, formulas and format codes.
    const texts = new Set([...xml.matchAll(/<(?:c:v|a:t|c:f|c:formatCode)>([^<]*)</g)].map((m) => m[1]!));
    const allowed = new Set(['One', 'Two', 'Three', 'Equity', 'Debt', 'Hybrid', '75.0%', '50.0%', '25.0%', '33.3%', '100.0%', '16.7%', 'General']);
    for (const t of texts) assert.ok(allowed.has(t) || /^Sheet1!\$[A-Z]\$\d+(:\$[A-Z]\$\d+)?$/.test(t) || /^[\d.]+$/.test(t), `unexpected text ${t}`);
    for (const part of [xml, ...readPackage(pkg.z.files.get('ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx')!).parts.map((p) => readPackage(pkg.z.files.get('ppt/embeddings/Microsoft_Excel_Worksheet1.xlsx')!).text(p))]) {
      assert.doesNotMatch(part, /[A-Za-z]:\\|\/Users\/|\/home\/|\\Users\\|OneDrive|session/i);
    }
  });
});

describe('100% stacked column chart: the rewrite refuses what it cannot label', () => {
  test('element order is asserted; a doctored part fails the order check', async () => {
    const xml = (await chartOf((await deckOf(HAND)).bytes)).xml;
    assert.deepEqual(orderFaults(xml), []);
    // numFmt before tx in a data label
    const swapped = xml.replace(/(<c:dLbl><c:idx val="0"\/>)(<c:tx>[\s\S]*?<\/c:tx>)(<c:numFmt [^>]*\/>)/, (_a, i: string, tx: string, f: string) => `${i}${f}${tx}`);
    assert.notEqual(swapped, xml);
    assert.ok(orderFaults(swapped).some((l) => /<c:tx> after <c:numFmt>/.test(l)));
    // PptxGenJS's third axis id
    assert.ok(orderFaults(xml.replace('</c:barChart>', '<c:axId val="2094734556"/></c:barChart>')).some((l) => /3 <c:axId>/.test(l)));
    // a deleted label that keeps its group
    assert.ok(orderFaults(xml.replace('<c:delete val="1"/></c:dLbl>', '<c:delete val="1"/><c:showVal val="1"/></c:dLbl>')).some((l) => /<c:delete> beside/.test(l)));
    // dLblPos before txPr in the series defaults
    assert.ok(orderFaults(xml.replace(/(<c:txPr>[\s\S]*?<\/c:txPr>)(<c:dLblPos val="ctr"\/>)/, (_a, t: string, p: string) => `${p}${t}`)).length > 0);
  });

  test('a doctored chart fails the bar checks: wrong grouping, a 0 label printed, a picture instead of the chart', async () => {
    const { bytes } = await deckOf(HAND);
    const c = await chartOf(bytes);
    const w = want(HAND);
    assert.ok(barChartFaults(c, w, det({ ...c, bar: { ...c.bar!, grouping: 'stacked' } })).some((l) => l.startsWith('grouping')));
    const zero = structuredClone(c);
    zero.seriesList[2]!.labels[0] = { ...zero.seriesList[2]!.labels[0]!, deleted: false, text: '0.0%' };
    assert.ok(barChartFaults(zero, w, det(zero)).some((l) => l.startsWith('series 2 point 0 label')));
    assert.ok(barChartFaults(c, w, det({ ...c, seriesList: [...c.seriesList].reverse() })).some((l) => l.startsWith('series 0 name')), 'legend order');
    assert.ok(barChartFaults(c, w, det({ ...c, valAxis: { ...c.valAxis!, max: 100 } })).some((l) => l.startsWith('value axis')));
    // A picture where the chart should be: the slide holds no chart and its one shape is a picture.
    const pptx = new lib.PptxGenJS() as PptxPresentation;
    pptx.layout = 'LAYOUT_WIDE';
    pptx.addSlide().addImage({ data: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', x: 1, y: 1, w: 1, h: 1, objectName: 'T-01 mix chart' });
    const pic = await postprocessDeck((await pptx.write({ outputType: 'uint8array' })) as Uint8Array, { now: NOW, charts: [] }, lib.JSZip);
    await assert.rejects(chartOf(pic));
  });

  test('rewriteBarLabels refuses a pie, a stacked (not 100%) chart, bars, and a label count that does not match', async () => {
    const xml = readPackage((await deckOf(HAND)).bytes).text('ppt/charts/chart1.xml');
    const raw = await (async () => {
      const pptx = new lib.PptxGenJS() as PptxPresentation;
      const labels = addPercentStackedBar(pptx.addSlide(), HAND);
      const z = await lib.JSZip.loadAsync((await pptx.write({ outputType: 'uint8array' })) as Uint8Array);
      const part = Object.keys(z.files).find((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k))!;
      return { xml: await z.file(part)!.async('string'), labels };
    })();
    assert.ok(rewriteBarLabels(raw.xml, raw.labels).includes('<c:dLbl>'));
    assert.throws(() => rewriteBarLabels(raw.xml.replace('val="percentStacked"', 'val="stacked"'), raw.labels), /not 100% stacked/);
    assert.throws(() => rewriteBarLabels(raw.xml.replace('<c:barDir val="col"/>', '<c:barDir val="bar"/>'), raw.labels), /not columns/);
    assert.throws(() => rewriteBarLabels(raw.xml.replace(/<c:barChart>/g, '<c:pieChart>').replace(/<\/c:barChart>/g, '</c:pieChart>'), raw.labels), /not one bar chart/);
    assert.throws(() => rewriteBarLabels(raw.xml, { ...raw.labels, series: raw.labels.series.slice(1) }), /3 series for 2 label sets/);
    assert.throws(() => rewriteBarLabels(raw.xml, { ...raw.labels, series: raw.labels.series.map((s) => ({ points: s.points.slice(1) })) }), /3 points for 2 labels/);
    assert.throws(() => rewritePieLabels(xml, { objectName: 'x', font: FONT, sizePt: 9, labelColour: '222222', borderColour: null, points: [] }), /not a one-series pie chart/);
    // a label holding $ patterns is written as given (N14)
    const dollar = { ...raw.labels, series: raw.labels.series.map((s) => ({ points: s.points.map((p) => (p === null ? null : `${p} $& $'`)) })) };
    assert.ok(rewriteBarLabels(raw.xml, dollar).includes('<a:t>75.0% $&amp; $&apos;</a:t>'));
    // the workbook repairs touch only what they name
    assert.equal(zeroCells('<c r="B2"><v>1.5</v></c><c r="C2"><v></v></c>'), '<c r="B2"><v>1.5</v></c><c r="C2"><v>0</v></c>');
    assert.equal(tableRef('<table ref="A1:D3\'" x="1">'), '<table ref="A1:D3" x="1">');
    assert.equal(tableRef('<table ref="A1:D3">'), '<table ref="A1:D3">');
  });
});
