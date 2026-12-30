// CR-0051: the synthetic books of the argument of the Portfolio Observations: a growth portfolio of many active funds with a transactions
// file, so that the lead can compare the portfolio's XIRR with its benchmarks'. Every client, folio, amount, date and return is invented;
// the scheme names are public names of the committed reference data, so that the look-through and the overlap join.

import type { BookRow } from '../fixtures/make-books.ts';
import { familyBook, type DeckBook } from '../fixtures/deck-books.ts';
import { BENCH_HEADER, FUND_HEADER, fundRow } from '../fixtures/make-irr-files.ts';
import { dayToExcelSerial, dayToYmd, ymdToDay } from '../../app/src/engine/dates.ts';
import type { Store } from '../../app/src/ui/store.ts';
import { xlsxOf } from './two-families.ts';

const LAKH = 100_000, CLOSE = ymdToDay(2026, 9, 30)!;
const years = (r: BookRow): number => (CLOSE - ymdToDay(...(r.purchase as [number, number, number]))!) / 365;
/** A holding whose value follows from its purchase and its XIRR, so that the transactions give the return the base file has. */
function line(n: number, name: string, amc: string, cat: string, lakh: number, xirr: number, bmxirr: number, over: Partial<BookRow> = {}): BookRow {
  const purchase: [number, number, number] = [2022 + (n % 3), 1 + (n % 12), 10], days = CLOSE - ymdToDay(...purchase)!;
  return { client: n % 4 === 0 ? 'Sample Member Two' : 'Sample Member One', name, cat, asset: 'Equity', folio: `ARG-${n}`, amc, product: 'Mutual Funds', dist: 'Centricity', units: 800 + n * 37,
    invested: Math.round(lakh * LAKH), mv: Math.round(lakh * LAKH * (1 + xirr / 100) ** (days / 365)), xirr, bmxirr, days, purchase, ...over };
}
const F = (s: string): string => `${s} Fund-Reg(G)`;

/** Seventeen equity funds, fifteen of them active, and four hybrid funds; no debt held directly. */
export function growthBook(): DeckBook {
  const rows: Array<[string, string, string, number, number, number]> = [
    ['Axis Large Cap', 'Axis', 'Large Cap Fund', 61.3, 9.1, 11.2], ['SBI Large Cap', 'SBI', 'Large Cap Fund', 38.7, 11.9, 11.1], ['Mirae Asset Large Cap', 'Mirae Asset', 'Large Cap Fund', 33.9, 10.6, 11.4],
    ['Axis Focused', 'Axis', 'Focused Fund', 26.3, 7.4, 12.1], ['SBI Focused', 'SBI', 'Focused Fund', 23.7, 13.8, 12.0], ['Axis Flexi Cap', 'Axis', 'Flexi Cap Fund', 57.9, 9.8, 12.2], ['SBI Flexicap', 'SBI', 'Flexi Cap Fund', 31.7, 11.3, 12.37],
    ['Axis Value', 'Axis', 'Value Fund', 17.6, 14.9, 12.8], ['Axis Large & Mid Cap', 'Axis', 'Large & Mid Cap Fund', 21.3, 13.9, 13.17],
    ['HDFC Mid Cap', 'HDFC', 'Mid Cap Fund', 43.1, 18.7, 15.2], ['Kotak Mid Cap', 'Kotak Mahindra', 'Mid Cap Fund', 29.3, 16.1, 15.47], ['Axis Small Cap', 'Axis', 'Small Cap Fund', 71.9, 13.67, 15.97], ['SBI Small Cap', 'SBI', 'Small Cap Fund', 77.3, 11.8, 15.6],
    ['HDFC Small Cap', 'HDFC', 'Small Cap Fund', 48.7, 16.9, 15.8], ['Mirae Asset Small Cap', 'Mirae Asset', 'Small Cap Fund', 17.3, 6.2, 9.4],
  ];
  const book = rows.map(([s, amc, cat, lakh, x, b], i) => line(i + 1, F(s), amc, cat, lakh, x, b));
  book.push(line(16, 'Axis Nifty 50 Index Fund-Reg(G)', 'Axis', 'Index Funds', 11.7, 10.8, 11.0), line(17, 'Axis Nifty500 Value 50 Index Fund-Reg(G)', 'Axis', 'Index Funds', 8.3, 9.9, 10.2));
  const hybrid = { asset: 'Hybrid' };
  book.push(line(18, 'Axis Balanced Advantage Fund-Reg(G)', 'Axis', 'Balanced Advantage Fund', 63.7, 12.4, 9.8, hybrid), line(19, 'Kotak Multi Asset Allocation Fund-Reg(G)', 'Kotak Mahindra', 'Multi Asset Allocation Fund', 56.3, 15.17, 11.6, hybrid),
    line(20, 'SBI Balanced Hybrid Fund-Reg(G)', 'SBI', 'Balanced Hybrid Fund', 33.1, 9.7, 9.3, hybrid), line(21, 'HDFC Balanced Advantage Fund-Reg(G)', 'HDFC', 'Balanced Advantage Fund', 18.9, 11.2, 9.8, hybrid));
  return { id: 'growth' as never, title: 'a growth portfolio of many active funds', holdings: book.length, members: 2, distributors: 1, book };
}

