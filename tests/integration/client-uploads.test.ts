// covers: E-09 E-10 U-11 U-12 W-3 KI-001 KI-367 M2.3
// The client look-through uploads of section 1 (plan M2.3, piece A15) through the store and a wiring built as the browser's is
// (the readers, withClientUploads before the look-through context; the Node wiring of tests/helpers/node-wiring.ts extended
// here, since ui/wiring.ts imports the vendored libraries). Synthetic files only (tests/fixtures/make-client-uploads.ts).
// Known answers, worked by hand:
//   - the statement's PMS scheme "Alpha" holds 40 / 30 / 20 / cash 10: market cap Large 40 + 30 = 70, Small 20, Others
//     (cash) 10; a review holding only the PMS "Alpha" (1 Cr) then shows exactly that, provider "uploaded statement";
//   - Beta AIF Percent and Gamma AIF Fraction are read but no holding uses them: listed "not used by any holding";
//   - Remove gives back the embedded result exactly (the review's look-through deep-equal to the one before the upload);
//   - a workbook with a sheet named "PMS" and no statement headings is refused, naming the performance input;
//   - the bonds file is read and checked; with no bond of its names in the book no figure changes; W-188 (D215): a held
//     "HDFC Bank NCD 2030" (NCD, 1 Cr) takes the file's 60 / 40 split, whichever file is picked first, and Remove gives
//     back the look-through without it.
// No date is computed anywhere. W-95 (the owner's rulings of 8 and 10 Dec 2026): with no date typed, the statement takes the
// base file's latest Valuation Date, else the review's as-on date; this book has no Valuation Date column, so it takes the
// as-on date, 30 Sep 2026, marked "(review as-on date)".

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState } from '../../app/src/ui/store.ts';
import type { ClientSheetJS } from '../../app/src/ingest/client-workbook.ts';
import type { NodeWiring } from '../helpers/node-wiring.ts';
import { clientPickIdentity, createStore, deckInputsOf, exportGateOf, statementDateFallbackOf } from '../../app/src/ui/store.ts';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTsx } from '../helpers/render-tsx.ts';
import { AS_ON_30_SEP_2026, FILE_BLOCK_TEXT, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { SOA_HEADER, alphaRows, bondsFile, twoRows } from '../fixtures/make-client-uploads.ts';
import { loadSoaLookthrough } from '../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds } from '../../app/src/ingest/bonds.ts';
import { uploadDateOf, withClientUploads } from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { lookthroughSourcesFrom, ratingMapForLookthrough } from '../../app/src/data/lookthrough-sources.ts';
import { AMC_CAP_PCT } from '../../app/src/engine/aggregate/amc.ts';
import { BONDS_RULE_TEXT, clientUploadSlotView, sameNameAsEmbedded, SAME_NAME_TEXT } from '../../app/src/views/client-upload-report.ts';
import { deckPlanOf, effectivePicks } from '../../app/src/views/deck-picker-vm.ts';
import { LT_SHEET_HEADERS } from '../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { debtVM, equityVM, LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT_AS_ON, LT_UPLOAD_MARK, LT_UPLOAD_SUFFIX_AS_ON } from '../../app/src/views/lookthrough.ts';
import { SOA_DATE_TEXT, soaDateAsOnText } from '../../app/src/views/client-upload-report.ts';
import { UPLOAD_DATE_AS_ON_METHOD } from '../../app/src/engine/lookthrough/client-uploads.ts';

const X = loadSheetJS() as unknown as { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function xlsxOf(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const [n, rows] of Object.entries(sheets)) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(rows), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}
const STATEMENT = (): Uint8Array => xlsxOf({ Statement: [SOA_HEADER, ...alphaRows('Alpha'), ...twoRows('Beta AIF Percent', 25, 75), ...twoRows('Gamma AIF Fraction', 0.25, 0.75)] });
const BONDS = (): Uint8Array => xlsxOf({ Bonds: bondsFile() });

/** The Node wiring with the A15 hooks, composed as ui/wiring.ts composes them. */
function uploadWiring(): NodeWiring {
  const w = nodeWiring();
  const xlsx = loadSheetJS() as unknown as ClientSheetJS;
  return {
    ...w,
    loadSoa: (b, f) => loadSoaLookthrough(b, f, xlsx),
    loadBonds: (b, f) => loadBonds(b, f, xlsx),
    clientUploadsMerge: (u) => {
      const embedded = lookthroughSourcesFrom({}, FILE_BLOCK_TEXT)!;
      const { sources: _s, ...meta } = withClientUploads(embedded, u.soa, u.bonds, uploadDateOf(u), u.bondsDate ?? null);
      return { ...meta, sameName: sameNameAsEmbedded(meta.added, embedded) };
    },
    lookthrough: (review, overrides, uploads) => {
      if (!uploads) return w.lookthrough!(review, overrides);
      const sources = withClientUploads(lookthroughSourcesFrom(overrides, FILE_BLOCK_TEXT)!, uploads.soa, uploads.bonds, uploadDateOf(uploads), uploads.bondsDate ?? null).sources;
      const ctx = buildLookthroughContext(sources, committedMatchContext(overrides));
      return lookthroughForReview(review, ctx, { ratingMap: ratingMapForLookthrough(FILE_BLOCK_TEXT), amcCapPct: AMC_CAP_PCT });
    },
  };
}

const CR = 1e7;
const BOOK = (): Uint8Array => bookBytes(loadSheetJS(), [bookRow({ name: 'Alpha', asset: 'Equity', product: 'PMS', mv: CR, folio: 'P1' })]);
function reviewed(w: NodeWiring = uploadWiring()) {
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: BOOK() });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' });
  assert.ok(store.get().review, 'the review is accepted');
  return { w, store };
}
const alphaLt = (s: AppState) => {
  const h = s.review!.holdings.find((x) => x.instrumentName === 'Alpha')!;
  return s.lookthrough.result!.holdings.find((x) => x.holdingId === h.id)!;
};
const mix = (s: AppState) => Object.fromEntries((alphaLt(s).equity?.marketCap ?? []).map((r) => [r.label, Math.round(r.pct * 1e6) / 1e6]));
const soaSlot = (s: AppState) => clientUploadSlotView('soa', s.clientUploads.soa, {
  notice: s.clientUploads.notice?.kind === 'soa' ? s.clientUploads.notice.text : null,
  baseAccepted: s.review !== null, merge: s.clientUploads.merge, lookthrough: s.lookthrough.result, lookthroughError: s.lookthrough.error, holdings: s.review?.holdings ?? [],
  soaDateFallback: statementDateFallbackOf(s), // W-95: as client-upload-slot.tsx passes it
});
const note = (vm: ReturnType<typeof soaSlot>, id: string) => vm.notes.find((n) => n.id === id)?.lines ?? null;

