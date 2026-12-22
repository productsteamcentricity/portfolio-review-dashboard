// W-238: a synthetic book with fund houses at the edge of the 25% cap of the Aggressive IPS profile (the review V-210, F4):
// Rs 100 Cr of mutual funds in four houses, one client, every amount invented, real scheme names of the public reference data.
// Hand arithmetic, on the Rs 100 Cr mutual fund book:
//   Axis 15 + 13.4 = Rs 28.40 Cr, 28.40%: Rs 3.40 Cr beyond the cap;
//   HDFC Rs 26.15 Cr, 26.15%: Rs 1.15 Cr beyond;
//   SBI Rs 25.01 Cr, 25.01%: Rs 0.01 Cr beyond (above the cap by less than one printed decimal of a share);
//   ICICI Prudential Rs 20.44 Cr, 20.44%: under the cap.
// The three houses above the cap, together: Rs 4.56 Cr beyond it.

import type { RepCase } from './cio-representative-books.ts';
import type { BookRow } from './make-books.ts';

const CR = 1e7;
function row(n: number, name: string, cr: number, cat: string, amc: string): BookRow {
  return {
    client: 'Sample Client A', name, cat, asset: 'Equity', folio: `W238-${n}`, amc, product: 'Mutual Funds', dist: 'Centricity',
    units: 1000 + n * 37, invested: Math.round(cr * CR * 0.78), mv: Math.round(cr * CR), xirr: 13.4, bmxirr: 12.6, days: 1100, purchase: [2023, 11, 27],
  };
}

// W-243 (release/batch-4, with CR-0025): the book is on Growth (index 2 of the three profiles), which carries the former Aggressive
// bands row for row, so every figure and verdict of the book stays (as CR-0025 moved the representative books).
export function capEdgeBook(): RepCase {
  return {
    id: 'w238-cap-edge', ipsProfile: 2, title: 'Rs 100 Cr in five equity funds of four houses, three above the 25% cap, one by Rs 0.01 Cr',
    note: 'Axis 28.40%, HDFC 26.15%, SBI 25.01% and ICICI Prudential 20.44% of the Rs 100 Cr mutual fund book; Rs 4.56 Cr beyond the 25% cap together.',
    book: [
      row(1, 'Axis Large Cap Fund-Reg(G)', 15, 'Large Cap Fund', 'Axis'), row(2, 'Axis Flexi Cap Fund-Reg(G)', 13.4, 'Flexi Cap Fund', 'Axis'),
      row(3, 'HDFC Flexi Cap Fund(G)', 26.15, 'Flexi Cap Fund', 'HDFC'), row(4, 'SBI Large Cap Fund-Reg(G)', 25.01, 'Large Cap Fund', 'SBI'),
      row(5, 'ICICI Pru Large Cap Fund(G)', 20.44, 'Large Cap Fund', 'ICICI Prudential'),
    ],
  };
}
