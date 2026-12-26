// covers: W-3 E-09 E-10 U-11 U-12 KI-001
// Workflow W-3 (the analyst adds a PMS/AIF client statement and the direct-bonds file to an accepted review), end to end
// through the real store and a wiring built as the browser's (readers, withClientUploads before the look-through context),
// with the view-models the screens render: the upload slot's report (views/client-upload-report.ts) and section 4 (equityVM,
// debtVM of every scope). Synthetic files built here. tests/integration/client-uploads.test.ts covers the pieces one by one;
// this file is the path: base file, statement, 90 statement, refused file, bonds, scopes, exports, clearing, time zones.
// Document note: docs/new-build/08-regression-test-plan.md names this workflow's file w-03-client-lookthrough.test.ts and its
// steps "the uploaded statement replaces the embedded look-through for that scheme with its own date; bonds reach debt
// analytics; a family switch clears both". The ticket (W-68) names this file and says the bonds are read and not used and the
// statement carries no date; the code and the owner's rulings in it say the same, so those are asserted; the document's two
// phrases differ from today's behaviour (no own date; bonds do not reach debt analytics: a documented default).
//
// The book: Client A holds the PMS "Alpha" (1 Cr, adviser Centricity); Client B holds an AIF and a mutual fund of the
// committed public reference data (2 Cr and 3 Cr, adviser Other Distributor), picked by rule, so each has an embedded
// look-through. Known answers by hand:
//   - statement A: "Alpha" 40 / 30 / 20 / TREPS 10 (cash row marked Large Cap, counted in Others): market cap Large 40+30 = 70,
//     Small 20, Others 10 (each a share of 100); Client A's scope is Alpha alone, so its section 4 reads exactly that;
//   - statement B: "Alpha" 60 / 20 / 10 (adds to 90): market-cap shares of 90: Large 60/90 = 66.67, Small 20/90 = 22.22,
//     Others 10/90 = 11.11; sectors are shares of the rows other than cash (Bank 60, IT 20: 75.00 and 25.00); company lines
//     are as typed (60.00, 20.00);
//   - no holding of Client B or of the adviser Other Distributor is Alpha, so their section 4 never moves.

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, Store } from '../../app/src/ui/store.ts';
import type { ClientSheetJS } from '../../app/src/ingest/client-workbook.ts';
import type { NodeWiring } from '../helpers/node-wiring.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import { createStore, deckInputsOf, exportGateOf } from '../../app/src/ui/store.ts';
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
import { SOA_HEADER, alphaRows, bondsFile, soaRow, twoRows } from '../fixtures/make-client-uploads.ts';
import { loadSoaLookthrough } from '../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds } from '../../app/src/ingest/bonds.ts';
import { uploadDateOf, withClientUploads } from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { lookthroughSourcesFrom, ratingMapForLookthrough } from '../../app/src/data/lookthrough-sources.ts';
import { AMC_CAP_PCT } from '../../app/src/engine/aggregate/amc.ts';
import { clientUploadSlotView, sameNameAsEmbedded } from '../../app/src/views/client-upload-report.ts';
import { debtVM, equityVM, LT_UPLOAD_DATES_TEXT_AS_ON, LT_UPLOAD_DATES_TEXT_AS_ON_DECK } from '../../app/src/views/lookthrough.ts';
// W-115d1a re-pin (the Moderator's decisions D148 (6) and D151 under the owner's delegation of 10 Dec 2026; ticket item A6): the
// slides print the deck form of the dates sentence (LT_UPLOAD_DATES_TEXT_*_DECK, no pointer to the screen's section); sheets keep it.
/** W-95 (the owner's rulings of 8 and 10 Dec 2026): no date typed and no Valuation Date in the W-3 book: the statement takes the
 * review's as-on date, 30 Sep 2026. The pins of "uploaded statement, date not stated" and its sentence moved to it. */
const LT_UPLOAD_CELL_NO_DATE = 'uploaded statement, 30 Sep 2026 (review as-on date)';
import { LT_SHEET_HEADERS } from '../../app/src/exports/xlsx/sheets/equity-analytics.ts';

const X = loadSheetJS() as unknown as { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function xlsxOf(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const [n, rows] of Object.entries(sheets)) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(rows), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}

/** The Node wiring with the client-upload hooks, composed as ui/wiring.ts composes them. */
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

