// covers: E-09 E-39 U-06 U-11 W81
// W-95: an uploaded PMS/AIF statement whose date box is left empty takes its date from the base file (the owner's rulings:
// 8 Dec 2026, "If the analyst has not filled any date, the portal should automatically choose the date from the base file
// template which will be the valuation date"; 10 Dec 2026, "Latest Valuation Date (Recommended)"). The day in use is the
// typed day; else the LATEST readable "Valuation Date" of the base file, marked "(valuation date in the base file)"; else the
// review's as-on date, marked "(review as-on date)"; else none ("date not stated"). Through the real reader, the real store
// and a wiring composed as ui/wiring.ts composes it; synthetic books built here (invented names and dates).
// Known answers by hand (days from 1 Jan 1970; Excel serial = day + 25569; engine/dates.ts, no time zone involved, so the
// literals hold in Asia/Kolkata and UTC):
//   30 Sep 2026 = 20726 (node-wiring AS_ON_30_SEP_2026); 31 Aug 2026 = 20726 - 30 = 20696, serial 46265;
//   15 Jul 2026 = 20696 - 47 = 20649; 30 Jun 2026 = 20634; 15 Oct 2026 = 20726 + 15 = 20741, serial 46310;
//   31 Oct 2026 = 20757; 15 Nov 2026 = 20772, serial 46341.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, Store } from '../../app/src/ui/store.ts';
import type { ClientSheetJS } from '../../app/src/ingest/client-workbook.ts';
import type { NodeWiring } from '../helpers/node-wiring.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import { createStore, statementDateFallbackOf, statementDateOf, clientUploadsOf } from '../../app/src/ui/store.ts';
import { AS_ON_30_SEP_2026, FILE_BLOCK_TEXT, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { bookRow, committedLookthroughSources } from '../helpers/lookthrough.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory, type Slide } from '../helpers/slide-inventory.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { SOA_HEADER, alphaRows } from '../fixtures/make-client-uploads.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { readWorkbook } from '../../app/src/ingest/workbook.ts';
import { parseBaseFile } from '../../app/src/ingest/base-file.ts';
import { loadSoaLookthrough } from '../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds } from '../../app/src/ingest/bonds.ts';
import {
  UPLOAD_DATE_AS_ON_METHOD, UPLOAD_DATE_MISSING_TEXT, UPLOAD_DATE_TYPED_METHOD, UPLOAD_DATE_VALUATION_METHOD, uploadDateFromOf, uploadDateOf, withClientUploads,
} from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { lookthroughSourcesFrom, ratingMapForLookthrough } from '../../app/src/data/lookthrough-sources.ts';
import { AMC_CAP_PCT } from '../../app/src/engine/aggregate/amc.ts';
import {
  SOA_DATE_BOX_EMPTY, SOA_DATE_NOT_A_DATE, SOA_DATE_TEXT, SOA_DATE_TOO_EARLY, clientUploadSlotView, readSoaDate, sameNameAsEmbedded, soaDateAsOnText, soaDateBoxHelp,
  soaDateTypedText, soaDateValuationText,
} from '../../app/src/views/client-upload-report.ts';
import {
  equityVM, LT_DATES_TEXT_TYPED, LT_DATES_TEXT_UPLOAD, LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT, LT_UPLOAD_DATES_TEXT_AS_ON, LT_UPLOAD_DATES_TEXT_SOME,
  LT_UPLOAD_DATES_TEXT_TYPED, LT_UPLOAD_DATES_TEXT_VALUATION, LT_UPLOAD_DATES_TEXT_DECK_OF, uploadDatesText, uploadMarkOf, uploadMarkSource,
} from '../../app/src/views/lookthrough.ts';
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { LT_SHEET_HEADERS } from '../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { OVERLAP_HEADERS } from '../../app/src/exports/xlsx/sheets/overlap.ts';

type X = { read(b: Uint8Array, o: Record<string, unknown>): { SheetNames: string[]; Sheets: Record<string, Record<string, unknown>> }; utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
const XL = loadSheetJS() as unknown as X;
function xlsxOf(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = XL.utils['book_new']!();
  for (const [n, rows] of Object.entries(sheets)) XL.utils['book_append_sheet']!(wb, XL.utils['aoa_to_sheet']!(rows), n);
  return new Uint8Array(XL.write(wb, { type: 'array', bookType: 'xlsx' }));
}

/** The client-upload hooks as ui/wiring.ts composes them: the day in use and its source passed to the engine (uploadDateOf). */
function uploadWiring(): NodeWiring {
  const w = nodeWiring();
  const xlsx = loadSheetJS() as unknown as ClientSheetJS;
  return {
    ...w,
    loadSoa: (b, f) => loadSoaLookthrough(b, f, xlsx),
    loadBonds: (b, f) => loadBonds(b, f, xlsx),
    clientUploadsMerge: (u) => {
      const embedded = lookthroughSourcesFrom({}, FILE_BLOCK_TEXT)!;
      const { sources: _s, ...meta } = withClientUploads(embedded, u.soa, u.bonds, uploadDateOf(u));
      return { ...meta, sameName: sameNameAsEmbedded(meta.added, embedded) };
    },
    lookthrough: (review, overrides, uploads) => {
      if (!uploads) return w.lookthrough!(review, overrides);
      const sources = withClientUploads(lookthroughSourcesFrom(overrides, FILE_BLOCK_TEXT)!, uploads.soa, uploads.bonds, uploadDateOf(uploads)).sources;
      const ctx = buildLookthroughContext(sources, committedMatchContext(overrides));
      return lookthroughForReview(review, ctx, { ratingMap: ratingMapForLookthrough(FILE_BLOCK_TEXT), amcCapPct: AMC_CAP_PCT });
    },
  };
}

const CR = 1e7;
const EQ = committedLookthroughSources().EQUITY_ANALYTICS as Record<string, { pcls?: string }>;
const keysOf = Object.keys(EQ).sort();
const AIF_NAME = keysOf.find((k) => EQ[k]!.pcls === 'AIF')!;
const MF_NAME = keysOf.find((k) => EQ[k]!.pcls === undefined && /Large Cap Fund-Reg\(G\)/.test(k))!;
const PMS_NAME = 'Alpha';
const ROWS = [
  bookRow({ name: PMS_NAME, asset: 'Equity', product: 'PMS', mv: CR, folio: 'P1', client: 'Sample Client A', dist: 'Centricity' }),
  bookRow({ name: AIF_NAME, asset: 'Equity', product: 'AIF', mv: 2 * CR, folio: 'A1', client: 'Sample Client B', dist: 'Other Distributor' }),
  bookRow({ name: MF_NAME, asset: 'Equity', product: 'Mutual Funds', mv: 3 * CR, folio: 'M1', client: 'Sample Client B', dist: 'Other Distributor' }),
] as BookRow[];
/** The W-3 book; with `valuation`, a "Valuation Date" column after the last one, a cell per holding row (a number is an Excel
 * serial, a string is typed text, null a blank cell). */
function book(valuation?: ReadonlyArray<number | string | null>): Uint8Array {
  const bytes = bookBytes(loadSheetJS(), ROWS);
  if (!valuation) return bytes;
  const wb = XL.read(bytes, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]!]!;
  const range = XL.utils['decode_range']!(ws['!ref']) as { e: { c: number } };
  const col = range.e.c + 1;
  (XL.utils['sheet_add_aoa'] as (ws: unknown, aoa: unknown[][], o: { origin: unknown }) => void)(ws, [['Valuation Date'], ...valuation.map((v) => [v])], { origin: { r: 0, c: col } });
  return new Uint8Array(XL.write(wb, { type: 'array', bookType: 'xlsx' }));
}
const serial = (y: number, m: number, d: number): number => ymdToDay(y, m, d)! + 25569;
const STATEMENT = (): Uint8Array => xlsxOf({ Statement: [SOA_HEADER, ...alphaRows(PMS_NAME)] });

function reviewed(bytes: Uint8Array, asOn: number | null = AS_ON_30_SEP_2026, w: NodeWiring = uploadWiring()) {
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes });
  if (asOn !== null) store.dispatch({ type: 'as-on', day: asOn });
  store.dispatch({ type: 'accept' });
  return { w, store };
}
const pick = (store: Store): void => store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
const typeDate = (store: Store, text: string): void => { const r = readSoaDate(text); store.dispatch({ type: 'client-upload-date', day: r.day, refused: r.refused }); };

