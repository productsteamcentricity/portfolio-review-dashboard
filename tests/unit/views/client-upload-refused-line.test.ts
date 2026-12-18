// covers: E-09 U-11 KI-383 KI-412
// W-94: the line names each refused scheme as the slot's note does (cleaned, cut at 120 code points, quoted; five then "and K
// more"); on screen only: the workbook and a deck carry no refused name.
// W-78: section 4's one line about a refused client statement (app/src/views/client-upload-report.ts refusedUploadLine, printed by
// app/src/ui/sections/s4-analytics.tsx as #lt-upload-refused). Its counts are the slot's own (the 'counts' note of section 1 for
// the same input); no statement, a bonds file alone, a statement read with no scheme refused, Remove, a new base file or no
// review: no line. Through the real store: a dated statement read, then a second file in the slot refused: the slot says the
// earlier file is no longer used either, the typed date is cleared, and the whole-file line prints. Synthetic rows only.
// Section 4 itself is rendered with the real store's state (render-tsx), to check the element is there or absent.

import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { LoadedSoa } from '../../../app/src/ingest/soa-lookthrough.ts';
import type { ClientSheetJS } from '../../../app/src/ingest/client-workbook.ts';
import type { AppState, Store } from '../../../app/src/ui/store.ts';
import type { NodeWiring } from '../../helpers/node-wiring.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import { readSoaLookthrough, loadSoaLookthrough } from '../../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds } from '../../../app/src/ingest/bonds.ts';
import { uploadDateOf, withClientUploads } from '../../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { lookthroughSourcesFrom, ratingMapForLookthrough } from '../../../app/src/data/lookthrough-sources.ts';
import { AMC_CAP_PCT } from '../../../app/src/engine/aggregate/amc.ts';
import {
  KEPT_NOTHING, REFUSED_UPLOAD_WHOLE_TEXT, REPLACED_TEXT, UNREADABLE_REFUSAL, clientUploadSlotView, refusedUploadLine, sameNameAsEmbedded, tooLargeRefusal,
} from '../../../app/src/views/client-upload-report.ts';
import { plural } from '../../../app/src/views/format.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import { AS_ON_30_SEP_2026, FILE_BLOCK_TEXT, nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { SOA_HEADER, alphaRows, bondsFile, soaRow, twoRows } from '../../fixtures/make-client-uploads.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { slideInventory } from '../../helpers/slide-inventory.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const WHERE = '(the reasons are in the slot "PMS/AIF statement (look-through)" in section 1)';

function soaLoaded(rows: unknown[][]): LoadedSoa {
  const r = readSoaLookthrough(rows);
  assert.ok(r.ok);
  return { fileName: 's.xlsx', bytes: 100, sha256: '0'.repeat(64), sheet: 'Statement', records: r.ok ? r.records : {}, report: r.ok ? r.report : (null as never) };
}
const slot = (loaded: LoadedSoa | null, error: ReturnType<typeof tooLargeRefusal> | null = null, replacedAccepted?: boolean) =>
  ({ fileName: 'client file.xlsx', size: 2048, loaded, error, ...(replacedAccepted ? { replacedAccepted } : {}) });
const KILO = soaRow({ cat: 'Mutual Fund', scheme: 'Kilo MF', company: 'Kilo Ltd.', hold: 100 }); // refused: neither PMS nor AIF
const ONE_OF_THREE = [SOA_HEADER, ...alphaRows('Alpha'), ...twoRows('Beta AIF', 50, 50), ...twoRows('Odd AIF', 0.3, 0.3)];
const TWO_OF_THREE = [SOA_HEADER, ...alphaRows('Alpha'), ...twoRows('Odd AIF', 0.3, 0.3), KILO];
/** The slot's own counts note for the same input (section 1). */
const countsOf = (loaded: LoadedSoa): string => clientUploadSlotView('soa', slot(loaded), { baseAccepted: true, merge: null, lookthrough: null, lookthroughError: null, holdings: [] })
  .notes.find((n) => n.id === 'counts')!.lines[0]!;
/** W-94: the slot's "Schemes refused" note for the same input. */
const refusedNote = (loaded: LoadedSoa): readonly string[] => clientUploadSlotView('soa', slot(loaded), { baseAccepted: true, merge: null, lookthrough: null, lookthroughError: null, holdings: [] })
  .notes.find((n) => n.id === 'unreadable')!.lines;
