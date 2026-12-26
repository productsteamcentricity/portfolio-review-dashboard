// covers: W-7 U-45 U-46 U-47 U-68 KI-017 KI-019 AC-20 M9a
// Workflow W-7 (export the full deck, a picked subset, or one section) end to end through the real store and the page's
// build path (exports/pptx/screen-deck.ts, the same as ui/wiring.ts), on synthetic files: syn-standard with the
// irr-standard transactions file, and the sample families family-a and family-b. W-7's rows in
// docs/new-build/08-regression-test-plan.md §3.1: full deck order per the manifest; a picked deck has exactly the picked
// slides plus the Q-40 rules; every section download has at least one content slide; family A then family B: nothing of A
// in B's deck. With the ticket's rules: the combined export gate, the scope rules of C-08, C-21, C-22 and C-24, the picks
// reset (KI-019), the C-08 marker through ctx.previewMarker, C-21's subtotals once, the protected marker notes, and the
// workbook's look-through sheets.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../app/src/model/holding.ts';
import type { Wiring } from '../../app/src/ui/wiring.ts';
import { createStore, deckInputsOf, exportGateOf, EXPORT_STALE, lookthroughExportOf, reviewBar, type Store } from '../../app/src/ui/store.ts';
import { fixtureById, nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs, sampleReview } from '../helpers/sample-review.ts';
import { irrFixtures } from '../fixtures/make-irr-files.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { parseXml, slideInventory, type Slide } from '../helpers/slide-inventory.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import {
  DECK_PREVIEW_MARKER, deckPickerScreen, deckPlanOf, deckPerformanceVM, NOTE_C22_PLAN, SCOPE_GAP_LEAD, R_C08_SCOPE, R_C09_SCOPE, R_C10_SCOPE, R_C21_SCOPE, noteC21Family, R_C22_SCOPE, R_C25_SCOPE, R_C12_SCOPE, R_MFA_SCOPE, R_C24_NONE,
  R_C11_NONE, R_C15_NONE, R_C16_NONE, R_C17_NONE, R_C17_SELECTION, R_LT_NONE, R_C07_RB, R_RB_NONE, R_C14_NONE, R_OBS_NONE, deckObservationsOf,
} from '../../app/src/views/deck-picker-vm.ts';
import { NOTHING_SELECTED, REASON_NOT_BUILT, REASON_OFF_BY_DEFAULT, resolveSelection } from '../../app/src/exports/pptx/deck-picker.ts';
import { buildSelectedDeck, type ContentRenderer } from '../../app/src/exports/pptx/frame-build.ts';
import { RENDERED_COMPONENTS } from '../../app/src/exports/pptx/manifest.ts';
import { MARKET_NONE } from '../../app/src/views/market-update.ts';
import { buildScreenDeck, DECK_STALE, scanMarker, screenLookthroughOptions, screenRenderers } from '../../app/src/exports/pptx/screen-deck.ts';
import { debtVM, equityVM, LT_UPLOAD_CELL_NO_DATE, LT_UPLOAD_DATES_TEXT_DECK } from '../../app/src/views/lookthrough.ts';
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { notCoveredPointer, notCoveredSentence, renderC17 } from '../../app/src/exports/pptx/components/C-17-overlap-matrix.ts';
const asBytes = (x: unknown): Uint8Array => (x instanceof Uint8Array ? x : new Uint8Array(x as ArrayBuffer));
import { chromeSlide } from '../../app/src/exports/pptx/chrome.ts';
import { sectionErrorOf } from '../../app/src/views/error-card.ts';
import { renderC08 } from '../../app/src/exports/pptx/components/C-08-asset-allocation.ts';
import { CONTINUED, renderC21, SUBTOTAL_NOTE } from '../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { renderC22 } from '../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { buildHoldingsVM, XIRR_CAPTION, XIRR_CAPTION_DECK, type HoldingsVM } from '../../app/src/views/holdings.ts';
import { renderC24, C24_BASE_MARKER, C24_SOURCE_BASE, C24_SOURCE_IRR, C24_SOURCE_MIXED } from '../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { buildReturnsVM, deckNoteText } from '../../app/src/views/returns.ts';
import { buildPerformanceVM } from '../../app/src/views/performance.ts';
import { buildOverviewVM, PREVIEW_MARKER } from '../../app/src/views/overview.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../app/src/exports/xlsx/overview-workbook.ts';
import { NO_LOOKTHROUGH_LEAD } from '../../app/src/views/observations-vm.ts';
import { assertContentArea, deckOf } from '../exports/pptx/sheet-deck.ts';
import { R_NO_RETURN } from '../../app/src/views/quants-vm.ts';

const lib = loadPptxGenJS();
const AS_ON = ymdToDay(2026, 9, 30);
const DAGGER = String.fromCharCode(0x2020);
const DOUBLE_DAGGER = String.fromCharCode(0x2021);

function storeOf(id: string, o: { irr?: boolean; wiring?: Wiring; label?: string } = {}): { store: Store; w: Wiring } {
  const w = o.wiring ?? nodeWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = fixtureById(id);
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: AS_ON });
  if (o.label) store.dispatch({ type: 'family-label', label: o.label });
  if (o.irr) {
    store.dispatch({ type: 'irr-picked', fileName: 'irr-standard.xlsx', bytes: irrFixtures().find((x) => x.id === 'irr-standard')!.bytes });
    store.dispatch({ type: 'irr-accept' });
  }
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  return { store, w };
}
const screen = (store: Store) => {
  const s = store.get();
  return deckPickerScreen(deckPlanOf(deckInputsOf(s)!), { overview: s.vm!, picks: s.deckPicks, gate: exportGateOf(s) });
};
const inv = async (bytes: Uint8Array): Promise<Slide[]> => (await slideInventory(bytes, lib.JSZip)).slides;
/** W-56c H1: what a C-21 slide says under its table: the footnote and the notes box above the footnote line. */
const onSlideNotes = (s: Slide): string => ['chrome footnote', 'C-21 notes'].map((n) => s.shapes.find((o) => o.name === n)?.text ?? '').join(' ');
const slideText = (s: Slide): string => [...s.shapes.map((o) => o.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))), s.notes].join('\n');
const firstClientKey = (store: Store): string => store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!.basis.key;

describe('W-7: the full deck, in the manifest order', () => {
  test('family scope, syn-standard with IRR data: the known id list, saved, audited, every slide marked', async () => {
    const { store, w } = storeOf('syn-standard', { irr: true });
    const before = store.get().exportLog.length;
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.equal(out.kind, 'deck');
    if (out.kind !== 'deck') return;
    // Known answer, by hand from the owner's order (CR-0035, D285; it replaces deck-design-system.md §6 and Q-40): cover, title, Portfolio
    // Update, Portfolio Holdings & Analytics with C-21 (W-187, D214: every client's sheet), Annexure with C-22, the disclaimer, the
    // closing. Off by default: C-09, C-12, C-25, C-35.
    // A33 (M4c): C-11 AMC allocation is offered for every scope with a mutual fund; C-15, C-16 and C-17 where the scope has the look-through.
    // syn-standard's synthetic schemes have no look-through record, so C-15, C-16 and C-17 are unavailable with their reasons.
    // A35 (M5): C-07 Review snapshot (Review Only mode) and C-13 observations (CON-01 fired for the family); W-185: C-14, the live page's SWOT.
    assert.deepEqual(out.slideIds, ['C-01', 'C-02', 'C-03:portfolio-overview', 'C-07', 'C-08', 'C-18', 'C-10', 'C-11', 'C-24', 'C-19', 'C-44', 'C-13', 'C-14', 'C-03:holdings-performance', 'C-21', 'C-03:annexure', 'C-22', 'C-05', 'C-06']); // no equity fund looked through, so no C-45
    const kept = (w as NodeWiring).last.pptx!;
    assert.equal(kept.fileName, 'Family_Portfolio_Review_2026-09-30_PREVIEW.pptx');
    assert.ok(kept.bytes.length > 0);
    const slides = await inv(kept.bytes);
    assert.ok(slides.length >= out.slideIds.length);
    for (const s of slides) assert.ok(s.xml.includes(DECK_PREVIEW_MARKER), `slide ${s.index} shows the marker`);
    assert.equal(DECK_PREVIEW_MARKER, PREVIEW_MARKER);
    // W-120 (D35): the title slide is slide 2: the report name, the family label as the review bar prints it, the as-on date.
    // W-118a (D44, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): no label is
    // typed here, so the review bar's default word "Family" is not printed: report name and date only.
    const [log, log1] = [store.get().exportLog, before + 1];
    store.dispatch({ type: 'deck-pick', id: 'C-09', on: true });
    const two = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(two.kind === 'deck');
    assert.deepEqual(two.slideIds, out.slideIds.flatMap((id) => (id === 'C-08' ? [id, 'C-09'] : [id])), 'a ticked toggle is in the full deck, in its place (CR-0035)');
    assert.deepEqual(slides[1]!.shapes.filter((o) => o.name.startsWith('C-02 ') && o.hasText).map((o) => o.text),
      ['Portfolio Review', `Portfolio as on ${reviewBar(store.get()).asOnText}`]);
    assert.deepEqual([reviewBar(store.get()).familyLabel, reviewBar(store.get()).asOnText], ['Family', '30 Sep 2026']);
    // One audit entry: the file name (family label redacted), its SHA-256 and the slides it holds.
    assert.equal(log.length, log1);
    const e = log[log.length - 1]!;
    assert.equal(e.kind, 'export');
    assert.equal(e.detail['slides'], out.slideIds.join(' '));
    assert.equal(e.detail['sha256'], out.result.sha256);
    assert.match(String(e.detail['fileName']), /_Portfolio_Review_2026-09-30_PREVIEW\.pptx$/);
    assert.equal(store.get().busy, null);
    assert.equal(store.get().deckBusy, null);
  });

  test('family-a without IRR data: cover, title, Portfolio Update, Portfolio Holdings & Analytics, Annexure (C-22), disclaimer, closing', async () => {
    const { store } = storeOf('family-a');
    const vm = screen(store);
    const full = vm.downloads.find((d) => d.id === 'full')!;
    // A33 (M4c): C-11 AMC allocation is offered for every scope with a mutual fund; C-15, C-16 and C-17 where the scope has the look-through.
    assert.deepEqual(full.selection.ids, ['C-01', 'C-02', 'C-03:portfolio-overview', 'C-07', 'C-08', 'C-18', 'C-10', 'C-11', 'C-24', 'C-19', 'C-13', 'C-14', 'C-03:holdings-performance', 'C-21', 'C-15:current', 'C-16:current', 'C-17:current', 'C-03:annexure', 'C-22', 'C-05', 'C-06']); // W-186 (D213 (5)): C-24 from the base file's XIRRs, as live; CR-0035: the owner's order and default slides
    // Nothing dropped: every slide not in the deck is listed with its reason.
    const rows = vm.sections.flatMap((s) => s.rows);
    assert.equal(full.left.length, rows.filter((r) => r.state === 'unavailable').length + 4);
    assert.deepEqual(full.left.filter((l) => l.endsWith(REASON_OFF_BY_DEFAULT)).map((l) => l.slice(0, l.indexOf(':'))), ['Client Allocation', 'IPS compliance', 'Portfolio quants', 'Cost analysis']);
    assert.ok(!full.left.includes(`Contributors and laggards: ${R_C24_NONE}`)); // W-186: drawn without an IRR file
    // W-187 (D214): Holdings is in the family deck, listed once with the number of clients
    assert.ok(!full.left.some((l) => l.startsWith('Holdings:')));
    assert.equal(rows.find((r) => r.id === 'C-21')!.note, noteC21Family(2));
    assert.equal(rows.find((r) => r.id === 'C-22')!.note, NOTE_C22_PLAN); // W-187 (D214): Direct Equity is in C-22
  });

  test('one client: C-21 for that client, C-24 for its IRR line; C-08 and C-22 unavailable with their reasons', async () => {
    const { store, w } = storeOf('syn-standard', { irr: true });
    const key = firstClientKey(store);
    store.dispatch({ type: 'scope-picked', key });
    assert.equal(store.get().scopeKey, key);
    const vm = screen(store);
    const rows = vm.sections.flatMap((s) => s.rows);
    assert.equal(rows.find((r) => r.id === 'C-08')!.stateText, `Unavailable: ${R_C08_SCOPE}`);
    // W-117a (D21, D36): the Client Allocation is the family's; its row says so at a client scope, under the screen's title.
    assert.equal(rows.find((r) => r.id === 'C-09')!.stateText, `Unavailable: ${R_C09_SCOPE}`);
    assert.equal(rows.find((r) => r.id === 'C-09')!.title, 'Client Allocation');
    // W-117b (D21, D36): the Distributor Allocation is the family's too.
    assert.equal(rows.find((r) => r.id === 'C-10')!.stateText, `Unavailable: ${R_C10_SCOPE}`);
    assert.equal(rows.find((r) => r.id === 'C-10')!.title, 'Distributor Allocation');
    assert.equal(rows.find((r) => r.id === 'C-22')!.stateText, `Unavailable: ${R_C22_SCOPE}`);
    assert.equal(rows.find((r) => r.id === 'C-21')!.stateText, 'Can be picked');
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    // A33 (M4c): C-11 AMC allocation is offered for every scope with a mutual fund; C-15, C-16 and C-17 where the scope has the look-through.
    // A35: C-07 for every scope in Review Only mode; this client has no fired observation, so no C-13.
    assert.deepEqual(out.slideIds, ['C-01', 'C-02', 'C-03:portfolio-overview', 'C-07', 'C-11', 'C-24', 'C-44', 'C-14', 'C-03:holdings-performance', 'C-21', 'C-05', 'C-06']); // CR-0035: the owner's order; C-35 is a toggle
    const kept = (w as NodeWiring).last.pptx!;
    assert.match(kept.fileName, /^Family_Portfolio_Review_Client_\d_2026-09-30_PREVIEW\.pptx$/);
    // The holdings slide shows that client only: its section label is the client's title.
    const clientId = key.slice('client:'.length).split(',')[0]!;
    const title = buildHoldingsVM(store.get().review!).clients.find((c) => c.key === clientId)!.title;
    const labels = (await inv(kept.bytes)).flatMap((s) => s.shapes.filter((o) => o.name === 'C-21 section label').map((o) => o.text));
    assert.ok(labels.length > 0 && labels.every((t) => t === title || t === `${title} (continued)`), labels.join(' | '));
  });
});

