// Eight representative synthetic books for the CIO observations (the owner's section 20, cases 1 to 8; BUILD-PLAN section 2,
// "Test portfolios"), sized like family books (Rs 8 Cr to Rs 150 Cr), each run through the current observation logic and the
// new insight engine by tests/parity/cio-before-after.ts. Real scheme, strategy and company names of the committed public
// reference data (data/refdata), so that the look-through, overlap, cost and return data join; every client, folio, amount,
// unit, date and return here is invented. Nothing comes from a client file or from any deck.
//
// Each case carries a note: what the book is built to show, and the hand arithmetic of its top finding from the book's own
// market values (the figures the tests pin).

import type { BookRow } from './make-books.ts';
import type { IpsKey } from '../../app/src/engine/ips.ts';
import type { Band } from '../../app/src/engine/ips-profiles.ts';

// W-241 (CR-0025): the books were written against the five profiles of the time. Three remain: Conservative 0, Balanced 1 and
// Growth 2 (Growth carries the former Aggressive bands). A book written for Aggressive is on Growth, one for Balanced on
// Balanced. The two profiles that are gone, Moderately Conservative and Moderately Aggressive, are reproduced as Balanced with
// the analyst's own values on every row where their bands differed from Balanced's, so each book's figures and verdicts stay.
/** The former Moderately Conservative bands where they differed from Balanced's (percent numbers; bps for the cost). */
export const FORMER_MOD_CONSERVATIVE: Readonly<Partial<Record<IpsKey, Band>>> = {
  effEq: { min: 20, max: 40 }, effDebt: { min: 60, max: 80 }, listedOfEq: { min: 90, max: 100 }, unlistedOfEq: { min: 0, max: 10 },
  lgCap: { min: 60, max: 100 }, mdCap: { min: 0, max: 25 }, smCap: { min: 0, max: 15 }, dirUnlisted: { min: 0, max: 35 },
  fundUnlisted: { min: 65, max: 100 }, rtAAp: { min: 0, max: 50 }, rtAA: { min: 0, max: 20 }, rtBBB: { min: 0, max: 10 },
  rtUR: { min: 0, max: 10 }, closedEnded: { min: 0, max: 20 }, portCost: { min: 0, max: 60 },
};
/** The former Moderately Aggressive bands where they differed from Balanced's. */
export const FORMER_MOD_AGGRESSIVE: Readonly<Partial<Record<IpsKey, Band>>> = {
  effEq: { min: 60, max: 80 }, effDebt: { min: 20, max: 40 }, listedOfEq: { min: 70, max: 100 }, unlistedOfEq: { min: 0, max: 30 },
  lgCap: { min: 40, max: 100 }, mdCap: { min: 0, max: 35 }, smCap: { min: 0, max: 25 }, dirUnlisted: { min: 0, max: 65 },
  fundUnlisted: { min: 35, max: 100 }, rtAAp: { min: 0, max: 80 }, rtAA: { min: 0, max: 50 }, rtBBB: { min: 0, max: 20 },
  rtUR: { min: 0, max: 20 }, closedEnded: { min: 0, max: 30 }, reEstate: { min: 0, max: 5 }, portCost: { min: 0, max: 90 },
};

/** The former 25% fund-house limit, typed by the analyst (CR-0036 made the rule 20%): books 4, 7 and 8 have few funds, so a
 * 20% cap would lead each of them, and each was written to show another finding first. Books 1, 2, 3, 5 and 6 read the rule. */
export const FORMER_HOUSE_CAP: Readonly<Partial<Record<IpsKey, Band>>> = { snAMC: { min: 0, max: 25 } };

const CR = 1e7;
export type RepCase = {
  id: string;
  /** The book in one line. */
  title: string;
  /** What the book is built to show, and the hand arithmetic of the top finding. */
  note: string;
  book: BookRow[];
  /** A direct-bonds file (ingest/bonds.ts simple layout) the case uploads, when it holds bonds directly. */
  bonds?: unknown[][];
  /** The IPS profile the analyst picks for the family (engine/ips.ts IPS_PROFILES index): 0 Conservative, 1 Balanced, 2 Growth. */
  ipsProfile: number;
  /** W-241: the analyst's own bands over it (section 2's Adjust), set after the profile; absent: none. */
  ipsOverrides?: Readonly<Partial<Record<IpsKey, Band>>>;
};