/** W-94: `read` schemes read and the named schemes refused (each neither PMS nor AIF), in that order. */
const READ3 = [...alphaRows('Alpha'), ...twoRows('Beta AIF', 50, 50), ...twoRows('Gamma AIF', 50, 50)];
const refusedMf = (name: string): unknown[] => soaRow({ cat: 'Mutual Fund', scheme: name, company: 'Kilo Ltd.', hold: 100 });
const withRefused = (names: readonly string[], read: unknown[][] = READ3): LoadedSoa => soaLoaded([SOA_HEADER, ...read, ...names.map(refusedMf)]);
const cp = (...c: number[]): string => String.fromCodePoint(...c);
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map((x) => `${x} Synthetic MF`);
/** The line for `loaded` is `expected`; its count is the slot's refused count; the names it lists (as shown, unquoted) plus
 * "and K more" are that many; each is the name the slot's note prints at the same place. */
function agrees(loaded: LoadedSoa, shownNames: readonly string[], expected: string): void {
  const line = refusedUploadLine(slot(loaded))!;
  assert.equal(line, expected);
  const n = loaded.report.unreadable.length;
  assert.ok(line.startsWith(`${n} of ${plural(loaded.report.schemesRead + n, 'scheme', 'schemes')} found`), line);
  const more = n > 5 ? n - 5 : 0;
  assert.equal(shownNames.length + more, n, 'names listed and "more" add to the count');
  assert.equal(line.includes(` and ${more} more. None`), more > 0, '"and K more" only past five');
  const note = refusedNote(loaded);
  assert.equal(note.length, n, 'the slot lists every refused scheme');
  shownNames.forEach((x, i) => { assert.ok(note[i]!.startsWith(`${x}: `), `${x}: the slot's name at place ${i + 1}`); assert.ok(line.includes(`"${x}"`), `${x} quoted in the line`); });
}

describe('the line from the slot\'s report (pure)', () => {
  test('a) no statement: no line', () => {
    assert.equal(refusedUploadLine(null), null);
  });
  test('b) a statement read with no scheme refused: no line', () => {
    assert.equal(refusedUploadLine(slot(soaLoaded([SOA_HEADER, ...alphaRows('Alpha'), ...twoRows('Beta AIF', 50, 50)]))), null);
  });
  test('c) 3 found, 1 refused: the hand-worked line, its numbers those of the slot\'s counts note', () => {
    const loaded = soaLoaded(ONE_OF_THREE);
    assert.equal(refusedUploadLine(slot(loaded)), `1 of 3 schemes found in the uploaded statement was refused: "Odd AIF". None of its rows in the statement is used ${WHERE}.`);
    assert.match(countsOf(loaded), /^3 schemes found on the sheet "Statement": .*, 1 refused\./);
  });
  test('d) 3 found, 2 refused: "were", "them", the names in the slot\'s order', () => {
    const loaded = soaLoaded(TWO_OF_THREE);
    assert.equal(refusedUploadLine(slot(loaded)), `2 of 3 schemes found in the uploaded statement were refused: "Odd AIF" and "Kilo MF". None of their rows in the statement is used ${WHERE}.`);
    assert.deepEqual(refusedNote(loaded).map((l) => l.split(':')[0]), ['Odd AIF', 'Kilo MF'], 'the slot\'s note, same order');
    assert.match(countsOf(loaded), /^3 schemes found on the sheet "Statement": .*, 2 refused\./);
  });
  test('e) the whole file refused (unreadable, too large, with or without replacedAccepted): the whole-file line', () => {
    const whole = `The uploaded statement was refused: nothing of it is used ${WHERE}.`;
    assert.equal(REFUSED_UPLOAD_WHOLE_TEXT, whole);
    for (const s of [slot(null, UNREADABLE_REFUSAL), slot(null, tooLargeRefusal(41943041)), slot(null), slot(null, UNREADABLE_REFUSAL, true), slot(null, tooLargeRefusal(41943041), true)]) {
      assert.equal(refusedUploadLine(s), whole);
    }
  });
  test('no en or em dash in any line', () => {
    for (const l of [REFUSED_UPLOAD_WHOLE_TEXT, refusedUploadLine(slot(soaLoaded(ONE_OF_THREE)))!, refusedUploadLine(slot(soaLoaded(TWO_OF_THREE)))!,
      ...[3, 5, 6, 7].map((k) => refusedUploadLine(slot(withRefused(LETTERS.slice(0, k))))!)]) {
      assert.ok(![0x2013, 0x2014].some((c) => l.includes(String.fromCodePoint(c))), l);
    }
  });
});

