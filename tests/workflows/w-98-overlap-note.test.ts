// covers: KI-402 E-40 U-26 CR-0076
// W-98: how a hybrid fund is measured is ONE sentence (the owner's ruling "Merge into one"), on the overlap
// screen, slide C-17 and the Overlap sheet. Through the real engine (lookthroughForReview, computeOverlap) on a synthetic world:
// a book with hybrid funds (Hotel: hybrid class; Juliet: a blank class, its record a hybrid's) and a book without. CR-0076
// ("Leave them out", the owner, 30 Dec 2026): the sentence no longer names arbitrage funds; a book that holds one (India) says once
// in each place that they are left out, and its overlap is that of the book without it. Known answers by hand:
//   the sentence is the owner's words, with his quotation marks round "no overlap", and no "default awaiting the owner" tail;
//   it prints once per place wherever the older futures sentence printed (screen, slide lead, every sheet Pair row), with or
//   without a hybrid fund; the list "This applies to: n. label; ..." names the hybrid funds ticked (none without one); the
//   sheet's "Hybrid funds" row is the sentence, a space, the list. Neither of the two older sentences prints anywhere.
// The suite runs in Asia/Kolkata and in UTC.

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
import { buildOverlapVM, OVERLAP_ARBITRAGE_NOTE, OVERLAP_MEASURE_NOTE } from '../../app/src/views/overlap.ts';
import type { OverlapVM } from '../../app/src/views/overlap-vm.ts';
import { renderC17 } from '../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { OVERLAP_HEADERS as H, overlapSheet } from '../../app/src/exports/xlsx/sheets/overlap.ts';
import { assertContentArea, deckOf, lib, MARKER } from '../exports/pptx/sheet-deck.ts';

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
const col = (name: string, sh: ReturnType<typeof overlapSheet>): number => sh.columns.findIndex((c) => c.header === name);

const MEASURE = 'A hybrid fund is measured on the whole fund: its shares as held, before short futures are netted off (gross); its debt and cash count as "no overlap".';
/** The wording of the two older sentences, as fragments that must never print again. */
const OLD = ['this is a house default', 'measured on the shares it holds', 'before its short futures', 'Overlap with another fund is measured on the whole fund, so'];
const count = (hay: string, needle: string): number => hay.split(needle).length - 1;
const dash = (t: string): boolean => [0x2013, 0x2014].some((c) => t.includes(String.fromCharCode(c)));

/** The XML of every slide and notes page of the deck, as text. */
async function readSlideXml(bytes: Uint8Array): Promise<string[]> {
  const zip = await lib.JSZip.loadAsync(bytes);
  const names = Object.keys(zip.files).filter((n) => /^ppt\/(slides|notesSlides)\/[^/]+\.xml$/.test(n));
  return Promise.all(names.map((n) => zip.file(n)!.async('string')));
}