// ---- the synthetic book ------------------------------------------------------------------------------------------------
const CR = 1e7;
const sources = committedLookthroughSources();
const EQ = sources.EQUITY_ANALYTICS as Record<string, { pcls?: string }>;
const keysOf = Object.keys(EQ).sort();
const AIF_NAME = keysOf.find((k) => EQ[k]!.pcls === 'AIF')!; // an AIF of the public reference data
const MF_NAME = keysOf.find((k) => EQ[k]!.pcls === undefined && /Large Cap Fund-Reg\(G\)/.test(k))!; // a large-cap fund of it
assert.ok(AIF_NAME && MF_NAME, 'the reference data has an AIF and a large-cap fund');
const PMS_NAME = 'Alpha';
const BOOK = (): Uint8Array => bookBytes(loadSheetJS(), [
  bookRow({ name: PMS_NAME, asset: 'Equity', product: 'PMS', mv: CR, folio: 'P1', client: 'Sample Client A', dist: 'Centricity' }),
  bookRow({ name: AIF_NAME, asset: 'Equity', product: 'AIF', mv: 2 * CR, folio: 'A1', client: 'Sample Client B', dist: 'Other Distributor' }),
  bookRow({ name: MF_NAME, asset: 'Equity', product: 'Mutual Funds', mv: 3 * CR, folio: 'M1', client: 'Sample Client B', dist: 'Other Distributor' }),
] as BookRow[]);
const STATEMENT = (): Uint8Array => xlsxOf({ Statement: [SOA_HEADER, ...alphaRows(PMS_NAME)] });
const STATEMENT_90 = (): Uint8Array => xlsxOf({ Statement: [SOA_HEADER,
  soaRow({ scheme: PMS_NAME, company: 'Large One Ltd.', hold: 60, sector: 'Bank', mcap: 'Large Cap' }),
  soaRow({ scheme: PMS_NAME, company: 'Small One Ltd.', hold: 20, sector: 'IT', mcap: 'Small Cap' }),
  soaRow({ scheme: PMS_NAME, company: 'TREPS', hold: 10, sector: '', mcap: '' })] });
const PMS_PERFORMANCE = (): Uint8Array => xlsxOf({ PMS: [['Scheme', '1Y'], [PMS_NAME, 12]] });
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

// ---- what the screens say ---------------------------------------------------------------------------------------------
const slot = (s: AppState, kind: 'soa' | 'bonds') => clientUploadSlotView(kind, s.clientUploads[kind], {
  notice: s.clientUploads.notice?.kind === kind ? s.clientUploads.notice.text : null,
  baseAccepted: s.review !== null, merge: s.clientUploads.merge, lookthrough: s.lookthrough.result, lookthroughError: s.lookthrough.error, holdings: s.review?.holdings ?? [],
});
const note = (vm: ReturnType<typeof slot>, id: string) => vm.notes.find((n) => n.id === id)?.lines ?? null;
type ScopeLt = NonNullable<AppState['lookthrough']['result']>['scopes'][number];
const scopeOf = (s: AppState, pick: (x: ScopeLt) => boolean): ScopeLt => s.lookthrough.result!.scopes.find(pick)!;
const family = (s: AppState) => scopeOf(s, (x) => x.basis.key === 'family');
const client = (s: AppState, name: 'Sample Client A' | 'Sample Client B') => scopeOf(s, (x) => x.basis.scope.kind === 'client' && JSON.stringify(x.basis).includes(name));
const advisor = (s: AppState, name: 'Centricity' | 'Other Distributor') => scopeOf(s, (x) => x.basis.scope.kind === 'advisor' && JSON.stringify(x.basis).includes(name));
/** The view options as the screen passes them: the unit and the holding names of the review. */
const opts = (s: AppState) => ({ unit: s.review!.displayUnit, holdingLabel: (id: string) => s.review!.holdings.find((h) => h.id === id)?.instrumentName ?? 'Holding without a name' });
const eq = (s: AppState, sc: ScopeLt) => equityVM(sc, opts(s) as never);
const dt = (s: AppState, sc: ScopeLt) => debtVM(sc, opts(s) as never);
const pctText = (rows: Array<{ label: string; pct: { display: { text: string } } }>) => Object.fromEntries(rows.map((r) => [r.label, r.pct.display.text]));
/** Section 4 of every scope: the equity and debt view-models, as plain data, keyed by scope. */
const section4 = (s: AppState): Record<string, unknown> => Object.fromEntries(s.lookthrough.result!.scopes.map((sc) => [sc.basis.key, { equity: eq(s, sc), debt: dt(s, sc) }]));
const plain = (v: unknown): string => JSON.stringify(v);

