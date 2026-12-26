// The second book of the figure rules (CR-0036, round 2). Synthetic: the scheme names are public names of data/refdata; every
// client, folio, amount, date and return is invented. It holds what the first book (deck-data-book.ts) does not: index funds
// whose own index is and is not on file, a scheme with only a Direct plan, a "Value / Contra" fund, a plan whose expense ratio
// is not on file beside another plan's that is, a gap of exactly one percentage point, and schemes in two folios with two
// XIRRs, on one side of their benchmarks and on both.

import { loadSheetJS } from '../helpers/sheetjs.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { bookBytes, type BookRow } from './make-books.ts';
import { deckDataFlows } from './deck-data-book.ts';
import type { BookInput } from '../parity/both-live.ts';

type Ymd = readonly [number, number, number];
const AS_ON: Ymd = [2026, 11, 30];
/** name, client, asset, category, fund house, invested, market value, purchase date, XIRR and benchmark XIRR as the base file states them. */
const ROWS: ReadonlyArray<readonly [string, 'A' | 'B', string, string, string, number, number, Ymd, number, number]> = [
  ['Kotak Nifty PSU Bank ETF', 'A', 'Equity', 'Sectoral / Thematic', 'Kotak', 4100000, 6200000, [2023, 2, 14], 13.3, 12.1],
  ['DSP Nifty Midcap 150 Quality 50 Index Fund-Reg(G)', 'B', 'Equity', 'Index Funds', 'DSP', 3300000, 4000000, [2024, 1, 9], 7.1, 12.6],
  ['HDFC BSE 500 ETF', 'A', 'Equity', 'Index Funds', 'HDFC', 2700000, 3300000, [2024, 3, 20], 11, 10],
  ['Zerodha CASE Nifty LargeMidcap 250 Index Fund(G)-Direct Plan', 'B', 'Equity', 'Index Funds', 'Zerodha', 1900000, 2300000, [2024, 6, 3], 8.7, 9.4],
  ['HSBC Value Fund-Reg(G)', 'B', 'Equity', 'Value / Contra Fund', 'HSBC', 3600000, 5100000, [2023, 7, 3], 12.2, 11.3],
  ['Aditya Birla SL Floating Rate Fund-Ret(G)', 'A', 'Debt', 'Floating Rate Fund', 'Aditya Birla Sun Life', 5300000, 5900000, [2025, 1, 15], 6.2, 6.8],
  ['ICICI Pru Balanced Advantage Fund(G)', 'A', 'Hybrid', 'Balanced Advantage', 'ICICI Prudential', 4700000, 5800000, [2024, 2, 1], 8.8, 8.1],
  ['HDFC Mid Cap Fund-Reg(G)', 'A', 'Equity', 'Mid Cap Fund', 'HDFC', 2100000, 3400000, [2023, 5, 8], 17.3, 14.2],
  ['HDFC Mid Cap Fund-Reg(G)', 'A', 'Equity', 'Mid Cap Fund', 'HDFC', 2300000, 2600000, [2025, 2, 11], 15.9, 13.7],
  ['Nippon India Multi Cap Fund(G)', 'B', 'Equity', 'Multi Cap Fund', 'Nippon India', 2900000, 4400000, [2023, 8, 17], 14.8, 12.9],
  ['Nippon India Multi Cap Fund(G)', 'B', 'Equity', 'Multi Cap Fund', 'Nippon India', 1700000, 1650000, [2025, 9, 22], -3.1, 5.2],
];

export function secondBook(): BookRow[] {
  return ROWS.map(([name, c, asset, cat, amc, invested, mv, purchase, xirr, bmxirr], i) => ({
    client: `Sample Client ${c}`, name, asset, cat, amc, product: 'Mutual Funds', folio: `DDC-${200 + i}`, dist: 'Centricity', units: Math.round(mv / 40),
    invested, mv, xirr, bmxirr, days: ymdToDay(...AS_ON)! - ymdToDay(...purchase)!, purchase,
  }));
}
/** `irr` adds the transactions file; `partial` leaves the largest equity fund out of it. */
export function secondInput(kind: 'base' | 'irr' | 'partial'): BookInput {
  const b = secondBook();
  return { id: `deck-data-2-${kind}`, base: bookBytes(loadSheetJS(), b), irr: kind === 'base' ? null : deckDataFlows(b, kind === 'partial' ? ['Kotak Nifty PSU Bank ETF'] : []),
    asOn: { text: '30 Nov 2026', day: ymdToDay(...AS_ON)! as number }, family: 'Sample Family', plan: [] };
}
