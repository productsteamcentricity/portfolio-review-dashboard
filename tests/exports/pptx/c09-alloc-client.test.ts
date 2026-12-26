// covers: E-54 DA-17 BR-6.1
// Slide C-09 Client Allocation (piece W-117a): the screen's Client Allocation matrix as a native table over a native
// 100% stacked column chart of each client's asset mix. The real chain: a synthetic base file -> the page's reader and
// engine (tests/helpers/node-wiring.ts) -> buildOverviewVM (the screen's view-model) -> entityMixOf -> renderC09 ->
// postprocessDeck, read back as zip/XML only (slide-inventory.ts, pptx-package.ts). Synthetic names only.
//
// Hand example (ticket W-117, rows in ASSET_ORDER Equity, Debt, Hybrid per ticket check 10 F1), Crore:
//   One: Equity 3.00, Debt 1.00 (4.00); Two: Equity 1.50, Hybrid 0.50, Debt 1.00 (3.00); Three: Debt 3.00 (3.00).
//   Family 10.00. Columns by CMV, a tie in file order: One, Two, Three. "% of total CMV" 40%, 30%, 30%.
//   Mix: One Equity 75.00 Debt 25.00; Two Equity 50.00 Debt 33.33 Hybrid 16.67; Three Debt 100.00.
//   Remainder: Four with 1.01 each of Equity, Debt, Hybrid prints 33.33 three times, never adjusted.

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
  C09_HEADING, ENTITY_CHART_NOT_DRAWN, ENTITY_LAYOUT, entityNames, holdingText, leftOutOfChartSentence, renderC09, shortNames, withoutEntitySentence,
} from '../../../app/src/exports/pptx/components/C-09-client-allocation.ts';
import { entityMixOf } from '../../../app/src/views/entity-mix.ts';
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

const vm09 = run(HAND).vm;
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
  });

  test('title, table, chart: every cell by hand, a dash for nothing held, the unit in the header', async () => {
    const { bytes, result, inv } = await deck(vm, review.totals.counts.withoutClient);
    assert.equal(result.pages, 1);
    assert.deepEqual(result.layout.map((l) => [l.chart, l.table]), [[true, true]]);
    assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
    const s = inv.slides[0]!;
    const HEAD = 'Asset mix of each client (% of CMV)';
    assert.equal(C09_HEADING, HEAD);
    assert.equal(s.shapes.find((y) => y.name === 'chrome title')!.text, 'ASSET ALLOCATION: CLIENT LEVEL');
    // CR-0038: the table over the full width, the chart in its panel under it, on one slide; the unit in the header; no marker.
    const table = s.shapes.find((x) => x.name === N.table)!;
    const panel = s.shapes.find((x) => x.name === N.panel)!;
    const frame = s.shapes.find((x) => x.name === `${N.chart} 1`)!;
    assert.deepEqual([table.x, table.w, panel.x, panel.w].map(Math.round), [13, 934, 13, 934]);
    assert.ok(table.y + table.h <= panel.y && frame.y >= panel.y && frame.y + frame.h <= panel.y + panel.h && panel.y + panel.h <= 495.1);
    assert.deepEqual([panel.text, panel.line], [HEAD, { width: 1, colour: '000000' }]);
    assert.equal(frame.kind, 'chart', 'a native chart, not a picture');
    assert.equal(s.shapes.filter((x) => !x.name.startsWith('chrome') && x.layer !== 'layout').length, 3, 'the table, the panel and the chart');
    assert.deepEqual(s.tables[0]!.rows.map((r) => r.cells.map((c) => c.text)), [
      ['Asset Class (₹ Crore)', 'One', 'Two', 'Three', 'Total'],
      ['Equity', '3.00', '1.50', '-', '4.50'], ['Mutual Funds', '3.00', '1.50', '-', '4.50'],
      ['Debt', '1.00', '1.00', '3.00', '5.00'], ['Mutual Funds', '1.00', '1.00', '3.00', '5.00'],
      ['Hybrid', '-', '0.50', '-', '0.50'], ['Mutual Funds', '-', '0.50', '-', '0.50'],
      ['Grand Total', '4.00', '3.00', '3.00', '10.00'], ['% of total CMV', '40.00%', '30.00%', '30.00%', '100.00%'],
    ]);
    for (const r of s.tables[0]!.rows) for (const c of r.cells) for (const e of ['L', 'R', 'T', 'B'] as const) assert.deepEqual(c.borders[e]?.colour, 'D9D9D9', 'visible borders');
    // Every figure location reads back its figure's text (the join of tests/integration/cross-output.test.ts).
    const byKey = new Map(m.rows.flatMap((r) => [...r.cells, r.total]).map((f) => [f.key, holdingText(f)]).concat(m.columns.map((c) => [c.share.key, c.share.display.text])) as Array<[string, string]>);
    assert.ok(result.figures.length > 0);
    for (const loc of result.figures) assert.equal(textAt(inv.slides[loc.page - 1]!, loc.cell), byKey.get(loc.key)!, loc.key);
    const c = s.charts[0]!;
    assert.equal(c.descr, C09_HEADING);
    assert.deepEqual(orderFaults(c.xml), []);
    const d = chartDetail(c.xml);
    assert.deepEqual([d.bar?.dir, d.bar?.grouping], ['col', 'percentStacked']);
    assert.deepEqual(d.series.map((x) => [x.name, x.colour]), [['Equity', 'DBC8B2'], ['Debt', 'BD9568'], ['Hybrid', 'BFBFBF']], 'KI-150: a class has its own colour');
    assert.deepEqual(d.series[0]!.categories, ['One', 'Two', 'Three']);
    assert.deepEqual(d.series.map((x) => x.labels.map((l) => (l.deleted ? null : l.text))), [['75.00%', '50.00%', null], ['25.00%', '33.33%', '100.00%'], [null, '16.67%', null]]);
    assert.equal(d.catAxis!.rotation, 0, 'the names stand level');
    assert.ok(c.legend);
    assert.equal(footOf(s), 'Portfolio as on 30 Sep 2026.');
    assert.equal(s.notes, '');
    // The chart's embedded workbook holds the shares and the names as text.
    const files = unzip(bytes).files;
    const emb = [...files.keys()].find((k) => /^ppt\/embeddings\/.+\.xlsx$/.test(k))!;
    const book = unzip(files.get(emb)!).files;
    assert.ok(!/<f>/.test(new TextDecoder().decode(book.get('xl/worksheets/sheet1.xml')!)), 'no formula in the chart workbook');
  });

  test('names lose their legal form, unless two would then read the same', () => {
    assert.deepEqual(shortNames(['Alpha Wealth Private Limited', 'Beta Pvt. Ltd.', 'Gamma Advisers LLP', 'Delta', 'Alpha One Ltd', 'Alpha One LLP']),
      ['Alpha Wealth', 'Beta', 'Gamma Advisers', 'Delta', 'Alpha One Ltd', 'Alpha One LLP']);
  });

  test('determinism: the same review gives the same bytes', async () => {
    const a = await deck(vm, 0);
    const b = await deck(vm, 0);
    assert.equal(Buffer.compare(Buffer.from(a.bytes), Buffer.from(b.bytes)), 0);
  });
});

