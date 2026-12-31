// CR-0076: an invented look-through world with arbitrage funds, for the tests of the rule that counts their shares and their cash as
// cash and the rest as debt. Invented funds with round weights, so that every figure can be worked out by hand; no client data.
//
// BOOK, Crore (10.0 in all; the arbitrage fund is 20% of it):
//   Papa Flexi Cap      3.0  60 large, 30 mid, 10 small; Bank 50, IT 30, Auto 20
//   Quebec Large Cap    1.0  all large; Bank 60, IT 40
//   Hotel Aggressive    1.0  60 of shares (large, Bank) and 40 of government bonds: a hybrid fund the rule does not touch
//   Delta Corporate     3.0  60 AAA, 30 AA+, 10 cash
//   Theta Arbitrage     2.0  60 of shares, short futures of -60, 100 of debt and cash: 65 of cash, 20 of bank papers, 15 of a debt fund
//
//                 as held                                  by the rule
//   equity        3 + 1 + 0.6 + 1.2 = 5.8                  3 + 1 + 0.6 + 1.3 of cash = 5.9
//     Large Cap   1.8 + 1 + 0.6 + 0.96 = 4.36 (75.17%)     3.4 (57.63%)
//     Mid Cap     0.9 + 0.24 = 1.14 (19.66%)               0.9 (15.25%)
//     Small Cap   0.3 (5.17%)                              0.3 (5.08%)
//     cash        none                                     1.3 (22.03%)
//   debt          3 + 0.4 + 2.0 = 5.4                      3 + 0.4 + 0.7 = 4.1
//   allocation    net equity 4.6, debt and cash 5.4        the same: its legs are as large as its shares
//
// Chi Arbitrage has legs of half its shares (70 of shares, -35, 65 of debt and cash: 39 of cash, 26 of Treasury Bills): as held 35 of
// net equity, by the rule none; 74 of shares and cash, 26 of debt. Zulu Arbitrage has no debt papers at all: 100 of shares and cash.
// Sierra Arbitrage cannot be split: its source gives 70 and 100 and lists no legs. Omega Arbitrage is in no analytics file. Kilo is a
// fund of funds with arbitrage in its name. Mike Mid Cap (in no book above) is 12 large, 66 mid, 22 small; Bank 40, IT 35, Auto 25.

import type { BookRow } from '../fixtures/make-books.ts';
import type { ReviewLookthrough, ScopeLookthrough } from '../../app/src/model/lookthrough.ts';
import type { Review } from '../../app/src/model/review.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { isLoaded, loadBaseFile } from '../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, type Block, type LookthroughContext } from '../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { bookRow, committedRatingMap } from './lookthrough.ts';
import { refdataBlock } from './legacy-engine.ts';
import { loadSheetJS } from './sheetjs.ts';

export const PAPA = 'Papa Flexi Cap Fund-Reg(G)';
export const QUEBEC = 'Quebec Large Cap Fund-Reg(G)';
export const MIKE = 'Mike Mid Cap Fund-Reg(G)';
export const HOTEL = 'Hotel Aggressive Hybrid Fund-Reg(G)';
export const DELTA = 'Delta Corporate Bond Fund-Reg(G)';
export const THETA = 'Theta Arbitrage Fund-Reg(G)';
export const CHI = 'Chi Arbitrage Fund-Reg(G)';
export const ZULU = 'Zulu Arbitrage Fund-Reg(G)';
export const SIERRA = 'Sierra Arbitrage Fund-Reg(G)';
export const OMEGA = 'Omega Arbitrage Fund-Reg(G)';
export const KILO = 'Kilo Income Plus Arbitrage Active FOF-Reg(G)';