type ScopeLt = NonNullable<AppState['lookthrough']['result']>['scopes'][number];
const scopeOf = (s: AppState, f: (x: ScopeLt) => boolean): ScopeLt => s.lookthrough.result!.scopes.find(f)!;
const family = (s: AppState) => scopeOf(s, (x) => x.basis.key === 'family');
const clientA = (s: AppState) => scopeOf(s, (x) => x.basis.scope.kind === 'client' && JSON.stringify(x.basis).includes('Sample Client A'));
const opts = (s: AppState) => ({ unit: s.review!.displayUnit, holdingLabel: (id: string) => s.review!.holdings.find((h) => h.id === id)?.instrumentName ?? 'Holding without a name' });
const eq = (s: AppState, sc: ScopeLt) => equityVM(sc, opts(s) as never);
const markOf = (s: AppState): string | undefined => eq(s, clientA(s)).contributors[0]!.uploadMark;
/** The slot as client-upload-slot.tsx builds it (W-95: with the date an empty box takes). */
const slot = (s: AppState) => clientUploadSlotView('soa', s.clientUploads.soa, {
  baseAccepted: s.review !== null, merge: s.clientUploads.merge, lookthrough: s.lookthrough.result, lookthroughError: s.lookthrough.error,
  holdings: s.review?.holdings ?? [], soaDate: s.clientUploads.soaDate, soaDateRefused: s.clientUploads.soaDateRefused ?? null,
  soaDateFallback: statementDateFallbackOf(s),
});
const dateLine = (s: AppState): string => slot(s).notes.find((n) => n.id === 'date')!.lines[0]!;
const overlapAsOn = (s: AppState): string => {
  const o = family(s).overlap;
  return buildOverlapVM({ result: o, selection: selectOverlap(o, { selected: o.funds.map((f) => f.index), thresholdPct: 0 }), holdings: s.review!.holdings, unit: s.review!.displayUnit }).asOn;
};
const OTHERS = 'the hybrid and debt analytics and the stock reference record no date';
const VAL = (shown: string): string => `uploaded statement, ${shown} (valuation date in the base file)`;
const ASON = (shown: string): string => `uploaded statement, ${shown} (review as-on date)`;

