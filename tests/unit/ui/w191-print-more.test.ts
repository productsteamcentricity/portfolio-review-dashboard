// covers: E-71 E-84 U-35 BR-3.6
// W-191 (W184-2, W184-3): the performance slides head the market-cap columns as the current dashboard (Large, Mid, Small,
// Others, in its order), each figure the view-model's, the same on the screen, the slide and the workbook; the name column
// keeps its width (a long name wraps, no figure is cut); the proposed funds' slide carries the same columns, the benchmark
// rows and the money proposed; a With Rebalancing workbook carries the Proposed Funds sheet from the slide's view-model, and a
// Review Only deck or workbook carries neither. Synthetic data only (family-a of the fixtures, one plan built through the
// worksheet's functions); the files are read as zip and XML, never opened in Office.

import { tickEverySlide } from '../../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PerformanceResult } from '../../../app/src/engine/returns/performance.ts';
import { buildPerformanceVM, MCAP_HEADS, type PerformanceVM } from '../../../app/src/views/performance.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { C22_LAYOUT, c22Widths, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { C21_LAYOUT } from '../../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { performanceSheet } from '../../../app/src/exports/xlsx/sheets/performance.ts';
import { PROPOSED_FUNDS_SHEET, proposedFundsHeads, proposedFundsRows } from '../../../app/src/exports/xlsx/sheets/proposed-funds.ts';
import { proposedDeckVM } from '../../../app/src/views/rebalancing-after-screen.ts';
import { c23VM } from '../../../app/src/exports/pptx/screen-deck.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { familyA, planned } from '../../helpers/rebalancing-plan.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { deckOf } from '../../exports/pptx/sheet-deck.ts';

const W = nodeWiring();
const { review } = reviewOf(W, fixtureById('family-a'));
const { holdings } = resolveHoldings(review.holdings, committedMatchContext());
const RES = W.performance!(holdings, { blocks: {}, dates: {} }) as PerformanceResult;
const opts = { logo: null, measure: cambria, previewMarker: null };
const lib = loadPptxGenJS();
const inv = async (bytes: Uint8Array): Promise<Slide[]> => (await slideInventory(bytes, lib.JSZip)).slides;
const v = (x: number) => ({ kind: 'value' as const, v: x });

/** family-a with one Equity MF fund given hand-worked facts: shares 48.256, 12.5, 30 and 9.244 (adding up to 100), AUM 2,418.6 Cr. */
function handWorked(): { res: PerformanceResult; name: string } {
  const res = structuredClone(RES);
  const f = res.regular.find((b) => b.key === 'Equity MF')!.groups.flatMap((g) => g.funds).find((x) => Object.values(x.r).some((y) => y?.kind === 'value'))!;
  f.mcap = { Large: v(48.256), Mid: v(12.5), Small: v(30), Others: v(9.244) };
  f.aum = v(2418.6);
  f.inception = '2023-06-30';
  return { res, name: f.name };
}

