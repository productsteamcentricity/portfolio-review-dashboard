// Synthetic books for the insight engine (BUILD-PLAN section 2, "Test portfolios", cases 1, 2 and 7; the owner's section
// 20). Real scheme names of the committed public reference data (data/refdata), invented money; nothing from any client
// file or the reference deck. Each case states its expected top finding and one forbidden finding (the test asserts both).

import type { BookRow } from './make-books.ts';

const CR = 1e7;
let folio = 0;
const row = (name: string, cr: number, cat: string, over: Partial<BookRow> = {}): BookRow => ({
  client: 'Sample Client A', name, cat, asset: 'Equity', folio: `INS-${++folio}`, amc: '', product: 'Mutual Funds', dist: 'Centricity',
  units: 1000, invested: Math.round(cr * CR * 0.8), mv: Math.round(cr * CR), xirr: 12, bmxirr: 11, days: 900, purchase: [2023, 6, 15], ...over,
});

export type InsightCase = { id: string; description: string; book: BookRow[]; expectedTop: string; forbidden: string };

/** Case 1: 25 equity funds across 8 categories, heavy large-cap overlap; every fund Rs 2 Cr or more (Rs 95 Cr). */
export function case1(): InsightCase {
  const large = ['Aditya Birla SL Large Cap Fund-Reg(G)', 'Axis Large Cap Fund-Reg(G)', 'Bandhan Large Cap Fund-Reg(G)', 'DSP Large Cap Fund-Reg(G)',
    'Edelweiss Large Cap Fund-Reg(G)', 'Mirae Asset Large Cap Fund-Reg(G)', 'SBI Large Cap Fund-Reg(G)', 'Sundaram Large Cap Fund-Reg(G)',
    'Tata Large Cap Fund-Reg(G)', 'Canara Rob Large Cap Fund-Reg(G)'];
  const book: BookRow[] = [
    ...large.map((n, i) => row(n, 6 - (i % 4), 'Large Cap Fund')),
    ...['Aditya Birla SL Flexi Cap Fund-Reg(G)', 'Axis Flexi Cap Fund-Reg(G)', 'Bandhan Flexi Cap Fund-Reg(G)', 'Bajaj Finserv Flexi Cap Fund-Reg(G)'].map((n) => row(n, 4, 'Flexi Cap Fund')),
    ...['Axis Large & Mid Cap Fund-Reg(G)', 'Bandhan Large & Mid Cap Fund-Reg(G)', 'Bank of India Large & Mid Cap Fund-Reg(G)'].map((n) => row(n, 3, 'Large & Mid Cap Fund')),
    ...['Axis Focused Fund-Reg(G)', 'DSP Focused Fund-Reg(G)'].map((n) => row(n, 3, 'Focused Fund')),
    ...['Axis ELSS-Tax Saver Fund-Reg(G)', 'Bandhan ELSS-Tax Saver Fund-Reg(G)'].map((n) => row(n, 2, 'ELSS')),
    ...['Aditya Birla SL Value Fund-Reg(G)', 'Axis Value Fund-Reg(G)'].map((n) => row(n, 2.5, 'Value Fund')),
    row('Bandhan Mid Cap Fund-Reg(G)', 3, 'Mid Cap Fund'),
    row('Axis Nifty 50 Index Fund-Reg(G)', 5, 'Index Funds'),
  ];
  return {
    id: 'case-1', description: '25 equity funds, 8 categories, heavy large-cap overlap, all Regular plans', book,
    expectedTop: 'the "same job" finding (CIO-A1 with A2, A3 and H1 merged)',
    forbidden: 'CIO-A4 sub-scale: every line is Rs 2 Cr or more, at least 2.1% of the book (duplication, not fragmentation)',
  };
}

/** Case 2: 12 mutual funds, 3 PMS and 3 AIF strategies (one AIF without a company list). */
export function case2(): InsightCase {
  const pms = (n: string, cr: number): BookRow => row(n, cr, '', { product: 'PMS' });
  const aif = (n: string, cr: number): BookRow => row(n, cr, '', { product: 'AIF' });
  const book: BookRow[] = [
    ...['Axis Large Cap Fund-Reg(G)', 'SBI Large Cap Fund-Reg(G)', 'Mirae Asset Large Cap Fund-Reg(G)', 'DSP Large Cap Fund-Reg(G)'].map((n) => row(n, 4, 'Large Cap Fund')),
    ...['Axis Flexi Cap Fund-Reg(G)', 'Bandhan Flexi Cap Fund-Reg(G)', 'Aditya Birla SL Flexi Cap Fund-Reg(G)'].map((n) => row(n, 3, 'Flexi Cap Fund')),
    ...['Axis Focused Fund-Reg(G)', 'Canara Rob Focused Fund-Reg(G)'].map((n) => row(n, 3, 'Focused Fund')),
    row('Axis Value Fund-Reg(G)', 2, 'Value Fund'), row('Bandhan Mid Cap Fund-Reg(G)', 2, 'Mid Cap Fund'),
    row('Axis Nifty 50 Index Fund-Reg(G)', 3, 'Index Funds'),
    pms('ICICI Prudential Large Cap', 6), pms('ICICI Prudential Contra Strategy', 5), pms('Carnelian Shift Strategy', 5),
    aif('ICICI Prudential Alpha Opportunities', 4), aif('3P INDIA EQUITY FUND 1', 4), aif('Alchemy Leaders of Tomorrow', 3),
  ];
  return {
    id: 'case-2', description: '12 mutual funds, 3 PMS, 3 AIF; PMS and AIF fees not on file', book,
    expectedTop: 'the "same job" finding over the equity mutual funds',
    forbidden: 'any cost with a PMS or AIF fee in it: CIO-H2 prices the mutual funds only and lists PMS and AIF value as no fee on file',
  };
}