describe('W-3: client look-through uploads, end to end (PMS, AIF and mutual fund in one review)', () => {
  test('step 1: the base file is accepted; section 4 is recorded for the family and for a client; no mark, no note', () => {
    const { store } = reviewed();
    const s = store.get();
    assert.equal(s.lookthrough.error, null);
    assert.equal(s.clientUploads.soa, null);
    assert.equal(slot(s, 'soa').chip, 'No file', 'no statement picked');
    const fam = eq(s, family(s));
    assert.deepEqual(fam.contributors.map((c) => c.label).sort(), [AIF_NAME, MF_NAME].sort(), 'the AIF and the mutual fund have an embedded look-through');
    assert.ok(fam.contributors.every((c) => c.uploadMark === undefined));
    assert.equal(fam.uploadNote, undefined);
    const a = eq(s, client(s, 'Sample Client A'));
    assert.ok(a.contributors.every((c) => c.uploadMark === undefined));
    // "Alpha" is not an embedded scheme, so before the statement it has no look-through of its own: no figure (never 0); it is
    // listed among the holdings left out for want of data, not among the contributors.
    assert.ok(!a.contributors.some((c) => c.label === PMS_NAME), 'Alpha has no look-through before the statement');
    assert.deepEqual(a.exclusions.noData.map((x) => x.label), [PMS_NAME]);
  });

  test('step 2: a statement for the PMS scheme: the slot report, section 4 from the statement, the mark on that holding only', () => {
    const { store } = reviewed();
    const before = store.get();
    const beforeFam = eq(before, family(before));
    const beforeB = plain({ e: eq(before, client(before, 'Sample Client B')), d: dt(before, client(before, 'Sample Client B')) });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    const s = store.get();
    // the slot: counts, which holding uses which scheme, the chip
    const vm = slot(s, 'soa');
    assert.equal(vm.chip, 'In use');
    assert.match(String(vm.status), /^In use\. statement\.xlsx, /);
    assert.match(note(vm, 'use')![0]!, /^Alpha \(PMS\): used by Alpha \(the look-through's source for it: the uploaded statement\)\.$/);
    assert.equal(note(vm, 'unused'), null, 'the one scheme read is used: no unused list');
    // section 4, Client A (Alpha alone): the hand-worked mix, from the statement
    const a = eq(s, client(s, 'Sample Client A'));
    assert.deepEqual(pctText(a.marketCap.rows), { 'Large Cap': '70.00%', 'Small Cap': '20.00%', Others: '10.00%' });
    assert.deepEqual(a.contributors.map((c) => [c.label, c.uploadMark]), [[PMS_NAME, 'uploaded statement, 30 Sep 2026 (review as-on date)']]);
    assert.equal(a.contributors[0]!.uploadMark, LT_UPLOAD_CELL_NO_DATE);
    assert.equal(a.uploadNote, LT_UPLOAD_DATES_TEXT_AS_ON);
    // the family: the mark is on exactly that holding; the others carry none and their rows are as before
    const fam = eq(s, family(s));
    assert.deepEqual(fam.contributors.filter((c) => c.uploadMark !== undefined).map((c) => [c.label, c.uploadMark]), [[PMS_NAME, LT_UPLOAD_CELL_NO_DATE]]);
    // the AIF and the mutual fund: same source, date and Crore as before; their Share is of the family's exposure, which now
    // holds Alpha's 1 Cr as well: by hand before 3/5 = 60.00% and 2/5 = 40.00%, after 3/6 = 50.00% and 2/6 = 33.33%
    const rowsOf = (v: typeof fam) => v.contributors.filter((c) => c.label !== PMS_NAME).map((c) => [c.label, c.provider, c.asOnText, c.cr.display.text, c.pct.display.text]);
    assert.deepEqual(rowsOf(beforeFam), [[MF_NAME, 'equity-vendor', '30 Nov 2026', '3.00', '60.00%'], [AIF_NAME, 'equity-vendor', '30 Nov 2026', '2.00', '40.00%']]);
    assert.deepEqual(rowsOf(fam), [[MF_NAME, 'equity-vendor', '30 Nov 2026', '3.00', '50.00%'], [AIF_NAME, 'equity-vendor', '30 Nov 2026', '2.00', '33.33%']]);
    assert.notEqual(plain(fam.marketCap.rows), plain(beforeFam.marketCap.rows), 'the family mix now holds Alpha');
    // Client B holds no Alpha: its section 4 is exactly as before
    assert.equal(plain({ e: eq(s, client(s, 'Sample Client B')), d: dt(s, client(s, 'Sample Client B')) }), beforeB);
    // the mutual fund holding is unchanged, holding by holding (the engine's own record)
    const h = (st: AppState, n: string) => st.lookthrough.result!.holdings.find((x) => st.review!.holdings.find((y) => y.id === x.holdingId)!.instrumentName === n)!;
    assert.equal(plain(h(s, MF_NAME)), plain(h(before, MF_NAME)));
    assert.equal(plain(h(s, AIF_NAME)), plain(h(before, AIF_NAME)));
    assert.equal(h(s, PMS_NAME).provider, 'soa-upload');
    assert.notEqual(h(s, MF_NAME).provider, 'soa-upload');
  });

  test('step 3: a statement adding to 90: the slot sentence and section 4 agree, and the worked figure equals the engine\'s', () => {
    const { store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'ninety.xlsx', bytes: STATEMENT_90() });
    const s = store.get();
    const line = note(slot(s, 'soa'), 'not-100')![0]!;
    assert.match(line, /market-cap mix is shares of that total \(a row typed 60\.00 reads 66\.67\), its sector mix is shares of its rows other than cash, and its company lines are as typed/);
    const a = eq(s, client(s, 'Sample Client A'));
    assert.deepEqual(pctText(a.marketCap.rows), { 'Large Cap': '66.67%', 'Small Cap': '22.22%', Others: '11.11%' }, 'shares of 90: 60/90, 20/90, 10/90');
    assert.deepEqual(pctText(a.sectors.rows), { Bank: '75.00%', IT: '25.00%' }, 'shares of the 80 other than cash');
    assert.equal(pctText(a.companies.rows)['Large One Ltd.'], '60.00%', 'as typed');
    assert.equal(pctText(a.companies.rows)['Small One Ltd.'], '20.00%', 'as typed');
    // the sentence's worked figure (66.67) is the table's own text for the row typed 60.00
    assert.ok(line.includes(pctText(a.marketCap.rows)['Large Cap']!.replace('%', '')));
  });

  test('step 4: a refused file (the PMS performance layout) keeps nothing; the earlier statement is no longer used either, so section 4 is as before step 2', () => {
    const { store } = reviewed();
    const s0 = store.get();
    const baseline = plain(section4(s0));
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    assert.notEqual(plain(section4(store.get())), baseline, 'the statement moved section 4');
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'perf.xlsx', bytes: PMS_PERFORMANCE() });
    const s = store.get();
    assert.equal(s.clientUploads.soa?.loaded, null);
    assert.equal(s.clientUploads.merge, null);
    const r = slot(s, 'soa');
    assert.equal(r.chip, 'Refused');
    assert.match(r.refusal!.sentence, /^Refused: this looks like a PMS\/AIF performance file .*PMS\/AIF performance input/);
    assert.equal(r.refusal!.kept, 'Nothing of the file is kept. The file accepted before in this slot is no longer used either.');
    // what the app does today: the refusal also drops the statement accepted before, so section 4 is as after step 1
    assert.equal(plain(section4(s)), baseline);
    // a refusal with nothing accepted before: section 4 is as before, and the report says only that nothing is kept
    const fresh = reviewed().store;
    fresh.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'perf.xlsx', bytes: PMS_PERFORMANCE() });
    assert.equal(slot(fresh.get(), 'soa').refusal!.kept, 'Nothing of the file is kept.');
    assert.equal(plain(section4(fresh.get())), baseline);
  });

  test('step 5: the bonds slot is read, "not used", and no figure of any scope changes (with or without the statement)', () => {
    const { store } = reviewed();
    const baseline = plain(section4(store.get()));
    store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: 'bonds.xlsx', bytes: BONDS() });
    let s = store.get();
    assert.ok(s.clientUploads.bonds?.loaded);
    const vm = slot(s, 'bonds');
    assert.equal(vm.chip, 'Read, not used by any holding'); // W-188: no bond of this book is named in the file
    assert.match(note(vm, 'use')![0]!, /^7\.18% GOI 2033: not used: no bond held directly, with a market value above 0, has this name in this review\.$/);
    assert.equal(plain(section4(s)), baseline, 'no figure anywhere');
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    const withStatement = plain(section4(store.get()));
    assert.notEqual(withStatement, baseline);
    store.dispatch({ type: 'client-upload-remove', kind: 'bonds' });
    s = store.get();
    assert.equal(plain(section4(s)), withStatement, 'taking the bonds away changes nothing either');
    assert.equal(s.clientUploads.bonds, null);
  });

  test('step 6: scopes: the client and adviser that hold Alpha show the statement; the others never move', () => {
    const { store } = reviewed();
    const s0 = store.get();
    const before = { a: eq(s0, client(s0, 'Sample Client A')), b: plain(eq(s0, client(s0, 'Sample Client B'))), cent: eq(s0, advisor(s0, 'Centricity')), other: plain(eq(s0, advisor(s0, 'Other Distributor'))) };
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    const s = store.get();
    for (const sc of [client(s, 'Sample Client A'), advisor(s, 'Centricity')]) {
      store.dispatch({ type: 'scope-picked', key: sc.basis.key });
      assert.equal(store.get().scopeKey, sc.basis.key, 'the store offers the scope');
      const v = eq(s, sc);
      assert.deepEqual(pctText(v.marketCap.rows), { 'Large Cap': '70.00%', 'Small Cap': '20.00%', Others: '10.00%' }, sc.basis.key);
      assert.deepEqual(v.contributors.map((c) => c.uploadMark), [LT_UPLOAD_CELL_NO_DATE], sc.basis.key);
      assert.equal(v.uploadNote, LT_UPLOAD_DATES_TEXT_AS_ON);
    }
    assert.notEqual(plain(eq(s, client(s, 'Sample Client A'))), plain(before.a));
    assert.notEqual(plain(eq(s, advisor(s, 'Centricity'))), plain(before.cent));
    for (const sc of [client(s, 'Sample Client B'), advisor(s, 'Other Distributor')]) {
      store.dispatch({ type: 'scope-picked', key: sc.basis.key });
      assert.equal(store.get().scopeKey, sc.basis.key);
      assert.ok(eq(s, sc).contributors.every((c) => c.uploadMark === undefined), sc.basis.key);
      assert.equal(eq(s, sc).uploadNote, undefined);
    }
    assert.equal(plain(eq(s, client(s, 'Sample Client B'))), before.b);
    assert.equal(plain(eq(s, advisor(s, 'Other Distributor'))), before.other);
  });

  test('step 9: the texts are the same in Asia/Kolkata and UTC (no date arithmetic in this path): the same literals in each run', () => {
    const { store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: 'bonds.xlsx', bytes: BONDS() });
    const s = store.get();
    const texts = {
      mark: eq(s, client(s, 'Sample Client A')).contributors[0]!.uploadMark,
      mix: pctText(eq(s, client(s, 'Sample Client A')).marketCap.rows),
      soa: slot(s, 'soa').status, bonds: slot(s, 'bonds').status, chips: [slot(s, 'soa').chip, slot(s, 'bonds').chip],
    };
    // This file runs once in each zone (the full suite in Asia/Kolkata and in UTC); both runs must reach the same literals.
    assert.equal(texts.mark, 'uploaded statement, 30 Sep 2026 (review as-on date)');
    assert.deepEqual(texts.mix, { 'Large Cap': '70.00%', 'Small Cap': '20.00%', Others: '10.00%' });
    assert.deepEqual(texts.chips, ['In use', 'Read, not used by any holding']);
    // W-95: the mark names the review's as-on date, a day number formatted with no time zone (engine/dates.ts formatDay)
    assert.deepEqual(String(texts.mark).match(/\b(19|20)\d\d\b/g), ['2026'], 'the mark names one date, the as-on date');
    assert.match(String(texts.soa), /^In use\. statement\.xlsx, /);
    assert.match(String(texts.bonds), /^Read, not used by any holding\. bonds\.xlsx, /);
  });
});

