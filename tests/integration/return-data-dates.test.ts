// covers: E-31 E-147 U-08 KI-083
// W-149: one uploaded return file prints ONE date, and two return tables are compared on it: the month end on or before
// the date the file states and within 7 days of it (app/src/data/performance-sources.ts returnDataDay), otherwise the
// stated day (D142: never a label later than the stated day). Section 5's titles (screen and the C-22 slide, whose section label and footnote are the bucket title),
// "Benchmarks as on ...", the weighted-return notes (E-147), the Performance sheet's As On cells and section 4's date
// (C-16, the Debt Analytics sheet) all read it. The Moderator's decisions D136 (1), D137 (1), (3), (8) and D142 under the
// owner's delegation of 10 Dec 2026 (he can overturn them); PD-57 and PD-58 are the owner's answers on the October label.
// D137 (8): the fund-quality findings' evidence date (PERF-06/07, observations/adapter.ts, from the quants' returns
// date) moves with it on every upload review (2 Nov -> 31 Oct for the October pair), so their fingerprint changes too.
// Synthetic names only.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, mfAsOnOf } from '../../app/src/ui/store.ts';
import { buildPerformanceVM } from '../../app/src/views/performance.ts';
import { performanceSheet } from '../../app/src/exports/xlsx/sheets/performance.ts';
import { portfolioQuants } from '../../app/src/engine/returns/quants.ts';
import { performanceSourcesFrom } from '../../app/src/data/performance-sources.ts';
import { dayToExcelSerial, dayToIso, ymdToDay } from '../../app/src/engine/dates.ts';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { MONITORS, familyWiring, pageLogos, screenerPort, xlsxOf } from '../helpers/two-families.ts';
import { directMonitor, regularMonitor } from '../fixtures/make-monitors.ts';
import { FILE_BLOCK_TEXT } from '../helpers/node-wiring.ts';

type Mon = { kind: 'mf-regular' | 'mf-direct'; fileName: string; bytes: Uint8Array };
const mon = (reg: string, dir: string): Mon[] => [
  { kind: 'mf-regular', fileName: 'reg.xlsx', bytes: xlsxOf(regularMonitor(reg).names, regularMonitor(reg).sheets, true) },
  { kind: 'mf-direct', fileName: 'dir.xlsx', bytes: xlsxOf(directMonitor(dir).names, directMonitor(dir).sheets, true) },
];
const row = (name: string, asset: string, mv: number, cat: string, client = 'Vela Client One') =>
  bookRow({ name, asset, mv, invested: mv * 0.8, client, dist: 'Vela Adviser North', amc: 'Vela South Mutual Fund', folio: 'F' + mv, cat });
const BOOK = [
  row('Alpha Liquid Fund-Reg(G)', 'Debt', 4e6, 'Liquid Fund'),
  row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1e7, 'Flexi Cap Fund'),
  row('Alpha Flexi Cap Fund(G)-Direct Plan', 'Equity', 3e7, 'Flexi Cap Fund', 'Vela Client Two'),
];

function review(monitors: Mon[]) {
  const { w } = familyWiring();
  const logos = pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: screenerPort().port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'w149.xlsx', bytes: baseWith(BOOK) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  for (const m of monitors) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  const st = store.get();
  assert.ok(st.performance, 'a performance result');
  return st;
}

/** Every date the performance view-models, the weighted notes and the sheet print, and section 4's date. */
function datesOf(st: ReturnType<typeof review>) {
  const perf = st.performance!;
  const texts: string[] = [];
  const titles: string[] = [];
  for (const plan of ['regular', 'direct'] as const) for (const deck of [false, true]) {
    const vm = buildPerformanceVM(perf, plan, deck ? { deck: true } : {});
    if (vm.plan !== plan) continue;
    for (const b of vm.buckets) { titles.push(b.title); texts.push(b.title, ...b.notes); }
    texts.push(...vm.notes);
  }
  const reg = buildPerformanceVM(perf, 'regular');
  const wnotes = reg.weighted?.notes ?? [];
  const sh = performanceSheet(perf, {});
  const at = sh.columns.findIndex((c) => c.key === 'asOn');
  const serials = new Set(sh.rows.map((r) => { const c = r[at] as unknown; return typeof c === 'object' && c !== null && 'v' in c ? (c as { v: unknown }).v : c; }).filter((v) => typeof v === 'number'));
  return { titles, texts, wnotes, serials, s4: mfAsOnOf(st.monitors) };
}
const isoOf = (v: { kind: string; v?: number }): string => (v.kind === 'value' ? dayToIso(v.v as never) : 'missing');