describe('W-7: picked decks and section downloads (Q-40)', () => {
  test('C-08 alone: its divider, C-08 and the disclaimer; the picks are exactly the slides asked for', async () => {
    const { store } = storeOf('syn-standard', { irr: true });
    for (const id of ['C-01', 'C-02', 'C-07', 'C-09', 'C-10', 'C-11', 'C-12', 'C-13', 'C-14', 'C-24', 'C-18', 'C-19', 'C-21', 'C-22', 'C-35', 'C-25', 'C-06']) store.dispatch({ type: 'deck-pick', id, on: false }); // A33: C-11 too; A35: C-07, C-13; W-120: C-02; W-117a: C-09; W-117b: C-10
    const vm = screen(store);
    assert.deepEqual(vm.picks, ['C-08']);
    assert.equal(vm.selectedText, '1 slide selected of 18 that can be picked.'); // W-176: C-35; W-117a: C-09 can be picked; W-117b: C-10
    // The section tick reads mixed (C-11 not picked); every other assertion as before.
    const out = await store.exportFrameDeck({ kind: 'picked' });
    assert.ok(out.kind === 'deck');
    assert.deepEqual(out.slideIds, ['C-03:portfolio-overview', 'C-08', 'C-05']);
    assert.equal(out.result.fileName, 'Family_Selected_Slides_2026-09-30_PREVIEW.pptx');
    // The section tick: mixed for Portfolio Update, off for the others.
    const tick = (id: string) => vm.sections.find((s) => s.sectionId === id)!.tick;
    assert.deepEqual([tick('portfolio-overview'), tick('holdings-performance'), tick('annexure'), tick('closing')], ['mixed', 'off', 'off', 'off']);
  });

  test('a section tick picks every selectable slide of it; partly picked reads mixed', async () => {
    const { store } = storeOf('syn-standard', { irr: true });
    store.dispatch({ type: 'deck-pick-section', sectionId: 'opening', on: false });
    store.dispatch({ type: 'deck-pick-section', sectionId: 'closing', on: false });
    assert.deepEqual(screen(store).picks, ['C-07', 'C-08', 'C-18', 'C-10', 'C-11', 'C-24', 'C-19', 'C-13', 'C-14', 'C-21', 'C-22']); // CR-0035: the toggles are off
    assert.equal(screen(store).sections.find((x) => x.sectionId === 'portfolio-overview')!.tick, 'mixed');
    store.dispatch({ type: 'deck-pick-section', sectionId: 'portfolio-overview', on: true });
    // W-62b follow-up 6: a fully ticked section reads 'on'.
    assert.equal(screen(store).sections.find((x) => x.sectionId === 'portfolio-overview')!.tick, 'on');
    store.dispatch({ type: 'deck-pick-section', sectionId: 'opening', on: true });
    assert.deepEqual(screen(store).picks, ['C-01', 'C-02', 'C-07', 'C-08', 'C-09', 'C-18', 'C-10', 'C-11', 'C-12', 'C-24', 'C-19', 'C-13', 'C-14', 'C-21', 'C-22']);
    // A slide that cannot be picked is never added by a tick.
    store.dispatch({ type: 'deck-pick', id: 'C-14', on: true }); // W-187: C-21 can be picked in the family deck; C-14 cannot here
    store.dispatch({ type: 'deck-pick', id: 'C-05', on: false });
    assert.deepEqual(screen(store).picks, ['C-01', 'C-02', 'C-07', 'C-08', 'C-09', 'C-18', 'C-10', 'C-11', 'C-12', 'C-24', 'C-19', 'C-13', 'C-14', 'C-21', 'C-22']);
  });

  test('every section download holds at least one content slide, its own and the disclaimer only', async () => {
    const { store } = storeOf('syn-standard', { irr: true });
    const vm = screen(store);
    const sections = vm.downloads.filter((d) => d.id.startsWith('section:'));
    assert.deepEqual(sections.map((d) => d.id), ['section:portfolio-overview', 'section:holdings-performance', 'section:taxation', 'section:annexure']); // W-176; CR-0035: the owner's sections
    const plan = deckPlanOf(deckInputsOf(store.get())!);
    for (const d of sections) {
      const out = await store.exportFrameDeck({ kind: 'section', sectionId: d.id.slice('section:'.length) });
      assert.ok(out.kind === 'deck');
      const roles = out.slideIds.map((id) => plan.manifest.slides.find((s) => s.id === id)!.role);
      assert.ok(roles.includes('content'), d.id);
      assert.deepEqual(roles.filter((r) => r !== 'content'), ['disclaimer'], `${d.id}: no divider, cover or closing`);
      assert.equal(out.result.fileName, d.fileName);
    }
  });

  test('nothing selected: the reason is shown and no file is made', async () => {
    const { store, w } = storeOf('syn-standard', { irr: true });
    for (const id of ['C-01', 'C-02', 'C-07', 'C-08', 'C-09', 'C-10', 'C-11', 'C-12', 'C-13', 'C-14', 'C-24', 'C-18', 'C-19', 'C-21', 'C-22', 'C-35', 'C-25']) store.dispatch({ type: 'deck-pick', id, on: false }); // A33: C-11 too; A35: C-07, C-13; W-117a: C-09; W-117b: C-10
    const picked = screen(store).downloads.find((d) => d.id === 'picked')!;
    assert.equal(picked.emptyText, NOTHING_SELECTED);
    assert.deepEqual(picked.selection.ids, []);
    const log = store.get().exportLog.length;
    (w as NodeWiring).last.pptx = null;
    const out = await store.exportFrameDeck({ kind: 'picked' });
    assert.deepEqual(out, { kind: 'nothing-selected', reason: NOTHING_SELECTED });
    assert.equal((w as NodeWiring).last.pptx, null);
    assert.equal(store.get().exportLog.length, log);
  });
});

describe('W-7: the gate, the picks reset, the current review', () => {
  test('every deck download goes through exportGateOf and shows its reasons, in its order', async () => {
    const w = nodeWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
    store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
    store.dispatch({ type: 'as-on', day: AS_ON });
    const gate = exportGateOf(store.get());
    assert.equal(gate.canExport, false);
    assert.deepEqual(screen(store).gate.reasons, gate.reasons);
    for (const d of [{ kind: 'full' }, { kind: 'picked' }, { kind: 'section', sectionId: 'portfolio-overview' }] as const) {
      await assert.rejects(store.exportFrameDeck(d), (err: Error) => err.message === `Export refused: ${gate.reasons.join(' ')}`);
    }
    acknowledgeAllCatalogue(store);
    assert.equal(exportGateOf(store.get()).canExport, true);
    assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
  });

  test('KI-019: picks reset on a new base file, Remove, a failed review, an as-on change and a scope change', () => {
    const picked = (store: Store) => { store.dispatch({ type: 'deck-pick', id: 'C-01', on: false }); assert.notEqual(store.get().deckPicks, null); };
    // a new base file
    let { store } = storeOf('syn-standard');
    picked(store);
    store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
    assert.equal(store.get().deckPicks, null);
    // Remove
    ({ store } = storeOf('syn-standard'));
    picked(store);
    store.dispatch({ type: 'remove' });
    assert.equal(store.get().deckPicks, null);
    // a failed review: the engine throws on the next computation
    const w = nodeWiring();
    let fail = false;
    const failing: Wiring = { ...w, computeReview: (req) => { if (fail) throw new Error('synthetic engine failure'); return w.computeReview(req); } };
    ({ store } = storeOf('syn-standard', { wiring: failing }));
    picked(store);
    fail = true;
    store.dispatch({ type: 'family-label', label: 'Another Label' });
    assert.equal(store.get().review, null);
    assert.equal(store.get().deckPicks, null);
    // an as-on change
    ({ store } = storeOf('syn-standard'));
    picked(store);
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 10, 31) });
    assert.equal(store.get().deckPicks, null);
    // a scope change
    ({ store } = storeOf('syn-standard'));
    picked(store);
    store.dispatch({ type: 'scope-picked', key: firstClientKey(store) });
    assert.equal(store.get().deckPicks, null);
    // an acknowledgement or a label edit keeps them
    ({ store } = storeOf('syn-standard'));
    picked(store);
    store.dispatch({ type: 'family-label', label: 'Kept Label' });
    assert.notEqual(store.get().deckPicks, null);
  });

  test('a deck is built from the current review: a new as-on date and label are in the next deck', async () => {
    const { store, w } = storeOf('syn-standard', { irr: true, label: 'First Label' });
    await store.exportFrameDeck({ kind: 'section', sectionId: 'portfolio-overview' });
    assert.equal((w as NodeWiring).last.pptx!.fileName, 'First_Label_Portfolio_Update_2026-09-30_PREVIEW.pptx');
    store.dispatch({ type: 'as-on', day: ymdToDay(2026, 10, 31) });
    store.dispatch({ type: 'family-label', label: 'Second Label' });
    acknowledgeAllCatalogue(store);
    await store.exportFrameDeck({ kind: 'section', sectionId: 'portfolio-overview' });
    const kept = (w as NodeWiring).last.pptx!;
    assert.equal(kept.fileName, 'Second_Label_Portfolio_Update_2026-10-31_PREVIEW.pptx');
    const text = (await inv(kept.bytes)).map(slideText).join('\n');
    assert.ok(text.includes('31 Oct 2026'));
    assert.ok(!text.includes('30 Sep 2026'));
  });

  test('family A then family B: nothing of A in B\'s deck (slide text and speaker notes)', async () => {
    const { store, w } = storeOf('family-a', { label: 'Alpha Synthetic Family' });
    const a = store.get().review!;
    await store.exportFrameDeck({ kind: 'full' });
    const aText = (await inv((w as NodeWiring).last.pptx!.bytes)).map(slideText).join('\n');
    assert.ok(aText.length > 0);
    const f = fixtureById('family-b');
    store.dispatch({ type: 'file-picked', fileName: 'family-b.xlsx', bytes: f.bytes });
    for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
    store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
    store.dispatch({ type: 'as-on', day: AS_ON });
    store.dispatch({ type: 'family-label', label: 'Beta Synthetic Family' });
    acknowledgeAllCatalogue(store);
    const b = store.get().review!;
    await store.exportFrameDeck({ kind: 'full' });
    const bDeck = (w as NodeWiring).last.pptx!;
    const bText = (await inv(bDeck.bytes)).map(slideText).join('\n');
    const bNames = new Set(b.holdings.map((h) => h.instrumentName));
    const onlyA = [...new Set(a.holdings.map((h) => h.instrumentName))].filter((n) => !bNames.has(n));
    assert.ok(onlyA.length > 0, 'the two families differ');
    for (const n of onlyA) assert.ok(!bText.includes(n), `B's deck holds A's ${n}`);
    for (const c of a.clients) if (!b.clients.some((x) => x.label === c.label)) assert.ok(!bText.includes(c.label), `B's deck holds A's client ${c.label}`);
    assert.ok(!bText.includes('Alpha Synthetic'));
    assert.ok(!bDeck.fileName.includes('Alpha'));
    // The file's properties too.
    const zip = await lib.JSZip.loadAsync(bDeck.bytes);
    assert.ok(!(await zip.file('docProps/core.xml')!.async('string')).includes('Alpha'));
  });
});