/** The fund house as a base file writes it, from the scheme name; none for a share, a bond, a PMS or an AIF. */
const HOUSES: ReadonlyArray<readonly [RegExp, string]> = [[/^HDFC/, 'HDFC'], [/^ICICI Pru /, 'ICICI Prudential'], [/^SBI/, 'SBI'], [/^Axis/, 'Axis'],
  [/^Mirae/, 'Mirae Asset'], [/^DSP/, 'DSP'], [/^Bandhan/, 'Bandhan'], [/^Aditya Birla/, 'Aditya Birla Sun Life'], [/^HSBC/, 'HSBC'], [/^Nippon/, 'Nippon India']];
const houseOf = (name: string, product: string): string => (product === 'Mutual Funds' || product === 'ETF' ? HOUSES.find(([re]) => re.test(name))?.[1] ?? '' : '');

function rowMaker(prefix: string) {
  let n = 0;
  return (name: string, cr: number, cat: string, over: Partial<BookRow> = {}): BookRow => {
    const r: BookRow = {
      client: 'Sample Client A', name, cat, asset: 'Equity', folio: `${prefix}-${++n}`, amc: '', product: 'Mutual Funds', dist: 'Centricity',
      units: 1000 + n * 37, invested: Math.round(cr * CR * 0.78), mv: Math.round(cr * CR), xirr: 13.4, bmxirr: 12.6, days: 1100, purchase: [2023, 11, 27], ...over,
    };
    return { ...r, amc: over.amc ?? houseOf(name, r.product) };
  };
}
const BONDS_HEAD = ['Instrument Name', '% Allocation', 'Rating', 'Issuer'];

/** Case 1: many mutual funds with heavy underlying overlap (Rs 66 Cr, 22 equity funds in 7 categories, two clients). */
export function rep1(): RepCase {
  const r = rowMaker('R1');
  const b = { client: 'Sample Client B' };
  const book: BookRow[] = [
    r('HDFC Large Cap Fund(G)', 4.5, 'Large Cap Fund'), r('ICICI Pru Large Cap Fund(G)', 4.5, 'Large Cap Fund'), r('SBI Large Cap Fund-Reg(G)', 4, 'Large Cap Fund'),
    r('Axis Large Cap Fund-Reg(G)', 3.5, 'Large Cap Fund', b), r('Mirae Asset Large Cap Fund-Reg(G)', 3.5, 'Large Cap Fund', b), r('DSP Large Cap Fund-Reg(G)', 3, 'Large Cap Fund', b),
    r('HDFC Flexi Cap Fund(G)', 4, 'Flexi Cap Fund'), r('ICICI Pru Flexi Cap Fund(G)', 3.5, 'Flexi Cap Fund'), r('Axis Flexi Cap Fund-Reg(G)', 3, 'Flexi Cap Fund', b),
    r('Bandhan Flexi Cap Fund-Reg(G)', 2.5, 'Flexi Cap Fund', b),
    r('HDFC Focused Fund-Reg(G)', 3, 'Focused Fund'), r('ICICI Pru Focused Fund(G)', 2.5, 'Focused Fund'), r('Axis Focused Fund-Reg(G)', 2.5, 'Focused Fund', b),
    r('HDFC Value Fund-Reg(G)', 2.5, 'Value Fund'), r('Axis Value Fund-Reg(G)', 2, 'Value Fund', b),
    r('Axis Large & Mid Cap Fund-Reg(G)', 2.5, 'Large & Mid Cap Fund', b), r('Bandhan Large & Mid Cap Fund-Reg(G)', 2, 'Large & Mid Cap Fund'),
    r('Axis ELSS-Tax Saver Fund-Reg(G)', 1.5, 'ELSS', b), r('Bandhan ELSS-Tax Saver Fund-Reg(G)', 1.5, 'ELSS'),
    r('Axis Nifty 50 Index Fund-Reg(G)', 4, 'Index Funds'), r('HDFC Multi Cap Fund-Reg(G)', 3, 'Multi Cap Fund'), r('ICICI Pru Multi Cap Fund(G)', 3, 'Multi Cap Fund', b),
  ];
  return {
    id: 'rep-1', ipsProfile: 2, title: 'Rs 66 Cr in 22 equity mutual funds over seven categories, two clients, all Regular plans', book,
    note: 'Built to show that 22 funds are far fewer independent positions: six large-cap funds, four flexi-cap, three focused and an index fund hold the same leading companies. Hand arithmetic: book = 4.5+4.5+4+3.5+3.5+3+4+3.5+3+2.5+3+2.5+2.5+2.5+2+2.5+2+1.5+1.5+4+3+3 = Rs 66 Cr, every line an equity fund, so the equity funds are 22 of 22 and 100% of the book; the six large-cap funds 4.5+4.5+4+3.5+3.5+3 = Rs 23 Cr. Fund houses: Axis 3.5+3+2.5+2+2.5+1.5+4 = Rs 19 Cr, 28.79% of the Rs 66 Cr fund book; HDFC 4.5+4+3+2.5+3 = Rs 17 Cr, 25.76%; both above the Aggressive profile\'s 25% single-house row.',
  };
}