describe('A15: the PMS/AIF statement through the store', () => {
  test('known answer: Large 70, Small 20, Others 10 for the PMS "Alpha", provider "uploaded statement"; Remove restores the embedded result', () => {
    const { store } = reviewed();
    const before = store.get();
    assert.notEqual(alphaLt(before).provider, 'soa-upload');
    const embedded = JSON.stringify(before.lookthrough.result);
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: STATEMENT() });
    const s = store.get();
    assert.ok(s.clientUploads.soa?.loaded, 'read and in use');
    assert.equal(alphaLt(s).provider, 'soa-upload');
    assert.match(JSON.stringify(alphaLt(s).resolvedPct), /uploaded statement/, 'the engine names the source "uploaded statement"');
    assert.deepEqual(mix(s), { 'Large Cap': 70, 'Small Cap': 20, Others: 10 });
    // W-95: no date computed; the statement states none, none was typed and the book has no Valuation Date: the as-on date
    assert.deepEqual(alphaLt(s).asOn, { kind: 'value', v: AS_ON_30_SEP_2026, unit: 'date', prov: { sources: [], method: UPLOAD_DATE_AS_ON_METHOD } });
    const vm = soaSlot(s);
    assert.equal(vm.chip, 'In use, see the notes', 'used, with two schemes no holding uses');
    assert.deepEqual(note(vm, 'unused')!.slice(0, 2), ['Beta AIF Percent', 'Gamma AIF Fraction'], 'read, used by no holding');
    assert.match(note(vm, 'use')![0]!, /^Alpha \(PMS\): used by Alpha \(the look-through's source for it: the uploaded statement\)\.$/);
    assert.deepEqual(note(vm, 'fractions'), ['Gamma AIF Fraction']);
    assert.equal(note(vm, 'date')![0]!, soaDateAsOnText(AS_ON_30_SEP_2026));
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    assert.equal(store.get().clientUploads.soa, null);
    assert.equal(JSON.stringify(store.get().lookthrough.result), embedded, 'the embedded result exactly');
  });

  test('a workbook with a sheet named "PMS" is refused naming the performance input; nothing is kept and no figure changes', () => {
    const { store } = reviewed();
    const embedded = JSON.stringify(store.get().lookthrough.result);
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'perf.xlsx', bytes: xlsxOf({ PMS: [['Scheme', '1Y'], ['Alpha', 12]] }) });
    const s = store.get();
    assert.equal(s.clientUploads.soa?.loaded, null);
    assert.equal(s.clientUploads.merge, null);
    const vm = soaSlot(s);
    assert.equal(vm.chip, 'Refused');
    assert.match(vm.refusal!.sentence, /^Refused: this looks like a PMS\/AIF performance file .*load it in the PMS\/AIF performance input/);
    assert.equal(vm.refusal!.kept, 'Nothing of the file is kept.');
    assert.equal(JSON.stringify(s.lookthrough.result), embedded);
  });

  test('a file over the size limit is refused before it is read, with the reader\'s sentence; the slot needs an accepted review', () => {
    const store = createStore({ wiring: uploadWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    assert.equal(store.get().clientUploads.soa, null, 'no review: the pick is ignored');
    assert.equal(soaSlot(store.get()).chip, 'Base file first');
    const r = reviewed().store;
    r.dispatch({ type: 'client-upload-failed', kind: 'soa', fileName: 'big.xlsx', size: 50 * 1024 * 1024, why: 'too-large' });
    assert.equal(soaSlot(r.get()).refusal!.sentence, `Refused: the file is ${50 * 1024 * 1024} bytes, above the limit of ${40 * 1024 * 1024}.`);
  });

  test('W-188: a bonds file no holding of the book uses is read, said not used instrument by instrument, and changes no figure', () => {
    const { store } = reviewed();
    const embedded = JSON.stringify(store.get().lookthrough.result);
    store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: 'bonds.xlsx', bytes: BONDS() });
    const s = store.get();
    assert.ok(s.clientUploads.bonds?.loaded);
    assert.equal(JSON.stringify(s.lookthrough.result), embedded);
    const vm = clientUploadSlotView('bonds', s.clientUploads.bonds, { baseAccepted: true, merge: s.clientUploads.merge, lookthrough: s.lookthrough.result, lookthroughError: null, holdings: s.review!.holdings });
    assert.equal(vm.chip, 'Read, not used by any holding');
    assert.deepEqual(vm.notes.find((n) => n.id === 'use')!.lines, ['7.18% GOI 2033', 'HDFC Bank NCD 2030', 'Delta Finance NCD'].map((k) => `${k}: no bond held directly, with a market value above 0, has this name in this review.`.replace(': no', ': not used: no')).concat([BONDS_RULE_TEXT]));
  });
});