describe('W-7: renderers and the marker', () => {
  test('every slide the plan can offer has a renderer; none is silently dropped', () => {
    const { store } = storeOf('syn-standard', { irr: true });
    for (const key of ['family', firstClientKey(store)]) {
      store.dispatch({ type: 'scope-picked', key });
      const inputs = { ...deckInputsOf(store.get())!, irrReturns: store.get().irr.returns };
      const plan = deckPlanOf(inputs);
      const content = screenRenderers(inputs, plan);
      for (const c of RENDERED_COMPONENTS) assert.equal(typeof content[c], 'function', c);
      for (const s of plan.manifest.slides) {
        if (s.role !== 'content') continue;
        const offered = plan.picker.groups.flatMap((g) => g.entries).find((e) => e.id === s.id)!;
        if (offered.state !== 'unavailable') assert.ok(content[s.component], `${s.id} offered without a renderer`);
        else assert.ok(offered.reason, `${s.id} unavailable without a reason`);
      }
      // The full selection leaves out exactly the unavailable slides, each with its reason.
      const full = resolveSelection(plan.manifest, { scope: 'full' });
      assert.ok(full.ids.includes('C-05'));
      assert.equal(full.left.length + full.ids.length, plan.manifest.slides.length);
    }
  });

  test('W-187: a Direct Equity only review: C-22 offered, its one table the screen\'s Direct Equity bucket', () => {
    const { store } = storeOf('family-a');
    const s = store.get();
    const perf = s.performance!;
    const only = { ...perf, regular: perf.regular.filter((b) => b.key === 'Direct Equity') };
    const plan = deckPlanOf({ ...deckInputsOf(s)!, performance: only });
    const e = plan.picker.groups.flatMap((g) => g.entries).find((x) => x.id === 'C-22')!;
    assert.equal(e.state, 'selectable');
    assert.deepEqual(deckPerformanceVM(only).vm.buckets.map((b) => b.key), ['Direct Equity']);
    assert.equal(plan.notes['C-22'], NOTE_C22_PLAN);
  });

  test('follow-up 3 / F8: C-08 draws ctx.previewMarker; a final build without approved text is still refused', async () => {
    const { store } = storeOf('syn-standard');
    const s = store.get();
    const noMarker = { ...s.vm!, meta: { ...s.vm!.meta, previewMarker: null } };
    const { inv: withCtx } = await deckOf((p) => renderC08(p, noMarker, { logo: null, measure: cambria, previewMarker: PREVIEW_MARKER }));
    assert.ok(withCtx.slides.every((x) => x.shapes.some((o) => o.name === 'chrome preview marker' && o.text === PREVIEW_MARKER)));
    const { inv: none } = await deckOf((p) => renderC08(p, s.vm!, { logo: null, measure: cambria, previewMarker: null }));
    assert.ok(none.slides.every((x) => !x.shapes.some((o) => o.name === 'chrome preview marker')));
    // The screen's renderers in a final build with no approved disclaimer (Q-07): refused.
    const inputs = { ...deckInputsOf(s)!, irrReturns: null };
    const plan = deckPlanOf(inputs);
    const opts = { title: 't', logo: null, mode: 'final' as const, disclaimer: null, previewMarker: null, content: screenRenderers(inputs, plan) as Record<string, ContentRenderer>, now: () => '2026-10-24T00:00:00.000Z' };
    await assert.rejects(buildSelectedDeck(plan.manifest, { scope: 'full' }, opts, lib), /final deck is refused/);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// C-21 subtotals once, and the protected marker notes on an overflowing page

/** A client of many rows (Equity with `equity` funds, Debt with `debt`), from the standard sample book. */
function bigClient(equity: number, debt: number): HoldingsVM {
  const base = sampleReview('standard');
  const eqT = base.holdings.find((h) => h.instrumentName.startsWith('Sample Bluechip')) as Holding;
  const dtT = base.holdings.find((h) => h.instrumentName.startsWith('Sample Corporate Bond')) as Holding;
  const make = (t: Holding, tag: string, count: number): Holding[] => Array.from({ length: count }, (_x, i) => {
    const cmv = Math.round((0.10 + (i + 1) * 0.01) * 100) / 100;
    return { ...t, id: `${t.id}-${tag}${i}` as Holding['id'], instrumentName: `Synthetic ${tag} Fund ${String(i + 1).padStart(2, '0')}`, cmv: { ...t.cmv, kind: 'value', v: cmv } as Holding['cmv'] };
  });
  const review = { ...base, holdings: [...make(eqT, 'Equity', equity), ...make(dtT, 'Debt', debt)] };
  const vm = buildHoldingsVM(review);
  return { ...vm, clients: vm.clients.slice(0, 1) };
}

/** The reviewer's client (V-54): 22 equity funds, 12 PMS, 25 debt funds of one client; `markers` adds missing XIRR,
 * missing invested values, losses and filler notes, so the pages overflow. */
function reviewerClient(markers: boolean): HoldingsVM {
  const base = sampleReview('standard');
  const pick = (p: string) => base.holdings.find((h) => h.instrumentName.startsWith(p)) as Holding;
  const eqT = pick('Sample Bluechip'), dtT = pick('Sample Corporate Bond'), pmsT = pick('Sample Value Strategy');
  const o = markers ? { noXirr: [1, 3], noInv: [2], loss: [4, 5] } : { noXirr: [] as number[], noInv: [] as number[], loss: [4] };
  const make = (t: Holding, tag: string, n: number): Holding[] => Array.from({ length: n }, (_x, i) => {
    const cmv = Math.round((0.10 + (i + 1) * 0.01) * 100) / 100;
    const h = { ...t, clientId: eqT.clientId, clientLabel: eqT.clientLabel, id: `${t.id}-${tag}${i}` as Holding['id'], instrumentName: `Synthetic ${tag} ${String(i + 1).padStart(2, '0')}`, cmv: { ...t.cmv, kind: 'value', v: cmv } as Holding['cmv'] } as Holding;
    if (o.loss.includes(i)) (h as { invested: unknown }).invested = { ...t.invested, kind: 'value', v: cmv + 0.05 };
    if (o.noXirr.includes(i)) (h as { xirr: unknown }).xirr = { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'synthetic' };
    if (o.noInv.includes(i)) (h as { invested: unknown }).invested = { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'synthetic' };
    return h;
  });
  const review = { ...base, holdings: [...make(eqT, 'EqMF', 22), ...make(pmsT, 'EqPMS', 12), ...make(dtT, 'Debt', 25)] };
  const vm = buildHoldingsVM(review);
  const client = vm.clients.find((c) => c.key === eqT.clientId)!;
  const fill = markers ? Array.from({ length: 6 }, (_x, i) => `Synthetic filler note ${i + 1}, long enough to take room in the footnote band so the page overflows into the speaker notes of the slide.`) : [];
  return { ...vm, clients: [{ ...client, notes: [...fill, ...client.notes] }] };
}

// The reviewer's two cases ran over 4 and 9 pages at 09fe9a5. W-56c H1: the protected notes no longer cut the rows of a page
// (the notes box above the footnote line takes what it needs, per page), so both run over 4 pages, as their 59 rows need.
for (const [markers, minPages] of [[false, 4], [true, 4]] as const) {
  test(`B1, F1: C-21 in the deck, ${minPages}+ pages: each subtotal and the Grand Total print once; the sums add up`, async () => {
    const vm = reviewerClient(markers);
    const client = vm.clients[0]!;
    const { inv: deck } = await deckOf((p) => renderC21(p, vm, { logo: null, measure: cambria, previewMarker: null, subtotals: 'where-group-starts', asOnText: '30 Sep 2026' }));
    assert.equal(deck.slides.length, minPages, `${deck.slides.length} pages`);
    for (const s of deck.slides) assertContentArea(s);
    const cmvCol = vm.columns.findIndex((c) => c.id === 'cmv');
    const groups = new Set(client.rows.filter((r) => r.level === 'asset' || r.level === 'product').map((r) => r.name));
    const num = (t: string): number => Number(t.replace(/[^0-9.\-]/g, ''));
    let items = 0; let subtotals = 0; let grand = 0; let grandRows = 0; let sumAll = 0;
    const assetSubs: number[] = [];
    deck.slides.forEach((s, p) => {
      const last = p === deck.slides.length - 1;
      const rows = s.tables[0]!.rows.slice(1);
      const hasGrand = rows.some((r) => r.cells[0]!.text.startsWith('Grand Total'));
      assert.equal(hasGrand, last, `page ${p + 1}: the Grand Total only on the last page`);
      for (const r of rows) {
        const name = r.cells[0]!.text.replace(/[†‡§]/g, '');
        const t = r.cells[cmvCol]!.text;
        if (name.startsWith('Grand Total')) { grandRows++; grand = num(t); sumAll += num(t); continue; }
        const base = name.endsWith(CONTINUED) ? name.slice(0, -CONTINUED.length) : name;
        if (groups.has(base)) {
          if (name.endsWith(CONTINUED)) assert.equal(t, '', `page ${p + 1}: "${name}" has no figure`);
          else assert.notEqual(t, '', `page ${p + 1}: "${name}" carries the figures where the group starts`);
          if (t !== '') { subtotals += num(t); sumAll += num(t); if (base === 'Equity' || base === 'Debt') assetSubs.push(num(t)); }
          continue;
        }
        if (t !== '') { items += num(t); sumAll += num(t); }
      }
      const foot = onSlideNotes(s);
      assert.ok(foot.includes(SUBTOTAL_NOTE), `page ${p + 1}: the subtotal note on every page`);
      // W-56c H1: every page prints a figure of a holding, the as-on date and the caption.
      assert.ok(rows.some((r) => r.cells[0]!.text.startsWith('Synthetic') && r.cells[cmvCol]!.text !== ''), `page ${p + 1}: a holding's figure`);
      assert.ok(foot.includes('Portfolio as on 30 Sep 2026.') && foot.includes(client.caption), `page ${p + 1}: the as-on date and the caption`);
      assert.ok(!s.notes.includes(client.caption) && !s.notes.includes('Portfolio as on'), `page ${p + 1}: neither only in the speaker notes`);
      // W-56c H3: notes come from what is printed: a "p" note only with a printed p, a dash note only with a printed dash.
      const printedCells = rows.flatMap((r) => r.cells.slice(1).map((c) => c.text));
      if (/marked p\b|p marks/.test(foot)) assert.ok(printedCells.some((x) => /\dp$/.test(x)), `page ${p + 1}: a p note without a p`);
      if (/A dash marks/.test(foot)) assert.ok(printedCells.includes('—'), `page ${p + 1}: a dash note without a dash`);
      for (const r of rows) if (r.cells[0]!.text.endsWith(CONTINUED)) assert.ok(!/[†‡§]/.test(r.cells[0]!.text), `page ${p + 1}: a blank row prints no marker`);
    });
    assert.equal(grandRows, 1);
    // By hand: the printed figures add up to the items + every group subtotal once + ONE Grand Total, and the Grand Total
    // equals the asset subtotals (Equity, Debt) added.
    assert.equal(Math.round(sumAll * 100), Math.round((items + subtotals + grand) * 100));
    assert.equal(assetSubs.length, 2);
    assert.equal(Math.round(grand * 100), Math.round((assetSubs[0]! + assetSubs[1]!) * 100));
    // The default mode is unchanged: the Grand Total on every page.
    const { inv: every } = await deckOf((p) => renderC21(p, vm, { logo: null, measure: cambria, previewMarker: null }));
    assert.ok(every.slides.every((s) => s.tables[0]!.rows.some((r) => r.cells[0]!.text.startsWith('Grand Total'))));
  });
}

const FILLER = Array.from({ length: 8 }, (_x, i) => `Synthetic long note number ${i + 1} that takes room in the footnote band of the slide and must move to the speaker notes when it does not fit.`);

test('protected marker notes, C-21: the dagger, double dagger and "p" notes stay on an overflowing page', async () => {
  const vm = buildHoldingsVM(sampleReview('standard'));
  const c = vm.clients[0]!;
  const rows = c.rows.map((r, i) => {
    if (r.level === 'asset') return { ...r, markers: [DAGGER] };
    if (r.level === 'item' && i === c.rows.findIndex((x) => x.level === 'item')) {
      const id = Object.keys(r.cells)[0] as keyof typeof r.cells;
      return { ...r, markers: [DOUBLE_DAGGER], cells: { ...r.cells, [id]: { ...r.cells[id], marker: 'p' } } };
    }
    return r;
  });
  const notes = {
    dagger: `${DAGGER} The rows marked ${DAGGER} average only the holdings with a value (synthetic).`,
    double: `${DOUBLE_DAGGER} Invested value counts only the holdings that have one (synthetic).`,
    p: 'A figure marked p counts only part of its row\'s holdings; the notes above give the counts.',
  };
  const one = { ...vm, clients: [{ ...c, rows, notes: [...FILLER, notes.dagger, notes.double, notes.p] }] };
  const { inv: deck } = await deckOf((p) => renderC21(p, one, { logo: null, measure: cambria, previewMarker: null }));
  for (const s of deck.slides) {
    const foot = s.shapes.find((o) => o.name === 'chrome footnote')!.text;
    assert.ok(s.notes.length > 0, 'the page overflows to the speaker notes');
    for (const n of Object.values(notes)) assert.ok(foot.includes(n), `slide ${s.index}: "${n.slice(0, 20)}" stays on the slide`);
  }
});

test('protected marker notes, C-21 (deck words): the dagger, double dagger and "p" notes stay on an overflowing page', async () => {
  const vm = buildHoldingsVM(sampleReview('standard'), { deck: true });
  const c = vm.clients[0]!;
  const rows = c.rows.map((r, i) => {
    if (r.level === 'asset') return { ...r, markers: [DAGGER] };
    if (r.level === 'item' && i === c.rows.findIndex((x) => x.level === 'item')) {
      const id = Object.keys(r.cells)[0] as keyof typeof r.cells;
      return { ...r, markers: [DOUBLE_DAGGER], cells: { ...r.cells, [id]: { ...r.cells[id], marker: 'p' } } };
    }
    return r;
  });
  const notes = {
    dagger: `${DAGGER} The rows marked ${DAGGER} average only the holdings with a value (synthetic).`,
    double: `${DOUBLE_DAGGER} Invested value counts only the holdings that have one (synthetic).`,
    p: 'A figure marked p counts only part of its row\'s holdings; the notes above give the counts.',
  };
  const one = { ...vm, clients: [{ ...c, rows, notes: [...FILLER, notes.dagger, notes.double, notes.p] }] };
  const { inv: deck } = await deckOf((p) => renderC21(p, one, { logo: null, measure: cambria, previewMarker: null }));
  for (const s of deck.slides) {
    const foot = s.shapes.find((o) => o.name === 'chrome footnote')!.text;
    assert.ok(s.notes.length > 0, 'the page overflows to the speaker notes');
    for (const n of Object.values(notes)) assert.ok(foot.includes(n), `slide ${s.index}: "${n.slice(0, 20)}" stays on the slide`);
  }
});

test('W-56c F7: a page printing "p" (and no dagger) keeps the dagger notes the "p" note sends the reader to', async () => {
  const vm = buildHoldingsVM(sampleReview('standard'));
  const c = vm.clients[0]!;
  const first = c.rows.findIndex((x) => x.level === 'item');
  const rows = c.rows.map((r, i) => {
    if (i !== first) return { ...r, markers: [] };
    const id = Object.keys(r.cells)[0] as keyof typeof r.cells;
    return { ...r, markers: [], cells: { ...r.cells, [id]: { ...r.cells[id], marker: 'p' } } };
  });
  const notes = {
    dagger: `${DAGGER} The rows marked ${DAGGER} average only the holdings with a value (synthetic).`,
    double: `${DOUBLE_DAGGER} Invested value counts only the holdings that have one (synthetic).`,
    p: `A figure marked p counts only part of its row's holdings; the ${DAGGER} and ${DOUBLE_DAGGER} notes above give the counts.`,
  };
  const one = { ...vm, clients: [{ ...c, rows, notes: [...FILLER, notes.dagger, notes.double, notes.p] }] };
  const { inv: deck } = await deckOf((p) => renderC21(p, one, { logo: null, measure: cambria, previewMarker: null, subtotals: 'where-group-starts' }));
  for (const s of deck.slides) {
    const foot = onSlideNotes(s);
    if (!foot.includes(notes.p)) continue;
    assert.ok(foot.includes(notes.dagger) && foot.includes(notes.double), `slide ${s.index}: the notes the p note names are on the slide`);
  }
  assert.ok(deck.slides.some((s) => onSlideNotes(s).includes(notes.p)));
});

test('protected marker notes, C-22: the "a" and dagger notes stay on an overflowing page', async () => {
  const { store } = storeOf('family-a');
  const perf = buildPerformanceVM(store.get().performance, 'regular');
  const b = perf.buckets.find((x) => x.rows.some((r) => r.kind === 'fund'))!;
  const fi = b.rows.findIndex((r) => r.kind === 'fund');
  const fund = b.rows[fi]!;
  assert.ok(fund.kind === 'fund');
  const t = b.cols[0]!;
  const cell = fund.cells[t] ?? { text: '1.00', marker: null, negative: false, footnoteStatus: null };
  const marked = { ...fund, marker: DAGGER, cells: { ...fund.cells, [t]: { ...cell, marker: 'a' } } };
  const notes = { a: 'a: 1 fund is under one year old, so its since-inception return is shown as an absolute return (synthetic).', dagger: `${DAGGER} 1 scheme has only a Direct plan: the figures are that plan's (synthetic).` };
  const bucket = { ...b, rows: b.rows.map((r, i) => (i === fi ? marked : r)), notes: [...FILLER, notes.a, notes.dagger] };
  const { inv: deck } = await deckOf((p) => renderC22(p, { ...perf, buckets: [bucket] }, { logo: null, measure: cambria, previewMarker: null }));
  const page = deck.slides.find((s) => s.tables[0]!.rows.some((r) => r.cells[0]!.text.startsWith(fund.name)))!;
  const foot = page.shapes.find((o) => o.name === 'chrome footnote')!.text;
  assert.ok(page.notes.length > 0, 'the page overflows to the speaker notes');
  for (const n of Object.values(notes)) assert.ok(foot.includes(n), `"${n.slice(0, 20)}" stays on the slide`);
});

// ---------------------------------------------------------------------------------------------------------------
// The workbook (the moderator's rule C)

describe('the workbook: the look-through sheets', () => {
  test('with a look-through in the store: Equity Analytics, Debt Analytics, Overlap in §14 order, each naming the Family scope', async () => {
    const { store, w } = storeOf('syn-standard');
    assert.ok(lookthroughExportOf(store.get()));
    await store.exportWorkbook();
    const wb = readXlsx((w as NodeWiring).last.xlsx!.bytes);
    const names = wb.sheets.map((s) => s.name);
    const at = names.indexOf('Equity Analytics');
    assert.ok(at > 0);
    assert.deepEqual(names.slice(at, at + 3), ['Equity Analytics', 'Debt Analytics', 'Overlap']);
    // W-89 (E-86): §14 sheet 6, Observations, sits just before them; W-205 round 3: then the two CIO pages
    // W-211: then the four supporting CIO pages; W-232: then the four stage-3 CIO pages
    assert.deepEqual(names.slice(at - 11, at), ['Observations', 'Portfolio Observations', 'Funds Doing the Same Job', 'Fund Quality and Risk', 'Cost Efficiency', 'Debt Portfolio', 'PMS and AIF', 'Economic Look-through', 'Liquidity and Cash Flow', 'Discussion Points', 'Data and Methodology']);
    for (const n of ['Equity Analytics', 'Debt Analytics']) {
      const t = sheetTable(sheetByName(wb, n));
      assert.equal(t[1]![1], 'Family', `${n}: its first row names the scope`);
    }
    assert.ok(sheetTable(sheetByName(wb, 'Overlap'))[1]!.includes('Scope: Family'), 'Overlap: its first row names the scope');
    const readMe = sheetTable(sheetByName(wb, 'Read Me and Controls')).map((r) => r[0]);
    for (const n of ['Observations sheet', 'Equity Analytics sheet', 'Debt Analytics sheet', 'Overlap sheet']) assert.ok(readMe.includes(n), n);
  });

  test('with none: the workbook is byte-identical to the export without the look-through input', async () => {
    const { lookthrough: _lt, ...rest } = nodeWiring();
    const calls: unknown[][] = [];
    const w: Wiring = { ...rest, exportWorkbook: (...args) => { calls.push(args); return rest.exportWorkbook(...args); } };
    const { store } = storeOf('syn-standard', { wiring: w });
    assert.equal(lookthroughExportOf(store.get()), null);
    await store.exportWorkbook();
    const [review, vm, returns, extra] = calls[0] as Parameters<Wiring['exportWorkbook']>;
    assert.ok(!('lookthrough' in (extra ?? {})));
    // W-89 (E-86): the observations are passed without a look-through too (every rule not evaluated, the screen's lead)
    assert.ok(extra?.observations && 'vm' in extra.observations && extra.observations.lead === NO_LOOKTHROUGH_LEAD);
    // W-114 (W-106 code review F2): the comparison build carries the store's mode, Review Only
    assert.equal(extra.mode, 'RO');
    const before = buildOverviewWorkbook({ ...workbookInputFrom(review, vm, returns), clientHoldings: buildHoldingsVM(review), ...(extra?.performance ? { performance: extra.performance } : {}), observations: extra.observations, ...(extra.cioPages ? { cioPages: extra.cioPages } : {}), ...(extra.mode ? { mode: extra.mode } : {}) }); // W-106: the mode, as the store passes it
    assert.deepEqual((rest as NodeWiring).last.xlsx!.bytes, before);
  });
});

test('B2: C-08 keeps the note of a marker it prints ("p") on the slide when the footnote overflows', async () => {
  const vm = buildOverviewVM(sampleReview('blank-invested'));
  const fill = Array.from({ length: 6 }, (_x, i) => ({ id: `fill${i}`, text: `Synthetic filler note ${i + 1}, long enough to take room in the footnote band so the page overflows into the speaker notes.` }));
  const k0 = vm.kpis[0]!;
  const forced = { ...vm, notes: [...fill, ...vm.notes], kpis: [{ ...k0, figure: { ...k0.figure, notes: [...fill.map((f) => f.id), ...k0.figure.notes] } }, ...vm.kpis.slice(1)] } as typeof vm;
  const { inv: deck } = await deckOf((p) => renderC08(p, forced, { logo: null, measure: cambria, previewMarker: PREVIEW_MARKER }));
  const s = deck.slides[0]!;
  const printed = [...s.shapes.map((o) => o.text), ...s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))].join(' ');
  assert.match(printed, /\dp\b/, 'the slide prints a figure marked p');
  const pNote = vm.notes.find((n) => n.text.startsWith('p:') || /marked p\b/.test(n.text))!;
  assert.ok(pNote, 'the view-model has the p note');
  const foot = s.shapes.find((o) => o.name === 'chrome footnote')!.text;
  assert.ok(s.notes.length > 0, 'the footnote overflows to the speaker notes');
  assert.ok(foot.includes(pNote.text), 'the p note stays on the slide');
  assert.ok(!s.notes.includes(pNote.text), 'and is not only in the speaker notes');
});

test('F2: the XIRR caption says the source of each row kind; C-21 and C-24 in a client deck each name their source', async () => {
  const { store, w } = storeOf('syn-standard', { irr: true });
  for (const irr of [null, store.get().irr.returns]) {
    const vm = buildHoldingsVM(store.get().review!, { returns: irr });
    for (const c of vm.clients) {
      const items = c.sheet.rows.filter((r) => r.level === 'item');
      const subs = c.sheet.rows.filter((r) => r.level !== 'item');
      // W-186 (D213): a holding's row is the IRR file's when the holding is joined to its transactions (holdingSource)
      assert.ok(items.every((r) => r.xirrSource === 'holding'), 'every holding row is the holding\'s own figure');
      const ids = new Set(store.get().review!.holdings.filter((h) => h.returnsAsLoaded !== undefined).map((h) => h.id as string));
      assert.ok(ids.size > 0, 'the store gives joined holdings the IRR file\'s figures');
      for (const r of items) assert.equal(r.holdingSource === 'irr-file', ids.has(r.holdingIds[0] as string), r.label);
      // CR-0028 (KI-535): an asset or product row is its one holding's figure, or the XIRR of its holdings' pooled transactions;
      // the Grand Total is the client's own from the IRR file, or weighted by market value without one
      const itemIrr = items.filter((r) => r.holdingSource === 'irr-file').length;
      const grand = subs.find((r) => r.level === 'grand')!;
      assert.equal(grand.xirrSource, irr ? 'irr' : 'cmv-weighted');
      const kind = itemIrr === 0 ? 'base' : itemIrr === items.length ? 'all' : 'rows';
      const want = XIRR_CAPTION[irr ? `${kind}Irr` : kind];
      assert.ok(subs.every((r) => r.level === 'grand' || ((r.xirrSource === 'holding') === (r.holdingIds.length === 1) && r.xirrSource !== 'cmv-weighted')));
      assert.equal(c.caption, want);
    }
  }
  store.dispatch({ type: 'scope-picked', key: firstClientKey(store) });
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.ok(out.kind === 'deck');
  const slides = await inv((w as NodeWiring).last.pptx!.bytes);
  const foots = slides.map((s) => s.shapes.find((o) => o.name === 'chrome footnote')?.text ?? '');
  assert.ok(foots.some((f) => [C24_SOURCE_IRR, C24_SOURCE_BASE, C24_SOURCE_MIXED].some((x) => f.includes(x))), 'C-24 names its XIRR source');
  assert.ok(foots.some((f) => Object.values(XIRR_CAPTION_DECK).some((x) => f.includes(x))), 'C-21 names its sources'); // W-186: the caption of D213
});

test('W-56c N1: the family deck ties every C-24 XIRR to its true source on the slide; the D11 note stays on the slide', async () => {
  const { store, w } = storeOf('syn-standard', { irr: true });
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.ok(out.kind === 'deck');
  const vm = store.get().irr.returns!;
  const fam = buildReturnsVM(vm, store.get().review!).scopes.find((x) => x.key === 'family')!;
  const rows = fam.lists.flatMap((l) => l.rows);
  const kinds = new Set(rows.map((r) => r.xirrSource));
  assert.ok(kinds.has('irr') && (kinds.has('base') || kinds.has('mixed')), 'the family scope has both kinds of line (the reviewer case)');
  // W-141 re-pin (D111, the Moderator's decision under the owner's delegation of 10 Dec 2026): the slide prints the note's
  // deck form, without "(D11)" (here all names fit: the full list, the base file's order).
  const d11 = deckNoteText(fam.notes.find((x) => x.id === 'holdings-without-flows')!);
  const slides = (await inv((w as NodeWiring).last.pptx!.bytes)).filter((s) => s.tables.some((t) => t.name.startsWith('C-24 ')));
  assert.ok(slides.length > 0);
  let base = 0;
  for (const s of slides) {
    const foot = onSlideNotes(s);
    assert.ok(!foot.includes("not the base file's figures"), 'the false sentence is gone');
    for (const t of s.tables.filter((x) => x.name.startsWith('C-24 '))) {
      for (const r of t.rows.slice(1)) {
        const label = r.cells[0]!.text;
        const row = rows.find((x) => x.label === label)!;
        assert.ok(row, label);
        const xirr = r.cells[3]!.text; // W-186: XIRR is the fourth column (Market Value the second)
        const usesBase = row.xirrSource === 'base' || row.xirrSource === 'mixed';
        // each figure is tied by the sentence or the marker to its true source
        if (usesBase) {
          base += 1;
          assert.equal(xirr, row.xirr.display.text + C24_BASE_MARKER, `${label} is marked`);
          assert.ok(foot.includes(C24_SOURCE_MIXED), 'the sentence names the marked rows');
          assert.ok(foot.includes(d11), 'the D11 note is on the slide');
        } else {
          assert.equal(xirr, row.xirr.display.text, `${label} carries no marker`);
          assert.ok(foot.includes(C24_SOURCE_IRR) || foot.includes(C24_SOURCE_MIXED));
        }
      }
    }
    // nothing about a figure's source is only in the speaker notes
    assert.ok(!s.notes.includes(d11) || foot.includes(d11));
    assert.ok(!s.notes.includes('XIRR: '));
  }
  assert.ok(base >= 3, 'the base-file lines (Flexi Cap, Gold, the PMS) are printed and marked');
  // W-56c F6 (second half): C-24 names the as-on date on every slide
  for (const s of slides) assert.ok(onSlideNotes(s).startsWith(`Portfolio as on ${store.get().vm!.meta.asOnText}.`), `slide ${s.index}: the as-on date`);
});

test('W-56c N1: a page of IRR-file lines only, or of base-file lines only, says so in one sentence and prints no marker', async () => {
  const { store } = storeOf('syn-standard', { irr: true });
  const rvm = buildReturnsVM(store.get().irr.returns!, store.get().review!);
  const fam = rvm.scopes.find((x) => x.key === 'family')!;
  for (const kind of ['irr', 'base'] as const) {
    const scope = { ...fam, lists: fam.lists.map((l) => ({ ...l, rows: l.rows.filter((r) => r.xirrSource === kind) })) };
    const { inv: deck } = await deckOf((p) => renderC24(p, scope, { logo: null, measure: cambria, previewMarker: PREVIEW_MARKER, sourceSentence: true }));
    assert.ok(deck.slides.length > 0);
    for (const s of deck.slides) {
      const foot = onSlideNotes(s);
      assert.ok(foot.includes(kind === 'irr' ? C24_SOURCE_IRR : C24_SOURCE_BASE), kind);
      assert.ok(!foot.includes(C24_SOURCE_MIXED));
      for (const t of s.tables) for (const r of t.rows.slice(1)) assert.ok(!r.cells[3]!.text.endsWith(C24_BASE_MARKER), 'no marker'); // W-186: the fourth column
    }
  }
});

test('F3: a marker note only beside its marker; a dash names itself as a dash; the reason of a dash stays on the slide', async () => {
  const { store, w } = storeOf('syn-standard', { irr: true });
  const key = firstClientKey(store);
  store.dispatch({ type: 'scope-picked', key });
  const out = await store.exportFrameDeck({ kind: 'section', sectionId: 'holdings-performance' });
  assert.ok(out.kind === 'deck');
  const slides = (await inv((w as NodeWiring).last.pptx!.bytes)).filter((s) => s.shapes.some((o) => o.name === 'C-21 section label'));
  assert.ok(slides.length > 0);
  // W-163 (D189 U5): the slide's own words (the deck form of the view-model)
  const vm = buildHoldingsVM(store.get().review!, { returns: store.get().irr.returns, deck: true });
  const client = vm.clients.find((c) => c.key === key.slice('client:'.length).split(',')[0])!;
  let dashReasons = 0;
  for (const s of slides) {
    const foot = onSlideNotes(s);
    const cells = s.tables[0]!.rows.slice(1).flatMap((r) => r.cells.slice(1).map((c) => c.text));
    const names = s.tables[0]!.rows.slice(1).map((r) => r.cells[0]!.text);
    if (/p marks a figure/.test(foot) || /marked p\b/.test(foot)) assert.ok(cells.some((t) => /\dp$/.test(t)), `slide ${s.index}: a p note without a p`);
    for (const m of [DAGGER, DOUBLE_DAGGER]) if (foot.includes(`${m} `)) assert.ok(names.some((n) => n.includes(m)), `slide ${s.index}: a ${m} note without its marker`);
    // The reasons of the dashes this page prints: in the footnote, never only in the speaker notes.
    const dashed = s.tables[0]!.rows.slice(1).filter((r) => r.cells.slice(1).some((c) => c.text === '—')).map((r) => r.cells[0]!.text.replace(/[†‡§]/g, ''));
    for (const n of client.notes.filter((x) => /: (XIRR|BMXIRR|benchmark XIRR)[^.]* blank/.test(x))) {
      const path = n.slice(0, n.indexOf(': '));
      if (dashed.some((d) => path.includes(d))) { dashReasons++; assert.ok(foot.includes(n), `slide ${s.index}: "${n.slice(0, 40)}" stays on the slide`); }
    }
  }
  assert.ok(dashReasons > 0, 'the case has a dash with its reason (the reviewer\'s Grand Total XIRR)');
});

test('F4: the built slides a scope leaves out are named above the buttons, apart from the slides not built', () => {
  const { store } = storeOf('syn-standard', { irr: true });
  // A33: syn-standard has no look-through record, so the three analytics slides are named with their reasons too.
  const lt = [`${SCOPE_GAP_LEAD} Equity analytics (${R_C15_NONE}).`, `${SCOPE_GAP_LEAD} Debt analytics (${R_C16_NONE}).`, `${SCOPE_GAP_LEAD} Overlap matrix (${R_C17_NONE}).`];
  // A35: the client has no fired observation (C-13). W-185: the live page's SWOT has sentences for both scopes (C-14 is offered).
  // W-66b F3: the reason says how many rules were not evaluated or not tested (section 3's own lists for that client).
  // W-171: a Node page carries no Market Update block, so C-04 is named first with its reason (the built page carries the month's).
  const mu = `${SCOPE_GAP_LEAD} Market update (${MARKET_NONE}).`;
  // C-20b: syn-standard's funds have no 1Y, 3Y or 5Y return in the return data used, so Portfolio quants is named too
  const pq = `${SCOPE_GAP_LEAD} Portfolio quants (${R_NO_RETURN}).`;
  // W-176: the Taxation slides with no figure for this book (no holding placed in a class), at the deck's scope
  const tx = [['Long and short term gains', 'No holding of the scope is placed in a tax class'], ['Tax by holding', 'No holding of the scope is held in lots'],
    ['Tax harvesting', 'No gain or loss to harvest in the scope'], ['Tax losses', 'No holding of the scope is at a loss']].map(([t, r]) => `${SCOPE_GAP_LEAD} ${t} (${r}).`);
  assert.deepEqual(screen(store).scopeGaps, [mu, pq, ...lt, ...tx]);
  store.dispatch({ type: 'scope-picked', key: firstClientKey(store) });
  assert.deepEqual(screen(store).scopeGaps, [mu, `${SCOPE_GAP_LEAD} Asset allocation (${R_C08_SCOPE}).`, `${SCOPE_GAP_LEAD} Client Allocation (${R_C09_SCOPE}).`, `${SCOPE_GAP_LEAD} Mutual fund equity overview, Mutual fund analysis by category (${R_MFA_SCOPE}).`, `${SCOPE_GAP_LEAD} Distributor Allocation (${R_C10_SCOPE}).`, `${SCOPE_GAP_LEAD} IPS compliance (${R_C12_SCOPE}).`, pq, `${SCOPE_GAP_LEAD} Observations (No observation of this scope fired; of the 10 rules: 7 not evaluated, 1 did not fire, 2 not tested on this scope (section 3 lists them)).`, ...lt, ...tx, `${SCOPE_GAP_LEAD} Performance (${R_C22_SCOPE}).`, `${SCOPE_GAP_LEAD} Cost analysis (${R_C25_SCOPE}).`]);
  assert.ok(screen(store).scopeGaps.every((g) => !g.includes(REASON_NOT_BUILT)));
});

// ---------------------------------------------------------------------------------------------------------------
// W-56b: the code review's missing tests (C1 to C4)

/** A wiring whose decks are built with `renderers` standing in for the screen's, or whose build waits for `gate`. */
function deckWiring(o: { renderers?: Record<string, ContentRenderer>; before?: () => Promise<void>; throwing?: boolean } = {}): NodeWiring {
  const w = nodeWiring();
  const now = w.now;
  w.exportFrameDeck = async (input, req, logo, stillCurrent) => {
    if (o.before) await o.before();
    if (o.throwing) throw new Error('synthetic build failure');
    const deck = await buildScreenDeck(input, req, { logo, now, renderers: o.renderers }, lib);
    if (deck.kind === 'nothing-selected') return { kind: 'nothing-selected', reason: deck.reason };
    if (stillCurrent && !stillCurrent()) return { kind: 'stale', reason: DECK_STALE };
    w.last.pptx = { fileName: deck.fileName, bytes: deck.bytes, slideIds: deck.slideIds };
    return { kind: 'deck', result: { kind: 'pptx', fileName: deck.fileName, bytes: deck.bytes.length, sha256: 'x', audit: { at: now(), kind: 'export', summary: 's', detail: {} } }, slideIds: deck.slideIds };
  };
  return w;
}

test('C1: the after-build scan refuses a deck with a slide that does not show the marker\'s text; no file, a message', async () => {
  // The stub draws the marker SHAPE (frame-build's own check passes) with other words: only the text scan can catch it.
  const stub: ContentRenderer = (pptx, s, ctx) => {
    chromeSlide(pptx, { title: s.title, page: 1, pages: 1, logo: ctx.logo, previewMarker: ctx.previewMarker ? 'Draft copy only' : null, footnote: '' });
    return { pages: 1, charts: [] };
  };
  const w = deckWiring({ renderers: { 'C-08': stub } });
  const { store } = storeOf('syn-standard', { wiring: w });
  const log = store.get().exportLog.length;
  await assert.rejects(store.exportFrameDeck({ kind: 'section', sectionId: 'portfolio-overview' }), /A preview deck is refused: 1 slide\(s\) do not show "Preview build, not for client use"/);
  assert.equal(w.last.pptx, null);
  assert.equal(store.get().exportLog.length, log);
  assert.equal(store.get().busy, null);
  // The scan itself, on bytes: a marked deck passes, the same deck with one slide's marker text changed is refused.
  const ok = await buildScreenDeck({ ...deckInputsOf(store.get())!, irrReturns: null }, { scope: 'full' }, { logo: null, now: w.now }, lib);
  assert.ok(ok.kind === 'deck');
  await scanMarker(ok.bytes, lib);
  const zip = await lib.JSZip.loadAsync(ok.bytes);
  const xml = await zip.file('ppt/slides/slide2.xml')!.async('string');
  zip.file('ppt/slides/slide2.xml', xml.split(DECK_PREVIEW_MARKER).join('Draft copy only'));
  await assert.rejects(scanMarker(await zip.generateAsync({ type: 'uint8array' }), lib), /1 slide\(s\) do not show/);
});

describe('C2: each refusal cause of the gate, on each deck download and the workbook', () => {
  const downloads = [{ kind: 'full' }, { kind: 'picked' }, { kind: 'section', sectionId: 'portfolio-overview' }] as const;
  const causes: Array<[string, (store: Store) => void]> = [
    ['the review\'s own gate (no as-on date)', (store) => store.dispatch({ type: 'as-on', day: null })],
    ['a section in error', (store) => store.dispatch({ type: 'section-error', error: sectionErrorOf({ id: 'analytics', n: 4, title: 'Analytics' }, new Error('synthetic')) })],
    ['the catalogue (a High result not acknowledged)', () => undefined],
  ];
  for (const [name, cause] of causes) {
    test(name, async () => {
      const w = nodeWiring();
      const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
      store.dispatch({ type: 'file-picked', fileName: 'syn-standard.xlsx', bytes: fixtureById('syn-standard').bytes });
      store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
      store.dispatch({ type: 'as-on', day: AS_ON });
      if (!name.startsWith('the catalogue')) acknowledgeAllCatalogue(store);
      cause(store);
      const gate = exportGateOf(store.get());
      assert.equal(gate.canExport, false);
      assert.ok(gate.reasons.length > 0);
      assert.deepEqual(screen(store).gate.reasons, gate.reasons);
      const msg = `Export refused: ${gate.reasons.join(' ')}`;
      for (const d of downloads) await assert.rejects(store.exportFrameDeck(d), (err: Error) => err.message === msg, `${name}: ${d.kind}`);
      await assert.rejects(store.exportWorkbook(), (err: Error) => err.message === msg);
      assert.equal(w.last.pptx, null);
      assert.equal(w.last.xlsx, null);
      assert.equal(store.get().busy, null);
    });
  }
});

describe('C3: the busy flag', () => {
  test('two fast clicks give one file', async () => {
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => { release = r; });
    const w = deckWiring({ before: () => held });
    const { store } = storeOf('syn-standard', { wiring: w });
    const first = store.exportFrameDeck({ kind: 'full' });
    assert.equal(store.get().busy, 'pptx');
    assert.equal(store.get().deckBusy, 'full');
    await assert.rejects(store.exportFrameDeck({ kind: 'full' }), /another export is running/);
    await assert.rejects(store.exportWorkbook(), /another export is running/);
    release();
    assert.equal((await first).kind, 'deck');
    assert.equal(store.get().exportLog.filter((e) => e.kind === 'export').length, 1);
    assert.equal(store.get().busy, null);
  });

  test('an error during a build clears busy, the message reaches the caller, and the store stays usable', async () => {
    const w = deckWiring({ throwing: true });
    const { store } = storeOf('syn-standard', { wiring: w });
    await assert.rejects(store.exportFrameDeck({ kind: 'full' }), /synthetic build failure/);
    assert.equal(store.get().busy, null);
    assert.equal(store.get().deckBusy, null);
    store.dispatch({ type: 'deck-pick', id: 'C-01', on: false });
    assert.deepEqual(store.get().deckPicks, screen(store).picks);
    await store.exportWorkbook();
    assert.ok(w.last.xlsx);
  });
});

test('C4: a deck whose review is removed or replaced while it is built is not saved', async () => {
  for (const change of ['remove', 'new file'] as const) {
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => { release = r; });
    const w = deckWiring({ before: () => held });
    const { store } = storeOf('syn-standard', { wiring: w });
    const out = store.exportFrameDeck({ kind: 'full' });
    if (change === 'remove') store.dispatch({ type: 'remove' });
    else store.dispatch({ type: 'file-picked', fileName: 'family-b.xlsx', bytes: fixtureById('family-b').bytes });
    release();
    assert.deepEqual(await out, { kind: 'stale', reason: EXPORT_STALE.deck }, change); // W-72: the store's sentence
    assert.equal(w.last.pptx, null, change);
    assert.equal(store.get().exportLog.filter((e) => e.kind === 'export').length, 0, change);
  }
});

