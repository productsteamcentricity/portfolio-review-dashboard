// covers: E-09 E-39 U-11 U-12 W81
// W-81: the analyst types the date of the uploaded client statement (the owner's ruling of 7 Dec 2026, "Analyst types the
// date"): a date box in the statement slot of section 1; the date is printed beside the figures read from the statement on
// screen, in the workbook and in the decks, and every sentence about which data carries a date stays true. Through the real
// store and a wiring composed as ui/wiring.ts composes it, WITH the typed date (W-95: the copies in w-03, w-08 and the
// integration test now pass the day in use too, as ui/wiring.ts does). Synthetic files built here (the W-3 book: Client A holds the PMS "Alpha", Client B an AIF and a fund).
// Known answers by hand: 15 Nov 2026 is day 20772 (days from 1 Jan 1970: 56 years with 14 leap days = 20454, plus the 318
// days of 2026 before 15 Nov = 20772); formatDay gives "15 Nov 2026"; its Excel serial is 20772 + 25569 = 46341. No time zone
// is involved (engine/dates.ts), so the literals are the same in Asia/Kolkata and UTC (this file runs in each zone).
// W-95 (the owner's rulings of 8 and 10 Dec 2026): the W-3 book has no Valuation Date column, so an EMPTY box now takes the
// review's as-on date, 30 Sep 2026 (day 20726), marked "(review as-on date)"; the pins of the empty box moved to it (the rest
// of W-95 is tests/workflows/w-95-upload-date-default.test.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AppState, Store } from '../../app/src/ui/store.ts';
import type { ClientSheetJS } from '../../app/src/ingest/client-workbook.ts';
import type { NodeWiring } from '../helpers/node-wiring.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import { createStore, statementDateFallbackOf } from '../../app/src/ui/store.ts';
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
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { SOA_HEADER, alphaRows, bondsFile } from '../fixtures/make-client-uploads.ts';
import { formatDay, ymdToDay } from '../../app/src/engine/dates.ts';
import { loadSoaLookthrough } from '../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds } from '../../app/src/ingest/bonds.ts';
import { UPLOAD_DATE_AS_ON_METHOD, UPLOAD_DATE_TYPED_METHOD, uploadDateOf, withClientUploads } from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { lookthroughSourcesFrom, ratingMapForLookthrough } from '../../app/src/data/lookthrough-sources.ts';
import { AMC_CAP_PCT } from '../../app/src/engine/aggregate/amc.ts';
import {
  SOA_DATE_BOX_HELP, SOA_DATE_BOX_LABEL, SOA_DATE_BOX_NO_FILE, SOA_DATE_NOT_A_DATE, SOA_DATE_TEXT, SOA_DATE_TOO_EARLY, clientUploadSlotView, readSoaDate, sameNameAsEmbedded,
  soaDateAsOnText, soaDateBoxHelp, soaDateFromText, soaDateTypedText,
} from '../../app/src/views/client-upload-report.ts';
import {
  allocationVM, equityVM, LT_DATES_TEXT_TYPED, LT_DATES_TEXT_UPLOAD, LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT, LT_UPLOAD_DATES_TEXT_SOME, LT_UPLOAD_DATES_TEXT_TYPED, LT_UPLOAD_DATES_TEXT_TYPED_DECK, LT_UPLOAD_DATES_TEXT_DECK, uploadDatesText,
} from '../../app/src/views/lookthrough.ts';
// W-115d1a re-pin (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; ticket item A6): the
// slides print the deck form of the dates sentence (LT_UPLOAD_DATES_TEXT_*_DECK, no pointer to the screen's section); sheets keep it.
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { LT_SHEET_HEADERS } from '../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { OVERLAP_HEADERS } from '../../app/src/exports/xlsx/sheets/overlap.ts';
import { uploadDetail, uploadLevels, uploadNotes } from '../../app/src/exports/upload-marks.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const { EquityLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-equity.tsx')) as { EquityLookthrough: (p: unknown) => unknown };
const { LT_DATES_TEXT } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-equity.tsx')) as { LT_DATES_TEXT: string };
const { ClientUploadSlotBody } = await loadTsx(path.join(REPO, 'app/src/ui/components/client-upload-slot.tsx')) as { ClientUploadSlotBody: (p: unknown) => unknown };