describe('W-63b F2: a name equal to an embedded scheme but for letter case or spacing', () => {
  const ABK = 'Abakkus All Cap Approach'; // an embedded PMS record of the committed data
  const bookOf = () => bookBytes(loadSheetJS(), [bookRow({ name: ABK, asset: 'Equity', product: 'PMS', mv: CR, folio: 'P9' })]);
  const run = (scheme: string) => {
    const store = createStore({ wiring: uploadWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'b.xlsx', bytes: bookOf() });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: xlsxOf({ S: [SOA_HEADER, ...alphaRows(scheme)] }) });
    const s = store.get();
    const h = s.review!.holdings[0]!;
    const lt = s.lookthrough.result!.holdings.find((x) => x.holdingId === h.id)!;
    return { s, lt };
  };
  for (const scheme of [ABK, 'abakkus all cap  APPROACH']) {
    test(`"${scheme}": the engine takes it as the embedded scheme's name and the holding uses the upload; the note says so`, () => {
      const { s, lt } = run(scheme);
      assert.equal(lt.provider, 'soa-upload', 'the engine offers the upload first');
      assert.deepEqual(Object.fromEntries((lt.equity?.marketCap ?? []).map((r) => [r.label, Math.round(r.pct * 1e6) / 1e6])), { 'Large Cap': 70, 'Small Cap': 20, Others: 10 });
      const use = soaSlot(s).notes.find((n) => n.id === 'use')!.lines[0]!;
      assert.ok(use.endsWith(SAME_NAME_TEXT), use);
    });
  }
});

describe('W-63b F3: the refusal wording', () => {
  test('a refused file in place of an accepted one says the earlier one is no longer used; an empty file says so; no usable row says why', () => {
    const { store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'perf.xlsx', bytes: xlsxOf({ PMS: [['Scheme', '1Y'], ['Alpha', 12]] }) });
    assert.equal(soaSlot(store.get()).refusal!.kept, 'Nothing of the file is kept. The file accepted before in this slot is no longer used either.');
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'empty.xlsx', bytes: new Uint8Array(0) });
    const empty = soaSlot(store.get()).refusal!;
    assert.equal(empty.sentence, 'Refused: the file is empty.');
    assert.equal(empty.kept, 'Nothing of the file is kept.', 'the refused file before was not in use');
    const neg = xlsxOf({ S: [SOA_HEADER, ['PMS', 'Neg PMS', 'Hedge Ltd.', '', -10, 'Bank', 'INE000000000', 'Large Cap']] });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'neg.xlsx', bytes: neg });
    const r = soaSlot(store.get()).refusal!;
    assert.ok(r.details.includes('Neg PMS: no row with a usable holding: 1 row has a negative Holding(%)'), JSON.stringify(r.details));
    assert.ok(r.details.includes('A row is not usable when its Holding(%) is blank, not a number, zero or negative.'));
  });
  test('the unused list says when a scheme is used', () => {
    const { store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    assert.equal(soaSlot(store.get()).notes.find((n) => n.id === 'unused')!.lines.at(-1), 'An uploaded scheme is used only by a holding of the same class (PMS or AIF) whose name matches it.');
  });
});

const SLOT_TSX = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'app', 'src', 'ui', 'components', 'client-upload-slot.tsx');
type PickFn = (kind: 'soa' | 'bonds', file: { name: string; size: number; arrayBuffer(): Promise<ArrayBuffer> }, store: ReturnType<typeof createStore>) => Promise<void>;
const pickOf = async (): Promise<PickFn> => (await loadTsx(SLOT_TSX))['pickClientFile'] as PickFn;

describe('W-63b C2: a pick that finishes after the review changed is dropped', () => {
  test('a stale identity is dropped by the store; a current one is read', () => {
    const { store } = reviewed();
    const at = clientPickIdentity(store.get());
    store.dispatch({ type: 'remove' });
    store.dispatch({ type: 'file-picked', fileName: 'b.xlsx', bytes: BOOK() });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT(), at });
    assert.equal(store.get().clientUploads.soa, null, 'dropped: picked in the previous family');
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT(), at: clientPickIdentity(store.get()) });
    assert.ok(store.get().clientUploads.soa?.loaded);
  });
  test('through the pick of the slot: the file is read while a new base file is picked; the upload is dropped', async () => {
    const pick = await pickOf();
    const { store } = reviewed();
    let release!: () => void;
    const gate = new Promise<void>((r) => { release = r; });
    const bytes = STATEMENT();
    const done = pick('soa', { name: 's.xlsx', size: bytes.length, arrayBuffer: async () => { await gate; return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer; } }, store);
    store.dispatch({ type: 'file-picked', fileName: 'b.xlsx', bytes: BOOK() });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    release();
    await done;
    assert.equal(store.get().clientUploads.soa, null);
  });
  test('C3: a file over the limit is refused before it is read: arrayBuffer and the reader are never called', async () => {
    const pick = await pickOf();
    const w = uploadWiring();
    let reads = 0;
    w.loadSoa = () => { reads++; throw new Error('never'); };
    const { store } = reviewed(w);
    let buffers = 0;
    await pick('soa', { name: 'big.xlsx', size: 40 * 1024 * 1024 + 1, arrayBuffer: async () => { buffers++; return new ArrayBuffer(0); } }, store);
    assert.deepEqual([buffers, reads], [0, 0]);
    assert.equal(store.get().clientUploads.soa?.error?.reason, 'too-large');
  });
});

