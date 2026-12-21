// Fixture books of the stage-3 known answers (W-215): PortfolioFacts built by hand (tests/helpers/insight-facts.ts and
// insight-detail.ts), with real scheme names from data/refdata (MF_PERF, MF_ER_TABLE, FUND_MGR) and invented money. Every
// figure a test checks is worked out in the note above its book.

import type { CompanyLine, ExposureLine, PortfolioFacts } from '../../app/src/insights/facts.ts';
import { book, line, v, type FundSpec } from '../helpers/insight-facts.ts';
import { withDetail, type DetailSpec } from '../helpers/insight-detail.ts';

export const PPFAS = 'Parag Parikh Flexi Cap Fund-Reg(G)';
export const HDFC_BAF = 'HDFC Balanced Advantage Fund(G)';
export const PMS_2P2 = '2Point2 Capital - Long term Value';
export const DEBT = 'Kotak Short Term Fund(G)';
export const NASDAQ_FOF = 'Motilal Oswal Nasdaq 100 FOF-Reg(G)';
export const NASDAQ_ETF = 'Motilal Oswal Nasdaq 100 ETF';
export const ELSS_FUND = 'Axis ELSS-Tax Saver Fund-Reg(G)';
export const AIF_LISTED = 'Alchemy Leaders of Tomorrow';

/** Sets the scope's equity block (the look-through section's figures) on a book with detail. */
export function withEquityBlock(f: PortfolioFacts, exposureCr: number, sectors: Array<[string, number]>, companies: Array<[string, number]>): PortfolioFacts {
  const lines = (xs: Array<[string, number]>): ExposureLine[] => xs.map(([k, cr]) => ({ key: k, label: k, cr, pct: (cr / exposureCr) * 100 }));
  return { ...f, detail: { ...f.detail!, equity: v({ exposureCr, coverage: 1, sectors: lines(sectors), marketCap: [], companies: lines(companies) }, 'cr') } };
}

// ------------------------------------------------------------------------------------------------- book LT (look-through)
// PPFAS 20 Cr: HDFC Bank 8%, ITC 5%; sectors Bank 40, FMCG 30, IT 30; all equity.
// HDFC BAF 10 Cr (hybrid): equity 60% of the fund, HDFC Bank 6% of the WHOLE fund; sectors (of the equity) Bank 50, Energy 50.
// HDFC Bank Ltd. held directly: `directCr` Cr (1 in book LT), sector Bank.
// 2Point2 PMS `pmsCr` Cr (5 in book LT): no holdings statement: not looked through.
// Kotak Short Term 14 Cr: debt, no equity route.
//
// Book LT (direct 1, PMS 5): book 20 + 10 + 1 + 5 + 14 = 50 Cr.
//   HDFC Bank: 1 direct + 20 x 8% = 1.6 + 10 x 6% = 0.6, total 3.2 Cr = 6.4% of the portfolio; managed 2.2 / 3.2 = 0.6875
//     (at least 2/3), 3 products: CIO-B7 company finding (5% floor). Of the equity exposure 27 Cr: 3.2 / 27 = 11.85%.
//   ITC: 20 x 5% = 1.0 Cr = 2% of the portfolio: under the 5% floor, no finding.
//   Equity eligible 20 + 10 + 1 + 5 = 36 Cr; looked through 31 Cr; coverage 31 / 36 = 0.8611 (moderate: 60% to 90%);
//     not looked through: the PMS, 5 Cr, stated as it is (never spread over the companies).
//   Equity exposure 20 x 100% + 10 x 60% + 1 = 27 Cr. Sectors: Bank 20 x 40% + 6 x 50% + 1 = 12 Cr (44.4% of 27, managed
//     11 / 12 = 0.9167: CIO-B7 sector finding); FMCG 6, IT 6 (22.2% each); Energy 3 (11.1%).
// Book LT-D (direct 3, PMS 5): book 52 Cr. HDFC Bank 3 + 2.2 = 5.2 Cr = 10% of the portfolio, but managed 2.2 / 5.2 = 0.423:
//   the client holds most of it directly and sees it: no company finding. Bank 8 + 3 + 3 = 14 of 29 Cr = 48.3%, managed
//   11 / 14 = 0.786: the sector finding stays.
// Book LT-P (direct 1, PMS 40): book 85 Cr. Coverage 31 / 71 = 0.4366: data limited. HDFC Bank stays 3.2 Cr (3.76% of 85:
//   under the floor, so no company finding; the 40 Cr PMS is not spread pro rata to lift it); the Bank sector, 44.4% of the
//   equity looked through, fires as data limited.
export function bookLT(directCr = 1, pmsCr = 5): PortfolioFacts {
  const specs: FundSpec[] = [
    { key: PPFAS, cr: 20, cat: 'Flexi Cap Fund', companies: [['HDFC Bank Ltd.', 8], ['ITC Ltd.', 5]] },
    { key: HDFC_BAF, cr: 10, cls: 'Hybrid', cat: 'Dynamic Asset Allocation', hybrid: true, companies: [['HDFC Bank Ltd.', 6]] },
    { key: PMS_2P2, cr: pmsCr, product: 'PMS', cat: 'Mid & Small Cap', companies: null },
    { key: DEBT, cr: 14, cls: 'Debt', cat: 'Short Duration' },
  ];
  const f = book(specs, { extra: [line('HDFC Bank Ltd.', directCr)] });
  const spec: DetailSpec = {
    holdings: { 'HDFC Bank Ltd.': { company: ['HDFC Bank Ltd.', 'Bank', 'Large Cap'] } },
    funds: {
      [PPFAS]: { exp: { eq: 100, sectors: [['Bank', 40], ['FMCG', 30], ['IT', 30]] } },
      [HDFC_BAF]: { exp: { eq: 60, debt: 40, sectors: [['Bank', 50], ['Energy', 50]] } },
      [DEBT]: { exp: { debt: 100 } },
    },
  };
  const d = withDetail(f, spec);
  // the look-through section's own figures for the same book (what the reconciliation compares with)
  const eq = 20 + 6 + directCr;
  return withEquityBlock(d, eq, [['Bank', 8 + 3 + directCr], ['FMCG', 6], ['IT', 6], ['Energy', 3]], [['HDFC Bank Ltd.', 1.6 + 0.6 + directCr], ['ITC Ltd.', 1]]);
}

