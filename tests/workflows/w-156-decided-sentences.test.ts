// covers: E-32 E-84 E-132 E-147
// W-156: the three decided sentences (the Moderator's decisions D163 (4), D179 and D181 under the owner's delegation of 10 Dec
// 2026; he can overturn them; ticket check 29's binding amendments) and the scan's four forms (D163 (5), in
// w-115d1b-scan.test.ts). The words are decided: each is pinned whole. Every case is chosen by data, never by matching words.
// All names and figures invented. Run in Asia/Kolkata and in UTC: the dates print the same.
import { tickEverySlide } from '../helpers/every-slide.ts';
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../app/src/model/holding.ts';
import type { DayNumber, Value } from '../../app/src/model/value.ts';
import type { BenchRecord, PerformanceResult, PerformanceSources, PerfRecord } from '../../app/src/engine/returns/performance.ts';
import { computePerformance } from '../../app/src/engine/returns/performance.ts';
import { coverageFootnote, type FundHoldingInput, type FundReturnSource, weightedFundReturn, footnoteOf } from '../../app/src/engine/returns/portfolio-returns.ts';
import { BENCH_DATES_DIFFER, portfolioQuants } from '../../app/src/engine/returns/quants.ts';
import { parseProductClassRules } from '../../app/src/engine/match/product-class.ts';
import { buildPerformanceVM, DIRECT_HOLDING_MARKER } from '../../app/src/views/performance.ts';
import { couldNotBeAssessed, couldNotBeAssessedCounted, dateGapCause, R_NO_COMPARE, R_NO_EQUITY } from '../../app/src/exports/pptx/deck-reasons.ts';
import { directDateGapOf } from '../../app/src/exports/pptx/screen-deck.ts';
import { STATUS } from '../../app/src/model/status.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { baseWith } from '../helpers/full-review.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import * as TF from '../helpers/two-families.ts';
import * as MM from '../fixtures/make-monitors.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';

const day = (d: number): Value<DayNumber> => ({ kind: 'value', v: d as DayNumber, unit: 'date', prov: { sources: [], method: 't' } });
const OCT31 = 20757; // 31 Oct 2026
const OCT15 = OCT31 - 16;
const RULES = parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES'));
let n = 0;
function h(name: string, cmv: number, client: string, key: string | null): Holding {
  n += 1;
  return {
    id: `v${n}`, instrumentName: name, product: 'Mutual Funds', assetClass: 'Equity', categoryLabel: 'Flexi Cap Fund', inclusion: { status: 'included' },
    clientId: client, clientLabel: null,
    cmv: { kind: 'value', v: cmv, unit: 'cr', prov: { sources: [], method: 't' } },
    instrument: key ? { productClass: 'MF', nameKey: name, vendorKey: key, resolution: { method: 'name-match', confidence: 'exact' } } : null,
  } as unknown as Holding;
}
const rec = (r: Record<string, number | null>): PerfRecord => ({ aum: 100, inception: '2015-01-01', r });
const AF = 'Altair Flexi Cap Fund-Reg(G)', AFD = 'Altair Flexi Cap Fund(G)-Direct Plan';
const BF = 'Borealis Flexi Cap Fund-Reg(G)', BFD = 'Borealis Flexi Cap Fund(G)-Direct Plan';
const CF = 'Cygnus Flexi Cap Fund-Reg(G)', CFD = 'Cygnus Flexi Cap Fund(G)-Direct Plan';
const EF = 'Eridanus Flexi Cap Fund-Reg(G)', EFD = 'Eridanus Flexi Cap Fund(G)-Direct Plan';
const MF: Record<string, PerfRecord> = {
  [AF]: rec({ '1Y': 4.4, '3Y': 6.6, '5Y': 7.7 }), [BF]: rec({ '1Y': 5.5, '3Y': 6.5, '5Y': 7.5 }),
  [CF]: rec({ '1Y': 3, '3Y': 4, '5Y': 5 }), [EF]: rec({ '1Y': 2, '3Y': 3, '5Y': 4 }),
};
// Cygnus Direct has a record but no 1Y, 3Y or 5Y figure (D181 (2)); Eridanus has no Direct record
const MF_DIRECT: Record<string, PerfRecord> = { [AFD]: rec({ '1Y': 4, '3Y': 6, '5Y': 7 }), [BFD]: rec({ '1Y': 5, '3Y': 6, '5Y': 7 }), [CFD]: rec({ '1Y': null, '3Y': null, '5Y': null, '3M': 1 }) };
const BENCH: Record<string, BenchRecord> = { nifty500: { name: 'Nifty 500 - TRI', r: { '1Y': 5, '3Y': 7, '5Y': 8 } } };
const src = (directAsOn: number, benchAsOn: Value<DayNumber> | undefined = day(OCT31)): PerformanceSources => ({
  MF, MF_DIRECT, PMS: null, AIF: null, SIF: null, STOCK: null, BENCH,
  asOn: { MF: day(OCT31), MF_DIRECT: day(directAsOn), ...(benchAsOn ? { BENCH: benchAsOn } : {}) }, rules: RULES,
} as PerformanceSources);
const fundSrc = (s: PerformanceSources): FundReturnSource[] => [{
  source: 'embedded-mf-monitor',
  plans: { regular: { asOn: s.asOn.MF!, funds: s.MF as never }, direct: { asOn: s.asOn.MF_DIRECT!, funds: s.MF_DIRECT as never } },
}];
const perfOf = (H: Holding[], s: PerformanceSources): PerformanceResult => computePerformance(H, s, { fundSources: fundSrc(s) });
const scopeOf = (H: Holding[]) => ({ basis: { key: 'family', holdingIds: H.map((x) => x.id) } }) as never;
const gapOf = (H: Holding[], s: PerformanceSources) => directDateGapOf(scopeOf(H), H, perfOf(H, s));

