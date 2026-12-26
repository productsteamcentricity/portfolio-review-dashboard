// The book of the deck and screen figure rules (CR-0036). Synthetic: the scheme names are public names of data/refdata; every
// client, folio, amount, date and return is invented. It holds what those rules are about: a Value and a Contra fund, a
// Large & Mid Cap and a Multi Cap fund, a fund whose risk data has no 3-year rolling return, one scheme in its Direct and in
// its Regular plan and a second Direct plan, liquid and overnight funds, two hybrids, an ELSS fund, one scheme in two folios,
// a listed share that the funds hold too, and one fund house above the cap.

import { loadSheetJS } from '../helpers/sheetjs.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { bookBytes, type BookRow } from './make-books.ts';
import { BENCH_HEADER, FUND_HEADER, fundRow, serial, toWorkbook, type Cell } from './make-irr-files.ts';
import type { BookInput } from '../parity/both-live.ts';

type Ymd = readonly [number, number, number];
const AS_ON: Ymd = [2026, 11, 30];
const DIR = ' - Direct Plan - Growth';

/** name, client, asset, category, fund house, product, invested, market value, purchase date, benchmark growth a year. */
const ROWS: ReadonlyArray<readonly [string, 'A' | 'B', string, string, string, string, number, number, Ymd, number]> = [
  ['ICICI Pru Value Fund(G)', 'A', 'Equity', 'Value Fund', 'ICICI Prudential', 'Mutual Funds', 9000000, 13100000, [2023, 1, 16], 1.11],
  ['HSBC Value Fund-Reg(G)', 'B', 'Equity', 'Value / Contra Fund', 'HSBC', 'Mutual Funds', 2500000, 3050000, [2023, 6, 5], 1.12],
  ['SBI Contra Fund-Reg(G)', 'A', 'Equity', 'Contra', 'SBI', 'Mutual Funds', 4000000, 5050000, [2023, 3, 10], 1.1],
  ['Mirae Asset Large & Midcap Fund-Reg(G)', 'A', 'Equity', 'Large & Mid Cap', 'Mirae Asset', 'Mutual Funds', 5000000, 6900000, [2022, 9, 1], 1.12],
  ['Nippon India Multi Cap Fund(G)', 'B', 'Equity', 'Multi Cap Fund', 'Nippon India', 'Mutual Funds', 6000000, 9400000, [2022, 7, 20], 1.13],
  ['HSBC Small Cap Fund-Reg(G)', 'A', 'Equity', 'Small Cap Fund', 'HSBC', 'Mutual Funds', 7000000, 7150000, [2024, 2, 12], 1.12],
  ['HDFC Mid Cap Fund-Reg(G)', 'A', 'Equity', 'Mid Cap Fund', 'HDFC', 'Mutual Funds', 3000000, 4600000, [2023, 4, 18], 1.13],
  [`HDFC Mid Cap Fund${DIR}`, 'B', 'Equity', 'Mid Cap Fund', 'HDFC', 'Mutual Funds', 3500000, 5200000, [2023, 5, 22], 1.13],
  [`SBI Large Cap Fund${DIR}`, 'A', 'Equity', 'Large Cap Fund', 'SBI', 'Mutual Funds', 8000000, 9300000, [2024, 1, 8], 1.09],
  ['Axis ELSS-Tax Saver Fund-Reg(G)', 'B', 'Equity', 'Equity Linked Savings Scheme', 'Axis', 'Mutual Funds', 1500000, 1620000, [2024, 3, 5], 1.12],
  ['ICICI Pru Balanced Advantage Fund(G)', 'A', 'Hybrid', 'Balanced Advantage', 'ICICI Prudential', 'Mutual Funds', 8000000, 10400000, [2023, 2, 1], 1.1],
  ['ICICI Pru Equity Savings Fund-Reg(G)', 'B', 'Hybrid', 'Equity Savings', 'ICICI Prudential', 'Mutual Funds', 6000000, 8200000, [2023, 2, 1], 1.1],
  ['ICICI Pru Corp Bond Fund(G)', 'A', 'Debt', 'Corporate Bond', 'ICICI Prudential', 'Mutual Funds', 7000000, 8300000, [2024, 4, 15], 1.07],
  ['SBI Short Term Fund-Reg(G)', 'B', 'Debt', 'Short Duration', 'SBI', 'Mutual Funds', 3000000, 3320000, [2025, 3, 3], 1.07],
  ['Axis Liquid Fund-Reg(G)', 'A', 'Debt', 'Liquid', 'Axis', 'Mutual Funds', 1000000, 1016000, [2026, 9, 10], 1.068],
  ['SBI Overnight Fund-Reg(G)', 'B', 'Debt', 'Overnight Fund', 'SBI', 'Mutual Funds', 400000, 403000, [2026, 10, 12], 1.065],
  ['ICICI Bank Ltd.', 'A', 'Equity', 'Large Cap', '', 'Direct Equity', 2000000, 2900000, [2023, 8, 8], 1.11],
  ['Infosys Ltd.', 'B', 'Equity', 'Large Cap', '', 'Direct Equity', 2400000, 1900000, [2024, 8, 8], 1.08],
];

