// covers: E-132 DA-05 AC-20
// C-20a, Portfolio Quants reduced: the view-model (views/quants-vm.ts) through the REAL store (base file, MF Monitors,
// look-through), at the family, client and adviser scopes. What it shows is the Moderator's decisions D131 (Set 47), D134
// (Set 50) and D135 (Set 51), under the owner's delegation of 10 Dec 2026 (he can overturn them), with the binding
// amendments of ticket check 24 (C-20a 1 to 9) and check 25 (W-149 amendment 5: W7 now gives ONE date; the two-date
// sentence is tested on the 30 Sep pair). Every figure below was worked by hand first (the comment above each book);
// invented names only (a reference-data name only through TF). The reasons read from deck-reasons.ts are asserted
// against the CONSTANT, never its words (that file is being reworded).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { baseWith } from '../../helpers/full-review.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import * as TF from '../../helpers/two-families.ts';
import * as MM from '../../fixtures/make-monitors.ts';
import * as MB from '../../fixtures/make-books.ts';
import { createStore } from '../../../app/src/ui/store.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { inMfBook } from '../../../app/src/engine/aggregate/amc.ts';
import { buildQuantsVM, cellText, negativeHoldingsSentence, P1_REASON, P1_SCREEN_LINE, pctText, TILE_LABEL, CATEGORY_NOT_KNOWN, DASH_NO_VALUE_SENTENCE, DASH_VALUED_SENTENCE, DASH_SENTENCE, PART_SENTENCE, RISK_SENTENCE, R_NO_RETURN, TABLE_COLS, type QuantsVM } from '../../../app/src/views/quants-vm.ts';
import { RETURNS_NOT_COMPUTED, scopeHoldingsOf } from '../../../app/src/views/observations-vm.ts';
import { R_LT_NONE, R_LT_SCOPE } from '../../../app/src/views/deck-picker-vm.ts';
import { R_BOOK_TOTAL, R_NO_MF } from '../../../app/src/exports/pptx/deck-reasons.ts';
import { ROUNDING_SENTENCE } from '../../../app/src/views/amc.ts';
import { scopeOptions } from '../../../app/src/views/scope-options.ts';
import { buildPerformanceVM, WEIGHTED_TITLE } from '../../../app/src/views/performance.ts';
import { WEIGHTED_RETURN_LABEL } from '../../../app/src/engine/returns/portfolio-returns.ts';
import { isMutualFundHolding } from '../../../app/src/engine/classify/mutual-fund.ts';
import type { Holding } from '../../../app/src/model/holding.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import type { ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';

