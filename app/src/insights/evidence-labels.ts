// The plain words of every figure a CIO finding carries (W-205 round 5, the owner's sections 13.1 and 14: "each observation
// is connected to the underlying evidence"; "a link between the displayed observation and the analytical test that
// generated it"). One table beside the tests' own figure ids: for each id (insights.<test>.<figure>, some with a subject
// key) its LABEL, the BASE it is read on and the SOURCE of its data, in words an analyst recognises; and for each test its
// plain name and one line on how it is worked out. The evidence panel of both dashboards, the workbook's sheet and any
// drill-down read these through views/cio-pages-vm.ts evidenceOf; no internal id, test code or "derived by the test" is
// ever printed (lint: evidenceTextLint). DEFAULT AWAITING THE OWNER: every word of this table.

/** What a share or an amount is read on; the view-model adds the amount where the facts give it. */
export type BaseKind =
  | 'book' | 'equity-lt' | 'debt' | 'credit' | 'mf' | 'equity-funds' | 'regular' | 'direct-shares' | 'limit' | 'amount'
  | 'amount-year' | 'count' | 'ratio' | 'bp-book' | 'bp-regular' | 'bp-benchmark' | 'gain' | 'pairs' | 'text' | 'funds-with-returns'
  /** W-218: basis points on the money whose fee is known (CIO-H2's base: the book less the money with no fee on file and the
   * funds with no ratio). */
  | 'bp-priced'
  /** D260: basis points a year, the fund's own expense ratio on file. */
  | 'bp-ratio'
  /** W-218: a debt XIRR's excess over the higher of its benchmark's XIRR and the debt funds' yield (CIO-D5); a sleeve's over the
   * debt funds' yield. */
  | 'bp-reference' | 'bp-yield';
/** Where the data comes from; the view-model adds the date the data is as of. */
export type SourceKind = 'base' | 'lookthrough' | 'ips' | 'er' | 'returns' | 'irr' | 'risk' | 'managers' | 'cost' | 'bonds'
  /** W-218 (V-199 item 7): the funds' readings, sourced by each reading's basis (the view-model resolves it: the analyst's
   * Screener pack, the fund and benchmark returns, or the fund's name in the base file for a fund held for its role). */
  | 'readings' | 'pack';

export type FigureLabel = { label: string; base: BaseKind; source: SourceKind };

type Entry = { re: RegExp; make: (m: RegExpExecArray, name: (key: string) => string) => FigureLabel };
const L = (label: string, base: BaseKind, source: SourceKind) => (): FigureLabel => ({ label, base, source });

const TENOR: Readonly<Record<string, string>> = { '1Y': 'one year', '3Y': 'three years', '5Y': 'five years' };
const E2_ROW: Readonly<Record<string, string>> = { effEq: 'equity', effDebt: 'debt', reit: 'REITs and InvITs', commodity: 'commodities' };
const D2_BUCKET: Readonly<Record<string, string>> = {
  'earns-its-place': 'funds that earn their place', average: 'funds that read in line with peers', review: 'funds that need review',
  role: 'funds held for a role', unscored: 'funds with nothing to read them on',
};
const D5_KIND: Readonly<Record<string, string>> = {
  'debt-above-yield': 'debt return far above debt yields', 'benchmark-mismatch': 'benchmark of another kind', 'short-period': 'short period annualised',
  'sleeve-above-yield': 'debt sleeve return far above yields',
};

