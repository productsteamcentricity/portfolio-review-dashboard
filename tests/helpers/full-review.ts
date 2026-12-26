// One family through the real store, end to end, and every text and number of what the reader sees: the screen's
// view-models of each section, every slide text, table cell, chart label and note of the full deck and of section 2's
// slide, and every cell of the workbook (AC-19 extreme values, U-54 hostile strings). The store, the wiring, the readers of
// the three files and the state walker are W-86's (tests/helpers/two-families.ts); this file only puts them in one run and
// lists the forbidden texts. Synthetic files only; the Office files are read as zip/XML, never by Excel or PowerPoint.

import { tickEverySlide } from './every-slide.ts';
import type { AppState } from '../../app/src/ui/store.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import { createStore, scenarioStatusOf } from '../../app/src/ui/store.ts';
import { memoryPrefs } from './sample-review.ts';
import { acknowledgeAllCatalogue } from './catalogue-ack.ts';
import { loadSheetJS } from './sheetjs.ts';
import { loadPptxGenJS } from './pptxgenjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { slideInventory, type SlideInventory } from './slide-inventory.ts';
import { MONITORS, bookText, deckText, familyWiring, pack, pageLogos, screenerPort, walk, type BookText, type DeckText, type Saved } from './two-families.ts';
import { ymdToDay, dayToIso } from '../../app/src/engine/dates.ts';
import { buildImportReport } from '../../app/src/views/import-report.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { buildPerformanceVM } from '../../app/src/views/performance.ts';
import { buildValidationPanel } from '../../app/src/views/validation-panel.ts';
import { allocationVM, debtVM, equityVM } from '../../app/src/views/lookthrough.ts';
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { compositionFor, observationsVM } from '../../app/src/views/observations-vm.ts';
import { buildSourceRegister } from '../../app/src/views/source-register.ts';
import { worksheetVM } from '../../app/src/views/worksheet-vm.ts';

export const AS_ON = ymdToDay(2026, 9, 30)!;

/** The base file of a book (rupee columns, tests/fixtures/make-books.ts bookBytes), with cells overwritten after it is
 * written: `cells` maps a 0-based data row to {header: value} (a text such as "NA" where the maker writes a number). */
export function baseWith(book: readonly BookRow[], cells: Record<number, Record<string, string | number | null>> = {}): Uint8Array {
  const X = loadSheetJS() as unknown as {
    read(b: Uint8Array, o: Record<string, unknown>): { Sheets: Record<string, Record<string, unknown>> };
    write(wb: unknown, o: Record<string, unknown>): ArrayBuffer;
    utils: { sheet_to_json(ws: unknown, o: Record<string, unknown>): unknown[][]; encode_cell(a: { r: number; c: number }): string };
  };
  const bytes = bookBytes(loadSheetJS(), book);
  if (Object.keys(cells).length === 0) return bytes;
  const wb = X.read(bytes, { type: 'array' });
  const ws = wb.Sheets['Base File']!;
  const head = X.utils.sheet_to_json(ws, { header: 1 })[0] as string[];
  for (const [row, set] of Object.entries(cells)) {
    for (const [h, v] of Object.entries(set)) {
      const c = head.indexOf(h);
      if (c < 0) throw new Error(`no column ${h}`);
      const at = X.utils.encode_cell({ r: Number(row) + 1, c });
      if (v === null) delete ws[at];
      else ws[at] = typeof v === 'number' ? { t: 'n', v } : { t: 's', v };
    }
  }
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
}

export type FamilyInput = {
  baseName: string;
  base: Uint8Array;
  irr?: Uint8Array;
  soa?: Uint8Array;
  /** The W-86 synthetic Screener pack (one record, a 5-year return that is null). */
  pack?: boolean;
  familyLabel?: string;
  /** Client labels typed by the analyst, by the client's name in the file. */
  clientLabels?: Record<string, string>;
  /** CR-0020: tick the earlier observation cards and the SWOT for the deck (default true; the page opens with them off). */
  earlierCards?: boolean;
  /** Pick this client's scope before the exports (the holdings slide C-21 is drawn for one client). */
  scopeClient?: string;
  /** W-118b2: make the workbook at the family scope after the decks are made at `scopeClient` (the workbook follows the scope). */
  workbookAtFamily?: boolean;
};

export type FamilyRun = {
  state: AppState;
  files: { full: Saved; slide: Saved; book: Saved };
  full: DeckText;
  slide: DeckText;
  book: BookText;
  fullInv: SlideInventory;
  slideInv: SlideInventory;
  /** The view-models the screen renders, section by section. */
  screen: Record<string, unknown>;
};

