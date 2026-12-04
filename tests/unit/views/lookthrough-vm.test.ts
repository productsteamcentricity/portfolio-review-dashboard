// covers: E-33 E-34 E-35 E-36 E-37 E-39 E-115 E-116 E-134 AC-02 AC-07 AC-08 KI-342 M4
// The equity, debt and allocation view-models (plan M4b, piece V1) on book K and the plan's other books, checked on the
// PRINTED text against figures worked out by hand (Crore). Nothing here comes from the engine or the legacy page.
//
// Book K: Alpha 1 (equity), Beta 1 (hybrid 60 + 40), Gamma 1 (arbitrage 70, debt by complement 30, flag), HDFC Bank share
// 0.5, Delta 2 (debt), gold ETF 0.5; total 6.
//   equity 1 + 0.6 + 0.7 + 0.5 = 2.8: gross 2.8 / 6 = 46.67%, hedged 0.7 / 6 = 11.67%, net 2.1 / 6 = 35.00%
//   debt 0.4 + 0.3 + 2.0 = 2.7: bucket 1 0.16 + 0.04 + 0.12 + 0.18 + 1.2 + 0.16 = 1.86 (68.89%), unrated 0, bucket 3
//   0.08 + 0.5 + 0.1 = 0.68 (25.19%); derivatives 0.12 (4.44%), non-credit 0.04 (1.48%); in default 0.1 (3.70%)
//   allocation (the owner's ruling of 3 Dec 2026, flag-hedged "As debt and cash"): net 2.1 + debt 2.7 + 0.7 = 3.4 + other 0 +
//   not looked through 0.5 = 6.0 (35.00 + 56.67 + 0 + 8.33 = 100.00)
//
// Book H (allocation with hybrid and arbitrage funds; 4.5): Nu aggressive hybrid 1 (70 held, debt 34 less cash 4 = 30),
// Chi arbitrage 1 (70 held, short futures -35, debt 65), Psi arbitrage 1 (70 + 30, no legs: the flag), Pi equity savings 1
// (80 held, short futures -79, sold call -1, debt 101, swap -1), gold 0.5.
//   gross 0.7 + 0.7 + 0.7 + 0.8 = 2.9 (64.44%); short futures -0.35 - 0.79 = -1.14 (-25.33%); sold options -0.01 (-0.22%)
//   net 2.9 - 1.14 - 0.01 - 0.7 (flag) = 1.05 (23.33%); debt 0.3 + 0.65 + 0.3 + 1.01 = 2.26 plus the flag-hedged 0.7
//   "As debt and cash" = 2.96 (65.78%); other -0.01 (-0.22%); not looked through 0.5 (11.11%); 1.05 + 2.96 - 0.01 + 0.5 = 4.5

import { describe, test } from 'node:test';
import path from 'node:path';
import { REPO } from '../../helpers/sheetjs.ts';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { LookthroughSeries, ScopeLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { LtRow, LtTable } from '../../../app/src/views/lookthrough-vm.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, lookthroughOf, type Block } from '../../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../../app/src/engine/lookthrough/block.ts';
import { computeEquity } from '../../../app/src/engine/lookthrough/equity.ts';
import { computeDebt } from '../../../app/src/engine/lookthrough/debt.ts';
import { exclusionKind, scopeAllocation, seriesTotal, sleeveExcess, topShare } from '../../../app/src/engine/lookthrough/figures.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { present } from '../../../app/src/engine/value.ts';
import { MISSING_MARKER as M } from '../../../app/src/config/formats.ts';
import { allocationVM, debtVM, equityVM, LT_DEBT_RECONCILE, LT_NOTES, lookthroughTable } from '../../../app/src/views/lookthrough.ts';
import { BLANK_MARKET_CAP, BLANK_SECTOR, exclusionReason, NO_WEIGHTS_DETAIL, VALUE_MISSING_DETAIL } from '../../../app/src/engine/lookthrough/provider.ts';

const CR = 1e7;
const xlsx = loadSheetJS();
const eq = (weight: number, stocks: unknown[], sector: Record<string, number> = { Bank: 100 }) => ({ weight, mcap: { 'Large Cap': 100 }, sector, stocks });
const cashDebt = (weight: number) => ({ weight, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 100 }, issuer: { 'Net Current Asset': 100 } });
const EQUITY: Block = {
  'Alpha Flexi Cap Fund-Reg(G)': {
    mcap: { 'Large Cap': 80, 'Small Cap': 20 }, sector: { Bank: 60, IT: 40 },
    stocks: [['HDFC Bank Ltd.', 50, 'Large Cap'], ['Infosys Ltd.', 40, 'Large Cap'], ['Tri-Party Repo (TREPS)', 5, ''], ['Others', 3, 'Others']],
  },
  'Omicron Index Fund-Reg(G)': { mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['Omicron Company A Ltd.', 60, 'Large Cap'], ['Omicron Company B Ltd.', 42.5, 'Large Cap']] },
  'Mu Diversified Equity Fund-Reg(G)': {
    mcap: { 'Large Cap': 100 }, sector: { Bank: 30, IT: 20, Finance: 11, FMCG: 9, Pharma: 8, Auto: 6, Power: 5, Metals: 4, Cement: 3, Telecom: 2, Media: 1.5, Textiles: 0.5 },
    stocks: [['Infosys Ltd.', 50, 'Large Cap']],
  },
};
const HYBRID: Block = {
  'Beta Balanced Advantage Fund-Reg(G)': {
    eq: eq(60, [['HDFC Bank Limited', 60, 'Large Cap']]),
    db: { weight: 40, sector: { 'G-Sec': 100 }, rating: { SOV: 40, 'Cash & Equivalent': 10, Derivatives: 30, 'AA+': 20 }, issuer: { 'Government of India': 50, 'Omega Finance Ltd.': 50 } },
  },
  'Gamma Arbitrage Fund-Reg(G)': {
    eq: eq(70, [['Infosys Ltd.', 70, 'Large Cap']], { IT: 100 }),
    db: { weight: 100, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 40, 'A1+': 60 }, issuer: { 'Net Current Asset': 100 } },
  },
  'Nu Aggressive Hybrid Fund-Reg(G)': { eq: eq(70, [['HDFC Bank Ltd.', 70, 'Large Cap']]), db: cashDebt(34) },
  'Chi Arbitrage Fund-Reg(G)': { eq: eq(70, [['Infosys Ltd.', 70, 'Large Cap']], { IT: 100 }), db: cashDebt(65) },
  'Psi Arbitrage Fund-Reg(G)': { eq: eq(70, [['Infosys Ltd.', 70, 'Large Cap']], { IT: 100 }), db: cashDebt(30) },
  'Pi Equity Savings Fund-Reg(G)': { eq: eq(80, [['HDFC Bank Ltd.', 50, 'Large Cap'], ['Infosys Ltd.', 30, 'Large Cap']]), db: cashDebt(101) },
  /* legs of 70.5 against 70 held: net -0.5 (V-02 finding 3) */
  'Rho Arbitrage Fund-Reg(G)': { eq: eq(70, [['Infosys Ltd.', 70, 'Large Cap']], { IT: 100 }), db: cashDebt(100.5) },
  /* W-23 family: gross 68.86, legs -69.12, debt 100.25 (adds to 99.99, ruled within 0.02) */
  'Tau Arbitrage Fund-Reg(G)': { eq: eq(68.86, [['Infosys Ltd.', 68.86, 'Large Cap']], { IT: 100 }), db: cashDebt(100.25) },
  /* the same legs in a scheme that is not arbitrage: not floored (W-23) */
  'Sigma Equity Savings Fund-Reg(G)': { eq: eq(70, [['Infosys Ltd.', 70, 'Large Cap']], { IT: 100 }), db: cashDebt(100.5) },
  /* plan condition 1: the three outcomes of 1 Crore of a 62 + 42 record */
  'Nu Stated Hybrid Fund-Reg(G)': { eq: eq(62, [['HDFC Bank Ltd.', 62, 'Large Cap']]), db: cashDebt(42) },
  'Nu Capped Hybrid Fund-Reg(G)': { eq: eq(62, [['HDFC Bank Ltd.', 62, 'Large Cap']]), db: cashDebt(38) },
  'Nu Scaled Hybrid Fund-Reg(G)': { eq: eq(59.62, [['HDFC Bank Ltd.', 59.62, 'Large Cap']]), db: cashDebt(40.38) },
  /* W-29 condition 4: a record that gives neither sleeve a weight */
  'Omega Weightless Hybrid Fund-Reg(G)': {},
};
const HYBRID_ROWS: Block = {
  'Nu Aggressive Hybrid Fund-Reg(G)': { asOn: '2026-10-31', cash: [[-4, 'Others', 'Cash & Equivalent', 'Net Current Asset']] },
  'Chi Arbitrage Fund-Reg(G)': { asOn: '2026-10-31', futures: [['INE009A01021', -35]] },
  'Psi Arbitrage Fund-Reg(G)': { asOn: '2026-10-31' },
  'Pi Equity Savings Fund-Reg(G)': {
    asOn: '2026-10-31', futures: [['INE040A01034', -50], ['INE009A01021', -29]],
    other: [['option-written-call', -1, 'INE009A01021'], ['interest-rate-swap', -1, null]],
  },
  'Rho Arbitrage Fund-Reg(G)': { asOn: '2026-10-31', futures: [['INE009A01021', -70.5]] },
  'Sigma Equity Savings Fund-Reg(G)': { asOn: '2026-10-31', futures: [['INE009A01021', -70.5]] },
  'Tau Arbitrage Fund-Reg(G)': { asOn: '2026-10-31', futures: [['INE009A01021', -69.12]] },
};
const DEBT: Block = {
  'Delta Corporate Bond Fund-Reg(G)': {
    sector: { Finance: 70, 'G-Sec': 30 }, rating: { AAA: 60, 'AA+': 25, D: 5, 'Cash & Equivalent': 8, 'Mutual Fund Units': 2 },
    issuer: { 'Omega Finance Ltd.': 40, 'Sigma Power Ltd.': 30 },
  },
  'Lambda Credit Risk Fund-Reg(G)': {
    sector: { Finance: 100 }, rating: { AAA: 100 },
    issuer: { 'Lambda Issuer A Ltd.': 40, 'Lambda Issuer B Ltd.': 30, 'Lambda Issuer C Ltd.': 20, 'Lambda Issuer D Ltd.': 2, 'Lambda Issuer E Ltd.': 1.5, 'Lambda Issuer F Ltd.': 1, 'Lambda Issuer G Ltd.': 0.5 },
  },
  /* a negative line in a debt mix, as the vendor's net current assets (V-02 finding 2) */
  'Xi Dynamic Bond Fund-Reg(G)': { sector: { Finance: 121.1, Others: -21.1 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } },
};
const keys = [...Object.keys(EQUITY), ...Object.keys(HYBRID), ...Object.keys(DEBT)];
const MF_PERF: Block = {
  ...Object.fromEntries(keys.map((k) => [k, {}])),
  'Delta Corporate Bond Fund-Reg(G)': { debt: { YTM: 7.2, ModDur: 3 } }, 'Epsilon Gilt Fund-Reg(G)': { debt: { YTM: 6, ModDur: null } },
  'Kappa Midcap Fund-Reg(G)': {},
};
const STOCK_RET: Block = { 'hdfc bank': { isin: 'INE040A01034', n: 'HDFC Bank Ltd.' }, infosys: { isin: 'INE009A01021', n: 'Infosys Ltd.' } };
/* W-29 condition 4: a share whose market cap and sector the reference leaves blank */
const STOCK_INFO: Block = { 'hdfc bank': ['Large Cap', 'Bank'], infosys: ['Large Cap', 'IT'], 'blankline': ['', ' '] };
const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const ctx = buildLookthroughContext({ EQUITY_ANALYTICS: EQUITY, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: DEBT, STOCK_INFO, STOCK_RET, MF_PERF, HYBRID_ROWS, asOn: {} }, match);

