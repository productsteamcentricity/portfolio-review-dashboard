// covers: E-40 E-59 E-83 U-26 DA-14 KI-401 KI-402 CR-0076
// W-85: one set of overlap cut-offs (the owner's "15 / 35 / 50 everywhere", 7 Dec 2026) on the screen, slide C-17 and the
// Overlap sheet, judged by one function on the figure as printed; and the list of the hybrid funds when one is in the overlap
// shown (after the measure sentence, the owner's words; the words "This applies to:" a default awaiting the owner). Everything runs through the real engine
// (lookthroughForReview, computeOverlap) on a synthetic world; no client data. The suite runs in Asia/Kolkata and in UTC.
//
// Known answers by hand: Base holds Common Co 60 and Base Own Co 40. Each "Edge" fund holds Common Co at x and its own company
// at 30, so the pair (Base, Edge x) = min(60, x) = x: 14.99, 15.00, 34.99, 35.00, 49.99, 50.00. Tiny holds Common Co at 0.004:
// one company in common, the engine's figure 0.00. Zero holds only its own company: no company in common, 0.00.
//   band (screen | slide fill | sheet):  0.00 none | band 0 | Under 15%;  0.00 with one in common low | band 0 | Under 15%;
//   14.99 low | band 0 | Under 15%;  15.00 medium | band 1 | 15% to under 35%;  34.99 medium | band 1 | 15% to under 35%;
//   35.00 high | band 2 | 35% to under 50%;  49.99 high | band 2 | 35% to under 50%;  50.00 very-high | band 3 | 50% or more.
// Hybrid funds (the route of the holding): Hotel (asset class Hybrid), Juliet (a blank class, its scheme only in
// HYBRID_ANALYTICS), Kilo (a hybrid read from an uploaded statement). Lima (a hybrid fund of funds) is excluded: in no matrix,
// never named. India (an arbitrage category, class Equity, its record in EQUITY_ANALYTICS) is left out by rule (CR-0076, D491).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { OverlapResult, ReviewLookthrough } from '../../app/src/model/lookthrough.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { bookRow, committedRatingMap } from '../helpers/lookthrough.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, type Block } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { buildOverlapVM, HEAT_LEGEND, OVERLAP_MEASURE_NOTE } from '../../app/src/views/overlap.ts';
import type { OverlapVM } from '../../app/src/views/overlap-vm.ts';
import { C17_BANDS, c17Fill, renderC17 } from '../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { OVERLAP_HEADERS as H, overlapSheet } from '../../app/src/exports/xlsx/sheets/overlap.ts';
import { assertContentArea, deckOf, MARKER } from '../exports/pptx/sheet-deck.ts';

const CR = 1e7;
const stock = (n: string, pct: number): [string, number, string] => [n, pct, 'Large Cap'];
const eq = (stocks: Array<[string, number, string]>): object => ({ mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks });
const hy = (stocks: Array<[string, number, string]>, extra: object = {}): object => ({
  eq: { weight: 60, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks },
  db: { weight: 40, sector: { 'G-Sec': 100 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } }, ...extra,
});

const BASE = 'Base Flexi Cap Fund-Reg(G)';
const EDGES = [14.99, 15, 34.99, 35, 49.99, 50];
const edge = (x: number): string => `Edge ${x.toFixed(2)} Fund-Reg(G)`;
const TINY = 'Tiny Common Fund-Reg(G)';
const ZERO = 'Zero Common Fund-Reg(G)';
const HOTEL = 'Hotel Aggressive Hybrid Fund-Reg(G)';
const INDIA = 'India Arbitrage Fund-Reg(G)';
const JULIET = 'Juliet Balanced Fund-Reg(G)';
const KILO = 'Kilo Hybrid Statement';
const LIMA = 'Lima Hybrid FoF-Reg(G)';

