// W-238: a synthetic book with fund houses at the edge of the 20% cap for one fund house (the review V-210, F4; CR-0036 moved it from
// 25% with the cap, five points a house, so that every amount beyond the cap stays):
// Rs 100 Cr of mutual funds in five houses, one client, every amount invented, real scheme names of the public reference data.
// Hand arithmetic, on the Rs 100 Cr mutual fund book:
//   Axis 10 + 13.4 = Rs 23.40 Cr, 23.40%: Rs 3.40 Cr beyond the cap;
//   HDFC Rs 21.15 Cr, 21.15%: Rs 1.15 Cr beyond;
//   SBI Rs 20.01 Cr, 20.01%: Rs 0.01 Cr beyond (above the cap by less than one printed decimal of a share);
//   Kotak Rs 19.50 Cr and ICICI Prudential Rs 15.94 Cr: under the cap.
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
    id: 'w238-cap-edge', ipsProfile: 2, title: 'Rs 100 Cr in six equity funds of five houses, three above the 20% cap, one by Rs 0.01 Cr',
    note: 'Axis 23.40%, HDFC 21.15%, SBI 20.01%, Kotak 19.50% and ICICI Prudential 15.94% of the Rs 100 Cr mutual fund book; Rs 4.56 Cr beyond the 20% cap together.',
    book: [
      row(1, 'Axis Large Cap Fund-Reg(G)', 10, 'Large Cap Fund', 'Axis'), row(2, 'Axis Flexi Cap Fund-Reg(G)', 13.4, 'Flexi Cap Fund', 'Axis'),
      row(3, 'HDFC Flexi Cap Fund(G)', 21.15, 'Flexi Cap Fund', 'HDFC'), row(4, 'SBI Large Cap Fund-Reg(G)', 20.01, 'Large Cap Fund', 'SBI'),
      row(5, 'ICICI Pru Large Cap Fund(G)', 15.94, 'Large Cap Fund', 'ICICI Prudential'),
      row(6, 'Kotak Large Cap Fund(G)', 19.5, 'Large Cap Fund', 'Kotak'),
    ],
  };
}
