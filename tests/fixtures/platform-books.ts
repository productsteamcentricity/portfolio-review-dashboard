// CR-0064: books in the spelling of the platform's holdings report ("ICICI Prudential Large Cap Fund - Growth"), where the other books of the
// tests write the fund lists' own ("ICICI Pru Large Cap Fund(G)"). Every client, folio, amount, unit, date and return is invented; the
// schemes are public names of the committed reference data, so that the returns, the look-through and the overlap join.

import type { BookRow } from './make-books.ts';
import type { DeckBook } from './deck-books.ts';

const LAKH = 100_000;
/** The scheme the books are about, as the platform writes its two plans, and as the fund list writes the Direct one. */
export const PLATFORM = {
  regular: 'ICICI Prudential Large Cap Fund - Growth', direct: 'ICICI Prudential Large Cap Fund - Direct Plan - Growth', listedDirect: 'ICICI Pru Large Cap Fund(G)-Direct Plan', listedRegular: 'ICICI Pru Large Cap Fund(G)',
} as const;
const row = (n: number, name: string, amc: string, cat: string, lakh: number, over: Partial<BookRow> = {}): BookRow => ({
  client: 'Sample Member One', name, cat, asset: 'Equity', folio: `PF-${n}`, amc, product: 'Mutual Funds', dist: 'Centricity', units: 700 + n * 53,
  invested: Math.round(lakh * LAKH * 0.8), mv: lakh * LAKH, xirr: 10.4 + n, bmxirr: 11.6, days: 760, purchase: [2024, 5, 13], ...over,
});
const FOCUSED = row(3, 'SBI Focused Fund - Regular Plan - Growth', 'SBI Mutual Fund', 'Focused Fund', 100);
const MIDCAP = row(4, 'HDFC Mid Cap Fund - Growth', 'HDFC Mutual Fund', 'Mid Cap Fund', 90);
const BOND = row(5, 'HSBC Corporate Bond Fund - Growth', 'HSBC Mutual Fund', 'Corporate Bond Fund', 40, { asset: 'Debt', xirr: 7.1, bmxirr: 6.9 });
const book = (id: string, title: string, rows: BookRow[]): DeckBook => ({ id: id as never, title, holdings: rows.length, members: new Set(rows.map((r) => r.client)).size, distributors: 1, book: rows });

/** Both plans of one scheme held: three schemes in four lines, the scheme 1.80 of 3.70 Crore. */
export const bothPlansBook = (): DeckBook => book('platform-two-plans', 'the platform\'s spelling, both plans of a scheme held',
  [row(1, PLATFORM.regular, 'ICICI Prudential Mutual Fund', 'Large Cap Fund', 120), row(2, PLATFORM.direct, 'ICICI Prudential Mutual Fund', 'Large Cap Fund', 60), FOCUSED, MIDCAP]);
/** The scheme in its Regular plan alone, 1.50 of 3.80 Crore, for a plan that switches it. */
export const switchBook = (): DeckBook => book('platform-switch', 'the platform\'s spelling, a scheme to switch',
  [row(1, PLATFORM.regular, 'ICICI Prudential Mutual Fund', 'Large Cap Fund', 150), FOCUSED, MIDCAP, BOND]);
/** The same scheme held by two members, 0.90 and 0.60 Crore. */
export const twoMemberSwitchBook = (): DeckBook => book('platform-two-members', 'the platform\'s spelling, a scheme two members hold',
  [row(1, PLATFORM.regular, 'ICICI Prudential Mutual Fund', 'Large Cap Fund', 90), row(2, PLATFORM.regular, 'ICICI Prudential Mutual Fund', 'Large Cap Fund', 60, { client: 'Sample Member Two' }), FOCUSED, MIDCAP, BOND]);
/** One scheme in two options, 1.20 and 0.60 of 3.10 Crore, its house the largest; the platform's report writes both. */
export const twoOptionsBook = (): DeckBook => book('platform-two-options', 'the platform\'s spelling, the growth and the monthly payout option of a scheme',
  [row(1, 'SBI Conservative Hybrid Fund - Regular Plan - Growth', 'SBI Mutual Fund', 'Conservative Hybrid Fund', 120, { asset: 'Hybrid' }), row(2, 'SBI Conservative Hybrid Fund - Regular Plan - Monthly IDCW Payout', 'SBI Mutual Fund', 'Conservative Hybrid Fund', 60, { asset: 'Hybrid' }),
    row(4, 'HDFC Mid Cap Fund - Growth', 'HDFC Mutual Fund', 'Mid Cap Fund', 50), row(5, 'HSBC Corporate Bond Fund - Growth', 'HSBC Mutual Fund', 'Corporate Bond Fund', 40, { asset: 'Debt', xirr: 7.1, bmxirr: 6.9 }), row(6, 'Axis Large Cap Fund - Growth', 'Axis Mutual Fund', 'Large Cap Fund', 40)]);
/** Every book of this file, for a check over all slides. */
export const PLATFORM_BOOKS: ReadonlyArray<() => DeckBook> = [bothPlansBook, switchBook, twoMemberSwitchBook, twoOptionsBook];