describe('W-149: one date for the return data of an upload', () => {
  test('the October pair (Regular states 2 Nov, Direct 31 Oct): every place prints 31 Oct 2026', () => {
    const st = review(MONITORS());
    const d = datesOf(st);
    assert.ok(d.titles.length >= 4);
    for (const t of d.titles) assert.ok(t.endsWith(', as on 31 Oct 2026'), t);
    assert.ok(d.titles.includes('Debt MF, Regular plans, as on 31 Oct 2026'), d.titles.join(' / '));
    assert.ok(d.texts.includes('Benchmarks as on 31 Oct 2026.'));
    assert.ok(d.wnotes.some((n) => n.includes('as on 31 Oct 2026')), d.wnotes.join(' / '));
    for (const t of [...d.texts, ...d.wnotes]) assert.ok(!t.includes('2 Nov 2026'), t);
    assert.deepEqual([...d.serials], [dayToExcelSerial(ymdToDay(2026, 10, 31)!)]);
    assert.equal(dayToExcelSerial(ymdToDay(2026, 10, 31)!), 46326);
    assert.equal(isoOf(d.s4), '2026-10-31');
    // the comparison: the Regular liquid fund is compared with its benchmark (as before: both dates are now 31 Oct)
    const inc = st.review!.holdings.filter((h) => h.inclusion?.status === 'included');
    const q = portfolioQuants(inc, st.performance!, { scope: 'family', risk: null, perfCoversMore: true });
    assert.equal(isoOf(q.sources.returns.asOn), '2026-10-31', 'the date PERF-06/07 carry as evidence (D137 (8))');
    const liquid = q.funds.find((f) => f.name === 'Alpha Liquid Fund-Reg(G)');
    assert.equal(liquid?.benchmark.name, 'CRISIL Liquid Debt Index');
  });

  test('a month that is not the embedded one (Regular states 1 Dec, Direct 30 Nov): 30 Nov 2026 (amendment 2)', () => {
    const d = datesOf(review(mon('2026-Dec-01', '30-Nov-2026')));
    for (const t of d.titles) assert.ok(t.endsWith(', as on 30 Nov 2026'), t);
    assert.ok(d.texts.includes('Benchmarks as on 30 Nov 2026.'));
    assert.ok(d.wnotes.some((n) => n.includes('as on 30 Nov 2026')), d.wnotes.join(' / '));
    for (const t of [...d.texts, ...d.wnotes]) assert.ok(!/1 Dec 2026|31 Oct 2026/.test(t), t);
    assert.deepEqual([...d.serials], [dayToExcelSerial(ymdToDay(2026, 11, 30)!)]);
    assert.equal(isoOf(d.s4), '2026-11-30');
  });

  test('a mid-month file: the stated day in the titles AND in the weighted notes (one fallback, amendment 1)', () => {
    const d = datesOf(review(mon('15-Oct-2026', '15-Oct-2026')));
    for (const t of d.titles) assert.ok(t.endsWith(', as on 15 Oct 2026'), t);
    assert.ok(d.wnotes.some((n) => n.includes('as on 15 Oct 2026')), d.wnotes.join(' / '));
    for (const n of d.wnotes) assert.ok(!n.includes('date not available'), n);
    assert.equal(isoOf(d.s4), '2026-10-15');
  });

  test('"dates differ" still bites: a Direct file of 30 Sep against the Regular file and benchmarks of October', () => {
    const blocks = { MF_PERF: { x: 1 }, MF_PERF_DIRECT: { y: 1 }, BENCH_RET: { z: 1 } } as never;
    const s = performanceSourcesFrom({ blocks, dates: { MF_PERF: 'As on 2026-Nov-02', MF_PERF_DIRECT: '30-Sep-2026', BENCH_RET: 'As on 2026-Nov-02' } }, FILE_BLOCK_TEXT);
    assert.equal(isoOf(s.asOn.MF!), '2026-10-31');
    assert.equal(isoOf(s.asOn.BENCH!), '2026-10-31');
    assert.equal(isoOf(s.asOn.MF_DIRECT!), '2026-09-30');
    assert.notEqual(isoOf(s.asOn.MF_DIRECT!), isoOf(s.asOn.BENCH!), 'different months stay different: quants refuses them as "dates differ"');
    // the October pair: the Direct file (31 Oct) and the benchmarks (2 Nov stated) now share one date
    const oct = performanceSourcesFrom({ blocks, dates: { MF_PERF: 'As on 2026-Nov-02', MF_PERF_DIRECT: '31-Oct-2026', BENCH_RET: 'As on 2026-Nov-02' } }, FILE_BLOCK_TEXT);
    assert.equal(isoOf(oct.asOn.MF_DIRECT!), isoOf(oct.asOn.BENCH!));
  });
});