const DAY = ymdToDay(2026, 11, 15)!;
const SHOWN = '15 Nov 2026';
const MARK = `uploaded statement, ${SHOWN}`;
/** W-95: the empty box's date: the review's as-on date (the W-3 book has no Valuation Date column). */
const AS_ON_MARK = 'uploaded statement, 30 Sep 2026 (review as-on date)';

const X = loadSheetJS() as unknown as { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function xlsxOf(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const [n, rows] of Object.entries(sheets)) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(rows), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}

/** The client-upload hooks as ui/wiring.ts composes them, the typed date passed to the engine in both (W-81). */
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
const BOOK = (): Uint8Array => bookBytes(loadSheetJS(), [
  bookRow({ name: PMS_NAME, asset: 'Equity', product: 'PMS', mv: CR, folio: 'P1', client: 'Sample Client A', dist: 'Centricity' }),
  bookRow({ name: AIF_NAME, asset: 'Equity', product: 'AIF', mv: 2 * CR, folio: 'A1', client: 'Sample Client B', dist: 'Other Distributor' }),
  bookRow({ name: MF_NAME, asset: 'Equity', product: 'Mutual Funds', mv: 3 * CR, folio: 'M1', client: 'Sample Client B', dist: 'Other Distributor' }),
] as BookRow[]);
const STATEMENT = (): Uint8Array => xlsxOf({ Statement: [SOA_HEADER, ...alphaRows(PMS_NAME)] });
const BONDS = (): Uint8Array => xlsxOf({ Bonds: bondsFile() });

function accept(store: Store): void {
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: BOOK() });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' });
}
function reviewed(w: NodeWiring = uploadWiring()) {
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  accept(store);
  assert.ok(store.get().review, 'the review is accepted');
  return { w, store };
}
const pick = (store: Store): void => store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
/** As the box dispatches (client-upload-slot.tsx): the text read by readSoaDate, its day and its reason. */
const typeDate = (store: Store, text: string): void => { const r = readSoaDate(text); store.dispatch({ type: 'client-upload-date', day: r.day, refused: r.refused }); };

type ScopeLt = NonNullable<AppState['lookthrough']['result']>['scopes'][number];
const scopeOf = (s: AppState, f: (x: ScopeLt) => boolean): ScopeLt => s.lookthrough.result!.scopes.find(f)!;
const family = (s: AppState) => scopeOf(s, (x) => x.basis.key === 'family');
const clientA = (s: AppState) => scopeOf(s, (x) => x.basis.scope.kind === 'client' && JSON.stringify(x.basis).includes('Sample Client A'));
const opts = (s: AppState) => ({ unit: s.review!.displayUnit, holdingLabel: (id: string) => s.review!.holdings.find((h) => h.id === id)?.instrumentName ?? 'Holding without a name' });
const eq = (s: AppState, sc: ScopeLt) => equityVM(sc, opts(s) as never);
const section4 = (s: AppState): string => JSON.stringify(s.lookthrough.result!.scopes.map((sc) => eq(s, sc)));
const slot = (s: AppState) => clientUploadSlotView('soa', s.clientUploads.soa, {
  baseAccepted: s.review !== null, merge: s.clientUploads.merge, lookthrough: s.lookthrough.result, lookthroughError: s.lookthrough.error,
  holdings: s.review?.holdings ?? [], soaDate: s.clientUploads.soaDate, soaDateRefused: s.clientUploads.soaDateRefused ?? null,
  soaDateFallback: statementDateFallbackOf(s), // W-95: as client-upload-slot.tsx passes it
});
const dateLine = (s: AppState): string => slot(s).notes.find((n) => n.id === 'date')!.lines[0]!;
const screen = (s: AppState, sc: ScopeLt) => render({ type: EquityLookthrough, props: { vm: eq(s, sc), allocation: allocationVM(sc, opts(s) as never), scopeLabel: 'Family' } });
const OTHERS = 'the hybrid and debt analytics and the stock reference record no date';

