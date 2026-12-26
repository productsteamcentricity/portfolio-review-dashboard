// covers: E-53 DA-17 BR-6.1
// Slide C-10 Distributor Allocation (piece W-117b): the screen's Distributor Allocation matrix as a native table under a
// native 100% stacked column chart of each distributor's asset mix, drawn by the builder C-09 shares
// (renderEntityAllocation). The real chain: a synthetic base file -> the page's reader and engine (node-wiring.ts) ->
// buildOverviewVM (the screen's view-model) -> entityMixOf -> renderC10 -> postprocessDeck, read back as zip/XML only.
// Also D49 (set 17, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it) in the
// shared builder, for C-10 and C-09 alike. Synthetic names only.
//
// Hand example (ticket W-117, ticket check 10 W-117b amendments; rows in ASSET_ORDER Equity, Debt, Hybrid), Crore:
//   East: One Equity 3.00 + One Debt 1.00 + Two Equity 1.50 = 5.50 (Equity 4.50, Debt 1.00);
//   West: Two Hybrid 0.50 + Two Debt 1.00 + Three Debt 3.00 = 4.50 (Debt 4.00, Hybrid 0.50).
//   Family 10.00 = 5.50 + 4.50; "% of total CMV" 55.00%, 45.00%.
//   Mix: East Equity 4.50/5.50 = 81.8181..% (81.8), Debt 1.00/5.50 = 18.1818..% (18.2), printed 100.0;
//        West Debt 4.00/4.50 = 88.8888..% (88.9), Hybrid 0.50/4.50 = 11.1111..% (11.1), Equity 0 (no label), printed 100.0.
//   Client Two is split over both distributors (East Equity 1.50; West Hybrid 0.50 and Debt 1.00).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { baseWith, runFamily } from '../../helpers/full-review.ts';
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
import {
  C10_HEADING, C10_SIZES, ENTITY_CHART_NOT_DRAWN, ENTITY_LAYOUT, entityNames, leftOutOfChartSentence, renderC09, renderC10,
} from '../../../app/src/exports/pptx/components/C-09-client-allocation.ts';
import { entityMixOf } from '../../../app/src/views/entity-mix.ts';
import { ROUNDING_SENTENCE } from '../../../app/src/views/amc.ts';
import { hiddenMatrixSentence } from '../../../app/src/ui/matrix-text.ts';
import type { OverviewVM } from '../../../app/src/views/overview-vm.ts';
import { createStore, deckInputsOf } from '../../../app/src/ui/store.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { deckPlanOf, R_C10_SCOPE } from '../../../app/src/views/deck-picker-vm.ts';
import { resolveSelection } from '../../../app/src/exports/pptx/deck-picker.ts';
import { buildScreenDeck } from '../../../app/src/exports/pptx/screen-deck.ts';

const lib = loadPptxGenJS();
const NOW = '2026-10-24T00:00:00.000Z';
const CR = 10_000_000;
const N = entityNames('C-10');
const N9 = entityNames('C-09');
const MARKER = 'Preview build, not for client use';

const row = (client: string, asset: string, cr: number, o: Partial<BookRow> = {}): BookRow =>
  bookRow({ client, asset, name: `Fund ${client} ${asset} ${cr}`, mv: Math.round(cr * CR), invested: Math.round(Math.abs(cr) * CR * 0.8), ...o });

function run(rows: BookRow[], id = 'c10') {
  return reviewOf(nodeWiring(), { id, bytes: baseWith(rows) });
}

