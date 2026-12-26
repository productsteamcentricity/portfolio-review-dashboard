// covers: W-9 U-50 BR-14.1 KI-001 M1.4
// Workflow W-9 (load the next family in the same session) end to end through the real store, one journey: family 1 "Zulu"
// with every input the analyst can give it, its three files, then family 2 "Yankee" in the same store, its three files, and
// an export of family 1 overtaken by the switch. Synthetic files only (tests/helpers/two-families.ts): every name, folio,
// file name and typed text of a family starts with its marker (ZQ1- or zq1-, ZY2- or zy2-), so a marker found is a leak.
//
// The document's words, docs/new-build/08-regression-test-plan.md section 3.1, row W-9:
//   "| W-9 Load the next family in the same session | `w-09-family-switch.test.ts` | nothing of the first family in screen
//    state, browser storage, deck or workbook (including embedded chart workbooks and notes) | M1.4 (grows each milestone) |"
// Code and document agree on what is reset; where the code keeps something across the switch BY DESIGN (it is not family
// data) the test asserts that it stays and that it carries no marker (the last describe). The workbook and decks are read as
// zip/XML (tests/helpers/unzip.ts, xlsx-read.ts, slide-inventory.ts), never by Excel or PowerPoint.
//
// Known answers by hand: the typed statement date 17 Aug 2026 is day 20682 and Excel serial 46251 (helper's comment); the two
// families share no rupee value (ZULU.values and YANKEE.values differ in every place). Assertions are on the planted markers
// and on structure, never on a generated sentence, an index figure or a line of section 4 other than the upload mark.
// Each step is its own test; the steps share one store, in order (node:test runs a file's tests one after the other).

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, Store } from '../../app/src/ui/store.ts';
import { createStore, clientPickIdentity, uploadsInUseOf, EXPORT_STALE, NO_CLIENT_UPLOADS } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { ymdToDay, dayToIso } from '../../app/src/engine/dates.ts';
import { auditNameLeaks } from '../../app/src/services/audit-log.ts';
import { DEFAULT_FAMILY_LABEL, workbookFileName } from '../../app/src/views/labels.ts';
import { SHEETS } from '../../app/src/exports/xlsx/sheet-names.ts';
import { compositionFor, observationsVM } from '../../app/src/views/observations-vm.ts';
import { equityVM, LT_UPLOAD_MARK } from '../../app/src/views/lookthrough.ts';
import { PREF_PREFIX } from '../../app/src/services/storage.ts';
import {
  YANKEE, ZULU, ZQ1_CLIENT_LABEL, ZQ1_DAY, ZQ1_DAY_SERIAL, ZQ1_DAY_TEXT, ZQ1_EDIT_TEXT, ZQ1_FAMILY_LABEL, ZQ1_IRR_FILE, ZQ1_STATEMENT_FILE,
  MONITORS, baseBytes, bookText, deckText, familyWiring, fileHits, hits, irrBytes, pack, pageLogos, screenerPort, shaOf, statementBytes,
  type BookText, type DeckText, type Saved,
} from '../helpers/two-families.ts';

const AS_ON = ymdToDay(2026, 9, 30)!;
const LOGO_KEY = `${PREF_PREFIX}logo-2`;

// ---- the session: one store, the page's built-in logos, browser storage and the Screener store in memory ---------------------
const { w, saved } = familyWiring();
const prefs = memoryPrefs();
const scr = screenerPort();
const logos = pageLogos();
const store: Store = createStore({ wiring: w, prefs: prefs.prefs, logos, screener: scr.port });

const Z_BASE = baseBytes(ZULU);
const Y_BASE = baseBytes(YANKEE);
const Z_IRR = irrBytes(ZULU);
const Z_SOA = statementBytes(ZULU);
const PACK = pack('2026-11-15');

/** Every text marker of family 1: the prefixes of its invented names and file names, the SHA-256 of each of its three files,
 * and the typed date as the screen prints it and as ISO text. The numbers: the typed day, its Excel serial, the rupee values. */