const EQUITY: Block = {
  [BASE]: eq([stock('Common Co Ltd.', 60), stock('Base Own Co Ltd.', 40)]),
  ...Object.fromEntries(EDGES.map((x, i) => [edge(x), eq([stock('Common Co Ltd.', x), stock(`Edge Own ${i} Ltd.`, 30)])])),
  [TINY]: eq([stock('Common Co Ltd.', 0.004), stock('Tiny Own Co Ltd.', 90)]),
  [ZERO]: eq([stock('Zero Own Co Ltd.', 90)]),
  [INDIA]: eq([stock('Common Co Ltd.', 20), stock('India Own Co Ltd.', 60)]),
};
const HYBRID: Block = {
  [HOTEL]: hy([stock('Common Co Ltd.', 25), stock('Hotel Own Co Ltd.', 35)]),
  [JULIET]: hy([stock('Common Co Ltd.', 10), stock('Juliet Own Co Ltd.', 50)]),
  [KILO]: hy([stock('Common Co Ltd.', 5), stock('Kilo Own Co Ltd.', 55)], { uploaded: true }),
  [LIMA]: hy([stock('Common Co Ltd.', 5)]),
};
const MF_PERF: Block = Object.fromEntries([...Object.keys(EQUITY), ...Object.keys(HYBRID)].map((k) => [k, {}]));
const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET: {}, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const WORLD = buildLookthroughContext({ EQUITY_ANALYTICS: EQUITY, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: {}, STOCK_INFO: {}, STOCK_RET: {}, MF_PERF, asOn: {} }, match);

let folio = 0;
const row = (name: string, asset: string, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset, mv: CR, folio: `W${++folio}`, client: 'Sample Client A', ...over });

function run(book: readonly BookRow[]) {
  const xlsx = loadSheetJS();
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  const review = { clients: loaded.base.clients, distributors: loaded.base.distributors, holdings: resolveHoldings(loaded.base.holdings, match).holdings };
  const lt: ReviewLookthrough = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const family = lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
  const names = new Map(review.holdings.map((h) => [h.id as string, h.instrumentName]));
  return { review, lt, o: family.overlap, label: (id: string) => names.get(id) ?? 'Holding without a name' };
}
const vmOf = (r: ReturnType<typeof run>, selected?: number[]): OverlapVM =>
  buildOverlapVM({ result: r.o, holdings: r.review.holdings, selection: selectOverlap(r.o, { selected: selected ?? r.o.funds.map((f) => f.index), thresholdPct: 0 }) });
const idx = (o: OverlapResult, name: string): number => o.funds.findIndex((f) => f.label === name);
const col = (name: string, sh: ReturnType<typeof overlapSheet>): number => sh.columns.findIndex((c) => c.header === name);

describe('W-85: the bands of the screen, the slide and the sheet agree at every edge (the engine\'s figures)', () => {
  const r = run([row(BASE, 'Equity'), ...EDGES.map((x) => row(edge(x), 'Equity')), row(TINY, 'Equity'), row(ZERO, 'Equity')]);
  const vm = vmOf(r);
  const sh = overlapSheet({ result: r.lt, error: null }, r.label);
  const base = idx(r.o, BASE);
  const cases: Array<[string, string, string, string, number, string]> = [
    /* fund, printed, screen band, slide fill, sheet band */
    [ZERO, '0.00%', 'none', C17_BANDS[0].fill, 0, 'Under 15%'],
    [TINY, '0.00%', 'low', C17_BANDS[0].fill, 1, 'Under 15%'],
    [edge(14.99), '14.99%', 'low', C17_BANDS[0].fill, 1, 'Under 15%'],
    [edge(15), '15.00%', 'medium', C17_BANDS[1].fill, 1, '15% to under 35%'],
    [edge(34.99), '34.99%', 'medium', C17_BANDS[1].fill, 1, '15% to under 35%'],
    [edge(35), '35.00%', 'high', C17_BANDS[2].fill, 1, '35% to under 50%'],
    [edge(49.99), '49.99%', 'high', C17_BANDS[2].fill, 1, '35% to under 50%'],
    [edge(50), '50.00%', 'very-high', C17_BANDS[3].fill, 1, '50% or more'],
  ];
  for (const [name, printed, screen, fill, common, sheet] of cases) {
    test(`${name}: ${printed}`, () => {
      const i = idx(r.o, name);
      assert.ok(i >= 0, name);
      const cell = vm.matrix.cells[vm.matrix.fundIndexes.indexOf(base)]![vm.matrix.fundIndexes.indexOf(i)]!;
      assert.deepEqual([cell.text, cell.heat, c17Fill(cell), cell.commonCompanies], [printed, screen, fill, common]);
      const pr = sh.rows.find((x) => x[col(H.row, sh)]?.kind === 'str' && (x[col(H.row, sh)] as { v: string }).v === 'Pair'
        && [(x[col(H.noA, sh)] as { v: number }).v, (x[col(H.noB, sh)] as { v: number }).v].sort((a, b) => a - b).join() === [base + 1, i + 1].sort((a, b) => a - b).join())!;
      assert.equal((pr[col(H.band, sh)] as { v: string }).v, sheet);
      assert.equal((pr[col(H.common, sh)] as { v: number }).v, common);
    });
  }
  test('no hybrid fund: no list of the hybrid funds on the screen or the sheet; the legend\'s words', () => {
    assert.equal(vm.hybridNote, null);
    assert.ok(!sh.rows.some((x) => (x[col(H.fundA, sh)] as { v?: string } | null)?.v === 'Hybrid funds'));
    assert.deepEqual(HEAT_LEGEND.slice(2).map((e) => e.label), ['Under 15%', '15% to under 35%', '35% to under 50%', '50% or more']);
  });
});