// ------------------------------------------------------------------------------------------------- book FOF (no double count)
// Motilal Oswal Nasdaq 100 FOF 4 Cr: the engine's look-through resolves it through the ETF it holds (95% of the FoF), so its
// company list is the ETF's scaled: Apple 10% x 95% = 9.5%, Microsoft 8% x 95% = 7.6%.
// Motilal Oswal Nasdaq 100 ETF 6 Cr held as well: Apple 10%, Microsoft 8%.
// Apple: 4 x 9.5% + 6 x 10% = 0.38 + 0.60 = 0.98 Cr through 2 products (not 4 x 10% + 6 x 10% = 1.0, and the ETF is not a
// third line of the FoF); Microsoft 4 x 7.6% + 6 x 8% = 0.304 + 0.48 = 0.784 Cr. Book 10 Cr: Apple 9.8% and Microsoft 7.84%
// of the portfolio, all managed: two CIO-B7 company findings (0.98 and 0.784 Cr); the one sector, IT, is 10 Cr, 100% of the
// equity, all managed: a sector finding.
export function bookFOF(): PortfolioFacts {
  const etf: Array<[string, number]> = [['Apple Inc', 10], ['Microsoft Corp', 8]];
  const fof: Array<[string, number]> = etf.map(([k, p]) => [k, Math.round(p * 0.95 * 1e9) / 1e9]);
  const f = book([
    { key: NASDAQ_FOF, cr: 4, cat: 'FoF Overseas', companies: fof, satellite: true, passive: null },
    { key: NASDAQ_ETF, cr: 6, cat: 'Index Funds', product: 'ETF', companies: etf, passive: true },
  ]);
  const d = withDetail(f, { funds: { [NASDAQ_FOF]: { exp: { eq: 100, sectors: [['IT', 100]] } }, [NASDAQ_ETF]: { exp: { eq: 100, sectors: [['IT', 100]] } } } });
  return withEquityBlock(d, 10, [['IT', 10]], [['Apple Inc', 0.98], ['Microsoft Corp', 0.784]]);
}

/** A company list as the adapter gives it. */
export const companies = (xs: Array<[string, number]>): CompanyLine[] => xs.map(([k, pct]) => ({ key: k, label: k, pct }));