describe('W-95 the reader: "Valuation Date" read only for its latest readable date', () => {
  const read = (bytes: Uint8Array) => parseBaseFile(readWorkbook(loadSheetJS() as never, bytes), { sourceId: 'src-w95' as never, now: () => '2026-12-10T00:00:00.000Z' });
  test('several dates (text and serial): the latest wins; the column is listed as read', () => {
    const imp = read(book(['30-06-2026', serial(2026, 8, 31), '15-07-2026']));
    assert.deepEqual(imp.latestValuationDate, { day: ymdToDay(2026, 8, 31), header: 'Valuation Date', rows: 3 });
    assert.equal(ymdToDay(2026, 8, 31), 20696);
    assert.ok(imp.columns.some((c) => c.field === 'vdate' && c.header === 'Valuation Date'));
  });
  test('an unreadable cell is no date, never guessed, and no result: one unreadable and one readable give the readable', () => {
    const imp = read(book(['abc', '15-07-2026', '31-02-2026']));
    assert.deepEqual(imp.latestValuationDate, { day: ymdToDay(2026, 7, 15), header: 'Valuation Date', rows: 1 });
    const none = read(book(['abc', null, 'n/a']));
    assert.equal(none.latestValuationDate, undefined, 'no readable date: none');
    assert.equal(read(book()).latestValuationDate, undefined, 'no column: none');
  });
  test('nothing else of the import changes: holdings, results, questions, skipped rows, counts and audit counts as without the column', () => {
    const plain = read(book());
    for (const cells of [['30-06-2026', serial(2026, 8, 31), '15-07-2026'], ['abc', '15-07-2026', '31-02-2026']] as const) {
      const withCol = read(book(cells));
      assert.deepEqual(withCol.holdings, plain.holdings);
      assert.deepEqual(withCol.issues, plain.issues, 'no result for an unreadable Valuation Date');
      assert.deepEqual([withCol.questions, withCol.skipped, withCol.counts, withCol.moneyFindings, withCol.clients, withCol.ownership], [plain.questions, plain.skipped, plain.counts, plain.moneyFindings, plain.clients, plain.ownership]);
      assert.deepEqual(withCol.audit.map((a) => a.detail), plain.audit.map((a) => a.detail));
      assert.deepEqual(withCol.columns.filter((c) => c.field !== 'vdate').map((c) => [c.field, c.header]), plain.columns.map((c) => [c.field, c.header]));
    }
  });
});