/** The view-models of every section the screen shows for the state (as the section components build them). */
export function screenOf(s: AppState): Record<string, unknown> {
  const review = s.review!;
  const unit = review.displayUnit;
  const holdingLabel = (id: string): string => review.holdings.find((h) => h.id === id)?.instrumentName ?? 'Holding without a name';
  const opts = { unit, holdingLabel } as never;
  const scopes = s.lookthrough.result?.scopes ?? [];
  const asOn = review.asOn as { kind: string; v?: number };
  return {
    s1ImportReport: buildImportReport(s.upload.loaded!.source, s.upload.loaded!.base, s.match),
    s1Validation: buildValidationPanel(review.issues),
    s1Sources: buildSourceRegister(review.sources),
    s2Overview: s.vm,
    s3Observations: asOn.kind === 'value'
      ? observationsVM(compositionFor(s.lookthrough, s.scopeKey, s.observations.mode, dayToIso(asOn.v as never), { performance: s.performance, holdings: review.holdings }).composition, s.observations.edits)
      : null,
    s4Lookthrough: scopes.map((sc) => ({ equity: equityVM(sc, opts), debt: debtVM(sc, opts), allocation: allocationVM(sc, opts) })),
    s4Overlap: scopes.map((sc) => buildOverlapVM({ result: sc.overlap, selection: selectOverlap(sc.overlap, { selected: sc.overlap.funds.map((f) => f.index), thresholdPct: 0 }), holdings: review.holdings, unit })),
    s5Holdings: buildHoldingsVM(review, { returns: s.irr.returns }),
    s5Performance: buildPerformanceVM(s.performance as never),
    s5Returns: s.irr.vm,
    s6Worksheet: worksheetVM(s, { status: scenarioStatusOf(s, null), list: null }), // W-138: so the "trim" scan of ac-03 covers section 6 (no plan in these runs)
  };
}

/** Loads one family into a new store and saves the full deck of the picker, section 2's slide and the workbook. */
export async function runFamily(f: FamilyInput): Promise<FamilyRun> {
  const { w, saved } = familyWiring();
  const scr = screenerPort();
  const logos = pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: f.baseName, bytes: f.base });
  store.dispatch({ type: 'accept' }); store.dispatch({ type: 'ips-profile', profile: 1 }); /* Balanced, chosen (CR-0037: none is assumed) */
  store.dispatch({ type: 'as-on', day: AS_ON });
  if (store.get().upload.stage !== 'review') throw new Error(`the base file was not accepted: ${JSON.stringify(store.get().upload.error)}`);
  if (f.familyLabel !== undefined) store.dispatch({ type: 'family-label', label: f.familyLabel });
  for (const [name, label] of Object.entries(f.clientLabels ?? {})) {
    const c = store.get().review!.clients.find((x) => x.label === name);
    if (!c) throw new Error(`no client ${name}`);
    store.dispatch({ type: 'client-label', clientId: c.id, label });
  }
  if (f.irr) {
    store.dispatch({ type: 'irr-picked', fileName: 'ext-irr.xlsx', bytes: f.irr });
    store.dispatch({ type: 'irr-accept' });
    if (store.get().irr.stage !== 'review') throw new Error(`the IRR file was not accepted: ${JSON.stringify(store.get().irr.error)}`);
  }
  for (const m of MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  if (f.soa) {
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'ext-statement.xlsx', bytes: f.soa });
    store.dispatch({ type: 'client-upload-date', day: ymdToDay(2026, 9, 15)! });
  }
  if (f.pack) {
    const p = pack('2026-11-15');
    scr.offer(p);
    await store.screenerPick(p.summary.fileName, new Uint8Array(1));
  }
  if (f.scopeClient !== undefined) {
    const c = store.get().review!.clients.find((x) => x.label === f.scopeClient);
    if (!c) throw new Error(`no client ${f.scopeClient}`);
    store.dispatch({ type: 'scope-picked', key: `client:${c.id}` });
  }
  // CR-0020 (D239.1): the decks under test keep C-13 and C-14 beside the CIO pages unless earlierCards is false
  acknowledgeAllCatalogue(store, { earlierCards: f.earlierCards ?? true });
  tickEverySlide(store); // CR-0035: these tests read every slide, the analyst toggles too
  const out = await store.exportFrameDeck({ kind: 'full' });
  if (out.kind !== 'deck') throw new Error(`no full deck: ${JSON.stringify(out)}`);
  await store.exportDeck();
  if (f.workbookAtFamily) { store.dispatch({ type: 'scope-picked', key: 'family' }); acknowledgeAllCatalogue(store); }
  await store.exportWorkbook();
  if (saved.length !== 3) throw new Error(`${saved.length} files saved`);
  const [full, slide, book] = saved as [Saved, Saved, Saved];
  const JSZip = loadPptxGenJS().JSZip as never;
  return {
    state: store.get(), files: { full, slide, book },
    full: await deckText(full.bytes), slide: await deckText(slide.bytes), book: bookText(book.bytes),
    fullInv: await slideInventory(full.bytes, JSZip), slideInv: await slideInventory(slide.bytes, JSZip),
    screen: screenOf(store.get()),
  };
}

