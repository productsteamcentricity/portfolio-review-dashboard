// covers: E-33 E-34 E-35 E-36 E-37 E-38 E-39 E-115 E-116 E-134 AC-07 AC-08 KI-041 KI-055 KI-129 KI-342 Q-46 Q-47 Q-50 M4
// The equity and debt look-through on a synthetic book and synthetic analytics records, against figures worked out by
// hand below (Crore). Nothing here comes from the engine or the legacy page.
//
//   Holding (market value)     Equity sleeve                                    Debt sleeve
//   Alpha Flexi Cap      1.0   100%: Large 80, Small 20; HDFC Bank 50,          none
//                              Infosys 40, TREPS 5, "Others" 3 (2 not listed)
//   Beta Balanced Adv    1.0   60%: Large 100; HDFC Bank 60                     45% (60 + 45 = 105, cash +4.5: as stored)
//   Gamma Arbitrage      1.0   70%, hedged: Large 100; Infosys 70               100 stored, 70 + 100 > 105: 100 - 70 = 30%
//   HDFC Bank (share)    0.5   100%: Large; HDFC Bank 100                       none
//   Delta Corporate Bond 2.0   none                                             100%
//   Zeta Gold ETF        0.5   commodity, outside both                          none
//   Total                6.0
//
//   Equity exposure  1 + 0.6 + 0.7 + 0.5 = 2.8
//     Large 0.8 + 0.6 + 0.7 + 0.5 = 2.6; Small 0.2
//     HDFC Bank 0.5 + 0.6 + 0.5 = 1.6; Infosys 0.4 + 0.7 = 1.1; the rest 2.8 - 2.7 = 0.1
//     gross 2.8 / 6 = 46.6667%; hedged 0.7; net 2.1 / 6 = 35%
//   Debt exposure  0.45 + 0.30 + 2.0 = 2.75
//     Beta  (0.45): SOV 40, Cash 10, Derivatives 30, AA+ 20    -> 0.18, 0.045, 0.135, 0.09
//     Gamma (0.30): Cash & Equivalent 40, A1+ 60               -> 0.12, 0.18
//     Delta (2.00): AAA 60, AA+ 25, D 5, Cash 8, MF units 2    -> 1.2, 0.5, 0.1, 0.16, 0.04
//     bucket 1 0.18 + 0.045 + 0.12 + 0.18 + 1.2 + 0.16 = 1.885; unrated 0; bucket 3 0.09 + 0.5 + 0.1 = 0.69 (0.1 in default)
//     beside: derivatives 0.135, non-credit 0.04; credit 2.575

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { Value } from '../../../app/src/model/value.ts';
import type { LookthroughSeries } from '../../../app/src/model/lookthrough.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, lookthroughOf, type Block } from '../../../app/src/engine/lookthrough/provider.ts';
import { itemsOf, type Item } from '../../../app/src/engine/lookthrough/block.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { computeDebt, NOT_RATINGS } from '../../../app/src/engine/lookthrough/debt.ts';
import { present } from '../../../app/src/engine/value.ts';
import { readNegativeRows, reduceMix } from '../../../app/src/engine/lookthrough/hybrid.ts';