describe('W-3: exports after an upload', () => {
  const inv = async (bytes: Uint8Array): Promise<Slide[]> => (await slideInventory(bytes, loadPptxGenJS().JSZip)).slides;
  const slideText = (sl: Slide): string => [...sl.shapes.map((o) => o.text), ...sl.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), sl.notes].join('\n');
  const UPLOAD_WORDS = /uploaded statement|date not stated|client statement/i;

  test('the workbook and a deck go through the combined gate and are built from the same state; an upload or a Remove between click and build cancels the save', async () => {
    const { w, store } = reviewed();
    acknowledgeAllCatalogue(store);
    const gateBefore = exportGateOf(store.get());
    assert.ok(gateBefore.canExport, gateBefore.reasons.join(' '));
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    acknowledgeAllCatalogue(store);
    const gate = exportGateOf(store.get());
    assert.deepEqual([gate.canExport, gate.reasons], [gateBefore.canExport, gateBefore.reasons], 'the same gate: an upload adds no refusal');
    assert.ok(deckInputsOf(store.get()), 'the deck has its inputs');
    // the workbook: Equity Analytics holds the family's market-cap rows of the state the screen shows (the same state)
    await store.exportWorkbook();
    const book = readXlsx(w.last.xlsx!.bytes);
    const rows = sheetTable(sheetByName(book, 'Equity Analytics'));
    const head = rows[0]!;
    const col = (h: string) => head.indexOf(h);
    const sheetMix = rows.filter((r) => r[col(LT_SHEET_HEADERS.block)] === 'Market cap' && String(r[0] ?? '') !== '');
    assert.ok(sheetMix.length > 0, 'the sheet carries market-cap rows');
    const fam = eq(store.get(), family(store.get()));
    const screenMix = new Map(fam.marketCap.rows.map((r) => [r.label, r.pct.display.text]));
    for (const r of sheetMix) {
      const label = String(r[col(LT_SHEET_HEADERS.name)]);
      if (screenMix.has(label)) assert.equal(`${(r[col(LT_SHEET_HEADERS.pct)] as number).toFixed(2)}%`, screenMix.get(label), `the workbook and section 4 agree on ${label}`);
    }
    // the deck: a full deck of the same state is saved
    const logged = store.get().exportLog.length;
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.equal(out.kind, 'deck');
    assert.equal(store.get().exportLog.length, logged + 1, 'one audit entry');
    const deckText = (await inv(w.last.pptx!.bytes)).map(slideText).join('\n');
    // W-74 (was a KNOWN GAP): the workbook and the deck mark the holding read from the uploaded statement in section 4's words.
    const textOf = (b: typeof book): string => [...(b as unknown as { sheets: Array<{ name: string }> }).sheets].map((sh) => JSON.stringify(sheetTable(sheetByName(b, sh.name)))).join('\n');
    const workbookText = textOf(book);
    assert.ok(UPLOAD_WORDS.test(workbookText), 'the workbook marks the uploaded holding');
    assert.ok(UPLOAD_WORDS.test(deckText), 'the deck marks the uploaded holding');
    const held = rows.filter((r) => r[col(LT_SHEET_HEADERS.block)] === 'Holding included');
    assert.deepEqual(held.filter((r) => String(r[col(LT_SHEET_HEADERS.note)] ?? '').includes(LT_UPLOAD_CELL_NO_DATE)).map((r) => r[col(LT_SHEET_HEADERS.name)]), [PMS_NAME], 'Equity Analytics: the mark on Alpha only');
    const datesIn = (t: string): number => t.split(JSON.stringify(LT_UPLOAD_DATES_TEXT_AS_ON).slice(1, -1)).length - 1;
    assert.ok(datesIn(workbookText) >= 1, 'the dates sentence is in the workbook');
    for (const name of ['Equity Analytics', 'Debt Analytics', 'Overlap']) assert.ok(datesIn(JSON.stringify(sheetTable(sheetByName(book, name)))) <= 1, `${name}: the dates sentence at most once`);
    assert.ok(deckText.includes(`${PMS_NAME} (${LT_UPLOAD_CELL_NO_DATE})`) && deckText.includes(LT_UPLOAD_DATES_TEXT_AS_ON_DECK), 'the deck names Alpha with its mark, and says why');
    // W-74b (FIX 5): the statement removed in the same session after both files were built: the SAME two files built again
    // carry no mark (a mark kept from the earlier build would fail here)
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    assert.ok(!UPLOAD_WORDS.test(textOf(readXlsx(w.last.xlsx!.bytes))), 'statement removed: no mark in the workbook');
    assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
    assert.ok(!UPLOAD_WORDS.test((await inv(w.last.pptx!.bytes)).map(slideText).join(String.fromCharCode(10))), 'statement removed: no mark in the deck');
    // identity: an upload between click and build cancels the save; so does a Remove
    for (const change of ['upload', 'remove'] as const) {
      const isRemove = change === 'remove';
      if (isRemove) store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
      acknowledgeAllCatalogue(store);
      const savedBefore = w.last.pptx;
      const log = store.get().exportLog.length;
      const p = store.exportFrameDeck({ kind: 'full' });
      if (isRemove) store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
      else store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: 'bonds.xlsx', bytes: BONDS() });
      const o = await p;
      assert.equal(o.kind, 'stale', change);
      assert.equal(w.last.pptx, savedBefore, `${change}: no file saved`);
      assert.equal(store.get().exportLog.length, log, `${change}: no audit entry`);
    }
  });
});