/** Sets purchase dates (ISO) on holdings of a book with detail. */
export function withPurchase(f: PortfolioFacts, dates: Record<string, string>): PortfolioFacts {
  const holdings = { ...f.detail!.holdings };
  for (const [id, iso] of Object.entries(dates)) holdings[id] = { ...holdings[id]!, returns: { ...holdings[id]!.returns, purchaseDate: v(iso) } };
  return { ...f, detail: { ...f.detail!, holdings } };
}

// ------------------------------------------------------------------------------------------------- book LQ (liquidity)
// Review 30 Nov 2026. Holdings (Crore): Axis ELSS 3 bought 10 Jun 2025 (locked until 10 Jun 2028); Parag Parikh Flexi Cap
// 10 bought 15 Sep 2026 (open-ended, inside the months a load commonly runs: still redeemed within days, NOT locked; the
// exit-load terms are not on file); Motilal Oswal Nasdaq 100 ETF 2 and HDFC Bank Ltd. 1 (sold on the exchange); 2Point2 PMS
// 4 (within a month); Alchemy Leaders of Tomorrow, an AIF (Cat II), `aifCr` (5 in book LQ: no stated exit); 7.18% GOI 2033
// 3 (held to 2033, 7 years: beyond N = 3); 8.80% Bajaj Finance NCD 2029 2 (2029 less 2026 = 3, not beyond 3); SBI 7.72% Perp
// Bond 1 (perpetual: no stated exit); Northern Arc Money Market Alpha Fund (AIF Cat III) 2 and Altiva Equity Long-Short (a
// SIF) 1: not placed, their redemption terms not on file.
// Book LQ: total 34. Buckets: week 10; market 3; month 4; lock running 3; to its maturity 5; no stated exit 6; not placed 3.
//   Locked: 6 + 3 (the 2033 bond) = 9 Cr = 26.47% of 34 (at least 20%: CIO-E3 fires; 25% or more: attention); placed
//   31 / 34 = 0.9118 (high).
// Book LQ-U (AIF 1): total 30; locked 1 + 1 + 3 = 5 = 16.7%, but with the 3 Cr not placed 8 / 30 = 26.7%: not evaluated
//   (the unplaced money could carry it over 20%), never silent.
// Book LQ-S (AIF 1, no Cat III AIF and no SIF): total 27; locked 5 = 18.5%; nothing unplaced: silent.
export const LQ_NAMES = {
  elss: ELSS_FUND, ppfas: PPFAS, etf: NASDAQ_ETF, share: 'HDFC Bank Ltd.', pms: PMS_2P2, aif: AIF_LISTED,
  gsec: '7.18% GOI 2033', ncd: '8.80% Bajaj Finance NCD 2029', perp: 'SBI 7.72% Perp Bond', cat3: 'Northern Arc Money Market Alpha Fund - Class A3', sif: 'Altiva Equity Long-Short Fund-Reg(G)',
};
export function bookLQ(aifCr = 5, unplaced = true): PortfolioFacts {
  const n = LQ_NAMES;
  const specs: FundSpec[] = [
    { key: n.elss, cr: 3, cat: 'ELSS' }, { key: n.ppfas, cr: 10, cat: 'Flexi Cap Fund' }, { key: n.etf, cr: 2, product: 'ETF', cat: 'Index Funds' },
    { key: n.pms, cr: 4, product: 'PMS', cat: 'Mid & Small Cap' }, { key: n.aif, cr: aifCr, product: 'AIF', cat: 'AIF Cat II' },
    ...(unplaced ? [{ key: n.cat3, cr: 2, product: 'AIF' as const, cls: 'Debt', cat: 'AIF (CAT III) - Debt' }, { key: n.sif, cr: 1, product: 'SIF' as const, cat: 'Equity Long Short Fund' }] : []),
  ];
  const f = book(specs, { extra: [line(n.share, 1), line(n.gsec, 3, 'BOND', 'Debt'), line(n.ncd, 2, 'BOND', 'Debt'), line(n.perp, 1, 'BOND', 'Debt')] });
  // W-225: the share is matched by the look-through (the positive evidence of its listing); W-229: with the market-cap class
  // the stock reference list gives it, as the adapters carry it
  return withPurchase(withDetail(f, { holdings: { [n.share]: { company: [n.share, 'Bank', 'Large Cap'] } } }), { [`${n.elss}#1`]: '2025-06-10', [`${n.ppfas}#1`]: '2026-09-15' });
}