function holdings(book: readonly BookRow[]) {
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  return { loaded, hs: resolveHoldings(loaded.base.holdings, match).holdings };
}
/** One scope of the whole book (only the parts the views read). */
function scopeOf(book: readonly BookRow[], treatment?: 'withheld' | 'flagged'): ScopeLookthrough {
  const hs = holdings(book).hs.filter((h) => h.inclusion.status === 'included');
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, ctx)] as const)));
  const cmv = present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' });
  return {
    equity: computeEquity(items, cmv), debt: computeDebt(items, committedRatingMap(), MF_PERF), allocation: scopeAllocation(items, cmv, treatment),
  } as ScopeLookthrough;
}
const O = { unit: 'crore' as const };
const DASHES = new RegExp(`[${String.fromCharCode(0x2013, 0x2014)}]`);
let folio = 0;
const row = (name: string, asset: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset, mv: cr * CR, folio: `K${++folio}`, ...over });
const ALPHA = row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1, { cat: 'Flexi Cap Fund' });
const BETA = row('Beta Balanced Advantage Fund-Reg(G)', 'Hybrid', 1, { cat: 'Balanced Advantage' });
const GAMMA = row('Gamma Arbitrage Fund-Reg(G)', 'Equity', 1, { cat: 'Arbitrage Fund' });
const HDFC = row('HDFC Bank', 'Equity', 0.5, { product: 'Direct Equity' });
const DELTA = row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 2, { cat: 'Corporate Bond Fund' });
const GOLD = row('Zeta Gold ETF', 'Commodity', 0.5);
const BOOK_K = [ALPHA, BETA, GAMMA, HDFC, DELTA, GOLD];
const hybrid = (name: string, cat = 'Equity Savings', cr = 1) => row(name, 'Hybrid', cr, { cat });
const BOOK_H = [hybrid('Nu Aggressive Hybrid Fund-Reg(G)', 'Aggressive Hybrid'), hybrid('Chi Arbitrage Fund-Reg(G)', 'Arbitrage Fund'),
  hybrid('Psi Arbitrage Fund-Reg(G)', 'Arbitrage Fund'), hybrid('Pi Equity Savings Fund-Reg(G)'), GOLD];

const texts = (t: LtTable): string[][] => t.rows.map((r) => [r.label, r.pct.display.text]);
const pctOf = (rows: readonly LtRow[], keyEnd: string): string => rows.find((r) => r.key.endsWith(keyEnd))!.pct.display.text;
const pctNotes = (rows: readonly LtRow[], keyEnd: string): string[] => rows.find((r) => r.key.endsWith(keyEnd))!.pct.notes;
const crOf = (rows: readonly LtRow[], keyEnd: string): string => rows.find((r) => r.key.endsWith(keyEnd))!.cr.display.text;