describe('W-63c: every sentence of the slot that describes section 4 is checked against section 4', () => {
  test('a scheme adding to 90: market-cap mix shares of 90 (60.00 typed reads 66.67), sector mix shares of the rows other than cash, company lines as typed', () => {
    const store = createStore({ wiring: uploadWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'b.xlsx', bytes: bookBytes(loadSheetJS(), [bookRow({ name: 'Ninety PMS', asset: 'Equity', product: 'PMS', mv: CR, folio: 'N1' })]) });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: xlsxOf({ S: [SOA_HEADER,
      ['PMS', 'Ninety PMS', 'Large One Ltd.', '', 60, 'Bank', 'INE000000000', 'Large Cap'],
      ['PMS', 'Ninety PMS', 'Small One Ltd.', '', 20, 'IT', 'INE000000000', 'Small Cap'],
      ['PMS', 'Ninety PMS', 'TREPS', '', 10, '', 'INE000000000', '']] }) });
    const s = store.get();
    const line = soaSlot(s).notes.find((n) => n.id === 'not-100')!.lines[0]!;
    assert.match(line, /market-cap mix is shares of that total \(a row typed 60\.00 reads 66\.67\), its sector mix is shares of its rows other than cash, and its company lines are as typed/);
    const vm = equityVM(s.lookthrough.result!.scopes.find((x) => x.basis.key === 'family')!, { unit: s.review!.displayUnit });
    const t = (rows: Array<{ label: string; pct: { display: { text: string } } }>) => Object.fromEntries(rows.map((r) => [r.label, r.pct.display.text]));
    assert.deepEqual(t(vm.marketCap.rows), { 'Large Cap': '66.67%', 'Small Cap': '22.22%', Others: '11.11%' }, 'shares of 90');
    assert.deepEqual(t(vm.sectors.rows), { Bank: '75.00%', IT: '25.00%' }, 'shares of the 80 other than cash');
    const companies = t(vm.companies.rows);
    assert.equal(companies['Large One Ltd.'], '60.00%', 'as typed');
    assert.equal(companies['Small One Ltd.'], '20.00%', 'as typed');
  });
});

describe('W-63c: picks in one slot, and a pick dropped by an as-on change', () => {
  test('two picks whose reads finish in reverse order: the LATEST pick is shown and used', async () => {
    const pick = await pickOf();
    const { store } = reviewed();
    const held = (bytes: Uint8Array) => {
      let release!: () => void;
      const gate = new Promise<void>((r) => { release = r; });
      return { release, file: (name: string) => ({ name, size: bytes.length, arrayBuffer: async () => { await gate; return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer; } }) };
    };
    const first = held(xlsxOf({ S: [SOA_HEADER, ...twoRows('First AIF', 50, 50)] }));
    const second = held(STATEMENT());
    const p1 = pick('soa', first.file('first.xlsx'), store);
    const p2 = pick('soa', second.file('second.xlsx'), store);
    second.release();
    await p2;
    first.release();
    await p1;
    const s = store.get();
    assert.equal(s.clientUploads.soa?.fileName, 'second.xlsx');
    assert.deepEqual(Object.keys(s.clientUploads.soa!.loaded!.records), ['Alpha', 'Beta AIF Percent', 'Gamma AIF Fraction']);
    assert.equal(alphaLt(s).provider, 'soa-upload', 'the latest pick is the one used');
  });
  test('a pick dropped because the as-on date changed meanwhile says so on the slot', () => {
    const { store } = reviewed();
    const at = clientPickIdentity(store.get());
    store.dispatch({ type: 'as-on', day: (AS_ON_30_SEP_2026 - 1) as typeof AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT(), at });
    const s = store.get();
    assert.equal(s.clientUploads.soa, null, 'not read');
    assert.equal(soaSlot(s).status, 's.xlsx was not read: the review changed while the file was being read (for example its as-on date). Pick it again.');
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT(), at: clientPickIdentity(store.get()) });
    assert.match(soaSlot(store.get()).status!, /^In use, see the notes\. s\.xlsx, /, 'the notice goes with the next pick');
  });
});

