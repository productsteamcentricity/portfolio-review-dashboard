// Synthetic files for the check of the year's sales (CR-0069, W-297; design capital-gains-upload.md §13): a capital gains
// report and a transactions (IRR) file with one case for each result of engine/tax/sales-check.ts, and the worked case of
// the record. Synthetic data only: clients "Sample Client A" to "C", schemes "Sample ... Fund", folios from 91700000,
// invented dates and amounts. Written with the generators of the other tax fixtures and read back by the real readers.
//
// The year is Tax year 2026-27 (from 1 Apr 2026), the review's date 30 Sep 2026.

import type { Cell } from './make-irr-files.ts';
import type { KaLot } from './make-cg-tax-lots.ts';
import { flow } from './make-realised-reconcile.ts';
import { CLIENT_A, CLIENT_B } from './make-cg-statements.ts';

export const CLIENT_C = 'Sample Client C';
export const SALE = {
  BLUE: 'Sample Bluechip Fund - Regular Plan - Growth',
  MID: 'Sample Midcap Opportunities Fund - Regular Plan - Growth',
  CONTRA: 'Sample Contra Value Fund - Regular Plan - Growth',
  FOCUSED: 'Sample Focused Equity Fund - Regular Plan - Growth',
  FLEXI: 'Sample Flexi Cap Fund - Regular Plan - Growth',
  VALUE: 'Sample Value Fund - Regular Plan - Growth',
  ELSS: 'Sample Tax Saver Fund - Regular Plan - Growth',
  LARGE: 'Sample Large Cap Fund - Regular Plan - Growth',
  INDEX_R: 'Sample Index Fund - Regular Plan - Growth',
  INDEX_D: 'Sample Index Fund - Direct Plan - Growth',
  SMALL: 'Sample Emerging Smallcap Fund - Regular Plan - Growth',
  BOND: 'Sample Corporate Bond Fund - Regular Plan - Growth',
  BALANCED: 'Sample Balanced Advantage Fund - Regular Plan - Growth',
  OLD: 'Sample Dynamic Equity Fund - Regular Plan - Growth',
  PMS: 'Sample Growth Strategy PMS',
} as const;

type LotOf = (scheme: string, sell: KaLot['sell'], units: number, buy: KaLot['buy'], buyNav: number, sellNav: number, o?: Partial<KaLot>) => KaLot;
/** A report's lots, each in a folio of its own, numbered from 91700001. */
export function lotMaker(): LotOf {
  let folio = 91700000;
  return (scheme, sell, units, buy, buyNav, sellNav, o = {}) =>
    ({ client: CLIENT_A, scheme, asset: 'Equity', category: 'Large Cap Funds', folio: String(++folio), buy, sell, units, buyNav, sellNav, ...o });
}

export type SalesBook = { lots: KaLot[]; flows: Cell[][] };

/**
 * THE WORKED CASE of docs/change-requests/CR-0069-*.md, by hand. Sample Client A, Tax year 2026-27.
 *   Bluechip, 15 May 2026: 1,000 units (bought 10 Jan 2024 at 100) and 200 units (10 Jun 2024 at 125), sold at 260:
 *     3,12,000 less 1,25,000 is a long term gain of 1,87,000. The file: 3,12,000 at 260 = 1,200 units: the sale agrees.
 *   Midcap, 10 Jun 2026: 300 units (bought 2 Feb 2026 at 100) sold at 120: 36,000 less 30,000 is a short term gain of
 *     6,000. The file: 24,000 at 120 = 200 units: the units differ by 100, the amount by Rs 12,000.
 *   Contra, 3 Aug 2026: 500 units (bought 1 Mar 2024 at 90) sold at 60: 30,000 less 45,000 is a long term loss of 15,000.
 *     The file has the purchase and no sale: only in the report.
 *   Focused, 1 Sep 2026: only the file has it, 3,000 at 30 = 100 units.
 */
export function workedBook(): SalesBook {
  const lot = lotMaker();
  return {
    lots: [
      lot(SALE.BLUE, [2026, 5, 15], 1000, [2024, 1, 10], 100, 260),
      lot(SALE.BLUE, [2026, 5, 15], 200, [2024, 6, 10], 125, 260),
      lot(SALE.MID, [2026, 6, 10], 300, [2026, 2, 2], 100, 120, { category: 'Mid Cap Funds' }),
      lot(SALE.CONTRA, [2026, 8, 3], 500, [2024, 3, 1], 90, 60, { category: 'Contra Funds' }),
    ],
    flows: [
      flow(CLIENT_A, SALE.BLUE, [2024, 1, 10], 'Purchase', 100, -100000),
      flow(CLIENT_A, SALE.BLUE, [2024, 6, 10], 'SIP', 125, -25000),
      flow(CLIENT_A, SALE.BLUE, [2026, 5, 15], 'Redemption', 260, 312000),
      flow(CLIENT_A, SALE.MID, [2026, 2, 2], 'Purchase', 100, -30000),
      flow(CLIENT_A, SALE.MID, [2026, 6, 10], 'Redemption', 120, 24000),
      flow(CLIENT_A, SALE.CONTRA, [2024, 3, 1], 'Purchase', 90, -45000),
      flow(CLIENT_A, SALE.FOCUSED, [2024, 4, 1], 'Purchase', 20, -4000),
      flow(CLIENT_A, SALE.FOCUSED, [2026, 9, 1], 'Redemption', 30, 3000),
      flow(CLIENT_A, SALE.FOCUSED, [2026, 9, 30], null, null, 3000, { rowType: 'Closing' }),
    ],
  };
}