describe('look-through views on book K: the printed figures', () => {
  const s = scopeOf(BOOK_K);
  const e = equityVM(s, O);
  const d = debtVM(s, O);

  test('equity: exposure 2.80; gross 46.67%, hedged 11.67%, net 35.00%; coverage 100.00% of 3.50 Crore', () => {
    assert.equal(e.exposure.display.text, '2.80');
    assert.deepEqual(e.effective.map((r) => [r.cr.display.text, r.pct.display.text]), [['2.80', '46.67%'], ['0.70', '11.67%'], ['2.10', '35.00%']]);
    assert.equal(e.coverage.text, '100.00% of 3.50 Crore');
    assert.ok(e.effective.every((r) => r.flags.includes('default') && r.pct.notes.includes('lt-default-whole')));
  });

  test('market cap 92.86 / 7.14; sectors 60.71 / 39.29; companies 57.14, 39.29 and 3.57 not listed; 5 positions, 2 companies', () => {
    assert.deepEqual(texts(e.marketCap), [['Large Cap', '92.86%'], ['Small Cap', '7.14%']]);
    assert.deepEqual(texts(e.sectors), [['Bank', '60.71%'], ['IT', '39.29%']]);
    assert.deepEqual(texts(e.companies), [['HDFC Bank Ltd.', '57.14%'], ['Infosys Ltd.', '39.29%'], ['Cash and other assets the source does not list by company', '3.57%']]);
    assert.equal(e.companies.total!.pct.display.text, '100.00%');
    assert.deepEqual([e.positions.total.display.text, e.positions.unique.display.text], ['5', '2']);
  });

  test('debt: exposure 2.70; buckets 68.89, 0.00, 25.19; derivatives 4.44, non-credit 1.48; total 100.00; in default 3.70', () => {
    assert.equal(d.exposure.display.text, '2.70');
    assert.deepEqual(d.buckets.rows.map((r) => r.pct.display.text), ['68.89%', '0.00%', '25.19%', '4.44%', '1.48%']);
    assert.equal(d.buckets.total!.pct.display.text, '100.00%');
    assert.equal(d.inDefault.pct.display.text, '3.70%');
    assert.ok(d.buckets.rows.every((r) => r.flags.includes('default')), 'Q-46: the map is a default');
  });

  test('included holdings add to 2.80 and 2.70; the gold ETF is left out by design with the engine\'s sentence', () => {
    assert.equal(e.contributorsTotal.display.text, '2.80');
    assert.equal(d.contributorsTotal.display.text, '2.70');
    assert.deepEqual(e.exclusions.byDesign.map((x) => [x.cmv.display.text, x.reason]), [['0.50', 'Commodity: outside the equity and debt look-through by design']]);
    assert.equal(e.exclusions.noData.length, 0);
  });

  test('allocation: net 35.00 + debt and cash 56.67 (0.70 flag-hedged inside, noted) + 0.00 + 8.33 = 100.00; gross 46.67 beside', () => {
    const a = allocationVM(s, O);
    assert.deepEqual(a.rows.map((r) => [r.label, r.cr.display.text, r.pct.display.text]), [
      ['Equity, net', '2.10', '35.00%'], ['Debt and cash', '3.40', '56.67%'], ['Other derivatives (swaps and others)', '0.00', '0.00%'],
      ['Not looked through', '0.50', '8.33%'],
    ]);
    assert.ok(pctNotes(a.rows, 'debt').includes('lt-flag-as-debt'));
    assert.match(a.notes.find((n) => n.id === 'lt-flag-as-debt')!.text, /^Debt and cash includes 0\.70 Crore of equity of 1 arbitrage scheme hedged by the arbitrage flag \(by category or by name\)/);
    assert.deepEqual([a.total.cr.display.text, a.total.pct.display.text], ['6.00', '100.00%']);
    assert.equal(pctOf(a.beside, 'grossEquity'), '46.67%');
  });
});

describe('the other books of the plan', () => {
  test('coverage: 1 Crore covered of 3 is 33.33%; a negative holding reads "1 of 2 holdings", never a share of value', () => {
    assert.equal(equityVM(scopeOf([ALPHA, row('Kappa Midcap Fund-Reg(G)', 'Equity', 2)]), O).coverage.text, '33.33% of 3.00 Crore');
    assert.equal(equityVM(scopeOf([{ ...HDFC, mv: CR }, { ...ALPHA, mv: -0.6 * CR }]), O).coverage.text, '1 of 2 holdings');
  });

  test('top three sectors of Mu: 30 + 20 + 11 = 61.00%', () => {
    assert.equal(equityVM(scopeOf([row('Mu Diversified Equity Fund-Reg(G)', 'Equity', 1)]), O).topThreeSectors.display.text, '61.00%');
  });

  test('AC-07: Lambda issuers 40, 30, 20, 2.00 kept, three under 2% folded at 3.00%, 5.00% not listed; AC-08: Delta has no fold', () => {
    const l = debtVM(scopeOf([row('Lambda Credit Risk Fund-Reg(G)', 'Debt', 1)]), O);
    assert.deepEqual(l.issuers.rows.map((r) => r.pct.display.text), ['40.00%', '30.00%', '20.00%', '2.00%', '3.00%', '5.00%']);
    assert.equal(l.issuers.foldNote, 'Other issuers under 2%: 3 issuers together, 3.00%.');
    assert.ok(l.issuers.total!.pct.notes.includes('lt-default-q47'));
    const dd = debtVM(scopeOf([DELTA]), O);
    assert.equal(dd.issuers.foldNote, null);
    assert.ok(!dd.issuers.rows.some((r) => r.kind === 'folded'));
  });

  test('yield (7.2 x 2 + 6.0 x 1) / 3 = 6.80%; duration 3.00 on "1 of 2 funds"', () => {
    const d = debtVM(scopeOf([DELTA, row('Epsilon Gilt Fund-Reg(G)', 'Debt', 1, { cat: 'Gilt Fund' })]), O);
    assert.deepEqual([d.ytm.figure.display.text, d.ytm.text], ['6.80%', '2 of 2 funds']);
    assert.deepEqual([d.modifiedDuration.figure.display.text, d.modifiedDuration.text], ['3.00', '1 of 2 funds']);
  });

  test('negative lines pass through with a flag: Omicron rest -2.50% with its note; a debt sector at -21.10% has no bar', () => {
    const o = equityVM(scopeOf([row('Omicron Index Fund-Reg(G)', 'Equity', 1)]), O);
    const rest = o.companies.rows.at(-1)!;
    assert.deepEqual([rest.pct.display.text, rest.pct.display.negative, rest.bar, rest.flags], ['-2.50%', true, 0, ['negative']]);
    assert.ok(rest.pct.notes.includes('lt-negative-rest'));
    const x = debtVM(scopeOf([row('Xi Dynamic Bond Fund-Reg(G)', 'Debt', 1)]), O);
    const others = x.sectors.rows.find((r) => r.label === 'Others')!;
    assert.deepEqual([others.pct.display.text, others.bar, others.flags], ['-21.10%', 0, ['negative']]);
    assert.equal(pctOf(x.sectors.rows, 'Finance'), '121.10%');
  });

  test('rounding: three equal lines print 33.33 each and the total 100.00, with one note', () => {
    const p = present(100 / 3, 'pct', { sources: [], method: 'test' });
    const c = present(1 / 3, 'cr', { sources: [], method: 'test' });
    const lines = ['A', 'B', 'C'].map((k) => ({ key: k, label: k, kind: 'component' as const, cr: c, pct: p }));
    const s: LookthroughSeries = { dimension: 'equity-sector', basis: 'equity-exposure', lines, shown: lines, rule: { kind: 'none' }, folded: null };
    const t = lookthroughTable(s, present(1, 'cr', { sources: [], method: 'test' }), O, 'sector');
    assert.deepEqual(t.table.rows.map((r) => r.pct.display.text), ['33.33%', '33.33%', '33.33%']);
    assert.equal(t.table.total!.pct.display.text, '100.00%');
    assert.deepEqual(t.notes.map((n) => n.text), ['Lines may not add up to the total because of rounding.']);
  });
});