// ---- W-94: the line names each refused scheme (the owner's ruling of 8 Dec 2026, "Name the schemes (Recommended)") ---------
describe('W-94: the refused schemes named, as the slot names them', () => {
  const L = LETTERS;
  test('3 refused: "A", "B" and "C"; 5 refused: all five', () => {
    agrees(withRefused(L.slice(0, 3)), L.slice(0, 3),
      `3 of 6 schemes found in the uploaded statement were refused: "${L[0]}", "${L[1]}" and "${L[2]}". None of their rows in the statement is used ${WHERE}.`);
    agrees(withRefused(L.slice(0, 5)), L.slice(0, 5),
      `5 of 8 schemes found in the uploaded statement were refused: "${L[0]}", "${L[1]}", "${L[2]}", "${L[3]}" and "${L[4]}". None of their rows in the statement is used ${WHERE}.`);
  });
  test('6 of 9 and 7 of 9: the first five, then "and K more"; the slot still lists all of them', () => {
    agrees(withRefused(L.slice(0, 6)), L.slice(0, 5),
      `6 of 9 schemes found in the uploaded statement were refused: "${L[0]}", "${L[1]}", "${L[2]}", "${L[3]}", "${L[4]}" and 1 more. None of their rows in the statement is used ${WHERE}.`);
    agrees(withRefused(L.slice(0, 7), READ3.slice(0, 6)), L.slice(0, 5),
      `7 of 9 schemes found in the uploaded statement were refused: "${L[0]}", "${L[1]}", "${L[2]}", "${L[3]}", "${L[4]}" and 2 more. None of their rows in the statement is used ${WHERE}.`);
  });
  test('a name of 130 and of 200 code points: cut as the slot cuts it, inside the quotes', () => {
    for (const len of [130, 200]) {
      const name = `Long${'x'.repeat(len - 4)}`;
      const shownName = `${name.slice(0, 120)}... (${len} characters)`;
      agrees(withRefused([name]), [shownName], `1 of 4 schemes found in the uploaded statement was refused: "${shownName}". None of its rows in the statement is used ${WHERE}.`);
    }
  });
  test('a control character, a zero-width space, a right-to-left mark and a double space are cleaned as the slot cleans them', () => {
    const name = `Hostile${cp(0x07)} Zero${cp(0x200b)}Width${cp(0x200f)}  MF`;
    agrees(withRefused([name]), ['Hostile ZeroWidth MF'], `1 of 4 schemes found in the uploaded statement was refused: "Hostile ZeroWidth MF". None of its rows in the statement is used ${WHERE}.`);
  });
  test('a name holding a double quote and one ending in "." (amendment 3): the closing quote and the full stop stay', () => {
    agrees(withRefused(['Quote "Q" MF', 'X Ltd.']), ['Quote "Q" MF', 'X Ltd.'],
      `2 of 5 schemes found in the uploaded statement were refused: "Quote "Q" MF" and "X Ltd.". None of their rows in the statement is used ${WHERE}.`);
  });
  test('names the same once cleaned print each time, as in the slot\'s note; a name empty once cleaned prints ""; markup is text', () => {
    agrees(withRefused(['Dup MF', `Dup${cp(0x200b)} MF`, 'Dup  MF']), ['Dup MF', 'Dup MF', 'Dup MF'],
      `3 of 6 schemes found in the uploaded statement were refused: "Dup MF", "Dup MF" and "Dup MF". None of their rows in the statement is used ${WHERE}.`);
    agrees(withRefused([cp(0x200b, 0x200f)]), [''], `1 of 4 schemes found in the uploaded statement was refused: "". None of its rows in the statement is used ${WHERE}.`);
    agrees(withRefused(['<b>x</b>']), ['<b>x</b>'], `1 of 4 schemes found in the uploaded statement was refused: "<b>x</b>". None of its rows in the statement is used ${WHERE}.`);
  });
  test('the whole file refused names no scheme (unchanged)', () => {
    assert.equal(refusedUploadLine(slot(null, UNREADABLE_REFUSAL)), REFUSED_UPLOAD_WHOLE_TEXT);
    assert.ok(!REFUSED_UPLOAD_WHOLE_TEXT.includes('of them'));
  });
});

