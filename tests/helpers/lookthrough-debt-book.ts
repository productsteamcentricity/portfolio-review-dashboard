// Synthetic analytics records and books for the debt look-through tests (M4b V4, W-32; AC-07, AC-08): scheme names made up
// for the tests, a synthetic client, no client data. The debt records are those of the M4b plan's book K and its hand cases
// (plan section 3), the same as tests/unit/views/lookthrough-vm.test.ts uses, plus Iota, an
// equity scheme with a sector under 2% (AC-07: "equity sectors untouched").

import type { BookRow } from '../fixtures/make-books.ts';
import type { ScopeLookthrough } from '../../app/src/model/lookthrough.ts';
import type { Value, DayNumber } from '../../app/src/model/value.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { loadSheetJS } from './sheetjs.ts';
import { bookRow, committedRatingMap } from './lookthrough.ts';
import { refdataBlock } from './legacy-engine.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, lookthroughOf, type Block } from '../../app/src/engine/lookthrough/provider.ts';
import { itemsOf } from '../../app/src/engine/lookthrough/block.ts';
import { computeEquity } from '../../app/src/engine/lookthrough/equity.ts';
import { computeDebt } from '../../app/src/engine/lookthrough/debt.ts';
import { scopeAllocation } from '../../app/src/engine/lookthrough/figures.ts';
import { present } from '../../app/src/engine/value.ts';
import { computeOverlap } from '../../app/src/engine/overlap.ts';
import type { Holding } from '../../app/src/model/holding.ts';

const CR = 1e7;
const xlsx = loadSheetJS();
const eq = (weight: number, stocks: unknown[], sector: Record<string, number> = { Bank: 100 }) => ({ weight, mcap: { 'Large Cap': 100 }, sector, stocks });
const cashDebt = (weight: number) => ({ weight, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 100 }, issuer: { 'Net Current Asset': 100 } });

