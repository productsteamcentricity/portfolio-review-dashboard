// The book of CR-0044. Synthetic: the scheme names are public names of data/refdata; every client, folio, amount, date and
// return is invented. It holds funds of funds that hold index funds or ETFs (one of an index on file, one of an index not on
// file, one of several assets, a gold fund without the words), a fund of funds that does not (Omni), an ETF above the 10% cap,
// an index fund the ranks place among active ELSS funds, and active funds.

import { loadSheetJS } from '../helpers/sheetjs.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { bookBytes, type BookRow } from './make-books.ts';
import { deckDataFlows } from './deck-data-book.ts';
import type { BookInput } from '../parity/both-live.ts';

type Ymd = readonly [number, number, number];
const AS_ON: Ymd = [2026, 11, 30];
/** name, client, asset, category, fund house, invested, market value, purchase date, XIRR and benchmark XIRR as the base file states them. */
const ROWS: ReadonlyArray<readonly [string, 'A' | 'B', string, string, string, number, number, Ymd, number, number]> = [
  ['Quantum Nifty 50 ETF FOF-Reg(G)', 'A', 'Equity', 'Index Funds', 'Quantum', 6100000, 7400000, [2023, 3, 6], 6.3, 11.9],
  ['Motilal Oswal Nasdaq 100 FOF-Reg(G)', 'B', 'Equity', 'Global Funds', 'Motilal Oswal', 2300000, 2700000, [2024, 4, 11], 5.1, 13.8],
  ['ICICI Pru Passive Multi-Asset FoF(G)', 'A', 'Hybrid', 'Multi Asset Allocation', 'ICICI Prudential', 2900000, 3300000, [2024, 1, 22], 5.7, 9.7],
  ['Kotak Gold Fund(G)', 'B', 'Commodity', 'Gold', 'Kotak', 1800000, 2500000, [2023, 9, 14], 7.4, 15.7],
  ['Kotak Multi Asset Omni FOF(G)', 'B', 'Hybrid', 'Multi Asset Allocation', 'Kotak', 2600000, 3100000, [2023, 11, 8], 6.6, 9.9],
  ['Kotak Nifty PSU Bank ETF', 'A', 'Equity', 'Sectoral / Thematic', 'Kotak', 5900000, 8800000, [2023, 2, 14], 9.1, 12.1],
  ['Navi ELSS Tax Saver Nifty 50 Index Fund-Reg(G)', 'B', 'Equity', 'ELSS', 'Navi', 1900000, 2200000, [2024, 2, 7], 6.7, 10.4],
  ['HDFC BSE 500 ETF', 'A', 'Equity', 'Index Funds', 'HDFC', 2700000, 3500000, [2024, 3, 20], 8.2, 10.6],
  ['HDFC Mid Cap Fund-Reg(G)', 'A', 'Equity', 'Mid Cap Fund', 'HDFC', 2100000, 3400000, [2023, 5, 8], 17.3, 14.2],
  ['HSBC Value Fund-Reg(G)', 'B', 'Equity', 'Value / Contra Fund', 'HSBC', 3600000, 5100000, [2023, 7, 3], 8.2, 11.3],
  ['Nippon India Multi Cap Fund(G)', 'B', 'Equity', 'Multi Cap Fund', 'Nippon India', 2900000, 4400000, [2023, 8, 17], 9.8, 12.9],
  ['ICICI Pru Balanced Advantage Fund(G)', 'A', 'Hybrid', 'Balanced Advantage', 'ICICI Prudential', 4700000, 5800000, [2024, 2, 1], 8.8, 8.1],
];
/** The holdings that track an index or a metal, and of them the funds of funds. */
export const TRACKERS = ROWS.map((r) => r[0]).filter((n) => /ETF|Index Fund|FOF-Reg|Passive|Gold/.test(n));
export const TRACKER_FOFS = ROWS.slice(0, 4).map((r) => r[0]);
export const OMNI = 'Kotak Multi Asset Omni FOF(G)';

/** D336: such funds of funds with no current manager on file, in a book without a transactions file, so with under three signals:
 * above the 10% cap (30% and 14% of the book) and under it (5%); an ETF above it with an overlap reading, so with three; and active
 * funds. */
const THIN: typeof ROWS = [
  ['SBI Nifty Midcap 150 Momentum 50 ETF FOF-Reg(G)', 'A', 'Equity', 'Fund of Funds', 'SBI', 12500000, 15000000, [2025, 4, 9], 8.3, 11.7],
  ['HDFC Nifty Metal ETF FOF-Reg(G)', 'B', 'Equity', 'Fund of Funds', 'HDFC', 6200000, 7000000, [2025, 6, 11], 7.7, 9.1],
  ['Motilal Oswal Nifty Metal ETF', 'A', 'Equity', 'Index Funds', 'Motilal Oswal', 5300000, 6000000, [2025, 5, 20], 7.3, 9.1],
  ['Quant Silver ETF FOF-Reg(G)', 'B', 'Commodity', 'Silver', 'Quant', 2100000, 2500000, [2025, 7, 16], 10.4, 12.3],
  ['HDFC Mid Cap Fund-Reg(G)', 'A', 'Equity', 'Mid Cap Fund', 'HDFC', 4100000, 6100000, [2023, 5, 8], 17.3, 14.2],
  ['HSBC Value Fund-Reg(G)', 'B', 'Equity', 'Value / Contra Fund', 'HSBC', 3600000, 4900000, [2023, 7, 3], 8.2, 11.3],
  ['Nippon India Multi Cap Fund(G)', 'B', 'Equity', 'Multi Cap Fund', 'Nippon India', 2900000, 4400000, [2023, 8, 17], 9.8, 12.9],
  ['ICICI Pru Balanced Advantage Fund(G)', 'A', 'Hybrid', 'Balanced Advantage', 'ICICI Prudential', 3300000, 4100000, [2024, 2, 1], 8.8, 8.1],
];
export const THIN_OVER = THIN.slice(0, 2).map((r) => r[0]);
export const THIN_ETF = THIN[2]![0];
export const THIN_UNDER = THIN[3]![0];

export function trackerBook(rows: typeof ROWS = ROWS): BookRow[] {
  return rows.map(([name, c, asset, cat, amc, invested, mv, purchase, xirr, bmxirr], i) => ({
    client: `Sample Client ${c}`, name, asset, cat, amc, product: 'Mutual Funds', folio: `TRK-${300 + i}`, dist: 'Centricity', units: Math.round(mv / 40),
    invested, mv, xirr, bmxirr, days: ymdToDay(...AS_ON)! - ymdToDay(...purchase)!, purchase,
  }));
}
export function trackerInput(kind: 'base' | 'irr'): BookInput {
  const b = trackerBook();
  return { id: `trackers-${kind}`, base: bookBytes(loadSheetJS(), b), irr: kind === 'base' ? null : deckDataFlows(b, []),
    asOn: { text: '30 Nov 2026', day: ymdToDay(...AS_ON)! as number }, family: 'Sample Family', plan: [] };
}
export const thinInput = (): BookInput => ({
  id: 'trackers-thin', base: bookBytes(loadSheetJS(), trackerBook(THIN)), irr: null, asOn: { text: '30 Nov 2026', day: ymdToDay(...AS_ON)! as number }, family: 'Sample Family', plan: [],
});