const C1 = 'Vela Client One', C2 = 'Vela Client Two', ADV = 'Vela Adviser North', ADV2 = 'Vela Adviser South';
type Opt = Record<string, unknown>;
const row = (name: string, asset: string, mv: number, o: Opt = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const AF = 'Alpha Flexi Cap Fund-Reg(G)', AFD = 'Alpha Flexi Cap Fund(G)-Direct Plan', BFD = 'Beta Flexi Cap Fund(G)-Direct Plan';
const ALR = 'Alpha Liquid Fund-Reg(G)', ALD = 'Alpha Liquid Fund(G)-Direct Plan';
const KF = 'Kappa Flexi Cap Fund-Reg(G)', LF = 'Lambda Flexi Cap Fund-Reg(G)', MUF = 'Mu Flexi Cap Fund-Reg(G)';
const af = (n: string, mv: number, o: Opt = {}) => row(n, 'Equity', mv, { amc: 'Vela South Mutual Fund', folio: 'M' + mv, cat: 'Flexi Cap Fund', ...o });
const liq = (n: string, mv: number, o: Opt = {}) => row(n, 'Debt', mv, { amc: 'Vela South Mutual Fund', folio: 'L' + mv, cat: 'Liquid Fund', ...o });
const inv = (n: string, cat: string, asset = 'Equity', mv = 6e6, o: Opt = {}) => row(n, asset, mv, { amc: 'Orion Invented Mutual Fund', folio: 'F' + n.length, cat, ...o });
const kap = (n: string, mv: number, o: Opt = {}) => row(n, 'Equity', mv, { amc: `${n.split(' ')[0]} Mutual Fund`, folio: 'K' + mv, cat: 'Flexi Cap Fund', ...o });

type Mon = 'all' | 'none' | 'kappa' | { reg: string; dir: string };
const EQ_ROW = (name: string, r1: unknown, r3: unknown, r5: unknown): unknown[] => [name, 500, 1, 1, 1, r1, 1, r3, r5, null, 9, 60, 25, 10, 5, 1.1, '2016-01-01'];
function monitorsOf(m: Mon): Array<{ kind: string; fileName: string; bytes: Uint8Array }> {
  if (m === 'none') return [];
  if (m === 'all') return TF.MONITORS();
  if (m === 'kappa') {
    /* book A's own Regular monitor: Kappa 1Y 5, 3Y 10, 5Y 12; Lambda 1Y 3, 3Y 4, no 5Y; Mu no return at all */
    const r = MM.regularMonitor();
    const sh = r.sheets['Flexi Cap Fund']!;
    const at = sh.findIndex((x) => Array.isArray(x) && x[0] === 'BenchMark');
    sh.splice(at, 0, EQ_ROW(KF, 5, 10, 12), EQ_ROW(LF, 3, 4, '-'), EQ_ROW(MUF, '-', '-', '-'));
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

type Book = { rows?: readonly unknown[]; bytes?: Uint8Array; irr?: Uint8Array; cells?: Record<number, Record<string, string | number | null>> };
async function load(book: Book, mon: Mon = 'all') {
  const { w } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'quants.xlsx', bytes: book.bytes ?? baseWith(book.rows as never, book.cells ?? {}) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  if (book.irr) { store.dispatch({ type: 'irr-picked', fileName: 'ext-irr.xlsx', bytes: book.irr }); store.dispatch({ type: 'irr-accept' }); }
  for (const m of monitorsOf(mon)) store.dispatch({ type: 'monitor-picked', kind: m.kind as never, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  const st = store.get();
  const review = st.review!;
  const lt = st.lookthrough.result as ReviewLookthrough | null;
  const options = scopeOptions(lt, st.irr.vm, review.clients);
  const vm = (key: string): QuantsVM => buildQuantsVM({ performance: st.performance, holdings: review.holdings, lookthrough: lt, scopeKey: key, scopeLabel: options.find((o) => o.key === key)?.label ?? '?' });
  const byLabel = (label: string): QuantsVM => vm(options.find((o) => o.label === label)!.key);
  return { st, review, lt, options, vm, byLabel };
}

/** What the screen prints, line by line (tiles, table, sentences, reasons), for the hand-worked comparison. */
function printed(v: QuantsVM): string[] {
  if (!v.present) return [`ABSENT ${v.reason}.`];
  return [
    ...v.tiles.map((t) => `${t.label}: ${cellText(t.display)}`),
    v.cols.join(' | '),
    ...v.rows.map((r) => [r.name, ...r.cells.map(cellText)].join(' | ')),
    ...v.sentences.map((s) => `${s.id} ${s.text}`),
    ...v.reasons.map((s) => `R ${s}`),
  ];
}
const S = (v: QuantsVM, id: string): string | undefined => (v.present ? v.sentences.find((s) => s.id === id)?.text : undefined);
const cap = (s: string): string => `${s.charAt(0).toUpperCase()}${s.slice(1)}`;
const DUMP = process.env.C20A_DUMP === '1';
const dump = (name: string, v: QuantsVM): void => { if (DUMP) console.log(`--- ${name}\n${printed(v).join('\n')}`); };

const FAM = {
  /* Book A (ticket test 1): Kappa 5 Cr (client One, adviser North), Lambda 3 Cr (client Two, adviser South), Mu 2 Cr
     (client One, adviser North), all Flexi Cap Fund; Regular monitor 2 Nov 2026 (month-end label 31 Oct 2026). */
  A: [kap(KF, 5e7), kap(LF, 3e7, { client: C2, dist: ADV2 }), kap(MUF, 2e7)],
  W5: [liq(ALD, 6e6), liq(ALR, 4e6, { client: C2 })],
  W7: [af(AF, 1e7), af(AFD, 3e7, { client: C2 }), row(BFD, 'Equity', 1e7, { amc: 'Vela West Mutual Fund', folio: 'M5', cat: 'Flexi Cap Fund' })],
  PAIR: [liq(ALD, 6e6), liq(ALR, 4e6, { client: C2 })],
  /* Z1: a Liquid fund of value 0 (with a 1Y) beside a Flexi Cap fund of 1 Cr */
  Z1: [liq(ALR, 0), af(AF, 1e7)],
  /* F06 / three equal categories: Alpha Liquid 0.6 Cr (1Y 6.90) and two invented funds of 0.6 Cr with no return */
  F06: [liq(ALR, 6e6), inv('Orion Invented Balanced Fund-Reg(G)', 'Balanced Advantage Fund', 'Hybrid'), inv('Orion Invented Ultra Short Fund-Reg(G)', 'Ultra Short Duration Fund', 'Debt')],
  /* G: an equity fund with no category label (the Equity bucket comes first, so the engine lists it first), then Alpha
     Liquid 1 Cr (1Y 6.90 only) */
  G: [inv('Orion Invented Midcap Fund-Reg(G)', '', 'Equity', 1e7), liq(ALR, 1e7)],
  F01: [inv('Orion Invented Large Cap Fund-Reg(G)', 'Large Cap Fund'), inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt')],
  F02: [row('Alpha', 'Equity', 2e7, { product: 'PMS', amc: 'Alpha Advisors', folio: 'P1', cat: 'Multi Cap' })],
};

describe('C-20a: the view-model, book by book (hand-worked first)', () => {
  test('book A (ticket test 1): family 3Y (5 x 10 + 3 x 4) / 8 = 7.75 p, 1Y (25 + 9) / 8 = 4.25 p, 5Y 12.00 p; S2 80/80/50; S3 "1 of the 3 funds has"', async () => {
    const L = await load({ rows: FAM.A }, 'kappa');
    const fam = L.vm('family');
    dump('A family', fam);
    for (const o of L.options) dump(`A ${o.label}`, L.vm(o.key));
    assert.ok(fam.present);
    assert.deepEqual(printed(fam), [
      'Funds: 3', '3Y weighted average return of current holdings: 7.75%*', '5Y weighted average return of current holdings: 12.00%*',
      TABLE_COLS.join(' | '),
      'Flexi Cap Fund | 3 | 100.00 | 4.25* | 7.75* | 12.00*',
      'Total | 3 | 100.00 | 4.25* | 7.75* | 12.00*',
      'S1 Returns as on 31 Oct 2026, weighted by market value over the funds that have each return.',
      'S2 Share of the mutual fund book with a return: 1Y 80.00%, 3Y 80.00%, 5Y 50.00%.',
      'S3 1 of the 3 funds has no 1Y, 3Y or 5Y return in the return data used, so it is left out of the weighted returns.',
      `S4 ${RISK_SENTENCE}`, `S6 ${PART_SENTENCE}`, 'S7 Family.',
      'R Flexi Cap Fund, 1Y: 80.00% of value covered.', 'R Flexi Cap Fund, 3Y: 80.00% of value covered.', 'R Flexi Cap Fund, 5Y: 50.00% of value covered.',
      'R Total, 1Y: 80.00% of value covered.', 'R Total, 3Y: 80.00% of value covered.', 'R Total, 5Y: 50.00% of value covered.',
    ]);
    /* client One = adviser North: Kappa 5 + Mu 2: 1Y, 3Y, 5Y are Kappa's at 5 / 7 = 71.43% */
    for (const label of [`Client: ${C1}`, `Adviser: ${ADV}`]) {
      const v = L.byLabel(label);
      assert.ok(v.present, label);
      assert.deepEqual(v.tiles.map((t) => cellText(t.display)), ['2', '10.00%*', '12.00%*'], label);
      assert.equal(S(v, 'S2'), 'Share of the mutual fund book with a return: 1Y 71.43%, 3Y 71.43%, 5Y 71.43%.');
      assert.equal(S(v, 'S3'), '1 of the 2 funds has no 1Y, 3Y or 5Y return in the return data used, so it is left out of the weighted returns.');
      assert.equal(S(v, 'S7'), `${label}.`);
    }
    /* client Two = adviser South: Lambda alone, 1Y 3.00, 3Y 4.00, no 5Y: the 5Y tile is not drawn (D135 (5)) */
    for (const label of [`Client: ${C2}`, `Adviser: ${ADV2}`]) {
      const v = L.byLabel(label);
      assert.ok(v.present, label);
      assert.deepEqual(v.tiles.map((t) => `${t.id}=${cellText(t.display)}`), ['funds=1', 'r3y=4.00%'], label);
      assert.deepEqual(v.rows.map((r) => r.cells.map(cellText).join(' ')), ['1 100.00 3.00 4.00 —', '1 100.00 3.00 4.00 —']);
      assert.equal(S(v, 'S2'), 'Share of the mutual fund book with a return: 1Y 100.00%, 3Y 100.00%; no fund has a 5Y return.');
      assert.equal(S(v, 'S5'), DASH_SENTENCE);
      assert.equal(S(v, 'S3'), undefined);
      assert.equal(S(v, 'S6'), undefined);
    }
  });

  test('W7 after W-108c and W-149 (check 25 W-149 amendment 5): Funds 3, 6.12% and 7.14%, ONE date; no S2, S3, S5, S6', async () => {
    const L = await load({ rows: FAM.W7 });
    const v = L.vm('family');
    dump('W7 family', v);
    assert.ok(v.present);
    assert.deepEqual(v.tiles.map((t) => cellText(t.display)), ['3', '6.12%', '7.14%']);
    assert.deepEqual(v.rows.map((r) => [r.name, ...r.cells.map(cellText)].join(' | ')), ['Flexi Cap Fund | 3 | 100.00 | 4.08 | 6.12 | 7.14', 'Total | 3 | 100.00 | 4.08 | 6.12 | 7.14']);
    assert.deepEqual(v.sentences.map((s) => s.id), ['S1', 'S4', 'S7']);
    assert.equal(S(v, 'S1'), 'Returns as on 31 Oct 2026, weighted by market value over the funds that have each return.');
    assert.deepEqual(v.reasons, []);
  });

  test('the 30 Sep pair: the two-date sentence (D135 (3), amendment 5); 1Y (0.6 x 6.80 + 0.4 x 6.90) / 1 = 6.84; no 3Y or 5Y tile', async () => {
    const L = await load({ rows: FAM.PAIR }, { reg: '2026-Nov-02', dir: '30-Sep-2026' });
    const v = L.vm('family');
    dump('PAIR family', v);
    assert.ok(v.present);
    assert.deepEqual(v.tiles.map((t) => t.id), ['funds']);
    assert.equal(S(v, 'S1'), 'Returns from the Regular-plan data as on 31 Oct 2026 and from the Direct-plan data as on 30 Sep 2026, weighted by market value over the funds that have each return.');
    assert.deepEqual(v.rows.map((r) => [r.name, ...r.cells.map(cellText)].join(' | ')), ['Liquid Fund | 2 | 100.00 | 6.84 | — | —', 'Total | 2 | 100.00 | 6.84 | — | —']);
    assert.equal(S(v, 'S2'), 'Share of the mutual fund book with a return: 1Y 100.00%; no fund has a 3Y or 5Y return.');
    assert.equal(S(v, 'S5'), DASH_SENTENCE);
    /* each client holds one plan only: one date each */
    assert.equal(S(L.byLabel(`Client: ${C1}`), 'S1'), 'Returns as on 30 Sep 2026, weighted by market value over the funds that have each return.');
    assert.equal(S(L.byLabel(`Client: ${C2}`), 'S1'), 'Returns as on 31 Oct 2026, weighted by market value over the funds that have each return.');
  });

  test('W5 (Direct plan with no Direct record): the family counts it in S3 and its 1Y is 6.90 p at 40%; S1 takes no date from it; client One is absent (P5)', async () => {
    const L = await load({ rows: FAM.W5 });
    const fam = L.vm('family');
    dump('W5 family', fam);
    assert.ok(fam.present);
    assert.deepEqual(fam.rows.map((r) => r.cells.map(cellText).join(' ')), ['2 100.00 6.90* — —', '2 100.00 6.90* — —']);
    assert.equal(S(fam, 'S1'), 'Returns as on 31 Oct 2026, weighted by market value over the funds that have each return.');
    assert.equal(S(fam, 'S2'), 'Share of the mutual fund book with a return: 1Y 40.00%; no fund has a 3Y or 5Y return.');
    assert.equal(S(fam, 'S3'), '1 of the 2 funds has no 1Y, 3Y or 5Y return in the return data used, so it is left out of the weighted returns.');
    assert.equal(S(fam, 'S5'), DASH_SENTENCE);
    assert.equal(S(fam, 'S6'), PART_SENTENCE);
    const one = L.byLabel(`Client: ${C1}`);
    assert.deepEqual(one, { present: false, scopeKey: one.scopeKey, scopeLabel: `Client: ${C1}`, reason: R_NO_RETURN });
  });

  test('Z1 (amendment 6): a Liquid row of value 0 prints 0.00 and dashes with "A dash also marks ...", never the S5 sentence', async () => {
    const L = await load({ rows: FAM.Z1 });
    const v = L.vm('family');
    dump('Z1 family', v);
    assert.ok(v.present);
    assert.deepEqual(v.rows.map((r) => [r.name, ...r.cells.map(cellText)].join(' | ')), ['Flexi Cap Fund | 1 | 100.00 | 4.40 | 6.60 | 7.70', 'Liquid Fund | 1 | 0.00 | — | — | —', 'Total | 2 | 100.00 | 4.40 | 6.60 | 7.70']);
    assert.equal(S(v, 'S5-no-value'), DASH_NO_VALUE_SENTENCE);
    assert.equal(S(v, 'S5'), undefined);
    assert.equal(S(v, 'S2'), undefined, 'the zero-value fund has its 1Y, the others have every return: 100% each');
    assert.equal(S(v, 'S6'), undefined);
  });

  test('F06 (three equal categories, amendments 7 and 9): 33.33 x 3 = 99.99 against 100.00: the rounding sentence; S2 "1Y 33.33%; no fund has a 3Y or 5Y return."', async () => {
    const L = await load({ rows: FAM.F06 });
    const v = L.vm('family');
    dump('F06 family', v);
    assert.ok(v.present);
    assert.deepEqual(v.rows.map((r) => r.cells[1] && cellText(r.cells[1])), ['33.33', '33.33', '33.33', '100.00']);
    assert.equal(S(v, 'rounding'), ROUNDING_SENTENCE);
    assert.equal(S(v, 'S2'), 'Share of the mutual fund book with a return: 1Y 33.33%; no fund has a 3Y or 5Y return.');
    assert.equal(S(v, 'S3'), '2 of the 3 funds have no 1Y, 3Y or 5Y return in the return data used, so they are left out of the weighted returns.');
    assert.deepEqual(v.tiles.map((t) => t.id), ['funds'], 'F06: no 3Y or 5Y figure, so no such tile (D135 (5))');
  });

  test('G (amendment 8): "Category not known" is moved last, with its reason line', async () => {
    const L = await load({ rows: FAM.G });
    const v = L.vm('family');
    dump('G family', v);
    assert.ok(v.present);
    assert.equal(v.quants.rows[0]!.category, CATEGORY_NOT_KNOWN, 'the engine keeps first-seen order');
    assert.deepEqual(v.rows.map((r) => [r.name, ...r.cells.map(cellText)].join(' | ')), ['Liquid Fund | 1 | 50.00 | 6.90 | — | —', `${CATEGORY_NOT_KNOWN} | 1 | 50.00 | — | — | —`, 'Total | 2 | 100.00 | 6.90* | — | —']);
    assert.ok(v.reasons.includes(`${CATEGORY_NOT_KNOWN}, Orion Invented Midcap Fund-Reg(G): no category label on the fund's holdings.`), v.reasons.join('\n'));
  });
});

describe('W-172: the five corrections of D164 (3) before the slide', () => {
  test('(a) returns with no readable date: the date line is the reason section 5\'s table title gives, never no date', async () => {
    const L = await load({ rows: FAM.PAIR }, { reg: 'Nov 2026 X', dir: '31-Oct-2026' });
    const v = L.vm('family');
    dump('undated family', v);
    assert.ok(v.present);
    const title = buildPerformanceVM(L.st.performance, 'regular').buckets.find((b) => b.key === 'Debt MF')!.title;
    const reason = title.slice('Debt MF, Regular plans, '.length);
    assert.ok(!reason.startsWith('as on'), title);
    assert.equal(reason, 'the file\'s date could not be read: Nov 2026 X');
    assert.equal(S(v, 'S1'), `Returns as on 31 Oct 2026 and with no readable date (${reason}), weighted by market value over the funds that have each return.`);
    assert.equal(S(L.byLabel(`Client: ${C2}`), 'S1'), `Returns with no readable date (${reason}), weighted by market value over the funds that have each return.`);
  });
  test('(b) the date line takes no date from a fund of value 0: the Direct fund of 0 (30 Sep) beside the Regular fund (31 Oct)', async () => {
    const L = await load({ rows: [liq(ALD, 0), liq(ALR, 4e6, { client: C2 })] }, { reg: '2026-Nov-02', dir: '30-Sep-2026' });
    const v = L.vm('family');
    dump('B family', v);
    assert.ok(v.present);
    assert.equal(S(v, 'S1'), 'Returns as on 31 Oct 2026, weighted by market value over the funds that have each return.');
  });
  test('(c) D202: a holding of negative value gets its sentence, word for word (F09: Beta Liquid at -0.1 Cr); singular and plural', async () => {
    const L = await load({ rows: [liq(ALR, 6e6), row('Beta Liquid Fund-Reg(G)', 'Debt', -1e6, { amc: 'Vela West Mutual Fund', folio: 'L2', cat: 'Liquid Fund', invested: 1e5 })] });
    const v = L.vm('family');
    dump('F09 family', v);
    assert.ok(v.present);
    assert.equal(v.tiles[0]!.display.text, '1');
    assert.equal(S(v, 'negative'), '1 mutual fund holding has a negative market value, so it is not counted or weighted here.');
    assert.equal(negativeHoldingsSentence(2), '2 mutual fund holdings have a negative market value, so they are not counted or weighted here.');
    assert.equal(S((await load({ rows: FAM.W7 })).vm('family'), 'negative'), undefined);
  });
  test('D203: the same fund held at + and -: one holding left out, the fund still counted; a fund of value 0 with a 5Y return: "with a market value"', async () => {
    const both = (await load({ rows: [liq(ALR, 6e6), liq(ALR, -1e6, { client: C2 })] })).vm('family');
    assert.ok(both.present);
    assert.equal(both.tiles[0]!.display.text, '1');
    assert.equal(S(both, 'negative'), '1 mutual fund holding has a negative market value, so it is not counted or weighted here.');
    const zero = (await load({ rows: [af(LF, 4e6), af(KF, 0)] }, 'kappa')).vm('family');
    assert.ok(zero.present);
    assert.equal(S(zero, 'S2'), 'Share of the mutual fund book with a return: 1Y 100.00%, 3Y 100.00%; no fund with a market value has a 5Y return.');
    assert.equal(S(zero, 'S5'), DASH_VALUED_SENTENCE);
  });
  test('(d) P1 keeps the picker\'s words in the view-model; the screen line is another (s5-quants-render.test.ts renders it)', () => {
    assert.equal(P1_REASON, cap(RETURNS_NOT_COMPUTED));
    assert.notEqual(P1_SCREEN_LINE, P1_REASON);
    assert.ok(!/could not be computed|not computed/.test(P1_SCREEN_LINE));
  });
  test('(e) one name: the tiles say section 5\'s weighted table\'s name', () => {
    assert.equal(WEIGHTED_TITLE, `${cap(WEIGHTED_RETURN_LABEL)} (mutual funds)`);
    assert.deepEqual([TILE_LABEL.r3y, TILE_LABEL.r5y], [`3Y ${WEIGHTED_RETURN_LABEL}`, `5Y ${WEIGHTED_RETURN_LABEL}`]);
  });
});

describe('C-20a: the absent reasons P1 to P5 (amendments 1 and 2)', () => {
  test('P1 performance not computed; R_LT_NONE with no look-through (family too); P4 R_LT_SCOPE for a scope with no line', async () => {
    const L = await load({ rows: FAM.W7 });
    const base = { holdings: L.review.holdings, scopeLabel: 'Family' };
    assert.equal((buildQuantsVM({ ...base, performance: null, lookthrough: L.lt, scopeKey: 'family' }) as { reason: string }).reason, cap(RETURNS_NOT_COMPUTED));
    assert.equal((buildQuantsVM({ ...base, performance: L.st.performance, lookthrough: null, scopeKey: 'family' }) as { reason: string }).reason, R_LT_NONE);
    assert.equal((buildQuantsVM({ ...base, performance: L.st.performance, lookthrough: L.lt, scopeKey: 'client:no-such-client' }) as { reason: string }).reason, R_LT_SCOPE);
  });
  test('P2 (no mutual fund: a PMS-only book), P5 (funds with no return: F01)', async () => {
    const p2 = (await load({ rows: FAM.F02 })).vm('family');
    assert.equal(!p2.present && p2.reason, cap(R_NO_MF));
    const p5 = (await load({ rows: FAM.F01 })).vm('family');
    assert.equal(!p5.present && p5.reason, R_NO_RETURN);
  });
  test('P3 (FOR THE MODERATOR: not reachable from a base file at this base, which excludes a holding with no market value, base-file.ts no-market-value): the branch on an included holding whose value is missing', async () => {
    const L = await load({ rows: FAM.W7, cells: { 0: { 'Market Value (₹)': 'NA' } } });
    const h = L.review.holdings.find((x) => x.instrumentName === AF)!;
    assert.equal(h.cmv.kind, 'missing', 'the base file\'s market value is read as missing');
    assert.equal(h.inclusion.status, 'excluded', 'and the holding is excluded at ingest, so no scope holds it');
    assert.ok(L.vm('family').present, 'the store\'s book without that holding is present');
    /* the branch itself: the same review with that holding included and its value missing (a constructed input) */
    const ok = (await load({ rows: FAM.W7 }));
    const hs: Holding[] = ok.review.holdings.map((x) => (x.instrumentName === AF ? { ...x, cmv: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'not given in the base file' } } as Holding : x));
    const v = buildQuantsVM({ performance: ok.st.performance, holdings: hs, lookthrough: ok.lt, scopeKey: 'family', scopeLabel: 'Family' });
    assert.equal(!v.present && v.reason, cap(R_BOOK_TOTAL));
  });
});

/* Test 2 (every sentence true, none where untrue) and test 3 (PERMANENT: the two tiles' text equals section 5's weighted
   cell text, family and every client; ticket check 24 amendment 9 and W-108c amendment 1: text, never ===). The shares,
   n and N are recomputed in the test from the holdings' market values. */
const host = MB.loadLegacyHost();
const sample = MB.sampleFixtures(host);
const FA = Object.fromEntries(MB.overviewVariants(host.XLSX, sample.book, 'family-a').filter((f: { id: string }) => f.id === 'family-a-fifty' || f.id === 'family-a-all-classes').map((f: { id: string; bytes: Uint8Array }) => [f.id, f.bytes]));
const lc = (n: string, mv: number, o: Opt = {}) => row(n, 'Equity', mv, { amc: 'Vela North Mutual Fund', folio: 'E' + mv, cat: 'Large Cap Fund', ...o });
const LOOP: Array<[string, Book, Mon?]> = [
  ['A', { rows: FAM.A }, 'kappa'], ['W5', { rows: FAM.W5 }], ['W7', { rows: FAM.W7 }], ['PAIR-30Sep', { rows: FAM.PAIR }, { reg: '2026-Nov-02', dir: '30-Sep-2026' }],
  ['PAIR-31Oct', { rows: FAM.PAIR }, { reg: '2026-Nov-02', dir: '31-Oct-2026' }], ['Z1', { rows: FAM.Z1 }], ['F06', { rows: FAM.F06 }], ['G', { rows: FAM.G }],
  ['F01', { rows: FAM.F01 }], ['F02', { rows: FAM.F02 }],
  ['F04', { rows: [lc(TF.MF_NAME, 2.5e7)] }],
  ['F05', { rows: [lc(TF.MF_NAME, 2.5e7), row(TF.MF2_NAME, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund', client: C2, dist: ADV2 }), af(AF, 1e7)] }],
  ['F07', { rows: [lc(TF.MF_NAME, 2.5e7), row(TF.MF2_NAME, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund' })] }, 'none'],
  ['F09', { rows: [liq(ALR, 6e6), row('Beta Liquid Fund-Reg(G)', 'Debt', -1e6, { amc: 'Vela West Mutual Fund', folio: 'L2', cat: 'Liquid Fund', invested: 1e5 })] }],
  ['F12', { rows: [lc(TF.MF_NAME, 1e7, { product: 'SIP' }), row(TF.MF2_NAME, 'Equity', 1e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund', product: 'MF' })] }],
  ['F13', { rows: [...MB.SYNTHETIC_BOOK] }],
  ['F14', { bytes: TF.baseBytes(TF.ZULU), irr: TF.irrBytes(TF.ZULU) }],
  ['N1', { rows: [inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt', 0, { client: 'Orion Client A', folio: 'Z1', invested: 1e5 }), inv('Orion Invented Credit Fund-Reg(G)', 'Credit Risk Fund', 'Debt', -3e6, { client: 'Orion Client B', folio: 'Z2', invested: 1e6 })] }],
  ['W8', { rows: [lc(TF.MF_NAME, 1e7), lc(TF.MF_NAME.replace('-Reg(G)', '(G)-Direct Plan'), 3e7, { client: C2 })] }, 'none'],
  ['family-a-fifty', { bytes: FA['family-a-fifty'] }], ['family-a-all-classes', { bytes: FA['family-a-all-classes'] }],
];

describe('C-20a tests 2 and 3: every printed sentence is true of its book; the tiles equal section 5\'s weighted cells', () => {
  const tally = { scopes: 0, present: 0, absent: new Map<string, number>(), tilesCompared: 0, sentence: new Map<string, number>(), advisers: 0 };
  for (const [id, book, mon] of LOOP) {
    test(`${id}: every scope`, async () => {
      const L = await load(book, mon ?? 'all');
      const perf = L.st.performance!;
      const s5 = buildPerformanceVM(perf, 'regular', { clientLabels: L.review.labels.clients }).weighted;
      for (const o of L.options) {
        const v = L.vm(o.key);
        tally.scopes += 1;
        if (o.key.startsWith('advisor:')) tally.advisers += 1;
        /* test 3: family and clients have a row in section 5's weighted table (same order as perf.weighted) */
        const wi = perf.weighted?.findIndex((w) => w.scope === o.key) ?? -1;
        if (wi >= 0 && s5) {
          const cells = s5.rows[wi]!.cells;
          for (const [m, ci] of [['r3y', 0], ['r5y', 1]] as const) {
            const tile = v.present ? v.tiles.find((t) => t.id === m) : undefined;
            if (tile) { assert.equal(cellText(tile.display), cellText(cells[ci]!), `${id} ${o.label} ${m}`); tally.tilesCompared += 1; }
            else assert.equal(cells[ci]!.text, '—', `${id} ${o.label} ${m}: no tile, so section 5 prints a dash too`);
          }
        }
        if (DUMP) console.log(`LOOP ${id} | ${o.label} | ${v.present ? printed(v).join(' / ') : `ABSENT ${v.reason}`}`);
        if (!v.present) { tally.absent.set(v.reason, (tally.absent.get(v.reason) ?? 0) + 1); continue; }
        tally.present += 1;
        for (const s of v.sentences) tally.sentence.set(s.id, (tally.sentence.get(s.id) ?? 0) + 1);
        /* recomputed from the holdings */
        const scope = L.lt!.scopes.find((s) => s.basis.key === o.key)!;
        const hs = new Map(scopeHoldingsOf(scope, L.review.holdings).map((h) => [h.id, h]));
        const q = v.quants;
        const valueOf = (ids: readonly string[]): number => ids.reduce((t, hid) => { const h = hs.get(hid as never)!; return t + (h.cmv as { v: number }).v; }, 0);
        const book = q.funds.reduce((t, f) => t + valueOf(f.holdingIds), 0);
        const shareText = (t: '1Y' | '3Y' | '5Y'): string | null => {
          const with_ = q.funds.filter((f) => f.r[t].kind === 'value');
          return with_.length === 0 ? null : pctText({ kind: 'value', v: (valueOf(with_.flatMap((f) => f.holdingIds)) / book) * 100, unit: 'pct', prov: { sources: [], method: 'test' } });
        };
        const sh = (['1Y', '3Y', '5Y'] as const).map((t) => [t, shareText(t)] as const);
        const zv = q.funds.some((f) => !(f.valueCr.kind === 'value' && f.valueCr.v > 0) && (['1Y', '3Y', '5Y'] as const).some((t) => f.r[t].kind === 'value'));
        const allFull = sh.every(([, x]) => x === '100.00%');
        const s2 = allFull ? undefined : `Share of the mutual fund book with a return: ${sh.filter(([, x]) => x !== null).map(([t, x]) => `${t} ${x}`).join(', ')}${sh.some(([, x]) => x === null) ? `; no fund ${zv ? 'with a market value ' : ''}has ${(() => { const ts = sh.filter(([, x]) => x === null).map(([t]) => t); return ts.length === 1 ? `a ${ts[0]} return` : `a ${ts.slice(0, -1).join(', ')} or ${ts[ts.length - 1]} return`; })()}` : ''}.`;
        assert.equal(S(v, 'S2'), s2, `${id} ${o.label} S2`);
        const N = new Set(q.funds.map((f) => f.key)).size;
        const n = q.funds.filter((f) => (['1Y', '3Y', '5Y'] as const).every((t) => f.r[t].kind === 'missing')).length;
        assert.equal(v.tiles[0]!.display.text, String(N));
        assert.equal(S(v, 'S3') !== undefined, n > 0 && n < N, `${id} ${o.label} S3`);
        if (n > 0 && n < N) assert.ok(S(v, 'S3')!.startsWith(`${n} of the ${N} funds ${n === 1 ? 'has' : 'have'} `));
        const cells = v.rows.flatMap((r) => r.cells.slice(2));
        assert.equal(S(v, 'S5') !== undefined, cells.some((c) => c.text === '—' && c.footnoteStatus === STATUS.NOT_AVAILABLE), `${id} ${o.label} S5`);
        assert.equal(S(v, 'S5-no-value') !== undefined, cells.some((c) => c.text === '—' && c.footnoteStatus === STATUS.NOT_APPLICABLE), `${id} ${o.label} S5b`);
        assert.equal(S(v, 'S6') !== undefined, [...cells, ...v.tiles.map((t) => t.display)].some((c) => c.marker === 'p'), `${id} ${o.label} S6`);
        const cats = v.rows.filter((r) => r.kind === 'category').map((r) => Math.round(Number(r.cells[1]!.text) * 100));
        const tot = Math.round(Number(v.rows[v.rows.length - 1]!.cells[1]!.text) * 100);
        assert.equal(S(v, 'rounding') !== undefined, cats.reduce((a, b) => a + b, 0) !== tot, `${id} ${o.label} rounding`);
        /* S1: every date it names is the as-on date of a fund of positive value with a return, and every such fund's date is named (D164 (3)(b)) */
        const s1 = S(v, 'S1');
        const dates = new Set(q.funds.filter((f) => f.valueCr.kind === 'value' && f.valueCr.v > 0 && (['1Y', '3Y', '5Y'] as const).some((t) => f.r[t].kind === 'value')).map((f) => f.asOn.kind === 'value' ? f.asOn.v : -1));
        assert.ok(s1 !== undefined, `${id} ${o.label} S1`);
        const named = [...s1!.matchAll(/as on (\d{1,2} [A-Z][a-z]{2} \d{4})/g)].map((x) => x[1]);
        assert.equal(named.length, dates.size, `${id} ${o.label} S1 dates`);
        assert.ok(S(v, 'S4') === RISK_SENTENCE && S(v, 'S7') === `${o.label}.`);
        /* D202, D203: the sentence where, and only where, the scope has a mutual fund holding of negative value */
        const neg = [...hs.values()].filter((h) => h.inclusion.status === 'included' && isMutualFundHolding(h) && h.cmv.kind === 'value' && h.cmv.v < 0).length;
        assert.equal(S(v, 'negative'), neg === 0 ? undefined : negativeHoldingsSentence(neg), `${id} ${o.label} D202`);
        assert.equal(v.tiles.some((t) => t.id === 'r3y'), q.total.metrics.r3y.kind === 'value');
        assert.equal(v.tiles.some((t) => t.id === 'r5y'), q.total.metrics.r5y.kind === 'value');
        /* D131 (1): no score, rank, risk ratio, rolling return or overlap anywhere in what prints */
        assert.ok(!/sharpe|sortino|beta|alpha\b|rank|score|rolling|overlap/i.test([...v.cols, ...v.tiles.map((t) => t.label)].join(' ')));
        /* the funds of the book are the inMfBook holdings of the scope */
        assert.deepEqual(q.funds.flatMap((f) => f.holdingIds).sort(), [...hs.values()].filter((h) => h.inclusion.status === 'included' && inMfBook(h)).map((h) => h.id).sort());
      }
    });
  }
  test('the loop is not vacuous', () => {
    if (DUMP) console.log(JSON.stringify({ ...tally, absent: [...tally.absent], sentence: [...tally.sentence] }));
    assert.ok(tally.scopes >= 60 && tally.present >= 25 && tally.advisers >= 15, JSON.stringify({ ...tally, absent: [...tally.absent] }));
    assert.ok(tally.tilesCompared >= 20, `tiles compared ${tally.tilesCompared}`);
    for (const id of ['S1', 'S2', 'S3', 'negative', 'rounding', 'S4', 'S5', 'S5-no-value', 'S6', 'S7']) assert.ok((tally.sentence.get(id) ?? 0) > 0, `${id} printed somewhere`);
    for (const r of [cap(R_NO_MF), R_NO_RETURN]) assert.ok((tally.absent.get(r) ?? 0) > 0, `${r} reached`);
  });
});