describe('W-81 a: the engine carries the typed day', () => {
  test('each added record carries asOnDay 20772; the merge\'s date is that value, its method the typed date; none typed: as before', () => {
    assert.equal(DAY, 20772);
    assert.equal(formatDay(DAY), SHOWN);
    const { store } = reviewed();
    pick(store);
    const undated = store.get().clientUploads.merge!;
    // W-95: none typed and no Valuation Date in the book: the review's as-on date, said as such
    assert.deepEqual(undated.asOn, { kind: 'value', v: AS_ON_30_SEP_2026, unit: 'date', prov: { sources: [], method: UPLOAD_DATE_AS_ON_METHOD } });
    typeDate(store, '2026-11-15');
    const s = store.get();
    assert.equal(s.clientUploads.soaDate, DAY);
    const m = s.clientUploads.merge!;
    assert.deepEqual(m.asOn, { kind: 'value', v: DAY, unit: 'date', prov: { sources: [], method: UPLOAD_DATE_TYPED_METHOD } }, 'the date action recomputes the merge');
    const h = s.lookthrough.result!.holdings.find((x) => x.provider === 'soa-upload')!;
    assert.deepEqual([h.asOn.kind, h.asOn.kind === 'value' ? h.asOn.v : null], ['value', DAY], 'the holding\'s date is the typed day');
  });
});