/**
 * EVERY RESULT, by hand (report against file; the year's sales up to 30 Sep 2026):
 *   A Bluechip 15 May: two lots, 100 + 20 units at 132 = 15,840; the file 15,840 at 132 = 120 units: agrees.
 *   A Flexi 1 Jul: a switch, 50 units at 80; the file "Switch Out" 4,000 at 80: agrees.
 *   A Index, both plans on 20 Jul: Regular 10 units at 40 = 400, Direct 12 units at 42 = 504; the file has each: two sales agree.
 *   A Midcap 10 Jun: 60 units at 150 = 9,000; the file 7,500 at 150 = 50 units: units differ by 10, Rs 1,500.
 *   A Large 12 Aug: 25 units at 200 = 5,000; the file has the same on 13 Aug: only in the report and only in the file, each
 *     pointing to the other's date.
 *   A Tax Saver 5 Aug: one row of 100 units at 98.50 written twice, not answered; the file 9,850 at 98.50 = 100 units.
 *   A Dynamic 6 Apr: a merger of schemes, 70 units at 30 = 2,100; the file "Switch Out" 2,100 at 30: agrees.
 *   A PMS 2 Jun: 5,00,000, no units in the report and no price in the file: agrees on the amount.
 *   B Value 22 May: 40 units at 75 = 3,000; the file 2,900 at 72.50 = 40 units: the amount differs by Rs 100.
 *   B Focused 3 Aug: 10 units; the file has the scheme and no sale that day: only in the report.
 *   B Contra 4 Aug: 10 units; the file does not have the scheme: only in the report.
 *   C Value 7 Aug: the investor is not in the file: only in the report.
 *   A Small Cap 1 Sep: 1,500 at 30 = 50 units, only in the file; the report does not have the scheme.
 * Left out: A Bluechip on 20 Oct 2026 in both files (after the review's date); a transfer out, a row of an unknown type
 * and a redemption of 0 in the file. So 15 sales: 6 agree, 1 differs in units, 1 in the amount, 4 are only in the report, 2
 * only in the file (Large on 13 Aug and Small Cap), and 1 waits for the answer.
 */
