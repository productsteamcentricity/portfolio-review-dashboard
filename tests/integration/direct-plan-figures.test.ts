// covers: E-132 E-147 KI-054 PERF-06 PERF-07
// W-108c through the REAL store (base file, MF Monitors, rules, composer, deck, workbook): a Direct-plan holding is read
// at its Direct plan's figures, is its own fund, and with no Direct record is not compared at all (CLAUDE.md rule 3:
// never another plan's figure; the owner's item 27 of 7 Dec 2026, "Each holding's own plan"; D128 (3) and D136 (2),
// the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can overturn them). Section 5's weighted
// table (E-147) is the reference and does not change. Invented names; a reference-data scheme name only through
// TF.MF_NAME and its Direct twin, and W8's pair chosen by property (tests/helpers/direct-laggard.ts). Fixture monitors: Alpha Flexi Regular 4.40 / 6.60 / 7.70, Direct 4.00 / 6.00 / 7.00;
// Alpha Liquid Regular 1Y 6.90 against CRISIL Liquid Debt Index 7.00 (the Direct monitor has no Alpha Liquid row unless
// a test adds one at 6.80).
// Note (ticket check TC-24 amendment 4 as rewritten by TC-25): with a Direct table whose date differs from the benchmarks'
// (returnDataDay), a Direct fund is not compared ("dates differ"); for real uploads this leaves a Direct-heavy book's fund
// quality "could not be assessed" when the two files' dates differ. The evidence fingerprint of PERF-06 changes where a
// Direct fund's figures replace the Regular ones (an analyst's edit then shows "evidence changed", by design).

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import * as TF from '../helpers/two-families.ts';
import * as MM from '../fixtures/make-monitors.ts';
import * as MB from '../fixtures/make-books.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { portfolioQuants } from '../../app/src/engine/returns/quants.ts';
import { directTwin } from '../../app/src/engine/match/rekey.ts';
import { behindLine, directLaggard } from '../helpers/direct-laggard.ts';
import { inMfBook } from '../../app/src/engine/aggregate/amc.ts';
import { compositionFor } from '../../app/src/views/observations-vm.ts';
import { displayPct } from '../../app/src/views/format.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { Value } from '../../app/src/model/value.ts';