describe('CR-0042: every share of the chart can be read', () => {
  /** The shares of the chart that carry no label, and the table's rows of asset classes, column by column. */
  const read = (s: Slide, slides: Slide[]): { bare: Array<[string, string, number]>; cell: (asset: string, who: string) => string } => {
    const d = chartDetail(s.charts[0]!.xml);
    const bare = d.series.flatMap((x) => x.values.flatMap((v, i): Array<[string, string, number]> => ((v as number) > 0 && x.labels[i]!.deleted ? [[x.name, d.series[0]!.categories[i]!, v as number]] : [])));
    const cell = (asset: string, who: string): string => {
      for (const t of slides.flatMap((x) => x.tables)) {
        const col = t.rows[0]!.cells.findIndex((c) => c.text === who);
        const r = t.rows.find((x) => x.cells[0]!.text === asset);
        if (col > 0 && r) return r.cells[col]!.text;
      }
      return '';
    };
    return { bare, cell };
  };

  test('a part too thin for its label: the table prints the share beside the amount of every class, and says what the brackets are', async () => {
    const { review, vm } = run([...HAND, row('Four', 'Equity', 9.13), row('Four', 'Debt', 0.58), row('Four', 'Hybrid', 0.29)], 'c09-thin');
    const { inv, result } = await deck(vm, review.totals.counts.withoutClient);
    assert.equal(result.pages, 1);
    const s = inv.slides[0]!;
    const { bare, cell } = read(s, inv.slides);
    assert.deepEqual(bare.map(([a, c]) => [a, c]), [['Debt', 'Four'], ['Hybrid', 'Four']]);
    assert.deepEqual([cell('Equity', 'Four'), cell('Debt', 'Four'), cell('Hybrid', 'Four'), cell('Equity', 'One'), cell('Equity', 'Three')], ['9.13 (91.30%)', '0.58 (5.80%)', '0.29 (2.90%)', '3.00 (75.00%)', '-']);
    const t = s.tables[0]!;
    assert.equal(t.rows[0]!.cells[0]!.text, 'Asset Class (₹ Crore, % in brackets)');
    assert.ok(t.rows.slice(1).every((r) => !r.cells.at(-1)!.text.includes('(')), 'the totals carry none');
    assert.equal(footOf(s), "Portfolio as on 30 Sep 2026. In brackets: the asset class as a share of that client's market value.");
  });

  test('ten clients of four classes with thin parts: no share is lost, no page more than the plain table needs', async () => {
    const rows = Array.from({ length: 10 }, (_x, i) => `Client ${i + 1}`).flatMap((c, i) => [row(c, 'Equity', 120 + i), row(c, 'Debt', 9 + i * 0.3), row(c, 'Hybrid', 4 + i * 0.1), row(c, 'Commodity', 2)]);
    const { review, vm } = run(rows, 'c09-ten');
    const { inv, result } = await deck(vm, review.totals.counts.withoutClient);
    assert.ok(result.pages <= 2, `${result.pages} pages`);
    const withChart = inv.slides.find((x) => x.charts.length > 0)!;
    const { bare, cell } = read(withChart, inv.slides);
    assert.ok(bare.length > 0);
    for (const [a, c, v] of bare) assert.ok(cell(a, c).endsWith(`(${v.toFixed(2)}%)`), `${a} ${c}: ${cell(a, c)}`);
  });

  test('holdings that name no client keep their sentence; a count of the columns is not printed', () => {
    const m = (n: number, ids: string[]) => withoutEntitySentence({ ...vm09.matrices.client, columns: ids.map((id) => ({ ...vm09.matrices.client.columns[0]!, id })) }, n);
    assert.equal(m(2, ['a', 'b', 'client:none']), '2 holdings with no client.');
    assert.equal(m(1, ['a', 'client:none']), '1 holding with no client.');
    assert.equal(m(0, ['a', 'b']), null);
  });
});