describe('W-3: C-13 and C-14 after an upload (W-74b)', () => {
  const OBS_LINE = `Findings on this slide that use the look-through rest, for this holding, on an uploaded statement: ${PMS_NAME} (${LT_UPLOAD_CELL_NO_DATE}).`;
  const onSlide = (sl: Slide, id: string): string => sl.shapes.filter((o) => o.name === 'chrome footnote' || o.name === `${id} notes`).map((o) => o.text).join(' ');
  const slidesOf = (slides: Slide[], id: string): Slide[] => slides.filter((sl) => sl.shapes.some((o) => o.name === `${id} notes` || o.name.startsWith(`${id} `)));
  test('Client A (Alpha only): C-13 and C-14 carry the line and the dates sentence; Client B carries none; the observations section alone carries it', async () => {
    const { w, store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    const a = client(store.get(), 'Sample Client A');
    store.dispatch({ type: 'scope-picked', key: a.basis.key });
    acknowledgeAllCatalogue(store);
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck' && out.slideIds.includes('C-13') && out.slideIds.includes('C-14'), out.kind === 'deck' ? out.slideIds.join(',') : out.kind);
    const slides = (await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip)).slides;
    for (const id of ['C-13', 'C-14']) {
      const ss = slidesOf(slides, id);
      assert.ok(ss.length > 0, id);
      for (const sl of ss) assert.ok(onSlide(sl, id).includes(OBS_LINE) && onSlide(sl, id).includes(LT_UPLOAD_DATES_TEXT_AS_ON_DECK), `${id}: ${onSlide(sl, id)}`);
    }
    // the observations section alone (C-13 and C-14 picked as one download)
    const sec = await store.exportFrameDeck({ kind: 'section', sectionId: 'portfolio-overview' });
    assert.equal(sec.kind, 'deck');
    const secSlides = (await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip)).slides;
    const obs = [...slidesOf(secSlides, 'C-13'), ...slidesOf(secSlides, 'C-14')];
    assert.ok(obs.length > 0 && obs.every((sl) => onSlide(sl, 'C-13').includes(OBS_LINE) || onSlide(sl, 'C-14').includes(OBS_LINE)), 'the section alone carries the line');
    // Client B holds no Alpha: no mark on any slide of its deck
    store.dispatch({ type: 'scope-picked', key: client(store.get(), 'Sample Client B').basis.key });
    acknowledgeAllCatalogue(store);
    assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
    const b = (await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip)).slides;
    assert.ok(!b.some((sl) => /uploaded statement|date not stated/i.test([...sl.shapes.map((o) => o.text), sl.notes].join(String.fromCharCode(10)))), 'Client B: no mark');
  });
});