describe('W-63b F1: section 4 marks a holding whose look-through comes from the uploaded statement', () => {
  test('the contributor reads "uploaded statement, 30 Sep 2026 (review as-on date)" (W-95: from the provider and the date the engine gives); the dates note says why; none before or after Remove', () => {
    const { store } = reviewed();
    const vmOf = () => { const s = store.get(); return equityVM(s.lookthrough.result!.scopes.find((x) => x.basis.key === 'family')!, { unit: s.review!.displayUnit }); };
    const before = vmOf();
    assert.ok(before.contributors.every((c) => c.uploadMark === undefined));
    assert.equal(before.uploadNote, undefined);
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    const after = vmOf();
    assert.deepEqual(after.contributors.map((c) => [c.label, c.uploadMark]), [['Alpha', 'uploaded statement, 30 Sep 2026 (review as-on date)']]);
    assert.equal(after.uploadNote, LT_UPLOAD_DATES_TEXT_AS_ON);
    // W-63c N1: the slot's date sentence holds section 4's own cell text, from the same constant, so they cannot drift apart
    assert.ok(soaDateAsOnText(AS_ON_30_SEP_2026).includes(`Section 4 marks a holding that uses one "${after.contributors[0]!.uploadMark}"`));
    assert.ok(SOA_DATE_TEXT.includes(`Section 4 marks a holding that uses one "${LT_UPLOAD_CELL_NO_DATE}"`), SOA_DATE_TEXT);
    assert.ok(!SOA_DATE_TEXT.includes('not recorded'));
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    assert.deepEqual(JSON.stringify(vmOf()), JSON.stringify(before));
  });
});

describe('A15: state rules (KI-001, W-9, the deck picker, the exports)', () => {
  const upload = (store: ReturnType<typeof createStore>) => {
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: 'b.xlsx', bytes: BONDS() });
    assert.ok(store.get().clientUploads.soa?.loaded && store.get().clientUploads.bonds?.loaded);
  };

  test('a new base file (a family switch) clears both uploads and their reports', () => {
    const { store } = reviewed();
    upload(store);
    store.dispatch({ type: 'file-picked', fileName: 'other.xlsx', bytes: BOOK() });
    const s = store.get();
    assert.deepEqual([s.clientUploads.soa, s.clientUploads.bonds, s.clientUploads.merge], [null, null, null]);
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    assert.notEqual(alphaLt(store.get()).provider, 'soa-upload', 'nothing of the previous family stays');
  });

  test('Remove of the base file clears them', () => {
    const { store } = reviewed();
    upload(store);
    store.dispatch({ type: 'remove' });
    assert.deepEqual([store.get().clientUploads.soa, store.get().clientUploads.bonds, store.get().clientUploads.merge], [null, null, null]);
  });

  test('a failed review clears them', () => {
    const w = uploadWiring();
    const { store } = reviewed(w);
    upload(store);
    const compute = w.computeReview;
    w.computeReview = () => { throw new Error('synthetic engine failure'); };
    store.dispatch({ type: 'family-label', label: 'Another Label' });
    w.computeReview = compute;
    const s = store.get();
    assert.equal(s.review, null);
    assert.equal(s.upload.error?.kind, 'review-failed');
    assert.deepEqual([s.clientUploads.soa, s.clientUploads.bonds, s.clientUploads.merge], [null, null, null]);
  });

  test('an upload read or removed moves the review identity (serial) and resets the deck picks, as an as-on change does', () => {
    const { store } = reviewed();
    const pick = () => {
      const plan = deckPlanOf(deckInputsOf(store.get())!);
      const first = effectivePicks(plan, null)[0]!;
      store.dispatch({ type: 'deck-pick', id: first, on: false });
      assert.notEqual(store.get().deckPicks, null, 'a pick stands');
    };
    const s0 = store.get().clientUploads.serial;
    pick();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    assert.equal(store.get().deckPicks, null, 'reset by the upload');
    const s1 = store.get().clientUploads.serial;
    assert.ok(s1 > s0);
    pick();
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    assert.equal(store.get().deckPicks, null, 'reset by Remove');
    assert.ok(store.get().clientUploads.serial > s1);
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    const s2 = store.get().clientUploads.serial;
    assert.equal(s2, s1 + 2, 'exactly one step per change of the records in use');
    store.dispatch({ type: 'remove' });
    const s3 = store.get().clientUploads.serial;
    assert.equal(s3, s2 + 1, 'the clearing by Remove is a change: one step');
    store.dispatch({ type: 'file-picked', fileName: 'b.xlsx', bytes: BOOK() });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    assert.equal(store.get().clientUploads.serial, s3, 'the new family keeps the serial: never back to 0');
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    assert.equal(store.get().clientUploads.serial, s3 + 1);
  });

  test('a deck clicked before an upload is not saved after it (the save check\'s identity holds the serial)', async () => {
    const { w: wiring, store } = reviewed();
    acknowledgeAllCatalogue(store);
    if (!exportGateOf(store.get()).canExport) return assert.fail(`the synthetic review cannot export: ${exportGateOf(store.get()).reasons.join(' ')}`);
    const log = store.get().exportLog.length;
    const p = store.exportFrameDeck({ kind: 'full' });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    const out = await p;
    assert.equal(out.kind, 'stale');
    assert.equal(wiring.last.pptx, null, 'no file saved');
    assert.equal(store.get().exportLog.length, log, 'no audit entry');
  });

  test('the workbook built after an upload carries the uploaded look-through (Equity Analytics: Large 70, Small 20, Others 10); the export gate is the same', async () => {
    const { w, store } = reviewed();
    acknowledgeAllCatalogue(store);
    const gateBefore = exportGateOf(store.get()).canExport;
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    acknowledgeAllCatalogue(store);
    assert.equal(exportGateOf(store.get()).canExport, gateBefore);
    await store.exportWorkbook();
    const rows = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), 'Equity Analytics'));
    const head = rows[0]!;
    const c = (h: string) => head.indexOf(h);
    const mc = rows.filter((r) => r[c(LT_SHEET_HEADERS.block)] === 'Market cap' && String(r[0] ?? '') !== '');
    const got = Object.fromEntries(mc.map((r) => [r[c(LT_SHEET_HEADERS.name)], Math.round((r[c(LT_SHEET_HEADERS.pct)] as number) * 1e6) / 1e6]));
    assert.deepEqual(got, { 'Large Cap': 70, 'Small Cap': 20, Others: 10 });
  });
});

