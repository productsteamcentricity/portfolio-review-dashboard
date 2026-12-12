// covers: E-54 DA-17 BR-6.1
// Slide C-09 Client Allocation (piece W-117a): the screen's Client Allocation matrix as a native table under a native
// 100% stacked column chart of each client's asset mix. The real chain: a synthetic base file -> the page's reader and
// engine (tests/helpers/node-wiring.ts) -> buildOverviewVM (the screen's view-model) -> entityMixOf -> renderC09 ->
// postprocessDeck, read back as zip/XML only (slide-inventory.ts, pptx-package.ts). Synthetic names only.
//
// Hand example (ticket W-117, rows in ASSET_ORDER Equity, Debt, Hybrid per ticket check 10 F1), Crore:
//   One: Equity 3.00, Debt 1.00 (4.00); Two: Equity 1.50, Hybrid 0.50, Debt 1.00 (3.00); Three: Debt 3.00 (3.00).
//   Family 10.00. Columns by CMV, a tie in file order: One, Two, Three. "% of total CMV" 40%, 30%, 30%.
//   Mix: One Equity 75.0 Debt 25.0; Two Equity 50.0 Debt 33.3 Hybrid 16.7 (16.6667; printed 100.0); Three Debt 100.0.
//   Remainder: Four with 1.00 each of Equity, Debt, Hybrid prints 33.3 x 3 = 99.9: the rounding sentence.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { chartDetail, slideInventory, textAt, type Slide } from '../../helpers/slide-inventory.ts';
import { faultLines, packageFaults, readPackage } from '../../helpers/pptx-package.ts';
import { orderFaults } from '../../helpers/bar-chart-checks.ts';
import { unzip } from '../../helpers/unzip.ts';
import { postprocessDeck } from '../../../app/src/exports/pptx/postprocess.ts';
import { FONT, typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import type { PptxPresentation } from '../../../app/src/exports/pptx/pptxgen-types.ts';
import { addPercentStackedBar } from '../../../app/src/exports/pptx/stacked-bar.ts';
import {
  C09_HEADING, C09_SIZES, ENTITY_LAYOUT, entityNames, leftOutOfChartSentence, printedAddsUp, renderC09,
} from '../../../app/src/exports/pptx/components/C-09-client-allocation.ts';
import { entityMixOf } from '../../../app/src/views/entity-mix.ts';
import { ROUNDING_SENTENCE } from '../../../app/src/views/amc.ts';
import { hiddenMatrixSentence } from '../../../app/src/ui/matrix-text.ts';
import type { OverviewVM } from '../../../app/src/views/overview-vm.ts';
import { runFamily } from '../../helpers/full-review.ts';
import { deckInputsOf } from '../../../app/src/ui/store.ts';
import { deckPlanOf, R_C09_SCOPE } from '../../../app/src/views/deck-picker-vm.ts';
import { resolveSelection } from '../../../app/src/exports/pptx/deck-picker.ts';

const lib = loadPptxGenJS();
const NOW = '2026-10-24T00:00:00.000Z';
const CR = 10_000_000;
const N = entityNames('C-09');
const MARKER = 'Preview build, not for client use';

const row = (client: string, asset: string, cr: number, o: Partial<BookRow> = {}): BookRow =>
  bookRow({ client, asset, name: `Fund ${client} ${asset} ${cr}`, mv: Math.round(cr * CR), invested: Math.round(Math.abs(cr) * CR * 0.8), ...o });

function run(rows: BookRow[], id = 'c09') {
  return reviewOf(nodeWiring(), { id, bytes: baseWith(rows) });
}

async function deck(vm: OverviewVM, withoutClient: number) {
  const pptx = new lib.PptxGenJS() as PptxPresentation;
  pptx.layout = 'LAYOUT_WIDE';
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.title = 'C-09 test deck';
  const result = renderC09(pptx, vm, { withoutClient, logo: null, measure: cambria, previewMarker: MARKER });
  const raw = (await pptx.write({ outputType: 'uint8array' })) as Uint8Array;
  const bytes = await postprocessDeck(raw, { now: NOW, charts: result.charts }, lib.JSZip);
  const inv = await slideInventory(bytes, lib.JSZip as never);
  return { bytes, result, inv };
}

const HAND: BookRow[] = [
  row('One', 'Equity', 3.0, { dist: 'East' }), row('One', 'Debt', 1.0, { dist: 'East' }),
  row('Two', 'Equity', 1.5, { dist: 'East' }), row('Two', 'Hybrid', 0.5, { dist: 'West' }), row('Two', 'Debt', 1.0, { dist: 'West' }),
  row('Three', 'Debt', 3.0, { dist: 'West' }),
];

const footOf = (s: Slide): string => s.shapes.find((x) => x.name === 'chrome footnote')?.text ?? '';
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-9;

describe('C-09 the hand example, cell by cell', () => {
  const { review, vm } = run(HAND);
  const m = vm.matrices.client;

  test('the matrix the screen shows (F1 row order) and the mix by entityMixOf', () => {
    assert.deepEqual(m.columns.map((c) => c.label), ['One', 'Two', 'Three']);
    assert.deepEqual(m.rows.map((r) => `${r.kind}:${r.label}`), ['asset:Equity', 'product:Mutual Funds', 'asset:Debt', 'product:Mutual Funds', 'asset:Hybrid', 'product:Mutual Funds', 'total:Grand Total']);
    const mix = entityMixOf(m);
    assert.deepEqual(mix.assets, ['Equity', 'Debt', 'Hybrid']);
    const want = [[75, 25, 0], [50, 100 / 3, 50 / 3], [0, 100, 0]];
    mix.columns.forEach((c, i) => c.shares!.forEach((s, k) => assert.ok(Math.abs(s - want[i]![k]!) < 1e-9, `${c.label} ${k}: ${s}`)));
    for (const c of mix.columns) assert.ok(near(c.shares!.reduce((a, b) => a + b, 0), 100), `${c.label} adds to 100`);
    assert.ok(printedAddsUp(mix.columns[1]!.shares!));
    assert.ok(!printedAddsUp([100 / 3, 100 / 3, 100 / 3]), '33.3 x 3 is 99.9');
  });

  test('title, heading, chart, table (continued on a second slide), every cell the screen\'s own text', async () => {
    const { bytes, result, inv } = await deck(vm, review.totals.counts.withoutClient);
    // Measured: the header, six body rows, the Grand Total and the share row (9 x 16.8 pt) do not fit the 121.2 pt under
    // the chart, so the table runs on: Equity and its product under the chart, the rest on slide 2 (an asset row never
    // ends a page; the header, the Grand Total and the share row on both).
    assert.equal(result.pages, 2);
    assert.deepEqual(result.layout.map((l) => [l.chart, l.table]), [[true, true], [false, true]]);
    assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
    const s = inv.slides[0]!;
    assert.deepEqual(inv.slides.map((x) => x.shapes.find((y) => y.name === 'chrome title')!.text), ['CLIENT ALLOCATION (1/2)', 'CLIENT ALLOCATION (2/2)']);
    assert.equal(s.shapes.find((x) => x.name === N.heading)!.text, C09_HEADING);
    assert.equal(C09_HEADING, 'Asset mix of each client (% of that client\'s market value)');
    assert.equal(s.shapes.find((x) => x.name === N.tableLabel)!.text, `Client Allocation ${vm.meta.unitHeader}`);
    const pagesText = inv.slides.map((x) => x.tables.find((y) => y.name === N.table)!.rows.map((r) => r.cells.map((c) => c.text)));
    for (const p of pagesText) {
      assert.deepEqual(p[0], ['Asset Class', 'One', 'Two', 'Three', 'Total']);
      assert.deepEqual(p.slice(-2).map((r) => r[0]), ['Grand Total', '% of total CMV']);
    }
    const text = [pagesText[0]![0]!, ...pagesText.flatMap((p) => p.slice(1, -2)), ...pagesText[0]!.slice(-2)];
    m.rows.forEach((r, i) => assert.deepEqual(text[i + 1], [r.label, ...r.cells.map((f) => f.display.text), r.total.display.text]));
    assert.deepEqual(text[m.rows.length + 1], ['% of total CMV', ...m.columns.map((c) => c.share.display.text), '']);
    // By hand (Crore, unrounded values of the view-model's figures).
    const v = (i: number) => m.rows[i]!.cells.map((f) => (f.shown.kind === 'value' ? f.shown.v : NaN));
    assert.deepEqual([v(0), v(2), v(4), v(6)].map((xs) => xs.map((x) => Math.round(x * 100) / 100)), [[3, 1.5, 0], [1, 1, 3], [0, 0.5, 0], [4, 3, 3]]);
    assert.deepEqual(m.columns.map((c) => (c.share.value.kind === 'value' ? Math.round(c.share.value.v * 100) / 100 : NaN)), [40, 30, 30]);
    // Every figure location reads back its figure's text (the join of tests/integration/cross-output.test.ts).
    const byKey = new Map(m.rows.flatMap((r) => [...r.cells, r.total]).concat(m.columns.map((c) => c.share)).map((f) => [f.key, f]));
    assert.ok(result.figures.length > 0);
    for (const loc of result.figures) assert.equal(textAt(inv.slides[loc.page - 1]!, loc.cell), byKey.get(loc.key)!.display.text, loc.key);
    // The chart: native, 458 x 245 pt, categories, series, labels, colours.
    const c = s.charts.find((x) => x.name === `${N.chart} 1`)!;
    const frame = s.shapes.find((x) => x.name === `${N.chart} 1`)!;
    assert.equal(frame.kind, 'chart', 'a native chart, not a picture');
    assert.deepEqual([frame.x, frame.y, frame.w, frame.h].map((x) => Math.round(x * 10) / 10), [13, 99.5, 458, 245]);
    assert.equal(c.descr, C09_HEADING);
    assert.deepEqual(orderFaults(c.xml), []);
    const d = chartDetail(c.xml);
    assert.deepEqual([d.bar?.dir, d.bar?.grouping], ['col', 'percentStacked']);
    assert.deepEqual(d.series.map((x) => x.name), ['Equity', 'Debt', 'Hybrid']);
    assert.deepEqual(d.series[0]!.categories, ['One', 'Two', 'Three']);
    assert.deepEqual(d.series.map((x) => x.labels.map((l) => (l.deleted ? null : l.text))), [['75.0%', '50.0%', null], ['25.0%', '33.3%', '100.0%'], [null, '16.7%', null]]);
    for (const x of d.series) for (const l of x.labels.filter((y) => !y.deleted)) assert.deepEqual([l.size, l.font], [typeSize('chartLabel'), FONT]);
    for (const a of [d.catAxis!, d.valAxis!]) assert.deepEqual([a.size, a.font], [typeSize('chartLabel'), FONT]);
    assert.equal(c.legend?.size, typeSize('legend'));
    // The footnote: the screen's header note as a sentence; no left-out or rounding sentence here.
    assert.ok(footOf(s).includes('3 clients.'), footOf(s));
    assert.ok(!footOf(s).includes(ROUNDING_SENTENCE) && !footOf(s).includes('left out of the chart'));
    // The chart's embedded workbook holds the shares and the names as text.
    const files = unzip(bytes).files;
    const emb = [...files.keys()].find((k) => /^ppt\/embeddings\/.+\.xlsx$/.test(k))!;
    const book = unzip(files.get(emb)!).files;
    const sheet = new TextDecoder().decode(book.get('xl/worksheets/sheet1.xml')!);
    assert.ok(!/<f>/.test(sheet), 'no formula in the chart workbook');
    // Declared sizes: the two labels at panelHeading.
    for (const name of [N.heading, N.tableLabel]) for (const r of s.shapes.find((x) => x.name === name)!.runs) assert.equal(r.size, typeSize(C09_SIZES.roles[name] as 'panelHeading'));
  });

  test('determinism: the same review gives the same bytes', async () => {
    const a = await deck(vm, 0);
    const b = await deck(vm, 0);
    assert.equal(Buffer.compare(Buffer.from(a.bytes), Buffer.from(b.bytes)), 0);
  });
});

describe('C-09 left out of the chart, the rounding sentence', () => {
  test('a remainder column, a negative part and a zero column: table keeps them, chart leaves them out with the sentence', async () => {
    const rows = [...HAND,
      row('Four', 'Equity', 1.01), row('Four', 'Debt', 1.01), row('Four', 'Hybrid', 1.01),
      row('Five', 'Equity', 2.0), row('Five', 'Debt', -0.5),
      row('Six', 'Equity', 0.25), row('Six', 'Hybrid', -0.25)];
    const { review, vm } = run(rows);
    const m = vm.matrices.client;
    const { inv, result } = await deck(vm, review.totals.counts.withoutClient);
    const s = inv.slides[0]!;
    const header = s.tables[0]!.rows[0]!.cells.map((c) => c.text);
    for (const who of ['One', 'Two', 'Three', 'Four', 'Five', 'Six']) assert.ok(header.includes(who), `${who} in the table`);
    const cats = chartDetail(s.charts[0]!.xml).series[0]!.categories;
    assert.deepEqual(cats, m.columns.map((c) => c.label).filter((x) => x !== 'Five' && x !== 'Six'));
    const leftOut = m.columns.map((c) => c.label).filter((x) => x === 'Five' || x === 'Six');
    assert.ok(footOf(s).includes(leftOutOfChartSentence('client', leftOut)), footOf(s));
    assert.equal(leftOutOfChartSentence('client', leftOut), `Clients with a market value of 0 or less, or with a negative part, are left out of the chart: ${leftOut.join(', ')}.`); // D49 (a)
    assert.ok(footOf(s).includes(ROUNDING_SENTENCE), footOf(s));
    assert.deepEqual(result.layout[0]!.leftOut, leftOut);
    // Four's printed labels are 33.3 each (99.9), never adjusted.
    const four = cats.indexOf('Four');
    assert.deepEqual(chartDetail(s.charts[0]!.xml).series.map((x) => x.labels[four]!.text), ['33.3%', '33.3%', '33.3%']);
  });

  test('every column left out: no chart, the not-drawn note and the sentence', async () => {
    const { review, vm } = run([row('Alpha', 'Equity', 1.0), row('Alpha', 'Debt', -0.2), row('Beta', 'Equity', 1.0), row('Beta', 'Hybrid', -0.1)]);
    const { inv } = await deck(vm, review.totals.counts.withoutClient);
    const s = inv.slides[0]!;
    assert.equal(s.charts.length, 0);
    const note = s.shapes.find((x) => x.name === N.chartEmpty)!;
    // D53 (W-117c; the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): "Chart not
    // drawn." followed, in the same box, by the D49 (a) sentence; the footnote no longer carries that sentence.
    assert.equal(note.text, 'Chart not drawn. Clients with a market value of 0 or less, or with a negative part, are left out of the chart: Beta, Alpha.');
    assert.equal(note.text, `Chart not drawn. ${leftOutOfChartSentence('client', ['Beta', 'Alpha'])}`);
    for (const r of note.runs) assert.equal(r.size, typeSize('body'));
    assert.equal(footOf(s), 'Portfolio as on 30 Sep 2026. 2 clients.');
  });
});

describe('C-09 many clients, long names, hostile text', () => {
  const NAMES = (n: number): string[] => Array.from({ length: n }, (_x, i) => `Client ${String(i + 1).padStart(2, '0')}`);
  for (const n of [2, 12, 30, 60]) {
    test(`${n} clients: blocks of ${ENTITY_LAYOUT.cols}, each block's first page with its chart, every client once, inside the content area`, async () => {
      const rows = NAMES(n).flatMap((c, i) => [row(c, 'Equity', 1 + i * 0.013), row(c, 'Debt', 0.5 + i * 0.007)]);
      const { review, vm } = run(rows, `c09-${n}`);
      const { inv, result, bytes } = await deck(vm, review.totals.counts.withoutClient);
      assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
      const blocks = Math.ceil(n / ENTITY_LAYOUT.cols);
      assert.equal(new Set(result.layout.map((l) => l.block)).size, blocks);
      assert.equal(result.layout.filter((l) => l.chart).length, blocks);
      const cats = inv.slides.flatMap((s) => s.charts.flatMap((c) => chartDetail(c.xml).series[0]!.categories));
      assert.deepEqual([...cats].sort(), vm.matrices.client.columns.map((c) => c.label).sort(), 'every client in one chart, once');
      const heads = inv.slides.flatMap((s) => s.tables.map((t) => t.rows[0]!.cells.map((c) => c.text).slice(1, -1)));
      assert.deepEqual([...new Set(heads.flat())].sort(), [...cats].sort(), 'every client in the table');
      inv.slides.forEach((s, i) => {
        const title = s.shapes.find((x) => x.name === 'chrome title')!.text;
        assert.equal(title, result.pages > 1 ? `CLIENT ALLOCATION (${i + 1}/${result.pages})` : 'CLIENT ALLOCATION');
        for (const c of s.charts) assert.ok(chartDetail(c.xml).series[0]!.categories.length <= ENTITY_LAYOUT.cols);
        for (const sh of s.shapes) {
          if (sh.name.startsWith('chrome')) continue;
          assert.ok(sh.x >= 13 - 0.05 && sh.x + sh.w <= 947 + 0.05 && sh.y >= 70 - 0.05 && sh.y + sh.h <= 495 + 0.05, `slide ${i + 1} ${sh.name}`);
        }
        const boxes = s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;
        assert.ok(boxes <= (ENTITY_LAYOUT.textBoxBudget as number), `slide ${i + 1}: ${boxes} text boxes`);
        for (const sh of s.shapes) for (const r of sh.runs) assert.ok(r.size === null || r.size >= typeSize('footnote'), `${sh.name} ${r.size}`);
        for (const t of s.tables) for (const r of t.rows) for (const c of r.cells) for (const x of c.runs) assert.equal(x.size, typeSize('table'));
        // the Grand Total and the "% of total CMV" row close every page's table
        for (const t of s.tables) assert.deepEqual(t.rows.slice(-2).map((r) => r.cells[0]!.text), ['Grand Total', '% of total CMV']);
      });
    });
  }

  test('one client: the matrix is hidden, the slide is not drawn, and the screen\'s sentence says why', () => {
    const { vm } = run([row('Solo', 'Equity', 1.0), row('Solo', 'Debt', 2.0)]);
    assert.equal(vm.matrices.client.shown, false);
    assert.throws(() => renderC09(new lib.PptxGenJS() as PptxPresentation, vm, { withoutClient: 0, logo: null, measure: cambria, previewMarker: MARKER }), /hidden/);
    assert.match(hiddenMatrixSentence(vm.matrices.client), /^Single client: Solo holds every included holding\./);
  });

  test('40-character and hostile names: whole in the table and the chart, never a formula, the labels at -45 degrees', async () => {
    const long = 'Long Client Name That Runs To Forty Chrs';
    assert.equal(long.length, 40);
    const hostile = ['A & B <Trust>', 'He said "yes"', '=SUM(A1:A9)', long];
    const { review, vm } = run(hostile.flatMap((c, i) => [row(c, 'Equity', 2 + i * 0.1), row(c, 'Hybrid', 0.3 + i * 0.01)]), 'c09-hostile');
    const { inv, bytes } = await deck(vm, review.totals.counts.withoutClient);
    assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
    const s = inv.slides[0]!;
    const header = s.tables[0]!.rows[0]!.cells.map((c) => c.text);
    for (const h of hostile) assert.ok(header.includes(h), h);
    const d = chartDetail(s.charts[0]!.xml);
    assert.deepEqual([...d.series[0]!.categories].sort(), [...hostile].sort());
    assert.equal(d.catAxis!.rotation, -45);
    const files = unzip(bytes).files;
    for (const [k, v] of files) {
      if (!/\.xlsx$/.test(k)) continue;
      for (const [p, x] of unzip(v).files) if (/sheet\d*\.xml$/.test(p)) assert.ok(!/<f>/.test(new TextDecoder().decode(x)), `${k} ${p}: a formula`);
    }
    // the header row is measured: its height holds the wrapped long name
    const t = s.tables[0]!;
    const lines = cambria.lines(long, typeSize('table'), true, ENTITY_LAYOUT.table.colW - 10);
    assert.ok(t.rows[0]!.h + 0.01 >= lines * ENTITY_LAYOUT.table.lineHeight + 6, `${t.rows[0]!.h} for ${lines} lines`);
  });

  test('the chart primitive refuses two series of one name (review V-122 F3)', () => {
    const slide = (new lib.PptxGenJS() as PptxPresentation).addSlide();
    assert.throws(() => addPercentStackedBar(slide, {
      objectName: 'T', altText: 'T', box: { x: 13, y: 100, w: 458, h: 245 }, categories: ['a'],
      series: [{ name: 'Equity', colour: '#000000', values: [50] }, { name: 'Equity', colour: '#000000', values: [50] }],
      labelMinPct: 2, categoryLabelRotation: 0,
    }), /two series are named Equity/);
  });
});

describe('C-09 in the picker: the family only (D21, D36), the screen\'s title (D20), the hidden matrix\'s own sentence', () => {
  test('family scope: offered under "Client Allocation", in the full deck after C-08; a client scope: unavailable, in no deck', async () => {
    const fam = await runFamily({ baseName: 'c09-family.xlsx', base: baseWith(HAND) });
    const plan = deckPlanOf(deckInputsOf(fam.state)!);
    const row = plan.manifest.slides.find((x) => x.id === 'C-09')!;
    assert.deepEqual([row.title, row.dataPresent, row.built, row.section], ['Client Allocation', true, true, 'portfolio-overview']);
    const ids = plan.manifest.slides.map((x) => x.id);
    assert.equal(ids.indexOf('C-09'), ids.indexOf('C-08') + 1);
    assert.ok(fam.fullInv.slides.some((x) => x.shapes.some((y) => y.name === N.heading)), 'the full deck holds C-09');
    const cli = await runFamily({ baseName: 'c09-family.xlsx', base: baseWith(HAND), scopeClient: 'One' });
    const cplan = deckPlanOf(deckInputsOf(cli.state)!);
    const crow = cplan.manifest.slides.find((x) => x.id === 'C-09')!;
    assert.deepEqual([crow.dataPresent, crow.reason], [false, R_C09_SCOPE]);
    assert.equal(R_C09_SCOPE, 'Drawn for the family only: the Client Allocation compares the clients of the whole family');
    for (const req of [{ scope: 'full' as const }, { scope: 'section' as const, sectionId: 'portfolio-overview' }, { scope: 'picked' as const, ids: ['C-09'] }]) {
      assert.ok(!resolveSelection(cplan.manifest, req).ids.includes('C-09'), JSON.stringify(req));
    }
    assert.ok(!cli.fullInv.slides.some((x) => x.shapes.some((y) => y.name.startsWith('C-09'))), 'the client\'s full deck holds no C-09');
  });

  test('one client: unavailable with the screen\'s own sentence, without its full stop', async () => {
    const one = await runFamily({ baseName: 'c09-one.xlsx', base: baseWith([row('Solo', 'Equity', 1.0), row('Solo', 'Debt', 2.0)]) });
    const plan = deckPlanOf(deckInputsOf(one.state)!);
    const r = plan.manifest.slides.find((x) => x.id === 'C-09')!;
    const sentenceText = hiddenMatrixSentence(deckInputsOf(one.state)!.overview.matrices.client);
    assert.deepEqual([r.dataPresent, r.reason], [false, sentenceText.replace(/\.$/, '')]);
    assert.ok(!one.fullInv.slides.some((x) => x.shapes.some((y) => y.name.startsWith('C-09'))));
  });
});