/** Case 2: mutual funds, PMS and AIF strategies (Rs 110 Cr: 10 funds Rs 46 Cr, 4 PMS Rs 40 Cr, 3 AIF Rs 24 Cr). */
export function rep2(): RepCase {
  const r = rowMaker('R2');
  const pms = (n: string, cr: number): BookRow => r(n, cr, 'PMS', { product: 'PMS', units: null, xirr: 15.2, bmxirr: 13.1 });
  const aif = (n: string, cr: number): BookRow => r(n, cr, 'AIF Cat III', { product: 'AIF', units: null, xirr: 16.4, bmxirr: 13.1, client: 'Sample Client B' });
  const book: BookRow[] = [
    r('HDFC Large Cap Fund(G)', 6, 'Large Cap Fund'), r('ICICI Pru Large Cap Fund(G)', 5, 'Large Cap Fund'), r('SBI Large Cap Fund-Reg(G)', 5, 'Large Cap Fund'),
    r('HDFC Flexi Cap Fund(G)', 5, 'Flexi Cap Fund'), r('Axis Flexi Cap Fund-Reg(G)', 4, 'Flexi Cap Fund'), r('HDFC Mid Cap Fund-Reg(G)', 4, 'Mid Cap Fund'),
    r('HDFC Small Cap Fund-Reg(G)', 3, 'Small Cap Fund'), r('ICICI Pru Focused Fund(G)', 4, 'Focused Fund'),
    r('HSBC Corporate Bond Fund-Reg(G)', 6, 'Corporate Bond Fund', { asset: 'Debt', xirr: 7.6, bmxirr: 7.3 }),
    r('Axis Banking and PSU Debt Fund-Reg(G)', 4, 'Banking and PSU Fund', { asset: 'Debt', xirr: 7.4, bmxirr: 7.2 }),
    pms('ICICI Prudential Large Cap', 12), pms('ICICI Prudential Contra Strategy', 10), pms('Carnelian Shift Strategy', 9), pms('360 One - Multicap PMS', 9),
    aif('ICICI Prudential Alpha Opportunities', 9), aif('Alchemy Leaders of Tomorrow', 8), aif('Carnelian Bharat Amritkaal Fund', 7),
  ];
  return {
    id: 'rep-2', ipsProfile: 1, ipsOverrides: FORMER_MOD_AGGRESSIVE, title: 'Rs 110 Cr: eight equity funds and two debt funds (Rs 46 Cr), four PMS (Rs 40 Cr) and three AIF (Rs 24 Cr)', book,
    note: 'Built to show managed accounts and funds owning the same companies, and costs that cannot be stated for strategies with no fee on file. Hand arithmetic: funds 6+5+5+5+4+4+3+4+6+4 = Rs 46 Cr; PMS 12+10+9+9 = Rs 40 Cr; AIF 9+8+7 = Rs 24 Cr; book Rs 110 Cr; PMS and AIF together Rs 64 Cr, 58.18% of the book. Equity 110 - 10 = Rs 100 Cr, 90.91%, Rs 12 Cr above the 80% top (Rs 88 Cr) of the Moderately Aggressive band. Cost: the fees the cost section assumes, AIF Rs 24 Cr x 250 bp + PMS Rs 9 Cr x 150 bp = Rs 0.600 + 0.135 = Rs 0.735 Cr a year, 66.8 basis points of Rs 110 Cr, against a 90 basis point ceiling; PMS 12+10+9 = Rs 31 Cr is counted neither as disclosed nor as assumed. One overlap group: 6+5+5+5 = Rs 21 Cr.',
  };
}