test('W-56c FU-1: an as-on change or a scope change while the deck is built: no file, a message, no audit entry', async () => {
  for (const change of ['as-on', 'scope'] as const) {
    let release: () => void = () => undefined;
    const held = new Promise<void>((r) => { release = r; });
    const w = deckWiring({ before: () => held });
    const { store } = storeOf('syn-standard', { wiring: w });
    const loaded = store.get().upload.loaded;
    const out = store.exportFrameDeck({ kind: 'full' });
    if (change === 'as-on') store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 29) });
    else store.dispatch({ type: 'scope-picked', key: firstClientKey(store) });
    assert.ok(change === 'as-on' ? store.get().asOn !== AS_ON : store.get().scopeKey !== 'family', `${change}: the change took effect`);
    assert.equal(store.get().upload.loaded, loaded, `${change}: the same base file (the session check alone would pass)`);
    release();
    assert.deepEqual(await out, { kind: 'stale', reason: EXPORT_STALE.deck }, change); // W-72: the store's sentence
    assert.equal(w.last.pptx, null, change);
    assert.equal(store.get().exportLog.filter((e) => e.kind === 'export').length, 0, change);
  }
  // unchanged review: saved and audited
  const w = deckWiring({});
  const { store } = storeOf('syn-standard', { wiring: w });
  assert.equal((await store.exportFrameDeck({ kind: 'full' })).kind, 'deck');
  assert.equal(store.get().exportLog.filter((e) => e.kind === 'export').length, 1);
});