describe('W-95 the store: the day in use, its source and its mark', () => {
  test('typed date: printed as today (no suffix), whatever the base file gives', () => {
    const { store } = reviewed(book(['30-06-2026', serial(2026, 8, 31), '15-07-2026']));
    pick(store);
    typeDate(store, '2026-11-15');
    const s = store.get();
    assert.equal(markOf(s), 'uploaded statement, 15 Nov 2026', 'the typed date wins over the Valuation Dates');
    assert.deepEqual(statementDateOf(s), { day: 20772, from: 'typed' });
    assert.deepEqual(s.clientUploads.merge!.asOn, { kind: 'value', v: 20772, unit: 'date', prov: { sources: [], method: UPLOAD_DATE_TYPED_METHOD } });
    assert.deepEqual(clientUploadsOf(s.clientUploads, statementDateFallbackOf(s))!.soaDate, 20772);
    assert.equal(dateLine(s), soaDateTypedText(20772));
    assert.equal(eq(s, clientA(s)).uploadNote, LT_UPLOAD_DATES_TEXT_TYPED);
    assert.equal(eq(s, clientA(s)).datesNote, LT_DATES_TEXT_TYPED);
    assert.equal(slot(s).dateBox!.help, soaDateBoxHelp('valuation'));
  });
  test('no typed date and several Valuation Dates: the latest, 31 Aug 2026, marked "(valuation date in the base file)"; every sentence true', () => {
    const { store } = reviewed(book(['30-06-2026', serial(2026, 8, 31), '15-07-2026']));
    pick(store);
    const s = store.get();
    const mark = VAL('31 Aug 2026');
    assert.equal(markOf(s), mark);
    assert.deepEqual(statementDateOf(s), { day: 20696, from: 'valuation' });
    assert.deepEqual(s.clientUploads.merge!.asOn, { kind: 'value', v: 20696, unit: 'date', prov: { sources: [], method: UPLOAD_DATE_VALUATION_METHOD } });
    const h = s.lookthrough.result!.holdings.find((x) => x.provider === 'soa-upload')!;
    assert.deepEqual([h.asOn.kind === 'value' && h.asOn.v, uploadDateFromOf(h.asOn)], [20696, 'valuation'], 'the holding\'s date and its source, from the engine');
    const a = eq(s, clientA(s));
    assert.equal(a.uploadNote, LT_UPLOAD_DATES_TEXT_VALUATION);
    assert.equal(a.datesNote, LT_DATES_TEXT_UPLOAD);
    assert.equal(a.asOn, `No holding here is read from the equity analytics; the uploaded client statement as on 31 Aug 2026, the latest Valuation Date in the base file; ${OTHERS}`);
    assert.equal(dateLine(s), soaDateValuationText(20696));
    assert.equal(dateLine(s), `Date: 31 Aug 2026, the latest Valuation Date in the base file (none typed; the file states none). Section 4 marks a holding that uses one "${mark}" where its date is shown.`);
    assert.equal(slot(s).dateBox!.help.includes(SOA_DATE_BOX_EMPTY.valuation), true);
    const fund = family(s).overlap.funds.find((f) => f.provider === 'soa-upload')!;
    assert.equal(overlapAsOn(s), `Company lists as on 30 Nov 2026; the company list of 1 fund is read from an uploaded statement, with the latest Valuation Date in the base file: ${fund.index + 1}. ${PMS_NAME} (${mark}).`);
  });
  test('one unreadable and one readable Valuation Date: the readable one', () => {
    const { store } = reviewed(book(['abc', '15-07-2026', null]));
    pick(store);
    assert.equal(markOf(store.get()), VAL('15 Jul 2026'));
  });
  test('no Valuation Date and an as-on date: the review\'s as-on date, marked "(review as-on date)"', () => {
    const { store } = reviewed(book());
    pick(store);
    const s = store.get();
    assert.equal(markOf(s), ASON('30 Sep 2026'));
    assert.deepEqual(s.clientUploads.merge!.asOn, { kind: 'value', v: AS_ON_30_SEP_2026, unit: 'date', prov: { sources: [], method: UPLOAD_DATE_AS_ON_METHOD } });
    assert.equal(eq(s, clientA(s)).uploadNote, LT_UPLOAD_DATES_TEXT_AS_ON);
    assert.equal(eq(s, clientA(s)).datesNote, LT_DATES_TEXT_UPLOAD);
    assert.equal(eq(s, clientA(s)).asOn, `No holding here is read from the equity analytics; the uploaded client statement as on 30 Sep 2026, the review's as-on date; ${OTHERS}`);
    assert.equal(dateLine(s), soaDateAsOnText(AS_ON_30_SEP_2026));
    assert.equal(slot(s).dateBox!.help, soaDateBoxHelp('as-on'));
  });
  test('a Valuation Date later than the as-on date is used with no comment ("Accept silently", 7 Dec 2026)', () => {
    const { store } = reviewed(book(['15-10-2026', null, null]));
    pick(store);
    const s = store.get();
    assert.equal(markOf(s), VAL('15 Oct 2026'));
    const all = JSON.stringify([eq(s, family(s)), eq(s, clientA(s)), slot(s), overlapAsOn(s)]);
    assert.ok(!/later than|after the (review's )?as-on/i.test(all), 'no comment on the later date');
  });
  test('nothing at all: no typed date, no Valuation Date and no as-on date keep "date not stated" (engine and views)', () => {
    const embedded = lookthroughSourcesFrom({}, FILE_BLOCK_TEXT)!;
    const statement = loadSoaLookthrough(STATEMENT(), 's.xlsx', loadSheetJS() as unknown as ClientSheetJS);
    assert.ok(!('refused' in statement));
    const m = withClientUploads(embedded, statement as never, null, null);
    assert.deepEqual([m.asOn.kind, m.asOn.kind === 'missing' ? m.asOn.reason : ''], ['missing', UPLOAD_DATE_MISSING_TEXT]);
    assert.equal(uploadMarkOf('soa-upload', m.asOn), LT_UPLOAD_CELL_NO_DATE);
    assert.equal(uploadDatesText([LT_UPLOAD_CELL_NO_DATE]), LT_UPLOAD_DATES_TEXT);
    // through the store: no as-on date gives no review, so no statement can be read; the slot's fall-back is none
    const { store } = reviewed(book(), null);
    assert.equal(statementDateFallbackOf(store.get()), null);
    const vm = clientUploadSlotView('soa', { fileName: 's.xlsx', size: 1, loaded: statement as never, error: null }, { baseAccepted: true, merge: m, lookthrough: null, lookthroughError: null, holdings: [], soaDate: null, soaDateFallback: null });
    assert.equal(vm.notes.find((n) => n.id === 'date')!.lines[0], SOA_DATE_TEXT);
    assert.equal(vm.dateBox!.help, soaDateBoxHelp(null));
    assert.ok(vm.dateBox!.help.includes(SOA_DATE_BOX_EMPTY.none));
  });
  test('the sentences, true in every state and every mix (ticket check amendment 4)', () => {
    const T = 'uploaded statement, 15 Nov 2026';
    assert.deepEqual([T, VAL('31 Aug 2026'), ASON('30 Sep 2026'), LT_UPLOAD_CELL_NO_DATE].map(uploadMarkSource), ['typed', 'valuation', 'as-on', null]);
    assert.equal(uploadDatesText([VAL('31 Aug 2026')]), LT_UPLOAD_DATES_TEXT_VALUATION);
    assert.equal(uploadDatesText([ASON('30 Sep 2026')]), LT_UPLOAD_DATES_TEXT_AS_ON);
    for (const mix of [[T, VAL('31 Aug 2026')], [VAL('31 Aug 2026'), LT_UPLOAD_CELL_NO_DATE], [T, ASON('30 Sep 2026')], [T, LT_UPLOAD_CELL_NO_DATE]]) assert.equal(uploadDatesText(mix), LT_UPLOAD_DATES_TEXT_SOME);
    for (const t of [LT_UPLOAD_DATES_TEXT, LT_UPLOAD_DATES_TEXT_SOME, SOA_DATE_TEXT, SOA_DATE_NOT_A_DATE, SOA_DATE_TOO_EARLY, soaDateBoxHelp(null), soaDateBoxHelp('valuation'), soaDateBoxHelp('as-on')]) {
      assert.ok(!t.includes('no other date stands in') && !t.includes('"date not stated" stays'), t);
      assert.ok(![0x2013, 0x2014].some((c) => t.includes(String.fromCharCode(c))), 'no en or em dash');
    }
    assert.ok(LT_UPLOAD_DATES_TEXT_SOME.includes('(valuation date in the base file)') && LT_UPLOAD_DATES_TEXT_SOME.includes('(review as-on date)'));
  });
});

describe('W-95 the day in use moves with its inputs (ticket check amendment 3)', () => {
  test('box empty, no Valuation Date: a new as-on date moves the mark, the merge the slot prints and the serial; typed: no move', () => {
    const { store } = reviewed(book());
    pick(store);
    const s0 = store.get();
    assert.equal(markOf(s0), ASON('30 Sep 2026'));
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 10, 31)! });
    const s1 = store.get();
    assert.equal(markOf(s1), ASON('31 Oct 2026'), 'the look-through memo keyed on the day in use');
    assert.equal(s1.clientUploads.merge!.asOn.kind === 'value' && s1.clientUploads.merge!.asOn.v, 20757, 'the merge follows');
    assert.equal(dateLine(s1), soaDateAsOnText(20757));
    assert.ok(s1.clientUploads.serial > s0.clientUploads.serial, 'the serial that stales exports moves');
    typeDate(store, '2026-11-15');
    const s2 = store.get();
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    assert.equal(markOf(store.get()), 'uploaded statement, 15 Nov 2026', 'typed: the as-on date does not move it');
    assert.equal(store.get().clientUploads.serial, s2.clientUploads.serial, 'typed: the uploads in use did not move');
  });
  test('with a Valuation Date the as-on date does not move it; the base file replaced by one with other dates moves it', () => {
    const { store } = reviewed(book(['30-06-2026', serial(2026, 8, 31), '15-07-2026']));
    pick(store);
    assert.equal(markOf(store.get()), VAL('31 Aug 2026'));
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 10, 31)! });
    assert.equal(markOf(store.get()), VAL('31 Aug 2026'));
    // a new base file is a new family: the statement goes (KI-001) and is picked again for the new review
    store.dispatch({ type: 'file-picked', fileName: 'other.xlsx', bytes: book([serial(2026, 10, 15), '30-06-2026', null]) });
    assert.equal(store.get().clientUploads.soa, null, 'the statement went with the old base file');
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    pick(store);
    const s = store.get();
    assert.equal(markOf(s), VAL('15 Oct 2026'), 'the day in use is the new file\'s latest Valuation Date');
    assert.deepEqual(statementDateOf(s), { day: 20741, from: 'valuation' });
    assert.equal(s.clientUploads.merge!.asOn.kind === 'value' && s.clientUploads.merge!.asOn.v, 20741);
  });
});

