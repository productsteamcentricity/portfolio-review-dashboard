// covers: U-26 KI-386 KI-404 AC-02
// W-118b2: the workbook follows the scope picked on the page and section 4's overlap choice, as the screen and the picker deck do.
// D19, D24 REVISED (b) and D36 are the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them).
// The real store, the real wiring (tests/helpers/node-wiring.ts) and the real workbook builder; every workbook is read back through
// the project's own reader (tests/helpers/xlsx-read.ts), never Excel. The look-through sweep book: three synthetic clients
// ("Sample Client A", "B", "C") and two synthetic distributors, every holding with its own folio and a distinct amount.
//   - family: the workbook as before (the golden pins of tests/exports/xlsx and w-08 hold its bytes; the base comparison is in
//     the report), the file name without a scope part;
//   - client and adviser scope: every kept sheet shows exactly the screen's view-model of that scope (same helpers as the screen),
//     the sheets drawn for the whole family are left out, one Read Me row each with D24's reason, no out-of-scope client name,
//     folio, holding name or amount in any part of the file, and the file name carries the deck's scope part;
//   - the overlap choice: the Overlap sheet's flags and count sentence equal the screen's overlap view for the same ticks and
//     threshold (slide C-17's selection).
// W-126 (D47, D48: the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn them): the family sheets'
// scope note and Observations line, the Purpose row and the adviser's Fund IRR reason at a scope; the Portfolio Overview is kept at a
// scope with the scope's own figures, values only, equal to the screen's view of the scope (checkScopedOverview).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Store } from '../../app/src/ui/store.ts';
import type { NodeWiring } from '../helpers/node-wiring.ts';
import type { Wiring, WorkbookExtra } from '../../app/src/ui/wiring.ts';
import type { ScopeLookthrough } from '../../app/src/model/lookthrough.ts';
import { createStore, deckInputsOf, scopeKeys } from '../../app/src/ui/store.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs, AS_ON_30_SEP_2026 } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { sweepBook } from '../helpers/lookthrough.ts';
import { bookBytes, SYNTHETIC_BOOK, type BookRow } from '../fixtures/make-books.ts';
import { irrFixtures } from '../fixtures/make-irr-files.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { readXlsx, sheetByName, sheetTable, type ReadWorkbook } from '../helpers/xlsx-read.ts';
import { unzip, partText } from '../helpers/unzip.ts';
import { SHEETS, clientSheetNames } from '../../app/src/exports/xlsx/sheet-names.ts';
import { CLIENT_SHEETS_ITEM, LEFT_OUT_FAMILY_DRAWN, LEFT_OUT_FAMILY_LINE } from '../../app/src/exports/xlsx/overview-workbook.ts';
import { equityAnalyticsSheet, LT_SHEET_HEADERS as H, SCOPE_NOTE, SCOPE_NOTE_PICKED, ADVISER_SCOPE_NOTE } from '../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { debtAnalyticsSheet } from '../../app/src/exports/xlsx/sheets/debt-analytics.ts';
import { OVERLAP_HEADERS as OH } from '../../app/src/exports/xlsx/sheets/overlap.ts';
import { OVERLAP_SCOPE_NOTE } from '../../app/src/views/overlap.ts';
import { deckObservationsOf, deckOverlapSelection, deckScopeOf, R_C15_NONE, R_C16_NONE, R_C17_SELECTION } from '../../app/src/views/deck-picker-vm.ts';
import { frameDeckFileName, workbookFileName } from '../../app/src/views/labels.ts';
import { equityVM, debtVM } from '../../app/src/views/lookthrough.ts';
import { buildAmcVM } from '../../app/src/views/amc.ts';
import { buildHoldingsVM } from '../../app/src/views/holdings.ts';
import type { AppState } from '../../app/src/ui/store.ts';
import type { Value } from '../../app/src/model/value.ts';
import { allocationVM } from '../../app/src/views/lookthrough.ts';
import { STATUS } from '../../app/src/model/status.ts';
import { buildOverlapVM, overlapCountSentence } from '../../app/src/views/overlap.ts';
import { selectOverlap } from '../../app/src/engine/overlap.ts';
import { holdingInScope } from '../../app/src/engine/scope.ts';
import { fromCrore } from '../../app/src/engine/units.ts';
import { deckTextOf } from '../../app/src/exports/pptx/components/C-13-observations-narrative.ts';

type Rows = unknown[][];
/** A text as the workbook's XML holds it. */
const xmlText = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const bytes = bookBytes(loadSheetJS(), sweepBook());

function ready(): { store: Store; w: NodeWiring; extras: WorkbookExtra[] } {
  const w = nodeWiring();
  const extras: WorkbookExtra[] = [];
  const wiring: Wiring = { ...w, exportWorkbook: async (review, vm, returns, extra, still) => { extras.push(extra!); return w.exportWorkbook(review, vm, returns, extra, still); } };
  const store = createStore({ wiring, prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'lt-sweep.xlsx', bytes });
  store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
  store.dispatch({ type: 'accept' });
  acknowledgeAllCatalogue(store);
  assert.equal(store.get().upload.stage, 'review');
  return { store, w, extras };
}

// W-211: the four supporting CIO page sheets, after the two CIO page sheets
const CIO_S2 = [SHEETS.cioQuality, SHEETS.cioCost, SHEETS.cioDebt, SHEETS.cioAlternates, SHEETS.cioLookthrough, SHEETS.cioLiquidity, SHEETS.cioPoints, SHEETS.cioMethodology]; // W-232: with the four stage-3 pages
const tab = (wb: ReadWorkbook, name: string): Rows => sheetTable(sheetByName(wb, name)) as Rows;
const names = (wb: ReadWorkbook): string[] => wb.sheets.map((x) => x.name);
const col = (rows: Rows, header: string): number => { const i = rows[0]!.indexOf(header); assert.ok(i >= 0, `no column "${header}"`); return i; };
const readMe = (wb: ReadWorkbook, item: string): unknown[] => tab(wb, SHEETS.readMe).filter((r) => r[0] === item).map((r) => r[1]);
const close = (a: unknown, b: number, what: string): void => { assert.equal(typeof a, 'number', what); assert.ok(Math.abs((a as number) - b) < 1e-9, `${what}: ${String(a)} vs ${b}`); };

async function made(store: Store, w: NodeWiring, key: string): Promise<{ wb: ReadWorkbook; fileName: string; bytes: Uint8Array }> {
  if (store.get().scopeKey !== key) store.dispatch({ type: 'scope-picked', key });
  assert.equal(store.get().scopeKey, key);
  acknowledgeAllCatalogue(store);
  await store.exportWorkbook();
  return { wb: readXlsx(w.last.xlsx!.bytes), fileName: w.last.xlsx!.fileName, bytes: w.last.xlsx!.bytes };
}