async function deck(vm: OverviewVM, withoutDistributor: number, level: 'client' | 'distributor' = 'distributor', withoutClient = 0) {
  const pptx = new lib.PptxGenJS() as PptxPresentation;
  pptx.layout = 'LAYOUT_WIDE';
  pptx.theme = { headFontFace: FONT, bodyFontFace: FONT };
  pptx.title = 'C-10 test deck';
  const result = level === 'distributor'
    ? renderC10(pptx, vm, { withoutDistributor, logo: null, measure: cambria, previewMarker: MARKER })
    : renderC09(pptx, vm, { withoutClient, logo: null, measure: cambria, previewMarker: MARKER });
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
const valueOf = (f: { value: { kind: string; v?: number } }): number => (f.value.kind === 'value' ? f.value.v as number : NaN);
const r2 = (x: number): number => Math.round(x * 100) / 100;

describe('C-10 the hand example, cell by cell', () => {
  const { review, vm } = run(HAND);
  const m = vm.matrices.distributor;

  test('the screen\'s distributor matrix, the mix, a client split over two distributors, both Grand Totals = the family', () => {
    assert.deepEqual(m.columns.map((c) => c.label), ['East', 'West']);
    assert.equal(m.title, 'Distributor Allocation');
    assert.deepEqual(m.rows.map((r) => `${r.kind}:${r.label}`), ['asset:Equity', 'product:Mutual Funds', 'asset:Debt', 'product:Mutual Funds', 'asset:Hybrid', 'product:Mutual Funds', 'total:Grand Total']);
    const cell = (i: number) => m.rows[i]!.cells.map((f) => r2(valueOf(f)));
    assert.deepEqual([cell(0), cell(2), cell(4), cell(6)], [[4.5, 0], [1, 4], [0, 0.5], [5.5, 4.5]]);
    assert.deepEqual(m.columns.map((c) => r2(valueOf(c.share))), [55, 45]);
    const mix = entityMixOf(m);
    const want = [[450 / 5.5, 100 / 5.5, 0], [0, 400 / 4.5, 50 / 4.5]];
    mix.columns.forEach((c, i) => c.shares!.forEach((s, k) => assert.ok(Math.abs(s - want[i]![k]!) < 1e-9, `${c.label} ${k}: ${s}`)));
    for (const c of mix.columns) assert.ok(Math.abs(c.shares!.reduce((a, b) => a + b, 0) - 100) < 1e-9, `${c.label} adds to 100`);
    // Amendment 3: client Two is in both columns with its parts (East 1.50 Equity; West 0.50 Hybrid + 1.00 Debt).
    const two = review.holdings.filter((h) => review.clients.find((c) => c.id === h.clientId)?.label === 'Two');
    const byDist = new Map<string, number>();
    for (const h of two) {
      const d = review.distributors.find((x) => x.id === h.distributorId)!.label;
      byDist.set(d, (byDist.get(d) ?? 0) + (h.cmv.kind === 'value' ? h.cmv.v : NaN));
    }
    assert.deepEqual([...byDist.entries()].map(([k, v]) => [k, r2(v)]).sort(), [['East', 1.5], ['West', 1.5]]);
    // Amendment 4: the client and the distributor Grand Totals both equal the family total (10.00 Cr).
    const fam = valueOf(m.rows.at(-1)!.total);
    assert.equal(r2(fam), 10); // Crore
    assert.equal(valueOf(vm.matrices.client.rows.at(-1)!.total), fam);
    assert.ok(Math.abs(m.columns.reduce((t, c) => t + valueOf(c.cmv), 0) - fam) < 1e-6);
    assert.ok(Math.abs(vm.matrices.client.columns.reduce((t, c) => t + valueOf(c.cmv), 0) - fam) < 1e-6);
  });

  test('title, heading, chart, the table beside it (D209), every cell the screen\'s own text', async () => {
    const { bytes, result, inv } = await deck(vm, review.totals.counts.withoutDistributor);
    assert.equal(result.pages, 1);
    assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
    const s = inv.slides[0]!;
    assert.deepEqual(inv.slides.map((x) => x.shapes.find((y) => y.name === 'chrome title')!.text), ['DISTRIBUTOR ALLOCATION']);
    assert.equal(s.shapes.find((x) => x.name === N.heading)!.text, C10_HEADING);
    assert.equal(C10_HEADING, 'Asset mix of each distributor (% of that distributor\'s market value)');
    assert.equal(s.shapes.find((x) => x.name === N.tableLabel)!.text, `Distributor Allocation ${vm.meta.unitHeader}`);
    const pagesText = inv.slides.map((x) => x.tables.find((y) => y.name === N.table)!.rows.map((r) => r.cells.map((c) => c.text)));
    for (const p of pagesText) {
      assert.deepEqual(p[0], ['Asset Class', 'East', 'West', 'Total']);
      assert.deepEqual(p.slice(-2).map((r) => r[0]), ['Grand Total', '% of total CMV']);
    }
    const text = [pagesText[0]![0]!, ...pagesText.flatMap((p) => p.slice(1, -2)), ...pagesText[0]!.slice(-2)];
    m.rows.forEach((r, i) => assert.deepEqual(text[i + 1], [r.label, ...r.cells.map((f) => f.display.text), r.total.display.text]));
    assert.deepEqual(text[m.rows.length + 1], ['% of total CMV', ...m.columns.map((c) => c.share.display.text), '']);
    const byKey = new Map(m.rows.flatMap((r) => [...r.cells, r.total]).concat(m.columns.map((c) => c.share)).map((f) => [f.key, f]));
    assert.ok(result.figures.length > 0);
    for (const loc of result.figures) {
      assert.ok(loc.key.startsWith('distributors.'), loc.key);
      assert.equal(textAt(inv.slides[loc.page - 1]!, loc.cell), byKey.get(loc.key)!.display.text, loc.key);
    }
    const c = s.charts.find((x) => x.name === `${N.chart} 1`)!;
    const frame = s.shapes.find((x) => x.name === `${N.chart} 1`)!;
    assert.equal(frame.kind, 'chart');
    assert.deepEqual([frame.x, frame.y, frame.w, frame.h].map((x) => Math.round(x * 10) / 10), [13, 99.5, 458, 245]);
    assert.equal(c.descr, C10_HEADING);
    assert.deepEqual(orderFaults(c.xml), []);
    const d = chartDetail(c.xml);
    assert.deepEqual([d.bar?.dir, d.bar?.grouping], ['col', 'percentStacked']);
    assert.deepEqual(d.series.map((x) => x.name), ['Equity', 'Debt', 'Hybrid']);
    assert.deepEqual(d.series[0]!.categories, ['East', 'West']);
    assert.deepEqual(d.series.map((x) => x.labels.map((l) => (l.deleted ? null : l.text))), [['81.8%', null], ['18.2%', '88.9%'], [null, '11.1%']]);
    for (const x of d.series) for (const l of x.labels.filter((y) => !y.deleted)) assert.deepEqual([l.size, l.font], [typeSize('chartLabel'), FONT]);
    assert.equal(c.legend?.size, typeSize('legend'));
    assert.equal(footOf(s), 'Portfolio as on 30 Sep 2026. 2 distributors.');
    assert.ok(!footOf(s).includes(ROUNDING_SENTENCE));
    for (const name of [N.heading, N.tableLabel]) for (const r of s.shapes.find((x) => x.name === name)!.runs) assert.equal(r.size, typeSize(C10_SIZES.roles[name] as 'panelHeading'));
    // Two charts in one deck (C-09 then C-10): distinct chart parts and embedded workbooks.
    const pptx = new lib.PptxGenJS() as PptxPresentation;
    pptx.layout = 'LAYOUT_WIDE';
    const a = renderC09(pptx, vm, { withoutClient: 0, logo: null, measure: cambria, previewMarker: MARKER });
    const b = renderC10(pptx, vm, { withoutDistributor: 0, logo: null, measure: cambria, previewMarker: MARKER });
    const both = await postprocessDeck((await pptx.write({ outputType: 'uint8array' })) as Uint8Array, { now: NOW, charts: [...a.charts, ...b.charts] }, lib.JSZip);
    assert.deepEqual(faultLines(packageFaults(readPackage(both))), []);
    const files = [...unzip(both).files.keys()];
    assert.deepEqual(files.filter((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k)).length, 2);
    assert.deepEqual(files.filter((k) => /^ppt\/embeddings\/.+\.xlsx$/.test(k)).length, 2);
    const inv2 = await slideInventory(both, lib.JSZip as never);
    assert.deepEqual(inv2.slides.flatMap((x) => x.charts.map((y) => y.name)), [`${N9.chart} 1`, `${N.chart} 1`]);
  });

  test('determinism: the same review gives the same bytes', async () => {
    const a = await deck(vm, 0);
    const b = await deck(vm, 0);
    assert.equal(Buffer.compare(Buffer.from(a.bytes), Buffer.from(b.bytes)), 0);
  });
});

describe('C-10 holdings that name no distributor, left out of the chart, rounding', () => {
  test('"Distributor not given" is the screen\'s own column, counted in the screen\'s own note, drawn as the screen shows it', async () => {
    const { review, vm } = run([...HAND, row('Three', 'Hybrid', 0.7, { dist: '' })]);
    const m = vm.matrices.distributor;
    assert.ok(m.columns.some((c) => c.label === 'Distributor not given'), m.columns.map((c) => c.label).join());
    assert.equal(review.totals.counts.withoutDistributor, 1);
    const { inv } = await deck(vm, review.totals.counts.withoutDistributor);
    const s = inv.slides[0]!;
    assert.deepEqual(s.tables[0]!.rows[0]!.cells.map((c) => c.text), ['Asset Class', ...m.columns.map((c) => c.label), 'Total']);
    assert.deepEqual(chartDetail(s.charts[0]!.xml).series[0]!.categories, m.columns.map((c) => c.label));
    assert.ok(footOf(s).includes('2 distributors, and 1 holding with no distributor.'), footOf(s));
  });

  test('a negative part and a zero column: in the table, out of the chart, named with "Distributors ..." (D49 a); the rounding sentence', async () => {
    const { review, vm } = run([...HAND,
      row('Four', 'Equity', 1.01, { dist: 'North' }), row('Four', 'Debt', 1.01, { dist: 'North' }), row('Four', 'Hybrid', 1.01, { dist: 'North' }),
      row('Five', 'Equity', 2.0, { dist: 'South' }), row('Five', 'Debt', -0.5, { dist: 'South' }),
      row('Six', 'Equity', 0.25, { dist: 'Zero' }), row('Six', 'Hybrid', -0.25, { dist: 'Zero' })]);
    const m = vm.matrices.distributor;
    const { inv, result } = await deck(vm, review.totals.counts.withoutDistributor);
    const s = inv.slides[0]!;
    const header = s.tables[0]!.rows[0]!.cells.map((c) => c.text);
    for (const who of ['East', 'West', 'North', 'South', 'Zero']) assert.ok(header.includes(who), `${who} in the table`);
    const cats = chartDetail(s.charts[0]!.xml).series[0]!.categories;
    assert.deepEqual(cats, m.columns.map((c) => c.label).filter((x) => x !== 'South' && x !== 'Zero'));
    const leftOut = m.columns.map((c) => c.label).filter((x) => x === 'South' || x === 'Zero');
    const sentenceText = `Distributors with a market value of 0 or less, or with a negative part, are left out of the chart: ${leftOut.join(', ')}.`;
    assert.equal(leftOutOfChartSentence('distributor', leftOut), sentenceText);
    assert.ok(footOf(s).includes(sentenceText), footOf(s));
    assert.ok(footOf(s).includes(ROUNDING_SENTENCE), footOf(s));
    assert.deepEqual(result.layout[0]!.leftOut, leftOut);
    assert.deepEqual(chartDetail(s.charts[0]!.xml).series.map((x) => x.labels[cats.indexOf('North')]!.text), ['33.3%', '33.3%', '33.3%']);
  });
});

describe('D49 (e) and code review F2 in the shared builder (C-10 and C-09)', () => {
  // Unknown (an asset name the app does not recognise) is the last class: its table row lands on slide 2, its segment
  // is drawn on slide 1.
  // Six clients and six distributors: more than the five columns that stand beside the chart (D209).
  const rows = [...HAND, row('One', 'Mystery Bucket', 0.8, { dist: 'East' }),
    ...['North', 'South', 'Central', 'Coast'].map((d, i) => row(`Client ${i + 4}`, 'Equity', 1, { dist: d }))];
  for (const level of ['distributor', 'client'] as const) {
    test(`${level}: the note that explains the Unknown segment prints on the chart's slide`, async () => {
      const { review, vm } = run(rows, `c10-unknown-${level}`);
      const unknown = vm.notes.find((x) => x.id === 'unknown')!;
      assert.ok(unknown, 'the review has the unknown note');
      const { inv, result } = await deck(vm, review.totals.counts.withoutDistributor, level, review.totals.counts.withoutClient);
      assert.ok(result.pages >= 2);
      const s1 = inv.slides[0]!;
      assert.ok(s1.charts.length === 1);
      assert.ok(chartDetail(s1.charts[0]!.xml).series.some((x) => x.name === 'Unknown'));
      assert.ok(!s1.tables[0]!.rows.some((r) => r.cells[0]!.text === 'Unknown'), 'the Unknown row is not on the chart slide');
      assert.ok(footOf(s1).includes(unknown.text), footOf(s1));
      assert.ok(inv.slides.some((x, i) => i > 0 && x.tables[0]!.rows.some((r) => r.cells[0]!.text === 'Unknown') && footOf(x).includes(unknown.text)));
    });
  }

  test('every distributor of a block left out with 40-character names: the sentence stays on the slide, whole', async () => {
    const names = Array.from({ length: 10 }, (_x, i) => `Distributor ${String(i + 1).padStart(2, '0')} With A Long Name Here`.padEnd(40, 'x'));
    for (const n of names) assert.equal(n.length, 40);
    const { review, vm } = run(names.flatMap((d, i) => [row(`C${i}`, 'Equity', 1 + i * 0.01, { dist: d }), row(`C${i}`, 'Debt', -0.1, { dist: d })]), 'c10-allout');
    const { inv, result } = await deck(vm, review.totals.counts.withoutDistributor);
    const s = inv.slides[0]!;
    assert.equal(s.charts.length, 0);
    const leftOut = vm.matrices.distributor.columns.map((c) => c.label);
    const sentenceText = leftOutOfChartSentence('distributor', leftOut);
    assert.ok(!result.overflowNotes.includes(sentenceText), 'not moved to the speaker notes');
    const note = s.shapes.find((x) => x.name === N.chartEmpty)!;
    assert.equal(note.text, `${ENTITY_CHART_NOT_DRAWN} ${sentenceText}`);
    // D53 (W-117c; the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it).
    assert.equal(ENTITY_CHART_NOT_DRAWN, 'Chart not drawn.');
    for (const r of note.runs) assert.equal(r.size, typeSize('body'));
    assert.ok(!footOf(s).includes(sentenceText));
    const boxes = s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length;
    assert.ok(boxes <= (ENTITY_LAYOUT.textBoxBudget as number), `${boxes} text boxes`);
  });

  test('short names, every column left out: D53, the note and the sentence in the box, the footnote without it', async () => {
    const { review, vm } = run([row('Alpha', 'Equity', 1.0, { dist: 'P' }), row('Alpha', 'Debt', -0.2, { dist: 'P' }), row('Beta', 'Equity', 1.0, { dist: 'Q' }), row('Beta', 'Hybrid', -0.1, { dist: 'Q' })]);
    const { inv, result } = await deck(vm, review.totals.counts.withoutDistributor);
    const s = inv.slides[0]!;
    // D53 (W-117c; the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it).
    assert.equal(s.shapes.find((x) => x.name === N.chartEmpty)!.text, 'Chart not drawn. Distributors with a market value of 0 or less, or with a negative part, are left out of the chart: Q, P.');
    assert.equal(footOf(s), 'Portfolio as on 30 Sep 2026. 2 distributors.');
    assert.deepEqual([s.notes, result.overflowNotes], ['', []]);
  });
});

describe('C-10 many distributors, long and hostile names', () => {
  const NAMES = (n: number): string[] => Array.from({ length: n }, (_x, i) => `Distributor ${String(i + 1).padStart(2, '0')}`);
  for (const n of [2, 12, 25]) {
    test(`${n} distributors: blocks of ${ENTITY_LAYOUT.cols}, a chart per block, "(n/N)" titles, inside the content area`, async () => {
      const rows = NAMES(n).flatMap((d, i) => [row(`Client ${i}`, 'Equity', 1 + i * 0.013, { dist: d }), row(`Client ${i}`, 'Debt', 0.5 + i * 0.007, { dist: d })]);
      const { review, vm } = run(rows, `c10-${n}`);
      const { inv, result, bytes } = await deck(vm, review.totals.counts.withoutDistributor);
      assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
      const blocks = Math.ceil(n / ENTITY_LAYOUT.cols);
      assert.equal(result.layout.filter((l) => l.chart).length, blocks);
      const cats = inv.slides.flatMap((s) => s.charts.flatMap((c) => chartDetail(c.xml).series[0]!.categories));
      assert.deepEqual([...cats].sort(), vm.matrices.distributor.columns.map((c) => c.label).sort());
      inv.slides.forEach((s, i) => {
        assert.equal(s.shapes.find((x) => x.name === 'chrome title')!.text, result.pages > 1 ? `DISTRIBUTOR ALLOCATION (${i + 1}/${result.pages})` : 'DISTRIBUTOR ALLOCATION');
        for (const sh of s.shapes) {
          if (sh.name.startsWith('chrome')) continue;
          assert.ok(sh.x >= 13 - 0.05 && sh.x + sh.w <= 947 + 0.05 && sh.y >= 70 - 0.05 && sh.y + sh.h <= 495 + 0.05, `slide ${i + 1} ${sh.name}`);
        }
        assert.ok(s.shapes.filter((x) => x.hasText && x.text.trim() !== '').length <= (ENTITY_LAYOUT.textBoxBudget as number));
        for (const t of s.tables) assert.deepEqual(t.rows.slice(-2).map((r) => r.cells[0]!.text), ['Grand Total', '% of total CMV']);
      });
    });
  }

  test('40-character and hostile names: whole in the table and the chart, never a formula', async () => {
    const long = 'Long Distributor Name That Runs To Forty';
    assert.equal(long.length, 40);
    const hostile = ['A & B <Advisers>', 'He said "yes"', '=SUM(A1:A9)', long];
    const { review, vm } = run(hostile.flatMap((d, i) => [row(`K${i}`, 'Equity', 2 + i * 0.1, { dist: d }), row(`K${i}`, 'Hybrid', 0.3 + i * 0.01, { dist: d })]), 'c10-hostile');
    const { inv, bytes } = await deck(vm, review.totals.counts.withoutDistributor);
    assert.deepEqual(faultLines(packageFaults(readPackage(bytes))), []);
    const header = inv.slides[0]!.tables[0]!.rows[0]!.cells.map((c) => c.text);
    for (const h of hostile) assert.ok(header.includes(h), h);
    assert.deepEqual([...chartDetail(inv.slides[0]!.charts[0]!.xml).series[0]!.categories].sort(), [...hostile].sort());
    for (const [k, v] of unzip(bytes).files) {
      if (!/\.xlsx$/.test(k)) continue;
      for (const [p, x] of unzip(v).files) if (/sheet\d*\.xml$/.test(p)) assert.ok(!/<f>/.test(new TextDecoder().decode(x)), `${k} ${p}`);
    }
  });

  test('one distributor: the matrix is hidden, the slide is not drawn', () => {
    const { vm } = run([row('A', 'Equity', 1.0, { dist: 'Solo' }), row('B', 'Debt', 2.0, { dist: 'Solo' })]);
    assert.equal(vm.matrices.distributor.shown, false);
    assert.throws(() => renderC10(new lib.PptxGenJS() as PptxPresentation, vm, { withoutDistributor: 0, logo: null, measure: cambria, previewMarker: MARKER }), /hidden/);
  });
});

describe('C-10 in the picker and the store: the family only (D21, D36), the screen\'s title (D20)', () => {
  function storeWith(rows: BookRow[]) {
    const w = nodeWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'c10-family.xlsx', bytes: baseWith(rows) });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
    acknowledgeAllCatalogue(store);
    return store;
  }

  test('family scope: offered under "Distributor Allocation" after C-09, in the full deck; client and adviser scopes: never drawn', async () => {
    const fam = await runFamily({ baseName: 'c10-family.xlsx', base: baseWith(HAND) });
    const plan = deckPlanOf(deckInputsOf(fam.state)!);
    const r = plan.manifest.slides.find((x) => x.id === 'C-10')!;
    assert.deepEqual([r.title, r.dataPresent, r.built, r.section], ['Distributor Allocation', true, true, 'portfolio-overview']);
    const ids = plan.manifest.slides.map((x) => x.id);
    assert.equal(ids.indexOf('C-10'), ids.indexOf('C-18') + 1); // CR-0035: after the mutual fund overview
    const order = fam.fullInv.slides.map((x) => (x.shapes.some((y) => y.name === N9.heading) ? 'C-09' : x.shapes.some((y) => y.name === N.heading) ? 'C-10' : null)).filter((x) => x !== null);
    assert.deepEqual(order, ['C-09', 'C-10'], 'C-10 follows C-09 in the full deck');
    assert.equal(R_C10_SCOPE, 'Drawn for the family only: the Distributor Allocation compares the distributors of the whole family');

    const store = storeWith(HAND);
    const review = store.get().review!;
    for (const key of [`client:${review.clients[0]!.id}`, `advisor:${review.distributors[0]!.id}`]) {
      store.dispatch({ type: 'scope-picked', key });
      assert.equal(store.get().scopeKey, key);
      const inputs = deckInputsOf(store.get())!;
      const p = deckPlanOf(inputs);
      const row10 = p.manifest.slides.find((x) => x.id === 'C-10')!;
      assert.deepEqual([row10.dataPresent, row10.reason], [false, R_C10_SCOPE], key);
      for (const req of [{ scope: 'full' as const }, { scope: 'section' as const, sectionId: 'portfolio-overview' }, { scope: 'picked' as const, ids: ['C-10', 'C-08', 'C-11'] }]) {
        assert.ok(!resolveSelection(p.manifest, req).ids.includes('C-10'), `${key} ${JSON.stringify(req)}`);
      }
      // The slide forced into the picks: the picker refuses the pick; the store's decks hold no C-10.
      store.dispatch({ type: 'deck-pick', id: 'C-10', on: true });
      for (const download of [{ kind: 'full' as const }, { kind: 'picked' as const }, { kind: 'section' as const, sectionId: 'portfolio-overview' }]) {
        const out = await store.exportFrameDeck(download);
        if (out.kind === 'deck') assert.ok(!out.slideIds.includes('C-10'), `${key} ${download.kind}: ${out.slideIds.join(' ')}`);
      }
      // The screen's deck builder with C-10 forced in the request: refused, with its reason, never drawn.
      const built = await buildScreenDeck({ ...inputs, irrReturns: null }, { scope: 'picked', ids: ['C-10', 'C-11'] }, { logo: null, now: () => NOW }, lib);
      assert.ok(built.selection.left.some((x) => x.id === 'C-10' && x.reason === R_C10_SCOPE), JSON.stringify(built.selection.left));
      if (built.kind === 'deck') {
        assert.ok(!built.slideIds.includes('C-10'));
        const inv = await slideInventory(built.bytes, lib.JSZip as never);
        assert.ok(!inv.slides.some((x) => x.shapes.some((y) => y.name.startsWith('C-10'))), key);
      }
    }
  });

  test('one distributor: unavailable with the screen\'s own sentence, without its full stop', async () => {
    const one = await runFamily({ baseName: 'c10-one.xlsx', base: baseWith([row('A', 'Equity', 1.0, { dist: 'Solo' }), row('B', 'Debt', 2.0, { dist: 'Solo' })]) });
    const inputs = deckInputsOf(one.state)!;
    const r = deckPlanOf(inputs).manifest.slides.find((x) => x.id === 'C-10')!;
    assert.deepEqual([r.dataPresent, r.reason], [false, hiddenMatrixSentence(inputs.overview.matrices.distributor).replace(/\.$/, '')]);
    assert.ok(!one.fullInv.slides.some((x) => x.shapes.some((y) => y.name.startsWith('C-10'))));
  });
});
