// covers: E-132 E-147 E-23 AC-03 PERF-06 PERF-07 KI-099 KI-513
// W-108b, the book check: the returns reader's mutual fund book (Portfolio Quants, E-132, and the weighted returns,
// E-147) is the SAME holdings as the fund-house book (E-23), holding by holding: the KI-099 product test and no row of
// negative value (inMfBook, engine/aggregate/amc.ts). The Moderator's decision D128 (1) under the owner's delegation of
// 10 Dec 2026 (he can overturn it), which corrects D124 (1); the ticket check TC-22's seven W-108b amendments.
// Through the REAL store (base file, MF Monitor, the rules, the composer, the deck and the workbook). Synthetic invented
// names; a reference-data scheme name only where a match is wanted. Every expected figure is worked out by hand below.
//   B1: Alpha 6 Cr (a fund the monitor compares) + a government security 4 Cr. Book 6 Cr; Alpha is 6 / 6 = 100.00% of it
//       (was 60.00% = 6 / 10 with the security counted as a fund).
//   B2: Alpha 4 Cr + the security 6 Cr: 4 / 4 = 100.00% (was 4 / 10 = 40.00%, below D78's 50.00% floor: no line).
//   B4: Alpha 6 Cr + a "Cash" row of -0.10 Cr: the cash row is not in the book, so the book is 6 Cr and PERF-07 is
//       evaluated (was: the whole book missing, "INVALID SOURCE DATA", on the slide "the mutual-fund book's total is not known").
//   B6: Alpha 6 Cr + "Mutual Fund SIF" 2 Cr + "Mutual Fund (GIFT City)" 2 Cr: both books 10 Cr (amendment 2); Alpha 60.00%.
//   B7: Alpha 5 Cr ("Mutual Funds") + Alpha 1 Cr of a second client written "MF" (one fund row, two holdings) + "ETF Shares"
//       2 Cr. W-165 (the owner's ruling of 16 Dec 2026, D195): "MF" is a mutual fund, so both holdings stay in the row;
//       books 5 + 1 + 2 = 8 Cr; Alpha 6 / 8 = 75.00%, the ETF 2 / 8 = 25.00% (before W-165: books 7 Cr, Alpha 5 / 7).
//   B8: Alpha 6 Cr + a mutual fund row of -0.10 Cr: the row is left out as the fund-house book leaves it out (D128 (1), M2 (b)).
//   MF-only: one fund written "MF", 6 Cr. W-165 (D195) closes amendment 5's known gap: it is the book's one fund, 6 / 6 =
//       100.00%, compared with its benchmark, so fund quality prints the neutral line as in B1 (before: "could not be assessed").

import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { regularMonitor } from '../fixtures/make-monitors.ts';
import * as TF from '../helpers/two-families.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { portfolioQuants } from '../../app/src/engine/returns/quants.ts';
import { amcHouseNames, computeAmc, inMfBook } from '../../app/src/engine/aggregate/amc.ts';
import { footnoteOf } from '../../app/src/engine/returns/portfolio-returns.ts';
import { compositionFor } from '../../app/src/views/observations-vm.ts';
import type { Holding } from '../../app/src/model/holding.ts';

const C1 = 'Vela Client One';
const C2 = 'Vela Client Two';
const ADV = 'Vela Adviser North';
type Opt = Record<string, unknown>;
const row = (name: string, asset: string, mv: number, o: Opt = {}) => bookRow({ name, asset, mv, invested: mv * 0.8, client: C1, dist: ADV, ...o } as never);
const AF = 'Alpha Flexi Cap Fund-Reg(G)';
const af = (mv: number, o: Opt = {}) => row(AF, 'Equity', mv, { amc: 'Vela South Mutual Fund', folio: 'M3', cat: 'Flexi Cap Fund', ...o });
const gsec = (mv: number) => row('Orion Invented GOI 7.10% 2034', 'Debt', mv, { product: 'Government Securities', folio: 'G9', cat: 'Gilt', amc: '' });

const FAMS = {
  B1: [af(6e7), gsec(4e7)],
  B2: [af(4e7), gsec(6e7)],
  B4: [af(6e7), row('Orion Invented Overdraft', 'Debt', -1e6, { product: 'Cash', folio: 'C1', cat: 'Cash', amc: '' })],
  B6: [af(6e7), row('Orion Invented Long Short Fund', 'Equity', 2e7, { product: 'Mutual Fund SIF', folio: 'S1', cat: 'Equity Long-Short Fund', amc: 'Orion Invented Mutual Fund' }),
    row('Orion Invented Global Fund', 'Equity', 2e7, { product: 'Mutual Fund (GIFT City)', folio: 'S2', cat: 'International', amc: 'Orion Invented Mutual Fund' })],
  B7: [af(5e7), af(1e7, { product: 'MF', folio: 'M3b', client: C2 }), row('Orion Invented Nifty ETF', 'Equity', 2e7, { product: 'ETF Shares', folio: 'E1', cat: 'Index Fund / ETF', amc: 'Orion Invented Mutual Fund' })],
  B8: [af(6e7), row('Beta Liquid Fund-Reg(G)', 'Debt', -1e6, { amc: 'Vela West Mutual Fund', folio: 'L2', cat: 'Liquid Fund', invested: 1e5 })],
  MFONLY: [af(6e7, { product: 'MF' })],
} as const;