/** Case 3: high direct equity and several PMS (Rs 45 Cr: 15 shares Rs 18 Cr, 4 PMS Rs 14 Cr, 2 funds Rs 7 Cr, debt Rs 6 Cr). */
export function rep3(): RepCase {
  const r = rowMaker('R3');
  const share = (n: string, cr: number, xirr: number): BookRow => r(n, cr, '', { product: 'Direct Equity', units: 5000, xirr, bmxirr: 14.2 });
  const shares: Array<[string, number, number]> = [
    ['HDFC Bank Ltd.', 2, 10.1], ['ICICI Bank Ltd.', 2, 18.3], ['Reliance Industries Ltd.', 2, 8.2], ['Infosys Ltd.', 1.5, 6.4], ['Tata Consultancy Services Ltd.', 1.5, 5.9],
    ['Bharti Airtel Ltd.', 1, 24.6], ['ITC Ltd.', 1, 11.2], ['Axis Bank Ltd.', 1, 9.8], ['Kotak Mahindra Bank Ltd.', 1, 7.5], ['Hindustan Unilever Ltd.', 1, 4.3],
    ['Bajaj Finance Ltd.', 1, 12.9], ['Sun Pharmaceutical Industries Ltd.', 1, 19.4], ['Titan Company Ltd.', 0.5, 15.1], ['Asian Paints Ltd.', 0.5, -2.4], ['Ultratech Cement Ltd.', 1, 13.7],
  ];
  const book: BookRow[] = [
    ...shares.map(([n, cr, x]) => share(n, cr, x)),
    ...([['Abakkus All Cap Approach', 4], ['AlfAccurate India Opportunities Plan', 4], ['Buoyant Capital- Opportunities Strategy', 3], ['360 One - Multicap PMS', 3]] as const)
      .map(([n, cr]) => r(n, cr, 'PMS', { product: 'PMS', units: null, xirr: 17.1, bmxirr: 14.2 })),
    r('HDFC Large Cap Fund(G)', 4, 'Large Cap Fund'), r('ICICI Pru Large Cap Fund(G)', 3, 'Large Cap Fund'),
    r('HSBC Corporate Bond Fund-Reg(G)', 6, 'Corporate Bond Fund', { asset: 'Debt', xirr: 7.6, bmxirr: 7.3 }),
  ];
  return {
    id: 'rep-3', ipsProfile: 2, title: 'Rs 45 Cr: 15 directly held shares (Rs 18 Cr), four PMS (Rs 14 Cr), two large-cap funds (Rs 7 Cr), a bond fund (Rs 6 Cr)', book,
    note: 'Built to show a direct share book that repeats what the PMS and funds already own. Hand arithmetic: shares 2+2+2+1.5+1.5+1+1+1+1+1+1+1+0.5+0.5+1 = Rs 18 Cr; equity 18+14+7 = Rs 39 Cr, so direct shares are 46.15% of equity and 40.00% of the Rs 45 Cr book. Mutual funds 4+3+6 = Rs 13 Cr, of which the HSBC bond fund Rs 6 Cr is 46.15%.',
  };
}