const scopeOfKey = (store: Store, key: string): ScopeLookthrough => store.get().lookthrough.result!.scopes.find((x) => x.basis.key === key)!;

/**
 * W-126, D48 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the Portfolio Overview of a
 * client or adviser scope against the screen's own view of the scope, cell by cell: a client, section 5's table of that client
 * (buildHoldingsVM with the IRR hook, as s5-holdings builds it; item rows not printed); an adviser, the Total row of section 4's
 * "Market value split by look-through" (allocationVM). No formula in the sheet's XML. The Grand Total's market value reconciles as
 * the screen does: the fund houses' book plus what lies outside it (buildAmcVM), the client's own sheet's Grand Total, and the scope's
 * market value (ScopeBasis.cmv). Returns the number of figure cells compared.
 */
function checkScopedOverview(wb: ReadWorkbook, s: AppState, key: string): number {
  const review = s.review!;
  const unit = review.displayUnit;
  const uh = s.vm!.meta.unitHeader;
  const ds = deckScopeOf({ review, returns: s.irr.vm, lookthrough: s.lookthrough.result, scopeKey: key });
  const adviser = ds.kind === 'advisor';
  const po = tab(wb, SHEETS.overview);
  const last = po[0]!.length - 1;
  assert.deepEqual([po[1]![0], po[1]![last]], [`Scope: ${ds.label}`, SCOPE_NOTE_PICKED], `${key}: the scope row`);
  assert.ok(!/<f[ >]/.test(sheetByName(wb, SHEETS.overview).xml), `${key}: no formula in the scoped Portfolio Overview`);
  const leftOut = readMe(wb, 'Sheet left out');
  assert.ok(!leftOut.some((x) => String(x).startsWith(`${SHEETS.overview}:`)), `${key}: no "Sheet left out" row for the Portfolio Overview`);
  const lt = s.lookthrough.result?.scopes.find((x) => x.basis.key === key) ?? null;
  const client = ds.kind === 'client' ? buildHoldingsVM(review, { returns: s.irr.returns }).clients.find((c) => ds.clientIds.includes(c.key)) : undefined;
  const money = (v: Value<number>): Value<number> => (v.kind === 'value' ? { ...v, v: fromCrore(v.v, unit) } : v);
  let n = 0;
  const cell = (got: unknown, want: Value<number>, status: unknown, label: string, what: string): void => {
    if (want.kind === 'value') { close(got, want.v, what); n++; } else {
      assert.equal(got, null, `${what}: blank`);
      assert.ok(String(status).includes(`${label}: ${want.status}`), `${what}: status ${String(status)}`);
    }
    if (want.kind === 'value' && want.coverage !== undefined && want.coverage < 1) assert.ok(String(status).includes(`${label}: ${STATUS.PARTIAL}`), `${what}: partial`);
  };
  let grand: unknown;
  if (client) {
    assert.deepEqual(po[0], ['Block', 'Asset Class', 'Product', `Investment Amount ${uh}`, `Current Market Value ${uh}`, '% CMV', `Unrealised Gain/Loss ${uh}`, 'Absolute Return (%)', 'Status']);
    const rows = client.sheet.rows.map((r, i) => ({ r, name: client.rows[i]!.name })).filter((x) => x.r.level !== 'item');
    assert.equal(po.length - 2, rows.length, `${key}: one row per asset class, product and the Grand Total of section 5`);
    let asset = '';
    rows.forEach(({ r, name }, i) => {
      const got = po[i + 2]!;
      if (r.level === 'asset') asset = name;
      const head = r.level === 'grand' ? ['Total', 'Grand Total', null] : ['Asset and product', asset, r.level === 'product' ? name : null];
      assert.deepEqual(got.slice(0, 3), head, `${key} row ${i + 2}`);
      const what = `${key} ${r.level} ${name}`;
      cell(got[3], money(r.invested), got[8], 'Investment Amount', `${what} invested`);
      cell(got[4], money(r.cmv), got[8], 'Current Market Value', `${what} cmv`);
      cell(got[5], r.allocationPct, got[8], '% CMV', `${what} % CMV`);
      cell(got[6], money(r.gain), got[8], 'Unrealised Gain/Loss', `${what} gain`);
      cell(got[7], r.absReturnPct, got[8], 'Absolute Return', `${what} absolute return`);
    });
    grand = po.at(-1)![4];
    const own = tab(wb, clientSheetNames(buildHoldingsVM(review).clients.map((c) => c.title))[buildHoldingsVM(review).clients.findIndex((c) => ds.clientIds.includes(c.key))]!);
    const m = own[0]!.findIndex((h) => String(h).startsWith('Current Market Value ('));
    close(own.find((r) => r[0] === 'Grand Total')![m], grand as number, `${key}: the client's own sheet's Grand Total`);
  } else {
    assert.ok(lt, `${key}: the look-through of the scope`);
    assert.deepEqual(po[0], ['Block', 'Asset Class', `Current Market Value ${uh}`, '% CMV', 'Status']);
    const total = allocationVM(lt!, { unit, holdingLabel: (id) => review.holdings.find((h) => h.id === id)?.instrumentName ?? '' }).total;
    const t = adviser ? 3 : 2; // W-126 fix 1, D51: at an adviser scope the adviser's note sits directly under the scope row
    assert.equal(po.length, t + 1, `${key}: the scope row${adviser ? ', the adviser note' : ''} and the Total row only`);
    assert.deepEqual(po[t]!.slice(0, 2), ['Total', 'Grand Total']);
    cell(po[t]![2], total.cr.shown, po[t]![4], 'Current Market Value', `${key} cmv`);
    cell(po[t]![3], total.pct.shown, po[t]![4], '% CMV', `${key} % CMV`);
    grand = po[t]![2];
  }
  // W-126 fix 1, D51 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): at an adviser scope
  // the sentence prints once on the Read Me (the row under the Scope row, Detail column) and once on the Portfolio Overview (the row
  // under the scope note, Status column); at a client scope nowhere in the file
  const d51 = "This scope holds the holdings that name this adviser as distributor in the base file; a holding that names no distributor is in no adviser's scope.";
  assert.equal(ADVISER_SCOPE_NOTE, d51);
  const rm = tab(wb, SHEETS.readMe);
  const at = rm.findIndex((r) => r[0] === 'Scope');
  const count = wb.sheets.reduce((k, sh) => k + (sheetTable(sh) as Rows).flat().filter((x) => x === d51).length, 0);
  if (adviser) {
    assert.deepEqual(rm[at + 1], [null, d51, null], `${key}: Read Me, under the Scope row`);
    assert.deepEqual(po[2], [null, null, null, null, d51], `${key}: Portfolio Overview, under the scope note`);
    assert.equal(count, 2, `${key}: the sentence twice in the file (Read Me and Portfolio Overview)`);
  } else {
    assert.equal(count, 0, `${key}: no adviser sentence at a client scope`);
    assert.notEqual(rm[at + 1]?.[0], null, `${key}: no unlabelled row under the Scope row`);
  }
  if (lt) {
    const amc = buildAmcVM({ amc: lt.amc, holdings: review.holdings, unit });
    const book = amc.book.shown, outside = amc.outsideBook.cmv.shown;
    if (book.kind === 'value' && outside.kind === 'value') close(grand, book.v + outside.v, `${key}: Grand Total = the fund houses' book + outside it`);
    if (lt.basis.cmv.kind === 'value') close(grand, fromCrore(lt.basis.cmv.v, unit), `${key}: Grand Total = the scope's market value`);
  }
  return n;
}