describe('(a) D163 (4)(a): the counted fallback carries its count; the uncounted fallback (D109) is unchanged', () => {
  const r = (id: string) => ({ kind: 'not-evaluated', ruleId: id, ruleVersion: 1, missing: [{ path: 'perf.x', status: 'missing', reason: 'x' }], reason: 'x' }) as never;
  test('1 test / N tests; the uncounted form as before', () => {
    assert.equal(couldNotBeAssessedCounted('Fund quality', [r('PERF-06')], {}), 'Fund quality: 1 test could not be assessed on the data supplied.');
    assert.equal(couldNotBeAssessedCounted('Concentration', [r('CON-02'), r('CON-04'), r('CON-05')], {}), 'Concentration: 3 tests could not be assessed on the data supplied.');
    assert.equal(couldNotBeAssessed('Fund quality', [r('PERF-06')], {}), 'Fund quality: could not be assessed on the data supplied.');
  });
});

describe('(b) D163 (4)(b), D179 (1), D181 (2): the date gap\'s cause, from data only', () => {
  const noCompare = { kind: 'not-evaluated', ruleId: 'PERF-06', ruleVersion: 1, missing: [{ path: 'perf.byFund.vsBenchmark', status: STATUS.NOT_AVAILABLE, reason: 'perf.byFund.vsBenchmark: no fund has a tenor ...' }], reason: 'x' } as never;
  const other = { kind: 'not-evaluated', ruleId: 'PERF-07', ruleVersion: 1, missing: [{ path: 'perf.x', status: 'missing', reason: 'x' }], reason: 'x' } as never;
  const one = { directAsOn: OCT15 as DayNumber, benchAsOn: OCT31 as DayNumber, funds: 1 };
  const CAUSE1 = ', because the Direct plan\'s figures (as on 15 Oct 2026) are of another date than the benchmarks (as on 31 Oct 2026)';
  const CAUSE2 = ', because the Direct plans\' figures (as on 15 Oct 2026) are of another date than the benchmarks (as on 31 Oct 2026)';
  test('the decided words, singular and plural (D179 (1)), in both forms plainReasons serves', () => {
    assert.equal(dateGapCause(one), CAUSE1);
    assert.equal(dateGapCause({ ...one, funds: 2 }), CAUSE2);
    assert.equal(couldNotBeAssessed('Fund quality', [noCompare], { directDateGap: one }), `Fund quality: could not be assessed: ${R_NO_COMPARE}${CAUSE1}.`);
    assert.equal(couldNotBeAssessedCounted('Fund quality', [noCompare], { directDateGap: { ...one, funds: 2 } }), `Fund quality: 1 test could not be assessed: ${R_NO_COMPARE}${CAUSE2}.`);
    // no context: today's words, byte for byte
    assert.equal(couldNotBeAssessedCounted('Fund quality', [noCompare], {}), `Fund quality: 1 test could not be assessed: ${R_NO_COMPARE}.`);
    // the cause goes only after R_NO_COMPARE: a rule without a plain reason still gives the fallback
    assert.equal(couldNotBeAssessedCounted('Fund quality', [noCompare, other], { directDateGap: one }), 'Fund quality: 2 tests could not be assessed on the data supplied.');
  });
  test('directDateGapOf: set only when every fund is a Direct fund refused for the gap, with a figure, and both dates are values that differ', () => {
    assert.ok(BENCH_DATES_DIFFER.startsWith('dates differ: '));
    assert.deepEqual(gapOf([h(AFD, 3, 'c1', AF)], src(OCT15)), { directAsOn: OCT15, benchAsOn: OCT31, funds: 1 });
    // two Direct funds of one date: the plural (funds, not holdings: two holdings of one fund count once)
    assert.deepEqual(gapOf([h(AFD, 3, 'c1', AF), h(BFD, 2, 'c2', BF)], src(OCT15)), { directAsOn: OCT15, benchAsOn: OCT31, funds: 2 });
    assert.deepEqual(gapOf([h(AFD, 3, 'c1', AF), h(AFD, 1, 'c2', AF)], src(OCT15))?.funds, 1);
    // same dates: compared, no gap
    assert.equal(gapOf([h(AFD, 3, 'c1', AF)], src(OCT31)), null);
    // a compared Regular fund beside it (P4's family): no cause
    assert.equal(gapOf([h(AFD, 3, 'c1', AF), h(BF, 2, 'c2', BF)], src(OCT15)), null);
    // a Direct fund with no Direct record beside it (H6c, H3): the gap does not explain it
    assert.equal(gapOf([h(AFD, 3, 'c1', AF), h(EFD, 2, 'c1', EF)], src(OCT15)), null);
    assert.equal(gapOf([h(EFD, 2, 'c1', EF)], src(OCT15)), null);
    // D181 (2): a Direct fund with a record but no 1Y, 3Y or 5Y figure: not explained by the dates
    assert.equal(gapOf([h(CFD, 2, 'c1', CF)], src(OCT15)), null);
    assert.equal(gapOf([h(AFD, 3, 'c1', AF), h(CFD, 2, 'c1', CF)], src(OCT15)), null);
    // the benchmarks' date not known: quants' "not known" reason never qualifies
    assert.equal(gapOf([h(AFD, 3, 'c1', AF)], src(OCT15, { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'x' } as never)), null);
    // no performance, no scope, no fund
    assert.equal(directDateGapOf(null, [], null), null);
    assert.equal(gapOf([], src(OCT15)), null);
  });
  test('the quants fund the rule sees carries the exact constant (the deck compares it, never words)', () => {
    const H = [h(AFD, 3, 'c1', AF)];
    const q = portfolioQuants(H, perfOf(H, src(OCT15)), { scope: 'family' as never, risk: null, perfCoversMore: true });
    assert.deepEqual(q.funds.map((f) => [f.plan, f.benchmark.name, f.benchmark.name === null ? f.benchmark.why : '']), [['direct', null, BENCH_DATES_DIFFER]]);
  });
  // V-169a F1 and F3: two Direct funds of one bucket, Direct 15 Oct, benchmarks 31 Oct (the gap, plural), then the second fund's
  // Direct row moved: to a group of its own with no benchmark row (F1), or to a second Direct bucket of another date (F3)
  const H2 = [h(AFD, 3, 'c1', AF), h(BFD, 2, 'c2', BF)];
  const twoDirect =(move: (row: PerformanceResult['regular'][number]['groups'][number]['funds'][number], b: PerformanceResult['regular'][number]) => PerformanceResult['regular']): PerformanceResult => {
    const p = perfOf(H2, src(OCT15));
    const eq = p.direct!.find((b) => b.key === 'Equity MF')!;
    const row = eq.groups.flatMap((g) => g.funds).find((f) => f.key === BFD)!;
    const rest = { ...eq, groups: eq.groups.map((g) => ({ ...g, funds: g.funds.filter((f) => f !== row) })) };
    return { ...p, direct: [...p.direct!.filter((b) => b !== eq), ...move(row, rest)] };
  };
  const gap2 = (p: PerformanceResult) => directDateGapOf(scopeOf(H2), H2, p);
  test('F1: a Direct fund whose group has no benchmark row ("benchmark not identified") beside a fund refused for the gap: no cause', () => {
    assert.deepEqual(gap2(twoDirect((row, rest) => [rest])), null, 'control: with no Direct row the second fund has no record');
    const p = twoDirect((row, rest) => [{ ...rest, groups: [...rest.groups, { ...rest.groups[0]!, label: 'Unbenchmarked', funds: [row], benchmarks: [] }] }]);
    const q = portfolioQuants(H2, p, { scope: 'family' as never, risk: null, perfCoversMore: true });
    assert.deepEqual(q.funds.map((f) => [f.plan, f.benchmark.name === null && f.benchmark.why === BENCH_DATES_DIFFER]), [['direct', true], ['direct', false]]);
    assert.ok(p.direct!.every((b) => b.benchAsOn?.kind === 'value'), 'the bucket keeps its benchmarks\' date');
    assert.equal(gap2(p), null);
  });
  test('F3: two Direct buckets of different dates (one Direct date is not known for the scope): no cause', () => {
    const OCT10 = OCT15 - 5;
    const p = twoDirect((row, rest) => [rest, { ...rest, asOn: day(OCT10), groups: [{ ...rest.groups[0]!, funds: [row] }] }]);
    const q = portfolioQuants(H2, p, { scope: 'family' as never, risk: null, perfCoversMore: true });
    assert.deepEqual(q.funds.map((f) => [f.plan, f.benchmark.name === null ? f.benchmark.why : '']), [['direct', BENCH_DATES_DIFFER], ['direct', BENCH_DATES_DIFFER]]);
    assert.equal(gap2(p), null);
    // control: the same split at ONE date gives the plural gap
    assert.deepEqual(gap2(twoDirect((row, rest) => [rest, { ...rest, groups: [{ ...rest.groups[0]!, funds: [row] }] }])), { directAsOn: OCT15, benchAsOn: OCT31, funds: 2 });
  });
  test('F2: the cause goes only after R_NO_COMPARE: another plain reason with the date gap in the context prints as at the base', () => {
    const eq = { kind: 'not-evaluated', ruleId: 'CON-02', ruleVersion: 1, missing: [{ path: 'lookthrough.equity.top10Pct', status: STATUS.NOT_AVAILABLE, reason: 'x' }], reason: 'x' } as never;
    const ctx = { equityLookedThrough: false, directDateGap: one };
    assert.equal(couldNotBeAssessed('Concentration', [eq], ctx), `Concentration: could not be assessed: ${R_NO_EQUITY}.`);
    assert.equal(couldNotBeAssessedCounted('Concentration', [eq], ctx), `Concentration: 1 test could not be assessed: ${R_NO_EQUITY}.`);
    assert.equal(couldNotBeAssessedCounted('Fund quality', [eq, noCompare], ctx), `Fund quality: 2 tests could not be assessed: ${R_NO_EQUITY}; ${R_NO_COMPARE}${CAUSE1}.`);
  });
});