/** Case 4: one corporate group across equity and debt, with no group map (Rs 35 Cr). */
export function rep4(): RepCase {
  const r = rowMaker('R4');
  const ncd = (n: string, cr: number): BookRow => r(n, cr, 'NCD', { product: 'NCD', asset: 'Debt', units: 500, xirr: 8.7, bmxirr: 7.4 });
  const book: BookRow[] = [
    r('Bajaj Finance Ltd.', 5, '', { product: 'Direct Equity', units: 6000, xirr: 14.8, bmxirr: 13.2 }), r('Bajaj Finserv Ltd.', 2, '', { product: 'Direct Equity', units: 1200, xirr: 9.1, bmxirr: 13.2 }),
    ncd('Bajaj Finance NCD 2029', 4), ncd('Bajaj Finance NCD 2031', 3),
    r('HDFC Large Cap Fund(G)', 5, 'Large Cap Fund'), r('ICICI Pru Large Cap Fund(G)', 4, 'Large Cap Fund'), r('HDFC Flexi Cap Fund(G)', 4, 'Flexi Cap Fund'),
    r('HSBC Corporate Bond Fund-Reg(G)', 5, 'Corporate Bond Fund', { asset: 'Debt', xirr: 7.6, bmxirr: 7.3 }),
    r('Axis Liquid Fund-Reg(G)', 3, 'Liquid Fund', { asset: 'Debt', xirr: 6.6, bmxirr: 6.7 }),
  ];
  return {
    id: 'rep-4', ipsProfile: 1, ipsOverrides: FORMER_HOUSE_CAP, title: 'Rs 35 Cr: Bajaj Finance and Bajaj Finserv shares (Rs 7 Cr), Bajaj Finance NCDs (Rs 7 Cr), three equity funds, two debt funds', book,
    bonds: [BONDS_HEAD, ['Bajaj Finance NCD 2029', 100, 'CRISIL AAA', 'Bajaj Finance Ltd.'], ['Bajaj Finance NCD 2031', 100, 'CRISIL AAA', 'Bajaj Finance Ltd.']],
    note: 'Built to show one company held as a share, as bonds and through funds. Hand arithmetic: Bajaj Finance direct = share Rs 5 Cr + NCDs 4+3 = Rs 12 Cr, 34.29% of the Rs 35 Cr book before the funds\' own holdings of it. Bajaj Finserv (Rs 2 Cr) belongs to the same group, but no group map is on file: the engine can join only the same company. Mutual funds 5+4+4+5+3 = Rs 21 Cr, HDFC 5+4 = Rs 9 Cr, 42.86%. The Finance sector (ticket W223, one rule for debt in a sector): equity Rs 7.76 Cr (the two shares 5+2 and the funds\' Finance weights Rs 0.76 Cr), 38.79% of the Rs 20 Cr of equity looked through; debt through the debt funds 5 x 41.44% + 3 x 34.96% = 2.07 + 1.05 = Rs 3.12 Cr, plus the NCDs 4+3 = Rs 7 Cr, whose issuer Bajaj Finance Ltd. is a Finance company (its share is held directly): Rs 10.12 Cr of Finance debt; the sector 7.76 + 10.12 = Rs 17.88 Cr, 51.08% of the Rs 35 Cr book. Bajaj Finance\'s own Rs 7.25 Cr of debt (NCDs 7.00 and 0.25 through the funds) is inside the 10.12.',
  };
}