describe('W-3: a marked figure on a slide always carries the line on the slide (W-74c)', () => {
  /** Every built slide that prints the marked figure (`printed` on the slide XML) or names the upload in its notes carries the
   * line on the slide itself (the slide XML, never the notes XML). */
  const assertMarked = (slides: Slide[], printed: string): number => {
    let n = 0;
    for (const sl of slides) {
      const notesMark = /uploaded statement/.test(sl.notes);
      if (!sl.xml.includes(printed) && !notesMark) continue;
      n += 1;
      assert.ok(/read from an uploaded statement|rest, for (this holding|these holdings|\d+ holdings?), on an uploaded statement/.test(sl.xml), `slide ${sl.index} prints a marked figure or names the upload in its notes, but its own XML has no line`);
    }
    return n;
  };
  for (const len of [1575, 1600, 1650, 1675, 1700]) {
    test(`a company name of ${len} characters in the statement: C-13 and C-14 carry the line, or are refused by their existing over-full rule`, async () => {
      const { w, store } = reviewed();
      const big = 'Bigco '.padEnd(len, 'Industries ').slice(0, len);
      const rows = [soaRow({ scheme: PMS_NAME, company: big, corrected: big, hold: 40, sector: 'Bank', mcap: 'Large Cap' }), ...alphaRows(PMS_NAME).slice(1)];
      store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'big.xlsx', bytes: xlsxOf({ Statement: [SOA_HEADER, ...rows] }) });
      store.dispatch({ type: 'scope-picked', key: client(store.get(), 'Sample Client A').basis.key });
      acknowledgeAllCatalogue(store);
      for (const d of [{ kind: 'section', sectionId: 'portfolio-overview' }, { kind: 'full' }] as const) {
        const before = w.last.pptx;
        let refused: string | null = null;
        try {
          const out = await store.exportFrameDeck(d);
          if (out.kind !== 'deck') refused = JSON.stringify(out);
        } catch (e) { refused = (e as Error).message; }
        if (refused !== null) {
          // the slide's existing over-full rule (its own message), never a message of the marks
          assert.match(refused, /C-1[34]: (the observation .* do not fit an empty slide|the \w+ pointers do not fit their quadrant)|C-07: |do not fit/, refused);
          assert.equal(w.last.pptx, before, 'refused: no file');
          continue;
        }
        const slides = (await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip)).slides;
        assertMarked(slides, 'Bigco Industries');
      }
    });
  }
});