const EQUITY: Block = {
  'Alpha Flexi Cap Fund-Reg(G)': {
    mcap: { 'Large Cap': 80, 'Small Cap': 20 }, sector: { Bank: 60, IT: 40 },
    stocks: [['HDFC Bank Ltd.', 50, 'Large Cap'], ['Infosys Ltd.', 40, 'Large Cap'], ['Tri-Party Repo (TREPS)', 5, ''], ['Others', 3, 'Others']],
  },
  /* AC-07: an equity sector under 2% stays a line of its own (the debt fold never touches equity) */
  'Iota Focused Fund-Reg(G)': { mcap: { 'Large Cap': 100 }, sector: { Bank: 98.5, IT: 1.5 }, stocks: [['HDFC Bank Ltd.', 98.5, 'Large Cap'], ['Infosys Ltd.', 1.5, 'Large Cap']] },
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
  /* CR-0076: a hybrid fund that is no arbitrage fund, with the list of Gamma: the overlap's known answers rest on it (BOOK_PHI) */
  'Phi Equity Savings Fund-Reg(G)': { eq: eq(70, [['Infosys Ltd.', 70, 'Large Cap']], { IT: 100 }), db: cashDebt(30) },
  'Nu Aggressive Hybrid Fund-Reg(G)': { eq: eq(70, [['HDFC Bank Ltd.', 70, 'Large Cap']]), db: cashDebt(34) },
  'Psi Arbitrage Fund-Reg(G)': { eq: eq(70, [['Infosys Ltd.', 70, 'Large Cap']], { IT: 100 }), db: cashDebt(30) },
  'Rho Arbitrage Fund-Reg(G)': { eq: eq(70, [['Infosys Ltd.', 70, 'Large Cap']], { IT: 100 }), db: cashDebt(100.5) },
  'Tau Arbitrage Fund-Reg(G)': { eq: eq(68.86, [['Infosys Ltd.', 68.86, 'Large Cap']], { IT: 100 }), db: cashDebt(100.25) },
};
const HYBRID_ROWS: Block = {
  'Nu Aggressive Hybrid Fund-Reg(G)': { asOn: '2026-10-31', cash: [[-4, 'Others', 'Cash & Equivalent', 'Net Current Asset']] },
  'Psi Arbitrage Fund-Reg(G)': { asOn: '2026-10-31' },
  'Rho Arbitrage Fund-Reg(G)': { asOn: '2026-10-31', futures: [['INE009A01021', -70.5]] },
  'Tau Arbitrage Fund-Reg(G)': { asOn: '2026-10-31', futures: [['INE009A01021', -69.12]] },
};
/** W-33: a name made of markup, for the render tests (it must print as text, never as an element). */
export const MARKUP = '<img src=x onerror=alert(1)>';
const DEBT: Block = {
  'Delta Corporate Bond Fund-Reg(G)': {
    sector: { Finance: 70, 'G-Sec': 30 }, rating: { AAA: 60, 'AA+': 25, D: 5, 'Cash & Equivalent': 8, 'Mutual Fund Units': 2 },
    issuer: { 'Omega Finance Ltd.': 40, 'Sigma Power Ltd.': 30 },
  },
  'Lambda Credit Risk Fund-Reg(G)': {
    sector: { Finance: 100 }, rating: { AAA: 100 },
    issuer: { 'Lambda Issuer A Ltd.': 40, 'Lambda Issuer B Ltd.': 30, 'Lambda Issuer C Ltd.': 20, 'Lambda Issuer D Ltd.': 2, 'Lambda Issuer E Ltd.': 1.5, 'Lambda Issuer F Ltd.': 1, 'Lambda Issuer G Ltd.': 0.5 },
  },
  'Xi Dynamic Bond Fund-Reg(G)': { sector: { Finance: 121.1, Others: -21.1 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } },
  /* W-33 (review V-25 follow-up 1): a fund, its sector, rating and issuer named with markup; the screen prints them as text */
  [MARKUP]: { sector: { [MARKUP]: 100 }, rating: { AAA: 100 }, issuer: { [MARKUP]: 100 } },
};
const keys = [...Object.keys(EQUITY), ...Object.keys(HYBRID), ...Object.keys(DEBT)];
export const MF_PERF: Block = {
  ...Object.fromEntries(keys.map((k) => [k, {}])),
  'Delta Corporate Bond Fund-Reg(G)': { debt: { YTM: 7.2, ModDur: 3 } }, 'Epsilon Gilt Fund-Reg(G)': { debt: { YTM: 6, ModDur: null } },
};
const STOCK_RET: Block = { 'hdfc bank': { isin: 'INE040A01034', n: 'HDFC Bank Ltd.' }, infosys: { isin: 'INE009A01021', n: 'Infosys Ltd.' } };
const STOCK_INFO: Block = { 'hdfc bank': ['Large Cap', 'Bank'], infosys: ['Large Cap', 'IT'] };
const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const ctx = buildLookthroughContext({ EQUITY_ANALYTICS: EQUITY, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: DEBT, STOCK_INFO, STOCK_RET, MF_PERF, HYBRID_ROWS, asOn: {} }, match);