test('F6 (code): a picked deck after a recompute that keeps the picks: a pick no longer offered is left out with its reason', async () => {
  const { store } = storeOf('syn-standard', { irr: true });
  for (const id of ['C-01', 'C-02', 'C-07', 'C-09', 'C-10', 'C-11', 'C-12', 'C-13', 'C-14', 'C-18', 'C-19', 'C-21', 'C-22', 'C-35', 'C-25', 'C-06']) store.dispatch({ type: 'deck-pick', id, on: false }); // W-176: C-35 too; A33: C-11 too; A35: C-07, C-13; W-117a: C-09; W-117b: C-10
  assert.deepEqual(store.get().deckPicks, ['C-08', 'C-24']);
  store.dispatch({ type: 'irr-remove' });
  acknowledgeAllCatalogue(store);
  assert.deepEqual(store.get().deckPicks, ['C-08', 'C-24'], 'the picks are kept');
  const picked = screen(store).downloads.find((d) => d.id === 'picked')!;
  // W-186 (D213 (5)): without the IRR file C-24 is still offered, drawn from the base file's XIRRs as live, so the pick stays
  assert.ok(!picked.left.includes(`Contributors and laggards: ${R_C24_NONE}`));
  const out = await store.exportFrameDeck({ kind: 'picked' });
  assert.ok(out.kind === 'deck');
  assert.deepEqual(out.slideIds, ['C-03:portfolio-overview', 'C-08', 'C-24', 'C-05']); // CR-0035: one section
});

