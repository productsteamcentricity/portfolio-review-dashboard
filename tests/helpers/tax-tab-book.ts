// W-176: the synthetic book of section 7's tests (tests/parity/taxation-tab.parity.test.ts, tests/views/taxation-tab.test.ts,
// tests/exports/pptx/c34-taxation.test.ts): invented names, amounts and dates.

import { createStore } from '../../app/src/ui/store.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import { loadSheetJS } from './sheetjs.ts';
import { bookBytes, type BookRow } from '../fixtures/make-books.ts';
import { FUND_HEADER, dateCell, fundRow, toWorkbook, type Cell } from '../fixtures/make-irr-files.ts';
import { nodeWiring } from './node-wiring.ts';
import { memoryPrefs } from './sample-review.ts';

const xlsx = loadSheetJS();
export type TabBook = { book: BookRow[]; flows: Cell[][] };
export const AS_ON = ymdToDay(2026, 9, 30)!;
const A = 'Sample Client A';
const B = 'Sample Client B';
const MF = 'Mutual Funds';
export const hold = (client: string, name: string, cat: string, asset: string, product: string, units: number | null, invested: number, mv: number, o: Partial<BookRow> = {}): BookRow =>
  ({ client, name, cat, asset, folio: '', amc: 'Sample Mutual Fund', product, dist: 'Sample Distributor 1', units, invested, mv, xirr: 10, bmxirr: 9, days: 300, purchase: [2024, 1, 1], ...o });
export const flow = (client: string, name: string, ymd: [number, number, number], type: string, price: number | null, amount: number): Cell[] =>
  fundRow(client, name, '', 'Equity', dateCell(ymd[0], ymd[1], ymd[2]), type, null, price, amount, 'Sample Distributor 1');

/** The book: two clients; long and short lots, losses in both terms, a Sec 198 gain above the exemption, a debt fund
 * on both sides of 1 Apr 2023, an ELSS lot in lock-in, a share held directly and a crypto holding (no set-off). */
export const TAB_BOOK: { book: BookRow[]; flows: Cell[][] } = {
  book: [
    hold(A, 'Sample Bluechip Fund - Regular Plan - Growth', 'Large Cap Fund', 'Equity', MF, 1000, 100000, 260000),
    hold(A, 'Sample Emerging Smallcap Fund - Regular Plan - Growth', 'Small Cap Fund', 'Equity', MF, 500, 100000, 70000),
    hold(A, 'Sample Midcap Opportunities Fund - Regular Plan - Growth', 'Mid Cap Fund', 'Equity', MF, 400, 40000, 34000),
    hold(A, 'Sample Corporate Bond Fund - Regular Plan - Growth', 'Corporate Bond Fund', 'Debt', MF, 2000, 20500, 24000),
    hold(A, 'Sample Tax Saver Fund - Regular Plan - Growth', 'ELSS', 'Equity', MF, 200, 20000, 30000),
    hold(A, 'Sample Crypto Basket', 'Crypto', 'Equity', 'Crypto', 10, 50000, 30000, { amc: '' }),
    hold(B, 'Sample Industries Limited', 'Direct Equity', 'Equity', 'Equity', 40, 40000, 250000, { amc: '' }),
    hold(B, 'Sample Contra Value Fund - Regular Plan - Growth', 'Contra Fund', 'Equity', MF, 150, 15000, 9000),
    hold(B, 'Sample Focused Equity Fund - Regular Plan - Growth', 'Focused Fund', 'Equity', MF, 300, 30000, 31000),
  ],
  flows: [
    flow(A, 'Sample Bluechip Fund - Regular Plan - Growth', [2024, 1, 10], 'Purchase', 100, -100000),
    flow(A, 'Sample Emerging Smallcap Fund - Regular Plan - Growth', [2024, 3, 1], 'Purchase', 200, -100000),
    flow(A, 'Sample Midcap Opportunities Fund - Regular Plan - Growth', [2026, 2, 1], 'Purchase', 100, -40000),
    flow(A, 'Sample Corporate Bond Fund - Regular Plan - Growth', [2023, 3, 1], 'Purchase', 10, -10000),
    flow(A, 'Sample Corporate Bond Fund - Regular Plan - Growth', [2023, 5, 1], 'Purchase', 10.5, -10500),
    flow(A, 'Sample Tax Saver Fund - Regular Plan - Growth', [2023, 1, 15], 'Purchase', 100, -10000),
    flow(A, 'Sample Tax Saver Fund - Regular Plan - Growth', [2024, 1, 15], 'Purchase', 100, -10000),
    flow(A, 'Sample Crypto Basket', [2025, 6, 1], 'Purchase', 5000, -50000),
    flow(B, 'Sample Industries Limited', [2023, 11, 20], 'Buy', 1000, -40000),
    flow(B, 'Sample Contra Value Fund - Regular Plan - Growth', [2026, 4, 1], 'Purchase', 100, -15000),
    flow(B, 'Sample Focused Equity Fund - Regular Plan - Growth', [2024, 6, 1], 'Purchase', 100, -20000),
    flow(B, 'Sample Focused Equity Fund - Regular Plan - Growth', [2026, 6, 1], 'Purchase', 100, -10000),
  ],
};

/** The store with the book and its IRR file accepted, as on 30 Sep 2026. */
export function tabStore(book: TabBook = TAB_BOOK) {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
  store.dispatch({ type: 'file-picked', fileName: 'tab-book.xlsx', bytes: bookBytes(xlsx, book.book) });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  store.dispatch({ type: 'irr-picked', fileName: 'tab-irr.xlsx', bytes: toWorkbook(xlsx, [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...book.flows] }]) });
  store.dispatch({ type: 'irr-accept' });
  return store;
}


/** The two files of a book, as the store and the live engine read them. */
export const tabFiles = (book: TabBook = TAB_BOOK): { base: Uint8Array; irr: Uint8Array } =>
  ({ base: bookBytes(xlsx, book.book), irr: toWorkbook(xlsx, [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...book.flows] }]) });