describe('W-85: the list of the hybrid funds when a hybrid fund is in the overlap', () => {
  const r = run([row(BASE, 'Equity'), row(HOTEL, 'Hybrid'), row(INDIA, 'Equity', { cat: 'Arbitrage Fund' }), row(JULIET, ''), row(KILO, 'Hybrid'), row(LIMA, 'Hybrid', { cat: 'Fund of Funds' })]);
  test('the engine marks each route: hybrid class, blank class found only in HYBRID_ANALYTICS, uploaded statement; an arbitrage category is left out (CR-0076)', () => {
    assert.deepEqual(r.o.funds.map((f) => [f.label, f.hybrid]), [[BASE, false], [HOTEL, true], [JULIET, true], [KILO, true]]);
    assert.deepEqual(r.o.notCovered.map((x) => [r.label(x.holdingId), x.code]), [[INDIA, 'arbitrage-fund'], [LIMA, 'fund-of-funds']]);
    assert.equal(r.o.funds.find((f) => f.label === KILO)!.provider, 'soa-upload');
    assert.ok(r.o.funds.every((f) => f.label !== LIMA), 'a fund of funds is not in the matrix');
  });
  test('the screen: the hybrid funds ticked; the slide: how a hybrid is measured; the sheet: every hybrid fund of its list', async () => {
    const vm = vmOf(r);
    assert.equal(vm.hybridNote, `This applies to: 2. ${HOTEL}; 3. ${JULIET}; 4. ${KILO}.`);
    assert.equal(vmOf(r, [0, 2]).hybridNote, `This applies to: 3. ${JULIET}.`);
    assert.equal(vmOf(r, [1]).hybridNote, null, 'one fund ticked: no matrix, no note');
    assert.equal(vmOf(r, [0]).hybridNote, null);
    assert.equal(vm.measureNote, OVERLAP_MEASURE_NOTE);
    const { inv } = await deckOf((pptx) => renderC17(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' }));
    // CR-0038: the deck's matrix is of equity funds; one alone is no matrix, so every fund stays and the slide says how a hybrid is measured.
    assert.equal(inv.slides.length, 1);
    const matrix = inv.slides[0]!.tables.find((t) => t.name === 'C-17 matrix')!;
    assert.equal(matrix.rows.length, 1 + 4);
    assert.ok(inv.slides[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text.includes(vm.measureNote));
    assertContentArea(inv.slides[0]!);
    const sh = overlapSheet({ result: r.lt, error: null }, r.label);
    const at = (x: (typeof sh.rows)[number], h: string): unknown => (x[col(h, sh)] as { v?: unknown } | null)?.v ?? null;
    const notes = sh.rows.filter((x) => at(x, H.row) === 'Note' && at(x, H.fundA) === 'Hybrid funds');
    assert.equal(notes.length, 1);
    assert.equal(at(notes[0]!, H.note), `${OVERLAP_MEASURE_NOTE} This applies to: 2. ${HOTEL}; 3. ${JULIET}; 4. ${KILO}.`);
    /* after the scope row and the upload row (Kilo is from an uploaded statement) */
    assert.equal(sh.rows.indexOf(notes[0]!), 2);
    assert.ok(String(at(sh.rows[1]!, H.fundA)).length > 0 && at(sh.rows[1]!, H.fundA) !== 'Hybrid funds');
    for (const t of [vm.hybridNote!, String(at(notes[0]!, H.note))]) assert.ok(![0x2013, 0x2014].some((c) => t.includes(String.fromCharCode(c))), t);
  });
});