test('H1: Sample Client A stays on one page (1 page at 09fe9a5), with its figures, the as-on date and the caption on it', async () => {
  const { store, w } = storeOf('syn-standard', { irr: true });
  store.dispatch({ type: 'scope-picked', key: firstClientKey(store) });
  await store.exportFrameDeck({ kind: 'section', sectionId: 'holdings-performance' });
  const pages = (await inv((w as NodeWiring).last.pptx!.bytes)).filter((s) => s.shapes.some((o) => o.name === 'C-21 section label'));
  assert.equal(pages.length, 1);
  const s = pages[0]!;
  const notes = onSlideNotes(s);
  assert.ok(notes.includes('Portfolio as on 30 Sep 2026.'));
  // W-186 (D213): two of client A's holdings take the transactions file's figures, so the caption of the mixed table
  assert.ok(notes.includes(XIRR_CAPTION_DECK.rowsIrr));
  assert.ok(!s.notes.includes(XIRR_CAPTION_DECK.rowsIrr));
  assert.ok(s.tables[0]!.rows.some((r) => r.cells[0]!.text.startsWith('Sample Bluechip')));
  assertContentArea(s);
});

// ---------------------------------------------------------------------------------------------------------------
// A33 (M4c): C-11 AMC allocation, C-15 equity analytics, C-16 debt analytics, C-17 overlap matrix in the screen's deck