describe('W-191: the market-cap columns on the performance slides', () => {
  test('a family with every table: Large, Mid, Small, Others after the returns wherever the table has the split, as on screen and in the workbook', async () => {
    const { res, name } = handWorked();
    const deck = buildPerformanceVM(res, 'regular', { deck: true });
    const screen = buildPerformanceVM(res, 'regular');
    assert.deepEqual(deck.buckets.map((b) => b.key), ['Equity MF', 'Hybrid MF', 'Debt MF', 'PMS', 'AIF', 'SIF', 'Direct Equity']);
    const { inv: d } = await deckOf((p) => renderC22(p, deck, opts));
    d.slides.forEach((s, i) => {
      const b = deck.buckets[i]!;
      const head = s.tables[0]!.rows[0]!.cells.map((c) => c.text);
      const split = res.regular[i]!.mcap;
      // the engine's split flag: Equity MF, Hybrid MF, PMS and AIF (the current dashboard's buckets with the split)
      assert.equal(split, ['Equity MF', 'Hybrid MF', 'PMS', 'AIF'].includes(b.key), b.key);
      if (split && b.tailHeads.length) assert.deepEqual(head.slice(-4), [...MCAP_HEADS], b.key);
      else assert.ok(!head.includes('Large'), b.key);
      assert.deepEqual(head.slice(1, 1 + b.leadHeads.length), b.leadHeads);
    });
    // hand-worked: 48.256 -> 48.26 (half up), 12.50, 30.00, 9.244 -> 9.24; 48.26 + 12.50 + 30.00 + 9.24 = 100.00; AUM 2,419
    const want = ['30 Jun 2023', '2,419', '48.26%', '12.50%', '30.00%', '9.24%'];
    const row = d.slides[0]!.tables[0]!.rows.find((r) => r.cells[0]!.text === name)!.cells.map((c) => c.text);
    assert.deepEqual([...row.slice(1, 3), ...row.slice(-4)], want, 'the slide');
    const sr = screen.buckets[0]!.rows.find((r) => r.kind === 'fund' && r.name === name)!;
    assert.ok(sr.kind === 'fund');
    assert.deepEqual([...sr.lead, ...sr.tail].map((c) => c.text), want, 'the screen');
    // the workbook's Performance sheet: the same record, as numbers
    const sheet = performanceSheet(res as never, {});
    const cols = sheet.columns.map((c) => c.header);
    const wr = sheet.rows.find((r) => (r[cols.indexOf('Name')] as { v: unknown } | null)?.v === name && (r[0] as { v: unknown } | null)?.v === 'Regular')!;
    const num = (h: string): unknown => (wr[cols.indexOf(h)] as { v: unknown } | null)?.v;
    assert.deepEqual(['Large (%)', 'Mid (%)', 'Small (%)', 'Others (%)'].map((h) => Math.round((num(h) as number) * 100) / 100), [48.26, 12.5, 30, 9.24]);
  });

  test('a long name: the name column keeps its width, the figure columns give it back no narrower than their widest word, nothing is cut', async () => {
    const res = structuredClone(RES);
    const pms = res.regular.find((b) => b.key === 'PMS')!;
    const f = pms.groups.flatMap((g) => g.funds).find((x) => Object.values(x.r).some((y) => y?.kind === 'value'))!;
    const long = 'Synthetic Extraordinarily Long Portfolio Management Strategy Name Concentrated Multi Cap Opportunities Series Seven';
    f.name = long;
    f.mcap = { Large: v(40), Mid: v(30), Small: v(20), Others: v(10) };
    f.aum = v(12345.6);
    f.inception = '2019-04-01';
    const vm = buildPerformanceVM(res, 'regular', { deck: true });
    // the proposed funds' slide adds its Proposed column: the widest table of the deck (8 returns, 2 facts before, 4 after, 1 more)
    const wide: PerformanceVM = { ...vm, buckets: vm.buckets.filter((b) => b.key === 'PMS').map((b) => ({ ...b, tailHeads: [...b.tailHeads, 'Proposed'], rows: b.rows.map((r) => (r.kind === 'fund' ? { ...r, tail: [...r.tail, { text: '1,23,456.78', marker: null, footnoteStatus: null, negative: false }] } : r)) })) };
    const b = wide.buckets[0]!;
    const t = C22_LAYOUT.table;
    const declared = [...b.leadHeads.map((h) => (h === 'Inception' ? t.withFacts.inceptionW : t.withFacts.factW)), ...b.cols.map(() => t.withFacts.tenorW), ...b.tailHeads.map((h) => (h === 'Proposed' ? t.withFacts.inceptionW : t.withFacts.factW))];
    assert.ok(t.width - declared.reduce((a, x) => a + x, 0) < t.nameMinW, 'the declared widths alone leave the name narrower than its minimum');
    const widths = c22Widths(b, declared, cambria);
    assert.equal(Math.round(widths.reduce((a, x) => a + x, 0) * 1000) / 1000, t.width, 'the table keeps its width');
    assert.ok(widths[0]! >= t.nameMinW - 1e-9, `name column ${widths[0]}`);
    const [, right, , left] = C21_LAYOUT.table.margin as number[];
    const heads = [...b.leadHeads, ...b.cols, ...b.tailHeads];
    heads.forEach((h, i) => {
      const words = [h, ...b.rows.flatMap((r) => (r.kind === 'fund' ? [...r.lead, ...b.cols.map((c) => r.cells[c]!), ...r.tail] : r.kind === 'bench' ? b.cols.map((c) => r.cells[c]!) : []).slice(i, i + 1).filter(Boolean).map((c) => c.text))];
      for (const w of words.flatMap((x) => x.split(/\s+/))) assert.ok(cambria.width(w, typeSize('table'), true) + left! + right! <= widths[i + 1]! + 1e-9, `${h}: "${w}" fits ${widths[i + 1]}`);
    });
    const { inv: d } = await deckOf((p) => renderC22(p, wide, opts));
    const cell = d.slides[0]!.tables[0]!.rows.find((r) => r.cells[0]!.text === long);
    assert.ok(cell, 'the whole name is printed');
    // the font is the table's own size, never below it
    assert.ok(d.slides[0]!.tables[0]!.rows.flatMap((r) => r.cells).flatMap((c) => c.runs).every((r) => r.size === undefined || r.size >= typeSize('table')));
  });
});