describe('W-81 b: section 4 prints the date and every dates sentence stays true', () => {
  test('dated: the mark, the dates sentence once, the "Data dates" sentence and the heading; Client A (Alpha only) and the family', () => {
    const { store } = reviewed();
    pick(store);
    const undated = section4(store.get());
    const undatedScreen = screen(store.get(), family(store.get()));
    typeDate(store, '2026-11-15');
    const s = store.get();
    const a = eq(s, clientA(s));
    assert.deepEqual(a.contributors.map((c) => [c.label, c.uploadMark, c.asOnText]), [[PMS_NAME, MARK, SHOWN]]);
    assert.equal(a.uploadNote, LT_UPLOAD_DATES_TEXT_TYPED);
    assert.equal(a.datesNote, LT_DATES_TEXT_TYPED);
    assert.equal(a.asOn, `No holding here is read from the equity analytics; the uploaded client statement as on ${SHOWN}, the date the analyst typed; ${OTHERS}`);
    const fam = eq(s, family(s));
    assert.equal(fam.asOn, `Equity analytics as on 31 Oct 2026; the uploaded client statement as on ${SHOWN}, the date the analyst typed; ${OTHERS}`);
    const r = screen(s, family(s));
    assert.equal(r.byId.get('lt-equity-asof'), fam.asOn);
    assert.equal(r.byId.get('lt-equity-dates'), LT_DATES_TEXT_TYPED);
    assert.equal(r.byId.get('lt-equity-upload-dates'), LT_UPLOAD_DATES_TEXT_TYPED);
    assert.ok(r.text.includes(MARK), 'the cell prints the mark with the date');
    assert.equal(r.text.split(LT_UPLOAD_DATES_TEXT_TYPED).length - 1, 1, 'the dates sentence once');
    assert.ok(!r.text.includes(LT_UPLOAD_DATES_TEXT) && !r.text.includes(LT_DATES_TEXT) && !r.text.includes('date not stated') && !r.text.includes('the only data with a recorded date'));
    // cleared: section 4 is exactly the undated state, sentence for sentence
    typeDate(store, '');
    assert.equal(section4(store.get()), undated);
    const back = screen(store.get(), family(store.get()));
    assert.equal(back.text, undatedScreen.text);
    assert.equal(back.byId.get('lt-equity-dates'), LT_DATES_TEXT_UPLOAD); // W-95: the empty box takes the as-on date
    assert.equal(eq(store.get(), clientA(store.get())).asOn, `No holding here is read from the equity analytics; the uploaded client statement as on 30 Sep 2026, the review's as-on date; ${OTHERS}`);
  });
  test('the overlap screen (owner question 4, left as it is): a dated uploaded fund joins "Company lists as on"; undated it is listed as recording none', () => {
    const { store } = reviewed();
    pick(store);
    const ov = (s: AppState): string => {
      const o = family(s).overlap;
      return buildOverlapVM({ result: o, selection: selectOverlap(o, { selected: o.funds.map((f) => f.index), thresholdPct: 0 }), holdings: s.review!.holdings, unit: s.review!.displayUnit }).asOn;
    };
    const fund = family(store.get()).overlap.funds.find((f) => f.provider === 'soa-upload');
    assert.ok(fund, 'Alpha is a fund of the family\'s overlap');
    const n = fund.index + 1;
    assert.equal(ov(store.get()), `Company lists as on 31 Oct 2026; the company list of 1 fund is read from an uploaded statement, with the review's as-on date: ${n}. ${PMS_NAME} (${AS_ON_MARK}).`, 'W-95: none typed, the as-on date');
    typeDate(store, '2026-11-15');
    const s = store.get();
    assert.equal(ov(s), `Company lists as on 31 Oct 2026; the company list of 1 fund is read from an uploaded statement, with the date the analyst typed: ${n}. ${PMS_NAME} (${MARK}).`);
    // the same sentence, the fund named as slide C-17 names it ("1. Alpha (uploaded statement, 15 Nov 2026)")
    // states one slot does not make today, built from the dated result: several uploaded funds; one dated and one undated;
    // only uploaded funds
    const o = family(s).overlap;
    const other = o.funds.find((f) => f.provider !== 'soa-upload')!;
    const vmOf = (funds: typeof o.funds): string => buildOverlapVM({ result: { ...o, funds }, selection: selectOverlap({ ...o, funds }, { selected: funds.map((f) => f.index), thresholdPct: 0 }), holdings: s.review!.holdings, unit: s.review!.displayUnit }).asOn;
    const label = (f: typeof other): string => s.review!.holdings.find((h) => f.holdingIds.includes(h.id))!.instrumentName;
    const typedAsOn = o.funds.find((f) => f.provider === 'soa-upload')!.asOn;
    assert.equal(typedAsOn.kind, 'value');
    const asUpload = (f: typeof other, dated: boolean) => ({ ...f, provider: 'soa-upload' as const, asOn: dated ? typedAsOn :{ kind: 'missing' as const, status: 'NOT AVAILABLE IN SUPPLIED DATA' as never, reason: 'test' } });
    const both = o.funds.map((f) => (f.index === other.index ? asUpload(f, true) : f));
    const rest = o.funds.filter((f) => f.provider !== 'soa-upload' && f.index !== other.index);
    const listed = [fund, other].sort((a, b) => a.index - b.index).map((f) => `${f.index + 1}. ${f.index === fund.index ? PMS_NAME : label(other)} (${MARK})`).join('; ');
    assert.equal(vmOf(both), `${rest.length > 0 ? 'Company lists as on 31 Oct 2026; the' : 'The'} company lists of 2 funds are read from an uploaded statement, with the date the analyst typed: ${listed}.`);
    const mixed = o.funds.map((f) => (f.index === other.index ? asUpload(f, false) : f));
    assert.equal(vmOf(mixed), `${rest.length > 0 ? 'Company lists as on 31 Oct 2026; the' : 'The'} company list of 1 fund is read from an uploaded statement, with the date the analyst typed: ${n}. ${PMS_NAME} (${MARK}); the company list of 1 fund records no date: ${other.index + 1}. ${label(other)}.`);
    const alone = o.funds.filter((f) => f.provider === 'soa-upload');
    assert.equal(vmOf(alone), `The company list of 1 fund is read from an uploaded statement, with the date the analyst typed: ${n}. ${PMS_NAME} (${MARK}).`);
    // no upload
    const { store: plain } = reviewed();
    assert.equal(ov(plain.get()), 'Company lists as on 31 Oct 2026.');
  });
  test('one helper picks the sentence: none dated, all dated, some dated (a state one slot does not make today)', () => {
    assert.equal(uploadDatesText([]), undefined);
    assert.equal(uploadDatesText([LT_UPLOAD_CELL_NO_DATE]), LT_UPLOAD_DATES_TEXT);
    assert.equal(uploadDatesText([MARK, MARK]), LT_UPLOAD_DATES_TEXT_TYPED);
    assert.equal(uploadDatesText([MARK, LT_UPLOAD_CELL_NO_DATE]), LT_UPLOAD_DATES_TEXT_SOME);
    const items = [{ ids: ['a'], label: 'Alpha', mark: MARK }, { ids: ['b'], label: 'Beta', mark: LT_UPLOAD_CELL_NO_DATE }];
    assert.equal(uploadNotes('sheet', items)[1], LT_UPLOAD_DATES_TEXT_SOME);
    const d = uploadDetail('slide', [items[0]!])!;
    assert.ok(d.full.endsWith(LT_UPLOAD_DATES_TEXT_TYPED_DECK) && d.pointer.endsWith(LT_UPLOAD_DATES_TEXT_TYPED_DECK), d.full);
    assert.deepEqual(uploadLevels([d])[2]!.extraNotes, [LT_UPLOAD_DATES_TEXT_TYPED_DECK], 'the notes form carries the dated sentence');
    assert.deepEqual(uploadLevels([uploadDetail('slide', [items[1]!])!])[2]!.extraNotes, [LT_UPLOAD_DATES_TEXT_DECK], 'undated: as before');
  });
});