const CR = 1e7;
const xlsx = loadSheetJS();
const EQUITY: Block = {
  'Alpha Flexi Cap Fund-Reg(G)': {
    mcap: { 'Large Cap': 80, 'Small Cap': 20 }, sector: { Bank: 60, IT: 40 },
    stocks: [['HDFC Bank Ltd.', 50, 'Large Cap'], ['Infosys Ltd.', 40, 'Large Cap'], ['Tri-Party Repo (TREPS)', 5, ''], ['Others', 3, 'Others']],
  },
  'Theta Commodities Fund-Reg(G)': { mcap: { 'Large Cap': 100 }, sector: { 'Iron  &  Steel': 60, 'Iron & Steel': 40 }, stocks: [['Infosys Ltd.', 100, 'Large Cap']] },
  'Sigma Value PMS': { pcls: 'PMS', mcap: { 'Mid Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 100, 'Large Cap']] },
  /* company weights of 60 + 42.5 = 102.5: the rest is -2.5 */
  'Omicron Index Fund-Reg(G)': { mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['Omicron Company A Ltd.', 60, 'Large Cap'], ['Omicron Company B Ltd.', 42.5, 'Large Cap']] },
  /* twelve sectors (the last two under the top ten), a small cap under 2%, 22 companies of 4% each and 12% not listed */
  'Mu Diversified Equity Fund-Reg(G)': {
    mcap: { 'Large Cap': 70, 'Mid Cap': 28.5, 'Small Cap': 1.5 },
    sector: { Bank: 30, IT: 20, Finance: 11, FMCG: 9, Pharma: 8, Auto: 6, Power: 5, Metals: 4, Cement: 3, Telecom: 2, Media: 1.5, Textiles: 0.5 },
    stocks: Array.from({ length: 22 }, (_, i) => [`Mu Company ${String(i + 1).padStart(2, '0')} Ltd.`, 4, 'Large Cap']),
  },
};
const HYBRID: Block = {
  'Beta Balanced Advantage Fund-Reg(G)': {
    eq: { weight: 60, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Limited', 60, 'Large Cap']] },
    db: { weight: 45, sector: { 'G-Sec': 100 }, rating: { SOV: 40, 'Cash & Equivalent': 10, Derivatives: 30, 'AA+': 20 }, issuer: { 'Government of India': 50, 'Omega Finance Ltd.': 50 } },
  },
  /* KI-342, the owner's ruling of 3 Dec 2026 with the vendor's negative rows (HYBRID_ROWS below). Every figure by hand. */
  /* 70 + 34 = 104; a cash line of -4: equity 70 as held, debt and cash 34 - 4 = 30, 100 in all */
  'Nu Aggressive Hybrid Fund-Reg(G)': {
    eq: { weight: 70, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Ltd.', 70, 'Large Cap']] },
    db: { weight: 34, sector: { 'G-Sec': 50, Others: 50 }, rating: { SOV: 50, 'Cash & Equivalent': 50 }, issuer: { 'Government of India': 50, 'Tri-Party Repo (TREPS)': 50 } },
  },
  /* 80 + 101 = 181; short futures -50 and -29, a written call -1 (a sold option, netted like futures), an interest-rate
     swap -1 (not an equity hedge): gross 80, net 80 - 79 - 1 = 0, debt and cash 101, other -1: 100 */
  'Pi Equity Savings Fund-Reg(G)': {
    eq: { weight: 80, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Ltd.', 50, 'Large Cap'], ['Infosys Ltd.', 30, 'Large Cap']] },
    db: { weight: 101, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 100 }, issuer: { 'Net Current Asset': 100 } },
  },
  /* 70 + 33 = 103, cash -1: 102 after the rows, between 100 and 105: not ruled, as stored (debt 33 as stated) */
  'Sigma Equity Savings Fund-Reg(G)': {
    eq: { weight: 70, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Ltd.', 50, 'Large Cap']] },
    db: { weight: 33, sector: { 'G-Sec': 100 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } },
  },
  /* 60 + 40 = 100 exactly, rows read and none negative; Upsilon the same with a cash line of exactly 0 */
  'Tau Balanced Advantage Fund-Reg(G)': {
    eq: { weight: 60, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Ltd.', 60, 'Large Cap']] },
    db: { weight: 40, sector: { 'G-Sec': 100 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } },
  },
  'Upsilon Balanced Advantage Fund-Reg(G)': {
    eq: { weight: 60, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Ltd.', 60, 'Large Cap']] },
    db: { weight: 40, sector: { 'G-Sec': 100 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } },
  },
  /* no equity weight, debt 101, no negative rows: marked */
  'Phi Conservative Hybrid Fund-Reg(G)': {
    db: { weight: 101, sector: { 'G-Sec': 100 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } },
  },
  /* an arbitrage scheme whose rows hedge half its equity: 70 + 65 - 35 = 100; the rows, not the flag (which says 100%) */
  'Chi Arbitrage Fund-Reg(G)': {
    eq: { weight: 70, mcap: { 'Large Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 70, 'Large Cap']] },
    db: { weight: 65, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 100 }, issuer: { 'Net Current Asset': 100 } },
  },
  /* an arbitrage scheme whose rows list no short legs: the flag */
  'Psi Arbitrage Fund-Reg(G)': {
    eq: { weight: 70, mcap: { 'Large Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 70, 'Large Cap']] },
    db: { weight: 30, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 100 }, issuer: { 'Net Current Asset': 100 } },
  },
  /* V-03 finding 1: only sold options, no futures: 40 + 61.5 - 1.5 = 100; hedged 1.5 / 40 = 3.75% from the rows, net 38.5 */
  'Kappa Hybrid Long-Short Fund-Reg(G)': {
    eq: { weight: 40, mcap: { 'Large Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 40, 'Large Cap']] },
    db: { weight: 61.5, sector: { 'G-Sec': 100 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } },
  },
  'Gamma Arbitrage Fund-Reg(G)': {
    eq: { weight: 70, mcap: { 'Large Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 70, 'Large Cap']] },
    db: { weight: 100, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 40, 'A1+': 60 }, issuer: { 'Net Current Asset': 100 } },
  },
};
const NCA = (pct: number) => [pct, 'Others', 'Cash & Equivalent', 'Net Current Asset'];
const HYBRID_ROWS: Block = {
  'Nu Aggressive Hybrid Fund-Reg(G)': { asOn: '2026-10-31', cash: [NCA(-4)] },
  'Pi Equity Savings Fund-Reg(G)': {
    asOn: '2026-10-31', futures: [['INE040A01034', -50], ['INE009A01021', -29]],
    other: [['option-written-call', -1, 'INE009A01021'], ['interest-rate-swap', -1, null]],
  },
  'Sigma Equity Savings Fund-Reg(G)': { asOn: '2026-10-31', cash: [NCA(-1)] },
  'Tau Balanced Advantage Fund-Reg(G)': { asOn: '2026-10-31' },
  'Upsilon Balanced Advantage Fund-Reg(G)': { asOn: '2026-10-31', cash: [NCA(0)] },
  'Phi Conservative Hybrid Fund-Reg(G)': { asOn: '2026-10-31' },
  'Chi Arbitrage Fund-Reg(G)': { asOn: '2026-10-31', futures: [['INE009A01021', -35]] },
  'Psi Arbitrage Fund-Reg(G)': { asOn: '2026-10-31' },
  'Kappa Hybrid Long-Short Fund-Reg(G)': { asOn: '2026-10-31', other: [['option-written-call', -1.5, 'INE009A01021']] },
};
const DEBT: Block = {
  'Delta Corporate Bond Fund-Reg(G)': {
    sector: { Finance: 70, 'G-Sec': 30 }, rating: { AAA: 60, 'AA+': 25, D: 5, 'Cash & Equivalent': 8, 'Mutual Fund Units': 2 },
    issuer: { 'Omega Finance Ltd.': 40, 'Sigma Power Ltd.': 30 },
  },
  /* issuers 40, 30, 20, 2 exactly, three under 2% (1.5, 1.0, 0.5) and 5 not listed; one sector and one rating under 2% */
  'Lambda Credit Risk Fund-Reg(G)': {
    sector: { Finance: 60, Power: 38.5, Infrastructure: 1.5 }, rating: { AAA: 70, 'AA+': 26.5, 'A1+': 2, SOV: 1.5 },
    issuer: { 'Lambda Issuer A Ltd.': 40, 'Lambda Issuer B Ltd.': 30, 'Lambda Issuer C Ltd.': 20, 'Lambda Issuer D Ltd.': 2, 'Lambda Issuer E Ltd.': 1.5, 'Lambda Issuer F Ltd.': 1, 'Lambda Issuer G Ltd.': 0.5 },
  },
  /* a hedge of -8% in the rating mix */
  'Xi Dynamic Bond Fund-Reg(G)': {
    sector: { 'G-Sec': 100 }, rating: { SOV: 60, AAA: 30, 'AA+': 15, 'A1+': 1.5, 'Cash & Equivalent': 1.5, Derivatives: -8 }, issuer: { 'Government of India': 60 },
  },
};
const MF_PERF: Block = {
  'Alpha Flexi Cap Fund-Reg(G)': {}, 'Beta Balanced Advantage Fund-Reg(G)': {}, 'Gamma Arbitrage Fund-Reg(G)': {},
  'Delta Corporate Bond Fund-Reg(G)': { debt: { YTM: 7.2, ModDur: 3 } }, 'Epsilon Gilt Fund-Reg(G)': { debt: { YTM: 6, ModDur: null } },
  'Kappa Midcap Fund-Reg(G)': {}, 'Theta Commodities Fund-Reg(G)': { sheet: 'Thematic Fund' },
  'Iota Gold ETF FOF-Reg(G)': { sheet: 'Gold' }, 'Rho World Gold Mining Overseas Equity Omni FoF-Reg(G)': { sheet: 'Solution Oriented,ETFs,FOFs' },
  'Lambda Credit Risk Fund-Reg(G)': {}, 'Mu Diversified Equity Fund-Reg(G)': {}, 'Xi Dynamic Bond Fund-Reg(G)': {}, 'Omicron Index Fund-Reg(G)': {}, 'Nu Aggressive Hybrid Fund-Reg(G)': {},
  'Pi Equity Savings Fund-Reg(G)': {}, 'Sigma Equity Savings Fund-Reg(G)': {}, 'Tau Balanced Advantage Fund-Reg(G)': {},
  'Upsilon Balanced Advantage Fund-Reg(G)': {}, 'Phi Conservative Hybrid Fund-Reg(G)': {}, 'Chi Arbitrage Fund-Reg(G)': {},
  'Psi Arbitrage Fund-Reg(G)': {}, 'Kappa Hybrid Long-Short Fund-Reg(G)': {},
};
const STOCK_RET: Block = { cummins: { isin: 'INE298A01020', n: 'Cummins India Ltd.' }, 'hdfc bank': { isin: 'INE040A01034', n: 'HDFC Bank Ltd.' }, infosys: { isin: 'INE009A01021', n: 'Infosys Ltd.' } };
const STOCK_INFO: Block = { microsoft: ['Others', 'IT'], 'ankit gold': ['Small Cap', 'Iron  &  Steel'], cummins: ['Mid Cap', 'Capital Goods'], 'hdfc bank': ['Large Cap', 'Bank'], infosys: ['Large Cap', 'IT'] };

const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const ctx = buildLookthroughContext({ EQUITY_ANALYTICS: EQUITY, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: DEBT, STOCK_INFO, STOCK_RET, MF_PERF, HYBRID_ROWS, asOn: {} }, match);

function run(book: readonly BookRow[]) {
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  const hs = resolveHoldings(loaded.base.holdings, match).holdings.filter((h) => h.inclusion.status === 'included');
  const lts = new Map(hs.map((h) => [h.id, lookthroughOf(h, ctx)] as const));
  const items = itemsOf(hs, lts);
  const cmv = present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' });
  const of = (name: string) => lts.get(hs.find((h) => h.instrumentName === name)!.id)!;
  return { hs, items, cmv, of, equity: computeEquity(items, cmv), debt: computeDebt(items, committedRatingMap(), MF_PERF) };
}

const ALPHA = bookRow({ name: 'Alpha Flexi Cap Fund-Reg(G)', asset: 'Equity', cat: 'Flexi Cap Fund', mv: 1 * CR, folio: '1' });
const BETA = bookRow({ name: 'Beta Balanced Advantage Fund-Reg(G)', asset: 'Hybrid', cat: 'Balanced Advantage', mv: 1 * CR, folio: '2' });
const GAMMA = bookRow({ name: 'Gamma Arbitrage Fund-Reg(G)', asset: 'Equity', cat: 'Arbitrage Fund', mv: 1 * CR, folio: '3' });
const HDFC = bookRow({ name: 'HDFC Bank', asset: 'Equity', product: 'Direct Equity', mv: 0.5 * CR, folio: '4' });
const DELTA = bookRow({ name: 'Delta Corporate Bond Fund-Reg(G)', asset: 'Debt', cat: 'Corporate Bond Fund', mv: 2 * CR, folio: '5' });
const GOLD = bookRow({ name: 'Zeta Gold ETF', asset: 'Commodity', mv: 0.5 * CR, folio: '6' });
const THETA_FOF = bookRow({ name: 'Omega Multi Manager FoF', asset: 'Equity', cat: 'FoF', mv: CR, folio: '30' });
const BOOK = [ALPHA, BETA, GAMMA, HDFC, DELTA, GOLD];

const v = (x: Value<number>): number => { assert.equal(x.kind, 'value', JSON.stringify(x)); return (x as { v: number }).v; };
const close = (a: number, b: number, what = ''): void => assert.ok(Math.abs(a - b) < 1e-9, `${what} ${a} is not ${b}`);
const sums100 = (s: LookthroughSeries): void => {
  for (const ls of [s.lines, s.shown]) close(ls.reduce((t, l) => t + v(l.pct), 0), 100, s.dimension);
};
const crOf = (s: LookthroughSeries, label: string): number => v(s.lines.find((l) => l.label === label)!.cr);

describe('look-through known answers', () => {
  const r = run(BOOK);

  test('equity: exposure, market cap, companies by ISIN with the rest on its own line', () => {
    const e = r.equity;
    close(v(e.exposure), 2.8);
    assert.deepEqual(e.marketCap.lines.map((l) => l.label), ['Large Cap', 'Small Cap']);
    close(crOf(e.marketCap, 'Large Cap'), 2.6);
    close(crOf(e.marketCap, 'Small Cap'), 0.2);
    /* KI-041: "HDFC Bank", "HDFC Bank Ltd." and "HDFC Bank Limited" are one line; TREPS and "Others" are none */
    assert.deepEqual(e.companies.lines.map((l) => [l.key, l.kind]),
      [['isin:INE040A01034', 'component'], ['isin:INE009A01021', 'component'], ['rest:not-itemised', 'not-itemised']]);
    close(v(e.companies.lines[0]!.cr), 1.6);
    close(v(e.companies.lines[1]!.cr), 1.1);
    close(v(e.companies.lines[2]!.cr), 0.1);
    close(v(e.companies.lines[0]!.pct), 57.142857142857146);
    /* Alpha 2 (TREPS and "Others" not counted), Beta 1, Gamma 1, the share 1 */
    assert.deepEqual([v(e.positions.total), v(e.positions.unique), v(e.positions.byName)], [5, 2, 0]);
    /* Bank 0.6 + 0.6 + 0.5 = 1.7; IT 0.4 + 0.7 = 1.1 */
    close(crOf(e.sectors, 'Bank'), 1.7);
    close(crOf(e.sectors, 'IT'), 1.1);
    for (const s of [e.marketCap, e.sectors, e.companies]) sums100(s);
  });

  test('effective equity: gross, hedged and net (Q-50)', () => {
    const x = r.equity.effective;
    close(v(x.gross.pctOfCmv), 2.8 / 6 * 100);
    close(v(x.hedged.cr), 0.7);
    close(v(x.net.cr), 2.1);
    close(v(x.net.pctOfCmv), 35);
    assert.equal(x.hedged.holdingIds.length, 1);
    assert.equal((x.gross.cr as { coverage?: number }).coverage, undefined, 'everything that belongs to the sleeve is covered');
  });

  test('debt: sleeve weights, the three buckets and the two lines beside them', () => {
    const d = r.debt;
    close(v(d.exposure), 2.75);
    assert.deepEqual(d.buckets.buckets.map((b) => [b.id, Math.round(v(b.cr) * 1e9) / 1e9]),
      [['high-grade', 1.885], ['unrated', 0], ['lower-grade', 0.69]]);
    assert.deepEqual(d.buckets.beside.map((b) => [b.id, Math.round(v(b.cr) * 1e9) / 1e9]), [['derivatives', 0.135], ['non-credit', 0.04]]);
    close(v(d.buckets.creditExposure), 2.575);
    close(v(d.buckets.inDefault.cr), 0.1);
    assert.equal(d.buckets.unmapped, null);
    close([...d.buckets.buckets, ...d.buckets.beside].reduce((s, b) => s + v(b.pct), 0), 100);
    close(d.buckets.buckets.reduce((s, b) => s + v(b.pctOfCredit), 0), 100);
    close(v(d.buckets.buckets[2]!.pctOfCredit), 0.69 / 2.575 * 100);
    assert.equal(d.buckets.beside[0]!.pctOfCredit.kind, 'missing');
    assert.deepEqual(d.buckets.map, { version: '2026-12-02', approved: null });
    /* Omega 0.225 + 0.8 = 1.025; Sigma Power 0.6; Government 0.225; Net Current Asset 0.3; 30% of Delta not listed = 0.6 */
    close(crOf(d.issuers, 'Omega Finance Ltd.'), 1.025);
    assert.deepEqual([d.issuers.lines.at(-1)!.kind, Math.round(v(d.issuers.lines.at(-1)!.cr) * 1e9) / 1e9], ['not-itemised', 0.6]);
    for (const s of [d.ratings, d.ratingGroups, d.sectors, d.issuers]) sums100(s);
  });

  test('coverage counts a gold fund in neither sleeve and lists it; contributors reconcile to the exposure', () => {
    close(v(r.equity.coverage.share), 1);
    close(v(r.equity.coverage.eligibleCr), 3.5);
    assert.deepEqual(r.equity.exclusions.map((x) => x.code), ['commodity']);
    assert.deepEqual(r.debt.exclusions, []);
    close(r.equity.contributors.reduce((s, c) => s + v(c.cr), 0), 2.8);
    close(r.debt.contributors.reduce((s, c) => s + v(c.pct), 0), 100);
    assert.equal(r.equity.contributors[0]!.asOn.kind, 'missing');
  });

  test('yield and duration over the funds that have them: (7.2 x 2 + 6.0 x 1) / 3 = 6.8; duration 3 on 2 of 3.45 (Beta, a hybrid without either figure, at its debt share 0.45)', () => {
    const d = run([DELTA, bookRow({ name: 'Epsilon Gilt Fund-Reg(G)', asset: 'Debt', cat: 'Gilt Fund', mv: 1 * CR, folio: '7' }), BETA]).debt;
    close(v(d.ytm.value), 6.8);
    assert.deepEqual([d.ytm.included, d.ytm.excluded, d.modifiedDuration.included, d.modifiedDuration.excluded], [2, 0, 1, 1]);
    assert.deepEqual([d.ytm.hybridIncluded, d.ytm.hybridExcluded, d.modifiedDuration.hybridIncluded, d.modifiedDuration.hybridExcluded], [0, 1, 0, 1]);
    close(v(d.modifiedDuration.value), 3);
    close((d.ytm.value as { coverage?: number }).coverage!, 3 / 3.45);
    close((d.modifiedDuration.value as { coverage?: number }).coverage!, 2 / 3.45);
  });

  test('a partly hedged sleeve: 40% of Gamma\'s 0.7 Crore of equity is 0.28 hedged; net 2.8 - 0.28 = 2.52 Crore, 42% of 6', () => {
    const items = r.items.map((x): Item => (x.h.instrumentName !== GAMMA.name ? x : { ...x, lt: { ...x.lt, equity: { ...x.lt.equity!, hedgedPct: 40 } } }));
    const x = computeEquity(items, r.cmv).effective;
    close(v(x.hedged.cr), 0.28);
    close(v(x.net.cr), 2.52);
    close(v(x.net.pctOfCmv), 42);
    close(v(x.gross.cr), 2.8);
  });
});

describe("KI-342, the owner's ruling of 3 Dec 2026: the vendor's negative rows of a hybrid scheme", () => {
  const hy = (name: string, cat = 'Equity Savings') => run([bookRow({ name, asset: 'Hybrid', cat, mv: CR, folio: '44' })]);
  const rows = (lt: { label: string; pct: number }[]) => Object.fromEntries(lt.map((x) => [x.label, Math.round(x.pct * 1e4) / 1e4]));
  test('a cash line of -4 reduces debt and cash (34 to 30), equity stays 70; the cash lines of the mixes lose it', () => {
    const r = hy('Nu Aggressive Hybrid Fund-Reg(G)');
    const lt = r.of('Nu Aggressive Hybrid Fund-Reg(G)');
    assert.deepEqual([lt.equity!.weightPct, lt.debt!.weightPct, lt.debt!.weightFrom, lt.equity!.companies[0]!.pct], [70, 30, 'rows', 70]);
    assert.deepEqual(lt.sleeveSum, { statedEquityPct: 70, statedDebtPct: 34, cashPct: -4, shortFuturesPct: 0, shortOptionsPct: 0, otherDerivativesPct: 0, rule: 'vendor-rows' });
    /* amounts of the scheme: SOV 17, cash 17 - 4 = 13, over 30 */
    assert.deepEqual(rows(lt.debt!.ratings), { SOV: 56.6667, 'Cash & Equivalent': 43.3333 });
    assert.deepEqual(rows(lt.debt!.sectors), { 'G-Sec': 56.6667, Others: 43.3333 });
    assert.deepEqual(rows(lt.debt!.issuers), { 'Government of India': 56.6667, 'Tri-Party Repo (TREPS)': 56.6667, 'Net Current Asset': -13.3333 });
    close(v(r.equity.exposure) + v(r.debt.exposure), 1, 'the two sleeves count the 1 Cr held, no more');
    assert.equal(lt.equity!.hedgedPct, 0);
    close(v(lt.resolvedPct), 100);
  });
  test('short futures -79 and a sold call -1 against 80 held: gross 80, hedged (79 + 1) / 80 = 100% from the rows, net 0; debt 101; the swap -1 its own line', () => {
    const r = hy('Pi Equity Savings Fund-Reg(G)');
    const lt = r.of('Pi Equity Savings Fund-Reg(G)');
    assert.deepEqual([lt.equity!.weightPct, lt.equity!.hedgedPct, lt.equity!.hedgedFrom, lt.debt!.weightPct, lt.debt!.weightFrom], [80, 100, 'rows', 101, 'rows']);
    assert.deepEqual(lt.equity!.companies.map((c) => c.pct), [50, 30], 'the shares held, in full (stock overlap)');
    assert.deepEqual(lt.sleeveSum, { statedEquityPct: 80, statedDebtPct: 101, cashPct: 0, shortFuturesPct: -79, shortOptionsPct: -1, otherDerivativesPct: -1, rule: 'vendor-rows' });
    close(v(r.equity.effective.gross.pctOfCmv), 80);
    close(v(r.equity.effective.hedged.pctOfCmv), 80);
    close(v(r.equity.effective.net.pctOfCmv), 0);
  });
  test('an arbitrage scheme with rows: hedged 35 / 70 = 50% from its legs, not the flag\'s 100%; net 35 of 100', () => {
    const r = hy('Chi Arbitrage Fund-Reg(G)', 'Arbitrage Fund');
    const lt = r.of('Chi Arbitrage Fund-Reg(G)');
    assert.deepEqual([lt.equity!.hedgedPct, lt.equity!.hedgedFrom, lt.debt!.weightPct, lt.debt!.weightFrom], [50, 'rows', 65, 'rows']);
    close(v(r.equity.effective.net.pctOfCmv), 35);
  });
  test('V-03 finding 1: a scheme with sold options only is netted at the provider: hedged 1.5 / 40 = 3.75%, net 38.5 of 100', () => {
    const r = hy('Kappa Hybrid Long-Short Fund-Reg(G)');
    const lt = r.of('Kappa Hybrid Long-Short Fund-Reg(G)');
    assert.deepEqual([lt.equity!.weightPct, lt.equity!.hedgedFrom, lt.debt!.weightPct, lt.sleeveSum!.shortFuturesPct, lt.sleeveSum!.shortOptionsPct], [40, 'rows', 61.5, 0, -1.5]);
    close(lt.equity!.hedgedPct, 3.75);
    close(v(r.equity.effective.net.pctOfCmv), 38.5);
    close(v(r.equity.effective.hedged.pctOfCmv), 1.5);
  });
  test('V-03 note 3: a cash row without a label for a mix (null, or not text) is taken off no line of that mix', () => {
    const rows = readNegativeRows({ cash: [[-4, null, 7, 'Net Current Asset']] })!;
    assert.deepEqual(rows.cash, [{ pct: -4, sector: null, rating: null, issuer: 'Net Current Asset' }]);
    /* stored 34, reduced 30: G-Sec and Others 17 each, nothing taken off, over 30: 56.6667 each, the mix sums to 34 / 30 */
    const mix = reduceMix([{ label: 'G-Sec', pct: 50 }, { label: 'Others', pct: 50 }], 34, 30, rows.cash, (x) => x.sector);
    assert.deepEqual(mix.map((x) => [x.label, Math.round(x.pct * 1e4) / 1e4]), [['G-Sec', 56.6667], ['Others', 56.6667]]);
    close(mix.reduce((t, x) => t + x.pct, 0), (34 / 30) * 100);
  });
  test('an arbitrage scheme whose rows list no short legs (70 + 30): the flag, 100% hedged, net 0', () => {
    const r = hy('Psi Arbitrage Fund-Reg(G)', 'Arbitrage Fund');
    const lt = r.of('Psi Arbitrage Fund-Reg(G)');
    assert.deepEqual([lt.equity!.hedgedPct, lt.equity!.hedgedFrom, lt.sleeveSum], [100, 'flag', null]);
    close(v(r.equity.effective.net.pctOfCmv), 0);
  });
  test('a total between 100 and 105 after the rows (70 + 33 - 1 = 102): not ruled, left as stored (debt 33 as stated)', () => {
    const lt = hy('Sigma Equity Savings Fund-Reg(G)').of('Sigma Equity Savings Fund-Reg(G)');
    assert.deepEqual([lt.equity!.weightPct, lt.debt!.weightPct, lt.debt!.weightFrom, lt.equity!.companies[0]!.pct], [70, 33, 'source', 50]);
    assert.deepEqual(lt.sleeveSum, { statedEquityPct: 70, statedDebtPct: 33, cashPct: -1, shortFuturesPct: 0, shortOptionsPct: 0, otherDerivativesPct: 0, rule: 'not-ruled-not-100-after-rows' });
  });
  test('a stated sum of exactly 100, and a cash line of exactly 0: no sleeveSum, debt 40 as stated', () => {
    for (const name of ['Tau Balanced Advantage Fund-Reg(G)', 'Upsilon Balanced Advantage Fund-Reg(G)']) {
      const lt = hy(name).of(name);
      assert.deepEqual([lt.equity!.weightPct, lt.debt!.weightPct, lt.debt!.weightFrom, lt.sleeveSum], [60, 40, 'source', null], name);
    }
  });
  test('no equity weight and debt 101: marked; the debt sleeve as stated', () => {
    const lt = hy('Phi Conservative Hybrid Fund-Reg(G)').of('Phi Conservative Hybrid Fund-Reg(G)');
    assert.equal(lt.equity, null);
    assert.deepEqual([lt.debt!.weightPct, lt.debt!.weightFrom], [101, 'source']);
    assert.deepEqual(lt.sleeveSum, { statedEquityPct: null, statedDebtPct: 101, cashPct: null, shortFuturesPct: null, shortOptionsPct: null, otherDerivativesPct: null, rule: 'not-ruled-debt-over-100' });
  });
  test('no rows read, stated above 100: left as stored and marked; Gamma Arbitrage keeps the flag (100% hedged)', () => {
    const b = run([BETA]).of(BETA.name);
    assert.deepEqual([b.equity!.weightPct, b.debt!.weightPct, b.debt!.weightFrom, b.sleeveSum!.rule, b.sleeveSum!.cashPct], [60, 45, 'source', 'not-ruled-over-100', null]);
    const g = run([GAMMA]).of(GAMMA.name);
    assert.deepEqual([g.debt!.weightPct, g.debt!.weightFrom, g.sleeveSum!.rule, g.equity!.hedgedPct, g.equity!.hedgedFrom], [30, 'complement', 'not-ruled-over-100', 100, 'flag']);
  });
  test('a record of 100 or less has no sleeveSum; nor has an equity scheme', () => {
    const r = run([ALPHA, bookRow({ name: 'Delta Corporate Bond Fund-Reg(G)', asset: 'Debt', cat: 'Corporate Bond Fund', mv: CR, folio: '45' })]);
    assert.deepEqual(r.hs.map((h) => r.of(h.instrumentName).sleeveSum), [null, null]);
  });
});

describe('which series fold and which never do, on the blocks (E-116, Q-47; AC-07, AC-08)', () => {
  /*   Lambda Credit Risk 5 Cr (debt 100%), Mu Diversified Equity 2 Cr (equity 100%). Every figure below is worked by hand.
   *   Debt exposure 5. Issuers 40 / 30 / 20 / 2 stay (2.0 is not under 2%); 1.5 + 1.0 + 0.5 = 3.0 fold; 5 not listed stays.
   *   Sectors: Infrastructure 1.5 folds. Ratings: SOV 1.5 folds, A1+ 2.0 stays. The seven groups never fold: SOV 1.5,
   *   AAA/A1+ 72, AA+ 26.5. Buckets: high-grade 70 + 2 + 1.5 = 73.5 (3.675 Cr), unrated 0, lower-grade 26.5 (1.325 Cr).
   *   Equity exposure 2. Market cap never folds: Large 70, Mid 28.5, Small 1.5. Sectors: top ten, Media 1.5 + Textiles 0.5
   *   = 2.0 in "Other sectors". Companies: top twenty of 4% each, 21 and 22 = 8% in "Other companies", 12% not listed. */
  const LAMBDA = bookRow({ name: 'Lambda Credit Risk Fund-Reg(G)', asset: 'Debt', cat: 'Credit Risk Fund', mv: 5 * CR, folio: '40' });
  const MU = bookRow({ name: 'Mu Diversified Equity Fund-Reg(G)', asset: 'Equity', cat: 'Flexi Cap Fund', mv: 2 * CR, folio: '41' });
  const r = run([LAMBDA, MU]);
  const shown = (s: LookthroughSeries): unknown[] => s.shown.map((l) => [l.label, l.kind, Math.round(v(l.pct) * 1e9) / 1e9]);
  const folded = (s: LookthroughSeries): unknown => s.folded && [s.folded.count, Math.round(v(s.folded.pct) * 1e9) / 1e9, s.folded.keys];

  test('debt issuers, sectors and detailed ratings fold under 2% of the debt exposure, with the keys listed', () => {
    const d = r.debt;
    close(v(d.exposure), 5);
    assert.deepEqual(d.issuers.rule, { kind: 'under', thresholdPct: 2 });
    assert.deepEqual(shown(d.issuers), [
      ['Lambda Issuer A Ltd.', 'component', 40], ['Lambda Issuer B Ltd.', 'component', 30], ['Lambda Issuer C Ltd.', 'component', 20],
      ['Lambda Issuer D Ltd.', 'component', 2], ['Other issuers under 2%', 'folded', 3], ['Issuers the source does not list', 'not-itemised', 5]]);
    assert.deepEqual(folded(d.issuers), [3, 3, ['Lambda Issuer E Ltd.', 'Lambda Issuer F Ltd.', 'Lambda Issuer G Ltd.']]);
    assert.equal(d.issuers.lines.length, 8);
    assert.deepEqual(shown(d.sectors), [['Finance', 'component', 60], ['Power', 'component', 38.5], ['Other sectors under 2%', 'folded', 1.5]]);
    assert.deepEqual(folded(d.sectors), [1, 1.5, ['Infrastructure']]);
    assert.deepEqual(d.ratings.rule, { kind: 'under', thresholdPct: 2 });
    assert.deepEqual(shown(d.ratings), [['AAA', 'component', 70], ['AA+', 'component', 26.5], ['A1+', 'component', 2], ['Other ratings under 2%', 'folded', 1.5]]);
    assert.deepEqual(folded(d.ratings), [1, 1.5, ['SOV']]);
    for (const s of [d.issuers, d.sectors, d.ratings]) sums100(s);
  });

  test('the seven rating groups and the three buckets never fold', () => {
    const d = r.debt;
    assert.deepEqual(d.ratingGroups.rule, { kind: 'none' });
    assert.equal(d.ratingGroups.folded, null);
    assert.deepEqual(shown(d.ratingGroups), [['SOV', 'component', 1.5], ['AAA/A1+', 'component', 72], ['AA+', 'component', 26.5]]);
    assert.deepEqual(d.buckets.buckets.map((b) => [b.id, Math.round(v(b.cr) * 1e9) / 1e9, Math.round(v(b.pct) * 1e9) / 1e9]),
      [['high-grade', 3.675, 73.5], ['unrated', 0, 0], ['lower-grade', 1.325, 26.5]]);
  });

  test('equity: market cap never folds; sectors and companies are top lists of ten and twenty', () => {
    const e = r.equity;
    close(v(e.exposure), 2);
    assert.deepEqual(e.marketCap.rule, { kind: 'none' });
    assert.equal(e.marketCap.folded, null);
    assert.deepEqual(shown(e.marketCap), [['Large Cap', 'component', 70], ['Mid Cap', 'component', 28.5], ['Small Cap', 'component', 1.5]]);
    assert.deepEqual(e.sectors.rule, { kind: 'top', limit: 10 });
    assert.deepEqual(shown(e.sectors), [['Bank', 'component', 30], ['IT', 'component', 20], ['Finance', 'component', 11], ['FMCG', 'component', 9],
      ['Pharma', 'component', 8], ['Auto', 'component', 6], ['Power', 'component', 5], ['Metals', 'component', 4], ['Cement', 'component', 3],
      ['Telecom', 'component', 2], ['Other sectors', 'folded', 2]]);
    assert.deepEqual(folded(e.sectors), [2, 2, ['Media', 'Textiles']]);
    assert.deepEqual(e.companies.rule, { kind: 'top', limit: 20 });
    assert.equal(e.companies.shown.length, 22);
    assert.deepEqual(shown(e.companies).slice(19), [['Mu Company 20 Ltd.', 'component', 4], ['Other companies', 'folded', 8],
      ['Cash and other assets the source does not list by company', 'not-itemised', 12]]);
    assert.deepEqual(folded(e.companies), [2, 8, [e.companies.lines[20]!.key, e.companies.lines[21]!.key]]);
    assert.deepEqual(e.companies.lines.slice(20, 22).map((l) => l.label), ['Mu Company 21 Ltd.', 'Mu Company 22 Ltd.']);
    for (const s of [e.marketCap, e.sectors, e.companies]) sums100(s);
  });

  test('a hedge of -8% in the rating detail is never folded: 1 Cr Xi gives SOV 60, AAA 30, AA+ 15, -8, and 1.5 + 1.5 = 3 folded', () => {
    const d = run([bookRow({ name: 'Xi Dynamic Bond Fund-Reg(G)', asset: 'Debt', cat: 'Dynamic Bond', mv: CR, folio: '42' })]).debt;
    assert.deepEqual(shown(d.ratings), [['SOV', 'component', 60], ['AAA', 'component', 30], ['AA+', 'component', 15], ['Other ratings under 2%', 'folded', 3],
      [NOT_RATINGS, 'not-itemised', -8]]); // CR-0040 (item 1): derivatives are no credit rating
    assert.deepEqual(folded(d.ratings), [2, 3, ['A1+', 'Cash & Equivalent']]);
    sums100(d.ratings);
    /* the buckets: high-grade 60 + 30 + 1.5 + 1.5 = 93, lower-grade 15; beside them derivatives -8 */
    assert.deepEqual(d.buckets.buckets.map((b) => Math.round(v(b.cr) * 1e9) / 1e9), [0.93, 0, 0.15]);
    close(v(d.buckets.beside[0]!.cr), -0.08);
  });

  test('company weights above 100%: 1 Cr Omicron, 60 + 42.5; the rest line is -2.5% and is not called cash', () => {
    const e = run([bookRow({ name: 'Omicron Index Fund-Reg(G)', asset: 'Equity', cat: 'Index Funds', mv: CR, folio: '43' })]).equity;
    assert.deepEqual(shown(e.companies).slice(2), [['The source\'s company weights add up to more than the equity exposure', 'not-itemised', -2.5]]);
    assert.equal(e.companies.lines[2]!.key, 'rest:not-itemised');
    close(v(e.companies.lines[2]!.cr), -0.025);
    sums100(e.companies);
    /* a positive rest keeps its label: the 12% Mu does not list by company */
    assert.equal(r.equity.companies.lines.at(-1)!.label, 'Cash and other assets the source does not list by company');
  });
});

describe('a holding explained in part (contract I-33 resolvedPct; AC-10, M12b)', () => {
  test('1 Cr share and a 4 Cr fund of funds of which 60% is resolved, all equity: covered 1 + 2.4 of 5 = 68%, exposure 3.4', () => {
    const r = run([{ ...HDFC, mv: CR }, { ...THETA_FOF, mv: 4 * CR }]);
    assert.equal(r.of(THETA_FOF.name).resolvedPct.kind, 'missing', 'today a fund of funds is not resolved: never 100');
    close(v(r.of('HDFC Bank').resolvedPct), 100);
    const part = (resolvedPct: Value<number>): ReturnType<typeof computeEquity> => computeEquity(r.items.map((x): Item => (x.h.instrumentName !== THETA_FOF.name ? x : {
      ...x, lt: { ...x.lt, provider: 'fof', resolvedPct, exclusions: [], via: ['wrapper'],
        equity: { weightPct: 60, marketCap: [{ label: 'Large Cap', pct: 100 }], sectors: [{ label: 'IT', pct: 100 }], companies: [], hedgedPct: 0 } },
    })), r.cmv);
    const e = part(present(60, 'pct', { sources: [], method: 'test' }));
    close(v(e.exposure), 3.4);
    close(v(e.coverage.coveredCr), 3.4);
    close(v(e.coverage.eligibleCr), 5);
    close(v(e.coverage.share), 0.68);
    assert.equal(e.coverage.by, 'market-value');
    close((e.effective.gross.pctOfCmv as { coverage?: number }).coverage!, 0.68);
    /* how much is resolved is not known: the holding covers nothing, 1 of 5 */
    close(v(part({ kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'test' }).coverage.share), 0.2);
  });
});

describe('findings of the financial review of 4fcbee8', () => {
  const THETA = bookRow({ name: 'Theta Commodities Fund-Reg(G)', asset: 'Equity', cat: 'Thematic', mv: 2 * CR, folio: '20' });

  test('F1: an equity fund of commodity companies is looked through: 1 Cr share + 2 Cr fund = 100% equity', () => {
    const r = run([{ ...HDFC, mv: CR }, THETA]);
    close(v(r.equity.exposure), 3);
    close(v(r.equity.effective.gross.pctOfCmv), 100);
    assert.deepEqual(r.equity.exclusions, []);
    /* F9: two spellings of a sector that differ by spaces are one line, 2 Cr */
    close(crOf(r.equity.sectors, 'Iron & Steel'), 2);
    /* the same fund called Commodity by the base file is a commodity; a fund nothing is known about is said to be uncovered */
    assert.equal(run([{ ...THETA, asset: 'Commodity' }]).of(THETA.name).exclusions[0]!.code, 'commodity');
    assert.equal(run([{ ...THETA, name: 'Iota Gold Fund' }]).of('Iota Gold Fund').exclusions[0]!.code, 'scheme-not-in-analytics');
  });

  test('F2: a gold fund of funds is a commodity, not uncovered equity: coverage 1', () => {
    for (const asset of ['Commodity', 'Equity']) {
      const r = run([{ ...HDFC, mv: CR }, bookRow({ name: 'Iota Gold ETF FOF-Reg(G)', asset, cat: 'Gold FoF', mv: 3 * CR, folio: '21' })]);
      close(v(r.equity.coverage.share), 1);
      assert.deepEqual(r.equity.exclusions.map((x) => x.code), ['commodity']);
    }
  });

  test('D1 (delta review): an equity fund of funds of gold mining companies is uncovered equity, never a commodity', () => {
    const FOF = bookRow({ name: 'Rho World Gold Mining Overseas Equity Omni FoF-Reg(G)', asset: 'Equity', cat: 'FoF', mv: 3 * CR, folio: '24' });
    const r = run([{ ...HDFC, mv: CR }, FOF]);
    assert.deepEqual(r.equity.exclusions.map((x) => x.code), ['fund-of-funds']);
    close(v(r.equity.coverage.share), 0.25);
    close(v(r.equity.effective.gross.pctOfCmv), 25);
    assert.equal(run([FOF]).equity.effective.gross.pctOfCmv.kind, 'missing');
  });

  test('D2, D3 (delta review): an overseas share without an Indian namesake has its record; a sector is one label on both sides', () => {
    const r = run([bookRow({ name: 'Microsoft Corp', asset: 'Equity', product: 'Direct Equity', mv: CR, folio: '25' }), bookRow({ name: 'Ankit Gold Ltd.', asset: 'Equity', product: 'Direct Equity', mv: CR, folio: '26' }), THETA]);
    assert.deepEqual([r.of('Microsoft Corp').provider, r.of('Microsoft Corp').equity!.sectors[0]!.label], ['direct-equity', 'IT']);
    close(v(r.equity.coverage.share), 1);
    /* Ankit 1 + Theta 2 */
    close(crOf(r.equity.sectors, 'Iron & Steel'), 3);
  });

  test('F3: a directly held overseas share never takes its Indian namesake', () => {
    const r = run([bookRow({ name: 'Cummins Inc', asset: 'Equity', product: 'Direct Equity', mv: CR, folio: '22' }), bookRow({ name: 'Cummins India Ltd.', asset: 'Equity', product: 'Direct Equity', mv: CR, folio: '23' })]);
    assert.deepEqual(r.of('Cummins Inc').exclusions.map((x) => x.code), ['stock-not-in-reference']);
    assert.equal(r.of('Cummins India Ltd.').equity!.companies[0]!.key, 'isin:INE298A01020');
  });

  test('F4: every effective equity figure says that an equity scheme counts whole', () => {
    const x = run(BOOK).equity.effective;
    for (const a of [x.gross, x.hedged, x.net]) assert.match((a.pctOfCmv as { prov: { method: string } }).prov.method, /an equity scheme counted whole, its cash included/);
  });

  test('F5: a negative holding: no share of the market value, coverage by number (1 of 2), the Crore figure stays', () => {
    const r = run([{ ...HDFC, mv: CR }, { ...ALPHA, mv: -0.6 * CR }]);
    assert.deepEqual(r.equity.exclusions.map((x) => x.code), ['value-not-positive']);
    close(v(r.equity.coverage.share), 0.5);
    assert.equal(r.equity.coverage.by, 'holdings');
    assert.match((r.equity.coverage.share as { prov: { method: string } }).prov.method, /by number/);
    close(v(r.equity.effective.gross.cr), 1);
    assert.equal((r.equity.effective.gross.pctOfCmv as { status: string }).status, 'INSUFFICIENT EVIDENCE');
  });
});

describe('look-through: what is missing is said, never 0', () => {
  test('a covered and an uncovered equity fund: coverage 1 of 3 Crore, and the effective equity carries it', () => {
    const r = run([ALPHA, bookRow({ name: 'Kappa Midcap Fund-Reg(G)', asset: 'Equity', mv: 2 * CR, folio: '8' })]);
    close(v(r.equity.coverage.share), 1 / 3);
    assert.deepEqual(r.equity.exclusions.map((x) => [x.code, x.reason]), [['scheme-not-in-analytics', 'The scheme is not in the analytics file of its asset class']]);
    close((r.equity.effective.gross.pctOfCmv as { coverage?: number }).coverage!, 1 / 3);
    assert.equal(r.debt.exposure.kind, 'missing');
    assert.equal((r.debt.exposure as { status: string }).status, 'NOT APPLICABLE');
    assert.deepEqual(r.debt.issuers.lines, []);
    assert.ok(r.debt.buckets.buckets.every((b) => b.cr.kind === 'missing'));
  });

  test('no covered equity holding: missing, not 0; a book with none at all: a real 0', () => {
    const none = run([bookRow({ name: 'Kappa Midcap Fund-Reg(G)', asset: 'Equity', mv: 2 * CR, folio: '8' })]).equity;
    assert.deepEqual([none.exposure.kind, none.effective.gross.pctOfCmv.kind, none.positions.unique.kind], ['missing', 'missing', 'missing']);
    const debtOnly = run([DELTA]).equity;
    assert.equal(v(debtOnly.effective.net.pctOfCmv), 0);
  });

  test('the reason of each exclusion', () => {
    const code = (p: Partial<BookRow> & { name: string; asset: string }): string[] => {
      const r = run([bookRow({ mv: CR, folio: '9', ...p }), DELTA]);
      return r.of(p.name).exclusions.map((x) => `${x.sleeve}:${x.code}${x.detail ? `:${x.detail}` : ''}`);
    };
    assert.deepEqual(code({ name: 'Alpha Flexi Cap Fund-Reg(G)', asset: 'Equity', cat: 'Fund of Funds' }), ['equity:fund-of-funds']);
    assert.deepEqual(code({ name: 'Unknown Share Ltd.', asset: 'Equity', product: 'Direct Equity' }), ['equity:stock-not-in-reference']);
    assert.deepEqual(code({ name: 'Some Long Short Fund', asset: 'Hybrid', product: 'SIF' }), ['equity:class-without-data:SIF', 'debt:class-without-data:SIF']);
    assert.deepEqual(code({ name: 'Some Credit AIF', asset: 'Debt', product: 'AIF' }), ['debt:class-covers-equity-only:AIF']);
    assert.deepEqual(code({ name: 'Nothing Like It Fund', asset: '' }), ['equity:asset-class-unknown']);
  });

  test('product class is never crossed: the PMS record serves the PMS holding only (CLAUDE.md rule 4)', () => {
    const pms = run([bookRow({ name: 'Sigma Value PMS', asset: 'Equity', product: 'PMS', mv: CR }), DELTA]).of('Sigma Value PMS');
    assert.deepEqual([pms.provider, pms.sourceKey], ['equity-vendor', 'Sigma Value PMS']);
    const mf = run([bookRow({ name: 'Sigma Value PMS', asset: 'Equity', product: 'Mutual Funds', mv: CR }), DELTA]).of('Sigma Value PMS');
    assert.equal(mf.provider, 'none');
  });

  test('a blank asset class is not read as Equity (OD-7): the record of the scheme decides', () => {
    const lt = run([{ ...DELTA, asset: '' }]).of('Delta Corporate Bond Fund-Reg(G)');
    assert.deepEqual([lt.provider, lt.expected, lt.equity], ['debt-vendor', ['debt'], null]);
  });

  test('an uploaded statement beats the embedded record of the same scheme, and says so', () => {
    const own = { 'Sigma Value PMS Statement': { pcls: 'PMS', uploaded: true, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Ltd.', 100, 'Large Cap']] } };
    const c = buildLookthroughContext({ EQUITY_ANALYTICS: { ...EQUITY, ...own }, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: DEBT, STOCK_INFO, STOCK_RET, MF_PERF, asOn: {} }, match);
    const h = run([bookRow({ name: 'Sigma Value PMS Statement', asset: 'Equity', product: 'PMS', mv: CR })]).hs[0]!;
    const lt = lookthroughOf(h, c);
    assert.deepEqual([lt.provider, lt.sourceKey], ['soa-upload', 'Sigma Value PMS Statement']);
  });
});

describe("a sovereign gold bond is a commodity, excluded by design, never data not found", () => {
  const REASON = 'Sovereign gold bond: a commodity, excluded by design';
  test('by its name, under the sleeve of its route; by its product; as a listed bond; a gold mining fund is no gold bond', () => {
    const r = run([
      bookRow({ name: 'Sovereign Gold Bond 2.50% 2031', asset: 'Debt', mv: CR, folio: '51' }),
      bookRow({ name: 'Sample Series IV 2030', asset: 'Debt', product: 'Sovereign Gold Bond', mv: CR, folio: '52' }),
      bookRow({ name: 'SGB 2.50% 2032 Tranche I', asset: 'Equity', product: 'Direct Equity', mv: CR, folio: '53' }),
      bookRow({ name: 'Rho World Gold Mining Overseas Equity Omni FoF-Reg(G)', asset: 'Equity', cat: 'FoF', mv: CR, folio: '54' }),
    ]);
    const ex = (name: string) => r.of(name);
    for (const [name, sleeve] of [['Sovereign Gold Bond 2.50% 2031', 'debt'], ['Sample Series IV 2030', 'debt'], ['SGB 2.50% 2032 Tranche I', 'equity']] as const) {
      const lt = ex(name);
      assert.deepEqual([lt.expected, lt.exclusions.map((e) => [e.sleeve, e.code])], [[], [[sleeve, 'commodity']]], name);
    }
    assert.deepEqual(r.debt.exclusions.map((e) => [e.code, e.reason]), [['commodity', REASON], ['commodity', REASON]]);
    assert.deepEqual(r.equity.exclusions.map((e) => [e.code, e.reason]), [['commodity', REASON], ['fund-of-funds', 'Fund of funds: its underlying funds are not looked through']]);
    close(v(r.debt.coverage.eligibleCr), 0, 'a gold bond is outside the debt look-through, not uncovered debt');
  });
});