describe('W-191: the proposed funds on the slide and in the workbook', () => {
  test('With Rebalancing: the slide and the Proposed Funds sheet print the same facts, benchmark rows and money; hand-worked amounts', async () => {
    const w = nodeWiring();
    const p = planned(w);
    p.dispatch({ type: 'review-mode', mode: 'RB' });
    const s = p.get();
    const vm = proposedDeckVM(s.afterPlan!, s.review!.displayUnit);
    // hand-worked (tests/helpers/rebalancing-plan.ts): the Exit of 0.5427 Crore, 60% to Flexicap = 0.32562, 40% to Dynamic Term
    // = 0.21708; the Partial of Small Cap, 25% of 0.7230 = 0.18075, to Liquid
    const amounts = [...vm.amounts].map(([n, a]) => [n, a.text, a.existing, a.matchedTo]).sort((a, b) => String(a[0]).localeCompare(String(b[0])));
    assert.deepEqual(amounts, [
      ['360 ONE Dynamic Term Fund-Reg(G)', '0.22 Crore', true, '360 ONE Dynamic Term Fund-Reg(G)'],
      ['360 ONE Flexicap Fund-Reg(G)', '0.33 Crore', true, '360 ONE Flexicap Fund-Reg(G)'],
      ['360 ONE Liquid Fund-Reg(G)', '0.18 Crore', true, '360 ONE Liquid Fund-Reg(G)'],
    ]);
    tickEverySlide(p); // CR-0035: every slide, the analyst toggles too
    await p.exportFrameDeck({ kind: 'full' });
    const slides = (await inv(w.last.pptx!.bytes)).filter((x) => x.shapes.some((o) => o.name === 'chrome title' && /PROPOSED FUNDS/.test(o.text)));
    assert.ok(slides.length > 0, 'C-23 is in the deck');
    await p.exportWorkbook();
    const table = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), PROPOSED_FUNDS_SHEET));
    assert.deepEqual(table[0], proposedFundsHeads(s.review!.displayUnit));
    const cellOf = (c: unknown): unknown => (c === null || c === undefined ? null : (c as { v: unknown }).v);
    const want = proposedFundsRows({ proposed: vm, unit: s.review!.displayUnit });
    want.forEach((r, i) => assert.deepEqual((table[i + 1] ?? []).map((x) => (x === undefined ? null : x)).slice(0, r.length), r.map(cellOf), `row ${i + 2}`));
    const H = table[0]!;
    const col = (h: string): number => H.indexOf(h);
    const sheetRow = (n: string) => table.find((r) => r[col('Name')] === n && r[col('Row')] === 'Fund')!;
    const slideRows = slides.flatMap((x) => x.tables[0]!.rows);
    const slideHead = slides[0]!.tables[0]!.rows[0]!.cells.map((c) => c.text);
    assert.deepEqual(slideHead.slice(-5), [...MCAP_HEADS, 'Proposed'], 'the equity table: the split, then the money proposed');
    for (const [name, a] of vm.amounts) {
      const r = sheetRow(name);
      assert.deepEqual([r[col('Matched To')], r[col('Already Held')], r[col('Proposed Amount (Cr.)')]], [a.matchedTo, 'Yes', Number(a.text.split(' ')[0])], name);
      const sr = slideRows.find((x) => x.cells[0]!.text === name)!.cells.map((c) => c.text);
      assert.equal(sr.at(-1), a.text, `${name}: the slide's amount`);
      // every figure of the slide's row is the sheet's number
      const heads = slides.find((x) => x.tables[0]!.rows.some((y) => y.cells[0]!.text === name))!.tables[0]!.rows[0]!.cells.map((c) => c.text);
      heads.forEach((h, i) => {
        const j = h === 'Instrument Name' || h === 'Proposed' || h === 'Inception' ? -1 : col(h);
        if (j < 0) return;
        const t = sr[i]!;
        assert.equal(r[j] ?? null, /^-?[\d,.]+%?$/.test(t) ? Number(t.replace(/[,%]/g, '')) : null, `${name} ${h}`);
      });
    }
    // the benchmark rows, as the slide prints them
    const benches = table.filter((r) => r[col('Row')] === 'Benchmark').map((r) => r[col('Name')]);
    assert.ok(benches.length > 0);
    for (const n of benches) assert.ok(slideRows.some((x) => x.cells[0]!.text === n), `${n} on the slide`);
  });

  test('Review Only: no proposed funds in the deck, no Proposed Funds sheet; the sheet\'s figures do not depend on the slide being built', async () => {
    const w = nodeWiring();
    const p = planned(w);
    tickEverySlide(p); // CR-0035: every slide, the analyst toggles too
    const out = await p.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck' && !out.slideIds.includes('C-23'));
    assert.ok(!(await inv(w.last.pptx!.bytes)).some((x) => x.shapes.some((o) => o.name === 'chrome title' && /PROPOSED FUNDS/.test(o.text))));
    await p.exportWorkbook();
    assert.ok(!readXlsx(w.last.xlsx!.bytes).sheets.some((x) => x.name === PROPOSED_FUNDS_SHEET), 'Review Only workbook');
    // a family with no plan: nothing is proposed, so no sheet
    const w2 = nodeWiring();
    const f = familyA(w2);
    f.dispatch({ type: 'review-mode', mode: 'RB' });
    await f.exportWorkbook();
    assert.ok(!readXlsx(w2.last.xlsx!.bytes).sheets.some((x) => x.name === PROPOSED_FUNDS_SHEET), 'no plan');
  });

  test('the slide\'s table (C-23) is the sheet\'s view-model with the money proposed as its last column', () => {
    const p = planned();
    p.dispatch({ type: 'review-mode', mode: 'RB' });
    const s = p.get();
    const vm = proposedDeckVM(s.afterPlan!, s.review!.displayUnit);
    const c23 = c23VM(vm);
    c23.buckets.forEach((b, i) => {
      assert.deepEqual(b.tailHeads, [...vm.vm!.buckets[i]!.tailHeads, 'Proposed']);
      assert.ok(b.rows.some((r) => r.kind === 'bench'), `${b.key}: benchmark rows`);
    });
  });
});