describe('W-3: a statement removed, for a scheme that also has an embedded look-through (W-74c)', () => {
  test('the AIF read from a statement is marked; removed, the same files rebuilt list the AIF again from the embedded data, unmarked', async () => {
    const { w, store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'aif.xlsx', bytes: xlsxOf({ Statement: [SOA_HEADER, ...alphaRows(AIF_NAME, 'AIF')] }) });
    const h = (n: string) => store.get().lookthrough.result!.holdings.find((x) => store.get().review!.holdings.find((y) => y.id === x.holdingId)!.instrumentName === n)!;
    assert.equal(h(AIF_NAME).provider, 'soa-upload', 'the statement overrides the embedded record of the AIF');
    acknowledgeAllCatalogue(store);
    const rowsOf = async (): Promise<unknown[][]> => { await store.exportWorkbook(); return sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), 'Equity Analytics')); };
    const aifNote = (rows: unknown[][]): string | null => {
      const head = rows[0]!;
      const r = rows.find((x) => x[head.indexOf(LT_SHEET_HEADERS.block)] === 'Holding included' && x[head.indexOf(LT_SHEET_HEADERS.name)] === AIF_NAME);
      return r ? String(r[head.indexOf(LT_SHEET_HEADERS.note)] ?? '') : null;
    };
    assert.equal(aifNote(await rowsOf()), LT_UPLOAD_CELL_NO_DATE, 'marked while the statement is in use');
    assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
    const deckWith = (await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip)).slides.map((sl) => sl.xml).join('');
    assert.ok(deckWith.includes('read from an uploaded statement'));
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    assert.notEqual(h(AIF_NAME).provider, 'soa-upload', 'the embedded record is back');
    acknowledgeAllCatalogue(store);
    const after = await rowsOf();
    assert.equal(aifNote(after), '', 'the AIF row is listed again, and carries no mark');
    assert.ok(!/uploaded statement|date not stated/.test(JSON.stringify(after)));
    assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
    const slides = (await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip)).slides;
    assert.ok(!slides.some((sl) => /uploaded statement|date not stated/.test(sl.xml + sl.notes)), 'the deck rebuilt carries no mark');
  });
});