// W-73 (reviews of 7 Dec, H1 and H3): the reviewers' cases through the real reader, the store and section 4. A review holds
// the PMS "Huge PMS" and the PMS "Alpha" (1 Cr each); the statement holds Alpha (40 / 30 / 20 / cash 10) and Huge PMS with the
// case's rows. Hand-worked: 60 + 30 with -1e308 left out adds to 90; 1e-300 reads as 0 and is skipped, so 60 alone adds to 60.
describe('W-73: an impossible total is refused; section 4 prints no absurd figure and no untrue reason', () => {
  const twoBook = () => bookBytes(loadSheetJS(), [
    bookRow({ name: 'Huge PMS', asset: 'Equity', product: 'PMS', mv: CR, folio: 'H1' }),
    bookRow({ name: 'Alpha', asset: 'Equity', product: 'PMS', mv: CR, folio: 'P1' }),
  ]);
  const hugeRows = (holds: unknown[]) => holds.map((h, i) => ['PMS', 'Huge PMS', `Huge Co ${i} Ltd.`, '', h, 'IT', 'INE000000000', 'Large Cap']);
  const run = (holds: unknown[]) => {
    const store = createStore({ wiring: uploadWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'b.xlsx', bytes: twoBook() });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: xlsxOf({ S: [SOA_HEADER, ...hugeRows(holds), ...alphaRows('Alpha')] }) });
    const s = store.get();
    const huge = s.review!.holdings.find((x) => x.instrumentName === 'Huge PMS')!;
    const lt = s.lookthrough.result!.holdings.find((x) => x.holdingId === huge.id)!;
    const vm = soaSlot(s);
    const sec4 = equityVM(s.lookthrough.result!.scopes.find((x) => x.basis.key === 'family')!, { unit: s.review!.displayUnit });
    return { s, lt, vm, sec4 };
  };
  const strings = (x: unknown, out: string[] = []): string[] => {
    if (typeof x === 'string') out.push(x);
    else if (Array.isArray(x)) for (const y of x) strings(y, out);
    else if (x && typeof x === 'object') for (const y of Object.values(x)) strings(y, out);
    return out;
  };
  const ABSURD = /e\+\d|Infinity|NaN|[\d,]{16,}/;
  for (const [label, holds, words] of [
    ['1e308 + 1e308', [1e308, 1e308], /adds to more than 1,000%/],
    ['9e307 + 9e307', [9e307, 9e307], /adds to more than 1,000%/],
    ['2e300', [2e300], /more than 1,000%/],
    ['5e20 + 6e20', [5e20, 6e20], /more than 1,000%/],
    ['600 + 500', [600, 500], /more than 1,000%/],
  ] as Array<[string, unknown[], RegExp]>) {
    test(`${label}: Huge PMS is refused on the slot with a true reason; the holding does not use it; section 4 prints no absurd figure and no "analytics record" reason`, () => {
      const { lt, vm, sec4 } = run(holds);
      const refused = note(vm, 'unreadable')!;
      assert.equal(refused.length, 1);
      assert.match(refused[0]!, /^Huge PMS: /);
      assert.match(refused[0]!, words);
      assert.notEqual(lt.provider, 'soa-upload', 'the holding takes nothing from the refused scheme');
      assert.ok(!note(vm, 'use')!.some((l) => l.startsWith('Huge PMS')), 'never "used by" for a refused scheme');
      assert.equal(vm.chip, 'In use, see the notes', 'Alpha is used; a refused scheme is in the notes');
      assert.equal(note(vm, 'counts')![0], '2 schemes found on the sheet "S": 1 used by a holding of this review, 0 read but not used, 1 refused. 4 rows read into the schemes not refused.');
      const shown = [...strings(vm), ...strings(sec4)];
      assert.ok(!shown.some((t) => ABSURD.test(t)), shown.filter((t) => ABSURD.test(t)).join(' | '));
      assert.ok(!shown.some((t) => /analytics record of this scheme gives no/.test(t)), 'no untrue reason');
    });
  }
  test('600 + 400 (exactly 1,000): accepted and used; the not-100 line states 1,000.00% plainly', () => {
    const { lt, vm } = run([600, 400]);
    assert.equal(lt.provider, 'soa-upload');
    assert.equal(note(vm, 'unreadable'), null);
    assert.match(note(vm, 'not-100')!.find((l) => l.startsWith('Huge PMS'))!, /the rows add to 1,000\.00%, more than 100%/);
  });
  test('-1e308 beside 60 and 30: accepted on 60 + 30 = 90 (market cap shares of 90), the negative row said on the slot', () => {
    const { lt, vm, sec4 } = run([60, 30, -1e308]);
    assert.equal(lt.provider, 'soa-upload');
    assert.deepEqual(Object.fromEntries((lt.equity?.marketCap ?? []).map((r) => [r.label, Math.round(r.pct * 1e6) / 1e6])), { 'Large Cap': 100 });
    assert.deepEqual(note(vm, 'negative'), ['Huge PMS: 1 row with a negative Holding(%) was left out.']);
    assert.match(note(vm, 'not-100')!.find((l) => l.startsWith('Huge PMS'))!, /the rows add to 90\.00%/);
    assert.ok(![...strings(vm), ...strings(sec4)].some((t) => ABSURD.test(t)));
  });
  test('1e-300 beside 60: the tiny row reads as 0 and is skipped as zero; Huge PMS reads 60; no negative note', () => {
    const { lt, vm } = run([1e-300, 60]);
    assert.equal(lt.provider, 'soa-upload');
    assert.equal(note(vm, 'negative'), null);
    assert.match(note(vm, 'not-100')!.find((l) => l.startsWith('Huge PMS'))!, /the rows add to 60\.00%/);
  });
});