/** CR-0061: four Mid Cap funds that hold most of the money beside three small Large & Mid Cap funds, one of them weak, and two funds each
 * of three more categories; two Large Cap funds behind their benchmarks since purchase; an index fund; two hybrid funds and next to no
 * debt held directly. Every amount and return is invented. */
export function crowdedBook(): DeckBook {
  const rows: Array<[string, string, string, number, number, number]> = [
    ['Edelweiss Mid Cap', 'Edelweiss', 'Mid Cap Fund', 141.3, 16.4, 16.9], ['Canara Rob Mid Cap', 'Canara Robeco', 'Mid Cap Fund', 118.7, 18.2, 17.1], ['SBI Midcap', 'SBI', 'Mid Cap Fund', 96.1, 15.3, 16.8], ['Tata Mid Cap', 'Tata', 'Mid Cap Fund', 87.9, 17.6, 17.3],
    ['Mahindra Manulife Large & Mid Cap', 'Mahindra Manulife', 'Large & Mid Cap Fund', 31.7, 12.1, 13.9], ['Union Large & Midcap', 'Union', 'Large & Mid Cap Fund', 12.3, 14.2, 13.8], ['Edelweiss Large & Mid Cap', 'Edelweiss', 'Large & Mid Cap Fund', 9.1, 13.1, 13.7],
    ['Axis Large Cap', 'Axis', 'Large Cap Fund', 64.3, 9.45, 11.65], ['SBI Large Cap', 'SBI', 'Large Cap Fund', 52.9, 10.25, 11.25],
    ['Axis Flexi Cap', 'Axis', 'Flexi Cap Fund', 57.1, 11.7, 12.3], ['SBI Flexicap', 'SBI', 'Flexi Cap Fund', 44.7, 12.6, 12.4],
    ['Axis Small Cap', 'Axis', 'Small Cap Fund', 73.9, 15.9, 15.7], ['Tata Small Cap', 'Tata', 'Small Cap Fund', 61.3, 16.3, 15.9],
  ];
  const book = rows.map(([s, amc, cat, lakh, x, b], i) => line(i + 1, F(s), amc, cat, lakh, x, b));
  book.push(line(14, 'Axis Nifty 50 Index Fund-Reg(G)', 'Axis', 'Index Funds', 23.7, 10.9, 11.0));
  const hybrid = { asset: 'Hybrid' };
  book.push(line(15, 'Axis Balanced Advantage Fund-Reg(G)', 'Axis', 'Balanced Advantage Fund', 47.3, 11.6, 9.9, hybrid), line(16, 'HDFC Balanced Advantage Fund-Reg(G)', 'HDFC', 'Balanced Advantage Fund', 38.9, 12.2, 9.8, hybrid));
  book.push(line(17, 'Axis Liquid Fund-Reg(G)', 'Axis', 'Liquid Fund', 1.3, 6.8, 6.9, { asset: 'Debt' }));
  return { id: 'crowded' as never, title: 'four mid-cap funds beside three smaller large-and-mid-cap ones', holdings: book.length, members: 2, distributors: 1, book };
}

/** CR-0061 (D480): a book that breaks no limit of one fund house or one scheme: five Mid Cap funds of five houses that hold the most money,
 * each under a tenth of the portfolio; two funds each of four more categories, the two Large Cap funds behind their benchmarks since
 * purchase; an index fund, two hybrid funds and next to no debt held directly. Every amount and return is invented. */