describe('W-81 c: the slot: the box and the date line', () => {
  test('the box: disabled before a statement is read, its value the typed day; the date line follows', () => {
    const { store } = reviewed();
    const HELP = soaDateBoxHelp('as-on'); // W-95: the review has an as-on date and the book no Valuation Date
    assert.deepEqual(slot(store.get()).dateBox, { label: SOA_DATE_BOX_LABEL, help: HELP, value: '', disabledReason: SOA_DATE_BOX_NO_FILE, refused: null });
    pick(store);
    assert.deepEqual(slot(store.get()).dateBox, { label: SOA_DATE_BOX_LABEL, help: HELP, value: '', disabledReason: null, refused: null });
    assert.equal(HELP, 'One date for the whole file: every scheme read from it is printed with this date. The date the analyst types is printed beside the figures read from the statement, where a holding uses it, on screen, in the workbook and in the decks. Empty uses the review\'s as-on date, as the base file gives no Valuation Date. A new file in this slot, a refused one or Remove clears it (default awaiting the owner).');
    assert.equal(SOA_DATE_BOX_HELP, 'One date for the whole file: every scheme read from it is printed with this date. The date the analyst types is printed beside the figures read from the statement, where a holding uses it, on screen, in the workbook and in the decks. Empty keeps "date not stated". A new file in this slot, a refused one or Remove clears it (default awaiting the owner).');
    assert.equal(dateLine(store.get()), soaDateAsOnText(AS_ON_30_SEP_2026));
    assert.ok(!SOA_DATE_TEXT.includes('the alternative is'), 'the stale clause is gone');
    typeDate(store, '2026-11-15');
    assert.equal(slot(store.get()).dateBox!.value, '2026-11-15');
    assert.equal(dateLine(store.get()), soaDateTypedText(DAY));
    assert.equal(dateLine(store.get()), `Date: ${SHOWN}, typed by the analyst for this statement (the file states none). Section 4 marks a holding that uses one "${MARK}" where its date is shown.`);
    const out = render(ClientUploadSlotBody({ vm: slot(store.get()), inputKey: '0', inputRef: undefined, onPick: () => {}, onRemove: () => {}, onDate: () => {} }));
    assert.equal(out.byId.get('client-soa-date-help'), HELP);
    assert.ok(out.text.includes(SOA_DATE_BOX_LABEL));
    assert.ok(![0x2013, 0x2014].some((c) => JSON.stringify(slot(store.get())).includes(String.fromCharCode(c))), 'no en or em dash');
    const before = clientUploadSlotView('soa', null, { baseAccepted: false, merge: null, lookthrough: null, lookthroughError: null, holdings: [] });
    assert.match(before.dateBox!.disabledReason!, /^Accept a base file first/, 'before a base file: the slot\'s own reason');
  });
});

