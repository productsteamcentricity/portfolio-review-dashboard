// The evidence of the four stage-3 pages as data (W-227; the owner's sections 11, 12 and 16, pages 3, 12, 14 and 15): typed
// tables and the data of each page's one chart, in the shape of the stage-2 pages (pages-stage2-tables.ts: a cell is a
// number with its printed text, a named gap with its code, or a text; every column has a header, a unit and a base). No
// rendering, and nothing here is a new measure: every value is read from the stage-3 run (stage3/run.ts), whose figures are
// the dashboard's own (the look-through section's company, sector and exposure figures; the holdings' values; the liquidity
// section's lines). The totals are those figures, so each table reconciles with its section (tested).
//
// A bucket that rests on a default (a PMS counted as within a month, a lock counted as long past the review date plus
// STAGE3_DEFAULTS.e3LockedYears) says so in the bucket table's note column, never in a sentence of the page.

import type { PortfolioFacts } from './facts.ts';
import type { CioTestId } from './finding.ts';
import { crAcross, date, fundName, money, roundTo, share, sharePct } from './language/format.ts';
import { withReasonCodes, type Cell, type ChartData, type Column, type EvidenceTable, type PageEvidence, type TableRow } from './pages-stage2-tables.ts';
import { STAGE3_DEFAULTS } from './stage3/defaults.ts';
import { addYears, BUCKET_CLASS, BUCKET_LABEL, BUCKETS, type LiquidityBucket, type LiquidityData, type LiquidityReconcile } from './stage3/liquidity.ts';
import type { LookThroughData, Wrapper } from './stage3/lookthrough.ts';
import type { GapRecord, MethodologyRecord, SourceRecord } from './stage3/methodology.ts';
import type { DiscussionPoint } from './stage3/priorities.ts';

const num = (n: number, text: string): Cell => ({ n, text });
/** W-240 (V-207 F8): a share made from a fraction, so marked in the model (pages-stage2-tables.ts Cell). */
const frac = (f: number, text = share(f)): Cell => ({ n: f, text, of: 'fraction' });
const gapC = (why: string): Cell => ({ gap: why });
const txt = (t: string): Cell => ({ t });
const cr = (x: number): Cell => num(x, money(x, 'Cr'));
const shareOf = (x: number, of: number | null): Cell => (of && of > 0 ? frac(x / of) : gapC('no portfolio total'));
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/** A display of a page: the chart or table its screen shows first, or its numbered list (page 14). */
export type Stage3Display = { kind: 'chart'; id: string } | { kind: 'table'; id: string } | { kind: 'list' };

// ------------------------------------------------------------------------------------------------- page 3, look-through

/** W-236: the reason a share of the equity is not read (no equity looked through, so no base to take it of). W-238 (F6): the
 * reason alone; the slide's and the screen's "Not read" heading says it is not read, once. */
export const NO_EQUITY_BASE = 'no equity is looked through, so a share of the equity has no base';

const WRAPPER_WORD: Readonly<Record<Wrapper, string>> = { direct: 'held directly', MF: 'mutual fund', ETF: 'ETF', SIF: 'SIF', PMS: 'PMS', AIF: 'AIF', other: 'other' };