export function fiveMidCapBook(): DeckBook {
  const rows: Array<[string, string, string, number, number, number]> = [
    ['Edelweiss Mid Cap', 'Edelweiss', 'Mid Cap Fund', 49.3, 16.4, 16.9], ['Canara Rob Mid Cap', 'Canara Robeco', 'Mid Cap Fund', 55.7, 18.2, 17.1], ['SBI Midcap', 'SBI', 'Mid Cap Fund', 44.1, 15.3, 16.8],
    ['Tata Mid Cap', 'Tata', 'Mid Cap Fund', 50.9, 17.6, 17.3], ['Sundaram Mid Cap', 'Sundaram', 'Mid Cap Fund', 57.3, 18.7, 17.9],
    ['Axis Large Cap', 'Axis', 'Large Cap Fund', 55.9, 9.45, 11.65], ['DSP Large Cap', 'DSP', 'Large Cap Fund', 44.1, 10.6, 11.4],
    ['Axis Flexi Cap', 'Axis', 'Flexi Cap Fund', 38.3, 11.7, 12.3], ['SBI Flexicap', 'SBI', 'Flexi Cap Fund', 33.7, 12.6, 12.4],
    ['Tata Small Cap', 'Tata', 'Small Cap Fund', 27.1, 16.3, 15.9], ['Mirae Asset Small Cap', 'Mirae Asset', 'Small Cap Fund', 31.9, 14.2, 15.1],
    ['Mahindra Manulife Large & Mid Cap', 'Mahindra Manulife', 'Large & Mid Cap Fund', 29.7, 12.1, 13.9], ['Union Large & Midcap', 'Union', 'Large & Mid Cap Fund', 21.3, 14.2, 13.8],
  ];
  const book = rows.map(([s, amc, cat, lakh, x, b], i) => line(i + 1, F(s), amc, cat, lakh, x, b));
  book.push(line(14, 'Axis Nifty 50 Index Fund-Reg(G)', 'Axis', 'Index Funds', 17.7, 10.9, 11.0));
  const hybrid = { asset: 'Hybrid' };
  book.push(line(15, 'Kotak Multi Asset Allocation Fund-Reg(G)', 'Kotak Mahindra', 'Multi Asset Allocation Fund', 36.3, 12.2, 9.8, hybrid), line(16, 'HDFC Balanced Advantage Fund-Reg(G)', 'HDFC', 'Balanced Advantage Fund', 28.9, 11.6, 9.9, hybrid));
  book.push(line(17, 'Axis Liquid Fund-Reg(G)', 'Axis', 'Liquid Fund', 1.3, 6.8, 6.9, { asset: 'Debt' }));
  return { id: 'five-mid-cap' as never, title: 'five mid-cap funds of five houses, and no house or scheme above its limit', holdings: book.length, members: 2, distributors: 1, book };
}

/** CR-0061, the review's delta: the book with one of its funds bought `days` days before the close, at its own XIRR. Held under a year, the
 * fund cannot be read on the client's own cash flows yet: the row on the active funds behind then counts "the funds that can be compared". */
export function withYoungFund(b: DeckBook, name: RegExp, days: number): DeckBook {
  const { y, m, d } = dayToYmd((CLOSE - days) as never);
  return { ...b, id: `${b.id}-young` as never, book: b.book.map((r) => (name.test(r.name) ? { ...r, purchase: [y, m, d] as const, days, mv: Math.round(r.invested! * (1 + r.xirr! / 100) ** (days / 365)) } : r)) };
}
/** The book with a corporate bond fund of `lakh` beside it: debt held directly, with a yield and a duration on file. */
export function withBondFund(b: DeckBook, lakh: number): DeckBook {
  return { ...b, id: `${b.id}-bond` as never, holdings: b.holdings + 1, book: [...b.book, line(31, 'HSBC Corporate Bond Fund-Reg(G)', 'HSBC', 'Corporate Bond Fund', lakh, 7.3, 7.0, { asset: 'Debt' })] };
}

/** The transactions file of a book: each holding bought once and valued on the as-on date, and the same money in its benchmark, whose yearly
 * return is the base file's own less `ahead` percent; null: the file has no benchmark flows. */