const days = (d: Ymd): number => ymdToDay(...AS_ON)! - ymdToDay(...d)!;
const rate = (g: number, d: Ymd): number => (Math.pow(g, 365 / days(d)) - 1) * 100;

/** The rows, with a second folio of the Contra fund, bought later. */
export function deckDataBook(): BookRow[] {
  const out: BookRow[] = [];
  const push = (r: (typeof ROWS)[number]): void => {
    const [name, c, asset, cat, amc, product, invested, mv, purchase, bench] = r;
    out.push({ client: `Sample Client ${c}`, name, asset, cat, amc, product, folio: `DDB-${100 + out.length}`, dist: out.length % 5 === 4 ? 'Other Distributor' : 'Centricity',
      units: Math.round(mv / 40), invested, mv, xirr: Math.round(rate(mv / invested, purchase) * 100) / 100, bmxirr: Math.round((bench - 1) * 10000) / 100, days: days(purchase), purchase });
  };
  for (const r of ROWS) push(r);
  push(['SBI Contra Fund-Reg(G)', 'A', 'Equity', 'Contra', 'SBI', 'Mutual Funds', 1500000, 1380000, [2025, 10, 6], 1.05]);
  return out;
}

/** The book's transactions: a purchase and the closing value of every row (but for the names in `without`). */
export function deckDataFlows(book: readonly BookRow[], without: readonly string[] = []): Uint8Array {
  const at = (d: Ymd): Cell => ({ v: serial(...d), z: 'dd-mmm-yyyy' });
  const fund: Cell[][] = [FUND_HEADER as Cell[]]; const bench: Cell[][] = [BENCH_HEADER as Cell[]];
  for (const h of book) {
    if (without.includes(h.name)) continue;
    const u = h.units!;
    const rows = [fundRow(h.client, h.name, h.folio, h.asset, at(h.purchase), 'Purchase', null, h.invested / u, -h.invested, h.dist),
      fundRow(h.client, h.name, h.folio, h.asset, at(AS_ON), null, 'Closing', h.mv / u, h.mv, h.dist)];
    for (const r of rows) { r[5] = h.product; fund.push(r); }
    const idx = h.asset === 'Debt' ? 'CRISIL Composite Bond Index' : 'Nifty 500 TRI';
    bench.push([h.client, h.name, h.asset, h.product, at(h.purchase), idx, -h.invested],
      [h.client, h.name, h.asset, h.product, at(AS_ON), idx, Math.round(h.invested * Math.pow(1 + h.bmxirr / 100, h.days / 365))]);
  }
  return toWorkbook(loadSheetJS(), [{ name: 'SI Xirr', rows: fund }, { name: 'SI Bmxirr', rows: bench }]);
}

/** `irr` adds the transactions file; `partial` leaves the largest equity holding out of it. */
export function deckDataInput(kind: 'base' | 'irr' | 'partial'): BookInput {
  const b = deckDataBook();
  return { id: `deck-data-${kind}`, base: bookBytes(loadSheetJS(), b), irr: kind === 'base' ? null : deckDataFlows(b, kind === 'partial' ? ['ICICI Pru Value Fund(G)'] : []),
    asOn: { text: '30 Nov 2026', day: ymdToDay(...AS_ON)! as number }, family: 'Sample Family', plan: [] };
}