const F1_TEXT = ['ZQ1-', 'zq1-', 'ZQ1_', shaOf(Z_BASE), shaOf(Z_IRR), shaOf(Z_SOA), ZQ1_DAY_TEXT, dayToIso(ZQ1_DAY as never)];
const F1_NUMS = [ZQ1_DAY, ZQ1_DAY_SERIAL, ...ZULU.values];
/** Added in step 8 from family 1's own state and files: the review fingerprint, the edit's two text hashes (the audit entry
 * of an observation edit carries hashes, not the text: services/audit-log.ts), and the figures of section 2's chart workbooks. */
const F1_CHART_NUMS: number[] = [];
const F2_TEXT = ['ZY2-', 'zy2-', 'ZY2_', shaOf(Y_BASE)];
/** The names auditNameLeaks is given (as labels.test.ts does): the family's own names. */
const F1_NAMES = [ZQ1_FAMILY_LABEL, ZQ1_CLIENT_LABEL, ZULU.clientOne, ZULU.clientTwo, ZULU.dist, ZULU.pms, ...ZULU.folios, ZULU.baseFileName, ZQ1_IRR_FILE, ZQ1_STATEMENT_FILE, 'ZQ1-EDIT', ZQ1_DAY_TEXT];

/** Browser storage after every step: the logo key only (a built-in id), no marker; the Screener store holds the pack only. */
function storageClean(): void {
  assert.deepEqual([...prefs.raw.keys()], [LOGO_KEY], 'localStorage holds the logo key only');
  assert.equal(prefs.raw.get(LOGO_KEY), logos[0]!.id, 'the logo key holds the built-in id');
  assert.deepEqual(hits([...prefs.raw], [...F1_TEXT, ...F2_TEXT]), [], 'no marker in localStorage');
  assert.deepEqual(hits({ meta: scr.backend.meta, files: scr.backend.files }, [...F1_TEXT, ...F2_TEXT], F1_NUMS), [], 'no marker in the Screener store');
  for (const v of scr.backend.files.values()) {
    const n = (v as { name?: string }).name;
    if (n !== undefined) assert.ok(PACK.files.some((f) => f.name === n), `the Screener store holds the pack's files only: ${n}`);
  }
}

type Out = { fullDeck: Saved; slide: Saved; book: Saved; full: DeckText; slideText: DeckText; bookText: BookText; state: AppState };
let f1: Out;
let f2: Out;
let f1State: AppState;

/** Step 8 and step 9's exports: the full deck of the picker, section 2's slide and the workbook, as saved. */
async function exportAll(): Promise<Out> {
  acknowledgeAllCatalogue(store);
  const n = saved.length;
  tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.equal(out.kind, 'deck', 'the full deck is saved');
  await store.exportDeck();
  await store.exportWorkbook();
  assert.equal(saved.length, n + 3, 'three files saved');
  const [fullDeck, slide, book] = saved.slice(-3) as [Saved, Saved, Saved];
  assert.deepEqual([fullDeck.kind, slide.kind, book.kind], ['pptx', 'pptx', 'xlsx']);
  return { fullDeck, slide, book, full: await deckText(fullDeck.bytes), slideText: await deckText(slide.bytes), bookText: bookText(book.bytes), state: store.get() };
}
const allHits = (o: Out, texts: readonly string[], nums: readonly number[] = []): string[] => [
  ...fileHits(o.full, texts, nums).map((x) => `full deck ${x}`),
  ...fileHits(o.slideText, texts, nums).map((x) => `slide ${x}`),
  ...fileHits(o.bookText, texts, nums).map((x) => `workbook ${x}`),
  ...[o.fullDeck, o.slide, o.book].flatMap((f) => texts.filter((t) => f.fileName.includes(t)).map((t) => `file name ${f.fileName}: "${t}"`)),
];
const readMe = (b: Saved, item: string): unknown => sheetTable(sheetByName(readXlsx(b.bytes), SHEETS.readMe)).find((r) => r[0] === item)?.[1];
const clientId = (s: AppState, label: string): string => s.review!.clients.find((c) => c.label === label)!.id;

