// covers: E-132 DA-05 AC-20
// C-20b (ticket C-20a/C-20b tests 5 and 6; W-172): the Portfolio quants slide, C-20:current. The slide prints section 5's
// Portfolio quants block from the SAME view-model (views/quants-vm.ts), cell for cell, at family, client and adviser scope;
// its pages (many categories with long names: no row cut, the Total once, on the last page); the picker's reasons P1 to P5;
// C-20:proposed not built; the engine-text scan over C-20 in every state. What it shows: D131, D134, D135, D164, D202, the
// Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them). Invented names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import * as TF from '../../helpers/two-families.ts';
import * as MM from '../../fixtures/make-monitors.ts';
import { createStore, deckInputsOf } from '../../../app/src/ui/store.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { slideInventory, type Slide } from '../../helpers/slide-inventory.ts';
import { scanDeck } from '../../helpers/deck-engine-text-scan.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { REPO } from '../../helpers/sheetjs.ts';
import path from 'node:path';
import { buildScreenDeck } from '../../../app/src/exports/pptx/screen-deck.ts';
import { deckPlanOf, deckQuantsVM, R_LT_SCOPE } from '../../../app/src/views/deck-picker-vm.ts';
import { isBuilt } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { buildQuantsVM, cellText, DASH_SENTENCE, P1_REASON, P_SENTENCE, R_NO_RETURN, TABLE_COLS, type QuantsVM } from '../../../app/src/views/quants-vm.ts';
import { R_BOOK_TOTAL, R_NO_MF } from '../../../app/src/exports/pptx/deck-reasons.ts';
import { C20_LABEL, C20_LAYOUT, C20_NAMES, C20_TITLE, renderC20 } from '../../../app/src/exports/pptx/components/C-20-portfolio-quants.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { KPI } from '../../../app/src/exports/pptx/blocks.ts';
import { assertContentArea, assertLint, deckOf, lib } from './sheet-deck.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import type { CellDisplay } from '../../../app/src/views/format.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { DeckInputs } from '../../../app/src/views/deck-picker-vm.ts';