describe('W-73: the slot never says "In use" for a scheme nothing draws weight from; counts add up', () => {
  test('a holding that matches an uploaded scheme but takes no weight from it: the scheme is listed not used, with the reason; chip not "In use"', () => {
    const w = uploadWiring();
    const inner = w.lookthrough!;
    // the engine path that gave a holding the upload's name and no weight (the 1e308 case before W-73), forced here
    w.lookthrough = (review, overrides, uploads) => {
      const r = inner(review, overrides, uploads);
      return { ...r, holdings: r.holdings.map((h) => (h.provider === 'soa-upload' ? { ...h, equity: null, debt: null } : h)) };
    };
    const { store } = reviewed(w);
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: STATEMENT() });
    const vm = soaSlot(store.get());
    assert.equal(vm.chip, 'Read, not used by any holding');
    assert.ok(!vm.status!.startsWith('In use'));
    assert.deepEqual(note(vm, 'use'), ['No holding of this review uses an uploaded scheme.']);
    assert.equal(note(vm, 'unused')![0], 'Alpha: matched by the holding Alpha, but its record gives that holding no equity or debt weight, so the holding takes nothing from it.');
    assert.equal(note(vm, 'counts')![0], '3 schemes found on the sheet "Statement": 0 used by a holding of this review, 3 read but not used, 0 refused. 8 rows read into the schemes not refused.');
  });
  test('counts: schemes read = used + not used + refused, with every kind present', () => {
    const { store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: xlsxOf({ S: [SOA_HEADER, ...alphaRows('Alpha'),
      ...twoRows('Beta AIF', 25, 75), ...twoRows('Odd AIF', 0.3, 0.3), ...twoRows('Big AIF', 600, 500)] }) });
    const line = note(soaSlot(store.get()), 'counts')![0]!;
    assert.equal(line, '4 schemes found on the sheet "S": 1 used by a holding of this review, 1 read but not used, 2 refused. 6 rows read into the schemes not refused.');
    const [all, used, notUsed, refused] = line.match(/\d+/g)!.map(Number);
    assert.equal(all, used! + notUsed! + refused!);
  });
  test('W-73b B1: the reviewer\'s input (the review holds Alpha; the file holds Alpha and Zeta PMS 60 / 40): every word of the counts line is true', () => {
    const { store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: xlsxOf({ S: [SOA_HEADER, ...alphaRows('Alpha'), ...twoRows('Zeta PMS', 60, 40, 'PMS')] }) });
    const vm = soaSlot(store.get());
    assert.deepEqual(note(vm, 'counts'), ['2 schemes found on the sheet "S": 1 used by a holding of this review, 1 read but not used, 0 refused. 6 rows read into the schemes not refused.', 'No row skipped.']);
  });
  test('W-73b: "No row skipped." is never shown beside a refused scheme whose rows were skipped; the heading of refused schemes says "refused"', () => {
    const { store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: xlsxOf({ S: [SOA_HEADER, ...alphaRows('Alpha'), ...twoRows('All Neg AIF', -1, -2)] }) });
    const vm = soaSlot(store.get());
    assert.deepEqual(note(vm, 'counts'), ['2 schemes found on the sheet "S": 1 used by a holding of this review, 0 read but not used, 1 refused. 4 rows read into the schemes not refused.', 'No row skipped in the schemes not refused.']);
    assert.equal(vm.notes.find((n) => n.id === 'unreadable')!.heading, 'Schemes refused (nothing of them is used)');
  });
  test('W-73b: a scheme name is cut at 120 characters in a slot sentence', () => {
    const { store } = reviewed();
    const long = 'L'.repeat(150) + ' AIF';
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: xlsxOf({ S: [SOA_HEADER, ...alphaRows('Alpha'),
      ['AIF', long, 'A Ltd.', '', 70, 'IT', 'INE000000000', 'Large Cap'], ['AIF', long, 'B Ltd.', '', 30, 'IT', 'INE000000000', 'Large Cap'], ['AIF', long, 'C Ltd.', '', -5, 'IT', 'INE000000000', 'Large Cap']] }) });
    const vm = soaSlot(store.get());
    assert.deepEqual(note(vm, 'negative'), ['L'.repeat(120) + '... (154 characters): 1 row with a negative Holding(%) was left out.']);
    assert.ok(!JSON.stringify(vm.notes).includes('L'.repeat(121)), 'cut in every note');
  });
  test('negative rows on the slot: singular and plural; the small-value note for 50, 0.3, 0.2, not for 50, 49.5, 0.5', () => {
    const { store } = reviewed();
    const neg = (scheme: string, holds: number[]) => holds.map((h, i) => ['AIF', scheme, `N${i} Ltd.`, '', h, 'IT', 'INE000000000', 'Large Cap']);
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 's.xlsx', bytes: xlsxOf({ S: [SOA_HEADER, ...alphaRows('Alpha'),
      ...neg('One Neg AIF', [70, 40, -10]), ...neg('Two Neg AIF', [80, 20, -3, -2]), ...neg('Small AIF', [50, 0.3, 0.2]), ...neg('Whole AIF', [50, 49.5, 0.5]), ...neg('All Neg AIF', [-1, -2])] }) });
    const vm = soaSlot(store.get());
    assert.deepEqual(note(vm, 'negative'), ['One Neg AIF: 1 row with a negative Holding(%) was left out.', 'Two Neg AIF: 2 rows with a negative Holding(%) were left out.']);
    assert.deepEqual(note(vm, 'small'), ['Small AIF: the rows add to 50.50%; if the values under 1 were typed as fractions they would add to about 100%. They were read as percentages as typed: check the Holding(%) column.']);
    assert.deepEqual(note(vm, 'unreadable'), ['All Neg AIF: no row with a usable holding: 2 rows have a negative Holding(%).']);
  });
  test('a file whose every scheme has no usable row: the refusal details say how many rows were negative and what a usable row is', () => {
    const { store } = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'neg.xlsx', bytes: xlsxOf({ S: [SOA_HEADER, ['PMS', 'Neg PMS', 'Hedge Ltd.', '', -10, 'Bank', 'INE000000000', 'Large Cap']] }) });
    const r = soaSlot(store.get()).refusal!;
    assert.deepEqual(r.details, ['Neg PMS: no row with a usable holding: 1 row has a negative Holding(%)', 'A row is not usable when its Holding(%) is blank, not a number, zero or negative.']);
  });
});