let folio = 0;
/** A row of a synthetic book, Crore. */
export const row = (name: string, asset: string, cr: number, over: Partial<BookRow> = {}): BookRow => bookRow({ name, asset, mv: cr * CR, folio: `D${++folio}`, ...over });
export const hybrid = (name: string, cat: string, cr = 1): BookRow => row(name, 'Hybrid', cr, { cat });
export const ALPHA = row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 1, { cat: 'Flexi Cap Fund' });
export const BETA = row('Beta Balanced Advantage Fund-Reg(G)', 'Hybrid', 1, { cat: 'Balanced Advantage' });
export const GAMMA = row('Gamma Arbitrage Fund-Reg(G)', 'Equity', 1, { cat: 'Arbitrage Fund' });
export const HDFC = row('HDFC Bank', 'Equity', 0.5, { product: 'Direct Equity' });
export const PHI = row('Phi Equity Savings Fund-Reg(G)', 'Hybrid', 1, { cat: 'Equity Savings' });
export const DELTA = row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 2, { cat: 'Corporate Bond Fund' });
export const EPSILON = row('Epsilon Gilt Fund-Reg(G)', 'Debt', 1, { cat: 'Gilt Fund' });
export const GOLD = row('Zeta Gold ETF', 'Commodity', 0.5);
export const SGB = row('Sovereign Gold Bond 2031', 'Debt', 1, { product: 'Bonds' });
export const LAMBDA = row('Lambda Credit Risk Fund-Reg(G)', 'Debt', 1, { cat: 'Credit Risk Fund' });
export const IOTA = row('Iota Focused Fund-Reg(G)', 'Equity', 1, { cat: 'Focused Fund' });
export const XI = row('Xi Dynamic Bond Fund-Reg(G)', 'Debt', 1, { cat: 'Dynamic Bond' });
/** W-33: a debt fund, its holding and its issuer named with markup (1 Crore). */
export const MARKUP_FUND = row(MARKUP, 'Debt', 1, { cat: 'Corporate Bond Fund' });
/** The plan's book K (section 3), Crore: total 6. */
export const BOOK_K = [ALPHA, BETA, GAMMA, HDFC, DELTA, GOLD];
/** CR-0076 (D491): book K with Phi in Gamma's place. Gamma, an arbitrage fund, is in no overlap; Phi's list is the same, so the overlap's
 * known answers worked by hand on book K (50.00, 40.00, 0.00) stand on this book. */
export const BOOK_PHI = [ALPHA, BETA, PHI, HDFC, DELTA, GOLD];
/** The W-23 family, Crore: total 13. */
export const W23_FAMILY = [hybrid('Tau Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 3), hybrid('Psi Arbitrage Fund-Reg(G)', 'Arbitrage Fund', 2),
  hybrid('Nu Aggressive Hybrid Fund-Reg(G)', 'Aggressive Hybrid', 1.5), row('Alpha Flexi Cap Fund-Reg(G)', 'Equity', 2.5, { cat: 'Flexi Cap Fund' }),
  row('Delta Corporate Bond Fund-Reg(G)', 'Debt', 4, { cat: 'Corporate Bond Fund' })];

function included(book: readonly BookRow[]) {
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  if (!isLoaded(loaded)) throw new Error('the synthetic book did not load');
  return resolveHoldings(loaded.base.holdings, match).holdings.filter((h) => h.inclusion.status === 'included');
}

/** One scope of the whole book, with the view options that name its holdings. */
export function debtScope(book: readonly BookRow[]): { scope: ScopeLookthrough; holdings: Holding[]; opts: { unit: 'crore'; holdingLabel: (id: string) => string; mfAsOn?: Value<DayNumber> } } {
  const hs = included(book);
  const items = itemsOf(hs, new Map(hs.map((h) => [h.id, lookthroughOf(h, ctx)] as const)));
  const cmv = present(items.reduce((s, x) => s + x.cmv, 0), 'cr', { sources: [], method: 'test' });
  const scope = { equity: computeEquity(items, cmv), debt: computeDebt(items, committedRatingMap(), MF_PERF), allocation: scopeAllocation(items, cmv), overlap: computeOverlap(items) } as ScopeLookthrough;
  const names = new Map(hs.map((h) => [h.id as string, h.instrumentName]));
  return { scope, holdings: hs, opts: { unit: 'crore', holdingLabel: (id) => names.get(id) ?? 'Holding without a name' } };
}

/** 31 Oct 2026 as the MF Monitor's recorded date. */
export const MF_DATE: Value<DayNumber> = present(Date.UTC(2026, 9, 31) / 864e5, 'date', { sources: ['MF_PERF'], method: 'test' }) as Value<DayNumber>;