describe('W-81 d: the workbook and the decks print the date', () => {
  const inv = async (bytes: Uint8Array): Promise<Slide[]> => (await slideInventory(bytes, loadPptxGenJS().JSZip)).slides;
  const slideText = (sl: Slide): string => [...sl.shapes.map((o) => o.text), ...sl.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), sl.notes].join('\n');
  test('Equity Analytics As On 46341 and Note the mark; the Overlap notes; a deck\'s C-15 line and dated sentence, never "date not stated"', async () => {
    const { w, store } = reviewed();
    pick(store);
    typeDate(store, '2026-11-15');
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const book = readXlsx(w.last.xlsx!.bytes);
    const ea = sheetTable(sheetByName(book, 'Equity Analytics'));
    const c = (rows: unknown[][], h: string) => rows[0]!.indexOf(h);
    const H = LT_SHEET_HEADERS;
    const alpha = ea.find((r) => r[c(ea, H.block)] === 'Holding included' && r[c(ea, H.name)] === PMS_NAME)!;
    assert.equal(alpha[c(ea, H.asOn)], 46341);
    assert.equal(alpha[c(ea, H.note)], MARK);
    const all = book.sheets.map((sh) => JSON.stringify(sheetTable(sheetByName(book, sh.name)))).join('\n');
    const esc = (t: string): string => JSON.stringify(t).slice(1, -1);
    assert.ok(all.includes(esc(LT_UPLOAD_DATES_TEXT_TYPED)), 'the dated sentence is in the workbook');
    assert.ok(!all.includes('date not stated') && !all.includes(esc(LT_UPLOAD_DATES_TEXT)) && !all.includes('the only data with a recorded date'), 'no undated sentence');
    const ov = sheetTable(sheetByName(book, 'Overlap'));
    const O = OVERLAP_HEADERS;
    const fund = ov.find((r) => r[c(ov, O.row)] === 'Fund' && r[c(ov, O.fundA)] === PMS_NAME);
    assert.ok(fund, 'Alpha is a fund of the Overlap sheet');
    assert.ok(String(fund[c(ov, O.note)]).endsWith(`Source: ${MARK}.`), String(fund[c(ov, O.note)]));
    assert.ok(!String(fund[c(ov, O.note)]).includes('Its company list records no date.'), 'the sheet no longer says its list records no date');
    assert.equal(fund[c(ov, O.asOn)], 46341);
    assert.ok(ov.some((r) => r[c(ov, O.row)] === 'Pair' && String(r[c(ov, O.note)]).includes(`: ${MARK}.`)), 'a pair with Alpha: "Fund n: <mark>."');
    // the deck of Client A (Alpha only): C-15 names Alpha with the dated mark and the dated sentence
    store.dispatch({ type: 'scope-picked', key: clientA(store.get()).basis.key });
    acknowledgeAllCatalogue(store);
    assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
    const slides = await inv(w.last.pptx!.bytes);
    const text = slides.map(slideText).join('\n');
    const c15 = slides.filter((sl) => sl.shapes.some((o) => o.name.startsWith('C-15 ')));
    assert.ok(c15.length > 0 && c15.every((sl) => slideText(sl).includes(`${PMS_NAME} (${MARK})`) && slideText(sl).includes(LT_UPLOAD_DATES_TEXT_TYPED_DECK)), 'C-15: the line and the dated sentence');
    assert.ok(c15.every((sl) => slideText(sl).includes(`the uploaded client statement as on ${SHOWN}, the date the analyst typed`)), 'C-15: the heading names the typed date');
    assert.ok(!text.includes('date not stated') && !text.includes(LT_UPLOAD_DATES_TEXT) && !text.includes('the only data with a recorded date'), 'no undated sentence in the deck');
  });
});