// ---- through the real store, and section 4 rendered ----------------------------------------------------------------------
const X = loadSheetJS() as unknown as { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function xlsxOf(sheets: Record<string, unknown[][]>): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const [n, rows] of Object.entries(sheets)) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(rows), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}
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
const BOOK = (): Uint8Array => bookBytes(loadSheetJS(), [
  bookRow({ name: 'Alpha', asset: 'Equity', product: 'PMS', mv: 1e7, folio: 'P1', client: 'Sample Client A', dist: 'Centricity' }),
] as BookRow[]);
function accept(store: Store): void {
  store.dispatch({ type: 'file-picked', fileName: 'book.xlsx', bytes: BOOK() });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' });
}
function reviewed(): Store {
  const store = createStore({ wiring: uploadWiring(), prefs: memoryPrefs().prefs, logos: [] });
  accept(store);
  assert.ok(store.get().review, 'the review is accepted');
  return store;
}
const S4 = (await loadTsx(path.join(REPO, 'tests', 'helpers', 'analytics-entry.tsx'))) as { options: Record<string, unknown>; S4Analytics: (p: unknown) => unknown };
const shown = (store: Store, s: AppState = store.get()) => render(S4.S4Analytics({ store, state: s }), S4.options);
const lineOf = (store: Store): string | null => shown(store).byId.get('lt-upload-refused') ?? null;
const slotOf = (s: AppState) => clientUploadSlotView('soa', s.clientUploads.soa, {
  baseAccepted: s.review !== null, merge: s.clientUploads.merge, lookthrough: s.lookthrough.result, lookthroughError: s.lookthrough.error, holdings: s.review?.holdings ?? [], soaDate: s.clientUploads.soaDate,
});

describe('section 4 rendered from the real store', () => {
  test('a) no statement, or a bonds file alone: no element, and section 4 is the same as with no upload', () => {
    const store = reviewed();
    const before = shown(store).text;
    assert.equal(lineOf(store), null);
    store.dispatch({ type: 'client-upload-picked', kind: 'bonds', fileName: 'bonds.xlsx', bytes: xlsxOf({ Bonds: bondsFile() }) });
    assert.ok(store.get().clientUploads.bonds?.loaded, 'the bonds file is read');
    assert.equal(lineOf(store), null);
    assert.equal(shown(store).text, before);
  });
  test('b) a statement read with no scheme refused: no element', () => {
    const store = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: xlsxOf({ Statement: [SOA_HEADER, ...alphaRows('Alpha')] }) });
    assert.ok(store.get().clientUploads.soa?.loaded);
    assert.equal(lineOf(store), null);
  });
  test('c) 1 of 3 refused: the line prints, once, with the slot\'s counts; Remove, a new base file and no review clear it', () => {
    const store = reviewed();
    const pick = () => store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: xlsxOf({ Statement: ONE_OF_THREE }) });
    pick();
    const line = `1 of 3 schemes found in the uploaded statement was refused: "Odd AIF". None of its rows in the statement is used ${WHERE}.`;
    assert.equal(lineOf(store), line);
    assert.equal(shown(store).text.split(line).length, 2, 'printed once');
    assert.match(slotOf(store.get()).notes.find((n) => n.id === 'counts')!.lines[0]!, /^3 schemes found on the sheet "Statement": .*, 1 refused\./);
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    assert.equal(lineOf(store), null, 'Remove');
    pick();
    assert.equal(lineOf(store), line);
    accept(store); // a new base file: the slot is cleared
    assert.equal(store.get().clientUploads.soa, null);
    assert.equal(lineOf(store), null, 'a new base file');
    pick();
    assert.equal(lineOf(store), line);
    store.dispatch({ type: 'remove' }); // no review: section 4 says only "nothing to show yet"
    assert.equal(store.get().review, null);
    assert.equal(lineOf(store), null, 'no review');
  });
  test('e) a dated statement read, then a second file in the slot refused: the slot and the line agree, the date is cleared', () => {
    const store = reviewed();
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: xlsxOf({ Statement: [SOA_HEADER, ...alphaRows('Alpha')] }) });
    store.dispatch({ type: 'client-upload-date', day: AS_ON_30_SEP_2026 });
    assert.equal(store.get().clientUploads.soaDate, AS_ON_30_SEP_2026, 'the date is typed');
    assert.equal(lineOf(store), null);
    store.dispatch({ type: 'client-upload-failed', kind: 'soa', fileName: 'second.xlsx', size: 2048, why: 'unreadable' });
    const s = store.get();
    assert.equal(s.clientUploads.soaDate ?? null, null, 'the refused file cleared the typed date');
    const vm = slotOf(s);
    assert.equal(vm.chip, 'Refused');
    assert.equal(vm.refusal!.kept, `${KEPT_NOTHING} ${REPLACED_TEXT}`, 'the slot: the earlier file is no longer used either');
    assert.equal(lineOf(store), REFUSED_UPLOAD_WHOLE_TEXT);
    // true of the review: no holding of section 4 uses the uploaded statement any more
    assert.ok(!(s.lookthrough.result?.holdings ?? []).some((h) => h.provider === 'soa-upload'), 'no holding reads the statement');
    // a file too large in its place: the same line
    store.dispatch({ type: 'client-upload-failed', kind: 'soa', fileName: 'big.xlsx', size: 41943041, why: 'too-large' });
    assert.equal(lineOf(store), REFUSED_UPLOAD_WHOLE_TEXT);
  });
});