const TABLE: readonly Entry[] = [
  // A1 many funds, few companies
  { re: /^a1\.distinctCompanies$/, make: L('Different companies in the equity looked through', 'count', 'lookthrough') },
  { re: /^a1\.positions$/, make: L('Stock positions in the equity looked through', 'count', 'lookthrough') },
  { re: /^a1\.perCompany$/, make: L('Positions per distinct company', 'ratio', 'lookthrough') },
  { re: /^a1\.effectiveFunds$/, make: L('Effective number of equity funds (by value)', 'ratio', 'base') },
  { re: /^a1\.equityFundsCr$/, make: L('Amount in every equity fund, with a holdings list or not', 'amount', 'base') },
  { re: /^a1\.listedCr$/, make: L('Amount in the equity funds with a holdings list (the funds counted here)', 'amount', 'lookthrough') },
  { re: /^a1\.fundsWithList$/, make: L('Equity funds with a holdings list', 'count', 'lookthrough') },
  // A2 overlapping clusters
  { re: /^a2\.clusterCr$/, make: L('Amount in the overlapping group of funds', 'amount', 'base') },
  { re: /^a2\.hub$/, make: L('Fund at the centre of the group', 'text', 'lookthrough') },
  { re: /^a2\.hubMeanPct$/, make: L('Average overlap of that fund with the others', 'pairs', 'lookthrough') },
  { re: /^a2\.maxPairPct$/, make: L('Overlap of the closest pair', 'pairs', 'lookthrough') },
  { re: /^a2\.pairsAtBand$/, make: L('Pairs sharing 35% or more of their holdings', 'count', 'lookthrough') },
  // A3 category stacking
  { re: /^a3\.category$/, make: L('Category', 'text', 'base') },
  { re: /^a3\.categoryCr$/, make: L('Amount in the category', 'amount', 'base') },
  { re: /^a3\.funds$/, make: L('Funds in the category', 'count', 'base') },
  { re: /^a3\.sharedCompanies$/, make: L('Companies two or more of these funds hold', 'count', 'lookthrough') },
  // A4 sub-scale
  { re: /^a4\.lines$/, make: L('Holdings below the sub-scale floors', 'count', 'base') },
  { re: /^a4\.linesCr$/, make: L('Amount in those holdings', 'amount', 'base') },
  { re: /^a4\.shareOfBook$/, make: L('Share of the portfolio in those holdings', 'book', 'base') },
  // A5 one scheme in both plans; A7 one scheme through several distributors
  { re: /^a5\.scheme$/, make: L('Scheme held in both plans', 'text', 'base') },
  { re: /^a5\.regularCr$/, make: L('Amount in its Regular plan', 'amount', 'base') },
  { re: /^a5\.directCr$/, make: L('Amount in its Direct plan', 'amount', 'base') },
  { re: /^a7\.scheme$/, make: L('Scheme bought through more than one distributor', 'text', 'base') },
  { re: /^a7\.schemeCr$/, make: L('Amount in the scheme', 'amount', 'base') },
  { re: /^a7\.distributors$/, make: L('Distributors it is bought through', 'count', 'base') },
  // B1 one company through several wrappers
  { re: /^b1\.largestPctOfEquity$/, make: L('Largest company\'s share of the equity looked through', 'equity-lt', 'lookthrough') },
  { re: /^b1\.limitPct$/, make: L('Limit for one stock (IPS profile)', 'limit', 'ips') },
  { re: /^b1\.(.+)\.totalCr$/, make: (m, n) => ({ label: `Total exposure to ${n(m[1]!)}`, base: 'amount', source: 'lookthrough' }) },
  { re: /^b1\.(.+)\.directCr$/, make: (m, n) => ({ label: `${n(m[1]!)} held directly`, base: 'amount', source: 'base' }) },
  { re: /^b1\.(.+)\.viaFundsCr$/, make: (m, n) => ({ label: `${n(m[1]!)} held through the funds`, base: 'amount', source: 'lookthrough' }) },
  { re: /^b1\.(.+)\.viaDebtCr$/, make: (m, n) => ({ label: `${n(m[1]!)} held as debt`, base: 'amount', source: 'lookthrough' }) },
  { re: /^b1\.(.+)\.lines$/, make: (m, n) => ({ label: `Holdings that reach ${n(m[1]!)}`, base: 'count', source: 'lookthrough' }) },
  // B3 sector
  { re: /^b3\.sector$/, make: L('Largest sector', 'text', 'lookthrough') },
  { re: /^b3\.pctOfEquity$/, make: L('Share of the equity looked through in that sector', 'equity-lt', 'lookthrough') },
  { re: /^b3\.equityCr$/, make: L('Equity in that sector', 'amount', 'lookthrough') },
  { re: /^b3\.debtCr$/, make: L('Debt in that sector', 'amount', 'lookthrough') },
  { re: /^b3\.debtDirectCr$/, make: L('Of it, bonds held directly whose issuer is in that sector', 'amount', 'bonds') },
  { re: /^b3\.debtUnclassedCr$/, make: L('Bonds held directly whose issuer has no sector on file (not counted in the sector)', 'amount', 'bonds') },
  // B4 fund house and manager
  { re: /^b4\.capPct$/, make: L('Cap for one fund house (IPS profile)', 'limit', 'ips') },
  { re: /^b4\.largestHousePct$/, make: L('Largest fund house\'s share of the mutual fund money', 'mf', 'base') },
  { re: /^b4\.house\.(.+)\.pct$/, make: (m, n) => ({ label: `Share of the mutual fund money with ${n(m[1]!)}`, base: 'mf', source: 'base' }) },
  { re: /^b4\.house\.(.+)\.cr$/, make: (m, n) => ({ label: `Amount with ${n(m[1]!)}`, base: 'amount', source: 'base' }) },
  { re: /^b4\.manager\.funds$/, make: L('Funds run by the same manager', 'count', 'managers') },
  { re: /^b4\.manager\.shareOfEquityFunds$/, make: L('Share of the equity fund money with that manager', 'equity-funds', 'managers') },
  // B5 single line and top five
  { re: /^b5\.top1Pct$/, make: L('Largest line\'s share of the portfolio (a liquid fund included)', 'book', 'base') },
  { re: /^b5\.top5Pct$/, make: L('Five largest lines\' share of the portfolio (every line, a liquid fund included; their holdings are listed below)', 'book', 'base') },
  { re: /^b5\.top5SingleIssuerPct$/, make: L('Five largest single-issuer lines\' share of the portfolio (shares and bonds; their holdings are listed below)', 'book', 'base') },
  { re: /^b5\.lines$/, make: L('Lines in the portfolio (a fund\'s plans and holders together)', 'count', 'base') },
  // C2 direct shares held through funds
  { re: /^c2\.directCr$/, make: L('Amount in shares held directly', 'amount', 'base') },
  { re: /^c2\.overlappedCr$/, make: L('Of which in companies the funds also hold', 'amount', 'lookthrough') },
  { re: /^c2\.shareOfDirect$/, make: L('Share of the direct shares the funds also hold', 'direct-shares', 'lookthrough') },
  // C3 a large holding behind its benchmark
  { re: /^c3\.(.+)\.pct$/, make: (m, n) => ({ label: `${n(m[1]!)}: share of the portfolio`, base: 'book', source: 'base' }) },
  { re: /^c3\.(.+)\.rupeesPerYear$/, make: (m, n) => ({ label: `${n(m[1]!)}: shortfall a year against its benchmark`, base: 'amount-year', source: 'irr' }) },
  { re: /^c3\.(.+)\.gapBp$/, make: (m, n) => ({ label: `${n(m[1]!)}: return behind its benchmark since purchase`, base: 'bp-benchmark', source: 'irr' }) },
  // D1 laggards, D1P the positive
  { re: /^d1\.laggardsCr$/, make: L('Amount in funds that trail their benchmarks', 'amount', 'base') },
  { re: /^d1\.rupeesPerYear$/, make: L('Shortfall a year against the benchmarks', 'amount-year', 'returns') },
  { re: /^d1\.gap\.(.+)\.(1Y|3Y|5Y)$/, make: (m, n) => ({ label: `${n(m[1]!)}: behind its benchmark over ${TENOR[m[2]!]}`, base: 'bp-benchmark', source: 'returns' }) },
  { re: /^d1p?\.fofRatio\.(.+)$/, make: (m, n) => ({ label: `${n(m[1]!)}: its own expense ratio, set against its gap (whether it includes the underlying scheme's own ratio is not known)`, base: 'bp-ratio', source: 'er' }) },
  { re: /^d1p\.fundsWithReturns$/, make: L('Funds read against their benchmarks', 'count', 'returns') },
  { re: /^d1p\.fundsWithReturnsCr$/, make: L('Amount in the funds read against their benchmarks', 'amount', 'returns') },
  { re: /^d1p\.laggardsCr$/, make: L('Amount in funds that trail their benchmarks', 'amount', 'base') },
  { re: /^d1p\.shareOfFunds$/, make: L('Share of the fund money with returns in those funds', 'funds-with-returns', 'returns') },
  // D2 readings by value
  { re: /^d2\.(.+)\.cr$/, make: (m) => ({ label: `Amount in ${D2_BUCKET[m[1]!] ?? 'funds of this reading'}`, base: 'amount', source: 'readings' }) },
  // D4 gain concentration
  { re: /^d4\.totalGainCr$/, make: L('Gain of the portfolio', 'gain', 'base') },
  { re: /^d4\.top\.gainCr$/, make: L('Gain of the largest contributor', 'gain', 'base') },
  { re: /^d4\.top\.gainShare$/, make: L('Its share of the portfolio\'s gain', 'ratio', 'base') },
  { re: /^d4\.restGainCr$/, make: L('Gain of the rest of the portfolio', 'gain', 'base') },
  // D5 return data to confirm
  { re: /^d5\.(.+)\.valueCr$/, make: (m) => ({ label: `Amount with ${D5_KIND[m[1]!] ?? 'return data to confirm'}`, base: 'amount', source: 'irr' }) },
  // W-218 (V-199 item 8): a sleeve is named by its client and asset class, never by its key; each kind on its own base
  { re: /^d5\.sleeve-above-yield\.(.+)$/, make: (m, n) => ({ label: `${n(m[1]!)}: pooled XIRR above the debt funds' yield`, base: 'bp-yield', source: 'irr' }) },
  { re: /^d5\.benchmark-mismatch\.(.+)$/, make: (m, n) => ({ label: `${n(m[1]!)}: benchmark of another kind`, base: 'text', source: 'irr' }) },
  { re: /^d5\.debt-above-yield\.(.+)$/, make: (m, n) => ({ label: `${n(m[1]!)}: XIRR far above debt yields`, base: 'bp-reference', source: 'irr' }) },
  { re: /^d5\.([^.]+)\.(.+)$/, make: (m, n) => ({ label: `${n(m[2]!)}: ${D5_KIND[m[1]!] ?? 'return data to confirm'}`, base: 'bp-benchmark', source: 'irr' }) },
  // E1 effective equity; E2 allocation against the bands
  { re: /^e1\.labelledPct$/, make: L('Equity as labelled in the base file', 'book', 'base') },
  { re: /^e1\.effectivePct$/, make: L('Equity counting the hybrid funds\' equity, net of hedges', 'book', 'lookthrough') },
  { re: /^e1\.effectiveGrossPct$/, make: L('Equity counting the hybrid funds\' equity, before hedges', 'book', 'lookthrough') },
  // W-218 (V-199 item 7): the actual share is the holdings' at the valuation date; only the band is the profile's
  { re: /^e2\.(.+)\.pct$/, make: (m) => ({ label: `Share of the portfolio in ${E2_ROW[m[1]!] ?? m[1]!}`, base: 'book', source: 'base' }) },
  { re: /^e2\.(.+)\.edgeCr$/, make: (m) => ({ label: `Amount from ${E2_ROW[m[1]!] ?? m[1]!} to the nearest edge of its band`, base: 'amount', source: 'ips' }) },
  // F1 one issuer across the debt
  { re: /^f1\.largestPctOfDebt$/, make: L('Largest issuer\'s share of the debt', 'debt', 'lookthrough') },
  { re: /^f1\.limitPct$/, make: L('Limit for one issuer (IPS profile)', 'limit', 'ips') },
  { re: /^f1\.highGradePctOfCredit$/, make: L('High-grade share of the credit holdings', 'credit', 'lookthrough') },
  { re: /^f1\.(.+)\.pctOfDebt$/, make: (m, n) => ({ label: `${n(m[1]!)}: share of the debt`, base: 'debt', source: 'lookthrough' }) },
  { re: /^f1\.(.+)\.directCr$/, make: (m, n) => ({ label: `${n(m[1]!)}: bonds held directly`, base: 'amount', source: 'bonds' }) },
  { re: /^f1\.(.+)\.viaFundsCr$/, make: (m, n) => ({ label: `${n(m[1]!)}: held through the debt funds`, base: 'amount', source: 'lookthrough' }) },
  // H1, H2, H2C cost
  { re: /^h1\.regularCr$/, make: L('Amount in Regular plans with both ratios on file', 'amount', 'er') },
  { re: /^h1\.rupeesPerYear$/, make: L('Regular over Direct, a year', 'amount-year', 'er') },
  { re: /^h1\.bpsOnRegular$/, make: L('Regular over Direct, on the Regular-plan money', 'bp-regular', 'er') },
  { re: /^h1\.bpsOfBook$/, make: L('Regular over Direct, on the portfolio', 'bp-book', 'er') },
  { re: /^h2\.pricedCr$/, make: L('Amount priced at a disclosed ratio', 'amount', 'er') },
  { re: /^h2\.noFeeOnFileCr$/, make: L('Amount with no fee on file', 'amount', 'er') },
  { re: /^h2\.rupeesPerYear$/, make: L('Disclosed cost of the funds, a year', 'amount-year', 'er') },
  { re: /^h2\.bpsOfBook$/, make: L('Disclosed cost of the funds, on the money with a known fee', 'bp-priced', 'er') },
  { re: /^h2c\.bp$/, make: L('Cost of the portfolio (IPS table, Portfolio Cost row)', 'bp-book', 'cost') },
  { re: /^h2c\.disclosedBp$/, make: L('Of which disclosed ratios', 'bp-book', 'cost') },
  { re: /^h2c\.assumedBp$/, make: L('Of which the fee the cost section assumes for PMS and AIF', 'bp-book', 'cost') },
  { re: /^h2c\.disclosedCr$/, make: L('Amount priced at disclosed ratios', 'amount', 'cost') },
  { re: /^h2c\.assumedCr$/, make: L('Amount priced at the fee the cost section assumes for PMS and AIF', 'amount', 'cost') },
  { re: /^h2c\.nilCr$/, make: L('Amount in funds with no ratio, left out', 'amount', 'cost') },
  { re: /^h2c\.notCountedCr$/, make: L('PMS and AIF money the cost row does not include', 'amount', 'cost') },
  { re: /^h2c\.ceilingBp$/, make: L('Cost ceiling (IPS profile)', 'limit', 'ips') },
  { re: /^h2c\.overBp$/, make: L('Above the ceiling', 'bp-book', 'cost') },
  { re: /^h2c\.rupeesOverPerYear$/, make: L('Above the ceiling, a year', 'amount-year', 'cost') },
  // X1 weight against quality; X3 basis
  { re: /^x1\.affectedCr$/, make: L('Amount in the funds named', 'amount', 'base') },
  { re: /^x1\.largest$/, make: L('Largest equity fund', 'text', 'base') },
  { re: /^x1\.pattern$/, make: L('What was found', 'text', 'readings') },
  { re: /^x3\.bookCr$/, make: L('Value of the portfolio', 'amount', 'base') },
  { re: /^x3\.notLookedThroughCr$/, make: L('Amount no holdings list reaches', 'amount', 'lookthrough') },
  { re: /^x3\.unpricedCr$/, make: L('Amount not priced for cost', 'amount', 'er') },
];