const EQUITY: Block = {
  [PAPA]: { mcap: { 'Large Cap': 60, 'Mid Cap': 30, 'Small Cap': 10 }, sector: { Bank: 50, IT: 30, Auto: 20 },
    stocks: [['HDFC Bank Ltd.', 28, 'Large Cap'], ['Infosys Ltd.', 28, 'Large Cap'], ['Cummins India Ltd.', 28, 'Mid Cap'], ['Papa Small Ltd.', 10, 'Small Cap'], ['TREPS', 6, 'Others']] },
  [QUEBEC]: { mcap: { 'Large Cap': 100 }, sector: { Bank: 60, IT: 40 }, stocks: [['HDFC Bank Ltd.', 50, 'Large Cap'], ['Infosys Ltd.', 40, 'Large Cap'], ['TREPS', 10, 'Others']] },
  [MIKE]: { mcap: { 'Large Cap': 12, 'Mid Cap': 66, 'Small Cap': 22 }, sector: { Bank: 40, IT: 35, Auto: 25 },
    stocks: [['Cummins India Ltd.', 40, 'Mid Cap'], ['Mike Mid Ltd.', 26, 'Mid Cap'], ['Mike Small Ltd.', 22, 'Small Cap'], ['Infosys Ltd.', 12, 'Large Cap']] },
};
const HYBRID: Block = {
  [HOTEL]: { eq: { weight: 60, mcap: { 'Large Cap': 100 }, sector: { Bank: 100 }, stocks: [['HDFC Bank Ltd.', 25, 'Large Cap'], ['Hotel Own Company Ltd.', 35, 'Large Cap']] },
    db: { weight: 40, sector: { 'G-Sec': 100 }, rating: { SOV: 100 }, issuer: { 'Government of India': 100 } } },
  [THETA]: { eq: { weight: 60, mcap: { 'Large Cap': 80, 'Mid Cap': 20 }, sector: { Bank: 50, IT: 30, Auto: 20 }, stocks: [['HDFC Bank Ltd.', 30, 'Large Cap'], ['Infosys Ltd.', 18, 'Large Cap'], ['Theta Own Company Ltd.', 12, 'Mid Cap']] },
    db: { weight: 100, sector: { Others: 80, Bank: 20 }, rating: { 'Cash & Equivalent': 65, 'A1+': 20, 'Mutual Fund Units': 15 }, issuer: { 'Net Current Asset': 65, 'HDFC Bank Ltd.': 20, 'Theta Liquid Fund(G)-Direct Plan': 15 } } },
  [CHI]: { eq: { weight: 70, mcap: { 'Large Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 70, 'Large Cap']] },
    db: { weight: 65, sector: { Others: 60, 'G-Sec': 40 }, rating: { 'Cash & Equivalent': 60, SOV: 40 }, issuer: { 'Net Current Asset': 60, 'Treasury Bills': 40 } } },
  [ZULU]: { eq: { weight: 80, mcap: { 'Large Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 80, 'Large Cap']] },
    db: { weight: 100, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 100 }, issuer: { 'Net Current Asset': 100 } } },
  [SIERRA]: { eq: { weight: 70, mcap: { 'Large Cap': 100 }, sector: { IT: 100 }, stocks: [['Infosys Ltd.', 70, 'Large Cap']] },
    db: { weight: 100, sector: { Others: 100 }, rating: { 'Cash & Equivalent': 60, SOV: 40 }, issuer: { 'Net Current Asset': 60, 'Treasury Bills': 40 } } },
};
const HYBRID_ROWS: Block = {
  [HOTEL]: { asOn: '2026-10-31' },
  [THETA]: { asOn: '2026-10-31', futures: [['INE040A01034', -30], ['INE009A01021', -18], ['INE298A01020', -12]] },
  [CHI]: { asOn: '2026-10-31', futures: [['INE009A01021', -35]] },
  [ZULU]: { asOn: '2026-10-31', futures: [['INE009A01021', -80]] },
};
const DEBT: Block = {
  [DELTA]: { sector: { Finance: 90, Others: 10 }, rating: { AAA: 60, 'AA+': 30, 'Cash & Equivalent': 10 }, issuer: { 'Omega Finance Ltd.': 60, 'Sigma Power Ltd.': 30, 'Net Current Asset': 10 } },
};
const MF_PERF: Block = {
  [PAPA]: {}, [QUEBEC]: {}, [MIKE]: {}, [HOTEL]: { debt: { YTM: 6.8, ModDur: 4 } }, [DELTA]: { debt: { YTM: 7, ModDur: 3 } }, [THETA]: { debt: { YTM: 6, ModDur: 0.5 } }, [CHI]: {}, [ZULU]: {}, [SIERRA]: {}, [OMEGA]: {}, [KILO]: {},
};
const STOCK_RET: Block = {
  cummins: { isin: 'INE298A01020', n: 'Cummins India Ltd.' }, 'hdfc bank': { isin: 'INE040A01034', n: 'HDFC Bank Ltd.' }, infosys: { isin: 'INE009A01021', n: 'Infosys Ltd.' },
};
const STOCK_INFO: Block = { 'hdfc bank': ['Large Cap', 'Bank'], infosys: ['Large Cap', 'IT'], cummins: ['Mid Cap', 'Auto'] };

const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
export const ARBITRAGE_WORLD: LookthroughContext = buildLookthroughContext({ EQUITY_ANALYTICS: EQUITY, HYBRID_ANALYTICS: HYBRID, DEBT_ANALYTICS: DEBT, STOCK_INFO, STOCK_RET, MF_PERF, HYBRID_ROWS, asOn: {} }, match);

const CR = 1e7;
let folio = 0;
/** One row of a book of this world, its value in Crore. */
export const arbRow = (name: string, cr: number, over: Partial<BookRow> = {}): BookRow => {
  const hybrid = name === HOTEL || /arbitrage/i.test(name);
  return bookRow({
    name, asset: name === DELTA ? 'Debt' : hybrid ? 'Hybrid' : 'Equity',
    cat: name === KILO ? 'FoF Income plus Arbitrage' : /arbitrage/i.test(name) ? 'Arbitrage Fund' : name === HOTEL ? 'Aggressive Hybrid Fund' : name === DELTA ? 'Corporate Bond Fund' : name === MIKE ? 'Mid Cap Fund' : 'Flexi Cap Fund',
    folio: `ARB-${++folio}`, ...over, mv: cr * CR,
  });
};
/** The book of the head comment, and the same money without its arbitrage fund. */
export const BOOK: readonly BookRow[] = [arbRow(PAPA, 3), arbRow(QUEBEC, 1), arbRow(HOTEL, 1), arbRow(DELTA, 3), arbRow(THETA, 2)];
export const BOOK_WITHOUT: readonly BookRow[] = BOOK.slice(0, 4);

const xlsx = loadSheetJS();
export type ArbReview = Pick<Review, 'clients' | 'distributors' | 'holdings' | 'totals' | 'assets' | 'liquidity' | 'products' | 'categories'>;
/** The review parts of a book of this world. */
export function arbReview(book: readonly BookRow[]): ArbReview {
  const loaded = loadBaseFile(bookBytes(xlsx, book), 'book.xlsx', xlsx, { now: () => '2026-10-24T00:00:00.000Z' });
  if (!isLoaded(loaded)) throw new Error('the invented book did not load');
  return { ...loaded.base, holdings: resolveHoldings(loaded.base.holdings, match).holdings } as unknown as ArbReview;
}
export type ArbRun = { review: ArbReview; result: ReviewLookthrough; family: ScopeLookthrough };
/** The look-through of a book of this world, through the page's own assembly. */
export function arbRun(book: readonly BookRow[]): ArbRun {
  const review = arbReview(book);
  const result = lookthroughForReview(review, ARBITRAGE_WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
  return { review, result, family: result.scopes[0]! };
}