export function lookThroughEvidence(x: LookThroughData, notLookedProduct: ReadonlyMap<string, Wrapper>): PageEvidence & { display: Stage3Display[] } {
  const d = STAGE3_DEFAULTS;
  const book = x.bookCr;
  const top = x.companies.slice(0, d.b7TopCompanies);
  const rest = x.companies.slice(d.b7TopCompanies);
  const sum = (xs: readonly { netCr: number }[]): number => xs.reduce((t, c) => t + c.netCr, 0);
  const sumG = (xs: readonly { grossCr: number }[]): number => xs.reduce((t, c) => t + c.grossCr, 0);
  const funds = (c: LookThroughData['companies'][number]): number => c.netCr - c.byWrapper.direct;
  // W-236, W-238 (F5): a share of the equity needs an equity base: with none looked through (a base of zero) it is not read,
  // with its reason, in every table of the page
  const noBase = !(x.equityBase.cr > 0);
  const cRows: TableRow[] = top.map((c) => ({ cells: {
    company: txt(c.label), gross: cr(c.grossCr), net: cr(c.netCr), portfolio: shareOf(c.netCr, book), equity: noBase ? gapC(NO_EQUITY_BASE) : num(c.pctOfEquity, sharePct(c.pctOfEquity)),
    direct: cr(c.byWrapper.direct), funds: cr(funds(c)), active: c.netCr > 0 ? frac(c.activeShare) : gapC('no equity net of hedges'),
    products: num(c.products, String(c.products)), debt: cr(c.debtCr),
  } }));
  if (rest.length > 0) {
    cRows.push({ kind: 'line', cells: {
      company: txt(`${rest.length} other compan${rest.length === 1 ? 'y' : 'ies'}`), gross: cr(sumG(rest)), net: cr(sum(rest)), portfolio: shareOf(sum(rest), book),
      direct: cr(rest.reduce((t, c) => t + c.byWrapper.direct, 0)), funds: cr(rest.reduce((t, c) => t + funds(c), 0)), debt: cr(rest.reduce((t, c) => t + c.debtCr, 0)),
    } });
  }
  cRows.push({ kind: 'total', cells: {
    company: txt('All companies looked through'), gross: cr(sumG(x.companies)), net: cr(sum(x.companies)), portfolio: shareOf(sum(x.companies), book),
    direct: cr(x.companies.reduce((t, c) => t + c.byWrapper.direct, 0)), funds: cr(x.companies.reduce((t, c) => t + funds(c), 0)), debt: cr(x.companies.reduce((t, c) => t + c.debtCr, 0)),
  } });
  const companies: EvidenceTable = { id: 'lookthrough.companies', title: `The companies owned, directly and through the funds, the largest ${d.b7TopCompanies} by value`, columns: [
    { key: 'company', header: 'Company', unit: 'name', base: 'the company lists of the lines looked through' },
    { key: 'gross', header: 'Value before hedges', unit: 'Rs Cr', base: 'the look-through section\'s figure' },
    { key: 'net', header: 'Value net of hedges', unit: 'Rs Cr', base: 'arbitrage legs taken off at their hedged share' },
    { key: 'portfolio', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'equity', header: 'Share of equity', unit: '%', base: x.equityBase.name },
    { key: 'direct', header: 'Held directly', unit: 'Rs Cr', base: 'shares in the client\'s own name' },
    { key: 'funds', header: 'Through funds, PMS and AIF', unit: 'Rs Cr', base: 'net of hedges' },
    { key: 'active', header: 'Through actively managed products', unit: '%', base: 'the value net of hedges' },
    { key: 'products', header: 'Products', unit: 'count', base: 'the lines it arrives through' },
    { key: 'debt', header: 'Its debt held', unit: 'Rs Cr', base: 'the debt looked through, outside every equity figure' },
  ], rows: cRows };

  const rank = (s: LookThroughData['sectors'][number]): number => (s.catchAll ? 1 : 0);
  const secs = [...x.sectors].sort((a, b) => rank(a) - rank(b) || b.cr - a.cr || byText(a.key, b.key));
  const sRows: TableRow[] = secs.map((s) => ({ cells: {
    sector: txt(s.label), gross: cr(s.cr), equity: noBase ? gapC(NO_EQUITY_BASE) : num(s.pctOfEquity, sharePct(s.pctOfEquity)), net: cr(s.netCr), portfolio: shareOf(s.cr, book),
    products: num(s.products, String(s.products)), active: s.netCr > 0 ? frac(s.activeShare) : gapC('no equity net of hedges'),
    note: txt(s.catchAll ? 'a catch-all label: shown, never read as a sector' : s.byWrapper.direct > 0 ? `${money(s.byWrapper.direct, 'Cr')} held directly` : 'all through funds'),
  } }));
  // W-236: a share of the equity needs an equity base: with none looked through (a base of zero) it is not read, with its reason
  const ofEquity = (v: number): Cell => (x.equityBase.cr > 0 ? num((v / x.equityBase.cr) * 100, sharePct((v / x.equityBase.cr) * 100)) : gapC(NO_EQUITY_BASE));
  if (x.sectorNotGivenCr >= 5e-5) sRows.push({ kind: 'line', cells: { sector: txt('Sector not given'), gross: cr(x.sectorNotGivenCr), equity: ofEquity(x.sectorNotGivenCr), portfolio: shareOf(x.sectorNotGivenCr, book), note: txt('the line\'s sector split is not on file') } });
  // the total is the sectors' own (the look-through section's sector lines); equity whose sector is not given is the line above
  const sTotal = x.sectors.reduce((t, s) => t + s.cr, 0);
  sRows.push({ kind: 'total', cells: { sector: txt('All sectors given'), gross: cr(sTotal), equity: ofEquity(sTotal), net: cr(x.sectors.reduce((t, s) => t + s.netCr, 0)), portfolio: shareOf(sTotal, book), ...(x.netEquityBase.hedgedCr > 0 ? { note: txt(`${money(x.netEquityBase.hedgedCr, 'Cr')} of arbitrage legs hedged`) } : {}) } });
  const sectors: EvidenceTable = { id: 'lookthrough.sectors', title: 'Sectors of the equity looked through', columns: [
    { key: 'sector', header: 'Sector', unit: 'name', base: 'the sector split of each line looked through' },
    { key: 'gross', header: 'Value', unit: 'Rs Cr', base: 'the look-through section\'s figure, before hedges' },
    { key: 'equity', header: 'Share of equity', unit: '%', base: x.equityBase.name },
    { key: 'net', header: 'Value net of hedges', unit: 'Rs Cr', base: 'arbitrage legs taken off at their hedged share' },
    { key: 'portfolio', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'products', header: 'Products', unit: 'count', base: 'the lines that hold it' },
    { key: 'active', header: 'Through actively managed products', unit: '%', base: 'the value net of hedges' },
    { key: 'note', header: 'Note', unit: 'text', base: 'the look-through' },
  ], rows: sRows };

  const nRows: TableRow[] = x.equity.notLooked.map((n) => ({ cells: {
    line: txt(fundName(n.label)), product: txt(WRAPPER_WORD[notLookedProduct.get(n.line) ?? 'other']), value: cr(n.valueCr), portfolio: shareOf(n.valueCr, book), why: txt(n.reason),
  } }));
  nRows.push({ kind: 'total', cells: { line: txt('All lines not looked through'), value: cr(x.equity.notLookedCr), portfolio: shareOf(x.equity.notLookedCr, book), why: txt(`of ${money(x.equity.eligibleCr, 'Cr')} with an equity route`) } });
  const notLooked: EvidenceTable = { id: 'lookthrough.notLooked', title: 'Lines with an equity route that are not looked through, never spread over the companies', columns: [
    { key: 'line', header: 'Line', unit: 'name', base: 'the lines with an equity route' },
    { key: 'product', header: 'Product', unit: 'text', base: 'the matcher\'s product class' },
    { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value' },
    { key: 'portfolio', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'why', header: 'Why not looked through', unit: 'text', base: 'the look-through\'s own reason' },
  ], rows: nRows };

  const chartSecs = secs.filter((s) => !s.catchAll).slice(0, 10);
  const leftOut = [secs.length - chartSecs.length > 0 ? `${secs.length - chartSecs.length} smaller or catch-all sector${secs.length - chartSecs.length === 1 ? '' : 's'}` : '', x.sectorNotGivenCr >= 5e-5 ? 'equity whose sector is not given' : ''].filter((s) => s !== '').join('; ');
  const chart: ChartData = { id: 'lookthrough.sectors', title: 'Sector exposure of the equity looked through', kind: 'bar', x: { label: 'Sector', unit: 'name' }, y: { label: 'Share of equity', unit: '%' },
    series: [{ name: 'Share of equity', points: chartSecs.map((s) => ({ label: s.label, y: s.pctOfEquity })) }], leftOut: leftOut || null };
  return {
    tables: [companies, sectors, ...(x.equity.notLooked.length > 0 ? [notLooked] : [])].map(withReasonCodes),
    charts: chartSecs.length > 0 ? [chart] : [],
    display: [...(chartSecs.length > 0 ? [{ kind: 'chart' as const, id: chart.id }] : []), { kind: 'table', id: companies.id }],
  };
}

// ------------------------------------------------------------------------------------------------- page 12, liquidity

/** The note of each bucket: the rule it rests on, and whether that rule is a default (the owner's to change). */
export function bucketNote(b: LiquidityBucket, asOf: string): string {
  const d = STAGE3_DEFAULTS;
  const past = date(addYears(asOf, d.e3LockedYears));
  switch (b) {
    case 'week': return 'open-ended funds, redeemed at the NAV; exit-load terms are not on file, so a load may apply';
    case 'market': return 'shares and ETFs sold on the exchange; trading volumes are not on file';
    case 'month': return 'a default: a PMS is counted as paid out within a month of a sale; its payout and exit-load terms are not on file';
    case 'lock-running': return `ELSS locked ${d.elssLockYears} years and retirement or children's schemes up to ${d.solutionLockYears} years from the first purchase (scheme rules); a default: a lock ending after ${past} counts as long`;
    case 'to-date': return `the maturity year read from the name; a default: a maturity after ${past} counts as long (a year alone from the year after)`;
    case 'no-stated-exit': return 'AIF Category I or II, perpetual and unlisted lines: no exit date; counted as long';
    case 'not-placed': return 'redemption or maturity terms not on file: not placed, never guessed';
  }
}

export function liquidityEvidence(x: LiquidityData, reconcile: LiquidityReconcile | null, asOf: string): PageEvidence & { display: Stage3Display[] } {
  const book = x.bookCr;
  const bRows: TableRow[] = x.buckets.map((b) => ({ cells: {
    bucket: txt(BUCKET_LABEL[b.bucket]), value: cr(b.cr), portfolio: frac(b.share), holdings: num(b.holdings, String(b.holdings)),
    ends: b.earliestEnd === null ? gapC(b.bucket === 'not-placed' ? 'terms not on file' : 'no end date for this bucket') : txt(b.earliestEnd === b.latestEnd ? endText(b.earliestEnd) : `${endText(b.earliestEnd)} to ${endText(b.latestEnd!)}`),
    note: txt(bucketNote(b.bucket, asOf)),
  } }));
  const total = x.buckets.reduce((t, b) => t + b.cr, 0);
  bRows.push({ kind: 'total', cells: { bucket: txt('The portfolio'), value: cr(total), portfolio: shareOf(total, book), holdings: num(x.placements.length, String(x.placements.length)), note: txt(`${money(x.placedCr, 'Cr')} placed in a bucket, ${share(x.coverage)} of the value; a default: a lock or maturity ending after ${date(addYears(asOf, STAGE3_DEFAULTS.e3LockedYears))} counts as long`) } });
  const buckets: EvidenceTable = { id: 'liquidity.buckets', title: 'How soon each holding can become cash under its own terms', columns: [
    { key: 'bucket', header: 'Bucket', unit: 'label', base: 'the holding\'s product, category, name and purchase date' },
    { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value' },
    { key: 'portfolio', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'holdings', header: 'Holdings', unit: 'count', base: 'the holdings of positive value' },
    { key: 'ends', header: 'Lock or term ends', unit: 'date or year', base: 'the purchase date or the name' },
    { key: 'note', header: 'Note', unit: 'text', base: 'the rule of the bucket' },
  ], rows: bRows };

  // W-229 (W7): only the holdings outside the two week buckets, one by one (the week buckets are the table above's rows)
  const hRows: TableRow[] = [];
  const outside = x.placements.filter((p) => !WEEK_BUCKETS.has(p.bucket));
  for (const b of BUCKETS) {
    if (WEEK_BUCKETS.has(b)) continue;
    for (const p of outside.filter((q) => q.bucket === b)) hRows.push({ cells: { holding: txt(fundName(p.name)), bucket: txt(BUCKET_LABEL[b]), value: cr(p.cr), portfolio: shareOf(p.cr, book), ends: p.endsOn === null ? gapC(b === 'not-placed' ? 'terms not on file' : 'no end date for this bucket') : txt(endText(p.endsOn)), rule: txt(p.rule.replace(/\b(\d{4}-\d{2}-\d{2})\b/g, (d) => date(d))) } });
  }
  const outCr = outside.reduce((t, p) => t + p.cr, 0);
  hRows.push({ kind: 'total', cells: { holding: txt('All holdings outside the week buckets'), value: cr(outCr), portfolio: shareOf(outCr, book) } });
  const holdings: EvidenceTable = { id: 'liquidity.holdings', title: 'The holdings outside the week buckets, one by one, with the rule that placed each', columns: [
    { key: 'holding', header: 'Holding', unit: 'name', base: 'the holdings of positive value' },
    { key: 'bucket', header: 'Bucket', unit: 'label', base: 'the rule of the bucket' },
    { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value' },
    { key: 'portfolio', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'ends', header: 'Lock or term ends', unit: 'date or year', base: 'the purchase date or the name' },
    { key: 'rule', header: 'Rule', unit: 'text', base: 'the holding\'s product, category, name and purchase date' },
  ], rows: hRows };

  const tables = outside.length > 0 ? [buckets, holdings] : [buckets];
  if (reconcile) {
    // W-229 (W7): a holding not placed is in no class, so it is counted apart from those placed in the other class
    const sum = (ds: LiquidityReconcile['differs']): number => ds.reduce((t, d) => t + d.cr, 0);
    const isOther = (d: LiquidityReconcile['differs'][number]): boolean => BUCKET_CLASS[d.bucket] !== null;
    const rRows: TableRow[] = reconcile.lines.map((l) => {
      const ds = reconcile.differs.filter((d) => d.section === l.label);
      return { cells: { line: txt(l.label), section: cr(l.sectionCr), mine: cr(l.mineCr), other: cr(sum(ds.filter(isOther))), notPlaced: cr(sum(ds.filter((d) => !isOther(d)))),
        note: txt(ds.length === 0 ? 'every holding in a bucket of the same class' : ds.map((d) => `${fundName(d.name)}: ${BUCKET_LABEL[d.bucket]}`).join('; ')) } };
    });
    const s = reconcile.lines.reduce((t, l) => t + l.sectionCr, 0); const m = reconcile.lines.reduce((t, l) => t + l.mineCr, 0);
    rRows.push({ kind: 'total', cells: { line: txt('The liquidity section'), section: cr(s), mine: cr(m), other: cr(sum(reconcile.differs.filter(isOther))), notPlaced: cr(sum(reconcile.differs.filter((d) => !isOther(d)))) } });
    tables.push({ id: 'liquidity.section', title: 'The buckets set beside the liquidity section\'s two classes', columns: [
      { key: 'line', header: 'Section line', unit: 'label', base: 'the liquidity section' },
      { key: 'section', header: 'Section\'s value', unit: 'Rs Cr', base: 'the liquidity section' },
      { key: 'mine', header: 'The same holdings in the buckets', unit: 'Rs Cr', base: 'market value' },
      { key: 'other', header: 'Of which placed in the other class', unit: 'Rs Cr', base: 'market value' },
      { key: 'notPlaced', header: 'Of which not placed', unit: 'Rs Cr', base: 'market value' },
      { key: 'note', header: 'Holdings read otherwise here', unit: 'text', base: 'the rule that placed each' },
    ], rows: rRows });
  }
  const chart: ChartData = { id: 'liquidity.buckets', title: 'The portfolio by how soon it can become cash', kind: 'bar', x: { label: 'Bucket', unit: 'label' }, y: { label: 'Value', unit: 'Rs Cr' },
    series: [{ name: 'Value', points: x.buckets.map((b) => ({ label: BUCKET_LABEL[b.bucket], y: b.cr })) }], leftOut: x.noValue.length > 0 ? `${x.noValue.length} holding${x.noValue.length === 1 ? '' : 's'} with no positive value` : null };
  return { tables: tables.map(withReasonCodes), charts: x.buckets.length > 0 ? [chart] : [], display: [{ kind: 'chart', id: chart.id }] };
}

const WEEK_BUCKETS: ReadonlySet<LiquidityBucket> = new Set(['week', 'market']);

/** An end as printed: an ISO day as a date, a year as it is. */
export const endText = (e: string): string => (/^\d{4}$/.test(e) ? e : date(e));

// ------------------------------------------------------------------------------------------------- page 15, methodology

/** The source names a page may print (a register id or a reference table as a reader knows it). A source not listed here is
 * printed by its kind, never by an id. */
export const SOURCE_NAMES: Readonly<Record<string, string>> = Object.freeze({
  BENCH_RET: 'Index returns table', DEBT_ANALYTICS: 'Debt analytics (fund holdings)', EQUITY_ANALYTICS: 'Equity analytics (fund holdings)',
  HYBRID_ANALYTICS: 'Hybrid analytics (fund holdings)', FUND_MGR: 'Fund-manager data', IPS_ROWS: 'IPS profile table', IRR: 'IRR file (cash flows)',
  MF_ER_TABLE: 'Expense Ratio file', MF_PERF: 'Fund returns table, Regular plans', MF_PERF_DIRECT: 'Fund returns table, Direct plans', MF_RISK: 'MF Analysis risk records',
  STOCK_INFO: 'Stock reference list', STOCK_RET: 'Share returns table', TAX_RULES: 'Tax rules', 'tax-rules': 'Tax rules', SIF_PERF: 'SIF returns table', SIF_PERF_DIRECT: 'SIF returns table, Direct plans',
  PMS_PERF: 'PMS returns table', AIF_PERF: 'AIF returns table', MF_CAT_BM: 'Category benchmarks', MF_BENCHMARKS: 'Fund benchmarks', PA_BENCH: 'Benchmarks of the asset classes',
  VINTAGE: 'Fund launch dates', PRODUCT_CLASS_RULES: 'Product class rules', MARKET_UPDATE: 'Market update', FUND_MGR_META: 'Fund-manager data', TEST: 'Test data',
});

/** The printable name of a source record: the base file and the IRR file by their role (never their hash), a method of the
 * dashboard as one row, the analyst's pack unnamed. */
export function sourceName(s: SourceRecord): string {
  if (!s.onScreen) return 'An analyst\'s data pack (not named on screen)';
  if (s.source.startsWith('method: ')) return 'The dashboard\'s own sections (copied or derived from the files above)';
  if (SOURCE_NAMES[s.source]) return SOURCE_NAMES[s.source]!;
  if (/^[0-9a-f]{16,}$/i.test(s.source)) {
    if (s.facts.includes('holdings.valueCr')) return 'Base file (holdings report)';
    if (s.facts.some((f) => /returns\.(?:xirr|bmXirr)/.test(f))) return 'IRR file (cash flows)';
    return 'An uploaded file';
  }
  return 'Another reference table';
}

/** What a source is used for, in words, from the facts it gives (paths without ids). */
const USES: ReadonlyArray<[RegExp, string]> = [
  [/^holdings\.valueCr|^funds\.valueCr|^totalValueCr/, 'holding values'], [/^holdings\.(?:product|plan)|^funds\.product/, 'product and plan'],
  [/returns\.(?:xirr|bmXirr|investedCr|benchmarkName)|sleeveReturns/, 'the client\'s own returns'], [/purchaseDate|holdingDays/, 'purchase dates'],
  [/^funds\.perf|indexReturns|stage2\.duration/, 'fund and index returns'], [/ter\.|stage2\.cost|detail\.ips/, 'expense ratios and the IPS table'],
  [/sleeves/, 'the equity and debt split of each fund'], [/equity|marketCap|sectors|companies|company|equityPositions|notLookedThrough/, 'the equity look-through'], [/debt|issuers|ratings/, 'the debt look-through'],
  [/stage2\.risk/, 'risk records'], [/managers/, 'fund managers'], [/stage2\.tax/, 'tax'], [/fundHouses/, 'fund houses'], [/profile/, 'the IPS profile'],
];
export function usesOf(facts: readonly string[]): string {
  const out: string[] = [];
  for (const f of facts) { const u = USES.find(([re]) => re.test(f))?.[1] ?? 'other figures'; if (!out.includes(u)) out.push(u); }
  return out.join('; ');
}

/** The sources as printed: one row per printed name, its dates joined. */
export function printedSources(m: MethodologyRecord): Array<{ name: string; asOfs: string[]; uses: string }> {
  const by = new Map<string, { asOfs: Set<string>; facts: Set<string> }>();
  for (const s of m.sources) {
    const n = sourceName(s);
    let r = by.get(n);
    if (!r) by.set(n, (r = { asOfs: new Set(), facts: new Set() }));
    for (const a of s.asOfs) r.asOfs.add(a);
    for (const f of s.facts) r.facts.add(f);
  }
  const own = (n: string): number => (n.startsWith('The dashboard') ? 2 : n.startsWith('An analyst') ? 1 : 0);
  return [...by.entries()].map(([name, r]) => ({ name, asOfs: [...r.asOfs].sort(), uses: usesOf([...r.facts]) }))
    .sort((a, b) => own(a.name) - own(b.name) || byText(a.name, b.name));
}

/** The analyses a gap reaches, in words, by the letter of the tests' ids (never the id itself). */
const AREA: Readonly<Record<string, string>> = {
  A: 'duplication across funds', B: 'concentration', C: 'direct and managed equity', D: 'fund returns and quality', E: 'allocation and liquidity',
  F: 'debt', G: 'PMS and AIF', H: 'cost', I: 'rate sensitivity', X: 'cross-checks and tax',
};
export const areasOf = (tests: readonly CioTestId[]): string => [...new Set(tests.map((t) => AREA[/^CIO-([A-Z])/.exec(t)?.[1] ?? ''] ?? 'other analyses'))].join('; ');
/** W-229 (W6): the input a test's coverage is a share of, by the letter of its id: a coverage reason is worded as that input,
 * never printed as an input of its own. */
const AREA_INPUT: Readonly<Record<string, string>> = {
  A: 'the company lists of the funds', B: 'the company lists of the funds', C: 'the returns of the shares and funds compared', D: 'the fund returns against their benchmarks',
  E: 'the equity and debt split of the funds', F: 'the issuer lists of the debt held', G: 'the figures of the PMS and AIF lines', H: 'the expense ratios of the funds',
  I: 'the durations of the debt funds', X: 'the purchase dates and invested values',
};

/** The page's words for the gap labels that would name a rank (the house never prints the word on a page). */
const PAGE_INPUT: Readonly<Record<string, string>> = { 'unscored-not-weak': 'enough history to read the fund against its category', 'rank-date': 'the date of the category comparison' };
/** W-229 (W6): the reasons of a fact a test could not be evaluated without, as an input in plain words (the tests' own
 * reasons name the program's parts). A reason not listed keeps its words, with any stage number and program word taken out. */
const PLAIN_REASON: Readonly<Record<string, string>> = {
  'the adapter gives no stage-2 facts': 'the fund return, debt, cost and tax figures of the later analyses',
  'the facts carry no stage-2 debt quality': 'the rating mix of the debt',
  'the adapter gives no IPS rows': 'the IPS profile table', 'no IPS profile chosen': 'the client\'s IPS profile',
  'no fund houses': 'the fund house of each fund', 'no returns': 'the fund returns', 'no equity look-through': 'the equity look-through',
  'the facts carry no look-through detail': 'the look-through of the funds', 'the facts carry no returns detail': 'the own returns of each holding',
  'no active equity fund has a rank in category or a return comparable with its benchmark': 'a reading of each active equity fund against its category or its benchmark',
  'no equity fund has a company list (no company list)': 'no equity fund has a company list',
  // W-238 (F9): no internal term or data id on a page
  'no hybrid line has a sleeve split': 'the equity and debt split of the hybrid funds',
  'the page carries no risk ratios (MF_RISK)': 'the risk ratios of the funds (MF Analysis risk records)',
};
const ISO_DAY = /\b(\d{4}-\d{2}-\d{2})\b/g;
/** Plain words for a reason: listed, else with an ISO day printed as a date and the program's words taken out. */
export function plainReason(s: string): string {
  const p = PLAIN_REASON[s];
  if (p) return p;
  return s.replace(ISO_DAY, (d) => date(d)).replace(/^the (?:adapter gives|facts carry) no /, 'the ').replace(/\bstage-\d+\s+/g, '');
}
export function gapText(g: GapRecord): string {
  if (g.code === 'missing') return plainReason(g.reason ?? g.input);
  if (g.code !== 'data-limited') return PAGE_INPUT[g.code] ?? g.input;
  return classWhyText(g.input, g.tests);
}
const IMPLAUSIBLE: Readonly<Record<string, string>> = {
  'sleeve-above-yield': 'the returns on file above what the debt\'s yields allow',
  'debt-above-yield': 'a debt holding\'s return on file above its yield',
  'benchmark-mismatch': 'returns read against a benchmark of another asset class',
  'short-period': 'a return on file over less than a year',
};
/** A class reason in words: a coverage reason names the input its test reads (W-229, W6), an implausible return what would
 * settle it, a stale input its date. */
export function classWhyText(w: string, tests: readonly string[] = []): string {
  const cov = /^coverage ([\d.]+) is under ([\d.]+)$/.exec(w);
  if (cov) {
    const what = AREA_INPUT[/^CIO-([A-Z])/.exec(tests[0] ?? '')?.[1] ?? ''] ?? 'the figures the analysis reads';
    return `${what} for the rest of the value concerned, on file for ${share(Number(cov[1]))} of it`;
  }
  const imp = /^implausible: ([\w-]+); would be settled by (.+)$/.exec(w);
  // W-229 (W6): the input is what would settle it, the implausible figure what it settles
  if (imp) return `${imp[2]}, to check ${IMPLAUSIBLE[imp[1]!] ?? 'a return figure that fails a plausibility check'}`;
  return plainReason(w.replace(/^proxy: /, '').replace(/^a core input is not on file: /, ''));
}

/** A gap as page 15 prints it (W-229, W6): one row an input. A class reason or a missing fact that names the same input as a
 * gap code of the same test (the caveat and the class reason of one input; a coverage reason; page 12's terms) is that
 * code's row; the gaps true of every portfolio (no file of the dashboard carries exit-load terms) are one line, last. */
export type PrintedGap = { text: string; subjects: number; rupeesUnreadCr: number | null; tests: CioTestId[]; universal: boolean; from: GapRecord[] };
/** The gap codes no file of the dashboard carries for any portfolio: true of every book, so they are no finding's limit. */
export const UNIVERSAL_GAPS: ReadonlySet<string> = new Set(['exit-load-not-on-file', 'pms-exit-load-not-on-file']);
/** A missing fact that is the input of a gap code (CIO-E3 is not evaluated for the terms page 12 does not place). */
const MISSING_AS: Readonly<Record<string, string>> = { 'liquidity terms': 'liquidity-not-placed' };
const bookLevel = (s: string): boolean => s === 'book' || s.startsWith('book:');

export function printedGaps(m: MethodologyRecord): PrintedGap[] {
  type Row = { text: string; subj: Set<string>; cr: number | null; tests: Set<CioTestId>; from: GapRecord[]; at: number; code: string | null };
  const rows: Row[] = [];
  const uni: GapRecord[] = [];
  const mk = (g: GapRecord, at: number, code: string | null): Row => ({ text: gapText(g), subj: new Set(g.subjects), cr: g.rupeesUnreadCr, tests: new Set(g.tests), from: [g], at, code });
  m.gaps.forEach((g, i) => {
    if (UNIVERSAL_GAPS.has(g.code)) uni.push(g);
    else if (g.code !== 'missing' && g.code !== 'data-limited') rows.push(mk(g, i, g.code));
  });
  const coded = [...rows];
  const sameSet = (a: readonly string[], b: Set<string>): boolean => a.length === b.size && a.every((x) => b.has(x));
  const into = (r: Row, g: GapRecord): void => { r.from.push(g); for (const t of g.tests) r.tests.add(t); for (const s of g.subjects) if (!bookLevel(s)) r.subj.add(s); };
  m.gaps.forEach((g, i) => {
    if (g.code === 'missing') {
      const code = MISSING_AS[g.input];
      const r = code ? coded.find((x) => x.code === code) : undefined;
      if (r) { into(r, g); return; }
      const text = gapText(g);
      const same = rows.find((x) => x.code === null && x.text === text);
      if (same) { into(same, g); return; }
      rows.push(mk(g, i, null));
      return;
    }
    if (g.code !== 'data-limited') return;
    const cov = /^coverage /.test(g.input);
    // the same input: a code of the same test on the same subjects; a coverage reason adds no rupees of its own (its
    // subjects are the whole portfolio) or lies inside the code's subjects
    const r = coded.find((x) => g.tests.some((t) => x.tests.has(t)) && (cov ? g.rupeesUnreadCr === null || g.subjects.every((s) => x.subj.has(s)) : sameSet(g.subjects, x.subj) && g.tests.every((t) => x.tests.has(t))));
    if (r) into(r, g); else rows.push(mk(g, i, null));
  });
  rows.sort((a, b) => (b.cr ?? -1) - (a.cr ?? -1) || a.at - b.at);
  const out: PrintedGap[] = rows.map((r) => ({ text: r.text, subjects: r.subj.size, rupeesUnreadCr: r.cr, tests: [...r.tests].sort(), universal: false, from: r.from }));
  if (uni.length > 0) {
    const subj = new Set(uni.flatMap((g) => g.subjects));
    const disjoint = subj.size === uni.reduce((t, g) => t + g.subjects.length, 0);
    const whose = uni.length === 2 ? 'the funds and PMS' : uni[0]!.code === 'pms-exit-load-not-on-file' ? 'the PMS' : 'the funds';
    if (disjoint) {
      const crs = uni.map((g) => g.rupeesUnreadCr).filter((x): x is number => x !== null);
      out.push({ text: `the exit-load terms of ${whose}, which no file of the dashboard carries for any portfolio`, subjects: subj.size, rupeesUnreadCr: crs.length > 0 ? crs.reduce((t, x) => t + x, 0) : null, tests: [...new Set(uni.flatMap((g) => g.tests))].sort(), universal: true, from: uni });
    } else for (const g of uni) out.push({ text: `${gapText(g)}, which no file of the dashboard carries for any portfolio`, subjects: g.subjects.length, rupeesUnreadCr: g.rupeesUnreadCr, tests: g.tests, universal: true, from: [g] });
  }
  return out;
}

export function methodologyEvidence(m: MethodologyRecord, bookCr: number | null): PageEvidence & { display: Stage3Display[] } {
  const why = (c: { why: string | null }, d: string): Cell => gapC(c.why ? plainReason(c.why) : d);
  const covRows: TableRow[] = m.coverage.map((c) => ({ cells: {
    analysis: txt(c.analysis), base: txt(c.base),
    baseCr: c.baseCr === null ? why(c, 'not computed') : cr(c.baseCr), covered: c.coveredCr === null ? why(c, 'not computed') : cr(c.coveredCr),
    share: c.share === null ? why(c, 'no base') : frac(c.share), notCovered: c.notCoveredCr === null ? why(c, 'not computed') : cr(c.notCoveredCr),
  } }));
  const coverage: EvidenceTable = { id: 'methodology.coverage', title: 'What each analysis could read, in rupees of its own base', columns: [
    { key: 'analysis', header: 'Analysis', unit: 'text', base: 'the dashboard\'s tests' },
    { key: 'base', header: 'Read on', unit: 'text', base: 'the money the analysis applies to' },
    { key: 'baseCr', header: 'Base', unit: 'Rs Cr', base: 'market value' },
    { key: 'covered', header: 'Read', unit: 'Rs Cr', base: 'market value' },
    { key: 'share', header: 'Coverage', unit: '%', base: 'the analysis\'s own base' },
    { key: 'notCovered', header: 'Not read', unit: 'Rs Cr', base: 'market value' },
  ], rows: covRows };

  const noSubject = 'no holding or fund among its subjects: the whole portfolio or a company';
  const gRows: TableRow[] = printedGaps(m).map((g) => ({ cells: {
    input: txt(g.text), lines: num(g.subjects, String(g.subjects)),
    value: g.rupeesUnreadCr === null ? gapC(noSubject) : cr(g.rupeesUnreadCr),
    portfolio: g.rupeesUnreadCr === null ? gapC(noSubject) : shareOf(g.rupeesUnreadCr, bookCr),
    areas: txt(areasOf(g.tests)),
  } }));
  const gaps: EvidenceTable = { id: 'methodology.gaps', title: 'Inputs not on file, heaviest first, those true of every portfolio last; the gaps overlap, so their values are not added', columns: [
    { key: 'input', header: 'Input not on file', unit: 'text', base: 'the findings and the pages' },
    { key: 'lines', header: 'Holdings or lines', unit: 'count', base: 'the subjects it concerns' },
    { key: 'value', header: 'Value it leaves unread', unit: 'Rs Cr', base: 'market value, each holding once' },
    { key: 'portfolio', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'areas', header: 'Analyses it reaches', unit: 'text', base: 'the tests that named it' },
  ], rows: gRows };

  const sRows: TableRow[] = printedSources(m).map((s) => ({ cells: {
    source: txt(s.name), asOf: s.asOfs.length === 0 ? gapC('no date on file') : txt(s.asOfs.map(date).join(', ')), uses: txt(s.uses),
  } }));
  const sources: EvidenceTable = { id: 'methodology.sources', title: `The sources, with the holdings valued as on ${date(m.valuationDate)}`, columns: [
    { key: 'source', header: 'Source', unit: 'name', base: 'the provenance every figure carries' },
    { key: 'asOf', header: 'As of', unit: 'date', base: 'the dates its figures carry' },
    { key: 'uses', header: 'Used for', unit: 'text', base: 'the figures it gives' },
  ], rows: sRows };
  return { tables: [coverage, gaps, sources].map(withReasonCodes), charts: [], display: [{ kind: 'table', id: coverage.id }] };
}

// ------------------------------------------------------------------------------------------------- page 14, discussion points

/** W-229 (W2, W5): the cell "beyond the profile's limit" holds only an amount held beyond a limit; a yearly cost, or a finding
 * whose floor is the test's own, leaves it empty with its reason. */
export function beyondCell(p: DiscussionPoint): Cell {
  if (p.size.perYear) return gapC('a cost a year, not an amount held: its size is in rupees a year');
  // W-247 (KI-539): an amount beyond a limit never prints as nil (format.ts crAcross)
  if (p.atStake.beyondLimitCr !== null) return num(p.atStake.beyondLimitCr, crAcross(p.atStake.beyondLimitCr));
  // W-238 (F9): plain words: the threshold is the page's own, never a "floor" or a "test"
  if (p.findings[0]?.testId === ('CIO-B7' as CioTestId) && p.subject.key.startsWith('company:')) return gapC(`a company is raised from ${share(STAGE3_DEFAULTS.b7CompanyMinShare)} of the portfolio, a threshold of this page and no limit of the profile`);
  return gapC('no limit of the profile is breached');
}

/** W-236: the subjects of a point on several of them (fund houses above the cap), each with its own money and its own Crore
 * beyond the limit; the point's row is theirs together. W-238 (F3): with each one's share of the base the point rests on. */
export type PointPart = { label: string; cr: number; beyondCr: number; share?: { n: number; text: string } };
/** W-238 (F3): the base a point rests on when it is not the portfolio (the mutual fund money of a point on fund houses, in
 * rupees), with the point's share of it. */
export type PointBase = { label: string; share: { n: number; text: string } | null };
/** W-238 (F1): the note a points table carries when the rounded amounts of a point's lines do not add to its row's printed
 * amount: the row keeps the exact figure, never the sum of the printed lines. */
export const ROUNDING_NOTE = 'house amounts are rounded; the total is exact';
/** W-238 (F10): the reason a point the list does not number has no number (no question fits its figures yet). */
export const UNNUMBERED = 'no question fits its figures yet, so it has no number in the list';

export type PointsTableOf = {
  /** The subjects of a point on several, one line each under its row. */
  partsOf?: (p: DiscussionPoint) => readonly PointPart[];
  /** W-238 (F10): the point's number in the list (the table's rows are numbered as the list is), null for a point the list does
   * not print; by default its rank. */
  numberOf?: (p: DiscussionPoint) => number | null;
  /** W-238 (F3): the base of a point that is not the portfolio. */
  baseOf?: (p: DiscussionPoint) => PointBase | null;
};

/** Two amounts as printed in Crore (two decimals), in hundredths. */
const hundredths = (x: number): number => Math.round(roundTo(x, 2) * 100);

export function pointsEvidence(points: readonly DiscussionPoint[], labelOf: (p: DiscussionPoint) => string, of: PointsTableOf = {}): PageEvidence & { display: Stage3Display[] } {
  const partsOf = of.partsOf ?? (() => []); const numberOf = of.numberOf ?? ((p: DiscussionPoint) => p.rank); const baseOf = of.baseOf ?? (() => null);
  let rounded = false;
  const costShare = 'a cost spans the portfolio: no share of it is at stake';
  const rows: TableRow[] = points.flatMap((p): TableRow[] => {
    const tier = txt(p.tier === 'confirmed' ? (p.evidenceClass === 'moderate' ? 'on the figures, with a limit noted' : 'on the figures') : 'to be confirmed first');
    const k = numberOf(p);
    const nCell = k === null ? gapC(UNNUMBERED) : num(k, String(k));
    const pb = baseOf(p);
    const portfolio = p.atStake.shareOfPortfolio === null ? gapC(costShare) : frac(p.atStake.shareOfPortfolio);
    const row: TableRow = { cells: {
      n: nCell, subject: txt(labelOf(p)),
      size: p.size.cr === null ? gapC('no figure prices it') : p.size.perYear ? num(p.size.cr, `${money(p.size.cr, 'rupees')} a year`) : cr(p.size.cr),
      measure: txt(p.size.measure), base: pb ? txt(pb.label) : p.size.base === null ? gapC('no figure prices it') : txt(p.size.base),
      // W-238 (F3): the share of the base named beside it: the portfolio's, or the mutual fund money's for a point on fund houses
      share: pb ? (pb.share ? frac(pb.share.n, pb.share.text) : gapC('no share of the base is given')) : p.size.base === null ? gapC('no figure prices it') : portfolio,
      portfolio, beyond: beyondCell(p), tier,
    } };
    // W-236: under the point's row (the subjects together), one line a subject with its own figures
    const parts = p.size.perYear ? [] : partsOf(p);
    // W-238 (F1): the row keeps its exact figure; when the printed lines do not add to it, the table says they are rounded
    if (parts.length > 0) for (const [key, part] of [['size', (x: PointPart) => x.cr], ['beyond', (x: PointPart) => x.beyondCr]] as const) {
      const c = row.cells[key];
      if (c && 'n' in c && parts.reduce((t, x) => t + hundredths(part(x)), 0) !== hundredths(c.n)) rounded = true;
    }
    return [row, ...parts.map((x): TableRow => ({ kind: 'line', cells: {
      n: nCell, subject: txt(x.label), size: cr(x.cr), measure: txt(p.size.measure), base: txt(pb ? pb.label : 'the portfolio'),
      share: x.share ? frac(x.share.n, x.share.text) : shareOf(x.cr, p.atStake.bookCr), portfolio: shareOf(x.cr, p.atStake.bookCr), beyond: num(x.beyondCr, crAcross(x.beyondCr)), tier,
    } }))];
  });
  const title = `The points for the meeting with the figure that sizes each; they overlap, so they are not added${rounded ? `; ${ROUNDING_NOTE}` : ''}`;
  return { tables: rows.length > 0 ? [withReasonCodes({ id: 'points.list', title, columns: [
    { key: 'n', header: 'Point', unit: 'order', base: 'the point\'s number in the list' },
    { key: 'subject', header: 'Subject', unit: 'name', base: 'the findings behind it' },
    { key: 'size', header: 'Size', unit: 'Rs Cr, or Rs a year', base: 'the measure named beside it' },
    { key: 'measure', header: 'Measure', unit: 'text', base: 'one measure per point' },
    { key: 'base', header: 'Base', unit: 'text', base: 'the measure\'s base, in rupees where it is not the portfolio' },
    { key: 'share', header: 'Share of the base', unit: '%', base: 'the base named beside it' },
    { key: 'portfolio', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'beyond', header: 'Beyond the profile\'s limit', unit: 'Rs Cr', base: 'the IPS profile' },
    { key: 'tier', header: 'Standing', unit: 'text', base: 'the evidence class' },
  ], rows })] : [], charts: [], display: [{ kind: 'list' }] };
}