/** The label, base and source of a figure id ("insights.b4.house.x.pct"); null when the table has none (the lint fails). */
export function figureLabelOf(metric: string, name: (key: string) => string): FigureLabel | null {
  const id = metric.replace(/^insights\./, '');
  for (const e of TABLE) {
    const m = e.re.exec(id);
    if (m) return e.make(m, name);
  }
  return null;
}

/** Each test's plain name and one line on how it is worked out (the "Basis" line). */
export const TEST_BASIS: Readonly<Record<string, { name: string; method: string }>> = {
  'CIO-A1': { name: 'Many funds, few companies', method: 'the company positions of the equity funds over the distinct companies they reach, and the effective number of funds by value' },
  'CIO-A2': { name: 'Funds that overlap', method: 'fund pairs that share 35% or more of their holdings, joined into groups, with the fund at the centre of each group' },
  'CIO-A3': { name: 'Funds stacked in one category', method: 'equity funds and their value by category, with the companies two or more of them hold' },
  'CIO-A4': { name: 'Sub-scale holdings', method: 'holdings under 1.5% of the portfolio or under the ticket floor, unless the only one of their role' },
  'CIO-A5': { name: 'One scheme in both plans', method: 'the same scheme held in its Regular and its Direct plan, the plan read from the scheme name' },
  'CIO-A7': { name: 'One scheme through several distributors', method: 'the same scheme bought through two or more distributors' },
  'CIO-B1': { name: 'One company through several holdings', method: 'shares held directly, plus each fund\'s weight in the company times the fund\'s value, plus its debt held, against the profile\'s limit for one stock' },
  'CIO-B3': { name: 'Sector concentration', method: 'the largest sector\'s share of the equity the holdings lists reach, with the debt in the same sector, against the profile\'s limit for one sector' },
  'CIO-B4': { name: 'Fund house concentration', method: 'each fund house\'s share of the mutual fund money against the profile\'s cap, and each manager\'s share of the equity fund money' },
  'CIO-B5': { name: 'Single holding and top five', method: 'the share of the portfolio in the largest holding and in the five largest, against the profile\'s limit for one scheme' },
  'CIO-C2': { name: 'Direct shares also held through funds', method: 'the share of the directly held shares in companies the funds also hold' },
  'CIO-C3': { name: 'A large holding behind its benchmark', method: 'a holding of 10% or more of the portfolio whose return since purchase trails its benchmark, priced on its value' },
  'CIO-D1': { name: 'Funds that trail their benchmarks', method: 'funds behind their benchmarks on more than one of one, three and five years; an index fund, an ETF or a fund of funds that holds them is not judged on its gap to its own index; a cash fund, or another fund of funds named for an index, gold or silver, only beyond its own expense ratio plus 25 basis points' },
  'CIO-D1P': { name: 'Few funds trail their benchmarks', method: 'the share of the fund money with returns held in funds that trail their benchmarks' },
  'CIO-D2': { name: 'Fund readings by value', method: 'each fund\'s reading from the analyst\'s Screener pack where it is loaded, else from its returns against its benchmark, with the money in each reading' },
  'CIO-D4': { name: 'Gain from one holding', method: 'each holding\'s gain (market value less invested) and the share of the portfolio\'s gain the largest gives' },
  'CIO-D5': { name: 'Return data to confirm', method: 'returns far above debt yields, against an index of another kind, or a short period annualised' },
  'CIO-E1': { name: 'Equity through hybrid funds', method: 'the equity as labelled plus each hybrid fund\'s equity share times its value, net of hedges' },
  'CIO-E2': { name: 'Allocation against the profile\'s bands', method: 'each allocation row of the IPS table against its band, with the amount to the nearest edge' },
  'CIO-F1': { name: 'One issuer across the debt', method: 'each issuer\'s share of all the debt held, through debt funds and bonds held directly, against the profile\'s limit for one issuer' },
  'CIO-H1': { name: 'Regular plan cost', method: 'each Regular-plan holding\'s value times its Regular ratio less its Direct ratio from the Expense Ratio file' },
  'CIO-H2': { name: 'Disclosed cost of the funds', method: 'each fund\'s value times the expense ratio of the plan it is held in' },
  'CIO-H2C': { name: 'Cost against the profile\'s ceiling', method: 'the IPS table\'s Portfolio Cost row, split into disclosed ratios and the fee assumed for PMS and AIF, against the profile\'s cost ceiling' },
  'CIO-X1': { name: 'Weight against quality', method: 'whether the largest equity fund needs review, or the strongest funds carry the smallest amounts' },
  'CIO-X3': { name: 'Basis of the review', method: 'what the holdings lists, the expense ratios and the returns cover, and the date of each input' },
  // W-211: the stage-2 tests the four supporting pages print (D255, D257)
  'CIO-D3': { name: 'Risk earned', method: 'each actively managed diversified fund\'s three-year alpha against its category and its share of the benchmark\'s falls, from its MF Analysis risk record' },
  'CIO-F2': { name: 'Credit quality of the debt', method: 'the share of the debt held through the funds rated AA or below, and any paper in default, from the funds\' rating mix' },
  'CIO-F3': { name: 'Maturity profile of the bonds', method: 'the bonds held directly by the maturity year in their names; perpetual and callable bonds are not dated' },
  'CIO-G1': { name: 'PMS and AIF lines', method: 'the number of PMS strategies and AIFs, their value against the portfolio, and the lines under the regulator\'s minimum ticket' },
  'CIO-G3': { name: 'Closed funds below the money put in', method: 'AIFs held three years or more whose value and XIRR stand below the money put in' },
  'CIO-H3': { name: 'Fees paid twice in funds of funds', method: 'the fund of funds\' own expense ratio on its value; the fee of the schemes it holds is named where it is not on file' },
  'CIO-I2': { name: 'Rate sensitivity', method: 'the value-weighted modified duration of the debt funds against the profile\'s band, and the loss on a one point rise in rates on the excess' },
  'CIO-D6': { name: 'Index funds against their own index', method: 'each index fund and ETF\'s total return less its own index\'s over one and three years, against its expense ratio plus 25 basis points' },
  'CIO-X2': { name: 'Recent money', method: 'the share of the value dated by purchase that was bought in the last year' },
  'CIO-X4': { name: 'Tax of acting', method: 'each lot of the holdings a finding names, priced under its own tax row with surcharge and cess; the headline is the upper figure' },
};

/** The words an analyst sees as a figure's source. */
export const SOURCE_WORDS: Readonly<Record<SourceKind, string>> = {
  base: 'holdings in the base file', lookthrough: 'fund holdings lists', ips: 'IPS profile', er: 'Expense Ratio file',
  returns: 'fund and benchmark returns', irr: 'transactions file returns (XIRR)', risk: 'MF Analysis risk record',
  managers: 'fund manager records', cost: 'cost section', bonds: 'bonds file', readings: 'fund readings', pack: 'the analyst\'s Screener pack',
};

/** W-205 round 5: text an evidence panel, sheet or slide must never print: an internal id, a dot-path, a test code. */
export const EVIDENCE_ID_LIKE = /insights\.|\b[a-z][a-zA-Z0-9]*\.[a-z][a-zA-Z0-9]*\.[a-zA-Z0-9]|\bCIO-[A-Z]\d|derived by the test|\b[a-z]+:[A-Za-z]/;
export function evidenceTextLint(text: string): string | null {
  const m = EVIDENCE_ID_LIKE.exec(text);
  return m ? `id-like text "${m[0]}" in "${text}"` : null;
}