const C1 = 'Vela Client One', C2 = 'Vela Client Two', ADV = 'Vela Adviser North';
type Opt = Record<string, unknown>;
const row = (name: string, asset: string, mv: number, o: Opt = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const AF = 'Alpha Flexi Cap Fund-Reg(G)', AFD = 'Alpha Flexi Cap Fund(G)-Direct Plan', BFD = 'Beta Flexi Cap Fund(G)-Direct Plan';
const ALR = 'Alpha Liquid Fund-Reg(G)', ALD = 'Alpha Liquid Fund(G)-Direct Plan';
const af = (n: string, mv: number, o: Opt = {}) => row(n, 'Equity', mv, { amc: 'Vela South Mutual Fund', folio: 'M' + mv, cat: 'Flexi Cap Fund', ...o });
const liq = (n: string, mv: number, o: Opt = {}) => row(n, 'Debt', mv, { amc: 'Vela South Mutual Fund', folio: 'L' + mv, cat: 'Liquid Fund', ...o });
const lc = (n: string, mv: number, o: Opt = {}) => row(n, 'Equity', mv, { amc: 'Vela North Mutual Fund', folio: 'E' + mv, cat: 'Large Cap Fund', ...o });
const inv = (n: string, cat: string, asset = 'Equity', mv = 6e6, o: Opt = {}) => row(n, asset, mv, { amc: 'Orion Invented Mutual Fund', folio: 'F' + n.length, cat, ...o });
const DIRB = JSON.parse(readFileSync(new URL('../../data/refdata/MF_PERF_DIRECT.json', import.meta.url), 'utf8'));
const MF = TF.MF_NAME, MF2 = TF.MF2_NAME;
const MFD = directTwin(MF, Object.keys(DIRB.data ?? DIRB))!;
// W8's pair, chosen by property from the committed data (tests/helpers/direct-laggard.ts): TF.MF_NAME in October 2026.
const LAG = directLaggard();

type Mon = 'all' | 'none' | { reg: string; dir: string };
function monitorsOf(m: Mon): Array<{ kind: string; fileName: string; bytes: Uint8Array }> {
  if (m === 'none') return [];
  if (m === 'all') return TF.MONITORS();
  const r = MM.regularMonitor('X') as { names: string[]; sheets: Record<string, unknown[][]> };
  for (const n of r.names) for (const x of r.sheets[n]!) if (Array.isArray(x) && x[0] === 'As on X') x[0] = 'As on ' + m.reg;
  const d = MM.directMonitor(m.dir) as { names: string[]; sheets: Record<string, unknown[][]> };
  d.names.push('Liquid');
  d.sheets.Liquid = [['Home'], ['As on ' + m.dir], [null, 'Corpus', 'Risk Return', 'MCAP Allocation', 'Expense Ratio'], ['Absolute', 'CAGR'],
    ['Scheme Name', new Date(Date.UTC(2026, 8, 29, 18, 29, 50)), 'Latest NAV(Rs)', '1 Month', '1 Year', 'SINCE INCEPTION', 'YTM (%)', 'Average Maturity Years', 'Modified Duration Years', 'Ratio', 'Inception Date', 'in Rs.(Cr)'],
    [ALD, null, 1250, 0.56, 6.8, 7.15, 6.9, 0.12, 0.11, 0.1, '2013-01-01', 4000]];
  return [{ kind: 'mf-regular', fileName: 'reg.xlsx', bytes: TF.xlsxOf(r.names, r.sheets, true) }, { kind: 'mf-direct', fileName: 'dir.xlsx', bytes: TF.xlsxOf(d.names, d.sheets, true) }];
}

async function load(book: { rows?: readonly unknown[]; bytes?: Uint8Array; irr?: Uint8Array }, mon: Mon = 'all') {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'direct-plan.xlsx', bytes: book.bytes ?? baseWith(book.rows as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  if (book.irr) { store.dispatch({ type: 'irr-picked', fileName: 'ext-irr.xlsx', bytes: book.irr }); store.dispatch({ type: 'irr-accept' }); }
  for (const m of monitorsOf(mon)) store.dispatch({ type: 'monitor-picked', kind: m.kind as never, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  const st = store.get();
  const review = st.review!;
  const perf = st.performance!;
  const inc = review.holdings.filter((h: Holding) => h.inclusion.status === 'included');
  const scopes: Array<[string, Holding[]]> = [['family', inc]];
  for (const c of review.clients) scopes.push([`client:${c.id}`, inc.filter((h: Holding) => h.clientId === c.id)]);
  const lt = st.lookthrough as { result: unknown; error?: unknown } | null;
  const ltArg = (lt && 'result' in lt ? lt : { result: null, error: 'no look-through' }) as never;
  const comp = (key: string) => compositionFor(ltArg, key, 'RO', '2026-09-30', { performance: perf, holdings: review.holdings } as never).composition;
  const quants = (hs: Holding[], key: string) => portfolioQuants(hs, perf, { scope: key as never, risk: null, perfCoversMore: true });
  const perf06 = (key: string): Array<{ share: number; text: string }> => comp(key).shown.filter((o) => o.observation.ruleId === 'PERF-06').map((o) => ({ share: o.observation.affectedShare as number, text: o.observation.evidence.map((e) => String(e.value)).join(' ; ') }));
  const files = async (): Promise<{ deck: string[]; book: string }> => {
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    await store.exportFrameDeck({ kind: 'full' });
    await store.exportWorkbook();
    const d = saved.find((s) => s.kind === 'pptx')!;
    const x = saved.find((s) => s.kind === 'xlsx')!;
    const inv = await slideInventory(d.bytes, loadPptxGenJS().JSZip as never);
    const deck = inv.slides.flatMap((s) => [...s.shapes.filter((y) => y.kind !== 'table').map((y) => y.text), ...s.tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text).join(' | ')))]).map((t) => t.replace(/\s+/g, ' '));
    const bt = TF.bookText(x.bytes);
    return { deck, book: bt.cells.map((c) => String(c.v)).join('\n') };
  };
  return { review, perf, scopes, comp, quants, perf06, files };
}

const v = (x: Value<number>) => (x.kind === 'value' ? x.v : NaN);
const near = (a: number, b: number) => Math.abs(a - b) < 1e-9;
const txt = (x: Value<number>) => { const d = displayPct(x); return d.text + (d.marker ?? ''); };
const LAG_ALR = `${ALR} 1Y: 6.90% against CRISIL Liquid Debt Index 7.00%, 0.10 pp behind`;
const OLD_ALD = `${ALD} 1Y: 6.90%`;
// W-115d1b re-pin (the Moderator's decision D150 (M1); ticket item B2): another test of the row is counted, so the lead opens with the count
const NO_COMPARE = 'Fund quality: 1 test could not be assessed: no fund could be compared with its benchmark on any reading.';

const FAM = {
  W1: [af(AFD, 3e7)],
  W3: [af(AF, 1e7), af(AFD, 3e7, { client: C2 })],
  W5: [liq(ALD, 6e6), liq(ALR, 4e6, { client: C2 })],
  W5b: [liq(ALD, 6e6)],
  W7: [af(AF, 1e7), af(AFD, 3e7, { client: C2 }), row(BFD, 'Equity', 1e7, { amc: 'Vela West Mutual Fund', folio: 'M5', cat: 'Flexi Cap Fund' })],
  W8: [lc(LAG.regular, 1e7), lc(LAG.direct, 3e7, { client: C2 })],
  PAIR: [liq(ALD, 6e6), liq(ALR, 4e6, { client: C2 })],
};

describe('W-108c: a Direct-plan holding is read at its Direct figures (store level)', () => {
  test('W1 (only the Direct plan, 3 Cr): one fund at 4.00 / 6.00 / 7.00, equal to E-147 6.00% | 7.00% (was the Regular 6.60 / 7.70)', async () => {
    const L = await load({ rows: FAM.W1 });
    const q = L.quants(L.scopes[0]![1], 'family');
    assert.deepEqual(q.funds.map((f) => [f.name, f.key, v(f.r['1Y']), v(f.r['3Y']), v(f.r['5Y'])]), [[AFD, AFD, 4, 6, 7]]);
    const e = L.perf.weighted!.find((x) => x.scope === 'family')!;
    assert.deepEqual([txt(q.total.metrics.r3y), txt(q.total.metrics.r5y)], [txt(e.byTenor['3y'].figure!.value), txt(e.byTenor['5y'].figure!.value)]);
    assert.deepEqual([txt(q.total.metrics.r3y), txt(q.total.metrics.r5y)], ['6.00%', '7.00%']);
  });

  test('W3 (Regular 1 Cr client One, Direct 3 Cr client Two): family two funds at 6.15%; each client only its own plan', async () => {
    const L = await load({ rows: FAM.W3 });
    const [fam, one, two] = L.scopes.map(([k, hs]) => L.quants(hs, k));
    assert.deepEqual(fam!.funds.map((f) => [f.name, Math.round(v(f.sharePct) * 100) / 100]), [[AF, 25], [AFD, 75]]);
    assert.deepEqual([txt(fam!.total.metrics.r1y), txt(fam!.total.metrics.r3y), txt(fam!.total.metrics.r5y)], ['4.10%', '6.15%', '7.18%']);
    assert.deepEqual(one!.funds.map((f) => f.name), [AF]);
    assert.deepEqual(two!.funds.map((f) => f.name), [AFD]);
    assert.deepEqual([v(two!.total.metrics.r3y), v(two!.total.metrics.r5y)], [6, 7]);
  });

  test('W5b (only the Direct Liquid plan, no Direct record): PERF-06 is not evaluated; no slide says so (CR-0041); no 6.90% under the Direct name', async () => {
    const L = await load({ rows: FAM.W5b });
    for (const [k] of L.scopes) {
      assert.deepEqual(L.perf06(k), [], k);
      assert.equal(L.comp(k).notFired.find((r) => r.ruleId === 'PERF-06')?.kind, 'not-evaluated', k);
    }
    const q = L.quants(L.scopes[0]![1], 'family');
    assert.deepEqual(q.funds.map((f) => [f.name, f.key, f.r['1Y'].kind]), [[ALD, `direct-no-record:${ALR}`, 'missing']]);
    const out = await L.files();
    assert.ok(!out.deck.some((t) => /could not be assessed/.test(t)), 'no line without a figure');
    assert.ok(!out.deck.some((t) => t.includes(`${ALD} lags`) || t.includes(`Evidence: ${OLD_ALD}`)), 'no finding on the Regular figure under the Direct name');
    assert.ok(!out.book.includes(OLD_ALD), 'the workbook\'s Observations sheet has no such row');
  });

  test('W5 (Direct no record 0.6 Cr client One + Regular 0.4 Cr client Two): the family names the Regular fund at 0.40; client Two never hears of the Direct plan', async () => {
    const L = await load({ rows: FAM.W5 });
    const [fam, one, two] = L.scopes;
    assert.deepEqual(L.perf06(fam![0]).map((x) => x.share), [0.4]);
    assert.ok(L.perf06(fam![0])[0]!.text.includes(LAG_ALR));
    assert.deepEqual(L.perf06(one![0]), []);
    assert.equal(L.comp(one![0]).notFired.find((r) => r.ruleId === 'PERF-06')?.kind, 'not-evaluated');
    const t2 = L.perf06(two![0]);
    assert.equal(t2.length, 1);
    assert.ok(t2[0]!.text.includes(LAG_ALR) && !t2[0]!.text.includes(ALD), 'client Two: only the Regular plan');
    assert.deepEqual(L.quants(two![1], two![0]).funds.map((f) => f.name), [ALR]);
    assert.ok(!L.quants(one![1], one![0]).funds.some((f) => f.name === ALR), 'client One: only the Direct plan');
    const q = L.quants(fam![1], 'family');
    assert.deepEqual(q.funds.map((f) => [f.name, Math.round(v(f.sharePct) * 100) / 100]), [[ALD, 60], [ALR, 40]]);
    assert.ok(q.total.metrics.r1y.kind === 'value' && near(q.total.metrics.r1y.v, 6.9) && near(q.total.metrics.r1y.coverage!, 0.4));
    const out = await L.files();
    assert.ok(!out.deck.some((t) => t.includes(OLD_ALD)) && !out.book.includes(OLD_ALD));
  });

  test('W7 (= F08): family 3 funds, 1Y 4.08, 3Y 6.12, 5Y 7.14 at 100% (was 6.60 at 80.00%); client One 6.30 / 7.35', async () => {
    const L = await load({ rows: FAM.W7 });
    const [fam, one] = L.scopes.map(([k, hs]) => L.quants(hs, k));
    assert.equal(fam!.funds.length, 3);
    assert.deepEqual([txt(fam!.total.metrics.r1y), txt(fam!.total.metrics.r3y), txt(fam!.total.metrics.r5y)], ['4.08%', '6.12%', '7.14%']);
    assert.deepEqual([txt(one!.total.metrics.r3y), txt(one!.total.metrics.r5y)], ['6.30%', '7.35%']);
  });

  test('W8 (embedded data only, TC-24 amendment 3): PERF-06 gives the Direct plan at share 0.75 and the Regular at 0.25; client Two names the Direct fund', async () => {
    const L = await load({ rows: FAM.W8 }, 'none');
    const [fam, , two] = L.scopes;
    const f = L.perf06(fam![0]);
    assert.deepEqual(f.map((x) => x.share), [0.75, 0.25]);
    // October 2026 (TF.MF_NAME): "-8.04% against NIFTY 100 - TRI -6.57%, 1.47 pp behind" and "-6.91% ..., 0.34 pp behind"
    assert.ok(f[0]!.text.includes(behindLine(LAG.direct, '1Y', LAG.d['1Y']!, LAG.bench, LAG.b['1Y']!)), f[0]!.text);
    assert.ok(f[1]!.text.includes(behindLine(LAG.regular, '1Y', LAG.r['1Y']!, LAG.bench, LAG.b['1Y']!)), f[1]!.text);
    const t2 = L.perf06(two![0]);
    assert.ok(t2.length === 1 && t2[0]!.text.includes(LAG.direct) && !t2[0]!.text.includes(`${LAG.regular} `));
  });

  test('the October pair (Regular and BENCH 2 Nov, Direct 31 Oct, both 31 Oct by returnDataDay): the Direct fund is compared, 6.80% against 7.00%, 0.20 pp behind', async () => {
    const L = await load({ rows: FAM.PAIR }, { reg: '2026-Nov-02', dir: '31-Oct-2026' });
    const f = L.perf06('family');
    assert.equal(f.length, 1);
    assert.ok(f[0]!.text.includes(`${ALD} 1Y: 6.80% against CRISIL Liquid Debt Index 7.00%, 0.20 pp behind`) && f[0]!.text.includes(LAG_ALR));
    assert.equal(f[0]!.share, 1);
  });

  test('TC-24 amendment 4 as rewritten: Direct 30 Sep against Regular and BENCH 2 Nov: dates differ, the Direct fund is left out', async () => {
    const L = await load({ rows: FAM.PAIR }, { reg: '2026-Nov-02', dir: '30-Sep-2026' });
    const q = L.quants(L.scopes[0]![1], 'family');
    const d = q.funds.find((x) => x.name === ALD)!;
    assert.equal(v(d.r['1Y']), 6.8);
    assert.ok(d.benchmark.name === null && /^dates differ/.test(d.benchmark.why));
    const f = L.perf06('family');
    assert.deepEqual(f.map((x) => x.share), [0.4]);
    assert.ok(f[0]!.text.includes(LAG_ALR) && !f[0]!.text.includes(ALD));
    assert.deepEqual(L.perf06(L.scopes[1]![0]), [], 'client One: its Direct fund is not compared');
  });
});

/* Test 3 (PERMANENT): quants' total 3Y and 5Y equal E-147's (value and coverage within 1e-9, and the printed text), in
   the family and every client, for the Direct-plan families and the 18 fixture families (TC-24 amendments 1 and 2). */
const host = MB.loadLegacyHost();
const sample = MB.sampleFixtures(host);
const FA = Object.fromEntries(MB.overviewVariants(host.XLSX, sample.book, 'family-a').filter((f: { id: string }) => f.id === 'family-a-fifty' || f.id === 'family-a-all-classes').map((f: { id: string; bytes: Uint8Array }) => [f.id, f.bytes]));
const CROSS: Array<[string, { rows?: readonly unknown[]; bytes?: Uint8Array; irr?: Uint8Array }, Mon?]> = [
  ['W1', { rows: FAM.W1 }], ['W3', { rows: FAM.W3 }], ['W5', { rows: FAM.W5 }], ['W5b', { rows: FAM.W5b }], ['W7/F08', { rows: FAM.W7 }], ['W8', { rows: FAM.W8 }, 'none'],
  ['F01', { rows: [inv('Orion Invented Large Cap Fund-Reg(G)', 'Large Cap Fund'), inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt'), inv('Orion Invented Balanced Fund-Reg(G)', 'Balanced Advantage Fund', 'Hybrid')] }],
  ['F02', { rows: [row('Alpha', 'Equity', 2e7, { product: 'PMS', amc: 'Alpha Advisors', folio: 'P1', cat: 'Multi Cap' })] }],
  ['F03', { rows: [row('Orion Invented Bank', 'Equity', 5e6, { product: 'Direct Equity', folio: 'D1', cat: 'Large Cap' })] }],
  ['F04', { rows: [lc(MF, 2.5e7)] }],
  ['F05', { rows: [lc(MF, 2.5e7), row(MF2, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund', client: C2 }), af(AF, 1e7)] }],
  ['F06', { rows: [liq(ALR, 6e6), inv('Orion Invented Balanced Fund-Reg(G)', 'Balanced Advantage Fund', 'Hybrid'), inv('Orion Invented Ultra Short Fund-Reg(G)', 'Ultra Short Duration Fund', 'Debt')] }],
  ['F07', { rows: [lc(MF, 2.5e7), row(MF2, 'Equity', 2e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund' })] }, 'none'],
  ['F09', { rows: [liq(ALR, 6e6), row('Beta Liquid Fund-Reg(G)', 'Debt', -1e6, { amc: 'Vela West Mutual Fund', folio: 'L2', cat: 'Liquid Fund', invested: 1e5 })] }],
  ['F10', { rows: [inv('Orion Invented Long Named Multi Asset Allocation Fund of Funds-Reg(G)', 'Multi Asset Allocation', 'Hybrid', 4e6), lc(MF, 1e7), lc(MF, 5e6, { cat: 'Large Cap', client: C2, folio: 'M1b' })] }],
  ['F11', { rows: [lc(MF, 1e7), row('Orion Invented Pension Plan', 'Debt', 2e6, { product: 'NPS', folio: 'N1', cat: 'Tier I' }), row('Orion Invented Unit Linked Plan', 'Equity', 3e6, { product: 'ULIP', folio: 'U1', cat: 'Equity' })] }],
  ['F12', { rows: [lc(MF, 1e7, { product: 'SIP' }), row(MF2, 'Equity', 1e7, { amc: 'Vela North Mutual Fund', folio: 'M2', cat: 'Flexi Cap Fund', product: 'MF' })] }],
  ['F13', { rows: [...MB.SYNTHETIC_BOOK] }],
  ['F14', { bytes: TF.baseBytes(TF.ZULU), irr: TF.irrBytes(TF.ZULU) }],
  ['N1', { rows: [inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt', 0, { client: 'Orion Client A', folio: 'Z1', invested: 1e5 }), inv('Orion Invented Credit Fund-Reg(G)', 'Credit Risk Fund', 'Debt', -3e6, { client: 'Orion Client B', folio: 'Z2', invested: 1e6 })] }],
  ['N2', { rows: [lc(MF, 1e7, { client: 'Orion Client A', folio: 'Z3' }), inv('Orion Invented Credit Fund-Reg(G)', 'Credit Risk Fund', 'Debt', -2e6, { client: 'Orion Client B', folio: 'Z2', invested: 1e6 }), inv('Orion Invented Gilt Fund-Reg(G)', 'Gilt Fund', 'Debt', 1e6, { client: 'Orion Client B', folio: 'Z4' })] }],
  ['N3', { rows: [inv('Orion Invented Liquid Fund-Reg(G)', 'Liquid Fund', 'Debt', 2e6, { client: 'Orion Client A', folio: 'Z1' }), inv('Orion Invented Credit Fund-Reg(G)', 'Credit Risk Fund', 'Debt', -2e6, { client: 'Orion Client B', folio: 'Z2', invested: 1e6 })] }],
  ['family-a-fifty', { bytes: FA['family-a-fifty'] }], ['family-a-all-classes', { bytes: FA['family-a-all-classes'] }],
];

describe('W-108c test 3: Portfolio Quants\' weighted 3Y and 5Y equal E-147\'s in every scope', () => {
  let compared = 0;
  let directQuoted = 0;
  for (const [id, book, mon] of CROSS) {
    test(`${id}: equal in value, coverage and printed text`, async () => {
      const L = await load(book, mon ?? 'all');
      for (const [key, hs] of L.scopes) {
        const e = L.perf.weighted?.find((x) => x.scope === key) ?? null;
        if (e === null) continue;
        const q = L.quants(hs, key);
        if (q.funds.some((f) => f.holdingIds.some((hid) => { const h = hs.find((x) => x.id === hid); return h !== undefined && inMfBook(h) && h.cmv.kind === 'missing'; }))) {
          // the one exception (amendment 2): quants makes the weights missing, with the reason; E-147 leaves the holding out
          assert.ok(q.total.metrics.r3y.kind === 'missing' && /value of .* is not available/.test(q.total.metrics.r3y.reason));
          continue;
        }
        for (const [t, m] of [['3y', 'r3y'], ['5y', 'r5y']] as const) {
          const ev = e.byTenor[t].figure?.value;
          const qv = q.total.metrics[m];
          if (ev === undefined) { assert.equal(qv.kind, 'missing', `${id} ${key} ${t}`); continue; }
          assert.equal(qv.kind, ev.kind, `${id} ${key} ${t}`);
          if (qv.kind === 'value' && ev.kind === 'value') {
            assert.ok(near(qv.v, ev.v) && near(qv.coverage ?? 1, ev.coverage ?? 1), `${id} ${key} ${t}: ${qv.v}@${qv.coverage} against ${ev.v}@${ev.coverage}`);
            compared += 1;
          }
          assert.equal(txt(qv), txt(ev), `${id} ${key} ${t} text`);
        }
        if (q.funds.some((f) => /Direct Plan/.test(f.name) && f.r['3Y'].kind === 'value')) directQuoted += 1;
      }
    });
  }
  test('the loop is not vacuous: figures compared, and scopes that quote a Direct fund\'s own figure', () => {
    assert.ok(compared >= 30, `compared ${compared}`);
    assert.ok(directQuoted >= 6, `Direct quoted in ${directQuoted} scopes`);
  });
});
