// The three books of the deck tests (CR-0035): small (under 5 holdings), large (over 50 holdings, with PMS, AIF, bonds and
// direct shares) and a multi-member family (three members, three distributors). Every client, distributor, folio, amount, unit,
// date and return is invented. The scheme, strategy and company names are public names of the committed reference data
// (data/refdata), taken from the books of cio-representative-books.ts, so that the look-through, the overlap and the
// performance tables join. Nothing comes from a client file or from any deck.

import type { BookRow } from './make-books.ts';
import { rep1, rep2, rep3, rep5 } from './cio-representative-books.ts';

const LAKH = 100_000;

export type DeckBook = {
  id: 'small' | 'large' | 'family';
  title: string;
  /** How many holdings, members and distributors the book has (pinned by the tests). */
  holdings: number;
  members: number;
  distributors: number;
  book: BookRow[];
};

function maker(prefix: string) {
  let n = 0;
  return (name: string, lakh: number, cat: string, over: Partial<BookRow> = {}): BookRow => ({
    client: 'Sample Member One', name, cat, asset: 'Equity', folio: `${prefix}-${++n}`, amc: '', product: 'Mutual Funds', dist: 'Centricity',
    units: 900 + n * 41, invested: Math.round(lakh * LAKH * 0.8), mv: Math.round(lakh * LAKH), xirr: 11.2 + (n % 5), bmxirr: 11.9, days: 760, purchase: [2024, 5, 13], ...over,
  });
}

/** Four holdings of one investor: two equity funds, a corporate bond fund and a liquid fund (Rs 60 Lakh). */
export function smallBook(): DeckBook {
  const r = maker('DS');
  const debt = { asset: 'Debt', xirr: 7.1, bmxirr: 6.9 };
  return {
    id: 'small', title: 'four holdings, one investor', holdings: 4, members: 1, distributors: 1,
    book: [
      r('SBI Large Cap Fund-Reg(G)', 24, 'Large Cap Fund', { amc: 'SBI' }), r('Axis Flexi Cap Fund-Reg(G)', 18, 'Flexi Cap Fund', { amc: 'Axis' }),
      r('HSBC Corporate Bond Fund-Reg(G)', 12, 'Corporate Bond Fund', { ...debt, amc: 'HSBC' }), r('Axis Liquid Fund-Reg(G)', 6, 'Liquid Fund', { ...debt, amc: 'Axis' }),
    ],
  };
}

/** Sixteen holdings of a family of three with three distributors: eleven equity funds, two debt funds, a hybrid, a gold ETF, a PMS. */
export function familyBook(): DeckBook {
  const r = maker('DF');
  const two = { client: 'Sample Member Two' };
  const three = { client: 'Sample Family Trust' };
  const b = { dist: 'Sample Distributor Beta' };
  const c = { dist: 'Sample Distributor Gamma' };
  const debt = { asset: 'Debt', xirr: 7.2, bmxirr: 6.9 };
  return {
    id: 'family', title: 'sixteen holdings, a family of three', holdings: 16, members: 3, distributors: 3,
    book: [
      r('Axis Large Cap Fund-Reg(G)', 62, 'Large Cap Fund', { amc: 'Axis' }), r('Mirae Asset Large Cap Fund-Reg(G)', 48, 'Large Cap Fund', { amc: 'Mirae Asset', ...two, ...b }),
      r('DSP Large Cap Fund-Reg(G)', 31, 'Large Cap Fund', { amc: 'DSP', ...three, xirr: -2.4 }), r('Bandhan Flexi Cap Fund-Reg(G)', 44, 'Flexi Cap Fund', { amc: 'Bandhan' }),
      r('Axis Flexi Cap Fund-Reg(G)', 27, 'Flexi Cap Fund', { amc: 'Axis', ...two, ...c }), r('Axis Focused Fund-Reg(G)', 22, 'Focused Fund', { amc: 'Axis', ...b }),
      r('Axis Large & Mid Cap Fund-Reg(G)', 35, 'Large & Mid Cap Fund', { amc: 'Axis', ...two }), r('Bandhan ELSS-Tax Saver Fund-Reg(G)', 9, 'ELSS', { amc: 'Bandhan', ...three, ...b }),
      r('Axis Value Fund-Reg(G)', 16, 'Value Fund', { amc: 'Axis', ...three }), r('ICICI Pru Multi Cap Fund(G)', 19, 'Multi Cap Fund', { amc: 'ICICI Prudential', ...c }),
      r('Axis Nifty 50 Index Fund-Reg(G)', 25, 'Index Funds', { amc: 'Axis', ...two }),
      r('HSBC Corporate Bond Fund-Reg(G)', 40, 'Corporate Bond Fund', { ...debt, amc: 'HSBC' }), r('Axis Banking and PSU Debt Fund-Reg(G)', 21, 'Banking and PSU Fund', { ...debt, amc: 'Axis', ...two, ...b }),
      r('Sample Balanced Advantage Fund', 28, 'Balanced Advantage Fund', { asset: 'Hybrid', amc: 'Sample Mutual Fund', ...three }),
      r('Nippon India ETF Gold BeES', 14, 'Gold ETF', { asset: 'Commodity', product: 'ETF', amc: 'Nippon India', xirr: 17.4, bmxirr: 17.9 }),
      r('Carnelian Shift Strategy', 55, 'PMS', { product: 'PMS', units: null, ...two, ...c }),
    ],
  };
}

/** Fifty-six holdings of two members: the funds, PMS, AIF, shares and bonds of four representative books, each name once. */
export function largeBook(): DeckBook {
  const seen = new Set<string>();
  const book: BookRow[] = [];
  for (const src of [rep1().book, rep2().book, rep3().book, rep5().book]) {
    for (const row of src) {
      if (seen.has(row.name)) continue;
      seen.add(row.name);
      const n = book.length + 1;
      book.push({ ...row, folio: `DL-${n}`, client: n % 3 === 0 ? 'Sample Member Two' : 'Sample Member One', dist: n % 4 === 0 ? 'Sample Distributor Beta' : 'Centricity' });
    }
  }
  return { id: 'large', title: 'over fifty holdings with PMS, AIF, bonds and shares', holdings: book.length, members: 2, distributors: 2, book };
}

export const DECK_BOOKS: ReadonlyArray<() => DeckBook> = [smallBook, largeBook, familyBook];