describe('(b) the "d" note is unchanged (D183, which overturns D179 (2) and D181 (1): no benchmarks\' date is added)', () => {
  const NOTE = `${DIRECT_HOLDING_MARKER} Held in the Direct plan: the figures are the Direct plan's, from the Direct plans' data, as on 15 Oct 2026.`;
  const notesOf = (p: PerformanceResult, deck: boolean) => buildPerformanceVM(p, 'regular', deck ? { deck: true } : {}).buckets.find((b) => b.key === 'Equity MF')!.notes;
  test('the footnote prints "Benchmarks as on ...": the d note as at the base (H6b, H6d)', () => {
    const p = perfOf([h(AFD, 3, 'c1', AF)], src(OCT15));
    for (const deck of [false, true]) {
      const notes = notesOf(p, deck);
      assert.ok(notes.includes('Benchmarks as on 31 Oct 2026.'), deck ? 'deck' : 'screen');
      assert.ok(notes.includes(NOTE), deck ? 'deck' : 'screen');
    }
  });
  test('no benchmark row beside the d row (the benchmark rows in a group with no fund row): the d note as at the base, no date added', () => {
    const p = perfOf([h(AFD, 3, 'c1', AF)], src(OCT15));
    const moved: PerformanceResult = {
      ...p,
      regular: p.regular.map((b) => (b.key !== 'Equity MF' ? b : {
        ...b,
        groups: [...b.groups.map((g) => ({ ...g, benchmarks: [] })), ...b.groups.map((g) => ({ ...g, label: `${g.label} (other)`, funds: [] }))],
      })),
    };
    for (const deck of [false, true]) {
      const notes = notesOf(moved, deck);
      assert.ok(!notes.some((x) => x.startsWith('Benchmarks')), 'no benchmarks note');
      assert.ok(notes.includes(NOTE), deck ? 'deck' : 'screen');
    }
  });
});