describe('W-9 family 1 (Zulu): every input the analyst gives a family, then its three files', () => {
  test('step 1: the logo (a built-in id), the base file, Accept, the as-on date, the family label and a client label', () => {
    assert.ok(logos.length > 0, 'the page has built-in logos');
    store.dispatch({ type: 'logo', logo: logos[0]! });
    store.dispatch({ type: 'file-picked', fileName: ZULU.baseFileName, bytes: Z_BASE });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON });
    store.dispatch({ type: 'family-label', label: ZQ1_FAMILY_LABEL });
    store.dispatch({ type: 'client-label', clientId: clientId(store.get(), ZULU.clientTwo), label: ZQ1_CLIENT_LABEL });
    const s = store.get();
    assert.equal(s.upload.stage, 'review');
    assert.equal(s.vm!.meta.familyLabel, ZQ1_FAMILY_LABEL);
    assert.deepEqual(s.review!.clients.map((c) => c.label).sort(), [ZULU.clientOne, ZULU.clientTwo]);
    assert.equal(s.labels.clients[clientId(s, ZULU.clientTwo)], ZQ1_CLIENT_LABEL);
    storageClean();
  });

  test('step 2: the IRR file is read and accepted (its returns are on screen)', () => {
    store.dispatch({ type: 'irr-picked', fileName: ZQ1_IRR_FILE, bytes: Z_IRR });
    store.dispatch({ type: 'irr-accept' });
    const s = store.get();
    assert.equal(s.irr.stage, 'review', JSON.stringify(s.irr.error));
    assert.ok(s.irr.vm !== null && s.irr.returns !== null);
    storageClean();
  });

  test('step 3: the month\'s two MF Monitor files (neutral names) are read', () => {
    for (const m of MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
    const s = store.get();
    assert.ok(s.monitors['mf-regular']?.loaded && s.monitors['mf-direct']?.loaded, 'both monitors in use');
    assert.equal(s.upload.stage, 'review');
    storageClean();
  });

  test('step 4: the PMS statement is read and the analyst types its date (17 Aug 2026)', () => {
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: ZQ1_STATEMENT_FILE, bytes: Z_SOA });
    store.dispatch({ type: 'client-upload-date', day: ZQ1_DAY });
    const s = store.get();
    assert.ok(s.clientUploads.soa?.loaded, 'the statement is in use');
    assert.equal(s.clientUploads.soaDate, ZQ1_DAY);
    assert.equal(ZQ1_DAY, 20682);
    assert.equal(ZQ1_DAY_SERIAL, 46251);
    assert.equal(ZQ1_DAY_TEXT, '17 Aug 2026');
    storageClean();
  });

  test('step 5: a Screener pack is read and stored', async () => {
    scr.offer(PACK);
    await store.screenerPick(PACK.summary.fileName, new Uint8Array(1));
    assert.ok(store.get().screener.stored?.current != null, 'the pack is stored and current');
    assert.ok(scr.backend.files.size > 0, 'the Screener store holds the pack');
    storageClean();
  });

  test('step 6: an observation of section 3 is edited (text ZQ1-EDIT)', () => {
    const s = store.get();
    const asOn = s.review!.asOn as { kind: 'value'; v: number };
    assert.equal(asOn.kind, 'value');
    const vm = observationsVM(compositionFor(s.lookthrough, s.scopeKey, s.observations.mode, dayToIso(asOn.v as never), { performance: s.performance, holdings: s.review!.holdings }).composition, s.observations.edits);
    const card = vm.groups.flatMap((g) => g.items).find((c) => c.text !== null);
    assert.ok(card, 'the family fires an observation with a text');
    store.dispatch({ type: 'observation-edit', key: card.key, scopeKey: s.scopeKey, ruleId: card.ruleId, fingerprint: card.fingerprint, textGenerated: card.text!, text: ZQ1_EDIT_TEXT });
    assert.equal(store.get().observations.edits[card.key]?.text, ZQ1_EDIT_TEXT);
    storageClean();
  });

  test('step 7: client one\'s scope is picked; two funds of its overlap and a threshold of 20', () => {
    const key = `client:${clientId(store.get(), ZULU.clientOne)}`;
    store.dispatch({ type: 'scope-picked', key });
    assert.equal(store.get().scopeKey, key);
    const funds = store.get().lookthrough.result!.scopes.find((x) => x.basis.key === key)!.overlap.funds.length;
    assert.ok(funds >= 2, `client one's scope has two funds in its overlap (${funds})`);
    store.dispatch({ type: 'overlap-funds', selected: [0, 1] });
    store.dispatch({ type: 'overlap-threshold', pct: 20 });
    assert.deepEqual([store.get().overlap.selected, store.get().overlap.thresholdPct], [[0, 1], 20]);
    storageClean();
  });

  test('step 8: the full deck, section 2\'s slide and the workbook; each holds family 1\'s markers (the positive control)', async () => {
    f1 = await exportAll();
    f1State = f1.state;
    // The positive control: without it, an absence after the switch would prove nothing.
    const where = (t: string): string[] => allHits(f1, [t]);
    for (const t of [ZQ1_FAMILY_LABEL, ZULU.clientOne, ZULU.pms, shaOf(Z_BASE), ZULU.baseFileName]) assert.ok(where(t).some((x) => x.startsWith('workbook')), `the workbook of family 1 holds ${t}`);
    // W-118b2 (D24: the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the workbook follows
    // the scope picked in step 7 (client one), so client two's label is not in it
    assert.ok(!where(ZQ1_CLIENT_LABEL).some((x) => x.startsWith('workbook')), 'the workbook of client one\'s scope does not hold client two\'s label');
    assert.ok(where(ZQ1_DAY_TEXT).some((x) => x.startsWith('workbook')), 'the workbook holds the typed date as text');
    assert.ok(fileHits(f1.bookText, [], [ZQ1_DAY_SERIAL]).length > 0, 'the workbook holds the typed date as an Excel serial cell');
    assert.ok(where(ZQ1_FAMILY_LABEL).some((x) => x.startsWith('full deck')), 'the full deck holds the family label');
    assert.ok(where(ZULU.pms).some((x) => x.startsWith('full deck')), 'the full deck names the PMS');
    assert.ok(where(ZQ1_DAY_TEXT).some((x) => x.startsWith('full deck')), 'the full deck holds the typed date');
    assert.ok(where(ZQ1_FAMILY_LABEL).some((x) => x.startsWith('slide docProps/core.xml')), 'section 2\'s slide holds the family label (its title)');
    // the label in a file name is written with "_" for "-" (views/labels.ts stem)
    for (const f of [f1.fullDeck, f1.slide, f1.book]) assert.ok(f.fileName.startsWith('ZQ1_FAMILY_'), `file name ${f.fileName}`);
    // The edit: its text is family state (observations.edits); the audit entry of the edit carries two text hashes, not the text
    // (services/audit-log.ts auditObservationEdit), and the workbook's Audit Log carries them. The text itself reaches no deck:
    // the edit was made on the family scope and the deck shows the scope picked in step 7 (client one's). W-118b2: the workbook's
    // Observations sheet now shows that scope too (D19), so the text is in no file (before, it was in that sheet's Edited Text
    // and Slide Text cells).
    const edit = f1State.exportLog.find((e) => e.id.startsWith('edit:'))!;
    const hashes = [String(edit.detail['beforeHash']), String(edit.detail['afterHash'])];
    assert.ok(hashes.every((h) => /^[0-9a-f]{16}$/.test(h)));
    assert.ok(hashes.every((h) => where(h).some((x) => x.startsWith('workbook'))), 'the Audit Log sheet holds the edit\'s hashes');
    assert.ok(hits(f1State.observations, ['ZQ1-EDIT']).length > 0, 'the state holds the edit text');
    const editAt = where('ZQ1-EDIT').filter((x) => !x.startsWith('workbook xl/worksheets/'));
    assert.deepEqual(editAt, [], 'the family scope\'s edit text is in no file made at client one\'s scope');
    // W-118b2 fix 1 (code review F2): the positive control of both absences: a workbook made at the family scope holds client two's
    // label and the edit text (Observations, Edited Text and Slide Text), so the scan above can find each. The scope and the overlap
    // choice of step 7 are set again afterwards.
    const atScope = store.get().scopeKey;
    store.dispatch({ type: 'scope-picked', key: 'family' });
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const famBook = bookText(saved.at(-1)!.bytes);
    assert.equal(saved.at(-1)!.kind, 'xlsx');
    assert.ok(fileHits(famBook, [ZQ1_CLIENT_LABEL]).length > 0, 'the family-scope workbook holds client two\'s label (control)');
    assert.deepEqual(fileHits(famBook, ['ZQ1-EDIT']).filter((x) => !x.startsWith('xl/worksheets/')).map((x) => x.replace(/R\d+C/, 'R?C')), ['Observations!R?C9: "ZQ1-EDIT"', 'Observations!R?C10: "ZQ1-EDIT"'], 'the family-scope workbook holds the edit text (control)');
    store.dispatch({ type: 'scope-picked', key: atScope });
    store.dispatch({ type: 'overlap-funds', selected: [0, 1] });
    store.dispatch({ type: 'overlap-threshold', pct: 20 });
    assert.deepEqual([store.get().scopeKey, store.get().overlap.selected, store.get().overlap.thresholdPct], [atScope, [0, 1], 20]);
    F1_TEXT.push(...hashes, f1State.review!.fingerprint);
    // the state walker's positive control: it finds family 1 in each family field it is later asked to find empty
    const found = hits(f1State, F1_TEXT, F1_NUMS).map((x) => x.split(/[.[<:]/)[1]);
    for (const field of ['upload', 'labels', 'review', 'vm', 'irr', 'lookthrough', 'observations', 'clientUploads']) assert.ok(found.includes(field), `the walker finds family 1 in state.${field}`);
    // section 2's slide: its two chart workbooks hold family 1's figures (no name); they must not reach family 2's
    const chartNums = Object.values(f1.slideText.embedded).flatMap((b) => b.cells.map((c) => c.v)).filter((v): v is number => typeof v === 'number' && v !== 100 && v !== 0);
    assert.ok(Object.keys(f1.slideText.embedded).length >= 1 && chartNums.length > 0, 'section 2\'s slide embeds chart workbooks with figures');
    F1_CHART_NUMS.push(...chartNums);
    assert.ok(sheetTable(sheetByName(readXlsx(f1.book.bytes), SHEETS.fundIrr)).length > 1, 'family 1\'s workbook has the Fund IRR sheet');
    // and nothing of family 2 yet (the converse control)
    assert.deepEqual(allHits(f1, F2_TEXT), []);
    assert.deepEqual(hits(store.get(), F2_TEXT), []);
    storageClean();
  });
});