describe('A33: the four analytics slides in the deck of the screen', () => {
  const tableText = (s: Slide, name: string): string[] => (s.tables.find((t) => t.name === name)?.rows ?? []).flatMap((r) => r.cells.map((c) => c.text));
  const slidesOf = async (bytes: Uint8Array, title: string): Promise<Slide[]> => (await inv(bytes)).filter((s) => s.shapes.some((o) => o.name === 'chrome title' && o.text.startsWith(title.toUpperCase())));

  test('family-a, family scope: the four slides are pickable, drawn from the family\'s view-models, each slide marked', async () => {
    const { store, w } = storeOf('family-a');
    const rows = screen(store).sections.flatMap((x) => x.rows);
    for (const id of ['C-11', 'C-15:current', 'C-16:current', 'C-17:current']) assert.equal(rows.find((r) => r.id === id)!.stateText, 'Can be picked', id);
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    for (const id of ['C-11', 'C-15:current', 'C-16:current', 'C-17:current']) assert.ok(out.slideIds.includes(id), id);
    const bytes = (w as NodeWiring).last.pptx!.bytes;
    for (const s of await inv(bytes)) assert.ok(s.xml.includes(DECK_PREVIEW_MARKER), `slide ${s.index}`);
    // C-15: the "different companies" figure is the family's (section 4's equityVM of the family scope).
    const st = store.get();
    const lt = st.lookthrough.result!.scopes.find((x) => x.basis.key === 'family')!;
    const opts = screenLookthroughOptions({ ...deckInputsOf(st)!, irrReturns: st.irr.returns });
    const eq = equityVM(lt, opts);
    const c15 = await slidesOf(bytes, 'Equity Analytics');
    assert.ok(c15.length >= 1);
    const counts = tableText(c15[0]!, 'C-15 counts table');
    assert.equal(counts[5], eq.positions.unique.display.text + (eq.positions.unique.display.marker ?? ''));
    // C-16: the yield is the family's, with its date on the slide.
    const db = debtVM(lt, opts);
    const c16 = await slidesOf(bytes, 'Debt Analytics');
    assert.equal(tableText(c16[0]!, 'C-16 key table')[5], db.ytm.figure.display.text + (db.ytm.figure.display.marker ?? ''));
    assert.ok(c16.every((s) => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-16 notes').map((o) => o.text).join(' ').includes(db.asOn)));
    // C-11: the family is cap-tested: the Cap column is printed.
    const c11 = await slidesOf(bytes, 'AMC Allocation');
    assert.ok(tableText(c11[0]!, 'C-11 houses table').includes('Cap'));
  });

  test('W-74: one holding read from an uploaded statement: C-15, C-17 and C-07 name it with section 4\'s mark on every page; none without', async () => {
    const { store, w } = storeOf('family-a');
    await store.exportFrameDeck({ kind: 'full' });
    const UP = /uploaded statement|date not stated/i;
    assert.ok(!(await inv((w as NodeWiring).last.pptx!.bytes)).some((s) => UP.test(slideText(s))), 'no upload in use: no mark on any slide');
    // the family's largest equity holding taken as read from an uploaded statement, as the engine gives such a record
    const st = store.get();
    const lt = structuredClone(st.lookthrough.result!);
    const fam = lt.scopes.find((x) => x.basis.key === 'family')!;
    const id = fam.equity.contributors[0]!.holdingId;
    const name = st.review!.holdings.find((h) => h.id === id)!.instrumentName;
    const NO_DATE = { kind: 'missing', status: 'NOT AVAILABLE', reason: 'the uploaded statement states no date' } as const;
    for (const sc of lt.scopes) {
      for (const c of [...sc.equity.contributors, ...sc.debt.contributors]) if (c.holdingId === id) Object.assign(c, { provider: 'soa-upload', asOn: NO_DATE });
      for (const f of sc.overlap.funds) if (f.holdingIds.includes(id)) Object.assign(f, { provider: 'soa-upload', asOn: NO_DATE });
    }
    const inputs = { ...deckInputsOf(st)!, lookthrough: lt, irrReturns: st.irr.returns };
    const out = await buildScreenDeck(inputs, { scope: 'full' }, { logo: null, now: () => '2026-10-24T00:00:00.000Z' }, lib);
    assert.ok(out.kind === 'deck');
    const slides = await inv(out.bytes);
    const onSlide = (s: Slide, id: string): string => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === `${id} notes`).map((o) => o.text).join(' ');
    const marked = `${name} (${LT_UPLOAD_CELL_NO_DATE})`;
    const c15 = await slidesOf(out.bytes, 'Equity Analytics');
    // W-115d1a re-pin (D148 (6), D151; ticket item A6): the slides print the deck form of the dates sentence (no section pointer)
    assert.ok(c15.length >= 1 && c15.every((s) => onSlide(s, 'C-15').includes(marked) && onSlide(s, 'C-15').includes(LT_UPLOAD_DATES_TEXT_DECK)), 'C-15: every page');
    const fund = fam.overlap.funds.find((f) => f.holdingIds.includes(id));
    assert.ok(fund && out.slideIds.includes('C-17:current') && out.slideIds.includes('C-07'), 'family-a: the holding is a fund of the overlap; C-17 and C-07 are in the deck');
    {
      const c17 = await slidesOf(out.bytes, 'Overlap Matrix');
      assert.ok(c17.every((s) => onSlide(s, 'C-17').includes(`${fund.index + 1}. ${fund.label} (${LT_UPLOAD_CELL_NO_DATE})`)), 'C-17: every page');
    }
    {
      const c07 = slides.filter((s) => s.shapes.some((o) => o.name === 'C-07 notes' || o.name === 'chrome footnote') && s.shapes.some((o) => o.name.startsWith('C-07')));
      // C-07 counts holdings: the holding of the equity facts and the holdings of the fund of the highest pair (W-74b)
      assert.ok(c07.every((s) => onSlide(s, 'C-07').includes(`${name} (`) && onSlide(s, 'C-07').includes(LT_UPLOAD_DATES_TEXT_DECK)), 'C-07');
    }
    // the slides that print no look-through figure stay as they were: no mark on them
    for (const s of slides) {
      const t = slideText(s);
      if (UP.test(t)) assert.ok(s.shapes.some((o) => /^C-(07|13|14|15|16|17|44|45|46|47|48|49) /.test(o.name)), `slide ${s.index} marked only where a look-through figure is printed`); // W-205 round 3: the CIO pages read the look-through; W-211: so do C-46 to C-49
    }
  });

  test('W-74b: the reviewer inputs (6 marked holdings of 300 characters; 1 of 1,000) build the full deck; the line stays on C-07, C-15, C-17; the notes name all', async () => {
    const { store } = storeOf('family-a');
    const st = store.get();
    const NO_DATE = { kind: 'missing', status: 'NOT AVAILABLE', reason: 'the uploaded statement states no date' } as const;
    for (const [n, len] of [[6, 300], [1, 1000], [1, 1100], [1, 1150]] as const) {
      const lt = structuredClone(st.lookthrough.result!);
      const fam = lt.scopes.find((x) => x.basis.key === 'family')!;
      const ids = [...new Set([...fam.equity.contributors, ...fam.debt.contributors].map((c) => c.holdingId as string))].slice(0, n);
      const longName = (i: number): string => `Synthetic Scheme ${i + 1} `.padEnd(len, 'y');
      const review = structuredClone(st.review!);
      review.holdings.forEach((h) => { const k = ids.indexOf(h.id); if (k >= 0) (h as { instrumentName: string }).instrumentName = longName(k); });
      for (const sc of lt.scopes) {
        for (const c of [...sc.equity.contributors, ...sc.debt.contributors]) if (ids.includes(c.holdingId)) Object.assign(c, { provider: 'soa-upload', asOn: NO_DATE });
        for (const f of sc.overlap.funds) {
          const k = f.holdingIds.findIndex((h) => ids.includes(h));
          if (k >= 0) Object.assign(f, { provider: 'soa-upload', asOn: NO_DATE, label: longName(ids.indexOf(f.holdingIds[k]!)) });
        }
      }
      let out: Awaited<ReturnType<typeof buildScreenDeck>>;
      try {
        out = await buildScreenDeck({ ...deckInputsOf(st)!, review, lookthrough: lt, irrReturns: st.irr.returns }, { scope: 'full' }, { logo: null, now: () => '2026-10-24T00:00:00.000Z' }, lib);
      } catch (e) {
        // W-74c: past the names the page enforces for ordinary content, C-07's own over-full rule may refuse (its own message)
        assert.ok(len > 1000 && /^C-07: (no layout exists|the notes that must stay|the "What is working" card)/.test((e as Error).message), `${n} x ${len}: ${(e as Error).message}`);
        continue;
      }
      assert.ok(out.kind === 'deck', `${n} x ${len}: the deck is built`);
      const slides = await inv(out.bytes);
      // W-74c: no built slide names the upload in its notes without the line on the slide itself
      for (const s of slides) if (/uploaded statement/.test(s.notes)) assert.ok(/read from an uploaded statement/.test(s.xml), `${n} x ${len} slide ${s.index}: the line is on the slide, not only in its notes`);
      const on = (s: Slide): string => s.shapes.filter((o) => o.name === 'chrome footnote' || / notes$/.test(o.name)).map((o) => o.text).join(' ');
      for (const id of ['C-07', 'C-15', 'C-17']) {
        const ss = slides.filter((s) => s.shapes.some((o) => o.name.startsWith(`${id} `)));
        assert.ok(ss.length > 0, `${n} x ${len}: ${id} in the deck`);
        for (const s of ss) {
          // the line and the dates sentence on the slide; or, only where even the count and dates sentences leave C-07 no layout (a name of
          // 1,000 characters that also crowds its other notes), form 2 of uploadLevels: the count sentence on the slide, the notes
          // under the slide name the holding and give the dates sentence
          const full = on(s).includes('read from an uploaded statement') && on(s).includes(LT_UPLOAD_DATES_TEXT_DECK);
          // W-104a (TC-7 amendment 4): at that last form a row may become its finding's name instead of C-07 refusing, so form 2
          // is reached for the 1,100 and 1,150 character names too
          assert.ok(full || (id === 'C-07' && len >= 1000 && /\d+ holdings? in the look-through facts of this slide (is|are) read from an uploaded statement/.test(on(s)) && s.notes.includes(LT_UPLOAD_DATES_TEXT_DECK) && s.notes.includes(`(${len} characters)`)), `${n} x ${len} ${id} slide ${s.index}: the line and the dates sentence`);
          assert.ok(on(s).includes(`... (${len} characters) (`) || on(s).includes('are named in the notes under this slide') || on(s).includes('is named in the notes under this slide'), `${id}: the marked names are cut on the slide (the length stated), or the count stands for them`);
          if (on(s).includes('named in the notes under this slide')) assert.ok(s.notes.includes(`(${len} characters)`), `${id}: the notes name them, cut, the length stated`);
        }
      }
    }
  });

  test('a client scope: C-15 and C-11 print that client\'s figures, never the family\'s; no cap test for a client', async () => {
    const { store, w } = storeOf('family-a');
    const key = firstClientKey(store);
    store.dispatch({ type: 'scope-picked', key });
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    const st = store.get();
    const plan = deckPlanOf(deckInputsOf(st)!);
    const bytes = (w as NodeWiring).last.pptx!.bytes;
    if (out.slideIds.includes('C-15:current')) {
      const lt = st.lookthrough.result!.scopes.find((x) => x.basis.key === key)!;
      const eq = equityVM(lt, screenLookthroughOptions({ ...deckInputsOf(st)!, irrReturns: st.irr.returns }));
      const c15 = await slidesOf(bytes, 'Equity Analytics');
      const shown = c15.flatMap((s) => s.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))));
      for (const r of eq.marketCap.rows) assert.ok(shown.includes(r.pct.display.text + (r.pct.display.marker ?? '')), r.label);
      assert.ok(c15.every((s) => s.shapes.some((o) => o.name === 'chrome footnote' && o.text.startsWith(`${plan.scope.label}.`))), 'the client is named on every slide');
    } else {
      assert.ok(plan.picker.groups.flatMap((g) => g.entries).find((e) => e.id === 'C-15:current')!.reason);
    }
    assert.ok(out.slideIds.includes('C-11'));
    const c11 = await slidesOf(bytes, 'AMC Allocation');
    assert.ok(!tableText(c11[0]!, 'C-11 houses table').includes('Cap'), 'no cap column for a client');
    assert.ok(c11.every((s) => s.shapes.filter((o) => o.name === 'C-11 cap line').length === 0));
  });

  test('C-17 follows section 4: the funds ticked and the threshold; fewer than two ticked: unavailable with the reason', async () => {
    const { store, w } = storeOf('family-a');
    const lt = store.get().lookthrough.result!.scopes.find((x) => x.basis.key === 'family')!;
    const n = lt.overlap.funds.length;
    assert.ok(n >= 3, `family-a has ${n} funds with a company list`);
    store.dispatch({ type: 'overlap-funds', selected: [0, 1, 2] });
    store.dispatch({ type: 'overlap-threshold', pct: 5 });
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck' && out.slideIds.includes('C-17:current'));
    const c17 = await slidesOf((w as NodeWiring).last.pptx!.bytes, 'Overlap Matrix');
    const matrix = c17.flatMap((s) => s.tables.filter((t) => t.name === 'C-17 matrix'));
    assert.equal(matrix.reduce((a, t) => a + t.rows.length - 1, 0), 3, 'three funds ticked, three rows');
    const foot = c17.map((s) => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-17 notes').map((o) => o.text).join(' ')).join(' ');
    assert.match(foot, /among these 3 funds (is|are) at or above 5\.00%/);
    store.dispatch({ type: 'overlap-funds', selected: [0] });
    const row = screen(store).sections.flatMap((x) => x.rows).find((r) => r.id === 'C-17:current')!;
    assert.equal(row.stateText, `Unavailable: ${R_C17_SELECTION}`);
  });

  test('W-62b F-B1: C-17 basis (gross measure) and coverage (funds without a company list) stay on the slide, family, client and adviser', async () => {
    const { store, w } = storeOf('family-a');
    const keys = store.get().lookthrough.result!.scopes.map((x) => x.basis.key);
    const scopes = ['family', keys.find((k) => k.startsWith('client:'))!, keys.find((k) => k.startsWith('advisor:'))!];
    let checked = 0;
    for (const key of scopes) {
      assert.ok(key, 'family-a has a client and an adviser scope');
      store.dispatch({ type: 'scope-picked', key });
      const out = await store.exportFrameDeck({ kind: 'full' });
      assert.ok(out.kind === 'deck');
      if (!out.slideIds.includes('C-17:current')) continue;
      const st = store.get();
      const lt = st.lookthrough.result!.scopes.find((x) => x.basis.key === key)!;
      const vm = buildOverlapVM({ result: lt.overlap, selection: selectOverlap(lt.overlap, { selected: lt.overlap.funds.map((f) => f.index), thresholdPct: st.overlap.thresholdPct }), holdings: st.review!.holdings, unit: st.review!.displayUnit });
      for (const s of await slidesOf((w as NodeWiring).last.pptx!.bytes, 'Overlap Matrix')) {
        const onSlide = s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-17 notes').map((o) => o.text).join(' ');
        assert.ok(onSlide.includes(vm.measureNote), `${key} slide ${s.index}: the gross basis on the slide`);
        if (vm.notCovered.length) assert.ok(onSlide.includes(notCoveredSentence(vm)), `${key} slide ${s.index}: the coverage on the slide`);
        checked++;
      }
    }
    assert.ok(checked >= 3, `C-17 slides checked: ${checked}`);
  });

  test('W-62b C-B2: a scope label and fund names with control characters, <b>&"\' and a leading = give slide XML that parses', async () => {
    const { store } = storeOf('family-a');
    const key = firstClientKey(store);
    store.dispatch({ type: 'scope-picked', key });
    const st = store.get();
    const hostile = '=Client <b>&"\'\u0001\u0007';
    const base = deckInputsOf(st)!;
    const lookthrough = { ...base.lookthrough!, scopes: base.lookthrough!.scopes.map((x) => (x.basis.key !== key ? x : {
      ...x, basis: { ...x.basis, label: hostile },
      overlap: { ...x.overlap, funds: x.overlap.funds.map((f) => ({ ...f, label: `=${f.label} <b>&"'\u0001` })) },
    })) };
    const inputs = { ...base, lookthrough, irrReturns: st.irr.returns };
    const out = await buildScreenDeck(inputs, { scope: 'full' }, { logo: null, now: () => '2026-10-24T00:00:00.000Z' }, lib);
    assert.ok(out.kind === 'deck');
    for (const id of ['C-11', 'C-15:current', 'C-16:current', 'C-17:current']) assert.ok(out.slideIds.includes(id), id);
    const slides = await inv(out.bytes);
    for (const sl of slides) {
      assert.ok(!/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(sl.xml), `slide ${sl.index}: no control character in the XML`);
      assert.ok(!sl.xml.includes('<b>&'), `slide ${sl.index}: no raw markup`);
      assert.doesNotThrow(() => parseXml(sl.xml), `slide ${sl.index} parses`);
    }
    const text = slides.map(slideText).join(' ');
    assert.ok(text.includes('=Client <b>&"\''), 'the label printed as text, control characters stripped');
  });

  test('W-62c (b): C-17, client scope, forced overflow: 300 funds left out stay on the slide by count, their names behind a pointer; basis kept', async () => {
    const { store } = storeOf('family-a');
    const key = firstClientKey(store);
    store.dispatch({ type: 'scope-picked', key });
    const st = store.get();
    const lt = st.lookthrough.result!.scopes.find((x) => x.basis.key === key)!;
    const vm = buildOverlapVM({ result: lt.overlap, selection: selectOverlap(lt.overlap, { selected: lt.overlap.funds.map((f) => f.index), thresholdPct: 0 }), holdings: st.review!.holdings, unit: st.review!.displayUnit });
    const cmv = vm.funds[0]!.cmv;
    // 80 names still fit the box (they print in full); 300 do not.
    const many = Array.from({ length: 300 }, (_x, k) => ({ key: `overlap.notcovered.m${k}`, holdingId: `m${k}` as never, label: `Made Up Debt Fund ${k + 1} With A Long Name`, cmv, reason: 'no company list' }));
    const long = Array.from({ length: 10 }, (_x, k) => ({ id: `long-${k}`, text: `A long general note ${k} that only fills the footnote of this slide and explains no figure printed on it at all.` }));
    const notes = vm.notes.some((n) => n.id === 'not-covered') ? vm.notes : [...vm.notes, { id: 'not-covered', text: 'Funds held without a company list are not in the matrix and are in no percentage here; they are not at 0% overlap.' }];
    const v2 = { ...vm, notCovered: [...vm.notCovered, ...many], notes: [...notes, ...long] };
    const plan = deckPlanOf(deckInputsOf(st)!);
    const { slides } = await (async () => {
      const pptx = new lib.PptxGenJS(); pptx.layout = 'LAYOUT_WIDE';
      renderC17(pptx, v2, { logo: null, measure: cambria, previewMarker: DECK_PREVIEW_MARKER, scopeLabel: plan.scope.label });
      return slideInventory(asBytes(await pptx.write({ outputType: 'uint8array' })), lib.JSZip);
    })();
    for (const s of slides) {
      const on = s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-17 notes').map((o) => o.text).join(' ');
      assert.ok(on.includes(notCoveredPointer(v2)), `slide ${s.index}: the count of the funds left out on the slide`);
      assert.ok(on.includes(`${v2.notCovered.length} funds`));
      assert.ok(on.includes(vm.measureNote) && on.startsWith(plan.scope.label), `slide ${s.index}: basis and scope on the slide`);
      assert.ok(s.notes.includes('Made Up Debt Fund 300 With A Long Name'), `slide ${s.index}: the names in the notes under the slide`);
      const box = s.shapes.find((o) => o.name === 'C-17 notes');
      if (box) for (const t of s.tables) assert.ok(t.y + t.h <= box.y + 0.05, `slide ${s.index}: ${t.name} overlaps the notes box`);
    }
  });

  test('no look-through, or a scope without a mutual fund: unavailable with the reasons; the renderers are in the screen\'s map', () => {
    const { store } = storeOf('syn-standard', { irr: true });
    const inputs = deckInputsOf(store.get())!;
    const none = deckPlanOf({ ...inputs, lookthrough: null }).picker.groups.flatMap((g) => g.entries);
    for (const id of ['C-11', 'C-15:current', 'C-16:current', 'C-17:current']) assert.equal(none.find((e) => e.id === id)!.reason, R_LT_NONE, id);
    const content = screenRenderers({ ...inputs, irrReturns: null }, deckPlanOf(inputs));
    for (const c of ['C-11', 'C-15', 'C-16', 'C-17']) assert.equal(typeof content[c], 'function', c);
    const lt = inputs.lookthrough!;
    const noMf = { ...lt, scopes: lt.scopes.map((x) => ({ ...x, amc: { ...x.amc, houses: [], notGiven: null } })) };
    const e = deckPlanOf({ ...inputs, lookthrough: noMf }).picker.groups.flatMap((g) => g.entries).find((x) => x.id === 'C-11')!;
    assert.equal(e.reason, R_C11_NONE);
    // W-177: the post-rebalancing variants are built; without a plan in the inputs they are unavailable with the reason.
    const rb = deckPlanOf({ ...inputs, mode: 'RB' }).picker.groups.flatMap((g) => g.entries);
    for (const id of ['C-15:post', 'C-16:post', 'C-17:post']) assert.equal(rb.find((x) => x.id === id)!.reason, R_RB_NONE, id);
    assert.equal(REASON_NOT_BUILT, 'Not built yet in this version');
  });
});

// ---------------------------------------------------------------------------------------------------------------
// A35 (M5): the observation slides in the deck of the screen