// ---- what the reader sees, as texts and numbers ---------------------------------------------------------------------
export type Seen = { where: string; text?: string; num?: number };

function deckSeen(inv: SlideInventory, name: string, out: Seen[]): void {
  for (const s of inv.slides) {
    const at = `${name} slide ${s.index}`;
    for (const sh of s.shapes) {
      out.push({ where: `${at} ${sh.name}`, text: sh.text });
      for (const r of sh.runs) out.push({ where: `${at} ${sh.name} run`, text: r.text });
    }
    for (const t of s.tables) for (const [i, r] of t.rows.entries()) for (const [j, c] of r.cells.entries()) out.push({ where: `${at} ${t.name} R${i + 1}C${j + 1}`, text: c.text });
    for (const ch of s.charts) {
      for (const l of ch.labels) if (l.text !== null) out.push({ where: `${at} ${ch.name} label`, text: l.text });
      for (const c of ch.categories) out.push({ where: `${at} ${ch.name} category`, text: c });
      for (const v of ch.values) out.push({ where: `${at} ${ch.name} value`, num: v });
    }
    out.push({ where: `${at} notes`, text: s.notes });
  }
}

/** Every text and number the reader sees: the screen's view-models, the two decks (and their chart workbooks), the workbook. */
export function seenOf(r: FamilyRun): Seen[] {
  const out: Seen[] = [];
  for (const e of walk(r.screen)) {
    if (e.path.endsWith('<key>')) continue;
    out.push(e.num !== undefined ? { where: `screen ${e.path}`, num: e.num } : { where: `screen ${e.path}`, text: e.text });
  }
  deckSeen(r.fullInv, 'full deck', out);
  deckSeen(r.slideInv, 'section 2 slide', out);
  for (const [d, t] of [['full deck', r.full], ['section 2 slide', r.slide]] as const) {
    for (const [n, b] of Object.entries(t.embedded)) for (const c of b.cells) out.push(typeof c.v === 'number' ? { where: `${d} ${n} ${c.at}`, num: c.v } : { where: `${d} ${n} ${c.at}`, text: String(c.v) });
  }
  for (const c of r.book.cells) out.push(typeof c.v === 'number' ? { where: `workbook ${c.at}`, num: c.v } : { where: `workbook ${c.at}`, text: String(c.v) });
  return out;
}

/** The texts no reader may see (AC-19): a number that failed, a missing value printed by JavaScript, an object printed. */
export const FORBIDDEN = ['NaN', 'Infinity', 'undefined', 'null', '[object', '-0.00', '−0.00'] as const;
/** A percent sign with no figure: the cell or run is "%" alone, or a sign or dash and "%". */
export const EMPTY_PERCENT = /^\s*[-−–—]?\s*%\s*$/;

/** Where a forbidden text, an empty percent sign or a number that is not finite is seen. */
export function badSeen(seen: readonly Seen[]): string[] {
  const out: string[] = [];
  for (const s of seen) {
    if (s.num !== undefined && !Number.isFinite(s.num)) out.push(`${s.where}: the number ${s.num}`);
    if (s.text === undefined) continue;
    for (const f of FORBIDDEN) if (s.text.includes(f)) out.push(`${s.where}: "${f}" in ${JSON.stringify(s.text.slice(0, 160))}`);
    if (EMPTY_PERCENT.test(s.text)) out.push(`${s.where}: an empty percent sign ${JSON.stringify(s.text)}`);
  }
  return out;
}

/** The raw XML parts of the three files (attributes included): no "NaN", "Infinity", "undefined" or "[object" anywhere. */
export function rawPartHits(r: FamilyRun): string[] {
  const out: string[] = [];
  const scan = (where: string, parts: Record<string, string>): void => {
    for (const [n, t] of Object.entries(parts)) for (const f of ['NaN', 'Infinity', 'undefined', '[object']) if (t.includes(f)) out.push(`${where} ${n}: "${f}"`);
  };
  scan('full deck', r.full.parts);
  scan('section 2 slide', r.slide.parts);
  for (const [n, b] of Object.entries(r.full.embedded)) scan(`full deck ${n}`, b.parts);
  for (const [n, b] of Object.entries(r.slide.embedded)) scan(`section 2 slide ${n}`, b.parts);
  scan('workbook', r.book.parts);
  return out;
}
