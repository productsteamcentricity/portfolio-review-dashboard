// covers: E-18 E-39 CIO-B7 CIO-E3 insights stage 3 review fixes
// W-225 (review V-206 of stage 3, the Moderator's D265): each fix pinned by a case that failed before it.
// 1. Liquidity (page 12): a holding is placed only on positive evidence of its terms; in doubt the less liquid bucket the
//    evidence supports, or "not placed" with its reason, never "within a week" by default. Each name rule (retirement and
//    children's schemes, closed-ended forms, ELSS under its older names, a listed share) with three names it must catch and
//    three it must leave alone.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { liquidityOf, type LiquidityData, type LiquidityBucket } from '../../../app/src/insights/stage3/liquidity.ts';
import type { PortfolioFacts } from '../../../app/src/insights/facts.ts';
import { book, line, type FundSpec } from '../../helpers/insight-facts.ts';
import { withDetail } from '../../helpers/insight-detail.ts';
import { withPurchase, bookLT, withEquityBlock } from '../../fixtures/stage3-books.ts';
import { CIO_B7, lookThrough } from '../../../app/src/insights/stage3/lookthrough.ts';
import { CIO_B3 } from '../../../app/src/insights/tests/cio-b3.ts';
import { BALANCED } from '../../helpers/insight-detail.ts';
import { cioE3 } from '../../../app/src/insights/stage3/liquidity.ts';
import { gapsOf, methodologyOf, sourcesOf } from '../../../app/src/insights/stage3/methodology.ts';
import { runTests, type CioTest, type CioTestId, type TestResult } from '../../../app/src/insights/finding.ts';
import { draft } from '../../../app/src/insights/draft.ts';