async function everyPlace(r: ReturnType<typeof run>, selected?: number[]) {
  const vm = vmOf(r, selected);
  const { inv, bytes } = await deckOf((pptx) => renderC17(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family' }));
  const slideText = inv.slides.map((sl) => [...sl.shapes.map((o) => o.text), sl.notes].join(' ')).join(' ');
  for (const sl of inv.slides) assertContentArea(sl);
  const sh = overlapSheet({ result: r.lt, error: null }, r.label);
  const cells = sh.rows.flatMap((x) => x.map((c) => (c as { v?: unknown } | null)?.v)).filter((v): v is string => typeof v === 'string');
  const at = (x: (typeof sh.rows)[number], h: string): unknown => (x[col(h, sh)] as { v?: unknown } | null)?.v ?? null;
  return { vm, inv, bytes, slideText, sh, cells, at };
}

describe('W-98: one sentence on how a hybrid fund is measured', () => {
  const withHybrid = run([row(BASE, 'Equity'), row(HOTEL, 'Hybrid'), row(JULIET, '')]);
  const withArbitrage = run([row(BASE, 'Equity'), row(HOTEL, 'Hybrid'), row(JULIET, ''), row(INDIA, 'Equity', { cat: 'Arbitrage Fund' })]);
  const without = run([row(BASE, 'Equity'), row(edge(15), 'Equity'), row(edge(35), 'Equity')]);

  test('the sentence is the owner\'s words, without "or arbitrage" (CR-0076), quotation marks kept, no default tail, no dash', () => {
    assert.equal(OVERLAP_MEASURE_NOTE, MEASURE);
    assert.ok(!dash(MEASURE));
    for (const old of OLD) assert.ok(!MEASURE.includes(old), old);
  });

  test('a book with hybrid funds: the sentence once on the screen, once in the slide lead, in every Pair row; the list names them; the Hybrid funds row is sentence + list', async () => {
    const p = await everyPlace(withHybrid);
    const list = `This applies to: 2. ${HOTEL}; 3. ${JULIET}.`;
    assert.equal(p.vm.measureNote, MEASURE);
    assert.equal(p.vm.hybridNote, list);
    assert.ok(!p.vm.hybridNote!.includes('measured'), 'the list does not repeat the sentence');
    assert.equal(count(p.slideText, MEASURE), 1, 'the slide: once');
    const pairs = p.sh.rows.filter((x) => p.at(x, H.row) === 'Pair');
    assert.equal(pairs.length, 3);
    for (const x of pairs) assert.equal(count(String(p.at(x, H.note)), MEASURE), 1);
    const hy = p.sh.rows.filter((x) => p.at(x, H.fundA) === 'Hybrid funds');
    assert.equal(hy.length, 1);
    assert.equal(p.at(hy[0]!, H.note), `${MEASURE} ${list}`);
    assert.equal(p.sh.rows.filter((x) => p.at(x, H.note) !== null && String(p.at(x, H.note)).includes(MEASURE)).length, 4);
    for (const t of [...p.cells, p.slideText, p.vm.measureNote, p.vm.hybridNote!]) assert.ok(!dash(t), t);
  });

  test('a book without a hybrid fund: the sentence alone (screen, every Pair row), no list, no Hybrid funds row', async () => {
    const p = await everyPlace(without);
    assert.equal(p.vm.measureNote, MEASURE);
    assert.equal(p.vm.hybridNote, null);
    assert.deepEqual(p.vm.hybridFundIndexes, []);
    assert.equal(count(p.slideText, MEASURE), 0, 'CR-0038: no hybrid fund in the deck\'s matrix, no sentence on how one is measured');
    const pairs = p.sh.rows.filter((x) => p.at(x, H.row) === 'Pair');
    assert.equal(pairs.length, 3);
    for (const x of pairs) assert.equal(count(String(p.at(x, H.note)), MEASURE), 1);
    assert.ok(!p.sh.rows.some((x) => p.at(x, H.fundA) === 'Hybrid funds'));
  });

  test('fewer than two funds ticked: the sentence still prints on the screen, no list, no slide', async () => {
    for (const sel of [[0], [1], []]) {
      const vm = vmOf(withHybrid, sel);
      assert.equal(vm.measureNote, MEASURE);
      assert.equal(vm.hybridNote, null);
    }
    assert.equal(vmOf(withHybrid, [0, 1]).hybridNote, `This applies to: 2. ${HOTEL}.`);
  });

  test('CR-0076: a book that also holds an arbitrage fund: the same matrix, pairs and list; in each place one sentence says it is left out; no such word in the other books', async () => {
    const a = await everyPlace(withArbitrage), h = await everyPlace(withHybrid);
    /* the overlap is that of the book without the fund, figure for figure */
    assert.deepEqual(a.vm.matrix.cells.map((x) => x.map((c) => c.text)), h.vm.matrix.cells.map((x) => x.map((c) => c.text)));
    assert.deepEqual(a.vm.pairs.map((x) => [x.labelA, x.labelB, x.figure.display.text]), h.vm.pairs.map((x) => [x.labelA, x.labelB, x.figure.display.text]));
    assert.equal(a.vm.hybridNote, h.vm.hybridNote);
    assert.deepEqual(a.vm.notCovered, []);
    /* the screen, the slide and the sheet: once, and never "no company list" or "no data" of the fund */
    assert.equal(a.vm.arbitrageNote, OVERLAP_ARBITRAGE_NOTE);
    assert.equal(count(a.slideText, OVERLAP_ARBITRAGE_NOTE), 1);
    assert.ok(!a.slideText.includes(INDIA) && !a.slideText.includes('no company list'), a.slideText);
    const rows = a.sh.rows.filter((x) => a.at(x, H.fundA) === INDIA);
    assert.deepEqual(rows.map((x) => [a.at(x, H.row), a.at(x, H.pct), a.at(x, H.cr), a.at(x, H.note)]), [['Left out', null, 1, `${OVERLAP_ARBITRAGE_NOTE} Not in the pairs, and not at 0% overlap.`]]);
    assert.equal(a.sh.rows.filter((x) => a.at(x, H.row) === 'Not covered').length, 0);
    assert.equal(a.cells.filter((t) => t.includes(OVERLAP_ARBITRAGE_NOTE)).length, 1);
    /* a book without one says nothing of them, in no place */
    for (const p of [h, await everyPlace(without)]) {
      assert.equal('arbitrageNote' in p.vm, false);
      for (const t of [p.slideText, ...p.cells, p.vm.measureNote, ...p.vm.notes.map((n) => n.text)]) assert.doesNotMatch(t, /arbitrage/i);
    }
    for (const t of [...a.cells, a.slideText]) assert.ok(!dash(t), t);
  });

  test('the two older sentences print nowhere: screen strings, slide shapes and notes, slide XML, sheet cells (both books)', async () => {
    for (const r of [withHybrid, without]) {
      const p = await everyPlace(r);
      const xml = (await readSlideXml(p.bytes)).join(' ');
      const all = [p.vm.measureNote, p.vm.hybridNote ?? '', ...p.vm.notes.map((n) => n.text), p.slideText, xml, ...p.cells];
      for (const t of all) for (const old of OLD) assert.ok(!t.includes(old), `${old} in ${t.slice(0, 120)}`);
      assert.equal(xml.includes('no overlap'), r === withHybrid, 'the sentence is in the slide XML where a hybrid fund is');
    }
  });
});