describe('(c) D163 (4)(c), D179 (4); ticket check 29 amendment 6: "no Direct plan in the Direct data", that cause only', () => {
  const v = (x: number): Value<number> => ({ kind: 'value', v: x, unit: 'cr', prov: { sources: [], method: 't' } });
  const tbl = (funds: Record<string, PerfRecord>) => ({ asOn: day(OCT31), funds: funds as never });
  const S_BOTH: FundReturnSource[] = [{ source: 'embedded-mf-monitor', plans: { regular: tbl({ R1: rec({ '3Y': 10 }), R2: rec({ '3Y': null }) }), direct: tbl({ D1: rec({ '3Y': 12 }) }) } }];
  const S_REG: FundReturnSource[] = [{ source: 'embedded-mf-monitor', plans: { regular: tbl({ R1: rec({ '3Y': 10 }) }) } }];
  const item = (id: string, scheme: string | null, plan: 'regular' | 'direct' | null, cr: number, accountPlan?: 'regular' | 'direct'): FundHoldingInput => ({ holdingId: id as never, schemeName: scheme, plan, ...(accountPlan ? { accountPlan } : {}), cmvCr: v(cr) });
  const noteOf = (items: FundHoldingInput[], s: FundReturnSource[]) => {
    const r = weightedFundReturn(items, s, '3y', 'family' as never);
    return { note: footnoteOf(r)!, ex: r.items.map((x) => x.excluded) };
  };
  test('alone: the sentence after the coverage part, joined with ". "', () => {
    const { note, ex } = noteOf([item('a', 'R1', 'regular', 3), item('b', 'R1', 'regular', 1, 'direct')], S_BOTH);
    assert.deepEqual(ex, [null, 'no-direct-plan']);
    assert.match(note, /^3Y: .+\. 3Y covers 75\.0% of MF value\. 1 fund is excluded: its scheme has no Direct plan in the Direct data\. Source: /);
  });
  test('beside other reasons; plural; with the holdings not counted', () => {
    const { note } = noteOf([item('a', 'R1', 'regular', 4), item('b', 'R2', 'regular', 1), item('c', null, null, 1), item('d', 'R1', 'regular', 1, 'direct'), item('e', 'R2', 'regular', 1, 'direct'), item('f', 'R1', 'regular', -1)], S_BOTH);
    assert.match(note, /3Y covers 50\.0% of MF value; 1 fund without a 3Y return excluded; 1 holding not matched to a fund excluded\. 2 funds are excluded: their schemes have no Direct plan in the Direct data\. 1 holding without a positive market value not counted\. Source: /);
  });
  test('the Regular-account mismatch keeps its own clause, byte for byte; so does a Direct account with no Direct table in the sources', () => {
    const reg = noteOf([item('a', 'R1', 'regular', 3), item('b', 'D1', 'direct', 1, 'regular')], S_BOTH);
    assert.deepEqual(reg.ex, [null, 'plan-mismatch']);
    assert.match(reg.note, /3Y covers 75\.0% of MF value; 1 fund whose plan differs from the account excluded\. Source: /);
    const none = noteOf([item('a', 'R1', 'regular', 3), item('b', 'R1', 'regular', 1, 'direct')], S_REG);
    assert.deepEqual(none.ex, [null, 'plan-mismatch']);
    assert.match(none.note, /3Y covers 75\.0% of MF value; 1 fund whose plan differs from the account excluded\. Source: /);
  });
  test('coverageFootnote with no such item: unchanged', () => {
    const f = weightedFundReturn([item('a', 'R1', 'regular', 3)], S_BOTH, '3y', 'family' as never);
    assert.equal(coverageFootnote(f.figure!, f.used, f.outsideBase, {}), footnoteOf(f));
    assert.ok(!footnoteOf(f)!.includes('excluded'));
  });
});