/** CR-0036: a Flexi Cap fund is read against the Nifty 500 TRI (an index category would set it against its own index), so the
 * synthetic returns file carries that line here, with the figures of its Nifty 50 TRI line. */
const regular500 = (): Uint8Array => {
  const m = regularMonitor();
  const flexi = m.sheets['Flexi Cap Fund'] as unknown[][];
  flexi.push(['NIFTY 500 - TRI', ...flexi.find((x) => x[0] === 'NIFTY 50 - TRI')!.slice(1)]);
  return TF.monitorBytes(m);
};

async function load(book: readonly unknown[]) {
  const { w, saved } = TF.familyWiring();
  const scr = TF.screenerPort();
  const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: 'book-check.xlsx', bytes: baseWith(book as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  for (const m of TF.MONITORS()) store.dispatch({ type: 'monitor-picked', kind: m.kind, fileName: m.fileName, bytes: m.kind === 'mf-regular' ? regular500() : m.bytes });
  acknowledgeAllCatalogue(store);
  const st = store.get();
  const review = st.review!;
  const perf = st.performance!;
  const inc = review.holdings.filter((h: Holding) => h.inclusion.status === 'included');
  const scopes: Array<[string, Holding[]]> = [['family', inc]];
  for (const c of review.clients) scopes.push([`client:${c.id}`, inc.filter((h: Holding) => h.clientId === c.id)]);
  for (const d of new Set(inc.map((h: Holding) => h.distributorId).filter((x) => x !== null))) scopes.push([`advisor:${d}`, inc.filter((h: Holding) => h.distributorId === d)]);
  const lt = st.lookthrough as { result: unknown; error?: unknown } | null;
  const ltArg = (lt && 'result' in lt ? lt : { result: null, error: 'no look-through' }) as never;
  const comp = (key: string) => compositionFor(ltArg, key, 'RO', '2026-09-30', { performance: perf, holdings: review.holdings } as never).composition;
  const quants = (hs: Holding[], key: string) => portfolioQuants(hs, perf, { scope: key as never, risk: null, perfCoversMore: true });
  const fundQualityRow = async (): Promise<string> => {
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    await store.exportFrameDeck({ kind: 'full' });
    const d = saved.find((s: { kind: string }) => s.kind === 'pptx')!;
    const inv = await slideInventory(d.bytes, loadPptxGenJS().JSZip as never);
    const texts = inv.slides.flatMap((s) => s.shapes.filter((x) => x.kind !== 'table').map((x) => x.text.replace(/\s+/g, ' ')));
    const hit = texts.filter((t) => t.startsWith('Fund quality: '));
    assert.equal(hit.length, 1, 'one fund-quality row on the Review Snapshot');
    return hit[0]!;
  };
  return { review, perf, scopes, comp, quants, fundQualityRow };
}

const ids = (xs: readonly string[]) => [...xs].sort().join(',');
const reasonOf = (c: ReturnType<Awaited<ReturnType<typeof load>>['comp']>, rule: string) => c.notFired.find((r) => r.ruleId === rule)?.reason ?? null;
const v = (x: { kind: string; v?: number }) => (x.kind === 'value' ? x.v! : NaN);
const CLAUSE = (pct: string) => `no fund lags its benchmark on two or more readings; funds making up ${pct} of the mutual fund book could be compared with their benchmarks on at least one reading`;

describe('W-108b: the returns reader counts the fund-house book, holding by holding, in every scope', () => {
  for (const [id, book] of Object.entries(FAMS)) {
    test(`${id}: Portfolio Quants' holdings and value equal the fund-house book's in every scope`, async () => {
      const L = await load(book);
      const names = amcHouseNames(L.review.holdings);
      for (const [key, hs] of L.scopes) {
        const q = L.quants(hs, key);
        const amc = computeAmc(hs, key === 'family' ? 20 : null, names);
        const book = hs.filter(inMfBook).map((h) => h.id);
        assert.equal(ids(q.funds.flatMap((f) => f.holdingIds)), ids(book), `${id} ${key}: the same holdings`);
        if (book.length > 0) assert.ok(Math.abs(v(q.total.valueCr) - v(amc.book)) < 1e-9, `${id} ${key}: the same value`);
        else assert.equal(amc.book.kind, 'missing');
      }
    });
  }
});

describe('W-108b: the lines that were wrong (hand-checked)', () => {
  test('B1 (fund 6 Cr + security 4 Cr): the clause reads 100.00% (was 60.00%), beside the fund house at 100.00%; E-147 covers all', async () => {
    const L = await load(FAMS.B1);
    for (const [key] of L.scopes) assert.equal(reasonOf(L.comp(key), 'PERF-06'), `trigger not met; ${CLAUSE('100.00%')}`);
    const q = L.quants(L.scopes[0]![1], 'family');
    assert.deepEqual(q.funds.map((f) => [f.name, v(f.sharePct)]), [[AF, 100]]);
    const fam = L.perf.weighted!.find((x) => x.scope === 'family')!;
    assert.equal(footnoteOf(fam.byTenor['3y']!)!.includes('covers'), false, 'no coverage clause: 6 of 6 Cr covered, nothing excluded (was "3Y covers 60.0% of MF value; 1 holding not matched to a fund excluded")');
    assert.equal(await L.fundQualityRow(), `Fund quality: no finding on the data supplied. No fund lags its benchmark on two or more readings; funds making up 100.00% of the mutual fund book could be compared with their benchmarks on at least one reading. Some tests of this kind are not yet part of this review.`);
  });

  test('B2 (fund 4 Cr + security 6 Cr): 4 / 4 = 100.00% is above D78\'s floor, so the neutral line prints (was 40.00%: no line)', async () => {
    const L = await load(FAMS.B2);
    assert.equal(reasonOf(L.comp('family'), 'PERF-06'), `trigger not met; ${CLAUSE('100.00%')}`);
    assert.equal(await L.fundQualityRow(), `Fund quality: no finding on the data supplied. No fund lags its benchmark on two or more readings; funds making up 100.00% of the mutual fund book could be compared with their benchmarks on at least one reading. Some tests of this kind are not yet part of this review.`);
  });

  test('B4 (a "Cash" row of -0.10 Cr): PERF-07 is evaluated and the clause prints (was "the mutual-fund book\'s total is not known")', async () => {
    const L = await load(FAMS.B4);
    const c = L.comp('family');
    assert.equal(reasonOf(c, 'PERF-07'), 'trigger not met');
    assert.equal(reasonOf(c, 'PERF-06'), `trigger not met; ${CLAUSE('100.00%')}`);
    const row = await L.fundQualityRow();
    assert.ok(!row.includes('total is not known'), row);
    assert.ok(row.includes('funds making up 100.00% of the mutual fund book'), row);
  });

  test('B6 ("Mutual Fund SIF" and "Mutual Fund (GIFT City)" 2 Cr each): funds of the book with no returns; both books 10 Cr; 6 / 10 = 60.00% compared', async () => {
    const L = await load(FAMS.B6);
    const q = L.quants(L.scopes[0]![1], 'family');
    assert.equal(v(q.total.valueCr), 10);
    assert.deepEqual(q.funds.map((f) => Math.round(v(f.sharePct) * 1e9) / 1e9), [60, 20, 20]);
    for (const f of q.funds.slice(1)) {
      assert.equal(f.r['3Y'].kind, 'missing');
      assert.equal(f.benchmark.name, null);
    }
    assert.equal(reasonOf(L.comp('family'), 'PERF-06'), `trigger not met; ${CLAUSE('60.00%')}`);
    const fam = L.perf.weighted!.find((x) => x.scope === 'family')!;
    assert.ok(footnoteOf(fam.byTenor['3y']!)!.includes('3Y covers 60.0% of MF value; 2 holdings not matched to a fund excluded'), 'E-147 reads the same book: 6 of 10 Cr');
  });

  test('B7 (a fund row of a "Mutual Funds" and an "MF" holding, plus "ETF Shares"): W-165, both holdings in the row; 6 / 8 = 75.00%', async () => {
    const L = await load(FAMS.B7);
    const q = L.quants(L.scopes[0]![1], 'family');
    assert.equal(v(q.total.valueCr), 8);
    assert.deepEqual(q.funds.map((f) => [f.holdingIds.length, Math.round(v(f.sharePct) * 1e4) / 1e4]), [[2, 75], [1, 25]]);
    assert.equal(reasonOf(L.comp('family'), 'PERF-06'), `trigger not met; ${CLAUSE('75.00%')}`);
  });

  test('B8 (a mutual fund row of -0.10 Cr): left out as the fund-house book leaves it out (D128 (1)); shares present; PERF-07 evaluated', async () => {
    const L = await load(FAMS.B8);
    const q = L.quants(L.scopes[0]![1], 'family');
    assert.deepEqual(q.funds.map((f) => [f.name, v(f.sharePct)]), [[AF, 100]]);
    assert.equal(reasonOf(L.comp('family'), 'PERF-07'), 'trigger not met');
  });

  test('amendment 5, closed by W-165 (D195): a fund whose product says "MF" is the fund of both books; 6 / 6 = 100.00%; fund quality is assessed', async () => {
    const L = await load(FAMS.MFONLY);
    const q = L.quants(L.scopes[0]![1], 'family');
    assert.deepEqual(q.funds.map((f) => [f.name, v(f.sharePct)]), [[AF, 100]]);
    const c = L.comp('family');
    assert.equal(reasonOf(c, 'PERF-07'), 'trigger not met');
    assert.equal(reasonOf(c, 'PERF-06'), `trigger not met; ${CLAUSE('100.00%')}`);
    assert.equal(await L.fundQualityRow(), `Fund quality: no finding on the data supplied. No fund lags its benchmark on two or more readings; funds making up 100.00% of the mutual fund book could be compared with their benchmarks on at least one reading. Some tests of this kind are not yet part of this review.`);
  });
});