/** Case 5: a large debt allocation with poor credit diversification (Rs 50 Cr, debt Rs 36 Cr). */
export function rep5(): RepCase {
  const r = rowMaker('R5');
  const ncd = (n: string, cr: number): BookRow => r(n, cr, 'NCD', { product: 'NCD', asset: 'Debt', units: 1000, xirr: 9.1, bmxirr: 7.4 });
  const book: BookRow[] = [
    ncd('Bajaj Finance NCD 2028', 8), ncd('Bajaj Finance NCD 2030', 7), ncd('Bajaj Finance NCD 2032', 5),
    r('Aditya Birla SL Credit Risk Fund-Reg(G)', 5, 'Credit Risk Fund', { asset: 'Debt', xirr: 8.2, bmxirr: 7.6 }),
    r('HSBC Corporate Bond Fund-Reg(G)', 6, 'Corporate Bond Fund', { asset: 'Debt', xirr: 7.6, bmxirr: 7.3 }),
    r('Axis Liquid Fund-Reg(G)', 5, 'Liquid Fund', { asset: 'Debt', xirr: 6.6, bmxirr: 6.7 }),
    r('HDFC Flexi Cap Fund(G)', 6, 'Flexi Cap Fund'), r('SBI Large Cap Fund-Reg(G)', 5, 'Large Cap Fund'), r('HDFC Mid Cap Fund-Reg(G)', 3, 'Mid Cap Fund'),
  ];
  return {
    id: 'rep-5', ipsProfile: 1, ipsOverrides: FORMER_MOD_CONSERVATIVE, title: 'Rs 50 Cr, debt Rs 36 Cr: three Bajaj Finance NCDs (Rs 20 Cr), a credit-risk, a corporate-bond and a liquid fund; equity funds Rs 14 Cr', book,
    bonds: [BONDS_HEAD, ['Bajaj Finance NCD 2028', 100, 'CRISIL AAA', 'Bajaj Finance Ltd.'], ['Bajaj Finance NCD 2030', 100, 'CRISIL AAA', 'Bajaj Finance Ltd.'], ['Bajaj Finance NCD 2032', 100, 'CRISIL AAA', 'Bajaj Finance Ltd.']],
    note: 'Built to show one issuer carrying most of the debt. Hand arithmetic: debt = NCDs 8+7+5 = 20 plus funds 5+6+5 = 16, Rs 36 Cr (72.00% of the book). Bajaj Finance direct = Rs 20 Cr = 55.56% of the debt before the funds\' own paper of it, against the 15% single-issuer limit. The largest NCD, Rs 8 Cr, is 16.00% of the book.',
  };
}

/** Case 6: no gold and no international exposure (Rs 15 Cr, Indian equity and credit only). */
export function rep6(): RepCase {
  const r = rowMaker('R6');
  const book: BookRow[] = [
    r('HDFC Flexi Cap Fund(G)', 3, 'Flexi Cap Fund'), r('ICICI Pru Large Cap Fund(G)', 3, 'Large Cap Fund'), r('HDFC Mid Cap Fund-Reg(G)', 2, 'Mid Cap Fund'),
    r('HDFC Small Cap Fund-Reg(G)', 1.5, 'Small Cap Fund'),
    r('Aditya Birla SL Credit Risk Fund-Reg(G)', 2, 'Credit Risk Fund', { asset: 'Debt', xirr: 8.1, bmxirr: 7.6 }),
    r('Axis Credit Risk Fund-Reg(G)', 2, 'Credit Risk Fund', { asset: 'Debt', xirr: 7.9, bmxirr: 7.6 }),
    r('Axis Liquid Fund-Reg(G)', 1.5, 'Liquid Fund', { asset: 'Debt', xirr: 6.6, bmxirr: 6.7 }),
  ];
  return {
    id: 'rep-6', ipsProfile: 1, ipsOverrides: FORMER_MOD_AGGRESSIVE, title: 'Rs 15 Cr: four Indian equity funds (Rs 9.5 Cr), two credit-risk funds (Rs 4 Cr), a liquid fund (Rs 1.5 Cr); no gold, nothing overseas', book,
    note: 'Built to show a book tied wholly to the Indian market and Indian credit. Hand arithmetic: equity 3+3+2+1.5 = Rs 9.5 Cr (63.33%), debt 2+2+1.5 = Rs 5.5 Cr (36.67%), gold and overseas Rs 0. With no strategic allocation on file, the absence of gold is a fact to state, never a gap to fill. HDFC funds 3+2+1.5 = Rs 6.5 Cr, 43.33% of the fund book.',
  };
}