describe('C-09 left out of the chart', () => {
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
    assert.deepEqual(result.layout[0]!.leftOut, leftOut);
    // Four's printed labels are 33.33 each (99.99), never adjusted.
    const four = cats.indexOf('Four');
    assert.deepEqual(chartDetail(s.charts[0]!.xml).series.map((x) => x.labels[four]!.text), ['33.33%', '33.33%', '33.33%']);
  });

  test('every column left out: no chart, the not-drawn note and the sentence', async () => {
    const { review, vm } = run([row('Alpha', 'Equity', 1.0), row('Alpha', 'Debt', -0.2), row('Beta', 'Equity', 1.0), row('Beta', 'Hybrid', -0.1)]);
    const { inv } = await deck(vm, review.totals.counts.withoutClient);
    const s = inv.slides[0]!;
    assert.equal(s.charts.length, 0);
    const note = s.shapes.find((x) => x.name === N.chartEmpty)!;
    assert.equal(note.text, ENTITY_CHART_NOT_DRAWN);
    for (const r of note.runs) assert.equal(r.size, typeSize('panelHeading'));
    assert.equal(footOf(s), `Portfolio as on 30 Sep 2026. ${leftOutOfChartSentence('client', ['Beta', 'Alpha'])}`);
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
        assert.equal(title, result.pages > 1 ? `ASSET ALLOCATION: CLIENT LEVEL (${i + 1}/${result.pages})` : 'ASSET ALLOCATION: CLIENT LEVEL');
        for (const c of s.charts) assert.ok(chartDetail(c.xml).series[0]!.categories.length <= ENTITY_LAYOUT.cols);
        for (const sh of s.shapes) {
          if (sh.name.startsWith('chrome')) continue;
          assert.ok(sh.x >= 13 - 0.05 && sh.x + sh.w <= 947 + 0.05 && sh.y >= 70 - 0.05 && sh.y + sh.h <= 495 + 0.05, `slide ${i + 1} ${sh.name}`);
        }
        const boxes = s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;
        assert.ok(boxes <= (ENTITY_LAYOUT.textBoxBudget as number), `slide ${i + 1}: ${boxes} text boxes`);
        for (const sh of s.shapes) for (const r of sh.runs) assert.ok(r.size === null || r.size >= typeSize('footnote'), `${sh.name} ${r.size}`);
        for (const t of s.tables) for (const r of t.rows) for (const c of r.cells) for (const x of c.runs) assert.ok(x.size !== null && x.size >= 9 && x.size <= 14, `${x.size}`);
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

  test('40-character and hostile names: whole in the table and the chart, never a formula or a turned label', async () => {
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
    assert.equal(d.catAxis!.rotation, 0);
    const files = unzip(bytes).files;
    for (const [k, v] of files) {
      if (!/\.xlsx$/.test(k)) continue;
      for (const [p, x] of unzip(v).files) if (/sheet\d*\.xml$/.test(p)) assert.ok(!/<f>/.test(new TextDecoder().decode(x)), `${k} ${p}: a formula`);
    }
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
    assert.ok(fam.fullInv.slides.some((x) => x.shapes.some((y) => y.name === N.panel)), 'the full deck holds C-09');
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