describe('A35: C-07, C-13 and C-14 in the deck of the screen', () => {
  const slidesOf = async (bytes: Uint8Array, title: string): Promise<Slide[]> => (await inv(bytes)).filter((s) => s.shapes.some((o) => o.name === 'chrome title' && o.text.startsWith(title.toUpperCase())));
  const notesOn = (s: Slide, id: string): string => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === `${id} notes`).map((o) => o.text).join(' ');

  test('family-a: one C-07 and C-13 with section 3\'s cards in its order; C-14 unavailable with its reason; RB: the same C-07 (W-177, D68 M9)', async () => {
    const { store, w } = storeOf('family-a');
    const rows = screen(store).sections.flatMap((x) => x.rows);
    assert.equal(rows.find((r) => r.id === 'C-07')!.stateText, 'Can be picked');
    assert.equal(rows.find((r) => r.id === 'C-13')!.stateText, 'Can be picked');
    assert.equal(rows.find((r) => r.id === 'C-14')!.stateText, 'Can be picked'); // W-185: the live page's SWOT has sentences
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    assert.equal(out.slideIds.filter((x) => x === 'C-07').length, 1, 'exactly one C-07');
    const bytes = (w as NodeWiring).last.pptx!.bytes;
    const c07 = await slidesOf(bytes, 'Review Snapshot');
    assert.equal(c07.length, 1);
    // Every card of section 3's view-model (family scope) is on C-13, once, in its order.
    const o = deckObservationsOf(deckInputsOf(store.get())!, 'family');
    assert.ok('vm' in o);
    const c13 = await slidesOf(bytes, 'Observations');
    const text = c13.map((s) => s.shapes.filter((x) => / bullets$/.test(x.name)).map((x) => x.text).join('\n')).join('\n');
    let at = -1;
    for (const card of o.vm.groups.flatMap((g) => g.items)) {
      const i = text.indexOf(card.text!);
      assert.ok(i > at, `${card.ruleId} once, in order`);
      assert.equal(text.split(card.text!).length - 1, 1);
      at = i;
    }
    for (const s of [...c07, ...c13]) assert.ok(s.xml.includes(DECK_PREVIEW_MARKER));
    store.dispatch({ type: 'review-mode', mode: 'RB' });
    // W-177 (D68 M9): a With Rebalancing deck carries the Review Only snapshot unchanged
    const rb = deckPlanOf({ ...deckInputsOf(store.get())!, mode: 'RB' }).picker.groups.flatMap((g) => g.entries);
    assert.equal(rb.find((e) => e.id === 'C-07')!.reason, null);
    assert.equal(rb.find((e) => e.id === 'C-07')!.state, 'selectable');
    assert.equal(R_C07_RB, 'The Review with Rebalancing variant of the snapshot is not built');
  });

  test('section 3\'s edits: a fresh edit is printed exactly; a stale one is set aside with the note on the slide', async () => {
    const { store, w } = storeOf('family-a');
    const o = deckObservationsOf(deckInputsOf(store.get())!, 'family');
    assert.ok('vm' in o);
    const [a, b] = o.vm.groups.flatMap((g) => g.items);
    const fresh = '=The analyst\'s own words <b>&</b> for this finding, kept exactly as typed.';
    store.dispatch({ type: 'observation-edit', key: a!.key, scopeKey: 'family', ruleId: a!.ruleId, fingerprint: a!.fingerprint, textGenerated: a!.text!, text: fresh });
    store.dispatch({ type: 'observation-edit', key: b!.key, scopeKey: 'family', ruleId: b!.ruleId, fingerprint: 'fp1_0000000000000000', textGenerated: b!.text!, text: 'An edit on evidence that has since changed.' });
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    const c13 = await slidesOf((w as NodeWiring).last.pptx!.bytes, 'Observations');
    const all = c13.map(slideText).join('\n');
    assert.ok(all.includes(fresh), 'the fresh edit as typed');
    assert.ok(!all.includes('since changed'), 'the stale edit is not printed');
    assert.ok(all.includes(b!.text!), 'its generated text is');
    // W-115a1 re-pin (D106 R1; D102): the set-aside sentence names no rule or subject and carries no mark
    assert.ok(c13.some((s) => notesOn(s, 'C-13').includes('1 analyst edit was set aside: evidence changed; the generated text is printed.')), c13.map((s) => notesOn(s, 'C-13')).join(' | '));
    for (const s of c13) assert.doesNotThrow(() => parseXml(s.xml));
  });

  test('W-66b B1, B5: C-07 of family-a for the family, a client and an adviser: each fact its view-model string or a true reason', async () => {
    const tile = (s: Slide, id: string) => s.shapes.find((o) => o.name === `C-07 ${id} value`)!.text;
    const keys = ['family', firstClientKey(storeOf('family-a').store), storeOf('family-a').store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('advisor:'))!.basis.key];
    for (const key of keys) {
      const { store, w } = storeOf('family-a');
      if (key !== 'family') store.dispatch({ type: 'scope-picked', key });
      const out = await store.exportFrameDeck({ kind: 'full' });
      assert.ok(out.kind === 'deck', key);
      const [s] = await slidesOf((w as NodeWiring).last.pptx!.bytes, 'Review Snapshot');
      assert.ok(s, key);
      const st = store.get();
      const on = notesOn(s!, 'C-07');
      assert.ok(!/not computed/.test(on), `${key}: ${on}`);
      const lt = st.lookthrough.result!.scopes.find((x) => x.basis.key === key)!;
      const eq = equityVM(lt, screenLookthroughOptions({ ...deckInputsOf(st)!, irrReturns: st.irr.returns }));
      const dt = (d: { text: string; marker: string | null }) => d.text + (d.marker ?? '');
      assert.equal(tile(s!, 'F6'), dt(eq.topThreeSectors.display), `${key} F6`);
      const caps = eq.marketCap.rows.map((r) => `${r.label} ${dt(r.pct.display)}`).join(', ');
      assert.ok(tile(s!, 'F5') === caps || (tile(s!, 'F5') === 'In the notes below' && on.includes(caps)), `${key} F5`);
      if (key === 'family') {
        assert.equal(tile(s!, 'F1'), dt(st.vm!.kpis.find((k) => k.id === 'cmv')!.figure.display));
      } else if (key.startsWith('client:')) {
        const grand = buildHoldingsVM(st.review!, { returns: st.irr.returns }).clients.find((c) => key.includes(c.key))!.rows.find((r) => r.level === 'grand')!;
        assert.equal(tile(s!, 'F1'), dt(grand.cells.cmv), `${key} F1`);
        assert.equal(tile(s!, 'F3'), dt(grand.cells.gain), `${key} F3`);
      } else {
        assert.equal(tile(s!, 'F1'), String.fromCharCode(0x2014));
        assert.ok(on.includes("an adviser's totals are not shown on this slide"), on);
      }
      // B5, W-71: DIV-03 is fed (the overlap engine's fund weights) and evaluated on family-a; no pair reaches 35%, so the overlap
      // row says no rule of the family fired, naming DIV-03 as evaluated, and never "not evaluated" beside the strip's overlap pair.
      const rows = s!.shapes.filter((o) => /^C-07 attention \d$/.test(o.name)).map((o) => o.text);
      const ol = rows.find((r) => r.startsWith('Overlap'))!;
      // the review's fault case: the strip's "Highest overlap pair" (below 35) beside a row that now reads "evaluated": 28.67%,
      // 360 ONE Flexicap and 360 ONE Multi Asset Allocation on the 30 Nov 2026 data (27.36%, Flexicap and Large Cap, in October)
      if (key === 'family') assert.equal(tile(s!, 'F10'), '28.67%');
      // W-115a1 re-pin (D109; ticket check 19 amendment 6, WFM-3): the row head without "(evaluated: ...)", the count tail
      assert.ok(ol.startsWith('Overlap: no finding on the data supplied.'), `${key}: ${ol}`);
      assert.doesNotMatch(ol, /not evaluated|not produced by any engine|DIV-0\d/, `${key}: ${ol}`);
      assert.ok(ol.endsWith('Some tests of this kind are not yet part of this review.'), ol);
    }
  });

  test("W-66b C-F1: the reviewer's case, a 2,520-character edit on CON-01 of family-a: the full deck builds, C-07 prints it (cut or whole)", async () => {
    const { store, w } = storeOf('family-a');
    const o = deckObservationsOf(deckInputsOf(store.get())!, 'family');
    assert.ok('vm' in o);
    const a = o.vm.groups.flatMap((g) => g.items).find((c) => c.ruleId === 'CON-01')!;
    const long = Array.from({ length: 60 }, (_x, k) => `Sentence ${k + 1} of the analyst note on this house.`).join(' ').slice(0, 2520);
    store.dispatch({ type: 'observation-edit', key: a.key, scopeKey: 'family', ruleId: a.ruleId, fingerprint: a.fingerprint, textGenerated: a.text!, text: long.replace(/\s+\S*$/, '.') });
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck', JSON.stringify(out).slice(0, 300));
    const [s] = await slidesOf((w as NodeWiring).last.pptx!.bytes, 'Review Snapshot');
    const row = s!.shapes.filter((o2) => /^C-07 attention \d$/.test(o2.name)).map((o2) => o2.text).find((t) => t.startsWith('Sentence 1 '))!;
    assert.ok(row, 'the edit is on C-07');
    assert.ok(row.includes('(continued on the Observations slide)') || row.includes(long.slice(0, 2400)), row.slice(-160));
    assertContentArea(s!);
  });

  test('W-66c N2: the pointers follow the deck built: full deck, picked deck without C-13, the per-section deck, C-07 alone', async () => {
    const { store, w } = storeOf('family-a');
    const o = deckObservationsOf(deckInputsOf(store.get())!, 'family');
    assert.ok('vm' in o);
    const a = o.vm.groups.flatMap((g) => g.items).find((c) => c.ruleId === 'CON-01')!;
    const long = Array.from({ length: 90 }, (_x, k) => `Sentence ${k + 1} of the analyst note on this house.`).join(' ');
    store.dispatch({ type: 'observation-edit', key: a.key, scopeKey: 'family', ruleId: a.ruleId, fingerprint: a.fingerprint, textGenerated: a.text!, text: long });
    const c07Of = async (): Promise<Slide> => (await slidesOf((w as NodeWiring).last.pptx!.bytes, 'Review Snapshot'))[0]!;
    const textOf = (s: Slide) => s.shapes.map((x) => x.text).join(' | ');
    const IN = '(continued on the Observations slide)';
    // W-115d1a re-pin (D148 (6), D151; ticket item A7): the note no longer points to a screen section
    const OUT = '(the full text is not in this deck)';
    // W-115b re-pin (the Moderator's addition of 13 Dec): no pointer to a screen section on the picked deck
    const NONE = 'This deck has no Observations slide.'; // W-115d1b re-pin (ticket check 27 amendment 1)
    let out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck' && out.slideIds.includes('C-13'));
    let t = textOf(await c07Of());
    assert.ok(t.includes(IN) && !t.includes(OUT) && !t.includes(NONE), 'full deck: C-13 is in it');
    out = await store.exportFrameDeck({ kind: 'section', sectionId: 'portfolio-overview' });
    assert.ok(out.kind === 'deck' && out.slideIds.includes('C-13'));
    t = textOf(await c07Of());
    assert.ok(t.includes(IN) && !t.includes(OUT) && !t.includes(NONE), 'per-section deck: C-13 is in the section too (CR-0035)');
    store.dispatch({ type: 'deck-pick', id: 'C-13', on: false });
    out = await store.exportFrameDeck({ kind: 'picked' });
    assert.ok(out.kind === 'deck' && out.slideIds.includes('C-07') && !out.slideIds.includes('C-13'));
    t = textOf(await c07Of());
    assert.ok(t.includes(OUT) && !t.includes(IN) && t.includes(NONE), 'picked deck without C-13');
    for (const id of screen(store).picks.filter((x) => x !== 'C-07')) store.dispatch({ type: 'deck-pick', id, on: false });
    out = await store.exportFrameDeck({ kind: 'picked' });
    assert.ok(out.kind === 'deck' && out.slideIds.filter((x) => x.startsWith('C-') && !['C-05'].includes(x)).join() === 'C-03:portfolio-overview,C-07' /* CR-0035: the Snapshot is a slide of Portfolio Update */, out.kind === 'deck' ? out.slideIds.join() : '');
    t = textOf(await c07Of());
    assert.ok(t.includes(OUT) && t.includes(NONE), 'C-07 alone');
  });

  test('W-66c N3: the F10 dash says the true reason: 1 of 5 funds ticked; a scope with one fund that has a company list', async () => {
    const { store, w } = storeOf('family-a');
    store.dispatch({ type: 'overlap-funds', selected: [0] });
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.ok(out.kind === 'deck');
    let on = notesOn((await slidesOf((w as NodeWiring).last.pptx!.bytes, 'Review Snapshot'))[0]!, 'C-07');
    // W-115d1a re-pin (D148 (6), D151; ticket item A3): no pointer to the screen's section
    assert.ok(on.includes('A dash marks a fact left blank, fewer than two funds are in the overlap: Overlap.'), on);
    assert.ok(!on.includes('company list'), on);
    const st = store.get();
    const base = deckInputsOf(st)!;
    const lookthrough = { ...base.lookthrough!, scopes: base.lookthrough!.scopes.map((x) => (x.basis.key !== 'family' ? x : { ...x, overlap: { ...x.overlap, funds: x.overlap.funds.slice(0, 1) } })) };
    const one = await buildScreenDeck({ ...base, lookthrough, overlap: { selected: null, thresholdPct: base.overlap.thresholdPct }, irrReturns: st.irr.returns }, { scope: 'picked', ids: ['C-07'] }, { logo: null, now: () => '2026-10-24T00:00:00.000Z' }, lib);
    assert.ok(one.kind === 'deck');
    on = notesOn((await slidesOf(one.bytes, 'Review Snapshot'))[0]!, 'C-07');
    assert.ok(on.includes('A dash marks a fact left blank, fewer than two funds of this portfolio have a company list: Overlap.'), on);
  });

  test('the overview deck (buildOverviewDeck) is byte-identical to the base for syn-standard and family-a', async () => {
    const { buildOverviewDeck } = await import('../../app/src/exports/pptx/deck.ts');
    const { createHash } = await import('node:crypto');
    // SHA-256 of the base main 5ba8f3e's output, same inputs and clock (computed on the base before this change); W-109a
    // re-took both: docProps/app.xml names Cambria as the one font used, every other part byte-identical to the base's.
    const base: Record<string, string> = {
      'syn-standard': 'd2e83977e4e06f521256e54b5255c4a8cd6a87e036f7e9f60bd4c361d6bf6949',
      'family-a': '632e0bba7f9f9490025e652c85b72f69e8af521849d1f6bd8092521ab659a30c',
    };
    for (const [id, sha] of Object.entries(base)) {
      const { store } = storeOf(id);
      const bytes = await buildOverviewDeck(store.get().vm!, { logo: null, now: () => '2026-10-24T00:00:00.000Z' }, lib);
      assert.equal(createHash('sha256').update(bytes).digest('hex'), sha, id);
    }
  });
});