describe('scope allocation with net equity (the owner\'s ruling "Show gross and net")', () => {
  test('book H: net 23.33 + debt and cash 65.78 (flag-hedged inside) - 0.22 other + 11.11 not looked through = 100.00', () => {
    const s = scopeOf(BOOK_H);
    const a = allocationVM(s, O);
    assert.deepEqual(a.rows.map((r) => [r.key, r.cr.display.text, r.pct.display.text]), [
      ['lt.allocation.netEquity', '1.05', '23.33%'], ['lt.allocation.debt', '2.96', '65.78%'],
      ['lt.allocation.otherDerivatives', '-0.01', '-0.22%'], ['lt.allocation.notLookedThrough', '0.50', '11.11%'],
    ]);
    assert.deepEqual([a.total.cr.display.text, a.total.pct.display.text], ['4.50', '100.00%']);
    assert.deepEqual(a.beside.map((r) => [r.cr.display.text, r.pct.display.text]), [['2.90', '64.44%'], ['-1.14', '-25.33%'], ['-0.01', '-0.22%']]);
    /* gross is never added to debt as if it were 100 */
    assert.ok(!a.rows.some((r) => r.key.endsWith('grossEquity')));
    /* the scope's equity screen agrees: net = gross - hedged */
    const e = equityVM(s, O);
    assert.deepEqual(e.effective.map((r) => r.cr.display.text), ['2.90', '1.85', '1.05']);
    assert.equal(crOf(a.beside, 'grossEquity'), e.effective[0]!.cr.display.text);
  });

  test('arbitrage, legs 70.5 against 70 held: net -0.50 floored at 0.00, debt 100.50 less 0.50 = 100.00, -0.50 kept beside (the owner\'s ruling)', () => {
    const s = scopeOf([hybrid('Rho Arbitrage Fund-Reg(G)', 'Arbitrage Fund')]);
    const a = allocationVM(s, O);
    const net = a.rows[0]!;
    assert.deepEqual([net.pct.display.text, net.flags.includes('net-below-zero'), net.flags.includes('negative')], ['0.00%', false, false]);
    assert.ok(net.pct.notes.includes('lt-arbitrage-floor') && !net.pct.notes.includes('lt-net-below-zero'));
    assert.equal(pctOf(a.rows, 'debt'), '100.00%');
    assert.equal(a.total.pct.display.text, '100.00%');
    assert.equal(pctOf(a.beside, 'netEquityUnfloored'), '-0.50%');
    const e = equityVM(s, O);
    assert.deepEqual(e.effective.map((r) => [r.key, r.pct.display.text, r.flags.includes('net-below-zero')]), [
      ['lt.equity.effective.gross', '70.00%', false], ['lt.equity.effective.hedged', '70.00%', false],
      ['lt.equity.effective.net', '0.00%', false], ['lt.equity.effective.netUnfloored', '-0.50%', false],
    ]);
  });

  test('B1, one definition: a scheme that is not arbitrage with the same legs is not floored, and both views flag it', () => {
    const s = scopeOf([hybrid('Sigma Equity Savings Fund-Reg(G)'), hybrid('Nu Aggressive Hybrid Fund-Reg(G)', 'Aggressive Hybrid', 2)]);
    const a = allocationVM(s, O);
    /* scope net 0.7 - 0.705 + 1.4 = 1.395 of 3 = 46.50%: above 0, and still flagged, on the holding */
    assert.deepEqual([pctOf(a.rows, 'netEquity'), a.rows[0]!.flags.includes('net-below-zero')], ['46.50%', true]);
    const e = equityVM(s, O).effective.find((r) => r.key.endsWith('.net'))!;
    assert.deepEqual([e.pct.display.text, e.flags.includes('net-below-zero')], ['46.50%', true]);
    assert.ok(!a.beside.some((r) => r.key.endsWith('netEquityUnfloored')));
  });

  test('plan condition 1, 1 Crore of a 62 + 42 record: withheld (a dash), flagged (0.62 and 0.42, named), 62 + 38 and 59.62 + 40.38 plain', () => {
    const stated = [hybrid('Nu Stated Hybrid Fund-Reg(G)', 'Aggressive Hybrid')];
    const w = allocationVM(scopeOf(stated), O);
    assert.deepEqual(w.rows.map((r) => [r.key, r.cr.display.text, r.pct.display.text]), [
      ['lt.allocation.netEquity', '0.62', M], ['lt.allocation.debt', '0.42', M], ['lt.allocation.otherDerivatives', '0.00', M],
      ['lt.allocation.notLookedThrough', '0.00', M], ['lt.allocation.excess', '-0.04', M],
    ]);
    assert.ok(w.rows.every((r) => r.flags.includes('excess') && r.pct.notes.includes('lt-excess-withheld')));
    const f = allocationVM(scopeOf(stated, 'flagged'), { ...O, holdingLabel: () => 'Nu Stated Hybrid' });
    assert.deepEqual(f.rows.map((r) => r.pct.display.text), ['62.00%', '42.00%', '0.00%', '0.00%', '-4.00%']);
    assert.match(f.notes.find((n) => n.id === 'lt-excess-flagged')!.text, /Nu Stated Hybrid/);
    for (const [name, want] of [['Nu Capped Hybrid Fund-Reg(G)', ['62.00%', '38.00%']], ['Nu Scaled Hybrid Fund-Reg(G)', ['59.62%', '40.38%']]] as const) {
      const a = allocationVM(scopeOf([hybrid(name, 'Aggressive Hybrid')]), O);
      assert.deepEqual([pctOf(a.rows, 'netEquity'), pctOf(a.rows, 'debt')], want, name);
      assert.ok(!a.rows.some((r) => r.key.endsWith('excess') || r.flags.includes('excess')), name);
    }
  });

  test('AC-02: client 1 holds Alpha, Beta, Gamma; client 2 the rest: equity 2.3 and 0.5, gross 76.67% and 16.67%', () => {
    const book = BOOK_K.map((r, i) => ({ ...r, client: i < 3 ? 'Sample Client A' : 'Sample Client B' }));
    const { loaded, hs } = holdings(book);
    const r = lookthroughForReview({ clients: loaded.base.clients, distributors: loaded.base.distributors, holdings: hs }, ctx, { ratingMap: committedRatingMap(), amcCapPct: 20 });
    const [, a, b] = r.scopes.map((x) => equityVM(x, O));
    assert.deepEqual([a!.exposure.display.text, b!.exposure.display.text], ['2.30', '0.50']);
    assert.deepEqual([a!.effective[0]!.pct.display.text, b!.effective[0]!.pct.display.text], ['76.67%', '16.67%']);
    assert.deepEqual(r.scopes.slice(1, 3).map((x) => debtVM(x, O).exposure.display.text), ['0.70', '2.00']);
  });
});

// W-23 known answers by hand, Crore (total 13.0): Tau arbitrage 3 (gross 68.86 = 2.0658, legs -69.12 = -2.0736, debt 100.25 =
// 3.0075, rest 0.01 = 0.0003); Psi arbitrage 2 without legs (70 = 1.4 hedged by the flag, debt 30 = 0.6); Nu aggressive 1.5
// (70 = 1.05, debt 34 less cash 4 = 0.45); Alpha equity 2.5; Delta debt 4.
//   Before the rulings: net 2.0658 - 2.0736 + 0 + 1.05 + 2.5 = 3.5422 (27.2477%); flag-hedged line 1.4 (10.7692%); debt
//   3.0075 + 0.6 + 0.45 + 4 = 8.0575 (61.9808%); not looked through 0.0003 (0.0023%); 27.25 + 10.77 + 61.98 + 0.00 = 100.00.
//   After: Tau's net -0.0078 floored to 0 (+0.0078, taken off its debt); net 3.55 (27.3077%); debt and cash 8.0575 + 1.4 -
//   0.0078 = 9.4497 (72.6900%); not looked through 0.0003; 27.31 + 72.69 + 0.00 = 100.00.
describe('W-23: the owner\'s rulings of 3 Dec 2026 on a family, by hand', () => {
  const FAMILY = [hybrid('Tau Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 3), hybrid('Psi Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 2),
    hybrid('Nu Aggressive Hybrid Fund-Reg(G)', 'Aggressive Hybrid', 1.5), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 2.5, { cat: 'Flexi Cap Fund' }),
    row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 4, { cat: 'Corporate Bond Fund' })];
  const s = scopeOf(FAMILY);
  const a = s.allocation;
  const pc = (x: { pctOfCmv: { kind: string; v?: number } }): number => x.pctOfCmv.v!;
  test('before: unfloored net 27.2477 + flag-hedged 10.7692 + debt 61.9808 + 0.0023 = 100', () => {
    const debtBefore = pc(a.debt) - pc(a.flagHedged) + pc(a.arbitrageFloor);
    for (const [got, want] of [[pc(a.netEquityUnfloored), 27.2477], [pc(a.flagHedged), 10.7692], [debtBefore, 61.9808], [pc(a.notLookedThrough), 0.0023]] as const) {
      assert.ok(Math.abs(got - want) < 5e-5, `${got} vs ${want}`);
    }
    assert.ok(Math.abs(pc(a.netEquityUnfloored) + pc(a.flagHedged) + debtBefore + pc(a.notLookedThrough) - 100) < 1e-9);
  });
  test('after: net 27.31 + debt and cash 72.69 + 0.00 + 0.00 = 100.00; floor 0.0078 Crore on Tau only; Psi in debt and cash', () => {
    const v = allocationVM(s, O);
    assert.deepEqual(v.rows.map((r) => [r.key, r.pct.display.text]), [
      ['lt.allocation.netEquity', '27.31%'], ['lt.allocation.debt', '72.69%'], ['lt.allocation.otherDerivatives', '0.00%'], ['lt.allocation.notLookedThrough', '0.00%'],
    ]);
    assert.equal(v.total.pct.display.text, '100.00%');
    assert.ok(Math.abs(a.arbitrageFloor.cr.kind === 'value' ? a.arbitrageFloor.cr.v - 0.0078 : NaN) < 1e-9);
    assert.equal(a.arbitrageFloor.holdingIds.length, 1);
    assert.equal(a.flagHedged.holdingIds.length, 1);
    assert.deepEqual(a.netBelowZero, []);
    assert.ok(Math.abs(pc(a.netEquity) - 27.3077) < 5e-5 && Math.abs(pc(a.debt) - 72.69) < 5e-5);
    assert.equal(pctOf(v.beside, 'netEquityUnfloored'), '27.25%');
    /* the equity screen reads the same net, from the same source */
    assert.equal(equityVM(s, O).effective.find((r) => r.key.endsWith('.net'))!.pct.display.text, '27.31%');
  });
  test('B4: the basis of the equity series is named in a note a screen can print, on each series total', () => {
    const e = equityVM(s, O);
    assert.equal(e.notes.find((n) => n.id === e.basisNote)!.text, 'Market-cap, sector and company shares are of gross equity, the shares held; the allocation uses net equity.');
    for (const t of [e.marketCap, e.sectors, e.companies]) assert.ok(t.total!.pct.notes.includes(e.basisNote));
  });
});