describe('W-118b2: the workbook follows the scope picked on the page', () => {
  test('family scope: the sheets as before, the Read Me says Family, the file name has no scope part', async () => {
    const { store, w, extras } = ready();
    const { wb, fileName } = await made(store, w, 'family');
    const s = store.get();
    assert.equal(fileName, workbookFileName(s.vm!));
    assert.equal(fileName, frameDeckFileName(s.vm!, { kind: 'full' }, null).replace('Portfolio_Review', 'Portfolio_Overview').replace(/\.pptx$/, '.xlsx'));
    assert.deepEqual(readMe(wb, 'Scope'), ['Family']);
    assert.deepEqual(readMe(wb, 'Sheet left out'), []);
    for (const sh of [SHEETS.holdings, SHEETS.overview, SHEETS.clients, SHEETS.distributors, SHEETS.performance]) assert.ok(names(wb).includes(sh), sh);
    assert.equal(tab(wb, SHEETS.equityAnalytics)[1]![col(tab(wb, SHEETS.equityAnalytics), H.note)], SCOPE_NOTE);
    assert.deepEqual(extras.at(-1)!.scope, { key: 'family', kind: 'family', label: 'Family', clientIds: [], filePart: null });
    assert.deepEqual(extras.at(-1)!.overlap, { selected: null, thresholdPct: 0 });
    // the scan of the scoped tests bites: the family's file holds every client's names, folios and holdings
    const text = (() => { const z = unzip(w.last.xlsx!.bytes); return [...z.files.keys()].map((p) => partText(z, p)).join('\n'); })();
    for (const c of s.review!.clients) assert.ok(text.includes(c.label), 'a client name');
    for (const h of s.review!.holdings) for (const f of h.folios) assert.ok(text.includes(f), 'a folio');
    assert.ok(s.review!.holdings.every((h) => text.includes(xmlText(h.instrumentName))), 'every holding name');
  });

  // W-126, D47 (a) and (b) (the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn them): the family
  // workbook's scope note and Observations line, word for word, on every sheet that carries them
  test('W-126 D47 (a), (b): the family workbook prints the new scope note and the Observations line without its last sentence', async () => {
    const { store, w } = ready();
    const { wb } = await made(store, w, 'family');
    const a = 'This sheet shows the family scope (every client together), the scope picked on screen when the workbook was made.';
    assert.equal(SCOPE_NOTE, a);
    for (const sh of [SHEETS.observations, SHEETS.equityAnalytics, SHEETS.debtAnalytics, SHEETS.overlap, SHEETS.fundHouses]) {
      const rows = tab(wb, sh);
      assert.equal(rows.flat().filter((x) => x === a).length, 1, `${sh}: the note once`);
      assert.ok(!rows.flat().some((x) => typeof x === 'string' && x.includes('not yet confirmed by the owner') && x.startsWith('This sheet shows')), sh);
    }
    assert.deepEqual(readMe(wb, 'Observations sheet'), ["The observations of section 3 for the family scope, with the text slide C-13 prints for that scope (an analyst's edit in place of the generated text, a stale edit set aside, a withheld part marked), and the rules that could not be evaluated."]);
    const z = unzip(w.last.xlsx!.bytes);
    const text = [...z.files.keys()].map((p) => partText(z, p)).join('\n');
    assert.ok(!text.includes('does not change this sheet'), 'the dropped sentence is nowhere in the file');
    // W-126 fix 1, D51: the adviser's sentence is not printed at the family scope
    assert.ok(!text.includes('name this adviser as distributor'), 'no adviser sentence at the family scope');
  });

  for (const kind of ['client', 'advisor'] as const) {
    test(`every ${kind} scope: kept sheets equal the screen's view of the scope, the family-drawn sheets are left out, nothing outside the scope anywhere in the file`, async () => {
      const { store, w, extras } = ready();
      const keys = [...scopeKeys(store.get())].filter((k) => k.startsWith(`${kind}:`));
      assert.equal(keys.length, kind === 'client' ? 3 : 2, 'three synthetic clients, two synthetic advisers');
      for (const key of keys) {
        const { wb, fileName, bytes: file } = await made(store, w, key);
        const s = store.get();
        const review = s.review!;
        const unit = review.displayUnit;
        const scope = scopeOfKey(store, key);
        const ds = deckScopeOf({ review, returns: s.irr.vm, lookthrough: s.lookthrough.result, scopeKey: key });
        // (f) the file name: the deck's scope part, where the deck's file name puts it
        assert.match(ds.filePart!, kind === 'client' ? /^Client_[123]$/ : /^Adviser_[12]$/);
        assert.equal(fileName, workbookFileName(s.vm!, ds.filePart));
        assert.equal(fileName, frameDeckFileName(s.vm!, { kind: 'full' }, ds.filePart).replace('Portfolio_Review', 'Portfolio_Overview').replace(/\.pptx$/, '.xlsx'));
        // (g) the workbook's input carries the scope's words and file part, and the overlap choice
        assert.deepEqual(extras.at(-1)!.scope, { key, kind, label: ds.label, clientIds: ds.clientIds, filePart: ds.filePart });
        // Read Me: the scope in the picker's words; one "Sheet left out" row per sheet drawn for the whole family, the exact reason
        assert.deepEqual(readMe(wb, 'Scope'), [ds.label]);
        const left = [SHEETS.holdings, SHEETS.clients, SHEETS.distributors, ...(kind === 'advisor' ? [CLIENT_SHEETS_ITEM] : []), SHEETS.performance];
        assert.deepEqual(readMe(wb, 'Sheet left out'), left.map((x) => `${x}: ${LEFT_OUT_FAMILY_DRAWN}.`));
        for (const item of ['Key columns', 'Note', 'Performance sheet', 'Returns']) assert.deepEqual(readMe(wb, item), [], `${item}: not printed at a scope`);
        // W-126, D47 (c) (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the exact words
        assert.deepEqual(readMe(wb, 'Purpose'), ['Portfolio review of the scope picked on screen, named in the Scope row; the sheets drawn for the whole family are left out, each named below.']);
        assert.deepEqual(readMe(wb, 'Equity Analytics sheet'), ['The equity look-through of section 4 for the scope picked on screen, named in its first row.']);
        const clientSheet = kind === 'client' ? [clientSheetNames(buildHoldingsVM(review).clients.map((c) => c.title))[buildHoldingsVM(review).clients.findIndex((c) => ds.clientIds.includes(c.key))]!] : [];
        // W-205 round 3: the two CIO pages of the scope picked, after Observations, naming the scope in their first row
        for (const sh of [SHEETS.cioPage1, SHEETS.cioPage2]) assert.ok(tab(wb, sh)[1]!.includes(`Scope: ${ds.label}`), `${sh}: the scope`);
        assert.deepEqual(names(wb), [SHEETS.readMe, SHEETS.sources, SHEETS.overview, SHEETS.observations, SHEETS.cioPage1, SHEETS.cioPage2, ...CIO_S2, SHEETS.equityAnalytics, SHEETS.debtAnalytics, SHEETS.overlap, SHEETS.fundHouses, ...clientSheet, SHEETS.audit, SHEETS.manifest]);

        // W-126 (D48): the scoped Portfolio Overview, cell by cell
        assert.ok(checkScopedOverview(wb, s, key) > 0);
        // (b)/(c) each kept sheet against the screen's view-model of the same scope
        const opts = { unit: 'crore' as const, holdingLabel: (id: string) => review.holdings.find((h) => h.id === id)?.instrumentName ?? '' };
        const ea = tab(wb, SHEETS.equityAnalytics);
        assert.deepEqual([ea[1]![col(ea, H.name)], ea[1]![col(ea, H.note)]], [scope.basis.label, SCOPE_NOTE_PICKED]);
        const evm = equityVM(scope, opts);
        const row = (rows: Rows, block: string, name: string) => rows.find((r) => r[col(rows, H.block)] === block && r[col(rows, H.name)] === name);
        for (const [name, i] of [['Effective equity, gross', 0], ['Hedged', 1], ['Effective equity, net', 2]] as const) {
          const f = evm.effective[i]!;
          const r = row(ea, 'Exposure', name)!;
          if (f.cr.value.kind === 'value') close(r[col(ea, H.cr)], f.cr.value.v, `${key} ${name}`);
          else assert.equal(r[col(ea, H.cr)], null);
        }
        if (scope.equity.exposure.kind === 'value') close(row(ea, 'Exposure', 'Equity exposure')![col(ea, H.cr)], scope.equity.exposure.v, `${key} equity exposure (total)`);
        for (const l of scope.equity.marketCap.lines) if (l.cr.kind === 'value') close(row(ea, 'Market cap', l.label)![col(ea, H.cr)], l.cr.v, `${key} market cap ${l.label}`);
        for (const l of scope.equity.sectors.lines) if (l.pct.kind === 'value') close(row(ea, 'Sector', l.label)![col(ea, H.pct)], l.pct.v, `${key} sector ${l.label}`);
        const included = ea.filter((r) => r[col(ea, H.block)] === 'Holding included').map((r) => r[col(ea, H.name)]);
        assert.deepEqual(included, scope.equity.contributors.map((c) => opts.holdingLabel(c.holdingId)));
        const da = tab(wb, SHEETS.debtAnalytics);
        assert.deepEqual([da[1]![col(da, H.name)], da[1]![col(da, H.note)]], [scope.basis.label, SCOPE_NOTE_PICKED]);
        const dvm = debtVM(scope, opts);
        const dExp = da.find((r) => r[col(da, H.block)] === 'Exposure')!;
        if (scope.debt.exposure.kind === 'value') close(dExp[col(da, H.cr)], scope.debt.exposure.v, `${key} debt exposure (total)`);
        assert.ok(dvm, 'the screen builds the debt view of the scope');
        // Overlap: the scope's funds and pairs, none dropped
        const ov = tab(wb, SHEETS.overlap);
        assert.deepEqual([ov[1]![col(ov, OH.fundA)], ov[1]![col(ov, OH.note)]], [`Scope: ${scope.basis.label}`, SCOPE_NOTE_PICKED]);
        assert.deepEqual(ov.filter((r) => r[0] === 'Fund').map((r) => r[col(ov, OH.fundA)]), scope.overlap.funds.map((f) => f.label));
        assert.equal(ov.filter((r) => r[0] === 'Pair').length, scope.overlap.pairs.length);
        ov.filter((r) => r[0] === 'Fund').forEach((r, i) => { const c = scope.overlap.funds[i]!.cmv; if (c.kind === 'value') close(r[col(ov, OH.cr)], c.v, `${key} fund ${i + 1}`); });
        // Fund Houses: the screen's amcViewOf (buildAmcVM of the scope, the review's holdings and unit), row by row and the Total (d)
        const fh = tab(wb, SHEETS.fundHouses);
        const amc = buildAmcVM({ amc: scope.amc, holdings: review.holdings, unit });
        assert.deepEqual([fh[1]![0], fh[1]![fh[0]!.length - 1]], [`Scope: ${scope.basis.label}`, SCOPE_NOTE_PICKED]);
        assert.equal(fh[2]![fh[0]!.length - 1], amc.capSentence, 'the screen\'s cap sentence of a scope (no cap test)');
        for (const r of [...amc.rows, ...(amc.total ? [amc.total] : [])]) {
          const got = fh.find((x) => x[0] === r.name)!;
          assert.ok(got, `${key}: fund house ${r.name}`);
          if (r.cr.shown.kind === 'value') close(got[2], r.cr.shown.v, `${key} ${r.name} value`);
          if (r.pct.value.kind === 'value') close(got[3], r.pct.value.v, `${key} ${r.name} share`);
        }
        // Observations: the scope's own run, as section 3 and slide C-13 have it
        const ob = tab(wb, SHEETS.observations);
        assert.deepEqual([ob[1]![col(ob, 'Subject')], ob[1]![col(ob, 'Note')]], [`Scope: ${ds.label}`, SCOPE_NOTE_PICKED]);
        const run = deckObservationsOf(deckInputsOf(s)!, key);
        assert.ok(!('why' in run), 'the rules run on the scope');
        if (!('why' in run)) {
          const printed = run.vm.groups.flatMap((g) => g.items).filter((c) => !('leftOut' in deckTextOf(c))).map((c) => c.ruleId);
          assert.deepEqual(ob.filter((r) => r[0] === 'Observation').map((r) => r[1]), printed);
        }
        // the client's own holdings sheet: the screen's section 5 rows of that client, Grand Total included (d)
        if (kind === 'client') {
          const cvm = buildHoldingsVM(review).clients.find((c) => ds.clientIds.includes(c.key))!;
          const cs = tab(wb, clientSheet[0]!);
          const money = cs[0]!.findIndex((h) => String(h).startsWith('Current Market Value ('));
          cvm.sheet.rows.forEach((r, i) => { if (r.cmv.kind === 'value') close(cs[i + 1]![money], fromCrore(r.cmv.v, unit), `${key} ${r.level} row ${i + 1}`); });
          assert.equal(cs[cvm.sheet.rows.length]![0], 'Grand Total');
        }

        // (b)/(c) D24: nothing of a client outside the scope in ANY part of the file (every sheet's XML, the workbook part, the
        // content types; the workbook writes no document properties part)
        const inScope = review.holdings.filter((h) => holdingInScope(h, scope.basis.scope));
        const outScope = review.holdings.filter((h) => !inScope.includes(h));
        assert.ok(inScope.length > 0 && outScope.length > 0);
        const zip = unzip(file);
        const parts = [...zip.files.keys()];
        assert.ok(!parts.some((p) => p.startsWith('docProps/')), 'no document properties part');
        const text = parts.map((p) => partText(zip, p)).join('\n');
        const inNames = new Set(inScope.map((h) => h.instrumentName));
        // a label the scope's own look-through prints is in-scope data, even where another client holds a fund or share of
        // that name: the company labels of its equity and, the same way, the issuer labels of its debt (exact labels of the
        // scope's own series; on the November 2026 data a multi-asset fund in scope lists an ETF that another client holds
        // among its debt issuers)
        const companyLabels = new Set(scope.equity.companies.lines.map((l) => l.label));
        const issuerLabels = new Set([...scope.debt.issuers.lines, ...scope.debt.notIssuers.lines].map((l) => l.label)); // CR-0040: a fund among them is listed as no issuer
        const lookthroughLabel = (name: string): boolean => companyLabels.has(name) || issuerLabels.has(name);
        const outsideNamed = (t: string): string[] => outScope.map((h) => h.instrumentName)
          .filter((n) => !inNames.has(n) && !lookthroughLabel(n) && t.includes(xmlText(n)));
        let skipped = 0;
        for (const h of outScope) {
          if (inNames.has(h.instrumentName) || lookthroughLabel(h.instrumentName)) skipped++;
          for (const f of h.folios) assert.ok(!text.includes(`>${f}<`) && !text.includes(f), `${key}: folio of a holding outside the scope`);
        }
        assert.deepEqual(outsideNamed(text), [], `${key}: holdings outside the scope`);
        assert.ok(skipped < outScope.length, `${key}: the names of the holdings outside the scope are scanned`);
        // control: the scan still fails when an out-of-scope holding's name appears where no in-scope look-through prints it
        const probe = outScope.find((h) => !inNames.has(h.instrumentName) && !lookthroughLabel(h.instrumentName))!;
        assert.ok(probe !== undefined && !text.includes(xmlText(probe.instrumentName)));
        assert.deepEqual(outsideNamed(`${text}<c><v>${xmlText(probe.instrumentName)}</v></c>`), [probe.instrumentName], `${key}: the scan catches a name outside the scope`);
        const inClients = new Set(inScope.map((h) => h.clientLabel));
        for (const c of review.clients) if (!inClients.has(c.label)) assert.ok(!text.includes(c.label), `${key}: a client outside the scope is named`);
        const inDist = new Set(inScope.map((h) => h.distributorLabel));
        for (const d of review.distributors) if (!inDist.has(d.label)) assert.ok(!text.includes(`>${d.label}<`), `${key}: a distributor outside the scope is named`);
        // distinctive amounts: no number cell holds an out-of-scope holding's market value (Crore, as the sheets write it)
        const inAmounts = inScope.flatMap((h) => (h.cmv.kind === 'value' ? [h.cmv.v] : []));
        const outAmounts = outScope.flatMap((h) => (h.cmv.kind === 'value' ? [h.cmv.v] : [])).filter((v) => !inAmounts.some((x) => Math.abs(x - v) < 1e-12));
        assert.ok(outAmounts.length > 0);
        // W-211: the average line value of the scope's PMS and AIF lines (CIO-G1) is not a holding's amount, though in this synthetic
        // book (values in steps of equal size) the mean of one adviser's eight lines equals a line of the other adviser
        const average = (r: Rows[number]): boolean => r[0] === 'Figure' && String(r[r.length - 1] ?? '').includes('insights.g1.averageTicketCr');
        for (const sh of wb.sheets) {
          // W-232: the same CIO-G1 figure rows under the PMS and AIF discussion point
          for (const r of sheetTable(sh) as Rows) { if ((sh.name === SHEETS.cioAlternates || sh.name === SHEETS.cioPoints) && average(r)) continue; for (const v of r) if (typeof v === 'number') assert.ok(!outAmounts.some((x) => Math.abs(x - v) < 1e-12), `${key}: ${sh.name} holds the amount ${v} of a holding outside the scope`); }
        }
      }
    });
  }

  test('(d) the scopes add up: the client scopes and the holdings of no client give the family, for the market value and each exposure (engine, scope.ts)', () => {
    const { store } = ready();
    const lt = store.get().lookthrough.result!;
    const fam = lt.scopes.find((x) => x.basis.scope.kind === 'family')!;
    const clients = lt.scopes.filter((x) => x.basis.scope.kind === 'client');
    const v = (x: { kind: string; v?: number }): number => (x.kind === 'value' ? x.v! : 0);
    const sum = (f: (x: ScopeLookthrough) => number): number => clients.reduce((a, x) => a + f(x), 0);
    assert.ok(Math.abs(sum((x) => v(x.equity.exposure)) - v(fam.equity.exposure)) < 1e-9, 'equity exposure');
    assert.ok(Math.abs(sum((x) => v(x.debt.exposure)) - v(fam.debt.exposure)) < 1e-9, 'debt exposure');
  });

  test('(e) the overlap choice: the Overlap sheet\'s flags and count sentence equal the screen\'s overlap view for the same ticks and threshold', async () => {
    const { store, w, extras } = ready();
    const key = [...scopeKeys(store.get())].find((k) => k.startsWith('client:') && scopeOfKey(store, k).overlap.funds.length >= 3)!;
    assert.ok(key, 'a client with three funds in its overlap');
    store.dispatch({ type: 'scope-picked', key });
    const scope = scopeOfKey(store, key);
    const off = scope.overlap.funds[0]!.index;
    store.dispatch({ type: 'overlap-fund', index: off, on: false });
    store.dispatch({ type: 'overlap-threshold', pct: 12 });
    const { wb } = await made(store, w, key);
    const s = store.get();
    assert.deepEqual(extras.at(-1)!.overlap, { selected: s.overlap.selected, thresholdPct: 12 });
    const sel = deckOverlapSelection(scope, s.overlap);
    const selection = selectOverlap(scope.overlap, { selected: sel, thresholdPct: 12 });
    const vm = buildOverlapVM({ result: scope.overlap, selection, holdings: s.review!.holdings, unit: s.review!.displayUnit });
    const ov = tab(wb, SHEETS.overlap);
    const funds = ov.filter((r) => r[0] === 'Fund');
    assert.deepEqual(funds.map((r) => r[col(ov, OH.ticked)]), vm.funds.map((f) => (f.selected ? 'Yes' : 'No')));
    assert.equal(funds[0]![col(ov, OH.ticked)], 'No', 'the unticked fund stays on the sheet, flagged');
    // the pairs the screen counts at or above the threshold among the funds ticked (its list prints the largest of them)
    const shown = new Set(selection.pairs.map((p) => `${p.a}|${p.b}`));
    assert.equal(vm.counts.pairsShown, shown.size);
    const pairs = ov.filter((r) => r[0] === 'Pair');
    assert.equal(pairs.length, scope.overlap.pairs.length, 'every pair of the scope stays');
    for (const r of pairs) assert.equal(r[col(ov, OH.inMatrix)], shown.has(`${Number(r[col(ov, OH.noA)]) - 1}|${Number(r[col(ov, OH.noB)]) - 1}`) ? 'Yes' : 'No');
    assert.ok(pairs.some((r) => r[col(ov, OH.inMatrix)] === 'No'), 'a pair of the unticked fund is out of the screen\'s list');
    assert.deepEqual(ov.filter((r) => r[0] === 'Note' && r[col(ov, OH.fundA)] === OH.inMatrix).map((r) => r[col(ov, OH.note)]), [`${overlapCountSentence(vm)}.`]);
    // fewer than two funds ticked: the deck's reason in place of the count
    for (const f of scope.overlap.funds.slice(2)) store.dispatch({ type: 'overlap-fund', index: f.index, on: false });
    const again = await made(store, w, key);
    const ov2 = tab(again.wb, SHEETS.overlap);
    assert.deepEqual(ov2.filter((r) => r[0] === 'Note' && r[col(ov2, OH.fundA)] === OH.inMatrix).map((r) => r[col(ov2, OH.note)]), [`${R_C17_SELECTION}.`]);
  });

  test('(a) the family scope with the page\'s first overlap choice writes no overlap column; another choice at the family adds them', async () => {
    const { store, w } = ready();
    const first = await made(store, w, 'family');
    const ov = tab(first.wb, SHEETS.overlap);
    assert.ok(!ov[0]!.includes(OH.ticked) && !ov[0]!.includes(OH.inMatrix));
    store.dispatch({ type: 'overlap-threshold', pct: 12 });
    const second = await made(store, w, 'family');
    const ov2 = tab(second.wb, SHEETS.overlap);
    assert.ok(ov2[0]!.includes(OH.ticked) && ov2[0]!.includes(OH.inMatrix));
    assert.equal(ov2[1]![col(ov2, OH.note)], SCOPE_NOTE, 'the family sheet keeps its scope note');
  });

  test('a scope with nothing of a kind: one Note row with the deck\'s reason under the scope row; the family\'s sheet gets none', () => {
    const { store } = ready();
    const lt = store.get().lookthrough.result!;
    const key = [...scopeKeys(store.get())].find((k) => k.startsWith('client:'))!;
    const scope = scopeOfKey(store, key);
    const zero = { kind: 'value' as const, v: 0, unit: 'crore' as const, prov: { sources: [], method: 'test' } };
    const empty = { ...scope, equity: { ...scope.equity, exposure: zero }, debt: { ...scope.debt, exposure: zero } } as ScopeLookthrough;
    const fam = lt.scopes.find((x) => x.basis.scope.kind === 'family')!;
    const emptyFam = { ...fam, equity: { ...fam.equity, exposure: zero } } as ScopeLookthrough;
    const exp = { result: { ...lt, scopes: [emptyFam, empty] }, error: null };
    const v = (c: unknown): unknown => (c && typeof c === 'object' && 'v' in c ? (c as { v: unknown }).v : c);
    const ends = (rows: readonly (readonly unknown[])[]) => rows.map((r) => [v(r[0]), v(r[r.length - 1])]);
    assert.deepEqual(ends(equityAnalyticsSheet(exp, () => 'x', key).rows)[1], ['Scope', `${R_C15_NONE}.`], 'equity');
    assert.deepEqual(ends(debtAnalyticsSheet(exp, () => 'x', key).rows)[1], ['Scope', `${R_C16_NONE}.`], 'debt');
    assert.notDeepEqual(ends(equityAnalyticsSheet(exp, () => 'x', 'family').rows)[1], ['Scope', `${R_C15_NONE}.`], 'the family: no such row');
    assert.ok(!ends(equityAnalyticsSheet(exp, () => 'x', 'family').rows).some((r) => r[1] === `${R_C15_NONE}.`));
  });

  // W-118b2 fix 1 (code review F1, D45): the same D24 scan on a book WITH a transactions file, so it covers the Fund IRR sheet at
  // every client scope. Clients C and D of the base file have no fund rows in the transactions file, so the returns view-model's
  // family-wide note names both on every scope's rows (views/returns.ts baseClientsWithoutRowsText).
  test('D24 with an IRR file: at every client scope no other client is named anywhere, the Fund IRR note names only the scope\'s own client', async () => {
    const extra: BookRow[] = [
      { ...SYNTHETIC_BOOK[0]!, client: 'Sample Client C', folio: 'SYN-3001', name: 'Sample Midcap Opportunities Fund - Regular Plan - Growth', mv: 2345678, invested: 2000000 },
      { ...SYNTHETIC_BOOK[2]!, client: 'Sample Client D', folio: 'SYN-4001', name: 'Sample Short Duration Fund - Regular Plan - Growth', mv: 3456789, invested: 3000000 },
    ];
    const w = nodeWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'syn-irr.xlsx', bytes: bookBytes(loadSheetJS(), [...SYNTHETIC_BOOK, ...extra]) });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'irr-picked', fileName: 'irr-matched.xlsx', bytes: irrFixtures().find((x) => x.id === 'irr-matched')!.bytes });
    store.dispatch({ type: 'irr-accept' });
    acknowledgeAllCatalogue(store);
    const s0 = store.get();
    const without = s0.irr.returns!.baseClientsWithoutRows.map((c) => c.clientLabel);
    assert.deepEqual(without, ['Sample Client C', 'Sample Client D']);
    // the negative control: the note as the screen's view-model has it on client A's rows names both other clients, so a sheet that
    // carried it unfiltered (head 7a5677b) fails this scan with these two hits
    const vmA = s0.irr.vm!.scopes.find((x) => x.kind === 'client' && x.label === 'Sample Client A')!;
    const famNote = vmA.notes.find((n) => n.id === 'base-clients-without-rows')!.text;
    assert.deepEqual(['Sample Client C', 'Sample Client D'].filter((c) => famNote.includes(c)), ['Sample Client C', 'Sample Client D']);
    const fam = await made(store, w, 'family');
    const famIrr = tab(fam.wb, SHEETS.fundIrr).map((r) => r.join(' ')).join(' ');
    assert.ok(famIrr.includes(famNote), 'the family workbook keeps the full note');
    for (const c of store.get().review!.clients) {
      const key = `client:${c.id}`;
      const { wb, bytes: file } = await made(store, w, key);
      assert.ok(names(wb).includes(SHEETS.fundIrr), `${c.label}: the Fund IRR sheet is written`);
      const zip = unzip(file);
      const text = [...zip.files.keys()].map((p) => partText(zip, p)).join('\n');
      for (const o of store.get().review!.clients) if (o.id !== c.id) assert.ok(!text.includes(o.label), `${c.label}: names ${o.label}`);
      for (const h of store.get().review!.holdings) if (h.clientId !== c.id) {
        for (const f of h.folios) assert.ok(!text.includes(`>${f}<`), `${c.label}: folio ${f}`);
        assert.ok(!text.includes(xmlText(h.instrumentName)) || store.get().review!.holdings.some((x) => x.clientId === c.id && x.instrumentName === h.instrumentName), `${c.label}: holding ${h.instrumentName}`);
      }
      const fi = tab(wb, SHEETS.fundIrr);
      const notes = fi.map((r) => r[col(fi, 'Label')]).filter((x): x is string => typeof x === 'string' && x.startsWith('Clients of the base file with no fund rows'));
      assert.deepEqual(notes, without.includes(c.label) ? [`Clients of the base file with no fund rows in the transactions file: ${c.label}; the two files are joined on the exact client name.`] : [], `${c.label}: the note names only its own client`);
    }
  });

  test('fix 1 (financial F1, F5; D46): the pair flag is headed "Both ticked, at or above the threshold"; at a scope the screen\'s scope sentence is printed, at the family not', async () => {
    const { store, w } = ready();
    assert.equal(OH.inMatrix, 'Both ticked, at or above the threshold');
    const fam = tab((await made(store, w, 'family')).wb, SHEETS.overlap);
    assert.ok(!fam.some((r) => r[col(fam, OH.note)] === OVERLAP_SCOPE_NOTE));
    const key = [...scopeKeys(store.get())].find((k) => k.startsWith('client:'))!;
    const ov = tab((await made(store, w, key)).wb, SHEETS.overlap);
    assert.deepEqual(ov.filter((r) => r[col(ov, OH.note)] === OVERLAP_SCOPE_NOTE).map((r) => r[col(ov, OH.fundA)]), [`Scope: ${scopeOfKey(store, key).basis.label}`]);
  });

  // W-126, D48 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the proof family. Three
  // synthetic clients (Sample Client A and B of SYNTHETIC_BOOK, and a marker client "Sample Client ZQC") and two synthetic advisers
  // ("Centricity", "Other Distributor"); ZQC holds the Flexi Cap fund that client A also holds (another folio, another amount) and a
  // marker fund; the transactions file irr-matched is loaded. At each of the five scopes: the Portfolio Overview against the screen's
  // view cell by cell (checkScopedOverview), no formula in it, its total reconciled; the D24 scan of EVERY zip part (no client,
  // adviser, folio, holding name or amount of a holding outside the scope). Negative control: the family file holds every marker.
  test('W-126 D48: the Portfolio Overview at every client and adviser scope of a family with a transactions file equals the screen\'s view; nothing outside the scope in any part', async () => {
    const zq: BookRow[] = [
      { ...SYNTHETIC_BOOK[1]!, client: 'Sample Client ZQC', folio: 'ZQF-3001', dist: 'Other Distributor', mv: 1234567.89, invested: 1100000.11 },
      { ...SYNTHETIC_BOOK[2]!, client: 'Sample Client ZQC', folio: 'ZQF-3002', name: 'ZQ Marker Liquid Fund - Regular Plan - Growth', cat: 'Liquid Fund', dist: 'Other Distributor', mv: 2345678.91, invested: 2300000.17 },
    ];
    const w = nodeWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'syn-zq.xlsx', bytes: bookBytes(loadSheetJS(), [...SYNTHETIC_BOOK, ...zq]) });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'irr-picked', fileName: 'irr-matched.xlsx', bytes: irrFixtures().find((x) => x.id === 'irr-matched')!.bytes });
    store.dispatch({ type: 'irr-accept' });
    acknowledgeAllCatalogue(store);
    const s0 = store.get();
    assert.ok(s0.irr.returns, 'the transactions file is in use');
    assert.ok(s0.lookthrough.result, 'the look-through is there');
    const review = s0.review!;
    assert.deepEqual(review.clients.map((c) => c.label).sort(), ['Sample Client A', 'Sample Client B', 'Sample Client ZQC']);
    assert.deepEqual(review.distributors.map((d) => d.label).sort(), ['Centricity', 'Other Distributor']);
    const shared = review.holdings.filter((h) => h.instrumentName === SYNTHETIC_BOOK[1]!.name);
    assert.deepEqual(shared.map((h) => h.clientLabel).sort(), ['Sample Client A', 'Sample Client ZQC'], 'one fund held by two clients');
    const unit = review.displayUnit;
    const textOf = (file: Uint8Array): string => { const z = unzip(file); return [...z.files.keys()].map((p) => partText(z, p)).join('\n'); };
    // the negative control: the family's file holds every client, adviser, folio and holding name
    const famText = textOf((await made(store, w, 'family')).bytes);
    for (const x of [...review.clients.map((c) => c.label), ...review.distributors.map((d) => `>${d.label}<`), ...review.holdings.flatMap((h) => [...h.folios, xmlText(h.instrumentName)])]) assert.ok(famText.includes(x), `family: ${x}`);
    let cells = 0;
    let scanned = 0;
    let advisers = 0;
    let d50Line = 0;
    const keys = [...scopeKeys(store.get())].filter((k) => k !== 'family');
    assert.equal(keys.length, 5, 'three clients and two advisers');
    for (const key of keys) {
      const { wb, bytes: file } = await made(store, w, key);
      const s = store.get();
      assert.ok(names(wb).includes(SHEETS.overview), `${key}: the Portfolio Overview is kept`);
      cells += checkScopedOverview(wb, s, key);
      if (deckScopeOf({ review: s.review!, returns: s.irr.vm, lookthrough: s.lookthrough.result, scopeKey: key }).kind === 'advisor') {
        advisers++;
        // W-126 fix 1, D50: the reason follows whether the returns have a view for this adviser scope
        const view = s.irr.vm!.scopes.some((x) => x.key === key);
        assert.deepEqual(readMe(wb, 'Sheet left out').filter((x) => String(x).startsWith(`${SHEETS.fundIrr}:`)), [`${SHEETS.fundIrr}: ${view ? LEFT_OUT_FAMILY_LINE : LEFT_OUT_FAMILY_DRAWN}.`], `${key}: Fund IRR reason`);
        if (view) d50Line++;
      }
      // D24: every zip part's text
      const scope = s.lookthrough.result!.scopes.find((x) => x.basis.key === key)!.basis.scope;
      const inScope = review.holdings.filter((h) => holdingInScope(h, scope));
      const outScope = review.holdings.filter((h) => !inScope.includes(h));
      const text = textOf(file);
      const inNames = new Set(inScope.map((h) => h.instrumentName));
      for (const h of outScope) {
        for (const f of h.folios) { assert.ok(!text.includes(f), `${key}: folio ${f}`); scanned++; }
        if (!inNames.has(h.instrumentName)) { assert.ok(!text.includes(xmlText(h.instrumentName)), `${key}: holding ${h.instrumentName}`); scanned++; }
      }
      const inClients = new Set(inScope.map((h) => h.clientLabel));
      for (const c of review.clients) if (!inClients.has(c.label)) { assert.ok(!text.includes(c.label), `${key}: client ${c.label}`); scanned++; }
      const inDist = new Set(inScope.map((h) => h.distributorLabel));
      for (const d of review.distributors) if (!inDist.has(d.label)) { assert.ok(!text.includes(`>${d.label}<`), `${key}: adviser ${d.label}`); scanned++; }
      // no number cell anywhere holds the market value or invested amount of a holding outside the scope (display unit and Crore)
      const inAmounts = inScope.flatMap((h) => [h.cmv, h.invested].flatMap((v) => (v.kind === 'value' ? [v.v] : [])));
      const outAmounts = outScope.flatMap((h) => [h.cmv, h.invested].flatMap((v) => (v.kind === 'value' ? [v.v] : []))).filter((v) => !inAmounts.some((x) => Math.abs(x - v) < 1e-12));
      assert.ok(outAmounts.length > 0);
      const bad = [...outAmounts, ...outAmounts.map((v) => fromCrore(v, unit))];
      // W-211: the PMS and AIF sheet's "Minimum ticket (Rs Cr)" column is the regulator's minimum (0.5 or 1 Crore), not a holding's amount
      const ticketCol = (rows: Rows): number => { const h = rows.find((r) => r[0] === 'Header'); return h ? h.indexOf('Minimum ticket (Rs Cr)') : -1; };
      for (const sh of wb.sheets) { const rows = sheetTable(sh) as Rows; const tc = sh.name === SHEETS.cioAlternates ? ticketCol(rows) : -1; for (const r of rows) r.forEach((v, i) => { if (typeof v !== 'number' || (i === tc && r[0] === 'Row')) return; assert.ok(!bad.some((x) => Math.abs(x - v) < 1e-12), `${key}: ${sh.name} holds ${v}, an amount outside the scope`); scanned++; }); }
    }
    assert.ok(cells >= 5 && scanned > 0);
    assert.equal(advisers, 2);
    assert.ok(d50Line >= 1, 'at least one adviser scope with a returns view (D50: the "holds a line" reason)');
    console.log(`W-126 proof: ${cells} Portfolio Overview figure cells compared; ${scanned} scan checks over ${keys.length} scopes; ${d50Line} of ${advisers} adviser scopes with a returns view`);
  });

  // W-126 fix 1, D50 (the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): a transactions file
  // with no distributor column gives no adviser view and no unassigned line, so at an adviser scope the Fund IRR sheet is left out
  // with the existing reason "drawn for the whole family; ...", never "it holds a line drawn for the whole family; ..."
  test('W-126 fix 1 D50: at an adviser scope with a transactions file that has no distributor column, the Fund IRR reason is the plain one', async () => {
    const w = nodeWiring();
    const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
    store.dispatch({ type: 'file-picked', fileName: 'syn.xlsx', bytes: bookBytes(loadSheetJS(), SYNTHETIC_BOOK) });
    store.dispatch({ type: 'accept' });
    store.dispatch({ type: 'as-on', day: AS_ON_30_SEP_2026 });
    store.dispatch({ type: 'irr-picked', fileName: 'irr-by-content.xlsx', bytes: irrFixtures().find((x) => x.id === 'irr-by-content')!.bytes });
    store.dispatch({ type: 'irr-accept' });
    acknowledgeAllCatalogue(store);
    const s0 = store.get();
    assert.ok(s0.irr.returns && s0.irr.vm, 'the transactions file is in use');
    const advisers = [...scopeKeys(s0)].filter((k) => deckScopeOf({ review: s0.review!, returns: s0.irr.vm, lookthrough: s0.lookthrough.result, scopeKey: k }).kind === 'advisor');
    assert.ok(advisers.length >= 1);
    for (const key of advisers) {
      assert.ok(!store.get().irr.vm!.scopes.some((x) => x.key === key), `${key}: no returns view for the adviser`);
      const { wb } = await made(store, w, key);
      assert.deepEqual(readMe(wb, 'Sheet left out').filter((x) => String(x).startsWith(`${SHEETS.fundIrr}:`)), ['Fund IRR: drawn for the whole family; make the workbook at family scope for it.'], key);
      assert.ok(!names(wb).includes(SHEETS.fundIrr));
      checkScopedOverview(wb, store.get(), key); // the D51 sentence, the scoped sheet
    }
  });
});