// ---- through the real store: the Review Snapshot per scope and the Performance slide's d note (books P1, P2, P4, P5)
const C1 = 'Vesta Client One', C2 = 'Vesta Client Two', ADV = 'Vesta Adviser';
const OM = 'Orion Midcap Fund-Reg(G)', OMD = 'Orion Midcap Fund(G)-Direct Plan';
const OF = 'Orion Focus Fund-Reg(G)';
const OG = 'Orion Growth Fund-Reg(G)', OGD = 'Orion Growth Fund(G)-Direct Plan';
let fol = 0;
const mc = (name: string, mv: number, o: Record<string, unknown> = {}) => bookRow({ name, asset: 'Equity', mv, invested: mv * 0.8, client: C1, dist: ADV, amc: 'Orion Mutual Fund', folio: `OR${++fol}`, cat: 'Mid Cap Fund', ...o } as never);
const HDR = ['Scheme Name', 'AUM (Cr.)', '1 Month', '3 Months', '6 Months', '1 Year', '2 Years', '3 Years', '5 Years', '10 Years', 'SINCE INCEPTION', 'Large Cap', 'Mid Cap', 'Small Cap', 'Others', 'Ratio', 'Inception Date'];
const top = (d: string) => [['Home'], [`As on ${d}`], [null, 'Corpus', 'Risk Return', 'MCAP Allocation', 'Expense Ratio'], ['Absolute', 'CAGR']];
const BM = ['NIFTY Midcap 150 - TRI', null, 0.9, 1.9, 2.9, 10.5, 11.5, 12.5, 14.5, 15.5];
function monitors(dir: string) {
  const r = MM.regularMonitor('2026-Nov-02');
  r.names.push('Mid Cap Fund');
  r.sheets['Mid Cap Fund'] = [...top('2026-Nov-02'), HDR,
    [OM, 900, 1.0, 2.0, 3.0, 10.0, 11.0, 12.0, 14.0, null, 15.0, 10, 70, 15, 5, 1.8, '2012-01-01'],
    [OF, 400, 0.5, 1.0, 1.5, 5.0, 5.5, 6.0, 7.0, null, 8.0, 20, 65, 10, 5, 1.7, '2016-01-01'],
    [OG, 450, 0.7, 1.4, 2.1, 8.5, 9.5, 10.5, 12.5, null, 13.0, 15, 70, 10, 5, 1.6, '2011-01-01'],
    ['BenchMark'], BM];
  const d = MM.directMonitor(dir);
  d.names.push('Mid Cap Fund');
  d.sheets['Mid Cap Fund'] = [...top(dir), HDR,
    [OMD, 300, 1.1, 2.2, 3.3, 11.2, 12.1, 13.3, 15.4, null, 16.0, 10, 70, 15, 5, 0.6, '2013-01-01'],
    [OGD, 200, 0.8, 1.5, 2.2, 9.0, 10.0, 11.0, 13.0, null, 13.6, 15, 70, 10, 5, 0.5, '2013-01-01'],
    ['BenchMark'], BM];
  return [
    { kind: 'mf-regular', fileName: 'reg.xlsx', bytes: TF.xlsxOf(r.names, r.sheets as never, true) },
    { kind: 'mf-direct', fileName: 'dir.xlsx', bytes: TF.xlsxOf(d.names, d.sheets as never, true) },
  ];
}
/** The Fund quality row of the Review Snapshot and the d note of the Performance slide, per scope. */
async function deckLines(id: string, dir: string, book: unknown[]): Promise<Record<string, { fq: string | null; d: string[]; further: boolean }>> {
  const { w, saved } = TF.familyWiring(); const scr = TF.screenerPort(); const logos = TF.pageLogos();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos, screener: scr.port });
  store.dispatch({ type: 'logo', logo: logos[0]! });
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: baseWith(book as never) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: ymdToDay(2026, 9, 30)! });
  assert.equal(store.get().upload.stage, 'review');
  for (const m of monitors(dir)) store.dispatch({ type: 'monitor-picked', kind: m.kind as never, fileName: m.fileName, bytes: m.bytes });
  acknowledgeAllCatalogue(store);
  const out: Record<string, { fq: string | null; d: string[]; further: boolean }> = {};
  const st = store.get() as unknown as { review: { clients: { id: string }[] } };
  for (const scope of ['family', ...st.review.clients.map((c) => `client:${c.id}`)]) {
    if (scope !== 'family') store.dispatch({ type: 'scope-picked', key: scope } as never);
    saved.length = 0;
    tickEverySlide(store); // CR-0035: every slide, the analyst toggles too
    await store.exportFrameDeck({ kind: 'full' });
    const deck = saved.find((s) => s.kind === 'pptx')!;
    const inv = await slideInventory(deck.bytes, loadPptxGenJS().JSZip as never);
    const texts = inv.slides.flatMap((s) => s.shapes.filter((x) => x.kind !== 'table').map((x) => (x as { text: string }).text.replace(/\s+/g, ' ')));
    const fq = texts.find((t) => t.startsWith('Fund quality: ')) ?? null;
    const d = texts.flatMap((t) => t.match(/d Held in the Direct plan: .*? as on \d{1,2} \w{3} \d{4}\./g) ?? []);
    out[scope.split(':')[0] + (scope === 'family' ? '' : `:${Object.keys(out).length}`)] = { fq, d, further: texts.some((t) => /further finding/.test(t)) };
  }
  return out;
}
const NC = `Fund quality: 1 test could not be assessed: ${R_NO_COMPARE}`;
const TAIL = '. 1 other test found nothing. Some tests of this kind are not yet part of this review.';
const ONE = ', because the Direct plan\'s figures (as on 20 Oct 2026) are of another date than the benchmarks (as on 31 Oct 2026)';
const TWO = ', because the Direct plans\' figures (as on 20 Oct 2026) are of another date than the benchmarks (as on 31 Oct 2026)';
const D20 = 'd Held in the Direct plan: the figures are the Direct plan\'s, from the Direct plans\' data, as on 20 Oct 2026.';