describe('figures.ts and the view-model rules', () => {
  test('exclusionKind: by design for a commodity and a value of zero or below, else no data', () => {
    assert.deepEqual(['commodity', 'value-not-positive', 'fund-of-funds', 'scheme-not-in-analytics'].map((c) => exclusionKind(c as never)), ['by-design', 'by-design', 'no-data', 'no-data']);
  });

  test('seriesTotal and topShare of an empty series are missing, never 0; sleeveExcess of ruled records is empty', () => {
    const empty: LookthroughSeries = { dimension: 'equity-sector', basis: 'equity-exposure', lines: [], shown: [], rule: { kind: 'none' }, folded: null };
    assert.equal(seriesTotal([]).kind, 'missing');
    assert.equal(topShare(empty, 3).kind, 'missing');
    const hs = holdings(BOOK_H).hs.filter((h) => h.inclusion.status === 'included');
    assert.deepEqual(sleeveExcess(hs.map((h) => lookthroughOf(h, ctx))).holdingIds, []);
  });

  test('every key of a view-model is unique, and no note or label carries an en or em dash (D-029)', () => {
    const s = scopeOf([...BOOK_K, ...BOOK_H.slice(0, 4)]);
    for (const vm of [equityVM(s, O), debtVM(s, O), allocationVM(s, O)]) {
      const seen: string[] = [];
      const walk = (x: unknown): void => {
        if (Array.isArray(x)) x.forEach(walk);
        else if (x && typeof x === 'object') {
          const o = x as Record<string, unknown>;
          if (typeof o.key === 'string' && 'display' in o) seen.push(o.key);
          Object.values(o).forEach(walk);
        } else if (typeof x === 'string' && x !== M) assert.ok(!DASHES.test(x), x);
      };
      walk(vm);
      assert.equal(new Set(seen).size, seen.length, 'unique figure keys');
    }
  });
});

// W-29 Step 1: the wording follow-ups of the W-23 review (F1, F3) and the three engine sentences of plan condition 4.
// Same W-23 family, by hand (Crore, total 13): gross 2.0658 + 1.4 + 1.05 + 2.5 = 7.0158 (53.9677%); net 3.55 (27.3077%);
// hedged 7.0158 - 3.55 = 3.4658 (26.6600%); net before the floor 3.5422 (27.2477%). Gross - hedged = net, and gross less the
// vendor's legs (2.0736 on Tau) less the flag (1.4) = 3.5422 = the net before the floor: the three figures reconcile.
describe('W-29 Step 1: wording follow-ups', () => {
  const FAMILY = [hybrid('Tau Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 3), hybrid('Psi Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 2),
    hybrid('Nu Aggressive Hybrid Fund-Reg(G)', 'Aggressive Hybrid', 1.5), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 2.5, { cat: 'Flexi Cap Fund' }),
    row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 4, { cat: 'Corporate Bond Fund' })];
  const s = scopeOf(FAMILY);
  /* W-42: the owner's ruling of 4 Dec 2026 ("Yes, all arbitrage funds") replaces W-29's default mark; the debt line still rests
     on a default here because of Psi, hedged by the flag (Q-50) */
  test('a (F1, W-42): taking the floor off debt and cash, for every arbitrage scheme, is stated as done (the owner\'s ruling of 4 Dec 2026)', () => {
    assert.equal(LT_NOTES.floor, 'Net equity of every arbitrage scheme is taken as 0 when it is negative, and the amount this adds is taken off that scheme\'s own debt and cash. Which schemes count as arbitrage schemes (by their category, or by their name) is a default, not yet confirmed by the owner.');
    const a = s.allocation;
    for (const x of [a.arbitrageFloor.cr, a.debt.cr]) {
      assert.match(x.kind === 'value' ? x.prov.method : '', /\(the owner's ruling of 4 Dec 2026\)/);
      assert.doesNotMatch(x.kind === 'value' ? x.prov.method : '', /a default awaiting the owner/);
    }
    const v = allocationVM(s, O);
    assert.ok(v.rows.find((r) => r.key === 'lt.allocation.debt')!.flags.includes('default'));
  });
  test('c (F3): gross 53.97, hedged 26.66, net 27.31, net before the floor 27.25; Hedged carries the one-line note', () => {
    const e = equityVM(s, O);
    assert.deepEqual(e.effective.map((r) => [r.key.split('.').pop(), r.pct.display.text]), [['gross', '53.97%'], ['hedged', '26.66%'], ['net', '27.31%'], ['netUnfloored', '27.25%']]);
    assert.ok(pctNotes(e.effective, '.hedged').includes('lt-hedged-floor'));
    assert.ok(pctNotes(e.effective, '.netUnfloored').includes('lt-hedged-floor'));
    assert.equal(e.notes.find((n) => n.id === 'lt-hedged-floor')!.text, LT_NOTES.hedgedFloor);
    /* without a floored scheme: no such note */
    assert.ok(!equityVM(scopeOf(BOOK_K), O).notes.some((n) => n.id === 'lt-hedged-floor'));
  });
  test('b (F1): the debt view keeps the vendor\'s sleeve and says how the allocation\'s line differs; no note without floor or flag', () => {
    const d = debtVM(s, O);
    /* debt exposure: Tau 3.0075 + Psi 0.6 + Nu 0.45 + Delta 4 = 8.0575; the allocation's line 9.4497 */
    assert.equal(d.exposure.display.text, '8.06');
    assert.equal(allocationVM(s, O).rows.find((r) => r.key === 'lt.allocation.debt')!.cr.display.text, '9.45');
    /* W-33 (review V-26 F5): the old note is not printed beside the reconcile table, which says the same */
    assert.ok(!d.exposure.notes.includes('lt-debt-vs-allocation'));
    assert.ok(!d.notes.some((n) => n.id === 'lt-debt-vs-allocation'));
    assert.equal(d.vsAllocation.text, LT_DEBT_RECONCILE.differ);
    const plain = debtVM(scopeOf([row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 4, { cat: 'Corporate Bond Fund' })]), O);
    assert.ok(!plain.exposure.notes.includes('lt-debt-vs-allocation'));
  });
  test('d (condition 4): a record without weights, a value not given, a blank share sector: each sentence true', () => {
    const omega = holdings([hybrid('Omega Weightless Hybrid Fund-Reg(G)', 'Aggressive Hybrid')]).hs[0]!;
    const lt = lookthroughOf(omega, ctx);
    assert.deepEqual(lt.exclusions.map((x) => exclusionReason(x.code, x.sleeve, x.detail)), [
      'The analytics record of this scheme gives no equity or debt weight', 'The analytics record of this scheme gives no equity or debt weight']);
    assert.equal(exclusionReason('value-not-positive', 'equity', VALUE_MISSING_DETAIL), 'The market value is not given');
    assert.equal(exclusionReason('value-not-positive', 'equity', null), 'The market value is zero or negative');
    assert.equal(exclusionReason('sleeve-not-in-analytics', 'debt', null), 'The analytics of this scheme list no debt holdings');
    assert.equal(NO_WEIGHTS_DETAIL, 'no weights');
    const share = holdings([row('Blankline', 'Equity', 1, { product: 'Direct Equity' })]).hs[0]!;
    const sl = lookthroughOf(share, ctx);
    assert.equal(sl.provider, 'direct-equity');
    assert.deepEqual([sl.equity!.marketCap[0]!.label, sl.equity!.sectors[0]!.label], [BLANK_MARKET_CAP, BLANK_SECTOR]);
  });
});

