// A synthetic look-through for the Equity Analytics, Debt Analytics and Overlap sheet tests (A32): made-up funds whose
// weights are chosen so the figures can be worked out by hand, run through the engine (lookthroughForReview). No client
// data, no figure of a vendor.
//
//   Fund A  Alpha Large Mid Fund     60 Cr  equity 100%: Large 70, Mid 30; Infosys 40, HDFC Bank 30, Alpha Own 20
//   Fund B  Bravo Large Small Fund   40 Cr  equity 100%: Large 50, Small 50; Infosys 20, Bravo Own 60
//   Delta   Delta Corporate Bond     20 Cr  debt 100%: AAA 60, AA+ 38.5, A 1.5; issuers Omega 60, Kappa 38.5, Tiny 1.5
//   Echo    Echo Short Duration      10 Cr  debt 100%: AAA 100; top 30 issuers 10 + 29 x 3 = 97 of 100 (KI-039: 97.00)
//   Foxtrot Foxtrot Banking Debt     10 Cr  (BOOK_WITH_FOXTROT only) no rating mix: issuer coverage not available
//   Issuer list coverage of the family: (100 x 20 + 97 x 10) / 30 = 99.00, whole; with Foxtrot the same 99.00 on 30 of
//   40 Cr of debt (coverage 30 / 40 = 0.75)
//   Zulu    Zulu Gold ETF            5 Cr  in no analytics file: excluded (scheme-not-in-analytics), coverage 100 of 105
//
//   Equity looked through 100 Cr: Large 42 + 20 = 62, Mid 18, Small 20 (shares of the 100 Cr: 62.00, 18.00, 20.00)
//   Overlap of A and B: Infosys min(40, 20) = 20.00, one company in common

import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { Review } from '../../../app/src/model/review.ts';
import type { ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { refdataBlock } from '../../helpers/legacy-engine.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { bookRow, committedRatingMap } from '../../helpers/lookthrough.ts';
import { isLoaded, loadBaseFile } from '../../../app/src/ingest/load-base.ts';
import { buildMatchContext, resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { buildLookthroughContext, type Block } from '../../../app/src/engine/lookthrough/provider.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';

export const FUND_A = 'Alpha Large Mid Fund-Reg(G)';
export const FUND_B = 'Bravo Large Small Fund-Reg(G)';
export const DELTA = 'Delta Corporate Bond Fund-Reg(G)';
export const GOLD = 'Zulu Gold ETF';
export const ECHO = 'Echo Short Duration Fund-Reg(G)';
export const FOXTROT = 'Foxtrot Banking Debt Fund-Reg(G)';
const CR = 1e7;

const EQUITY: Block = {
  [FUND_A]: {
    mcap: { 'Large Cap': 70, 'Mid Cap': 30 }, sector: { IT: 40, Bank: 30, Others: 30 },
    stocks: [['Infosys Ltd.', 40, 'Large Cap'], ['HDFC Bank Ltd.', 30, 'Large Cap'], ['Alpha Own Company Ltd.', 20, 'Mid Cap']],
  },
  [FUND_B]: {
    mcap: { 'Large Cap': 50, 'Small Cap': 50 }, sector: { IT: 20, Auto: 80 },
    stocks: [['Infosys Ltd.', 20, 'Large Cap'], ['Bravo Own Company Ltd.', 60, 'Small Cap']],
  },
};
const DEBT: Block = {
  [DELTA]: { sector: { Finance: 98.5, Power: 1.5 }, rating: { AAA: 60, 'AA+': 38.5, A: 1.5 }, issuer: { 'Omega Finance Ltd.': 60, 'Kappa Ltd.': 38.5, 'Tiny Ltd.': 1.5 } },
  /* the source's top 30 issuers: one at 10 and 29 at 3 = 97 of a stated total of 100 */
  [ECHO]: { sector: { Finance: 100 }, rating: { AAA: 100 }, issuer: Object.fromEntries([['Echo Big Ltd.', 10], ...Array.from({ length: 29 }, (_, i) => [`Echo Issuer ${String(i + 1).padStart(2, '0')} Ltd.`, 3])]) },
  /* no rating mix: the record states no total for its debt */
  [FOXTROT]: { sector: { Finance: 100 }, rating: {}, issuer: { 'Omega Finance Ltd.': 100 } },
};
const MF_PERF: Block = { [FUND_A]: {}, [FUND_B]: {}, [DELTA]: { debt: { YTM: 7, ModDur: 3 } }, [ECHO]: {}, [FOXTROT]: {} };
const STOCK_RET: Block = { 'hdfc bank': { isin: 'INE040A01034', n: 'HDFC Bank Ltd.' }, infosys: { isin: 'INE009A01021', n: 'Infosys Ltd.' } };

const match = buildMatchContext({
  MF_PERF, SIF_PERF: {}, AIF_PERF: {}, PMS_PERF: {}, STOCK_RET, FUND_RANKS_CODES: {},
  PRODUCT_CLASS_RULES: refdataBlock('PRODUCT_CLASS_RULES') as unknown, OWNER_FUND_ALIASES: null,
});
const WORLD = buildLookthroughContext({ EQUITY_ANALYTICS: EQUITY, HYBRID_ANALYTICS: {}, DEBT_ANALYTICS: DEBT, STOCK_INFO: {}, STOCK_RET, MF_PERF, asOn: {} }, match);

let folio = 0;
const row = (name: string, cr: number, asset: string): BookRow =>
  bookRow({ name, asset, client: 'Sample Client A', dist: 'North', amc: 'Sample AMC', folio: `S${++folio}`, mv: cr * CR });

export const BOOK: BookRow[] = [row(FUND_A, 60, 'Equity'), row(FUND_B, 40, 'Equity'), row(DELTA, 20, 'Debt'), row(ECHO, 10, 'Debt'), row(GOLD, 5, 'Equity')];
/** The same family with a debt scheme whose record states no total (KI-039 partial coverage). */
export const BOOK_WITH_FOXTROT: BookRow[] = [...BOOK, row(FOXTROT, 10, 'Debt')];

export type Sample = { review: Pick<Review, 'clients' | 'distributors' | 'holdings'>; lt: ReviewLookthrough; label: (id: string) => string };

/** The sample's review parts, its look-through and the holdings' names. */
export function sample(book: readonly BookRow[] = BOOK): Sample {
  const loaded = loadBaseFile(bookBytes(loadSheetJS(), book), 'book.xlsx', loadSheetJS(), { now: () => '2026-10-24T00:00:00.000Z' });
  assert.ok(isLoaded(loaded));
  const review = { clients: loaded.base.clients, distributors: loaded.base.distributors, holdings: resolveHoldings(loaded.base.holdings, match).holdings };
  const lt = lookthroughForReview(review, WORLD, { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const names = new Map(review.holdings.map((h) => [h.id as string, h.instrumentName]));
  return { review, lt, label: (id) => names.get(id) ?? 'Holding without a name' };
}