describe('W-3: exports with a statement no holding uses (W-74)', () => {
  test('a statement read but used by no holding: no mark in the workbook or the deck', async () => {
    const { w, store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'other.xlsx', bytes: xlsxOf({ Statement: [SOA_HEADER, ...alphaRows('Nobody Holds This Scheme')] }) });
    assert.ok(store.get().clientUploads.soa?.loaded, 'the statement is read');
    assert.ok(!store.get().lookthrough.result!.holdings.some((h) => h.provider === 'soa-upload'), 'no holding uses it');
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const book = readXlsx(w.last.xlsx!.bytes);
    const text = [...(book as unknown as { sheets: Array<{ name: string }> }).sheets].map((sh) => JSON.stringify(sheetTable(sheetByName(book, sh.name)))).join('\n');
    assert.ok(!/uploaded statement|date not stated/i.test(text));
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.equal(out.kind, 'deck');
    const inv = (await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip)).slides;
    assert.ok(!inv.some((sl) => /uploaded statement|date not stated/i.test([...sl.shapes.map((o) => o.text), sl.notes].join('\n'))));
  });
});

describe('W-3: clearing', () => {
  const both = (store: Store): void => {
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: 'bonds.xlsx', bytes: BONDS() });
    assert.ok(store.get().clientUploads.soa?.loaded && store.get().clientUploads.bonds?.loaded, 'both slots loaded');
  };
  const cleared = (s: AppState): void => assert.deepEqual([s.clientUploads.soa, s.clientUploads.bonds, s.clientUploads.merge], [null, null, null]);

  test('Remove of the base file clears both slots; the same base file again gives section 4 exactly as first recorded', () => {
    const { store } = reviewed();
    const baseline = plain(section4(store.get()));
    const raw = plain(store.get().lookthrough.result);
    both(store);
    assert.notEqual(plain(section4(store.get())), baseline);
    store.dispatch({ type: 'remove' });
    cleared(store.get());
    assert.equal(store.get().lookthrough.result, null);
    accept(store);
    assert.equal(plain(section4(store.get())), baseline);
    assert.equal(plain(store.get().lookthrough.result), raw);
  });

  test('a new base file clears both slots and the reports; accepted again, section 4 is exactly as first recorded', () => {
    const { store } = reviewed();
    const baseline = plain(section4(store.get()));
    both(store);
    store.dispatch({ type: 'file-picked', fileName: 'other.xlsx', bytes: BOOK() });
    cleared(store.get());
    assert.equal(slot(store.get(), 'soa').chip, 'Base file first', 'no accepted review: the slot waits for one');
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    assert.equal(plain(section4(store.get())), baseline);
  });

  test('a failed review clears both slots; the review accepted again gives section 4 exactly as first recorded', () => {
    const w = uploadWiring();
    const { store } = reviewed(w);
    const baseline = plain(section4(store.get()));
    both(store);
    const compute = w.computeReview;
    w.computeReview = () => { throw new Error('synthetic engine failure'); };
    store.dispatch({ type: 'family-label', label: 'Another Label' });
    w.computeReview = compute;
    const s = store.get();
    assert.equal(s.review, null);
    assert.equal(s.upload.error?.kind, 'review-failed');
    cleared(s);
    accept(store);
    store.dispatch({ type: 'family-label', label: '' });
    // the label is the family's name in the review, not in section 4: the figures are as first recorded
    assert.equal(plain(section4(store.get())), baseline);
  });

  test('Remove of one slot (the statement) gives back section 4 exactly and leaves the other slot as it was', () => {
    const { store } = reviewed();
    const baseline = plain(section4(store.get()));
    both(store);
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    assert.equal(plain(section4(store.get())), baseline);
    assert.ok(store.get().clientUploads.bonds?.loaded, 'the bonds file stays');
  });
});