export function everyResultBook(): SalesBook {
  const lot = lotMaker();
  const twice = lot(SALE.ELSS, [2026, 8, 5], 100, [2022, 8, 1], 45, 98.5, { category: 'ELSS' });
  return {
    lots: [
      lot(SALE.BLUE, [2026, 5, 15], 100, [2024, 1, 10], 100, 132),
      lot(SALE.BLUE, [2026, 5, 15], 20, [2024, 6, 10], 125, 132),
      lot(SALE.FLEXI, [2026, 7, 1], 50, [2023, 4, 1], 50, 80, { category: 'Flexi Cap Funds' }),
      lot(SALE.INDEX_R, [2026, 7, 20], 10, [2023, 4, 3], 30, 40, { category: 'Index Funds' }),
      lot(SALE.INDEX_D, [2026, 7, 20], 12, [2023, 4, 3], 31, 42, { category: 'Index Funds' }),
      lot(SALE.MID, [2026, 6, 10], 60, [2025, 1, 6], 100, 150, { category: 'Mid Cap Funds' }),
      lot(SALE.LARGE, [2026, 8, 12], 25, [2024, 2, 1], 150, 200),
      twice, twice,
      lot(SALE.OLD, [2026, 4, 6], 70, [2020, 4, 6], 12, 30, { category: 'Dynamic Asset Allocation Funds', over: { acqDate: [2026, 4, 6], acqPrice: 30, ltcg: 0, stcg: 0 } }),
      lot(SALE.PMS, [2026, 6, 2], 1, [2024, 6, 3], 400000, 500000, { category: 'PMS', over: { units: null, buyPrice: null, sellPrice: null } }),
      lot(SALE.VALUE, [2026, 5, 22], 40, [2024, 5, 2], 60, 75, { client: CLIENT_B, category: 'Value Funds' }),
      lot(SALE.FOCUSED, [2026, 8, 3], 10, [2024, 5, 2], 50, 55, { client: CLIENT_B, category: 'Focused Funds' }),
      lot(SALE.CONTRA, [2026, 8, 4], 10, [2024, 5, 2], 50, 56, { client: CLIENT_B, category: 'Contra Funds' }),
      lot(SALE.VALUE, [2026, 8, 7], 10, [2024, 5, 2], 60, 77, { client: CLIENT_C, category: 'Value Funds' }),
      lot(SALE.BLUE, [2026, 10, 20], 5, [2024, 1, 10], 100, 140),
    ],
    flows: [
      flow(CLIENT_A, SALE.BLUE, [2024, 1, 10], 'Purchase', 100, -50000),
      flow(CLIENT_A, SALE.BLUE, [2026, 5, 15], 'Redemption', 132, 15840),
      flow(CLIENT_A, SALE.BLUE, [2026, 10, 20], 'Redemption', 140, 700),
      flow(CLIENT_A, SALE.FLEXI, [2023, 4, 1], 'Purchase', 50, -10000),
      flow(CLIENT_A, SALE.FLEXI, [2026, 7, 1], 'Switch Out', 80, 4000),
      flow(CLIENT_A, SALE.INDEX_D, [2026, 7, 20], 'Redemption', 42, 504),
      flow(CLIENT_A, SALE.INDEX_R, [2026, 7, 20], 'Redemption', 40, 400),
      flow(CLIENT_A, SALE.MID, [2026, 6, 10], 'Redemption', 150, 7500),
      flow(CLIENT_A, SALE.LARGE, [2026, 8, 13], 'Redemption', 200, 5000),
      flow(CLIENT_A, SALE.ELSS, [2026, 8, 5], 'Redemption', 98.5, 9850),
      flow(CLIENT_A, SALE.OLD, [2026, 4, 6], 'Switch Out', 30, 2100),
      flow(CLIENT_A, SALE.PMS, [2026, 6, 2], 'Redemption', null, 500000),
      flow(CLIENT_A, SALE.SMALL, [2026, 9, 1], 'Redemption', 30, 1500),
      flow(CLIENT_A, SALE.FLEXI, [2026, 7, 6], 'Transfer Out', 80, 800),
      flow(CLIENT_A, SALE.FLEXI, [2026, 7, 7], 'Lien marked', 80, 800),
      flow(CLIENT_A, SALE.FLEXI, [2026, 7, 8], 'Redemption', 80, 0),
      flow(CLIENT_B, SALE.VALUE, [2026, 5, 22], 'Redemption', 72.5, 2900),
      flow(CLIENT_B, SALE.FOCUSED, [2024, 5, 2], 'Purchase', 50, -5000),
      flow(CLIENT_B, SALE.FOCUSED, [2026, 10, 31], null, null, 6000, { rowType: 'Closing' }),
    ],
  };
}

/**
 * THE UNITS RULE of docs/change-requests/CR-0069-*.md: one sale of each kind, by hand. Sample Client A, May 2026; one row each.
 * The transactions file states no units: they are its amount divided by its price.
 *   Rounding, Bluechip 5 May: 10,000 units at 25.1234 = 2,51,234.00. The file has the same amount at its price of 25.12, so
 *     10,001.354 units: 1.354 apart. Half a paisa in 25.12 moves 10,001 units by 1.991: it agrees.
 *   A small charge, Flexi 6 May: 1,200 units at 260.1234 = 3,12,148.08. The file has 3,12,144.96, Rs 3.12 less, so 1,199.988
 *     units: 0.012 apart, more than the rounding (0.001) and within 0.01% (0.120 units, Rs 31.21): it agrees.
 *   An exit load, Midcap 7 May: 500 units at 60.50 = 30,250.00. The file has 29,947.50 (1% less), so 495 units: they differ by
 *     5 units and Rs 302.50, and the row says that 1.00% is the size of an exit load.
 *   A real difference, Value 8 May: 300 units at 120 = 36,000.00. The file has 24,000 = 200 units: they differ by 100 units and
 *     Rs 12,000 (a third: no exit load).
 */
export function unitsRuleBook(): SalesBook {
  const lot = lotMaker();
  return {
    lots: [
      lot(SALE.BLUE, [2026, 5, 5], 10000, [2024, 1, 10], 20, 25.1234),
      lot(SALE.FLEXI, [2026, 5, 6], 1200, [2024, 1, 10], 200, 260.1234, { category: 'Flexi Cap Funds' }),
      lot(SALE.MID, [2026, 5, 7], 500, [2024, 1, 10], 50, 60.5, { category: 'Mid Cap Funds' }),
      lot(SALE.VALUE, [2026, 5, 8], 300, [2024, 1, 10], 100, 120, { category: 'Value Funds' }),
    ],
    flows: [
      flow(CLIENT_A, SALE.BLUE, [2026, 5, 5], 'Redemption', 25.12, 251234),
      flow(CLIENT_A, SALE.FLEXI, [2026, 5, 6], 'Redemption', 260.1234, 312144.96),
      flow(CLIENT_A, SALE.MID, [2026, 5, 7], 'Redemption', 60.5, 29947.5),
      flow(CLIENT_A, SALE.VALUE, [2026, 5, 8], 'Redemption', 120, 24000),
    ],
  };
}