describe('W-188 (D215): a bond held directly takes the bonds file, through the store', () => {
  const BOND_BOOK = (): Uint8Array => bookBytes(loadSheetJS(), [bookRow({ name: 'Alpha', asset: 'Equity', product: 'PMS', mv: CR, folio: 'P1' }),
    bookRow({ name: 'HDFC Bank NCD 2030', asset: 'Debt', product: 'NCD', mv: CR, folio: 'N1' })]);
  const fresh = () => {
    const store = createStore({ wiring: uploadWiring(), prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: BOND_BOOK() });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'accept' });
    assert.ok(store.get().review);
    return store;
  };
  const bondLt = (s: AppState) => {
    const h = s.review!.holdings.find((x) => x.instrumentName === 'HDFC Bank NCD 2030')!;
    return s.lookthrough.result!.holdings.find((x) => x.holdingId === h.id)!;
  };
  const pick = (store: ReturnType<typeof fresh>, kind: 'soa' | 'bonds') =>
    store.dispatch({ type: 'client-upload-picked', kind, fileName: `${kind}.xlsx`, bytes: kind === 'soa' ? STATEMENT() : BONDS() });

  test('the bond reads the file (60 / 40), dated with the review\'s as-on date; the slot names its holding; order and Remove', () => {
    const a = fresh();
    const none = JSON.stringify(a.get().lookthrough.result);
    assert.equal(bondLt(a.get()).provider, 'none');
    pick(a, 'soa');
    const soaOnly = JSON.stringify(a.get().lookthrough.result);
    pick(a, 'bonds');
    const lt = bondLt(a.get());
    assert.deepEqual([lt.provider, lt.debt!.weightPct, Object.fromEntries(lt.debt!.ratings.map((r) => [r.label, r.pct]))], ['bonds-upload', 100, { 'CRISIL AAA': 60, 'ICRA AA+': 40 }]);
    const b = fresh();
    pick(b, 'bonds');
    pick(b, 'soa');
    assert.equal(JSON.stringify(b.get().lookthrough.result), JSON.stringify(a.get().lookthrough.result), 'the order of loading does not matter');
    const s = a.get();
    const vm = clientUploadSlotView('bonds', s.clientUploads.bonds, { baseAccepted: true, merge: s.clientUploads.merge, lookthrough: s.lookthrough.result, lookthroughError: null, holdings: s.review!.holdings });
    assert.equal(vm.chip, 'In use, see the notes');
    assert.equal(vm.notes.find((n) => n.id === 'use')!.lines[1], 'HDFC Bank NCD 2030: used by HDFC Bank NCD 2030.');
    const debt = debtVM(s.lookthrough.result!.scopes.find((x) => x.basis.key === 'family')!, { unit: s.review!.displayUnit });
    assert.deepEqual(debt.contributors.map((c) => c.uploadMark), [`${LT_UPLOAD_MARK}, 30 Sep 2026${LT_UPLOAD_SUFFIX_AS_ON}`]);
    a.dispatch({ type: 'client-upload-remove', kind: 'bonds' });
    assert.equal(JSON.stringify(a.get().lookthrough.result), soaOnly, 'Remove gives back the look-through without the file');
    a.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    assert.equal(JSON.stringify(a.get().lookthrough.result), none);
  });
});