// W-29 Step 3: the equity screen (ui/components/lookthrough-equity.tsx) rendered to text: the known answers of book K and of
// the W-23 family as the reader sees them, each figure the view-model's string; a negative line red with a bar of no length;
// no inline style. The suite runs in Asia/Kolkata and in UTC.
describe('W-29 Step 3: the equity screen prints the view-model', async () => {
  const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
  const { EquityLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-equity.tsx')) as { EquityLookthrough: (p: unknown) => unknown };
  const screen = (book: readonly BookRow[]) => {
    const s = scopeOf(book);
    const names = new Map(holdings(book).hs.map((h) => [h.id, h.instrumentName]));
    const o = { unit: 'crore' as const, holdingLabel: (id: string) => names.get(id as never) ?? 'Holding without a name' };
    const vm = equityVM(s, o);
    const al = allocationVM(s, o);
    return { vm, al, r: render({ type: EquityLookthrough, props: { vm, allocation: al, scopeLabel: 'Family' } }) };
  };
  test('book K: exposure 2.80; gross 46.67, hedged 11.67, net 35.00; coverage 100.00% of 3.50 Crore; tables and lists as worked by hand', () => {
    const { vm, al, r } = screen(BOOK_K);
    assert.equal(r.byId.get('lt-equity-exposure'), '2.80');
    assert.deepEqual(['gross', 'hedged', 'net'].map((k) => r.byId.get(`lt.equity.effective.${k}.pct`)), ['46.67%', '11.67%', '35.00%']);
    assert.equal(r.byId.get('lt-equity-coverage'), 'Coverage 100.00% of 3.50 Crore (by market value)');
    const rowText = (key: string): string => r.byId.get(key)!;
    assert.equal(rowText('lt.equity.marketCap.Large Cap'), 'Large Cap 2.60 92.86%');
    assert.equal(rowText('lt.equity.marketCap.Small Cap'), 'Small Cap 0.20 7.14%');
    assert.equal(rowText('lt.equity.sectors.Bank'), 'Bank 1.70 60.71%');
    assert.equal(rowText('lt.equity.sectors.IT'), 'IT 1.10 39.29%');
    const companies = vm.companies.rows.map((x) => r.byId.get(x.key));
    assert.deepEqual(companies.map((t) => t!.split(' ').slice(-1)[0]), ['57.14%', '39.29%', '3.57%']);
    assert.ok(companies[0]!.includes('Large Cap'), companies[0]);
    assert.equal(r.byId.get('lt-equity-positions'), 'Stock positions, counted holding by holding (a scheme two clients hold counts twice): 5; different companies: 2; of which named without an ISIN: 0.');
    assert.equal(r.byId.get('lt-equity-top3'), `${vm.topThreeLabel}: ${vm.topThreeSectors.display.text}`);
    /* W-29b (B1): the list gives each holding's part of "Not looked through" and its share of the scope's value */
    assert.match(r.byId.get('lt-equity-exclusions-design')!, /^Zeta Gold ETF: 0\.50 \(8\.33%\)\. Commodity: outside the equity and debt look-through by design\.$/);
    assert.match(r.text, /Total 2\.80/);
    /* the split: 35.00 + 56.67 + 0.00 + 8.33 = 100.00, the total the view-model's, never a sum of printed figures */
    assert.deepEqual(al.rows.map((x) => r.byId.get(x.key)!.split(' ').slice(-1)[0]), ['35.00%', '56.67%', '0.00%', '8.33%']);
    assert.equal(r.byId.get(al.total.key), `Total ${al.total.cr.display.text} 100.00%`);
    /* every figure of the view-model is on screen as its string */
    for (const row of [...vm.effective, ...vm.marketCap.rows, ...vm.sectors.rows, ...vm.companies.rows, ...al.rows]) {
      assert.ok(r.byId.get(row.key)!.includes(row.pct.display.text), row.key);
    }
    assert.ok(!r.elements.some((e) => e.endsWith(' style')), 'no inline style');
  });
  test('W-23 family: 27.31 + 72.69 + 0.00 + 0.00 = 100.00 on screen; gross 53.97, hedged 26.66, net 27.31, before the floor 27.25 with the note', () => {
    const FAMILY = [hybrid('Tau Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 3), hybrid('Psi Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 2),
      hybrid('Nu Aggressive Hybrid Fund-Reg(G)', 'Aggressive Hybrid', 1.5), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 2.5, { cat: 'Flexi Cap Fund' }),
      row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 4, { cat: 'Corporate Bond Fund' })];
    const { r } = screen(FAMILY);
    assert.deepEqual(['netEquity', 'debt', 'otherDerivatives', 'notLookedThrough', 'total'].map((k) => r.byId.get(`lt.allocation.${k}`)!.split(' ').slice(-1)[0]),
      ['27.31%', '72.69%', '0.00%', '0.00%', '100.00%']);
    assert.deepEqual(['gross', 'hedged', 'net', 'netUnfloored'].map((k) => r.byId.get(`lt.equity.effective.${k}.pct`)), ['53.97%', '26.66%', '27.31%', '27.25%']);
    assert.equal(r.byId.get('note-lt-hedged-floor'), LT_NOTES.hedgedFloor);
    assert.equal(r.byId.get('note-lt-arbitrage-floor'), LT_NOTES.floor);
    assert.ok(r.byId.has('note-lt-default-whole') && r.byId.has('note-lt-default-q50'), 'the defaults are marked on screen');
  });
  test('condition 3: a negative line prints red and its bar has no length (net -0.50% of a scheme that is not arbitrage)', () => {
    const { vm, r } = screen([hybrid('Sigma Equity Savings Fund-Reg(G)')]);
    const net = vm.effective.find((x) => x.key.endsWith('.net'))!;
    assert.equal(net.pct.display.text, '-0.50%');
    assert.equal(net.bar, 0);
    assert.ok(r.elements.includes('rect.lt-bar-fill neg width=0'));
    assert.ok(r.elements.includes('span.ledger-value neg'));
    assert.ok(r.elements.includes('td.num neg'));
  });
});