/**
 * THE TAX OF THE YEAR, by hand (Tax year 2026-27, up to 30 Sep 2026; no transactions file is needed). Rates of the year:
 * short term 20% and long term 12.5% on equity-oriented funds, one exemption of 1,25,000 a person on those long-term gains,
 * the slab rate on a debt fund bought from 1 Apr 2023; cess 4%.
 *   A, the three sales of the worked case: short term gain 6,000 (Midcap); long term gain 1,87,000 (Bluechip) and loss
 *     15,000 (Contra), so 1,72,000 after set-off; net 1,78,000. Exemption used 1,25,000, left 0; taxable 47,000 at 12.5% is
 *     5,875 and 6,000 at 20% is 1,200: tax 7,075, cess 283, total 7,358 before surcharge. At a surcharge of 15%: 1,061.25,
 *     cess 325.45, total 8,461.70.
 *   B, Corporate Bond: 5,000 units bought 2 Jun 2025 at 10, sold 8 Jul 2026 at 12: 10,000 at the slab rate; Focused: 100 units
 *     bought 2 Feb 2026 at 50, sold 3 Aug 2026 at 40: short term loss 1,000; Value: 1,000 units bought 2 May 2024 at 60, sold
 *     22 May 2026 at 90: long term gain 30,000. Net 39,000. The loss goes to the highest-taxed gain, so nothing after set-off
 *     is known until the slab rate is. At 30%: 9,000 taxed, 2,700, cess 108, total 2,808; exemption used 30,000, left 95,000.
 *   C is not of the review: Value, 10 units bought at 60, sold 7 Aug 2026 at 77: long term gain 170, in no sum.
 *   The two of the review: short term 16,000 and -1,000, long term 2,17,000 and -15,000, net 2,17,000; exemption used
 *     1,55,000; with B's slab rate, tax 9,775, cess 391, total 10,166 before surcharge.
 *   FY 2025-26, A: Value, 1,000 units bought 2 May 2022 at 50, sold 10 Dec 2025 at 250: long term gain 2,00,000, 75,000 taxed
 *     at 12.5% is 9,375, cess 375, total 9,750.
 */
export function taxYearBook(): SalesBook {
  const lot = lotMaker();
  const [b1, b2, mid, contra] = workedBook().lots as [KaLot, KaLot, KaLot, KaLot];
  return {
    lots: [
      b1, b2, mid, contra,
      lot(SALE.BOND, [2026, 7, 8], 5000, [2025, 6, 2], 10, 12, { client: CLIENT_B, asset: 'Debt', category: 'Corporate Bond Funds', folio: '91700101' }),
      lot(SALE.FOCUSED, [2026, 8, 3], 100, [2026, 2, 2], 50, 40, { client: CLIENT_B, category: 'Focused Funds', folio: '91700102' }),
      lot(SALE.VALUE, [2026, 5, 22], 1000, [2024, 5, 2], 60, 90, { client: CLIENT_B, category: 'Value Funds', folio: '91700103' }),
      lot(SALE.VALUE, [2026, 8, 7], 10, [2024, 5, 2], 60, 77, { client: CLIENT_C, category: 'Value Funds', folio: '91700104' }),
      lot(SALE.VALUE, [2025, 12, 10], 1000, [2022, 5, 2], 50, 250, { category: 'Value Funds', folio: '91700105' }),
    ],
    flows: [],
  };
}

/**
 * A ROW THAT CANNOT BE TAXED, by hand: A sold Large Cap (1,000 units bought 2 May 2024 at 100, sold 22 May 2026 at 300: long
 * term gain 2,00,000) and a balanced advantage fund (100 units bought 2 May 2024 at 50, sold 22 May 2026 at 100: 5,000), whose
 * tax class neither its category nor the report's "Debt" gives. Net 2,05,000 whole; the tax is on the Large Cap row alone:
 * 2,00,000 less 1,25,000 at 12.5% is 9,375, part of the year (1 of 2 rows).
 */
export function untaxedRowBook(): SalesBook {
  const lot = lotMaker();
  return {
    lots: [
      lot(SALE.LARGE, [2026, 5, 22], 1000, [2024, 5, 2], 100, 300),
      lot(SALE.BALANCED, [2026, 5, 22], 100, [2024, 5, 2], 50, 100, { asset: 'Debt', category: 'Balanced Advantage Funds' }),
    ],
    flows: [],
  };
}