// ---- W-94: the names reach the page only as escaped text, and no export carries them ----------------------------------------
type VN = { type: unknown; props: Record<string, unknown> };
const escHtml = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** An HTML serialiser escaping text as Preact does; a raw sink (dangerouslySetInnerHTML) is written raw, as a browser gets it. */
function html(n: unknown): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return escHtml(String(n));
  if (Array.isArray(n)) return n.map(html).join('');
  const v = n as VN;
  if (typeof v.type === 'function') return html((v.type as (p: unknown) => unknown)(v.props));
  const raw = v.props.dangerouslySetInnerHTML as { __html?: string } | undefined;
  return `<${String(v.type)}${typeof v.props.id === 'string' ? ` id="${v.props.id}"` : ''}>${raw ? String(raw.__html ?? '') : html(v.props.children)}</${String(v.type)}>`;
}

describe('W-94: section 4 rendered, and the exports', () => {
  test('a name of markup and a name of 200 code points print as escaped text in #lt-upload-refused', () => {
    const store = reviewed();
    const long = `Long${'y'.repeat(196)}`;
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: xlsxOf({ Statement: [SOA_HEADER, ...alphaRows('Alpha'), refusedMf('<b>x</b>'), refusedMf(long)] }) });
    const cut = `${long.slice(0, 120)}... (200 characters)`;
    assert.equal(lineOf(store), `2 of 3 schemes found in the uploaded statement were refused: "<b>x</b>" and "${cut}". None of their rows in the statement is used ${WHERE}.`);
    const out = html(S4.S4Analytics({ store, state: store.get() }));
    const p = /<p id="lt-upload-refused">(.*?)<\/p>/.exec(out);
    assert.ok(p, 'the line is printed');
    assert.ok(p[1]!.includes('refused: "&lt;b&gt;x&lt;/b&gt;" and "'), p[1]);
    assert.ok(!out.includes('<b>x</b>') && !out.includes('<b>'), 'the markup is never an element');
    assert.ok(!p[1]!.includes(long), 'the 200-character name is cut');
  });
  test('the workbook and a deck with a refused scheme "Odd AIF": the name is in no cell, no slide and no part of either file', async () => {
    const w = uploadWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    accept(store);
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: xlsxOf({ Statement: ONE_OF_THREE }) });
    assert.match(lineOf(store) ?? '', /refused: "Odd AIF"\./, 'the screen names it');
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const book = readXlsx(w.last.xlsx!.bytes);
    assert.ok(book.sheets.length > 0);
    for (const sh of book.sheets) assert.ok(!JSON.stringify(sheetTable(sheetByName(book, sh.name))).includes('Odd AIF'), `sheet ${sh.name}`);
    assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
    const slides = (await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip)).slides;
    assert.ok(slides.length > 0);
    for (const sl of slides) {
      assert.ok(![...sl.shapes.map((o) => o.text), ...sl.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), sl.notes].join('\n').includes('Odd AIF'));
    }
    const JSZip = loadPptxGenJS().JSZip as unknown as { loadAsync(b: Uint8Array): Promise<{ files: Record<string, { dir: boolean; async(t: 'string'): Promise<string> }> }> };
    for (const bytes of [w.last.xlsx!.bytes, w.last.pptx!.bytes]) {
      const zip = await JSZip.loadAsync(bytes);
      for (const [name, f] of Object.entries(zip.files)) if (!f.dir) assert.ok(!(await f.async('string')).includes('Odd AIF'), name);
    }
  });
});