// W-29b, the fix round of the V-22 / V-23 reviews of 0596e03. Hand-worked (Crore):
//   B1, an adviser's book: Alpha 2.5 (looked through whole) + a sovereign gold bond the base file calls Debt 1.0 (the owner's
//   ruling "Excluded by design"; the engine files it under debt) = 3.5. Not looked through 1.00 = 28.57%: the gold bond alone.
//   B1, a family: Alpha 2.5, Tau 3 (rest 0.0003, its weights add to 99.99), gold bond 1.0, Kappa Midcap 1.0 (no data), Omicron
//   -0.10 (negative value): left out 1.0 + 1.0 - 0.10 = 1.90, unexplained 0.0003, line 1.9003 -> "1.90"; shares are dashes
//   (a negative row).
describe('W-29b: the fix round', async () => {
  const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
  const { EquityLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-equity.tsx')) as { EquityLookthrough: (p: unknown) => unknown };
  const screen = (book: readonly BookRow[]) => {
    const s = scopeOf(book);
    const names = new Map(holdings(book).hs.map((h) => [h.id, h.instrumentName]));
    const o = { unit: 'crore' as const, holdingLabel: (id: string) => names.get(id as never) ?? 'Holding without a name' };
    const vm = equityVM(s, o);
    const al = allocationVM(s, o);
    return { s, vm, al, r: render({ type: EquityLookthrough, props: { vm, allocation: al, scopeLabel: 'Adviser: One' } }) };
  };
  const SGB = row('Sovereign Gold Bond 2031', 'Debt', 1, { product: 'Bonds' });
  const KAPPA = row('Kappa Midcap Fund-Reg(G)', 'Equity', 1, { cat: 'Mid Cap Fund' });
  const OMICRON = row('Omicron Index Fund-Reg(G)', 'Equity', -0.1, { cat: 'Index Funds' });
  const ALPHA25 = row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 2.5, { cat: 'Flexi Cap Fund' });
  const TAU = hybrid('Tau Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 3);

  test('B1: a gold bond the base file calls Debt is listed by design beside "Not looked through 1.00 28.57%"; never "No holding is left out."', () => {
    const { r, al } = screen([ALPHA25, SGB]);
    assert.equal(r.byId.get('lt.allocation.notLookedThrough'), 'Not looked through 1.00 28.57%');
    assert.ok(!r.byId.has('lt-equity-exclusions-none'), 'no "No holding is left out." beside a line of 1.00');
    assert.ok(!r.text.includes('No holding is left out.'));
    assert.equal(r.byId.get('lt-equity-exclusions-design'), 'Sovereign Gold Bond 2031: 1.00 (28.57%). Sovereign gold bond: a commodity, excluded by design.');
    /* the list reconciles with the line, both the view-model's figures */
    assert.equal(r.byId.get('lt.allocation.leftOut.total'), 'Holdings left out, together 1.00 28.57%');
    assert.equal(r.byId.get('lt.allocation.leftOut.line'), 'Not looked through 1.00 28.57%');
    assert.equal(al.leftOut.unexplained, null);
  });

  test('B1: a family lists the gold bond, Kappa (no data) and Omicron (negative) = 1.90, the unexplained 0.0003 of Tau named, the line 1.90', () => {
    const { r, al, s } = screen([ALPHA25, TAU, SGB, KAPPA, OMICRON]);
    assert.equal(al.rows.find((x) => x.key === 'lt.allocation.notLookedThrough')!.cr.display.text, '1.90');
    assert.deepEqual(al.leftOut.byDesign.map((x) => [x.label, x.cr.display.text]), [['Sovereign Gold Bond 2031', '1.00'], ['Omicron Index Fund-Reg(G)', '-0.10']]);
    assert.deepEqual(al.leftOut.noData.map((x) => [x.label, x.cr.display.text, x.reasons]), [['Kappa Midcap Fund-Reg(G)', '1.00', ['The scheme is not in the analytics file of its asset class']]]);
    assert.equal(al.leftOut.leftOutTotal!.cr.display.text, '1.90');
    assert.equal(al.leftOut.unexplained!.row.cr.display.text, '0.00');
    assert.equal(al.leftOut.unexplained!.names, 'Tau Arbitrage Fund-Reg(G)');
    assert.equal(al.leftOut.line.cr.display.text, '1.90');
    /* the engine's figures reconcile: left out + unexplained = the line */
    const by = s.allocation.notLookedThroughBy;
    const v = (x: { kind: string; v?: number }): number => x.v!;
    assert.ok(Math.abs(v(by.leftOut.cr) + v(by.unexplained.cr) - v(s.allocation.notLookedThrough.cr)) < 1e-12);
    assert.ok(Math.abs(v(by.unexplained.cr) - 0.0003) < 1e-9);
    assert.match(r.byId.get('lt-equity-exclusions-nodata')!, /^Kappa Midcap Fund-Reg\(G\): 1\.00 /);
    assert.ok(!r.text.includes('No holding is left out.'));
  });

  // B2, client B of the V-23 review (Crore): Psi arbitrage 2 (70 = 1.40), Chi arbitrage 1 (70 = 0.70), Delta 4, Kappa Midcap 1
  // (no data), Alpha 1 (100: Large 0.80, Small 0.20). Gross 1.40 + 0.70 + 1.00 = 3.10; Large 2.90 = 93.55%, Small 0.20 = 6.45%
  // of the equity looked through; coverage 4 of the 5 Crore that belongs to the equity look-through = 80.00%.
  test('B2: the market cap, sector and company group has its coverage line, says what its shares are of and marks them p below whole', () => {
    const { r, vm } = screen([hybrid('Psi Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 2), hybrid('Chi Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 1),
      row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 4, { cat: 'Corporate Bond Fund' }), KAPPA, row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1, { cat: 'Flexi Cap Fund' })]);
    assert.equal(r.byId.get('lt-equity-mix-coverage'), 'Coverage 80.00% of 5.00 Crore (by market value)');
    assert.equal(r.byId.get('lt-equity-mix-basis'), 'Shares of the gross equity that could be looked through, not of the scope\'s whole equity: coverage 80.00% of 5.00 Crore by market value. p marks these shares.');
    assert.equal(r.byId.get('lt.equity.marketCap.Large Cap'), 'Large Cap 2.90p 93.55%p');
    assert.equal(r.byId.get('lt.equity.marketCap.Small Cap'), 'Small Cap 0.20p 6.45%p');
    assert.equal(r.byId.get('lt.equity.marketCap.total'), 'Total 3.10p 100.00%p');
    for (const t of [vm.marketCap, vm.sectors, vm.companies]) assert.ok(t.rows.every((x) => x.pct.display.marker === 'p' && x.pct.notes.includes('status-partial-coverage')), t.dimension);
    assert.equal(vm.topThreeSectors.display.marker, 'p');
    for (const id of ['lt-equity-mcap-caption', 'lt-equity-sectors-caption', 'lt-equity-companies-caption']) assert.match(r.byId.get(id)!, /, shares of the gross equity looked through$/);
    /* whole coverage: no mark, and the sentence says the shares are of the whole */
    const k = screen(BOOK_K);
    assert.equal(k.r.byId.get('lt.equity.marketCap.Large Cap'), 'Large Cap 2.60 92.86%');
    assert.equal(k.r.byId.get('lt-equity-mix-basis'), 'Shares of the gross equity looked through; every holding that belongs to the equity look-through is in it: coverage 100.00% of 3.50 Crore by market value.');
  });

  test('B1: "No holding is left out." only when nothing is behind the line', () => {
    const { r, al } = screen([ALPHA25]);
    assert.equal(al.leftOut.none, 'No holding is left out.');
    assert.equal(r.byId.get('lt-equity-exclusions-none'), 'No holding is left out.');
    assert.equal(r.byId.get('lt.allocation.notLookedThrough'), 'Not looked through 0.00 0.00%');
  });

  test('F1: one row of negative value blanks the shares; the engine\'s reason, naming the row, prints beside the headline and in the notes', () => {
    const { r, vm, al } = screen([ALPHA25, SGB, OMICRON]);
    assert.equal(vm.effective[0]!.pct.display.text, M);
    const why = 'Why a dash: A holding of the scope has a negative market value, so the market value is not a base for a share. Of negative value: Omicron Index Fund-Reg(G), -0.10 Crore.';
    assert.deepEqual(vm.why, [why]);
    assert.equal(r.byId.get('lt-equity-why'), why);
    assert.ok(al.rows.every((x) => x.pct.notes.some((id) => al.notes.find((n) => n.id === id)?.text === why)), 'each dash of the split has the reason');
    assert.ok(r.text.includes(why));
    /* no dash: no such line */
    assert.deepEqual(screen([ALPHA25]).vm.why, []);
  });

  test('F2: a holding whose value is not given is "no data", not "by design"; a value of zero or below stays by design', () => {
    const missingValue = { kind: 'missing', status: 'NOT AVAILABLE', reason: 'the market value is not given', prov: { sources: [], method: 'test' } } as never;
    assert.equal(exclusionKind('value-not-positive', missingValue), 'no-data');
    assert.equal(exclusionKind('value-not-positive', present(-0.1, 'cr', { sources: [], method: 'test' })), 'by-design');
    assert.equal(exclusionKind('value-not-positive'), 'by-design');
    assert.equal(exclusionKind('commodity', missingValue), 'by-design');
  });

  test('F3: the equity analytics\' date is in the heading, said to be theirs alone; a scope without them claims no date', () => {
    const day = Date.UTC(2026, 9, 31) / 864e5;
    const dated = buildLookthroughContext({ EQUITY_ANALYTICS: EQUITY, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: DEBT, STOCK_INFO, STOCK_RET, MF_PERF, HYBRID_ROWS,
      asOn: { EQUITY_ANALYTICS: present(day, 'date' as never, { sources: ['EQUITY_ANALYTICS'], method: 'test' }) as never } }, match);
    const scope = (book: readonly BookRow[]): ScopeLookthrough => {
      const hs = holdings(book).hs.filter((h) => h.inclusion.status === 'included');
      const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, dated)] as const)));
      const cmv = present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' });
      return { equity: computeEquity(items, cmv), debt: computeDebt(items, committedRatingMap(), MF_PERF), allocation: scopeAllocation(items, cmv) } as ScopeLookthrough;
    };
    const s = scope([ALPHA25, TAU]);
    const vm = equityVM(s, O);
    assert.equal(vm.asOn, 'Equity analytics as on 31 Oct 2026; the hybrid and debt analytics and the stock reference record no date');
    const r = render({ type: EquityLookthrough, props: { vm, allocation: allocationVM(s, O), scopeLabel: 'Family' } });
    assert.equal(r.byId.get('group-lt-equity-heading'), 'Equity look-through');
    assert.equal(r.byId.get('lt-equity-asof'), vm.asOn);
    assert.equal(equityVM(scope([TAU]), O).asOn, 'No holding here is read from the equity analytics, the only data with a recorded date; the hybrid and debt analytics and the stock reference record no date');
  });

  test('F5: a holding and a scope named like markup print as text, never as an element', () => {
    const NAME = '<img src=x onerror=alert(1)>';
    const book = [ALPHA25, row(NAME, 'Equity', 1, { cat: 'Mid Cap Fund' })];
    const s = scopeOf(book);
    const o = { unit: 'crore' as const, holdingLabel: (id: string) => (holdings(book).hs.find((h) => h.id === id)?.instrumentName ?? 'x') };
    const r = render({ type: EquityLookthrough, props: { vm: equityVM(s, o), allocation: allocationVM(s, o), scopeLabel: `Client: ${NAME}` } });
    assert.ok(r.text.includes(`${NAME}: 1.00 (28.57%)`), 'the holding left out, as text');
    assert.equal(r.byId.get('lt-equity-scope'), `Client: ${NAME}`);
    assert.ok(!r.elements.some((e) => e.startsWith('img')), 'no img element');
  });
});

