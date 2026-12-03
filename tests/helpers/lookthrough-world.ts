// A small synthetic look-through world for the overlap, fund-house and scope tests: made-up funds whose company weights are
// chosen so that every figure can be worked out by hand, and the review parts of a book on them. No client data, and no
// figure of the engines.

import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Review } from '../../app/src/model/review.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { refdataBlock } from './legacy-engine.ts';
import { loadSheetJS } from './sheetjs.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, type Block } from '../../app/src/engine/lookthrough/provider.ts';

type Stock = [name: string, pct: number, mcap: string];
const stock = (name: string, pct: number): Stock => [name, pct, 'Large Cap'];
const equity = (stocks: Stock[], mcap: Record<string, number> = { 'Large Cap': 100 }): object => ({ mcap, sector: { Bank: 60, IT: 40 }, stocks });

const EQUITY: Block = {
  /* 30 in HDFC Bank on two lines, a short position, cash and the source's own "Others"; 60 in companies */
  'Papa Flexi Cap Fund-Reg(G)': equity([stock('HDFC Bank Ltd.', 20), stock('HDFC Bank Limited', 10), stock('Infosys Ltd.', 20),
    stock('Cummins India Ltd.', 10), stock('Shorted Steel Ltd.', -3), stock('Nil Weight Ltd.', 0), stock('TREPS', 5), stock('Others', 10)]),
  /* Cummins Inc is not Cummins India */
  'Quebec Large Cap Fund-Reg(G)': equity([stock('Infosys Ltd.', 25), stock('Cummins Inc', 12), stock('HDFC Bank Ltd.', 10),
    stock('Shorted Steel Ltd.', -2), stock('Nil Weight Ltd.', 1), stock('TREPS', 4), stock('Others', 8)], { 'Large Cap': 50, 'Mid Cap': 50 }),
  /* no company in common with the others but HDFC Bank at 7.126 */
  'Romeo Value Fund-Reg(G)': equity([stock('HDFC Bank Ltd.', 7.126), stock('Romeo Own Company Ltd.', 80)]),
  /* near 100, one company under two spellings without an ISIN: the smaller weights add up to 99.6 (one and two), 99.5 (one and four) and 99.49 (one and three) */
  'Index One Fund-Reg(G)': equity([stock('Infosys Ltd.', 50.25), stock('Twin Company Ltd.', 49.5)]),
  'Index Two Fund-Reg(G)': equity([stock('Infosys Ltd.', 50.5), stock('Twin Company Limited', 49.35)]),
  'Index Three Fund-Reg(G)': equity([stock('Infosys Ltd.', 50), stock('Twin Company Ltd.', 49.49)]),
  'Index Four Fund-Reg(G)': equity([stock('Infosys Ltd.', 50), stock('Twin Company Ltd.', 49.5)]),
  /* the source lists 102.5% of both */
  'Over One Fund-Reg(G)': equity([stock('Over Company A Ltd.', 60), stock('Over Company B Ltd.', 42.5)]),
  'Over Two Fund-Reg(G)': equity([stock('Over Company A Ltd.', 60), stock('Over Company B Ltd.', 42.5)]),
  /* a record that names no company */
  'Sierra Nameless Fund-Reg(G)': equity([stock('TREPS', 6), stock('Others', 94)]),
};
const HYBRID: Block = {
  'Hotel Aggressive Hybrid Fund-Reg(G)': {
    eq: { weight: 60, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [stock('HDFC Bank Ltd.', 25), stock('Hotel Own Company Ltd.', 35)] },
    db: { weight: 40, sector: { 'G-Sec': 100 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } },
  },
};
const DEBT: Block = {
  'Delta Corporate Bond Fund-Reg(G)': { sector: { Finance: 100 }, rating: { AAA: 60, 'AA+': 40 }, issuer: { 'Omega Finance Ltd.': 100 } },
};
const MF_PERF: Block = {
  ...Object.fromEntries([...Object.keys(EQUITY), ...Object.keys(HYBRID)].map((k) => [k, {}])),
  'Delta Corporate Bond Fund-Reg(G)': { debt: { YTM: 7, ModDur: 3 } },
};
const STOCK_RET: Block = {
  cummins: { isin: 'INE298A01020', n: 'Cummins India Ltd.' }, 'hdfc bank': { isin: 'INE040A01034', n: 'HDFC Bank Ltd.' },
  infosys: { isin: 'INE009A01021', n: 'Infosys Ltd.' },
};
const STOCK_INFO: Block = { 'hdfc bank': ['Large Cap', 'Bank'], infosys: ['Large Cap', 'IT'] };

const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
export const WORLD = buildLookthroughContext({ EQUITY_ANALYTICS: EQUITY, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: DEBT, STOCK_INFO, STOCK_RET, MF_PERF, asOn: {} }, match);

const xlsx = loadSheetJS();
/** The review parts of a synthetic book, its holdings resolved on the world above. */
export function reviewOf(book: readonly BookRow[]): Pick<Review, 'clients' | 'distributors' | 'holdings'> {
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  return { clients: loaded.base.clients, distributors: loaded.base.distributors, holdings: resolveHoldings(loaded.base.holdings, match).holdings };
}