describe('W-81 e, f: typed, changed, cleared; texts that are no date', () => {
  test('the marks follow and the serial moves each time; cleared gives the empty box\'s date (W-95: the as-on date); an impossible date and "abc" are the empty state', () => {
    const { store } = reviewed();
    pick(store);
    const mark = (): string | undefined => eq(store.get(), clientA(store.get())).contributors[0]!.uploadMark;
    const serials = [store.get().clientUploads.serial];
    typeDate(store, '2026-11-15');
    serials.push(store.get().clientUploads.serial);
    assert.equal(mark(), MARK);
    typeDate(store, '20-11-2026');
    serials.push(store.get().clientUploads.serial);
    assert.equal(mark(), 'uploaded statement, 20 Nov 2026');
    typeDate(store, '');
    serials.push(store.get().clientUploads.serial);
    assert.equal(mark(), AS_ON_MARK);
    assert.ok(serials.every((x, i) => i === 0 || x > serials[i - 1]!), `the serial moves each time: ${serials.join(', ')}`);
    const same = store.get();
    typeDate(store, '');
    assert.equal(store.get(), same, 'the same empty date: nothing moves');
    assert.equal(soaDateFromText('31-02-2026'), null, 'an impossible date is refused, not rolled');
    assert.equal(soaDateFromText('abc'), null);
    assert.equal(soaDateFromText('2026-11-15'), DAY);
    typeDate(store, '2026-11-15');
    typeDate(store, '31-02-2026');
    assert.equal(store.get().clientUploads.soaDate, null, 'the impossible date is the empty state');
    assert.equal(mark(), AS_ON_MARK);
    typeDate(store, '2026-11-15');
    typeDate(store, 'abc');
    assert.equal(store.get().clientUploads.soaDate, null);
    store.dispatch({ type: 'client-upload-date', day: 20772.5 });
    assert.equal(store.get().clientUploads.soaDate, null, 'a day that is not an integer is no date');
  });
});

describe('W-81b: the box refuses a date before 1900 and a text it cannot read, keeps no date and says why', () => {
  test('readSoaDate: 1 Jan 1900 is the earliest day (default awaiting the owner); a year of five digits is not a date', () => {
    assert.deepEqual(readSoaDate('1900-01-01'), { day: ymdToDay(1900, 1, 1), refused: null });
    assert.equal(ymdToDay(1900, 1, 1)! + 25569, 2, 'its workbook serial is 2 (at least 1)');
    assert.deepEqual(readSoaDate('1899-12-31'), { day: null, refused: SOA_DATE_TOO_EARLY });
    assert.deepEqual(readSoaDate('1850-03-01'), { day: null, refused: SOA_DATE_TOO_EARLY });
    assert.deepEqual(readSoaDate('20261-11-15'), { day: null, refused: SOA_DATE_NOT_A_DATE });
    assert.deepEqual(readSoaDate('abc'), { day: null, refused: SOA_DATE_NOT_A_DATE });
    assert.deepEqual(readSoaDate(''), { day: null, refused: null });
    assert.deepEqual(readSoaDate('2031-03-31'), { day: ymdToDay(2031, 3, 31), refused: null }, 'a date after the as-on date: accepted, the owner\'s ruling "Accept silently"');
    // W-95 (ticket check amendment 4): true whatever an empty box takes
    assert.equal(SOA_DATE_TOO_EARLY, 'Refused: a date before 1 Jan 1900 cannot be written as a date in the workbook (default awaiting the owner), so no date is kept and the box counts as empty.');
    assert.equal(SOA_DATE_NOT_A_DATE, 'Not a date: no date is kept, so the box counts as empty. Type a day, a month and a year of four digits.');
  });
  test('through the store and the box: nothing stored, the empty box\'s date stays (W-95: the as-on date), the hint shows and the box remounts empty', () => {
    const { store } = reviewed();
    pick(store);
    const undated = section4(store.get());
    for (const [text, why] of [['1850-03-01', SOA_DATE_TOO_EARLY], ['20261-11-15', SOA_DATE_NOT_A_DATE]] as const) {
      const key = store.get().clientUploads.soaDateKey ?? 0;
      typeDate(store, text);
      const s = store.get();
      assert.equal(s.clientUploads.soaDate, null, text);
      assert.equal(eq(s, clientA(s)).contributors[0]!.uploadMark, AS_ON_MARK);
      assert.equal(section4(s), undated, `${text}: section 4 as with no date`);
      assert.equal(dateLine(s), soaDateAsOnText(AS_ON_30_SEP_2026));
      assert.equal(slot(s).dateBox!.refused, why);
      assert.equal(slot(s).dateBox!.value, '');
      assert.equal(s.clientUploads.soaDateKey, key + 1, `${text}: the box remounts, so the refused text is not kept in it`);
      const out = render(ClientUploadSlotBody({ vm: slot(s), inputKey: '0', inputRef: undefined, onPick: () => {}, onRemove: () => {}, onDate: () => {}, dateKey: String(s.clientUploads.soaDateKey) }));
      assert.equal(out.byId.get('client-soa-date-refused'), why);
    }
    // a dated statement, then a refused text: the date goes, the merge follows
    typeDate(store, '2026-11-15');
    assert.equal(slot(store.get()).dateBox!.refused, null, 'an accepted date clears the hint');
    typeDate(store, '20261-11-15');
    assert.equal(store.get().clientUploads.soaDate, null);
    assert.equal(store.get().clientUploads.merge!.asOn.kind === 'value' && store.get().clientUploads.merge!.asOn.prov.method, UPLOAD_DATE_AS_ON_METHOD);
    assert.equal(section4(store.get()), undated);
    // the hint goes with an empty box, and with the statement's Remove
    typeDate(store, '');
    assert.equal(slot(store.get()).dateBox!.refused, null);
    typeDate(store, 'abc');
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    assert.equal(store.get().clientUploads.soaDateRefused ?? null, null);
  });
});