// W-32 Part 1: the follow-ups of the second-pass reviews of the first screen (V-23 F4, F5, F9; V-22 follow-up 3; the engine
// review's debt against allocation). Hand-worked (Crore):
//   a. Alpha held by two clients (1 + 1) and an HDFC Bank share 0.5: Alpha lists 2 companies (HDFC Bank, Infosys; the repo line
//      and "Others" are no company), the share 1: stock positions 2 + 2 + 1 = 5 counted holding by holding, as the live page
//      (E-35 is kept as is; the parity ledger has no class for another count), different companies 2. The label now says so.
//   f. Rho arbitrage 2 Crore (debt 100.5, legs 70.5 against 70): debt look-through 2.01, the floor 0.01 taken off, the
//      allocation's Debt and cash 2.00. The W-23 family: 8.0575 - 0.0078 + 1.40 (Psi, no legs) = 9.4497: 8.06, 0.01, 1.40, 9.45.
describe('W-32 Part 1: the first screen\'s follow-ups', async () => {
  const { loadTsx, render } = await import('../../helpers/render-tsx.ts');
  const { EquityLookthrough } = await loadTsx(path.join(REPO, 'app/src/ui/components/lookthrough-equity.tsx')) as { EquityLookthrough: (p: unknown) => unknown };
  const named = (book: readonly BookRow[]) => {
    const names = new Map(holdings(book).hs.map((h) => [h.id, h.instrumentName]));
    return { unit: 'crore' as const, holdingLabel: (id: string) => names.get(id as never) ?? 'Holding without a name' };
  };
  test('a (F5): "Stock positions" says it counts holding by holding (a fund two clients hold counts twice), with its note', () => {
    const book = [{ ...ALPHA, client: 'Sample Client A' }, { ...row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1, { cat: 'Flexi Cap Fund' }), client: 'Sample Client B' }, { ...HDFC, client: 'Sample Client A' }];
    const vm = equityVM(scopeOf(book), O);
    assert.deepEqual([vm.positions.total.display.text, vm.positions.unique.display.text], ['5', '2']);
    assert.equal(vm.positions.label, 'Stock positions, counted holding by holding (a scheme two clients hold counts twice)');
    assert.ok(vm.positions.total.notes.includes('lt-positions'));
    assert.match(vm.notes.find((n) => n.id === 'lt-positions')!.text, /^Stock positions count each company line of each holding, as the live page does \(parity row E-35, kept as is\)/);
    const r = render({ type: EquityLookthrough, props: { vm, allocation: allocationVM(scopeOf(book), O), scopeLabel: 'Family' } });
    assert.equal(r.byId.get('lt-equity-positions'), 'Stock positions, counted holding by holding (a scheme two clients hold counts twice): 5; different companies: 2; of which named without an ISIN: 0.');
  });
  test('b (F9): the Share column of "Holdings included" names its base', () => {
    const s = scopeOf(BOOK_K);
    const r = render({ type: EquityLookthrough, props: { vm: equityVM(s, named(BOOK_K)), allocation: allocationVM(s, O), scopeLabel: 'Family' } });
    assert.equal(r.byId.get('lt-equity-contributors-share-head'), 'Share of the gross equity looked through');
    assert.equal(debtVM(s, O).contributorsShareOf, 'Share of the debt looked through');
  });
  test('c (F4): two sectors never read as "three": 100.00% for the two together; three or more keep "Top three"; one is "the one sector"', () => {
    const k = equityVM(scopeOf(BOOK_K), O);
    assert.deepEqual([k.topThreeLabel, k.topThreeSectors.display.text], ['The two sectors together (Bank and IT; the scope has two)', '100.00%']);
    const r = render({ type: EquityLookthrough, props: { vm: k, allocation: allocationVM(scopeOf(BOOK_K), O), scopeLabel: 'Family' } });
    assert.equal(r.byId.get('lt-equity-top3'), 'The two sectors together (Bank and IT; the scope has two): 100.00%');
    const mu = equityVM(scopeOf([row('Mu Diversified Equity Fund-Reg(G)', 'Equity', 1)]), O);
    assert.deepEqual([mu.topThreeLabel, mu.topThreeSectors.display.text], ['Top three sectors together (Bank, IT and Finance)', '61.00%']);
    assert.equal(equityVM(scopeOf([HDFC]), O).topThreeLabel, 'The one sector (Bank; the scope has one)');
  });
  test('e (V-22 follow-up 3): the picker\'s options and their "(i of n)" come from a view-model, not a component', async () => {
    const { scopeOptions } = await import('../../../app/src/views/scope-options.ts');
    const alike = { scopes: [{ key: 'client:1', pickerLabel: 'Client: Same' }, { key: 'client:2', pickerLabel: 'Client: Same' }] };
    assert.deepEqual(scopeOptions(null, alike as never).map((o) => o.label), ['Client: Same (1 of 2)', 'Client: Same (2 of 2)']);
  });
  test('f (engine review): the debt view prints its figure and the allocation\'s, with the lines between them: Rho 2.01 - 0.01 = 2.00', () => {
    const rho = scopeOf([hybrid('Rho Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 2)]);
    const d = debtVM(rho, O);
    assert.deepEqual(d.vsAllocation.lines.map((l) => [l.key.split('.').pop(), l.cr.display.text]), [['exposure', '2.01'], ['floor', '0.01'], ['line', '2.00']]);
    assert.equal(d.vsAllocation.lines.at(-1)!.cr.display.text, crOf(allocationVM(rho, O).rows, '.debt'));
    assert.equal(d.vsAllocation.same, false);
    assert.equal(d.vsAllocation.text, LT_DEBT_RECONCILE.differ);
    assert.ok(d.vsAllocation.lines[1]!.cr.notes.includes('lt-arbitrage-floor'));
    const FAMILY = [hybrid('Tau Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 3), hybrid('Psi Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 2),
      hybrid('Nu Aggressive Hybrid Fund-Reg(G)', 'Aggressive Hybrid', 1.5), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 2.5, { cat: 'Flexi Cap Fund' }),
      row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 4, { cat: 'Corporate Bond Fund' })];
    const f = debtVM(scopeOf(FAMILY), O);
    assert.deepEqual(f.vsAllocation.lines.map((l) => [l.key.split('.').pop(), l.cr.display.text]), [['exposure', '8.06'], ['floor', '0.01'], ['flag', '1.40'], ['line', '9.45']]);
    assert.ok(f.vsAllocation.lines[2]!.cr.notes.includes('lt-debt-flag'));
    assert.match(f.notes.find((n) => n.id === 'lt-debt-flag')!.text, /"As debt and cash"\); taking it as hedged whole, net equity 0, is a default, not yet confirmed by the owner\.$/);
    const delta = debtVM(scopeOf([DELTA]), O);
    assert.deepEqual(delta.vsAllocation.lines.map((l) => l.cr.display.text), ['2.00', '2.00']);
    assert.deepEqual([delta.vsAllocation.same, delta.vsAllocation.text], [true, LT_DEBT_RECONCILE.same]);
  });
});