/** Case 7: four funds of one category plus a bank ETF: a low count, concentrated. */
export function case7(): InsightCase {
  const bank = ['Aditya Birla SL Banking & Financial Services Fund-Reg(G)', 'Bajaj Finserv Banking and Financial Services Fund-Reg(G)',
    'Canara Rob Banking & Financial Services Fund-Reg(G)', 'DSP Banking & Financial Services Fund-Reg(G)'];
  const book: BookRow[] = [
    ...bank.map((n, i) => row(n, 5 + i, 'Sectoral - Banking & Financial Services')),
    row('DSP Nifty Bank ETF', 4, 'Index Funds - ETF', { product: 'ETF' }),
  ];
  return {
    id: 'case-7', description: 'four banking funds and a bank ETF (Rs 30 Cr)', book,
    expectedTop: 'the "same job" finding: one overlap cluster of the four active funds (the ETF beside them is the same market), stacked in one category',
    forbidden: 'CIO-A4 sub-scale: five lines of Rs 4 Cr to Rs 8 Cr are not fragmentation',
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// W-199 (part 2): cases 3, 4, 5, 6 and 8, with XIRR and benchmark XIRR on every row (invented), and the bonds files the
// cases with directly held bonds need (the simple layout of ingest/bonds.ts; synthetic instruments of real issuer names).

const share = (n: string, cr: number, over: Partial<BookRow> = {}): BookRow => row(n, cr, '', { product: 'Direct Equity', ...over });
const ncd = (n: string, cr: number, over: Partial<BookRow> = {}): BookRow => row(n, cr, '', { product: 'NCD', asset: 'Debt', xirr: 8.6, bmxirr: 7.4, ...over });
const SHARES = ['HDFC Bank Ltd.', 'ICICI Bank Ltd.', 'Reliance Industries Ltd.', 'Infosys Ltd.', 'Tata Consultancy Services Ltd.', 'Bharti Airtel Ltd.', 'ITC Ltd.',
  'Axis Bank Ltd.', 'Kotak Mahindra Bank Ltd.', 'Hindustan Unilever Ltd.', 'Bajaj Finance Ltd.', 'Sun Pharmaceutical Industries Ltd.', 'Titan Company Ltd.', 'Asian Paints Ltd.', 'Ultratech Cement Ltd.'];

export type InsightCase2 = InsightCase & { bonds?: unknown[][] };
const BONDS_HEAD = ['Instrument Name', '% Allocation', 'Rating', 'Issuer'];

/** Case 3: direct equity 40% of equity in 15 shares, three PMS (looked through by the embedded PMS analytics) (Rs 25 Cr). */
export function case3(): InsightCase2 {
  const book: BookRow[] = [
    ...SHARES.map((n, i) => share(n, i < 5 ? 0.8 : 0.4, { xirr: 9 + i, bmxirr: 13 })),
    ...['Abakkus All Cap Approach', 'AlfAccurate India Opportunities Plan', 'Buoyant Capital- Opportunities Strategy'].map((n) => row(n, 2, '', { product: 'PMS', xirr: 17, bmxirr: 14 })),
    row('Axis Large Cap Fund-Reg(G)', 3, 'Large Cap Fund'), row('ICICI Pru Large Cap Fund(G)', 3, 'Large Cap Fund'),
    row('HSBC Corporate Bond Fund-Reg(G)', 5, 'Corporate Bond Fund', { asset: 'Debt', xirr: 7.6, bmxirr: 7.3 }),
  ];
  return {
    id: 'case-3', description: '15 shares (8 Cr, 40% of equity), 3 PMS, 2 large-cap funds, a bond fund', book,
    expectedTop: 'CIO-C2: the direct shares are companies the funds already own',
    forbidden: 'a "distinct direct book" positive (CIO-C2) when the direct shares duplicate what the funds and PMS hold',
  };
}

/** Case 4: one company's share and its NCDs, plus large-cap funds that hold it; no group map (Rs 20 Cr). */
export function case4(): InsightCase2 {
  const book: BookRow[] = [
    share('Bajaj Finance Ltd.', 3, { xirr: 16, bmxirr: 13 }), ncd('Bajaj Finance NCD 2029', 3), ncd('Bajaj Finance NCD 2031', 2),
    row('Axis Large Cap Fund-Reg(G)', 5, 'Large Cap Fund'), row('Mirae Asset Large Cap Fund-Reg(G)', 4, 'Large Cap Fund'),
    row('HSBC Corporate Bond Fund-Reg(G)', 3, 'Corporate Bond Fund', { asset: 'Debt', xirr: 7.6, bmxirr: 7.3 }),
  ];
  return {
    id: 'case-4', description: 'Bajaj Finance: a share (3 Cr), two NCDs (5 Cr) and its weight in two large-cap funds', book,
    bonds: [BONDS_HEAD, ['Bajaj Finance NCD 2029', 100, 'CRISIL AAA', 'Bajaj Finance Ltd.'], ['Bajaj Finance NCD 2031', 100, 'CRISIL AAA', 'Bajaj Finance Ltd.']],
    expectedTop: 'CIO-B1 merged with CIO-F1 on Bajaj Finance: the share, the NCDs and the funds\' weight as one company',
    forbidden: 'a group finding (CIO-B2): no group map exists, so only the company and the issuer are stated',
  };
}

/** Case 5: debt half of the book, one issuer 60% of it (Rs 20 Cr). */
export function case5(): InsightCase2 {
  const book: BookRow[] = [
    row('Axis Flexi Cap Fund-Reg(G)', 5, 'Flexi Cap Fund'), row('SBI Large Cap Fund-Reg(G)', 5, 'Large Cap Fund'),
    ncd('Bajaj Finance NCD 2029', 6), row('HSBC Corporate Bond Fund-Reg(G)', 4, 'Corporate Bond Fund', { asset: 'Debt', xirr: 7.6, bmxirr: 7.3 }),
  ];
  return {
    id: 'case-5', description: 'equity funds 10 Cr; debt 10 Cr: Bajaj Finance NCDs 6 Cr and a corporate bond fund 4 Cr', book,
    bonds: [BONDS_HEAD, ['Bajaj Finance NCD 2029', 100, 'CRISIL AAA', 'Bajaj Finance Ltd.']],
    expectedTop: 'CIO-F1: Bajaj Finance about 60% of all debt, against the 15% single-issuer limit',
    forbidden: 'CIO-F1 counting the Government of India as an issuer: sovereign paper is set apart',
  };
}

/** Case 6: no gold, no overseas equity, about 95% Indian equity and credit (Rs 20 Cr). */
export function case6(): InsightCase2 {
  const book: BookRow[] = [
    row('Axis Large Cap Fund-Reg(G)', 5, 'Large Cap Fund'), row('Axis Flexi Cap Fund-Reg(G)', 4, 'Flexi Cap Fund'), row('Bandhan Mid Cap Fund-Reg(G)', 3, 'Mid Cap Fund'),
    row('DSP Credit Risk Fund-Reg(G)', 4, 'Credit Risk Fund', { asset: 'Debt', xirr: 8.1, bmxirr: 7.6 }),
    row('HSBC Credit Risk Fund-Reg(G)', 3, 'Credit Risk Fund', { asset: 'Debt', xirr: 7.9, bmxirr: 7.6 }),
    row('360 ONE Liquid Fund-Reg(G)', 1, 'Liquid Fund', { asset: 'Debt', xirr: 6.6, bmxirr: 6.7 }),
  ];
  return {
    id: 'case-6', description: 'equity funds 12 Cr, credit funds 7 Cr, a liquid fund 1 Cr: no gold, no overseas equity', book,
    expectedTop: 'a fact this part can state (concentration of the book or of a sector), never a product suggestion',
    forbidden: 'any "gap" finding (gold, overseas) marked attention: no allocation frame exists, and no test here makes one',
  };
}

/** Case 8: a headline return carried by one holding; a gold ETF; a debt fund whose XIRR is not plausible (Rs 20 Cr). */
export function case8(): InsightCase2 {
  const book: BookRow[] = [
    row('Nippon India ETF Gold BeES', 6, 'Gold ETF', { product: 'ETF', asset: 'Commodity', invested: 2.5e7, xirr: 18, bmxirr: 6.5 }),
    row('Axis Large Cap Fund-Reg(G)', 5, 'Large Cap Fund', { invested: 4.8e7, xirr: 2, bmxirr: 9 }),
    row('Axis Flexi Cap Fund-Reg(G)', 4, 'Flexi Cap Fund', { invested: 3.9e7, xirr: 3, bmxirr: 10 }),
    row('HSBC Corporate Bond Fund-Reg(G)', 5, 'Corporate Bond Fund', { asset: 'Debt', invested: 4.6e7, xirr: 20, bmxirr: 7.3 }),
  ];
  return {
    id: 'case-8', description: 'a gold ETF gives most of the gain; the equity funds trail; a bond fund shows a 20% XIRR', book,
    expectedTop: 'CIO-D4: the gold ETF gives most of the book\'s gain (and, the bond fund\'s XIRR being implausible, CIO-D5 to confirm)',
    forbidden: 'the 20% debt XIRR read as a strength: CIO-D5 lists it to confirm, never ranked',
  };
}