describe('W-81 g: the date is family state: every path that ends the statement clears it', () => {
  const dated = (store: Store): void => { pick(store); typeDate(store, '2026-11-15'); assert.equal(store.get().clientUploads.soaDate, DAY); };
  const gone = (s: AppState, why: string): void => {
    assert.equal(s.clientUploads.soaDate, null, why);
    assert.ok(!JSON.stringify(s.lookthrough.result ?? null).includes(String(DAY)) || s.lookthrough.result === null, `${why}: no holding keeps the day`);
  };
  test('ignored with no statement read (no file, before a base file); a bonds file keeps it', () => {
    const { store } = reviewed();
    typeDate(store, '2026-11-15');
    assert.equal(store.get().clientUploads.soaDate, null, 'no statement read: ignored');
    const fresh = createStore({ wiring: uploadWiring(), prefs: memoryPrefs().prefs, logos: [] });
    fresh.dispatch({ type: 'client-upload-date', day: DAY });
    assert.equal(fresh.get().clientUploads.soaDate, null, 'no base file: ignored');
    dated(store);
    store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: 'bonds.xlsx', bytes: BONDS() });
    assert.equal(store.get().clientUploads.soaDate, DAY, 'a bonds file leaves the statement\'s date');
    assert.equal(eq(store.get(), clientA(store.get())).contributors[0]!.uploadMark, MARK);
  });
  test('the statement\'s Remove, a new statement, a refused one (default awaiting the owner)', () => {
    const { store } = reviewed();
    dated(store);
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    gone(store.get(), 'Remove');
    dated(store);
    pick(store);
    gone(store.get(), 'a new statement');
    assert.equal(eq(store.get(), clientA(store.get())).contributors[0]!.uploadMark, AS_ON_MARK);
    assert.equal(store.get().clientUploads.merge!.asOn.kind === 'value' && store.get().clientUploads.merge!.asOn.v, AS_ON_30_SEP_2026);
    dated(store);
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'empty.xlsx', bytes: new Uint8Array() });
    gone(store.get(), 'a refused statement');
  });
  test('a new base file, Remove of the base file, a failed review', () => {
    const w = uploadWiring();
    const { store } = reviewed(w);
    dated(store);
    store.dispatch({ type: 'file-picked', fileName: 'other.xlsx', bytes: BOOK() });
    gone(store.get(), 'a new base file');
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    dated(store);
    store.dispatch({ type: 'remove' });
    gone(store.get(), 'Remove of the base file');
    accept(store);
    dated(store);
    const compute = w.computeReview;
    w.computeReview = () => { throw new Error('synthetic engine failure'); };
    store.dispatch({ type: 'family-label', label: 'Another Label' });
    w.computeReview = compute;
    assert.equal(store.get().review, null);
    gone(store.get(), 'a failed review');
    accept(store);
    assert.equal(store.get().clientUploads.soaDate, null, 'accepted again: no date');
  });
});