describe('W-95 the workbook and the decks print the same words', () => {
  const inv = async (bytes: Uint8Array): Promise<Slide[]> => (await slideInventory(bytes, loadPptxGenJS().JSZip)).slides;
  const slideText = (sl: Slide): string => [...sl.shapes.map((o) => o.text), ...sl.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), sl.notes].join('\n');
  for (const [name, cells, shown, mark, sentence, day] of [
    ['the base file\'s latest Valuation Date', ['30-06-2026', serial(2026, 8, 31), '15-07-2026'], '31 Aug 2026', VAL('31 Aug 2026'), LT_UPLOAD_DATES_TEXT_VALUATION, 20696],
    ['the review\'s as-on date', undefined, '30 Sep 2026', ASON('30 Sep 2026'), LT_UPLOAD_DATES_TEXT_AS_ON, AS_ON_30_SEP_2026],
  ] as const) {
    test(`${name}: Equity Analytics As On and Note, the Overlap notes, C-07, C-15 and C-17 of a deck`, async () => {
      const { w, store } = reviewed(book(cells as never));
      pick(store);
      acknowledgeAllCatalogue(store);
      await store.exportWorkbook();
      const wb = readXlsx(w.last.xlsx!.bytes);
      const ea = sheetTable(sheetByName(wb, 'Equity Analytics'));
      const c = (rows: unknown[][], h: string) => rows[0]!.indexOf(h);
      const H = LT_SHEET_HEADERS;
      const alpha = ea.find((r) => r[c(ea, H.block)] === 'Holding included' && r[c(ea, H.name)] === PMS_NAME)!;
      assert.equal(alpha[c(ea, H.asOn)], day + 25569);
      assert.equal(alpha[c(ea, H.note)], mark);
      const esc = (t: string): string => JSON.stringify(t).slice(1, -1);
      const all = wb.sheets.map((sh) => JSON.stringify(sheetTable(sheetByName(wb, sh.name)))).join('\n');
      assert.ok(all.includes(esc(sentence)), 'the dates sentence is in the workbook');
      assert.ok(!all.includes('date not stated') && !all.includes(esc(LT_UPLOAD_DATES_TEXT)), 'no undated sentence');
      const ov = sheetTable(sheetByName(wb, 'Overlap'));
      const O = OVERLAP_HEADERS;
      const fund = ov.find((r) => r[c(ov, O.row)] === 'Fund' && r[c(ov, O.fundA)] === PMS_NAME)!;
      assert.ok(String(fund[c(ov, O.note)]).endsWith(`Source: ${mark}.`), String(fund[c(ov, O.note)]));
      assert.equal(fund[c(ov, O.asOn)], day + 25569);
      store.dispatch({ type: 'scope-picked', key: clientA(store.get()).basis.key });
      acknowledgeAllCatalogue(store);
      assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
      const slides = await inv(w.last.pptx!.bytes);
      const of = (id: string) => slides.filter((sl) => sl.shapes.some((o) => o.name.startsWith(`${id} `)));
      // W-115d1a re-pin (D148 (6), D151; ticket item A6): a slide prints the deck form of the dates sentence; the workbook keeps section 4's
      const c15 = of('C-15');
      // CR-0038: C-15 and C-17 count the uploaded statements with their date; the fund's name and the word for the date stay on
      // screen, in the workbook and on C-07.
      assert.ok(c15.length === 1 && c15.every((sl) => slideText(sl).includes(`1 holding is read from an uploaded statement (${shown}).`) && !slideText(sl).includes('gives no date')), slideText(c15[0]!));
      const c07 = of('C-07');
      assert.ok(c07.length > 0 && c07.every((sl) => slideText(sl).includes(`1 holding is read from an uploaded statement (${shown}).`)), `C-07 counts it too (CR-0041): ${slideText(c07[0]!)}`);
      const c17 = of('C-17');
      assert.ok(c17.every((sl) => slideText(sl).includes(`1 fund is read from an uploaded statement (${shown}).`)), 'C-17: the fund counted with its date');
      const text = slides.map(slideText).join('\n');
      assert.ok(!text.includes('date not stated') && !text.includes(LT_UPLOAD_DATES_TEXT), 'no undated sentence in the deck');
    });
  }
});