const dataOf = (f: PortfolioFacts): LiquidityData => { const r = liquidityOf(f); assert.ok('data' in r); return r.data; };
const mf = (key: string, cat: string | undefined, cls = 'Equity'): FundSpec => ({ key, cr: 1, cat, cls } as FundSpec);
/** Each name alone in a book, with an optional purchase date: its bucket and when it ends. */
function placed(specs: FundSpec[], bought: Record<string, string> = {}, extra: Parameters<typeof book>[1]['extra'] = [], companies: Record<string, [string, string] | [string, string, string | null]> = {}): Map<string, [LiquidityBucket, string | null]> {
  const f = withPurchase(withDetail(book(specs, { extra }), { holdings: Object.fromEntries(Object.entries(companies).map(([k, c]) => [k, { company: c }])) }), Object.fromEntries(Object.entries(bought).map(([k, d]) => [`${k}#1`, d])));
  return new Map(dataOf(f).placements.map((p) => [p.id.replace(/#1$/, ''), [p.bucket, p.endsOn]]));
}

describe('W-225 fix 1: liquidity is placed on positive evidence only', () => {
  test('retirement and children\'s schemes: locked from the purchase (five years at the latest), not placed without a date; three names it leaves alone', () => {
    const ret30 = 'Aditya Birla SL Retirement Fund-30-Reg(G)';
    const hdfcRet = 'HDFC Retirement Savings Fund-Equity Plan-Reg(G)';
    const axisChild = 'Axis Children\'s Fund-Compulsory Lock in-Reg(G)';
    const largeCap = 'Mirae Asset Large Cap Fund-Reg(G)';
    const pharma = 'Nippon India Pharma Fund(G)';
    const fof = 'Motilal Oswal Nasdaq 100 FOF-Reg(G)';
    const x = placed([mf(ret30, 'Solution Oriented'), mf(hdfcRet, undefined), mf(axisChild, 'Solution Oriented'), mf(largeCap, 'Large Cap Fund'), mf(pharma, 'Sector'), mf(fof, 'Solution Oriented,ETFs,FOFs')], { [ret30]: '2025-01-10' });
    assert.deepEqual(x.get(ret30), ['lock-running', '2030-01-10']);
    assert.deepEqual(x.get(hdfcRet), ['not-placed', null]);
    assert.deepEqual(x.get(axisChild), ['not-placed', null]);
    for (const n of [largeCap, pharma, fof]) assert.deepEqual(x.get(n), ['week', null], n);
  });
  test('a "Solution Oriented" category on a name that says neither: not placed (in doubt), never within a week', () => {
    const x = placed([mf('HSBC Brazil Fund(G)', 'Solution Oriented,ETFs,FOFs')]);
    assert.deepEqual(x.get('HSBC Brazil Fund(G)'), ['not-placed', null]);
  });
  test('closed-ended forms: to the maturity year in the name, else not placed; three open-ended names left alone', () => {
    const fhf = 'Nippon India Fixed Horizon Fund XLV Series 2-Reg(G)';
    const cpo = 'SBI Capital Protection Oriented Fund Series A-Reg(G)';
    const fmp = 'Kotak FMP Series 312 1125 Days-Reg(G)';
    const dual = 'ICICI Pru Dual Advantage Fund Series I 2029-Reg(G)';
    const sdl = 'Axis CRISIL IBX SDL May 2027 Index Fund-Reg(G)';
    const baf = 'HDFC Balanced Advantage Fund(G)';
    const liquid = 'Quant Liquid Fund-Reg(G)';
    const x = placed([mf(fhf, 'Debt', 'Debt'), mf(cpo, 'Hybrid', 'Hybrid'), mf(fmp, 'Debt', 'Debt'), mf(dual, 'Hybrid', 'Hybrid'), mf(sdl, 'Index', 'Debt'), mf(baf, 'Balanced Advantage', 'Hybrid'), mf(liquid, 'Liquid', 'Debt')]);
    for (const n of [fhf, cpo, fmp]) assert.deepEqual(x.get(n), ['not-placed', null], n);
    assert.deepEqual(x.get(dual), ['to-date', '2029']);
    for (const n of [sdl, baf, liquid]) assert.deepEqual(x.get(n), ['week', null], n);
  });
  test('ELSS under its older names: locked three years from the purchase; three names with "long term" or "tax" that are no ELSS left alone', () => {
    const sbi = 'SBI Long Term Equity Fund-Reg(G)';
    const fti = 'Franklin India Taxshield-Reg(G)';
    const abs = 'Aditya Birla SL Tax Relief 96-Reg(G)';
    const bond = 'ICICI Pru Long Term Bond Fund(G)';
    const dur = 'HDFC Long Duration Debt Fund-Reg(G)';
    const multi = 'Kotak Multicap Fund-Reg(G)';
    const x = placed([mf(sbi, 'Equity'), mf(fti, 'Equity'), mf(abs, 'Equity'), mf(bond, 'Long Duration', 'Debt'), mf(dur, 'Long Duration', 'Debt'), mf(multi, 'Multi Cap Fund')], { [sbi]: '2025-01-10' });
    assert.deepEqual(x.get(sbi), ['lock-running', '2028-01-10']);
    assert.deepEqual(x.get(fti), ['not-placed', null]);
    assert.deepEqual(x.get(abs), ['not-placed', null]);
    for (const n of [bond, dur, multi]) assert.deepEqual(x.get(n), ['week', null], n);
  });
  test('a share is listed only when the look-through matches it; a name without "unlisted" is no evidence', () => {
    const hdfc = 'HDFC Bank Ltd.'; const itc = 'ITC Ltd.'; const infy = 'Infosys Ltd.';
    const nse = 'National Stock Exchange of India Ltd'; const tata = 'Tata Technologies Ltd (pre-listing lock-in)'; const pvt = 'Acme Widgets Pvt Ltd';
    const x = placed([], {}, [line(hdfc, 1), line(itc, 1), line(infy, 1), line(nse, 1), line(tata, 1), line(pvt, 1)], { [hdfc]: [hdfc, 'Bank', 'Large Cap'], [itc]: [itc, 'FMCG', 'Large Cap'], [infy]: [infy, 'IT', 'Large Cap'] });
    for (const n of [hdfc, itc, infy]) assert.deepEqual(x.get(n), ['market', null], n);
    for (const n of [nse, tata, pvt]) assert.deepEqual(x.get(n), ['not-placed', null], n);
  });
});

describe('W-225 fix 5 (V-206 item 9): an AIF of unknown category is not placed; a PMS names its exit-load terms as not on file', () => {
  test('AIF: Category I or II no stated exit; Category III and an unknown category ("Listed AIF", none) not placed', () => {
    const x = placed([
      { key: 'ABC Real Estate Fund II', cr: 1, product: 'AIF', cat: 'AIF Cat II' }, { key: 'ABC Venture Fund', cr: 1, product: 'AIF', cat: 'Category I AIF' },
      { key: 'ABC Long Short Fund', cr: 1, product: 'AIF' }, { key: 'Alchemy Leaders of Tomorrow', cr: 1, product: 'AIF', cat: 'Listed AIF' },
      { key: 'Northern Arc Money Market Alpha Fund - Class A3', cr: 1, product: 'AIF', cat: 'AIF (CAT III) - Debt' },
    ]);
    assert.deepEqual(x.get('ABC Real Estate Fund II'), ['no-stated-exit', null]);
    assert.deepEqual(x.get('ABC Venture Fund'), ['no-stated-exit', null]);
    for (const n of ['ABC Long Short Fund', 'Alchemy Leaders of Tomorrow', 'Northern Arc Money Market Alpha Fund - Class A3']) assert.deepEqual(x.get(n), ['not-placed', null], n);
  });
  test('a PMS stays within a month and carries the exit-load gap', () => {
    const f = withDetail(book([{ key: '2Point2 Capital - Long term Value', cr: 4, product: 'PMS', cat: 'Mid & Small Cap' }]), {});
    const p = dataOf(f).placements[0]!;
    assert.equal(p.bucket, 'month');
    assert.deepEqual(p.caveats, ['pms-exit-load-not-on-file']);
    assert.match(p.rule, /exit load/);
  });
});

describe('W-225 fix 4 (V-206 item 7): page 15 lists every gap, never by an allow-list', () => {
  test('an unknown code on a finding is a gap under its own code, with a plain label that never prints the code (W-229, W6)', () => {
    const f = bookLT();
    const fake = [{ kind: 'fired', testId: 'CIO-ZZ', findings: [{ guards: [{ code: 'nav-not-on-file', subjects: ['Kotak Short Term Fund(G)'], effect: 'excluded' }], figures: {}, evidenceClass: 'high', classWhy: [], subjects: ['Kotak Short Term Fund(G)'] }] }] as unknown as TestResult[];
    const g = gapsOf(f, fake);
    assert.deepEqual(g.map((x) => [x.code, x.input, x.subjects, x.rupeesUnreadCr]), [['nav-not-on-file', 'an input one of the analyses lacks (not yet described in words)', ['Kotak Short Term Fund(G)'], 14]]);
  });
  test('CIO-E3 silent with 1 Cr not placed: the money not placed is still a gap of page 15', () => {
    const g0 = withDetail(book([{ key: 'Parag Parikh Flexi Cap Fund-Reg(G)', cr: 30 }, { key: 'Altiva Equity Long-Short Fund-Reg(G)', cr: 1, product: 'SIF' }]), {});
    const res = runTests([cioE3()], g0);
    assert.equal(res[0]!.kind, 'silent');
    const m = methodologyOf(g0, res, dataOf(g0));
    const np = m.gaps.find((x) => x.code === 'liquidity-not-placed')!;
    assert.deepEqual([np.subjects, np.rupeesUnreadCr, np.tests], [['Altiva Equity Long-Short Fund-Reg(G)#1'], 1, ['CIO-E3']]);
    assert.ok(m.gaps.some((x) => x.code === 'exit-load-not-on-file'));
  });
  test('a data-limited finding with no gap code (as CIO-D5 is) has its gap entry: the input its class names', () => {
    const f = book([{ key: 'Kotak Short Term Fund(G)', cr: 4, cls: 'Debt' }, { key: 'Rest', cr: 6 }]);
    const t: CioTest = { id: 'CIO-D5' as CioTestId, version: 1, section: 'data', family: 'data', evaluate: () => ({ kind: 'findings', findings: [draft({
      subjects: ['Kotak Short Term Fund(G)#1'], valueCr: 4, bookCr: 10, severity: 'watch', material: true, cls: { cls: 'data-limited', why: ['implausible: sleeve-above-yield; would be settled by the IRR file\'s debt flows'] }, coverage: 1, figures: {},
      evidence: [{ metric: 'd5.x', value: 4, unit: 'cr', source: 'engine', asOf: f.asOf }],
    })] }) };
    const g = gapsOf(f, runTests([t], f));
    assert.deepEqual(g.map((x) => [x.code, x.input, x.rupeesUnreadCr, x.tests]), [['data-limited', 'implausible: sleeve-above-yield; would be settled by the IRR file\'s debt flows', 4, ['CIO-D5']]]);
  });
  test('the codes V-206 found left out are gaps (index-not-read, call-date-not-maturity, cat3-open-ended, purchase-first-row, rank-date)', () => {
    const f = bookLT();
    const codes = ['index-not-read', 'call-date-not-maturity', 'cat3-open-ended', 'purchase-first-row', 'rank-date'];
    const fake = [{ kind: 'fired', testId: 'CIO-ZZ', findings: [{ guards: codes.map((code) => ({ code, subjects: ['x'], effect: 'noted' })), figures: {}, evidenceClass: 'high', classWhy: [], subjects: ['x'] }] }] as unknown as TestResult[];
    const g = gapsOf(f, fake);
    assert.deepEqual(g.map((x) => x.code).sort(), [...codes].sort());
    for (const x of g) assert.doesNotMatch(x.input, /the code/, x.code);
  });
});

// Book AS (active sectors): Parag Parikh 20 Cr (HDFC Bank 4%; sectors Bank 50, IT 50), Mirae Large Cap 10 Cr (Infosys 5%;
// IT 40, Bank 30, Other 30), Kotak Short Term 20 Cr of debt. Book 50 Cr; equity 30 Cr: IT 10 + 4 = 14 (46.7%, CIO-B3's top
// sector, its item), Bank 10 + 3 = 13 (43.3%, all through active funds: CIO-B7's finding), Other 3 (a row).
function bookAS(sectorLimitPct: number | null = null): PortfolioFacts {
  const PP = 'Parag Parikh Flexi Cap Fund-Reg(G)'; const MI = 'Mirae Asset Large Cap Fund-Reg(G)'; const KS = 'Kotak Short Term Fund(G)';
  const f = book([{ key: PP, cr: 20, cat: 'Flexi Cap Fund', companies: [['HDFC Bank Ltd.', 4]] }, { key: MI, cr: 10, cat: 'Large Cap Fund', companies: [['Infosys Ltd.', 5]] }, { key: KS, cr: 20, cls: 'Debt', cat: 'Short Duration' }]);
  const d = withDetail(f, {
    funds: { [PP]: { exp: { eq: 100, sectors: [['Bank', 50], ['IT', 50]] } }, [MI]: { exp: { eq: 100, sectors: [['IT', 40], ['Bank', 30], ['Other', 30]] } }, [KS]: { exp: { debt: 100 } } },
    ...(sectorLimitPct !== null ? { profile: { ...BALANCED, singleSectorEquityPct: sectorLimitPct } } : {}),
  });
  return withEquityBlock(d, 30, [['IT', 14], ['Bank', 13], ['Other', 3]], [['HDFC Bank Ltd.', 0.8], ['Infosys Ltd.', 0.5]]);
}
const fired = (rs: TestResult[]): string[] => rs.flatMap((r) => (r.kind === 'fired' ? r.findings.filter((f) => f.severity !== 'positive').map((f) => `${r.testId} ${f.subjects[0]}`) : []));

describe('W-225 fix 3 (V-206 items 5, 6 and 8): CIO-B7 net of hedges, never on a catch-all sector or an index\'s weights, never repeating B1 or B3', () => {
  test('book AS: B3 makes IT its item; B7 fires on Bank alone (13 Cr, 43.3% of the equity, all through active funds)', () => {
    const rs = runTests([CIO_B3, CIO_B7], bookAS());
    assert.deepEqual(fired(rs), ['CIO-B3 sector:IT', 'CIO-B7 sector:Bank']);
    const f = (rs[1] as { findings: Array<{ affectedValueCr: number; figures: { pctOfEquity: number; activeShare: number; floor: { pct: number; from: string } } }> }).findings[0]!;
    assert.ok(Math.abs(f.affectedValueCr - 13) < 1e-9 && Math.abs(f.figures.pctOfEquity - (13 / 30) * 100) < 1e-6 && f.figures.activeShare === 1, JSON.stringify(f.figures));
    assert.deepEqual(f.figures.floor, { pct: 35, base: 'equity', from: 'b7SectorMinPctOfEquity' });
  });
  test('the sector floor is the profile\'s single-sector limit, as CIO-B3 reads it: at 45% Bank (43.3%) is no finding', () => {
    const rs = runTests([CIO_B3, CIO_B7], bookAS(45));
    assert.deepEqual(fired(rs), ['CIO-B3 sector:IT']);
  });
  test('a fully hedged arbitrage fund fires nothing (its sectors net of the hedge are 0; the gross still reconciles)', () => {
    const AR = 'Kotak Equity Arbitrage Fund-Reg(G)'; const KS = 'Kotak Short Term Fund(G)';
    const f0 = book([{ key: AR, cr: 20, cls: 'Hybrid', cat: 'Arbitrage Fund', companies: [['HDFC Bank Ltd.', 42], ['Infosys Ltd.', 28]] }, { key: KS, cr: 30, cls: 'Debt' }]);
    const f = withEquityBlock(withDetail(f0, { funds: { [AR]: { exp: { eq: 100, hedged: 100, sectors: [['Bank', 60], ['IT', 40]] } }, [KS]: { exp: { debt: 100 } } } }), 20, [['Bank', 12], ['IT', 8]], [['HDFC Bank Ltd.', 8.4], ['Infosys Ltd.', 5.6]]);
    assert.deepEqual(fired(runTests([CIO_B7], f)), []);
    const r = lookThrough(f); assert.ok('data' in r);
    assert.deepEqual(r.data.sectors.map((s) => [s.key, s.cr, s.netCr]), [['Bank', 12, 0], ['IT', 8, 0]]);
    for (const x of r.data.reconcile) assert.deepEqual(x.differs, [], x.what);
  });
  test('a catch-all sector ("Other" 52%) is a row with its rupees, never a finding', () => {
    const AC = 'Parag Parikh Flexi Cap Fund-Reg(G)'; const KS = 'Kotak Short Term Fund(G)';
    const f0 = book([{ key: AC, cr: 20, cat: 'Flexi Cap Fund', companies: [['HDFC Bank Ltd.', 3]] }, { key: KS, cr: 20, cls: 'Debt' }]);
    const f = withEquityBlock(withDetail(f0, { funds: { [AC]: { exp: { eq: 100, sectors: [['Other', 52], ['Bank', 36], ['IT', 12]] } }, [KS]: { exp: { debt: 100 } } } }), 20, [['Other', 10.4], ['Bank', 7.2], ['IT', 2.4]], [['HDFC Bank Ltd.', 0.6]]);
    assert.ok(!fired(runTests([CIO_B7], f)).some((x) => /sector:Other/.test(x)));
    const r = lookThrough(f); assert.ok('data' in r);
    const other = r.data.sectors.find((s) => s.key === 'Other')!;
    assert.deepEqual([other.cr, other.catchAll], [10.4, true]);
  });
  test('an index fund alone (Nifty 50, HDFC Bank 6.5% of the book) or a bank ETF alone: index weights, no hidden exposure', () => {
    const IX = 'UTI Nifty 50 Index Fund-Reg(G)'; const ETF = 'HDFC NIFTY Bank ETF'; const KS = 'Kotak Short Term Fund(G)';
    const a0 = book([{ key: IX, cr: 20, cat: 'Index Funds', passive: true, companies: [['HDFC Bank Ltd.', 13], ['ICICI Bank Ltd.', 9]] }, { key: KS, cr: 20, cls: 'Debt' }]);
    const a = withEquityBlock(withDetail(a0, { funds: { [IX]: { exp: { eq: 100, sectors: [['Bank', 36], ['IT', 12], ['Other', 52]] } }, [KS]: { exp: { debt: 100 } } } }), 20, [['Bank', 7.2], ['IT', 2.4], ['Other', 10.4]], [['HDFC Bank Ltd.', 2.6], ['ICICI Bank Ltd.', 1.8]]);
    assert.deepEqual(fired(runTests([CIO_B7], a)), []);
    const b0 = book([{ key: ETF, cr: 10, product: 'ETF', cat: 'Index Funds', passive: true, companies: [['HDFC Bank Ltd.', 28], ['ICICI Bank Ltd.', 25]] }, { key: KS, cr: 10, cls: 'Debt' }]);
    const b = withEquityBlock(withDetail(b0, { funds: { [ETF]: { exp: { eq: 100, sectors: [['Bank', 100]] } }, [KS]: { exp: { debt: 100 } } } }), 10, [['Bank', 10]], [['HDFC Bank Ltd.', 2.8], ['ICICI Bank Ltd.', 2.5]]);
    assert.deepEqual(fired(runTests([CIO_B7], b)), []);
    const r = lookThrough(a); assert.ok('data' in r);
    const h = r.data.companies.find((c) => c.key === 'HDFC Bank Ltd.')!;
    assert.deepEqual([h.netCr, h.activeCr, h.indexRouteCr], [2.6, 0, 2.6]);
  });
});

describe('W-225 fix 6 (V-206 item 10): page 15 dates the base file by the valuation date and keeps the Screener pack off the screen', () => {
  test('the source of the holdings\' values, with no date of its own, is as on the valuation date; another undated source stays NO DATE; the Screener pack is marked off the screen', () => {
    const f0 = bookLT();
    const holdings = f0.holdings.map((h) => ({ ...h, valueCr: { ...h.valueCr, prov: { sources: ['base-file-hash'], method: 'base file' } } as typeof h.valueCr }));
    const funds = f0.funds.map((x, i) => (i === 0 ? { ...x, reading: { ...x.reading, alpha3y: { kind: 'value' as const, v: 0, unit: 'pct' as const, prov: { sources: ['screener-pack'], method: 'pack', asOf: '2026-11-30' } } } } : x));
    const f = { ...f0, holdings, funds, totalValueCr: { ...f0.totalValueCr, prov: { sources: ['MF_ER_TABLE'], method: 'sum' } } as typeof f0.totalValueCr };
    const by = new Map(sourcesOf(f).map((x) => [x.source, x]));
    const base = by.get('base-file-hash')!;
    assert.deepEqual([base.asOfs, base.noDate, base.datedBy, base.onScreen], [['2026-11-30'], false, 'the valuation date (the base file the holdings are valued from)', true]);
    const er = by.get('MF_ER_TABLE')!;
    assert.deepEqual([er.asOfs, er.noDate, er.datedBy], [[], true, null]);
    assert.equal(by.get('screener-pack')!.onScreen, false);
    assert.equal(by.get('TEST')!.onScreen, true);
  });
});