describe('through the store: the Review Snapshot per scope; the Performance slide\'s d note unchanged where its footnote dates the benchmarks', { timeout: 600_000 }, () => {
  test('P1 (one Direct fund, Direct 20 Oct, benchmarks 31 Oct): the cause, family and client; C-22 d note byte-identical', async () => {
    const x = await deckLines('P1', '20-Oct-2026', [mc(OMD, 5e6)]);
    assert.equal(x.family!.fq, `${NC}${ONE}${TAIL}`);
    assert.equal(x['client:1']!.fq, `${NC}${ONE}${TAIL}`);
    assert.deepEqual(x.family!.d, [D20]);
    assert.ok(!x.family!.further && !x['client:1']!.further);
  });
  test('P2 (two Direct funds, two clients): plural on the family, singular on each client', async () => {
    const x = await deckLines('P2', '20-Oct-2026', [mc(OMD, 5e6), mc(OGD, 2e6, { client: C2 })]);
    assert.equal(x.family!.fq, `${NC}${TWO}${TAIL}`);
    assert.equal(x['client:1']!.fq, `${NC}${ONE}${TAIL}`);
    assert.equal(x['client:2']!.fq, `${NC}${ONE}${TAIL}`);
  });
  test('P4 (Direct 20 Oct in client 1, a compared Regular fund in client 2): no line on the family and client 2; the cause on client 1 only', async () => {
    const x = await deckLines('P4', '20-Oct-2026', [mc(OMD, 5e6), mc(OF, 2e6, { client: C2 })]);
    assert.equal(x.family!.fq, null);
    assert.equal(x['client:1']!.fq, `${NC}${ONE}${TAIL}`);
    assert.equal(x['client:2']!.fq, null);
  });
  test('P5 (same dates): compared, no line, no cause', async () => {
    const x = await deckLines('P5', '31-Oct-2026', [mc(OMD, 5e6)]);
    assert.ok(x.family!.fq !== null && !x.family!.fq.includes('because'));
    assert.ok(!x.family!.fq.startsWith(NC));
  });
});
