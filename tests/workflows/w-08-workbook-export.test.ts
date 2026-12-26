// covers: W-8 U-48 M6
// Workflow W-8 (export the workbook) end to end through the real store and a wiring built as the browser's, on synthetic
// files: the sample family family-a (and family-b for the next family), syn-standard with the irr-matched transactions file,
// and a three-row book whose holdings are real scheme names of the public reference data (as W-3). The workbook is read as
// zip/XML by tests/helpers/xlsx-read.ts, never by Excel.
// Document note: docs/new-build/08-regression-test-plan.md §3.1 names W-8's steps "sheet set and order; formula evaluation
// green; figures equal the deck's". This ticket (W-77) names ten steps instead (the sheet list, figures against the screen,
// scope, an IRR sheet, an upload mark, the Screener pack, the gate, repeatability, both zones, the next family). Where the two
// differ the document wins: its three phrases are all covered (the sheet set and order in step 1; formula evaluation in step 2,
// every cached formula result against tests/helpers/formula-eval.ts; the figures equal the SCREEN's view-model, the deck's
// own source, step 2). The deck-side comparison of the same figures is W-7's (w-07-deck-exports.test.ts) and is not repeated.
// The rule of every step: assert what the app DOES today, the figure at the screen's own rounding. Nothing is fixed here.
//
// Known answers by hand (family-a, Crore, from the holdings the file lists; the Portfolio Overview sheet's own columns):
//   - Equity 4.0656 + 1.2565 + 0.6516 + 0.2543 + 0.1799 = 6.4079; Debt 1.7937; Hybrid 0.5427; Grand Total 6.4079 + 1.7937 + 0.5427 = 8.7443
//   - Equity share of the total: 6.4079 / 8.7443 = 73.28%
//   - Client A 3.4514 + 0.9620 + 0.5427 = 4.9561; Client B 2.9565 + 0.8317 = 3.7882; 4.9561 + 3.7882 = 8.7443;
//     Client A's share 4.9561 / 8.7443 = 56.68%
//   - the transactions file irr-matched, adviser "Centricity": fund 7.76%, benchmark 5.87% (worked in w-02-irr.test.ts)

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AppState, Store } from '../../app/src/ui/store.ts';
import type { ClientSheetJS } from '../../app/src/ingest/client-workbook.ts';
import type { ScreenerPort } from '../../app/src/ui/wiring.ts';
import type { AcceptedPack } from '../../app/src/ingest/screener-pack/types.ts';
import type { NodeWiring } from '../helpers/node-wiring.ts';
import type { BookRow } from '../fixtures/make-books.ts';
import type { ReadWorkbook } from '../helpers/xlsx-read.ts';
import { createStore, exportGateOf, catalogueGateOf, EXPORT_STALE } from '../../app/src/ui/store.ts';
import { FILE_BLOCK_TEXT, fixtureById, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { irrFixtures } from '../fixtures/make-irr-files.ts';
import { bookRow, committedLookthroughSources } from '../helpers/lookthrough.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { unzip, partText } from '../helpers/unzip.ts';
import { closeTo, evaluateAll, isError, readWorkbookForEval } from '../helpers/formula-eval.ts';
import { SOA_HEADER, alphaRows } from '../fixtures/make-client-uploads.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { sha256Hex } from '../../app/src/services/sha256.ts';
import { fixedClock } from '../../app/src/services/clock.ts';
import { createScreenerStore, memoryBackend } from '../../app/src/services/screener-store.ts';
import { packNotes } from '../../app/src/views/performance.ts';
import { currentPackOf, performanceWithPack } from '../../app/src/data/performance-sources.ts';
import { notRunTickReason } from '../../app/src/views/validation-panel.ts';
import { SHEETS, clientSheetNames } from '../../app/src/exports/xlsx/sheet-names.ts';
import { SCOPE_NOTE, SCOPE_NOTE_PICKED } from '../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { LEFT_OUT_FAMILY_DRAWN, LEFT_OUT_FAMILY_LINE } from '../../app/src/exports/xlsx/overview-workbook.ts';
import { OVERLAP_HEADERS as OH } from '../../app/src/exports/xlsx/sheets/overlap.ts';
import { LT_SHEET_HEADERS } from '../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import { buildOverlapVM } from '../../app/src/views/overlap.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { debtVM, equityVM, LT_UPLOAD_DATES_TEXT_AS_ON as LT_UPLOAD_DATES_TEXT } from '../../app/src/views/lookthrough.ts';
/** W-95 (the owner's rulings of 8 and 10 Dec 2026): no date typed and no Valuation Date in this book: the statement takes the
 * review's as-on date, 30 Sep 2026. The pins of "uploaded statement, date not stated" and its sentence moved to it. */
const LT_UPLOAD_CELL_NO_DATE = 'uploaded statement, 30 Sep 2026 (review as-on date)';
import { scopeOf as returnsScopeOf } from '../../app/src/views/returns.ts';
import { workbookFileName } from '../../app/src/views/labels.ts';
import { loadSoaLookthrough } from '../../app/src/ingest/soa-lookthrough.ts';
import { loadBonds } from '../../app/src/ingest/bonds.ts';
import { uploadDateOf, withClientUploads } from '../../app/src/engine/lookthrough/client-uploads.ts';
import { buildLookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { lookthroughSourcesFrom, ratingMapForLookthrough } from '../../app/src/data/lookthrough-sources.ts';
import { AMC_CAP_PCT } from '../../app/src/engine/aggregate/amc.ts';
import { sameNameAsEmbedded } from '../../app/src/views/client-upload-report.ts';

const AS_ON = ymdToDay(2026, 9, 30)!;
type Rows = unknown[][];
type Opts = { id?: string; irr?: boolean; asOn?: boolean; ack?: boolean; wiring?: NodeWiring; screener?: ScreenerPort; bytes?: Uint8Array };

// ---- the wiring: the Node wiring, with the browser wiring's check before saving (ui/wiring.ts exportWorkbook) ---------------
/** The Node wiring's exportWorkbook never asks stillCurrent; the browser's does, after the build and before the save. This wraps
 * it so, with one turn of the event loop between the build and the check (the click's work is synchronous up to there). */
function asBrowser(base: NodeWiring): NodeWiring {
  return {
    ...base,
    exportWorkbook: async (review, vm, returns, extra, stillCurrent) => {
      const r = await base.exportWorkbook(review, vm, returns, extra);
      await Promise.resolve();
      if (stillCurrent && !stillCurrent()) return null;
      return r;
    },
  };
}
/** The client-upload hooks as ui/wiring.ts composes them (as w-03-client-uploads.test.ts does). */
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
/** No matcher: the unmatched-holdings check cannot run (with no IRR file the two High checks then did not run: the F2 tick). */
function withoutMatcher(w: NodeWiring): NodeWiring {
  const { matchHoldings: _m, ...rest } = w;
  return rest as NodeWiring;
}

/** A store with a base file accepted (as the analyst does): answers, Accept, as-on, optionally the IRR file, the catalogue. */
function open(o: Opts = {}): { store: Store; w: NodeWiring } {
  const w = o.wiring ?? nodeWiring();
  const store = createStore({ wiring: asBrowser(w), prefs: memoryPrefs().prefs, logos: [], ...(o.screener ? { screener: o.screener } : {}) });
  const id = o.id ?? 'family-a';
  const f = fixtureById(id);
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: o.bytes ?? f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  if (o.asOn !== false) store.dispatch({ type: 'as-on', day: AS_ON });
  if (o.irr) {
    store.dispatch({ type: 'irr-picked', fileName: 'irr-matched.xlsx', bytes: irrFixtures().find((x) => x.id === 'irr-matched')!.bytes });
    store.dispatch({ type: 'irr-accept' });
  }
  if (o.ack !== false) acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  return { store, w };
}

// ---- reading the workbook ---------------------------------------------------------------------------------------------------
const book = (w: NodeWiring): ReadWorkbook => readXlsx(w.last.xlsx!.bytes);
const tab = (wb: ReadWorkbook, name: string): Rows => sheetTable(sheetByName(wb, name));
const col = (rows: Rows, header: string): number => {
  const i = rows[0]!.indexOf(header);
  assert.ok(i >= 0, `no column "${header}"`);
  return i;
};
const find = (rows: Rows, where: Record<string, unknown>): unknown[] => {
  const hit = rows.slice(1).find((r) => Object.entries(where).every(([h, v]) => r[col(rows, h)] === v));
  assert.ok(hit, `no row ${JSON.stringify(where)}`);
  return hit;
};
const at = (rows: Rows, where: Record<string, unknown>, header: string): number => {
  const v = find(rows, where)[col(rows, header)];
  assert.equal(typeof v, 'number', `${JSON.stringify(where)} ${header}`);
  return v as number;
};
/** The sheet's number at the screen's rounding: two decimals, as every figure of the screen prints (views/format.ts). */
const two = (n: number): string => n.toFixed(2);
const pctText = (n: number): string => `${two(n)}%`;
const names = (wb: ReadWorkbook): string[] => wb.sheets.map((x) => x.name);
const cellsOf = (wb: ReadWorkbook): Map<string, unknown> => {
  const m = new Map<string, unknown>();
  for (const n of names(wb)) tab(wb, n).forEach((r, i) => r.forEach((v, j) => m.set(`${n}!${i + 1},${j + 1}`, v)));
  return m;
};
/** The sheets with a cell that differs between two workbooks (a cell present in one only counts). */
const diffSheets = (a: ReadWorkbook, b: ReadWorkbook): string[] => {
  const x = cellsOf(a);
  const y = cellsOf(b);
  return [...new Set([...x.keys(), ...y.keys()].filter((k) => x.get(k) !== y.get(k)).map((k) => k.slice(0, k.lastIndexOf('!'))))];
};
/** The kinds of the Audit Log sheet's rows, in order. */
const auditKinds = (wb: ReadWorkbook): unknown[] => { const r = tab(wb, SHEETS.audit); return r.slice(1).map((x) => x[col(r, 'Kind')]); };
/** How many Audit Log rows of each kind, as text (the rows are ordered by their time, so an export row can sit among the others). */
const kindCounts = (wb: ReadWorkbook): Record<string, number> => {
  const out: Record<string, number> = {};
  for (const k of auditKinds(wb)) out[String(k)] = (out[String(k)] ?? 0) + 1;
  return out;
};
const kindsAdded = (a: ReadWorkbook, b: ReadWorkbook): Record<string, number> => {
  const x = kindCounts(a);
  const y = kindCounts(b);
  return Object.fromEntries(Object.keys({ ...x, ...y }).map((k) => [k, (y[k] ?? 0) - (x[k] ?? 0)]).filter(([, n]) => n !== 0));
};
const allText = (wb: ReadWorkbook): string => names(wb).map((n) => JSON.stringify(tab(wb, n))).join('\n');

// ---- what the screens say (as the store hands them to the screen) ------------------------------------------------------------
type ScopeLt = NonNullable<AppState['lookthrough']['result']>['scopes'][number];
const ltScope = (s: AppState, pick: (x: ScopeLt) => boolean): ScopeLt => s.lookthrough.result!.scopes.find(pick)!;
const family = (s: AppState): ScopeLt => ltScope(s, (x) => x.basis.key === 'family');
const clientScope = (s: AppState, label: string): ScopeLt => ltScope(s, (x) => x.basis.scope.kind === 'client' && JSON.stringify(x.basis).includes(label));
const viewOpts = (s: AppState) => ({ unit: s.review!.displayUnit, holdingLabel: (id: string) => s.review!.holdings.find((h) => h.id === id)?.instrumentName ?? 'Holding without a name' });
const eq = (s: AppState, sc: ScopeLt) => equityVM(sc, viewOpts(s) as never);
const dt = (s: AppState, sc: ScopeLt) => debtVM(sc, viewOpts(s) as never);
const lines = (rows: Array<{ label: string; cr: { display: { text: string } }; pct: { display: { text: string } } }>, label: string) => rows.find((r) => r.label === label)!;
/** Section 4's overlap as the screen builds it for the scope and the store's choice (s4-analytics.tsx overlapViewOf). */
const overlapOf = (s: AppState, sc: ScopeLt) => buildOverlapVM({
  result: sc.overlap, selection: selectOverlap(sc.overlap, { selected: s.overlap.selected ?? sc.overlap.funds.map((f) => f.index), thresholdPct: s.overlap.thresholdPct }),
  holdings: s.review!.holdings, unit: s.review!.displayUnit,
});

describe('W-8 step 1: the base file is accepted; the download goes through the combined gate; the sheets are the app\'s own list', () => {
  test('family-a: the gate is open, one audited export, the saved bytes are the ones audited, the sheet names and order are the app\'s', async () => {
    const { store, w } = open();
    const gate = exportGateOf(store.get());
    assert.ok(gate.canExport, gate.reasons.join(' '));
    const before = store.get().exportLog.length;
    await store.exportWorkbook();
    assert.equal(store.get().busy, null);
    const kept = w.last.xlsx!;
    assert.equal(kept.fileName, workbookFileName(store.get().vm!));
    assert.match(kept.fileName, /_Portfolio_Overview_2026-09-30_PREVIEW\.xlsx$/);
    const log = store.get().exportLog;
    assert.equal(log.length, before + 1, 'one audit entry');
    const e = log[log.length - 1]!;
    assert.equal(e.kind, 'export');
    assert.equal(e.detail['sha256'], sha256Hex(kept.bytes), 'the audit entry names the bytes saved');
    assert.equal(e.detail['bytes'], kept.bytes.length);
    // the app's own list (exports/xlsx/sheet-names.ts SHEETS; the client sheets by clientSheetNames over the holdings view's titles):
    // both entity matrices are shown (two clients, two distributors), the look-through and performance sheets are written, no IRR file.
    const titles = buildHoldingsVM(store.get().review!).clients.map((c) => c.title);
    assert.deepEqual(titles, ['Sample Client A', 'Sample Client B']);
    // W-89 (E-86): Observations (§14 sheet 6) after Distributor Allocation, before the look-through sheets
    const expected = [SHEETS.readMe, SHEETS.sources, SHEETS.holdings, SHEETS.overview, SHEETS.clients, SHEETS.distributors,
      SHEETS.observations, SHEETS.cioPage1, SHEETS.cioPage2, SHEETS.cioQuality, SHEETS.cioCost, SHEETS.cioDebt, SHEETS.cioAlternates, SHEETS.cioLookthrough, SHEETS.cioLiquidity, SHEETS.cioPoints, SHEETS.cioMethodology, SHEETS.equityAnalytics, SHEETS.debtAnalytics, SHEETS.overlap, SHEETS.fundHouses, ...clientSheetNames(titles), SHEETS.performance, SHEETS.audit, SHEETS.manifest]; // W-114 (D8): Fund Houses after Overlap; W-205 round 3: the two CIO pages after Observations; W-211: the four supporting pages after them; W-232: the four stage-3 pages after those
    assert.deepEqual(names(book(w)), expected);
    // the Read Me lists the same sheets (all but the _manifest) in the same order, and no sheet is left out
    const readMe = tab(book(w), SHEETS.readMe);
    assert.equal(find(readMe, { Item: 'Sheets in this workbook' })[1], expected.filter((n) => n !== SHEETS.manifest).join(', '));
    assert.ok(!readMe.some((r) => r[0] === 'Sheet left out'));
  });

  test('every formula the workbook holds evaluates, by the independent evaluator, to its cached result: no error value (formula evaluation green)', async () => {
    const { store, w } = open();
    await store.exportWorkbook();
    const values = evaluateAll(readWorkbookForEval(w.last.xlsx!.bytes));
    assert.ok(values.size > 100, 'the workbook holds formulas');
    for (const [ref, v] of values) assert.ok(!isError(v), `${ref} evaluates to ${JSON.stringify(v)}`);
    const wb = book(w);
    for (const sh of wb.sheets) for (const c of sh.cells.values()) assert.notEqual(c.t, 'e', `${sh.name}!${c.ref}: an error cell`);
    assert.equal(values.size, Number(find(tab(wb, SHEETS.manifest), { Key: 'formulaCount' })[1]), 'the _manifest formula count equals the formulas evaluated');
    for (const [ref, v] of values) {
      const bang = ref.lastIndexOf('!');
      const cached = wb.sheets.find((x) => x.name === ref.slice(0, bang))!.cells.get(ref.slice(bang + 1))!.v;
      if (typeof v === 'number') assert.ok(typeof cached === 'number' && closeTo(cached, v), `${ref}: cached ${String(cached)} against evaluated ${String(v)}`);
      else assert.equal(cached, v, ref);
    }
  });
});

describe('W-8 step 2: figures equal the screen\'s, at the screen\'s rounding (the family scope)', () => {
  test('overview and allocation: six cells against the view-model of section 2, three hand-worked', async () => {
    const { store, w } = open();
    await store.exportWorkbook();
    const wb = book(w);
    const vm = store.get().vm!;
    const ov = tab(wb, SHEETS.overview);
    const row = (asset: string) => vm.allocation.rows.find((r) => r.kind === 'asset' && r.label === asset)!;
    const total = vm.allocation.rows.find((r) => r.kind === 'total')!;
    // Hand-worked: Grand Total 8.7443 Cr; Equity 6.4079 Cr and 73.28% of it; Debt 1.7937; Hybrid 0.5427 (comment at the top).
    assert.equal(two(at(ov, { Key: 'ALL' }, 'Current Market Value (Cr.)')), '8.74');
    assert.equal(two(at(ov, { Key: 'ALL' }, 'Current Market Value (Cr.)')), total.cmv.display.text);
    assert.equal(at(ov, { Key: 'Equity' }, 'Current Market Value (Cr.)').toFixed(4), '6.4079');
    assert.equal(two(at(ov, { Key: 'Equity' }, 'Current Market Value (Cr.)')), row('Equity').cmv.display.text);
    assert.equal(pctText(at(ov, { Key: 'Equity' }, '% CMV')), '73.28%');
    assert.equal(pctText(at(ov, { Key: 'Equity' }, '% CMV')), row('Equity').pct.display.text);
    assert.equal(two(at(ov, { Key: 'Debt' }, 'Current Market Value (Cr.)')), row('Debt').cmv.display.text);
    assert.equal(pctText(at(ov, { Key: 'Hybrid' }, '% CMV')), row('Hybrid').pct.display.text);
    assert.equal(pctText(at(ov, { Key: 'ALL' }, 'Absolute Return (%)')), total.absReturn.display.text);
    // Client Allocation: Hand-worked Client A 4.9561 Cr, 56.68% of the family; Client B 3.7882 Cr.
    const ca = tab(wb, SHEETS.clients);
    const cols = vm.matrices.client.columns;
    const a = cols.find((c) => c.label === 'Sample Client A')!;
    const b = cols.find((c) => c.label === 'Sample Client B')!;
    assert.equal(at(ca, { Key: 'ALL' }, 'Sample Client A (Cr.)').toFixed(4), '4.9561');
    assert.equal(two(at(ca, { Key: 'ALL' }, 'Sample Client A (Cr.)')), a.cmv.display.text);
    assert.equal(two(at(ca, { Key: 'ALL' }, 'Sample Client B (Cr.)')), b.cmv.display.text);
    const shareRow = ca.find((r) => r[0] === 'Share of family (%)')!;
    assert.equal(pctText(shareRow[3] as number), '56.68%');
    assert.equal(pctText(shareRow[3] as number), a.share.display.text);
    assert.equal(pctText(shareRow[4] as number), b.share.display.text);
    // the distributor sheet likewise (two distributors)
    const da = tab(wb, SHEETS.distributors);
    for (const c of vm.matrices.distributor.columns) assert.equal(two(at(da, { Key: 'ALL' }, `${c.label} (Cr.)`)), c.cmv.display.text, c.label);
  });

  test('look-through and overlap: the sheets carry the figures of section 4 for the family, at its rounding', async () => {
    const { store, w } = open();
    await store.exportWorkbook();
    const wb = book(w);
    const s = store.get();
    const fam = family(s);
    const e = eq(s, fam);
    const d = dt(s, fam);
    const H = LT_SHEET_HEADERS;
    // Equity Analytics: the effective equity (gross) and the market-cap and sector lines
    const ea = tab(wb, SHEETS.equityAnalytics);
    const gross = e.effective.find((r) => r.label === 'Effective equity, gross')!;
    assert.equal(two(at(ea, { [H.block]: 'Exposure', [H.name]: 'Effective equity, gross' }, H.cr)), gross.cr.display.text);
    assert.equal(pctText(at(ea, { [H.block]: 'Exposure', [H.name]: 'Effective equity, gross' }, H.pct)), gross.pct.display.text);
    for (const label of ['Large Cap', 'Mid Cap', 'Small Cap']) {
      assert.equal(two(at(ea, { [H.block]: 'Market cap', [H.name]: label }, H.cr)), lines(e.marketCap.rows, label).cr.display.text, label);
      assert.equal(pctText(at(ea, { [H.block]: 'Market cap', [H.name]: label }, H.pct)), lines(e.marketCap.rows, label).pct.display.text, label);
    }
    assert.equal(pctText(at(ea, { [H.block]: 'Sector', [H.name]: 'Bank' }, H.pct)), lines(e.sectors.rows, 'Bank').pct.display.text);
    // Debt Analytics: the credit buckets
    const da = tab(wb, SHEETS.debtAnalytics);
    const bucket = 'Sovereign, AAA/A1+ and cash';
    assert.equal(two(at(da, { Block: 'Credit bucket', Name: bucket }, 'Crore')), lines(d.buckets.rows, bucket).cr.display.text);
    assert.equal(pctText(at(da, { Block: 'Credit bucket', Name: bucket }, 'Share (%)')), lines(d.buckets.rows, bucket).pct.display.text);
    // Overlap: the first fund's value and listed share, and the first pair, against the screen's matrix
    const ov = tab(wb, SHEETS.overlap);
    const vm = overlapOf(s, fam);
    const f1 = vm.funds[0]!;
    assert.equal(find(ov, { [OH.row]: 'Fund', [OH.noA]: 1 })[col(ov, OH.fundA)], f1.label);
    assert.equal(two(at(ov, { [OH.row]: 'Fund', [OH.noA]: 1 }, OH.cr)), f1.cmv.display.text);
    assert.equal(pctText(at(ov, { [OH.row]: 'Fund', [OH.noA]: 1 }, OH.listed)), f1.listedPct.display.text);
    const wide = buildOverlapVM({ result: fam.overlap, selection: selectOverlap(fam.overlap, { selected: fam.overlap.funds.map((f) => f.index), thresholdPct: 0 }), holdings: s.review!.holdings, unit: s.review!.displayUnit });
    const pair = wide.pairs.find((p) => p.a === 0 && p.b === 1)!;
    assert.equal(pctText(at(ov, { [OH.row]: 'Pair', [OH.noA]: 1, [OH.noB]: 2 }, OH.pct)), pair.figure.display.text);
    assert.equal(find(ov, { [OH.row]: 'Pair', [OH.noA]: 1, [OH.noB]: 2 })[col(ov, OH.common)], pair.commonCompanies);
  });
});

describe('W-8 step 3: scope: what each sheet covers when a client or an adviser is picked on screen', () => {
  // W-118b2 (D19, D24 revised, D36: the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn them):
  // the workbook follows the scope picked on the page. Before this piece every sheet stayed the family's whatever the scope.
  test('a client scope: the scoped sheets show the client, the family-drawn sheets are left out with their Read Me rows, the family build is as before', async () => {
    const { store, w } = open();
    await store.exportWorkbook();
    const familyBook = book(w);
    assert.equal(find(tab(familyBook, SHEETS.readMe), { Item: 'Scope' })[1], 'Family');
    const s0 = store.get();
    const clientKey = clientScope(s0, 'Sample Client A').basis.key;
    store.dispatch({ type: 'scope-picked', key: clientKey });
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const wb = book(w);
    const s = store.get();
    assert.match(w.last.xlsx!.fileName, /_Portfolio_Overview_Client_1_/);
    assert.equal(find(tab(wb, SHEETS.readMe), { Item: 'Scope' })[1], 'Client: Sample Client A');
    const left = tab(wb, SHEETS.readMe).filter((r) => r[0] === 'Sheet left out').map((r) => r[1]);
    for (const sh of [SHEETS.holdings, SHEETS.clients, SHEETS.distributors]) {
      assert.ok(left.includes(`${sh}: ${LEFT_OUT_FAMILY_DRAWN}.`), `${sh} left out`);
      assert.ok(!names(wb).includes(sh), `${sh} not in the workbook`);
    }
    // W-126, D48 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the Portfolio Overview
    // is kept at a scope, with the scope's own figures (tests/workflows/w-118b-workbook-scope.test.ts checks them cell by cell)
    assert.ok(names(wb).includes(SHEETS.overview) && !left.some((x) => String(x).startsWith(`${SHEETS.overview}:`)), 'the Portfolio Overview is kept');
    const note = (rows: Rows) => rows.slice(1).map((r) => r[rows[0]!.length - 1]).find((x) => typeof x === 'string' && x.startsWith('This sheet shows'));
    for (const sh of [SHEETS.equityAnalytics, SHEETS.debtAnalytics]) assert.equal(note(tab(wb, sh)), SCOPE_NOTE_PICKED);
    const H = LT_SHEET_HEADERS;
    const ea = tab(wb, SHEETS.equityAnalytics);
    const famText = eq(s, family(s)).effective[0]!.cr.display.text;
    const cliText = eq(s, clientScope(s, 'Sample Client A')).effective[0]!.cr.display.text;
    assert.notEqual(famText, cliText, 'the two scopes read differently on screen');
    assert.equal(two(at(ea, { [H.block]: 'Exposure', [H.name]: 'Effective equity, gross' }, H.cr)), cliText, 'the sheet is the client\'s, as on screen');
    assert.deepEqual(names(wb).filter((n) => n.startsWith('Sample Client')), ['Sample Client A'], 'the client\'s own holdings sheet only');
  });
});

describe('W-8 step 4: after an IRR sheet is added the returns the workbook prints equal section 5\'s', () => {
  // W-118b2 (D24 revised (b): the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it)
  test('a client scope: the Fund IRR sheet holds that client\'s rows only; an adviser scope leaves it out (its unassigned line is the family\'s)', async () => {
    const { store, w } = open({ id: 'syn-standard', irr: true });
    const vm = store.get().irr.vm!;
    const client = vm.scopes.find((x) => x.kind === 'client')!;
    const adviser = vm.scopes.find((x) => x.kind === 'advisor');
    store.dispatch({ type: 'scope-picked', key: client.key });
    assert.equal(store.get().scopeKey, client.key);
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const fi = tab(book(w), SHEETS.fundIrr);
    assert.deepEqual([...new Set(fi.slice(1).map((r) => r[col(fi, 'Scope')]).filter((x) => x !== null))], [client.label]);
    const head = fi.slice(1).filter((r) => r[col(fi, 'Part')] === 'Headline');
    assert.deepEqual(head.map((r) => r[col(fi, 'Label')]), [client.pickerLabel]);
    const fund = head[0]![col(fi, 'Fund XIRR (%)')];
    if (typeof fund === 'number') assert.equal(pctText(fund), client.headline.fund.display.text);
    if (adviser) {
      store.dispatch({ type: 'scope-picked', key: adviser.key });
      acknowledgeAllCatalogue(store);
      await store.exportWorkbook();
      const wb = book(w);
      assert.ok(!names(wb).includes(SHEETS.fundIrr));
      // W-126, D47 (d) (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the exact reason
      assert.ok(tab(wb, SHEETS.readMe).some((r) => r[0] === 'Sheet left out' && r[1] === `${SHEETS.fundIrr}: it holds a line drawn for the whole family; make the workbook at family scope for it.`));
      assert.equal(`${SHEETS.fundIrr}: ${LEFT_OUT_FAMILY_LINE}.`, 'Fund IRR: it holds a line drawn for the whole family; make the workbook at family scope for it.');
    }
  });

  test('syn-standard with irr-matched: every scope\'s headline on the Fund IRR sheet equals the screen\'s; Centricity has under 90% cover, its Bluechip 7.76% and 5.87% by hand', async () => {
    const { store, w } = open({ id: 'syn-standard', irr: true });
    await store.exportWorkbook();
    const wb = book(w);
    const ns = names(wb);
    assert.equal(ns[ns.indexOf(SHEETS.audit) - 1], SHEETS.fundIrr);
    const vm = store.get().irr.vm!;
    const fi = tab(wb, SHEETS.fundIrr);
    const heads = fi.slice(1).filter((r) => r[col(fi, 'Part')] === 'Headline');
    assert.deepEqual(heads.map((r) => r[col(fi, 'Label')]), vm.scopes.map((x) => x.pickerLabel));
    for (const sc of vm.scopes) {
      const r = heads.find((x) => x[col(fi, 'Label')] === sc.pickerLabel)!;
      const fund = r[col(fi, 'Fund XIRR (%)')];
      const bench = r[col(fi, 'Benchmark XIRR (%)')];
      if (typeof fund === 'number') assert.equal(pctText(fund), sc.headline.fund.display.text, `${sc.pickerLabel} fund`);
      else assert.equal(sc.headline.fund.value.kind, 'missing', `${sc.pickerLabel}: a blank cell is a missing figure on screen`);
      if (typeof bench === 'number') assert.equal(pctText(bench), sc.headline.bench.display.text, `${sc.pickerLabel} benchmark`);
      else assert.equal(sc.headline.bench.value.kind, 'missing', `${sc.pickerLabel}: a blank benchmark is a missing figure on screen`);
    }
    // Hand-worked in w-02-irr.test.ts: the one instrument of the adviser Centricity with transactions: fund XIRR 7.7634% (7.76%), its benchmark 5.8658% (5.87%)
    const c = returnsScopeOf(vm, vm.scopes.find((x) => x.pickerLabel === 'Adviser: Centricity')!.key)!;
    assert.deepEqual([c.headline.fund.display.text, c.headline.bench.display.text], ['—', '—']); // CR-0036
    const cr = fi.find((x) => x[0] === 'Centricity' && x[col(fi, 'Part')] === 'Tree' && x[2] === 'Instrument')!;
    assert.equal(pctText(cr[col(fi, 'Fund XIRR (%)')] as number), '7.76%');
    assert.equal(pctText(cr[col(fi, 'Benchmark XIRR (%)')] as number), '5.87%');
  });
});

// ---- step 5: an upload mark: the three-row book of W-3 (a PMS "Alpha" and two schemes of the public reference data) ------
const CR = 1e7;
const sources = committedLookthroughSources();
const EQ = sources.EQUITY_ANALYTICS as Record<string, { pcls?: string }>;
const keysOf = Object.keys(EQ).sort();
const AIF_NAME = keysOf.find((k) => EQ[k]!.pcls === 'AIF')!;
const MF_NAME = keysOf.find((k) => EQ[k]!.pcls === undefined && /Large Cap Fund-Reg\(G\)/.test(k))!;
const PMS_NAME = 'Alpha';
const THREE = (): Uint8Array => bookBytes(loadSheetJS(), [
  bookRow({ name: PMS_NAME, asset: 'Equity', product: 'PMS', mv: CR, folio: 'P1', client: 'Sample Client A', dist: 'Centricity' }),
  bookRow({ name: AIF_NAME, asset: 'Equity', product: 'AIF', mv: 2 * CR, folio: 'A1', client: 'Sample Client B', dist: 'Other Distributor' }),
  bookRow({ name: MF_NAME, asset: 'Equity', product: 'Mutual Funds', mv: 3 * CR, folio: 'M1', client: 'Sample Client B', dist: 'Other Distributor' }),
] as BookRow[]);
const xlsxOf = (sheets: Record<string, unknown[][]>): Uint8Array => {
  const X = loadSheetJS() as unknown as { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
  const wb = X.utils['book_new']!();
  for (const [n, rows] of Object.entries(sheets)) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(rows), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx' }));
};

describe('W-8 step 5: after a client statement upload the holding\'s row carries the mark, and no other row does', () => {
  test('the Note column of every look-through sheet: the mark in section 4\'s own words on Alpha only; gone when the statement is removed', async () => {
    const w = uploadWiring();
    const { store } = open({ wiring: w, id: 'family-a', bytes: THREE() });
    await store.exportWorkbook();
    const MARK = /uploaded statement|date not stated/i;
    assert.ok(!MARK.test(allText(book(w))), 'before the statement: no mark anywhere');
    store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: xlsxOf({ Statement: [SOA_HEADER, ...alphaRows(PMS_NAME)] }) });
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    const wb = book(w);
    const s = store.get();
    // the screen's own word: the mark of the contributor, and the sentence beneath
    const fam = eq(s, family(s));
    assert.deepEqual(fam.contributors.filter((c) => c.uploadMark !== undefined).map((c) => [c.label, c.uploadMark]), [[PMS_NAME, LT_UPLOAD_CELL_NO_DATE]]);
    const H = LT_SHEET_HEADERS;
    const ea = tab(wb, SHEETS.equityAnalytics);
    const held = ea.slice(1).filter((r) => r[col(ea, H.block)] === 'Holding included');
    assert.deepEqual(held.map((r) => String(r[col(ea, H.name)])).sort(), [AIF_NAME, MF_NAME, PMS_NAME].sort());
    for (const r of held) {
      const marked = String(r[col(ea, H.note)] ?? '').includes(LT_UPLOAD_CELL_NO_DATE);
      assert.equal(marked, r[col(ea, H.name)] === PMS_NAME, `${String(r[col(ea, H.name)])}: marked only if it is the PMS`);
    }
    // Every cell of every sheet that carries the mark phrase: it sits in a Note column, on a row naming Alpha, and in no other
    for (const n of names(wb)) {
      const rows = tab(wb, n);
      rows.slice(1).forEach((r) => r.forEach((v, j) => {
        if (typeof v === 'string' && v.includes(LT_UPLOAD_CELL_NO_DATE)) {
          assert.match(String(rows[0]![j]), /^Note$/, `${n}: the mark is in a Note column`);
          assert.ok(r.includes(PMS_NAME) || String(v).includes(PMS_NAME), `${n}: the marked row is the PMS's`);
        }
      }));
    }
    assert.ok(allText(book(w)).includes(JSON.stringify(LT_UPLOAD_DATES_TEXT).slice(1, -1)), 'the dates sentence of section 4 is in the workbook');
    assert.equal(fam.uploadNote, LT_UPLOAD_DATES_TEXT);
    // removed: the same build carries no mark again
    store.dispatch({ type: 'client-upload-remove', kind: 'soa' });
    acknowledgeAllCatalogue(store);
    await store.exportWorkbook();
    assert.ok(!MARK.test(allText(book(w))), 'after Remove: no mark anywhere');
  });
});

// ---- step 6: the Screener pack ---------------------------------------------------------------------------------------------
function pack(cycle: string): AcceptedPack {
  const bytes = new TextEncoder().encode(JSON.stringify({ records: [{ scheme_code: 700002, returns: { return_1y_pct: 10, return_3y_pct: 12.5, return_5y_pct: null, returns_as_on_date: '2026-10-31' }, status: {} }] }));
  return {
    summary: { sha256: sha256Hex(new TextEncoder().encode(`w77-${cycle}`)), fileName: `synthetic_${cycle}.zip`, kind: 'monthly', contractVersion: 'pr-datapack-v1', cycle,
      exporterVersion: null, counts: { 'funds.json': 1 }, provisional: false, holdingsMonthEnds: [], backfillCycles: [], asOn: { returns: '2026-10-31' }, warnings: [] },
    files: [{ name: 'funds.json', bytes, sha256: sha256Hex(bytes), records: 1 }],
    validationReport: null,
  };
}

describe('W-8 step 6: after a Screener pack is loaded (W-79: the Read Me and the Performance sheet carry the pack lines)', () => {
  test('the Read Me names the pack as the screen does; no Source Register line, no pack file name or SHA; no score or rank', async () => {
    const packs = createScreenerStore(memoryBackend(), { now: fixedClock('2026-12-07T10:00:00Z'), sha256: sha256Hex });
    let next: AcceptedPack | null = null;
    const port: ScreenerPort = {
      intake: async () => { await packs.offer(next!); return { status: 'stored' } as never; },
      state: () => packs.state(),
      removeCurrent: () => packs.removeCurrent(),
      currentPack: () => currentPackOf(packs),
    };
    const nw = nodeWiring();
    let lastPerf: ReturnType<typeof performanceWithPack> | null = null;
    const w: NodeWiring = { ...nw, performance: (holdings, uploads, p) => (lastPerf = performanceWithPack(holdings, uploads, p ?? null, FILE_BLOCK_TEXT)) };
    const { store } = open({ wiring: w, screener: port });
    await store.exportWorkbook();
    const without = book(w);
    next = pack('2026-11-15');
    await store.screenerPick(next.summary.fileName, new Uint8Array(1));
    acknowledgeAllCatalogue(store);
    assert.ok(store.get().screener.stored?.current != null, 'the pack is stored and current');
    await store.exportWorkbook();
    const withPack = book(w);
    const text = allText(withPack);
    // W-79: the Read Me row is the screen's own head line for the pack (packNotes); before the pack it read "Not loaded.".
    assert.equal(find(tab(without, SHEETS.readMe), { Item: 'MF Screener' })[1], 'Not loaded.');
    const head = packNotes(lastPerf!.pack!)[0]!;
    // this synthetic pack joins no holding of the book, so the engine refuses it, and the line says so
    assert.equal(head, 'MF Screener data pack (cycle 15 Nov 2026): not used for fund returns: no vendor name maps to a fund in the pack.');
    assert.equal(find(tab(withPack, SHEETS.readMe), { Item: 'MF Screener' })[1], head);
    assert.equal(tab(withPack, SHEETS.sources).length, tab(without, SHEETS.sources).length, 'no Source Register line for the pack');
    assert.ok(!text.includes('synthetic_2026-11-15') && !text.includes(pack('2026-11-15').summary.sha256), 'neither the pack file nor its SHA-256');
    assert.ok(!text.includes('pr-datapack-v1'), 'not the contract');
    // W-79: the Read Me and the Performance sheet (it has weighted rows: the pack's lines follow them) differ from the build without
    // a pack, and the Audit Log (the earlier export); every other sheet is cell for cell the same; no Audit Log row is about the pack.
    assert.deepEqual(diffSheets(without, withPack).sort(), [SHEETS.readMe, SHEETS.performance, SHEETS.audit].sort());
    const perf = tab(withPack, SHEETS.performance);
    assert.deepEqual(perf.slice(-packNotes(lastPerf!.pack!).length).map((r) => r[col(perf, 'Name')]), packNotes(lastPerf!.pack!), 'the Performance sheet ends with the pack lines');
    assert.deepEqual(kindsAdded(without, withPack), { export: 1 }, 'the one row added is the earlier export');
    // No Screener score or rank anywhere (D-026: read only in the browser; never written)
    assert.ok(!/\bscore\b|\brank\b/i.test(text), 'no score or rank in any cell');
    assert.ok(!/\bscore\b|\brank\b/i.test(Object.keys(unzipText(w.last.xlsx!.bytes)).join(' ')), 'nor in a part name');
  });
});
function unzipText(bytes: Uint8Array): Record<string, string> {
  const z = unzip(bytes);
  return Object.fromEntries([...z.files.keys()].map((n) => [n, partText(z, n)]));
}

// ---- step 7: the gate ------------------------------------------------------------------------------------------------------
describe('W-8 step 7: the gate', () => {
  const TICK = notRunTickReason([{ ruleId: 'validate.unmatched-above-5pct', reason: 'matching has not run for every included holding' }, { ruleId: 'validate.irr-not-reconciled', reason: 'no IRR file read' }]);

  test('both High checks did not run: the download needs the analyst\'s acknowledgement; after the tick it saves, once', async () => {
    const { store, w } = open({ wiring: withoutMatcher(nodeWiring()), ack: false });
    assert.equal(store.get().match, null);
    const gate = exportGateOf(store.get());
    assert.equal(gate.canExport, false);
    assert.deepEqual(gate.reasons, [TICK]);
    await assert.rejects(store.exportWorkbook(), (e: Error) => e.message === `Export refused: ${TICK}`);
    assert.equal(w.last.xlsx, null, 'nothing was built');
    assert.equal(store.get().exportLog.filter((x) => x.kind === 'export').length, 0);
    assert.equal(store.get().busy, null);
    store.dispatch({ type: 'catalogue-not-run-tick' });
    assert.equal(exportGateOf(store.get()).canExport, true);
    await store.exportWorkbook();
    assert.ok(w.last.xlsx !== null);
    assert.equal(store.get().exportLog.filter((x) => x.kind === 'export').length, 1);
  });

  test('a Blocking result (no as-on date) refuses the download whatever else is ticked or acknowledged', async () => {
    const { store, w } = open({ wiring: withoutMatcher(nodeWiring()), asOn: false, ack: false });
    const blocking = store.get().review!.issues.find((r) => r.severity === 'Blocking')!.message;
    store.dispatch({ type: 'catalogue-not-run-tick' });
    const gate = exportGateOf(store.get());
    assert.equal(gate.canExport, false);
    assert.deepEqual(gate.reasons, [blocking]);
    await assert.rejects(store.exportWorkbook(), (e: Error) => e.message === `Export refused: ${blocking}`);
    assert.equal(w.last.xlsx, null);
    assert.equal(store.get().exportLog.filter((x) => x.kind === 'export').length, 0);
    // a High result awaiting acknowledgement refuses it too (syn-standard's schemes are unmatched), until acknowledged
    const syn = open({ id: 'syn-standard', ack: false });
    assert.ok(catalogueGateOf(syn.store.get())!.awaitingAcknowledgement.length > 0);
    await assert.rejects(syn.store.exportWorkbook(), /^Error: Export refused: /);
    acknowledgeAllCatalogue(syn.store);
    await syn.store.exportWorkbook();
    assert.ok(syn.w.last.xlsx !== null);
  });

  test('a change of any input between the click and the build cancels the save with the screen\'s message: no audit entry, the next click works', async () => {
    const { store, w } = open({ wiring: uploadWiring(), id: 'family-a', bytes: THREE() });
    const exports = () => store.get().exportLog.filter((x) => x.kind === 'export').length;
    const changes: Array<[string, () => void]> = [
      ['a client label', () => store.dispatch({ type: 'client-label', clientId: store.get().review!.clients[0]!.id, label: 'Client One' })],
      ['a client statement', () => store.dispatch({ type: 'client-upload-picked', kind: 'soa', fileName: 'statement.xlsx', bytes: xlsxOf({ Statement: [SOA_HEADER, ...alphaRows(PMS_NAME)] }) })],
      ['the statement removed', () => store.dispatch({ type: 'client-upload-remove', kind: 'soa' })],
      ['the as-on date', () => store.dispatch({ type: 'as-on', day: ymdToDay(2026, 8, 31)! })],
      // W-89 (E-86): the Observations sheet reads section 3's edits: an edit saved after the click stops the save
      ['an observation edit', () => store.dispatch({ type: 'observation-edit', key: 'CON-01@1:family:', scopeKey: 'family', ruleId: 'CON-01', fingerprint: 'f1', textGenerated: 'Generated text.', text: 'An analyst text.' })],
    ];
    for (const [what, change] of changes) {
      acknowledgeAllCatalogue(store);
      assert.ok(exportGateOf(store.get()).canExport, `${what}: the gate is open before the click`);
      const log = exports();
      const p = store.exportWorkbook();
      change();
      await assert.rejects(p, (e: Error) => e.message === EXPORT_STALE.workbook, what);
      assert.equal(exports(), log, `${what}: no audit entry`);
      assert.equal(store.get().busy, null, `${what}: busy cleared`);
      acknowledgeAllCatalogue(store);
      await store.exportWorkbook();
      assert.equal(exports(), log + 1, `${what}: the next click saves and is audited once`);
    }
    assert.ok(w.last.xlsx !== null);
    assert.equal(EXPORT_STALE.workbook, 'The workbook was not saved: something it is made from changed while it was being prepared. Make the workbook again.');
  });

  test('a download whose inputs did not change is saved (the control of the test above)', async () => {
    const { store } = open();
    const p = store.exportWorkbook();
    await p;
    assert.equal(store.get().exportLog.filter((x) => x.kind === 'export').length, 1);
  });
});

// ---- step 8: repeatability ------------------------------------------------------------------------------------------------
describe('W-8 step 8: two builds from the same state', () => {
  test('NOT byte-identical in one session: the second build lists the first export in its Audit Log; a fresh session gives the first build\'s bytes', async () => {
    const { store, w } = open();
    await store.exportWorkbook();
    const first = w.last.xlsx!.bytes;
    await store.exportWorkbook();
    const second = w.last.xlsx!.bytes;
    // What the app does today: the Audit Log sheet carries the session's audit entries, and the first export is one of them, so
    // the second file is larger and its SHA-256 differs. Every other sheet is cell for cell the same.
    assert.notEqual(sha256Hex(first), sha256Hex(second), 'the bytes differ');
    assert.ok(second.length > first.length);
    assert.deepEqual(diffSheets(readXlsx(first), readXlsx(second)), [SHEETS.audit], 'only the Audit Log differs');
    assert.deepEqual(kindsAdded(readXlsx(first), readXlsx(second)), { export: 1 }, 'by one row, the first export');
    const log = store.get().exportLog.filter((x) => x.kind === 'export');
    assert.equal(log.length, 2);
    assert.notEqual(log[0]!.detail['sha256'], log[1]!.detail['sha256'], 'the two audit entries name different SHA-256 values');
    // Two builds from the same state with the same audit entries are identical: a fresh session from the same file and the same
    // steps gives the first build's bytes (nothing else of the session, no clock, no random id, is written into the file).
    const other = open();
    await other.store.exportWorkbook();
    assert.equal(sha256Hex(other.w.last.xlsx!.bytes), sha256Hex(first), 'a fresh session: identical bytes');
  });
});

// ---- step 9: both time zones ------------------------------------------------------------------------------------------------
describe('W-8 step 9: both time zones', () => {
  test('Asia/Kolkata and UTC (set in this process for the whole path): no cell differs, the sheets and their sizes are equal', async () => {
    const was = process.env['TZ'];
    const out: Record<string, { hash: string; cells: Map<string, unknown>; sheets: string[] }> = {};
    try {
      for (const tz of ['Asia/Kolkata', 'UTC']) {
        process.env['TZ'] = tz;
        const { store, w } = open({ id: 'syn-standard', irr: true });
        await store.exportWorkbook();
        const wb = book(w);
        out[tz] = { hash: sha256Hex(w.last.xlsx!.bytes), cells: cellsOf(wb), sheets: names(wb) };
      }
    } finally {
      if (was === undefined) delete process.env['TZ']; else process.env['TZ'] = was;
    }
    const k = out['Asia/Kolkata']!;
    const u = out['UTC']!;
    assert.deepEqual(k.sheets, u.sheets);
    const keys = new Set([...k.cells.keys(), ...u.cells.keys()]);
    const differ = [...keys].filter((c) => k.cells.get(c) !== u.cells.get(c));
    // What the app does today: no cell differs (every date in the workbook is a day number, never a local-time date); every other
    // cell is equal by the loop above, and the bytes are identical.
    assert.deepEqual(differ, [], `cells that differ between the zones: ${differ.join(', ')}`);
    assert.equal(k.hash, u.hash, 'the files are byte-identical');
    assert.ok(keys.size > 100);
  });
});

// ---- step 10: the next family ---------------------------------------------------------------------------------------------
describe('W-8 step 10: the next family', () => {
  test('after a new base file in the same store the workbook holds no name or figure of the first family', async () => {
    const { store, w } = open({ id: 'family-a' });
    await store.exportWorkbook();
    const a = book(w);
    const aNames = [...new Set(store.get().review!.holdings.map((h) => h.instrumentName))];
    const aClients = store.get().review!.clients.map((c) => c.label);
    const aFolios = [...new Set(store.get().review!.holdings.flatMap((h) => String(h.folios ?? '').split(/[;,]\s*/)).filter((x) => x.length >= 6))];
    const aTotal = at(tab(a, SHEETS.overview), { Key: 'ALL' }, 'Current Market Value (Cr.)');
    const aSha = String(find(tab(a, SHEETS.readMe), { Item: 'Base file SHA-256' })[1]);
    assert.ok(aNames.length > 5 && aFolios.length > 0);
    // the next family: family-b, in the same store
    const fb = fixtureById('family-b');
    store.dispatch({ type: 'file-picked', fileName: 'family-b.xlsx', bytes: fb.bytes });
    for (const [k, v] of Object.entries(fb.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON });
    acknowledgeAllCatalogue(store);
    assert.equal(store.get().upload.stage, 'review');
    await store.exportWorkbook();
    const b = book(w);
    const bText = unzipText(w.last.xlsx!.bytes);
    const bHoldings = new Set(store.get().review!.holdings.map((h) => h.instrumentName));
    const bClients = new Set(store.get().review!.clients.map((c) => c.label));
    // a name the two books share (a public scheme name) is no leak: only the first family's own names count
    const onlyA = aNames.filter((n) => !bHoldings.has(n));
    const onlyAClients = aClients.filter((n) => !bClients.has(n));
    assert.ok(onlyA.length > 0, 'the first family has names the second does not');
    const parts = Object.values(bText).join('\n');
    // The first family's own tokens (its clients, folios, base file and SHA-256) are in no part of the file, by raw text.
    for (const n of [...onlyAClients, ...aFolios, aSha, 'family-a.xlsx']) assert.ok(!parts.includes(n.replace(/&/g, '&amp;')) && !parts.includes(n), `nothing of the first family: ${n}`);
    // Its holdings' names are in no cell that names a holding of the book. The company and issuer lines of the Equity and Debt
    // Analytics sheets are the public reference data's, so a company the first family holds directly can appear there as a
    // company held inside a scheme of the second: those two sheets are read for their 'Holding' rows only.
    const bookText = names(b).flatMap((n) => {
      const rows = tab(b, n);
      if (n !== SHEETS.equityAnalytics && n !== SHEETS.debtAnalytics) return [JSON.stringify(rows)];
      return [JSON.stringify(rows.slice(1).filter((r) => String(r[0]).startsWith('Holding')))];
    }).join('\n');
    for (const n of onlyA) assert.ok(!bookText.includes(JSON.stringify(n).slice(1, -1)), `no holding of the first family: ${n}`);
    // no figure: the first family's grand total is no cell of the second's workbook, and the two files share no cell of the overview
    const bCells = [...cellsOf(b).values()];
    assert.ok(!bCells.includes(aTotal), 'the first family\'s grand total is in no cell');
    assert.notEqual(find(tab(b, SHEETS.readMe), { Item: 'Base file' })[1], 'family-a.xlsx');
    assert.equal(find(tab(b, SHEETS.readMe), { Item: 'Base file' })[1], 'family-b.xlsx');
    // the file name carries the second family's label, never the first's
    assert.equal(w.last.xlsx!.fileName, workbookFileName(store.get().vm!));
  });
});