const C1 = 'Vela Client One', C2 = 'Vela Client Two', ADV = 'Vela Adviser North', ADV2 = 'Vela Adviser South';
type Opt = Record<string, unknown>;
const row = (name: string, asset: string, mv: number, o: Opt = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const KF = 'Kappa Flexi Cap Fund-Reg(G)', LF = 'Lambda Flexi Cap Fund-Reg(G)', MUF = 'Mu Flexi Cap Fund-Reg(G)';
const ALR = 'Alpha Liquid Fund-Reg(G)', ALD = 'Alpha Liquid Fund(G)-Direct Plan';
const kap = (n: string, mv: number, o: Opt = {}) => row(n, 'Equity', mv, { amc: `${n.split(' ')[0]} Mutual Fund`, folio: 'K' + mv, cat: 'Flexi Cap Fund', ...o });
const liq = (n: string, mv: number, o: Opt = {}) => row(n, 'Debt', mv, { amc: 'Vela South Mutual Fund', folio: 'L' + mv, cat: 'Liquid Fund', ...o });
const inv = (n: string, cat: string, asset = 'Equity', mv = 6e6, o: Opt = {}) => row(n, asset, mv, { amc: 'Orion Invented Mutual Fund', folio: 'F' + n.length, cat, ...o });

/* book A (ticket test 1): Kappa 5 Cr (client One, adviser North; 1Y 5, 3Y 10, 5Y 12), Lambda 3 Cr (client Two, adviser South;
   1Y 3, 3Y 4, no 5Y), Mu 2 Cr (client One; no return). Family 3Y (5 x 10 + 3 x 4) / 8 = 7.75 p. */
const A = [kap(KF, 5e7), kap(LF, 3e7, { client: C2, dist: ADV2 }), kap(MUF, 2e7)];
const EQ_ROW = (name: string, r1: unknown, r3: unknown, r5: unknown): unknown[] => [name, 500, 1, 1, 1, r1, 1, r3, r5, null, 9, 60, 25, 10, 5, 1.1, '2016-01-01'];
type Mon = 'all' | 'none' | 'kappa' | { reg: string; dir: string };
function monitorsOf(m: Mon): Array<{ kind: string; fileName: string; bytes: Uint8Array }> {
  if (m === 'none') return [];
  if (m === 'all') return TF.MONITORS();
  if (m === 'kappa') {
    const r = MM.regularMonitor();
    const sh = r.sheets['Flexi Cap Fund']!;
    sh.splice(sh.findIndex((x) => Array.isArray(x) && x[0] === 'BenchMark'), 0, EQ_ROW(KF, 5, 10, 12), EQ_ROW(LF, 3, 4, '-'), EQ_ROW(MUF, '-', '-', '-'));
    return [{ kind: 'mf-regular', fileName: 'reg.xlsx', bytes: TF.xlsxOf(r.names, r.sheets, true) }, { kind: 'mf-direct', fileName: 'dir.xlsx', bytes: TF.xlsxOf(MM.directMonitor().names, MM.directMonitor().sheets, true) }];
  }
  const r = MM.regularMonitor('X');
  for (const n of r.names) for (const x of r.sheets[n]!) if (Array.isArray(x) && x[0] === 'As on X') x[0] = 'As on ' + m.reg;
  const d = MM.directMonitor(m.dir);
  d.names.push('Liquid');
  d.sheets.Liquid = [['Home'], ['As on ' + m.dir], [null, 'Corpus', 'Risk Return', 'MCAP Allocation', 'Expense Ratio'], ['Absolute', 'CAGR'],
    ['Scheme Name', new Date(Date.UTC(2026, 8, 29, 18, 29, 50)), 'Latest NAV(Rs)', '1 Month', '1 Year', 'SINCE INCEPTION', 'YTM (%)', 'Average Maturity Years', 'Modified Duration Years', 'Ratio', 'Inception Date', 'in Rs.(Cr)'],
    [ALD, null, 1250, 0.56, 6.8, 7.15, 6.9, 0.12, 0.11, 0.1, '2013-01-01', 4000]];
  return [{ kind: 'mf-regular', fileName: 'reg.xlsx', bytes: TF.xlsxOf(r.names, r.sheets, true) }, { kind: 'mf-direct', fileName: 'dir.xlsx', bytes: TF.xlsxOf(d.names, d.sheets, true) }];
}

async function load(rows: readonly unknown[], mon: Mon = 'all') {
  const { w } = TF.familyWiring();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: TF.screenerPort().port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'quants.xlsx', bytes: baseWith(rows as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  for (const m of monitorsOf(mon)) store.dispatch({ type: 'monitor-picked', kind: m.kind as never, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  return store;
}
type Store = Awaited<ReturnType<typeof load>>;
/** The scope keys of the store's scope picker, by label. */
function keyOf(store: Store, label: string): string {
  const inputs = deckInputsOf(store.get())!;
  for (const s of inputs.lookthrough!.scopes) {
    const plan = deckPlanOf({ ...inputs, scopeKey: s.basis.key });
    if (plan.scope.label === label) return s.basis.key;
  }
  throw new Error(`no scope ${label}`);
}
/** The deck of the C-20 slide alone at a scope, as the screen builds it. */
async function quantsDeck(store: Store, scopeKey: string) {
  store.dispatch({ type: 'scope-picked', key: scopeKey });
  acknowledgeAllCatalogue(store);
  const inputs = deckInputsOf(store.get())!;
  const plan = deckPlanOf(inputs);
  const vm = deckQuantsVM(inputs, plan.scope);
  const out = await buildScreenDeck({ ...inputs, irrReturns: null }, { scope: 'picked', ids: ['C-20:current'] }, { logo: null, now: () => '2026-12-17T00:00:00.000Z' }, lib);
  assert.equal(out.kind, 'deck');
  const bytes = (out as { bytes: Uint8Array }).bytes;
  const inv = await slideInventory(bytes, lib.JSZip as never);
  return { bytes, inv, vm, plan, slides: inv.slides.filter((s) => s.shapes.some((x) => x.name.startsWith('C-20 '))) };
}

const shape = (s: Slide, name: string) => s.shapes.find((x) => x.name === name);
const tableText = (s: Slide): string[][] => s.tables.find((t) => t.name === C20_NAMES.table)!.rows.map((r) => r.cells.map((c) => c.text));
/** The block's text as the view-model gives it: tiles, the table (header once), the sentences. */
function vmText(v: Extract<QuantsVM, { present: true }>) {
  return {
    tiles: v.tiles.map((t) => [t.label, cellText(t.display)]),
    table: [[...v.cols], ...v.rows.map((r) => [r.name, ...r.cells.map(cellText)])],
    sentences: v.sentences.map((s) => s.text),
  };
}
/** The slide's text, read back from the file: tiles, the table rows of every page (header once), the footnotes and notes. */
function slideText(slides: readonly Slide[], v: Extract<QuantsVM, { present: true }>) {
  const first = slides[0]!;
  const tiles = v.tiles.map((t) => [shape(first, `${C20_NAMES.kpi(t.id)} label`)!.text, shape(first, `${C20_NAMES.kpi(t.id)} value`)!.text]);
  const pages = slides.map(tableText);
  pages.forEach((p) => assert.deepEqual(p[0], [...TABLE_COLS], 'the header on every page'));
  const said = slides.flatMap((s) => [shape(s, 'chrome footnote')!.text, s.notes]).join(' ');
  return { tiles, table: [pages[0]![0]!, ...pages.flatMap((p) => p.slice(1))], said };
}
const FILE = path.join(REPO, 'app', 'src', 'ui', 'sections', 's5-quants.tsx');

describe('C-20b test 5: the slide equals the view-model and the screen, cell for cell', () => {
  test('book A at family, client and adviser scope (hand-worked: family 3Y 7.75 p; client One 3Y 10.00 p at 5 / 7; client Two 3Y 4.00, no 5Y tile)', async () => {
    const store = await load(A, 'kappa');
    const QuantsBlock = (await loadTsx(FILE))['QuantsBlock'] as (p: { vm: QuantsVM }) => unknown;
    const want: Record<string, { tiles: string[]; total: string }> = {
      Family: { tiles: ['3', '7.75%p', '12.00%p'], total: 'Total | 3 | 100.00 | 4.25p | 7.75p | 12.00p' },
      [`Client: ${C1}`]: { tiles: ['2', '10.00%p', '12.00%p'], total: 'Total | 2 | 100.00 | 5.00p | 10.00p | 12.00p' },
      [`Adviser: ${ADV}`]: { tiles: ['2', '10.00%p', '12.00%p'], total: 'Total | 2 | 100.00 | 5.00p | 10.00p | 12.00p' },
      [`Client: ${C2}`]: { tiles: ['1', '4.00%'], total: 'Total | 1 | 100.00 | 3.00 | 4.00 | —' },
      [`Adviser: ${ADV2}`]: { tiles: ['1', '4.00%'], total: 'Total | 1 | 100.00 | 3.00 | 4.00 | —' },
    };
    const lines: string[] = [];
    for (const [label, w] of Object.entries(want)) {
      const d = await quantsDeck(store, label === 'Family' ? 'family' : keyOf(store, label));
      const v = d.vm;
      assert.ok(v.present, label);
      assert.equal(d.plan.scope.label, label);
      assert.equal(d.slides.length, 1, label);
      const s = d.slides[0]!;
      assert.equal(shape(s, 'chrome title')!.text.toLowerCase(), C20_TITLE.toLowerCase());
      assert.equal(shape(s, C20_NAMES.sectionLabel)!.text, C20_LABEL);
      const fromVm = vmText(v);
      const fromSlide = slideText(d.slides, v);
      assert.deepEqual(fromSlide.tiles, fromVm.tiles, label);
      assert.deepEqual(fromSlide.table, fromVm.table, label);
      assert.deepEqual(v.tiles.map((t) => cellText(t.display)), w.tiles, label);
      assert.equal(fromSlide.table[fromSlide.table.length - 1]!.join(' | '), w.total, label);
      // every sentence of the block is on the slide (footnote or its notes); no engine reason is (D102)
      for (const x of fromVm.sentences) assert.ok(fromSlide.said.includes(x), `${label}: ${x}`);
      for (const r of v.reasons) assert.ok(!fromSlide.said.includes(r), `${label}: reason on the slide: ${r}`);
      // the screen: the same tiles, cells and sentences, in order (s5-quants.tsx renders this view-model)
      const screen = (render(QuantsBlock({ vm: v })) as { text: string }).text;
      let at = 0;
      for (const x of [...fromSlide.tiles.flat(), ...fromSlide.table.flat().map((c) => (c === '—' ? '— (' : c)), ...fromVm.sentences]) {
        const i = screen.indexOf(x, at);
        assert.ok(i >= 0, `${label}: "${x}" not on screen after ${at}`);
        at = i + x.length;
      }
      if (label === 'Family') {
        // the p sentence is protected on its page; the date sentence too
        assert.ok(shape(s, 'chrome footnote')!.text.includes(P_SENTENCE));
        fs.mkdirSync('C:/Temp/w172', { recursive: true });
        if (process.env.W172_SAVE === '1') fs.writeFileSync('C:/Temp/w172/quants-deck.pptx', d.bytes);
      }
      lines.push(`== ${label} (${d.slides.length} slide)`, ...fromSlide.tiles.map((t) => `tile | ${t.join(' | ')}`), ...fromSlide.table.map((r) => r.join(' | ')), `footnote | ${shape(s, 'chrome footnote')!.text}`, `notes | ${s.notes}`);
    }
    if (process.env.W172_SAVE === '1') fs.writeFileSync('C:/Temp/w172/quants-slide.txt', `${lines.join('\n')}\n`);
  });

  test('40 categories with 116-character names: pages with the header each, no row cut, the Total once on the last page, the mark sentences on their pages', async () => {
    const cell = (text: string, o: Partial<CellDisplay> = {}): CellDisplay => ({ text, marker: null, negative: false, footnoteStatus: null, ...o } as CellDisplay);
    const dash = cell('—', { footnoteStatus: STATUS.NOT_AVAILABLE });
    const p = (t: string) => cell(t, { marker: 'p', footnoteStatus: STATUS.PARTIAL });
    const name = (i: number) => `Orion Invented Category ${String(i).padStart(2, '0')} `.padEnd(116, 'x');
    const rows = Array.from({ length: 40 }, (_x, i) => ({ kind: 'category' as const, name: name(i), cells: [cell('1'), cell('2.50'), i === 3 ? dash : cell('6.10'), i === 35 ? p('7.00') : cell('7.20'), cell('8.30')] }));
    const vm: QuantsVM = {
      present: true, scopeKey: 'family', scopeLabel: 'Family', cols: TABLE_COLS,
      tiles: [{ id: 'funds', label: 'Funds', display: cell('40') }],
      rows: [...rows, { kind: 'total', name: 'Total', cells: [cell('40'), cell('100.00'), cell('6.10'), p('7.19'), cell('8.30')] }],
      sentences: [{ id: 'S1', text: 'Returns as on 31 Oct 2026, weighted by market value over the funds that have each return.' }, { id: 'S4', text: 'Risk ratios are not shown in this review.' }, { id: 'S5', text: DASH_SENTENCE }, { id: 'S6', text: P_SENTENCE }, { id: 'S7', text: 'Family.' }],
      reasons: [], quants: null as never,
    };
    const { inv, result } = await deckOf((pptx) => renderC20(pptx, vm, { logo: null, measure: cambria, previewMarker: null }));
    assert.ok(result.pages >= 2, `${result.pages} pages`);
    const all = inv.slides.flatMap((s) => tableText(s).slice(1));
    assert.deepEqual(all.map((r) => r[0]), vm.rows.map((r) => r.name), 'every row once, in order; the Total once, last');
    inv.slides.forEach((s, i) => {
      assertContentArea(s);
      assertLint(s);
      const t = tableText(s);
      assert.deepEqual(t[0], [...TABLE_COLS]);
      assert.equal(t.slice(1).some((r) => r[0] === 'Total'), i === inv.slides.length - 1, `slide ${i + 1}: the Total only on the last page`);
      assert.equal(shape(s, C20_NAMES.sectionLabel)!.text, i === 0 ? C20_LABEL : `${C20_LABEL} (continued)`);
      assert.equal(s.shapes.some((x) => x.name.includes(' kpi ')), i === 0, 'the tiles on the first page only');
      assert.equal(s.tables[0]!.y, i === 0 ? C20_LAYOUT.table.y : C20_LAYOUT.table.continuedY);
      const foot = shape(s, 'chrome footnote')!.text;
      const cells = t.slice(1).flat();
      assert.equal(foot.includes(DASH_SENTENCE), cells.includes('—'), `slide ${i + 1}: S5 where a dash prints`);
      assert.equal(foot.includes(P_SENTENCE), cells.some((c) => c.endsWith('p')), `slide ${i + 1}: S6 where a p prints`);
      assert.ok(foot.includes(vm.sentences[0]!.text), 'the date sentence on every page');
    });
  });

  test('a tile label longer than one line (the weighted average return of current holdings) gets the two-line label box, inside the tile', async () => {
    const store = await load(A, 'kappa');
    const d = await quantsDeck(store, 'family');
    const s = d.slides[0]!;
    for (const id of ['r3y', 'r5y']) {
      const tile = shape(s, `${C20_NAMES.kpi(id)} tile`)!, label = shape(s, `${C20_NAMES.kpi(id)} label`)!, value = shape(s, `${C20_NAMES.kpi(id)} value`)!;
      assert.equal(cambria.lines(label.text, 7.5, false, KPI.w - 2 * KPI.pad), 2, label.text);
      assert.ok(label.y >= value.y + value.h - 0.05 && label.y + label.h <= tile.y + tile.h + 0.05, `${id}: the label box under the value, inside the tile`);
    }
    const funds = shape(s, `${C20_NAMES.kpi('funds')} label`)!;
    assert.ok(Math.abs(funds.h - KPI.labelH) < 0.05, 'a one-line label keeps the standard box');
  });
});

describe('C-20b test 6: the picker\'s reasons, the proposed variant, the engine-text scan', () => {
  test('P1 to P5 and present, each the block\'s own reason', async () => {
    const reason = (inp: DeckInputs): string | null => deckPlanOf(inp).manifest.slides.find((s) => s.id === 'C-20:current')!.reason;
    const a = deckInputsOf((await load(A, 'kappa')).get())!;
    assert.equal(reason(a), null, 'present at family scope');
    assert.equal(deckPlanOf(a).manifest.slides.find((s) => s.id === 'C-20:current')!.dataPresent, true);
    assert.equal(reason({ ...a, performance: null }), P1_REASON, 'P1');
    assert.equal(reason(deckInputsOf((await load([row('Alpha', 'Equity', 2e7, { product: 'PMS', amc: 'Alpha Advisors', folio: 'P1', cat: 'Multi Cap' })])).get())!), `${R_NO_MF.charAt(0).toUpperCase()}${R_NO_MF.slice(1)}`, 'P2: no mutual fund (F02)');
    const n1 = deckInputsOf((await load([inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt', 0, { client: 'Orion Client A', folio: 'Z1', invested: 1e5 }), inv('Orion Invented Credit Fund-Reg(G)', 'Credit Risk Fund', 'Debt', -3e6, { client: 'Orion Client B', folio: 'Z2', invested: 1e6 })])).get())!;
    assert.equal(reason(n1), `${R_NO_MF.charAt(0).toUpperCase()}${R_NO_MF.slice(1)}`, 'P2: a book of 0 and a negative fund (N1)');
    const hs: Holding[] = a.review.holdings.map((h) => (h.instrumentName === KF ? { ...h, cmv: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'not given' } } as Holding : h));
    assert.equal(reason({ ...a, review: { ...a.review, holdings: hs } }), `${R_BOOK_TOTAL.charAt(0).toUpperCase()}${R_BOOK_TOTAL.slice(1)}`, 'P3: a holding with no market value');
    assert.equal(deckQuantsVM(a, { key: 'client:no-such-client', label: 'Client' }).present ? null : (deckQuantsVM(a, { key: 'client:no-such-client', label: 'Client' }) as { reason: string }).reason, R_LT_SCOPE, 'P4: a client the look-through has no line for');
    assert.equal(reason(deckInputsOf((await load([inv('Orion Invented Large Cap Fund-Reg(G)', 'Large Cap Fund'), inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt')])).get())!), R_NO_RETURN, 'P5 (F01)');
    // the picker's reason is the screen block's: the same function, the same scope
    const vm = buildQuantsVM({ performance: null, holdings: a.review.holdings, lookthrough: a.lookthrough, scopeKey: 'family', scopeLabel: 'Family' });
    assert.equal(!vm.present && vm.reason, P1_REASON);
  });

  test('C-20:proposed is not built; C-20:current is', () => {
    assert.equal(isBuilt('C-20:current'), true);
    assert.equal(isBuilt('C-20:proposed'), false);
  });

  test('the engine-text scan finds nothing on C-20 in every state: both dates, partial, dashes, S3 singular, D202, no readable date', async () => {
    const books: Array<[string, readonly unknown[], Mon]> = [
      ['A (p, S3 singular, dashes at client Two)', A, 'kappa'],
      ['both dates', [liq(ALD, 6e6), liq(ALR, 4e6, { client: C2 })], { reg: '2026-Nov-02', dir: '30-Sep-2026' }],
      ['D202', [liq(ALR, 6e6), row('Beta Liquid Fund-Reg(G)', 'Debt', -1e6, { amc: 'Vela West Mutual Fund', folio: 'L2', cat: 'Liquid Fund', invested: 1e5 })], 'all'],
      ['no readable date', [liq(ALD, 6e6), liq(ALR, 4e6, { client: C2 })], { reg: 'Nov 2026 X', dir: '31-Oct-2026' }],
    ];
    const seen = new Set<string>();
    for (const [label, rows, mon] of books) {
      const store = await load(rows, mon);
      const keys = deckInputsOf(store.get())!.lookthrough!.scopes.map((s) => s.basis.key);
      for (const key of keys) {
        const plan = deckPlanOf({ ...deckInputsOf(store.get())!, scopeKey: key });
        if (!plan.manifest.slides.find((s) => s.id === 'C-20:current')!.dataPresent) continue;
        const d = await quantsDeck(store, key);
        assert.ok(d.vm.present);
        for (const s of d.vm.sentences) seen.add(s.id);
        const names = store.get().review!.holdings.map((h) => h.instrumentName);
        assert.deepEqual((await scanDeck(d.bytes, names)).hits, [], `${label} ${key}`);
      }
    }
    for (const id of ['S1', 'S2', 'S3', 'negative', 'S4', 'S5', 'S6', 'S7']) assert.ok(seen.has(id), `${id} scanned`);
  });
});