/** Case 7: few products, concentrated underlying exposure (Rs 8 Cr: two banking funds, a bank ETF, two bank shares). */
export function rep7(): RepCase {
  const r = rowMaker('R7');
  const book: BookRow[] = [
    r('Aditya Birla SL Banking & Financial Services Fund-Reg(G)', 2.5, 'Sectoral - Banking & Financial Services'),
    r('DSP Banking & Financial Services Fund-Reg(G)', 2, 'Sectoral - Banking & Financial Services'),
    r('DSP Nifty Bank ETF', 1.5, 'Index Funds - ETF', { product: 'ETF' }),
    r('HDFC Bank Ltd.', 1.2, '', { product: 'Direct Equity', units: 7000, xirr: 9.4, bmxirr: 12.1 }),
    r('ICICI Bank Ltd.', 0.8, '', { product: 'Direct Equity', units: 5000, xirr: 17.6, bmxirr: 12.1 }),
  ];
  return {
    id: 'rep-7', ipsProfile: 2, ipsOverrides: FORMER_HOUSE_CAP, title: 'Rs 8 Cr in five products: two banking funds, a bank ETF and two bank shares', book,
    note: 'Built to show that five products can be one bet. Hand arithmetic: book 2.5+2+1.5+1.2+0.8 = Rs 8 Cr; every line is banks or financial services, so the sector is close to the whole equity; HDFC Bank direct Rs 1.2 Cr (15.00% of the book) before the funds\' and the ETF\'s own weight in it. Bank exposure is at least the two shares (Rs 2.0 Cr) and the bank index ETF (Rs 1.5 Cr): Rs 3.5 Cr, 43.75% of the equity, before the two sector funds\' bank weight.',
  };
}

/** Case 8: a strong headline return carried by one holding, with a benchmark of the wrong kind (Rs 25 Cr). */
export function rep8(): RepCase {
  const r = rowMaker('R8');
  const book: BookRow[] = [
    r('Nippon India ETF Gold BeES', 8, 'Gold ETF', { product: 'ETF', asset: 'Commodity', invested: 3.2e7, xirr: 21.5, bmxirr: 6.6 }),
    r('HDFC Large Cap Fund(G)', 5, 'Large Cap Fund', { invested: 4.7e7, xirr: 2.4, bmxirr: 9.1 }),
    r('ICICI Pru Flexi Cap Fund(G)', 4, 'Flexi Cap Fund', { invested: 3.8e7, xirr: 2.9, bmxirr: 9.8 }),
    r('HDFC Mid Cap Fund-Reg(G)', 3, 'Mid Cap Fund', { invested: 2.6e7, xirr: 7.2, bmxirr: 11.4 }),
    r('HSBC Corporate Bond Fund-Reg(G)', 5, 'Corporate Bond Fund', { asset: 'Debt', invested: 4.4e7, xirr: 7.5, bmxirr: 7.3 }),
  ];
  return {
    id: 'rep-8', ipsProfile: 1, ipsOverrides: FORMER_HOUSE_CAP, title: 'Rs 25 Cr: a gold ETF (Rs 8 Cr) carries the gain; three equity funds trail their benchmarks; a bond fund', book,
    note: 'Built to show a good headline return that one holding earns, and a gold ETF read against a money-market rate. Hand arithmetic: gain = value 25 less cost (3.2+4.7+3.8+2.6+4.4 = 18.7) = Rs 6.3 Cr; the gold ETF\'s gain 8 - 3.2 = Rs 4.8 Cr is 76.19% of it from 32.00% of the book. Commodities 8/25 = 32.00%, 22 points (Rs 5.5 Cr) above the 10% top of the Balanced band; the rest gain 25 - 8 - (18.7 - 3.2) = Rs 1.5 Cr on Rs 15.5 Cr invested, 9.68%. No transactions file, so the Equity sleeve (three funds, 12/25 = 48.00%) has no XIRR of its own; the two one-holding sleeves with one hold 13/25 = 52.00%, under the 90% the SWOT\'s standout sentence needs (CR-0028).',
  };
}

export const REP_CASES: ReadonlyArray<() => RepCase> = [rep1, rep2, rep3, rep4, rep5, rep6, rep7, rep8];