describe('W-9 family 2 (Yankee) in the same session: nothing of family 1 stays', () => {
  test('step 9a: the moment the new base file is picked, every family field holds its empty value (store.ts initialState, file-picked)', () => {
    store.dispatch({ type: 'file-picked', fileName: YANKEE.baseFileName, bytes: Y_BASE });
    const s = store.get();
    assert.deepEqual(s.labels, { family: DEFAULT_FAMILY_LABEL, clients: {} }, 'labels: NO_LABELS');
    assert.deepEqual({ ...s.irr, inputKey: 0 }, { stage: null, fileName: null, size: 0, loaded: null, error: null, returns: null, vm: null, inputKey: 0 }, 'irr: emptyIrr');
    assert.deepEqual(s.lookthrough, { result: null, error: null }, 'lookthrough: NO_LOOKTHROUGH');
    assert.equal(s.scopeKey, 'family');
    assert.deepEqual(s.overlap, { selected: null, thresholdPct: 0, chips: [] }, 'overlap: NO_OVERLAP');
    assert.deepEqual(s.observations, { mode: 'RO', edits: {}, cio: { edits: {}, ticks: {}, earlierInDeck: false } }, 'observations: NO_OBSERVATIONS (CR-0020: the CIO edits and ticks cleared)');
    assert.deepEqual([s.clientUploads.soa, s.clientUploads.bonds, s.clientUploads.merge, s.clientUploads.soaDate, s.clientUploads.soaDateRefused ?? null], [null, null, null, null, null], 'clientUploads: NO_CLIENT_UPLOADS');
    assert.equal(NO_CLIENT_UPLOADS.soaDate, null);
    assert.deepEqual([s.catalogue.outcomes, s.catalogue.error, [...s.catalogue.records], s.catalogue.notRunRecord], [null, null, [], null], 'catalogue: NO_CATALOGUE');
    assert.deepEqual(s.exportLog, []);
    assert.equal(s.deckPicks, null);
    assert.deepEqual([s.match === null || hits(s.match, F1_TEXT).length === 0, s.performance, s.review, s.vm, s.acknowledged, s.answers, s.asOn, [...s.sectionErrors], s.busy], [true, null, null, null, [], {}, null, [], null]);
    assert.deepEqual(hits(s, F1_TEXT, F1_NUMS), [], 'no marker of family 1 anywhere in the state');
  });

  test('step 9b: Accept, as-on, the catalogue; the state holds no marker of family 1, and the fields stay empty', () => {
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON });
    acknowledgeAllCatalogue(store);
    const s = store.get();
    assert.equal(s.upload.stage, 'review');
    assert.deepEqual(s.review!.clients.map((c) => c.label).sort(), [YANKEE.clientOne, YANKEE.clientTwo]);
    assert.deepEqual(s.labels, { family: DEFAULT_FAMILY_LABEL, clients: {} });
    assert.equal(s.vm!.meta.familyLabel, DEFAULT_FAMILY_LABEL);
    assert.deepEqual([s.irr.stage, s.irr.loaded, s.irr.returns, s.irr.vm], [null, null, null, null]);
    assert.equal(s.scopeKey, 'family');
    assert.ok(Object.is(s.overlap.selected, null) && s.overlap.thresholdPct === 0);
    assert.deepEqual({ ...s.observations, cio: { ...s.observations.cio!, earlierInDeck: false } }, { mode: 'RO', edits: {}, cio: { edits: {}, ticks: {}, earlierInDeck: false } }); // CR-0020: no CIO edit or tick of family 1 (the earlier-cards tick is this test's own, catalogue-ack)
    assert.deepEqual([s.clientUploads.soa, s.clientUploads.bonds, s.clientUploads.soaDate], [null, null, null]);
    assert.equal(s.deckPicks, null);
    assert.deepEqual(hits(s, F1_TEXT, F1_NUMS), [], 'no marker of family 1 anywhere in the state');
    assert.ok(hits(s, F2_TEXT).length > 0, 'the walker finds family 2\'s own markers (control)');
    storageClean();
  });

  test('step 9c: the three files of family 2 hold nothing of family 1 (every part, embedded chart workbook, note, table, cell)', async () => {
    f2 = await exportAll();
    assert.deepEqual(allHits(f2, F1_TEXT, F1_NUMS), [], 'no marker of family 1 in family 2\'s files');
    assert.ok(allHits(f2, F2_TEXT).some((x) => x.startsWith('workbook')), 'family 2\'s own markers are found (control)');
    assert.ok(Object.keys(f2.full.parts).some((p) => /^ppt\/notesSlides\//.test(p)), 'the full deck has notes parts (they were read)');
    assert.ok(Object.keys(f2.full.parts).includes('docProps/core.xml') && Object.keys(f2.full.parts).includes('docProps/app.xml'));
    assert.ok(Object.keys(f2.slideText.parts).includes('docProps/core.xml') && Object.keys(f2.slideText.parts).some((p) => /^ppt\/notesSlides\//.test(p)));
    // W-117a: the full deck now carries slide C-09's chart (both families have two clients): its embedded workbook holds
    // the client names and their shares, and none of family 1's.
    assert.ok(Object.keys(f2.full.embedded).length > 0, 'the full deck embeds the C-09 chart workbook (it was read)');
    const fullCells = Object.values(f2.full.embedded).flatMap((b) => b.cells.map((c) => c.v));
    for (const t of F1_TEXT) assert.ok(!fullCells.some((v) => typeof v === 'string' && v.includes(t)), `the full deck's chart workbooks hold no "${t}"`);
    assert.ok(fullCells.some((v) => typeof v === 'string' && F2_TEXT.some((t) => v.includes(t))), 'family 2\'s own client names are in its C-09 chart workbook (control)');
    // Section 2's slide embeds its chart workbooks; their cells hold no figure of family 1
    assert.ok(Object.keys(f2.slideText.embedded).length > 0, 'section 2\'s slide embeds chart workbooks (they were read)');
    const chartCells = Object.values(f2.slideText.embedded).flatMap((b) => b.cells.map((c) => c.v));
    assert.deepEqual(F1_CHART_NUMS.filter((n) => chartCells.includes(n)), [], 'no chart figure of family 1 in family 2\'s chart workbooks');
    assert.ok(chartCells.some((v) => typeof v === 'number' && v !== 100), 'family 2\'s chart workbooks hold figures of their own');
    // the workbook writes inline strings and no docProps part today: every part it has is read
    assert.ok(Object.keys(f2.bookText.parts).includes('xl/workbook.xml') && Object.keys(f2.bookText.parts).some((p) => /^xl\/worksheets\//.test(p)));
    // No Screener score or rank in any file (D-026)
    for (const t of [...Object.values(f2.full.parts), ...Object.values(f2.bookText.parts)]) assert.ok(!/\bscore\b|\brank\b/i.test(t), 'no score or rank');
    storageClean();
  });

  test('step 9d: the workbook: the default label\'s file name, family 2\'s base file and SHA-256, no Fund IRR sheet, no family-1 audit row', () => {
    assert.equal(f2.book.fileName, workbookFileName(f2.state.vm!));
    assert.ok(f2.book.fileName.startsWith(`${DEFAULT_FAMILY_LABEL}_`), f2.book.fileName);
    for (const f of [f2.fullDeck, f2.slide]) assert.ok(f.fileName.startsWith(`${DEFAULT_FAMILY_LABEL}_`), f.fileName);
    assert.equal(readMe(f2.book, 'Base file'), YANKEE.baseFileName);
    assert.equal(readMe(f2.book, 'Base file SHA-256'), shaOf(Y_BASE));
    const wb = readXlsx(f2.book.bytes);
    assert.ok(!wb.sheets.some((x) => x.name === SHEETS.fundIrr), 'no Fund IRR sheet (the legacy check 11)');
    const audit = JSON.stringify(sheetTable(sheetByName(wb, SHEETS.audit)));
    for (const t of F1_TEXT) assert.ok(!audit.includes(t), `the Audit Log sheet holds no "${t}"`);
  });

  test('step 9e: the export identity and the audit: a new pick identity, no family-1 upload in use, no family-1 name in an audit entry', () => {
    const s = store.get();
    assert.notEqual(clientPickIdentity(s), clientPickIdentity(f1State));
    const used = uploadsInUseOf(s, null);
    assert.deepEqual(hits(used, F1_TEXT), []);
    assert.deepEqual(used.monitors, uploadsInUseOf(f1State, null).monitors, 'the monitors in use are the same files (by design)');
    assert.equal(typeof used.client, 'number', 'the client uploads in use are a counter only (store.ts :140-143)');
    assert.equal(used.pack, null);
    assert.deepEqual(auditNameLeaks([...s.review!.audit, ...s.exportLog], F1_NAMES), []);
    assert.deepEqual(hits([...s.review!.audit, ...s.exportLog], F1_TEXT), []);
    // family 2's own log: its acknowledgements and its three exports; no edit entry (family 1's edit was an entry of its log)
    assert.equal(s.exportLog.filter((e) => e.kind === 'export').length, 3, 'family 2\'s three exports');
    assert.ok(f1State.exportLog.some((e) => e.id.startsWith('edit:')), 'family 1\'s log had the edit (control)');
    assert.ok(!s.exportLog.some((e) => e.id.startsWith('edit:') || e.id.startsWith('mode:')), 'no edit or mode entry in family 2\'s log');
  });

  test('step 9f: the edits and the typed date: none kept, the date in no output, section 4 reads no upload mark', () => {
    const s = store.get();
    assert.deepEqual(s.observations.edits, {});
    assert.equal(s.clientUploads.soaDate, null);
    assert.deepEqual(allHits(f2, [ZQ1_DAY_TEXT, 'ZQ1-EDIT'], [ZQ1_DAY_SERIAL]), []);
    const opts = { unit: s.review!.displayUnit, holdingLabel: (id: string) => s.review!.holdings.find((h) => h.id === id)?.instrumentName ?? 'Holding without a name' };
    const section4 = JSON.stringify(s.lookthrough.result!.scopes.map((sc) => equityVM(sc, opts as never)));
    assert.ok(!section4.includes(LT_UPLOAD_MARK), 'no "uploaded statement" mark');
    // control: family 1's section 4 read the mark
    const o1 = { unit: f1State.review!.displayUnit, holdingLabel: (id: string) => f1State.review!.holdings.find((h) => h.id === id)?.instrumentName ?? '' };
    assert.ok(JSON.stringify(f1State.lookthrough.result!.scopes.map((sc) => equityVM(sc, o1 as never))).includes(LT_UPLOAD_MARK));
  });

  test('step 9g: what survives BY DESIGN stays, and carries no family data: monitors, the Screener pack, the logo, the counters', () => {
    const s = store.get();
    // store.ts :87-88 and :678: the monitors are kept when the family changes (they are not family data)
    assert.equal(s.monitors, f1State.monitors, 'the same monitor slots');
    assert.equal(s.monitorKey, f1State.monitorKey);
    assert.deepEqual(hits(s.monitors, F1_TEXT, F1_NUMS), []);
    // store.ts :113-115 and :678: the Screener slot is not family data (D-026)
    assert.equal(s.screener.stored?.current?.sha256, PACK.summary.sha256, 'the pack is still current');
    assert.deepEqual(s.screener.stored, f1State.screener.stored, 'the stored packs as family 1 left them');
    assert.deepEqual(hits(s.screener, F1_TEXT, F1_NUMS), []);
    // store.ts :674-678: "nothing of the previous one stays but the logo"; the localStorage key (storageClean)
    assert.equal(s.logo, f1State.logo);
    assert.equal(s.logo!.id, logos[0]!.id);
    // counters only: reviewSerial never goes back (:127-129), the input keys move on
    assert.ok(s.reviewSerial > f1State.reviewSerial, `reviewSerial ${f1State.reviewSerial} -> ${s.reviewSerial}`);
    assert.equal(s.inputKey, f1State.inputKey + 1);
    assert.ok(s.clientUploads.serial >= f1State.clientUploads.serial, 'the uploads serial never goes back (a counter)');
    storageClean();
  });
});

describe('W-9 step 10: an export of family 1 overtaken by the switch saves nothing and logs nothing into family 2', () => {
  const loadFamily1 = (): void => {
    store.dispatch({ type: 'file-picked', fileName: ZULU.baseFileName, bytes: Z_BASE });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON });
    store.dispatch({ type: 'family-label', label: ZQ1_FAMILY_LABEL });
    acknowledgeAllCatalogue(store);
    assert.equal(store.get().vm!.meta.familyLabel, ZQ1_FAMILY_LABEL);
  };
  const switchTo2 = (): void => {
    store.dispatch({ type: 'file-picked', fileName: YANKEE.baseFileName, bytes: Y_BASE });
    store.dispatch({ type: 'accept' });
  };
  const cases: Array<[string, () => Promise<unknown>, (p: Promise<unknown>) => Promise<void>]> = [
    ['the workbook', () => store.exportWorkbook(), (p) => assert.rejects(p, (e: Error) => e.message === EXPORT_STALE.workbook)],
    ['section 2\'s slide', () => store.exportDeck(), (p) => assert.rejects(p, (e: Error) => e.message === EXPORT_STALE.slide)],
    ['the full deck', () => store.exportFrameDeck({ kind: 'full' }), async (p) => assert.equal(((await p) as { kind: string }).kind, 'stale')],
  ];
  for (const [what, start, settle] of cases) {
    test(`${what}: started for family 1, family 2 picked and accepted before it ends`, async () => {
      loadFamily1();
      const n = saved.length;
      const p = start();
      switchTo2();
      await settle(p);
      const s = store.get();
      assert.equal(saved.length, n, 'nothing saved');
      assert.deepEqual(s.exportLog, [], 'nothing logged into family 2');
      assert.equal(s.busy, null);
      assert.equal(s.deckBusy, null);
      assert.equal(s.vm!.meta.familyLabel, DEFAULT_FAMILY_LABEL);
      assert.deepEqual(hits(s, F1_TEXT, F1_NUMS), [], 'no marker of family 1 in the state');
      storageClean();
    });
  }
});