export function transactionsOf(b: DeckBook, ahead: number | null): Uint8Array {
  const day = (r: BookRow): number => dayToExcelSerial(ymdToDay(...(r.purchase as [number, number, number]))!), end = dayToExcelSerial(CLOSE);
  return xlsxOf(['SI Xirr', 'SI Bmxirr'], {
    'SI Xirr': [FUND_HEADER, ...b.book.flatMap((r) => [fundRow(r.client, r.name, r.folio, r.asset, day(r), 'Purchase', null, 50, -r.invested!, r.dist), fundRow(r.client, r.name, r.folio, r.asset, end, null, 'Closing', null, r.mv!, r.dist)])],
    'SI Bmxirr': [BENCH_HEADER, ...(ahead === null ? [] : b.book).flatMap((r) => [[r.client, r.name, r.asset, 'Mutual Funds', day(r), 'Sample Index', -r.invested!],
      [r.client, r.name, r.asset, 'Mutual Funds', end, 'Sample Index', Math.round(r.invested! * (1 + (r.bmxirr! - ahead) / 100) ** years(r))]])],
  }, true);
}
/** Loads and accepts the transactions of a book, as an analyst does. */
export const withTransactions = (b: DeckBook, ahead: number | null) => (store: Store): void => {
  store.dispatch({ type: 'irr-picked', fileName: 'sample-irr.xlsx', bytes: transactionsOf(b, ahead) });
  store.dispatch({ type: 'irr-accept' });
  if (store.get().irr.vm === null) throw new Error('the transactions file was not accepted');
};
/** A few equity funds beside the four hybrid funds of the growth portfolio: its debt is inside them. */
export function hybridBook(): DeckBook {
  const book = growthBook().book.filter((r, i) => r.asset === 'Hybrid' || [0, 4, 9].includes(i));
  return { id: 'hybrid' as never, title: 'a portfolio whose debt is inside hybrid funds', holdings: book.length, members: 2, distributors: 1, book };
}
/** CR-0058 (D425): the same, with one more hybrid fund whose split is not on file, beside those that hedge a part of their shares. */
export function unsplitBook(): DeckBook {
  const b = hybridBook(), more = familyBook().book.filter((r) => r.name === 'Sample Balanced Advantage Fund');
  return { ...b, id: 'unsplit' as never, title: 'hybrid funds, one of them with no split on file', holdings: b.book.length + more.length, book: [...b.book, ...more] };
}
const at = (r: BookRow, lakh: number): BookRow => ({ ...r, mv: lakh * LAKH, invested: lakh * LAKH * 0.8 });
/** CR-0058 (D435): mostly equity funds, and one small hybrid fund that hedges: too little for CIO-E1 to list its finding. */
export function smallHedgeBook(): DeckBook {
  const h = hybridBook().book, eq = h.filter((r) => r.asset === 'Equity'), bond = familyBook().book.find((r) => r.name.startsWith('HSBC Corporate Bond'))!;
  const book = [at(eq[0]!, 150), at(eq[1]!, 100), at(eq[2]!, 90), at(h.find((r) => r.name.startsWith('Axis Balanced Advantage'))!, 20), at(bond, 40)];
  return { id: 'small-hedge' as never, title: 'equity funds and a small hybrid fund that hedges', holdings: book.length, members: 2, distributors: 1, book };
}
/** CR-0058 (D436): the same without the hybrid fund: shares and debt alone. */
export function equityBook(): DeckBook {
  const b = smallHedgeBook(), book = b.book.filter((r) => r.asset !== 'Hybrid');
  return { ...b, id: 'equity' as never, title: 'equity funds and a bond fund', holdings: book.length, book };
}
/** CR-0059 (D444): two members; the largest scheme is held by one of them, and the other has a fund to move into it. */
export function twoMemberBook(): DeckBook {
  const h = hybridBook().book, eq = h.filter((r) => r.asset === 'Equity'), of = (r: BookRow, lakh: number, client: string, n: number): BookRow => ({ ...at(r, lakh), client, folio: `TM-${n}` });
  const book = [of(eq[0]!, 150, 'Sample Member One', 1), of(eq[1]!, 100, 'Sample Member One', 2), of(eq[2]!, 80, 'Sample Member Two', 3), of(h.find((r) => r.name.startsWith('Axis Balanced Advantage'))!, 100, 'Sample Member Two', 4)];
  return { id: 'two-members' as never, title: 'a scheme of one member that the other buys', holdings: book.length, members: 2, distributors: 1, book };
}
/** CR-0058 (D437): the same, with a line of shares of negative value. */
export function negativeBook(): DeckBook {
  const b = equityBook(), book = [...b.book, { ...at(b.book[0]!, -20), name: 'Sample Overdrawn Equity Fund' }];
  return { ...b, id: 'negative' as never, title: 'a line of negative value', holdings: book.length, book };
}
/** The same, with a fund labelled Equity that is hybrid by its category and has no split on file. */
export function savingsBook(): DeckBook {
  const b = smallHedgeBook(), row = familyBook().book.find((r) => r.name === 'Sample Balanced Advantage Fund')!;
  const book = [...b.book, { ...at(row, 80), name: 'Sample Equity Savings Fund', cat: 'Equity Savings Fund', asset: 'Equity' }];
  return { ...b, id: 'savings' as never, title: 'a fund labelled Equity that is hybrid by its category', holdings: book.length, book };
}
