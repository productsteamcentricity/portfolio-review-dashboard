// The evidence of the four stage-2 pages as data (W-208 round 4, D257; the owner's section 12: "the supporting pages should
// carry the calculations and detailed evidence"): typed tables the screen and the slide will draw, and the data of each
// page's chart. No rendering. Every column has a plain header, a unit and a named base; every cell is a number (with the
// text format.ts prints for it) or a named gap; the totals are the figures the dashboard's own sections show (the cost total
// is the IPS "Portfolio Cost" row, the fund values are the holdings', the rating shares are the debt analytics').
// Nothing here is a new measure: values are read from the facts (stage 1's and stage 2's); a share of the portfolio is a
// value over the scope's total, a difference of returns is printed in basis points, an annual fee is a value times its
// ratio, as the cost section computes it.

import type { PortfolioFacts, FundFact } from './facts.ts';
import { READING_LABEL, TAG_LABEL } from './language/bank/quality.ts';
import { bps, crBeside, date, fundName, money, ratio, share, sharePct, sharePctBeside } from './language/format.ts';
import { years2 } from './language/bank/stage2-common.ts';
import { readingsOf } from './readings.ts';
import { byValueThenKey, fundCr, isEquityFund, val } from './shared.ts';
import { aboveIpsMax, ipsRowOf, SOVEREIGN } from './exposure.ts';
import { datableBondsOf, maturityYearOf } from './tests/cio-f3.ts';
import { STAGE2_DEFAULTS } from './defaults.ts';
import { d6Reads, d6Rows, nameWords, type D6Gap, type D6Row } from './tests/cio-d6.ts';
import { daysBetween } from '../observations/framework.ts';
import { namesNoCompany } from '../engine/lookthrough/company.ts';
import { isTrackerFundOfFunds } from '../engine/returns/own-index.ts';
import { COMMODITY_WORDS } from '../engine/classify/commodity.ts';
import { nonMfRule, parseProductClassRules } from '../engine/match/product-class.ts';
import rawProductClassRules from '../../../data/refdata/PRODUCT_CLASS_RULES.json' with { type: 'json' };

/** A cell: a number with its printed text, a named gap, or a text. W-208 round 5 (D257 follow-up): a gap carries a short
 * `code` the screen prints in the cell; the reason itself (`gap`, unchanged) is listed once under the table, in the table's
 * `reasons`. */
/** W-240 (V-207 F8): a number cell made from a fraction (0 to 1) printed as a share carries `of: 'fraction'`, so a reader of
 * the model (the workbook) takes its unit from the model, never from its printed text. */
export type Cell = { n: number; text: string; of?: 'fraction' } | { gap: string; code?: string } | { t: string };
export type Column = { key: string; header: string; unit: string; base: string };
export type TableRow = { cells: Record<string, Cell>; kind?: 'total' | 'line' };
export type EvidenceTable = {
  id: string; title: string; columns: Column[]; rows: TableRow[];
  /** W-208 round 5: the reasons of the table's gap cells, each once, by the code its cells print (first seen first). */
  reasons?: Array<{ code: string; text: string }>;
};

/** W-208 round 5: gives each distinct gap reason of a table a short code ("a", "b", ...), in the order first seen (row by
 * row, column by column), puts it on its cells and lists the reasons once. */
export function withReasonCodes(t: EvidenceTable): EvidenceTable {
  const codes = new Map<string, string>();
  const codeOf = (why: string): string => {
    let c = codes.get(why);
    if (!c) { const i = codes.size; c = i < 26 ? String.fromCharCode(97 + i) : `z${i - 25}`; codes.set(why, c); }
    return c;
  };
  const rows = t.rows.map((r) => ({ ...r, cells: Object.fromEntries(t.columns.flatMap((col) => {
    const c = r.cells[col.key];
    if (!c) return [];
    return [[col.key, 'gap' in c ? { gap: c.gap, code: codeOf(c.gap) } : c]];
  })) as Record<string, Cell> }));
  return { ...t, rows, reasons: [...codes.entries()].map(([text, code]) => ({ code, text })) };
}
export type ChartPoint = { label: string; x?: number; y: number };
export type ChartData = {
  id: string; title: string; kind: 'scatter' | 'bar' | 'ladder';
  x: { label: string; unit: string }; y: { label: string; unit: string };
  /** W-217: a second value axis, for a series in another unit (the series names it by `axis: 'y2'`). */
  y2?: { label: string; unit: string };
  series: Array<{ name: string; points: ChartPoint[]; axis?: 'y' | 'y2' }>;
  /** What the chart leaves out, in words (funds without a figure). */
  leftOut: string | null;
};
export type PageEvidence = { tables: EvidenceTable[]; charts: ChartData[] };

const num = (n: number, text: string): Cell => ({ n, text });
const frac = (f: number, text = share(f)): Cell => ({ n: f, text, of: 'fraction' });
const gapC = (why: string): Cell => ({ gap: why });
const txt = (t: string): Cell => ({ t });
const bookOf = (f: PortfolioFacts): number | null => (f.totalValueCr.kind === 'value' && f.totalValueCr.v > 0 ? f.totalValueCr.v : null);
const shareCell = (cr: number, book: number | null): Cell => (book ? frac(cr / book) : gapC('no portfolio total'));

// ------------------------------------------------------------------------------------------------- fund quality and risk

export function qualityEvidence(f: PortfolioFacts): PageEvidence {
  const book = bookOf(f);
  const eq = f.funds.filter(isEquityFund).sort(byValueThenKey);
  const readings = new Map((book ? readingsOf(f, book) : []).map((r) => [r.fund, r]));
  const risk = f.stage2?.risk;
  const riskAsOf = risk?.kind === 'value' ? risk.v.asOf : null;
  const columns: Column[] = [
    { key: 'fund', header: 'Fund', unit: 'name', base: 'the equity funds of the portfolio' },
    { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value' },
    { key: 'share', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'category', header: 'Category', unit: 'text', base: 'as the scheme states it' },
    { key: 'reading', header: 'Reading', unit: 'label', base: 'funds of its category' },
    { key: 'g1y', header: 'Return against benchmark, one year', unit: 'basis points', base: 'the fund\'s benchmark' },
    { key: 'g3y', header: 'Return against benchmark, three years', unit: 'basis points', base: 'the fund\'s benchmark' },
    { key: 'g5y', header: 'Return against benchmark, five years', unit: 'basis points', base: 'the fund\'s benchmark' },
    { key: 'alpha', header: 'Three-year alpha against its category', unit: 'basis points', base: 'the category\'s funds on average' },
    { key: 'dc', header: 'Downside capture', unit: '%', base: 'the benchmark\'s falls' },
    { key: 'asOf', header: 'Risk record as of', unit: 'date', base: 'MF Analysis risk records' },
  ];
  const rows: TableRow[] = [];
  const points: ChartPoint[] = [];
  const out: string[] = [];
  for (const fd of eq) {
    const cr = fundCr(fd);
    const r = readings.get(fd.key);
    const cells: Record<string, Cell> = {
      fund: txt(fundName(fd.label)), value: num(cr, money(cr, 'Cr')), share: shareCell(cr, book), category: fd.category ? txt(fd.category) : gapC('not stated'),
      reading: r ? txt([READING_LABEL[r.reading], ...r.tags.map((t) => TAG_LABEL[t])].join('; ')) : gapC(book ? 'the reading has no line for this fund' : 'no portfolio total'),
    };
    const perf = fd.perf;
    for (const [k, rk, bk] of [['g1y', 'r1y', 'bm1y'], ['g3y', 'r3y', 'bm3y'], ['g5y', 'r5y', 'bm5y']] as const) {
      if (perf.kind === 'missing') { cells[k] = gapC(`${perf.reason}`); continue; }
      const a = perf.v[rk]; const b = perf.v[bk];
      // W-208 round 5: an index fund or ETF is read against its own index (the tracking table), not a category benchmark
      if (d6Reads(fd) && !(typeof a === 'number' && typeof b === 'number')) { cells[k] = gapC('an index fund or ETF: read against its own index, in the tracking table'); continue; }
      cells[k] = typeof a === 'number' && typeof b === 'number' ? num((a - b) * 100, bps((a - b) * 100)) : gapC(perf.v.bench === null ? 'no benchmark identified' : 'no figure for the period');
    }
    const rec = risk?.kind === 'value' ? risk.v.funds[fd.key] : undefined;
    if (!risk || risk.kind === 'missing') {
      const why = risk?.kind === 'missing' ? risk.reason : 'no risk records';
      cells.alpha = gapC(`${why}`); cells.dc = gapC(`${why}`); cells.asOf = gapC(`${why}`);
    } else if (!rec || rec.kind === 'missing') {
      const why = rec ? rec.reason : 'the MF Analysis section has no record for this fund';
      cells.alpha = gapC(`${why}`); cells.dc = gapC(`${why}`); cells.asOf = gapC(`${why}`);
    } else {
      const v = rec.v;
      cells.alpha = fd.passive === true ? gapC(isTrackerFundOfFunds(fd.category, fd.label) ? 'a fund of funds that holds index funds is not read on alpha' : 'an index fund is read on how it tracks its index, not on alpha') : v.alpha === null ? gapC('no three-year alpha') : v.categoryAlpha === null ? gapC('no category figure')
        : num((v.alpha - v.categoryAlpha) * 100, bps((v.alpha - v.categoryAlpha) * 100));
      cells.dc = v.downCapture === null ? gapC('no downside capture') : num(v.downCapture, sharePct(v.downCapture));
      cells.asOf = riskAsOf ? txt(date(riskAsOf)) : gapC('no date on the record');
      const r3 = perf.kind === 'value' ? perf.v.r3y : undefined;
      if (v.sd !== null && typeof r3 === 'number') points.push({ label: fundName(fd.label), x: v.sd, y: r3 });
      else out.push(fundName(fd.label));
    }
    if (!(rec && rec.kind === 'value')) out.push(fundName(fd.label));
    rows.push({ cells });
  }
  const total = eq.reduce((t, x) => t + fundCr(x), 0);
  if (eq.length > 0) rows.push({ kind: 'total', cells: { fund: txt('All equity funds'), value: num(total, money(total, 'Cr')), share: shareCell(total, book) } });
  const tracking = trackingTable(f);
  return {
    tables: [...(eq.length > 0 ? [{ id: 'quality.funds', title: 'Equity funds: value, reading, returns against benchmark and the three-year risk record', columns, rows }] : []), ...(tracking ? [tracking] : [])].map(withReasonCodes),
    charts: points.length > 0 ? [{
      id: 'quality.riskReturn', title: 'Risk against return, equity funds', kind: 'scatter',
      x: { label: 'Three-year standard deviation', unit: '%' }, y: { label: 'Three-year return', unit: '% a year' },
      series: [{ name: 'Equity funds', points }], leftOut: out.length > 0 ? `${out.length} fund${out.length === 1 ? '' : 's'} without both figures` : null,
    }] : [],
  };
}

/** W-208 round 5: the reasons a period of an index fund is not read against its index, in words. */
export const D6_GAP_TEXT: Readonly<Record<D6Gap, string>> = {
  'index-not-identified': 'index not identified from the scheme name',
  'index-ambiguous': 'the name fits more than one index of the table',
  'index-factor-not-in-table': 'the scheme names a factor or strategy its matched index lacks: its own index is not in the table',
  'index-return-not-on-file': 'index return not on file',
  'index-price-only': 'the table does not mark the index as a total return index',
  'fund-return-not-on-file': 'fund return not on file for the period (a fund younger than the period has none)',
  'dates-differ': 'the fund\'s and the index\'s returns are of different dates',
  'no-expense-ratio': 'own expense ratio not on file',
};

/** W-208 round 5 (CIO-D6): every index fund and ETF against its own index, the tracking difference of each period set
 * against the fund's own expense ratio. Null when the scope holds none or the facts carry no index returns table. */
export function trackingTable(f: PortfolioFacts): EvidenceTable | null {
  const rows = d6Rows(f);
  if (!rows || rows.length === 0) return null;
  const book = bookOf(f);
  const d = STAGE2_DEFAULTS;
  const out: TableRow[] = rows.map((r) => {
    const fd = f.funds.find((x) => x.key === r.fund)!;
    const tdCell = (t: '1Y' | '3Y'): Cell => { const x = r.td[t]; return 'bp' in x ? num(x.bp, bps(x.bp)) : gapC(D6_GAP_TEXT[x.why]); };
    return { cells: {
      fund: txt(fundName(fd.label)), value: num(r.valueCr, money(r.valueCr, 'Cr')), share: shareCell(r.valueCr, book), kind: txt(r.etf ? 'ETF, read on its NAV' : 'index fund'),
      index: r.index ? txt(r.index) : gapC(D6_GAP_TEXT[(r.td['1Y'] as { why: D6Gap }).why] ?? D6_GAP_TEXT['index-not-identified']),
      factor: r.index ? txt(r.smartBeta ? 'yes: read against its own factor index' : 'no') : gapC(D6_GAP_TEXT['index-not-identified']),
      td1y: tdCell('1Y'), td3y: tdCell('3Y'), ter: r.terBp === null ? gapC(D6_GAP_TEXT['no-expense-ratio']) : num(r.terBp, bps(r.terBp)),
      trails: r.terBp === null ? gapC(D6_GAP_TEXT['no-expense-ratio']) : !('bp' in r.td['1Y']) && !('bp' in r.td['3Y']) ? gapC(D6_GAP_TEXT[(r.td['1Y'] as { why: D6Gap }).why])
        : txt(r.trails.length === 0 ? 'neither period' : r.trails.map((t) => (t === '1Y' ? 'one year' : 'three years')).join(' and ')),
      asOf: r.indexAsOf ? txt(date(r.indexAsOf)) : gapC('no date on the index returns table'),
      peers: peerStatusCell(r),
      own1y: ownCell(r, '1Y'), own3y: ownCell(r, '3Y'), peer1y: peerCell(r, '1Y'), peer3y: peerCell(r, '3Y'),
    } };
  });
  const total = rows.reduce((t, r) => t + r.valueCr, 0);
  out.push({ kind: 'total', cells: { fund: txt('All index funds and ETFs'), value: num(total, money(total, 'Cr')), share: shareCell(total, book) } });
  // W-240 (V-207 F7): the two kinds of gap have opposite signs (a return against the index is below zero when behind it, a gap
  // beyond the fee above zero when behind by more than the fee): each header names its sign; no figure changes
  return withReasonCodes({ id: 'quality.tracking', title: 'Index funds and ETFs against their own index', columns: [
    { key: 'fund', header: 'Fund', unit: 'name', base: 'the index funds and ETFs of the portfolio' },
    { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value' },
    { key: 'share', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
    { key: 'kind', header: 'Kind', unit: 'text', base: 'the scheme name and the passive word rule' },
    { key: 'index', header: 'Index followed', unit: 'name', base: 'the scheme name, read against the index returns table' },
    { key: 'factor', header: 'Factor index', unit: 'yes or no', base: 'the index name' },
    { key: 'td1y', header: 'Return against its index, one year, negative when behind', unit: 'basis points', base: 'the index\'s total return, same date' },
    { key: 'td3y', header: 'Return against its index, three years, negative when behind', unit: 'basis points a year', base: 'the index\'s total return, same date; the index the scheme\'s name gives today (the data record no change of index)' },
    { key: 'ter', header: 'Own expense ratio', unit: 'basis points a year', base: 'the plan of most of the money' },
    { key: 'trails', header: `Behind by more than its fee plus ${d.d6CostMarginBp} basis points`, unit: 'periods', base: 'its own expense ratio' },
    { key: 'asOf', header: 'Returns as of', unit: 'date', base: 'the index returns table' },
    { key: 'peers', header: 'Against the other funds of its index', unit: 'text', base: `the other funds of the same index, plan kind and date, each net of its own fee: beyond them means more than ${d.d6PeerMarginBp} basis points beyond their median gap; at least ${d.d6MinPeers} of them on each period` },
    { key: 'own1y', header: 'Gap beyond its own fee, one year, positive when behind', unit: 'basis points', base: 'the return against its index less its own expense ratio; positive: behind by more than the fee' },
    { key: 'peer1y', header: 'Other funds of its index, median gap beyond their fees, one year, positive when behind', unit: 'basis points', base: 'the same index, plan kind and date' },
    { key: 'own3y', header: 'Gap beyond its own fee, three years, positive when behind', unit: 'basis points a year', base: 'the return against its index less its own expense ratio; positive: behind by more than the fee' },
    { key: 'peer3y', header: 'Other funds of its index, median gap beyond their fees, three years, positive when behind', unit: 'basis points a year', base: 'the same index, plan kind and date' },
  ], rows: out });
}

/** W-226 (V-201 follow-up): where a fund stands against the other funds of its index, in words, with the count read on
 * each period; a fund whose own gap beyond its fee is not read on either period is not read against them (its reason). */
function peerStatusCell(r: D6Row): Cell {
  if (r.beyondFeeBp['1Y'] === null && r.beyondFeeBp['3Y'] === null) {
    // W-230 (V-207 F3): with no fee on file no gap beyond the fee is read on either period, whatever else is missing
    const why = r.terBp === null ? `${D6_GAP_TEXT['no-expense-ratio']}, so the gap beyond its fee cannot be read`
      : !('bp' in r.td['1Y']) ? D6_GAP_TEXT[r.td['1Y'].why] : !('bp' in r.td['3Y']) ? D6_GAP_TEXT[r.td['3Y'].why] : D6_GAP_TEXT['no-expense-ratio'];
    return gapC(why); // W-240: the column names what is not read, and the slide and the screen say "Not read" once
  }
  const read = `${r.peers['1Y'].n} read over one year, ${r.peers['3Y'].n} over three`;
  if (r.peerStatus === 'too-few-peers') {
    // W-230 (V-207 F2): one period read against at least d6MinPeers of them (and the fund's own gap read), the other not:
    // the standing on the period read, and the period not read named, each with its count; the state is unchanged (the
    // engine's finding needs both periods)
    const ok = (t: '1Y' | '3Y'): boolean => r.peers[t].n >= STAGE2_DEFAULTS.d6MinPeers && r.beyondFeeBp[t] !== null && r.peers[t].medianBp !== null;
    const on = ok('1Y') && !ok('3Y') ? '1Y' : ok('3Y') && !ok('1Y') ? '3Y' : null;
    if (on) {
      const off = on === '1Y' ? '3Y' : '1Y';
      const words = (t: '1Y' | '3Y'): string => (t === '1Y' ? 'one year' : 'three years');
      const beyond = r.beyondFeeBp[on]! - r.peers[on].medianBp! > STAGE2_DEFAULTS.d6PeerMarginBp;
      return txt(`${beyond ? 'beyond' : 'with'} them over ${words(on)} (${r.peers[on].n} read); ${words(off)} not read (${r.peers[off].n})`);
    }
    return txt(`too few of them to say (${read})`);
  }
  if (r.peerStatus === 'with-peers') return txt(`with them on both periods (${read})`);
  if (r.peerStatus === 'beyond-peers') return txt(`beyond them on both periods (${read})`);
  const off = (r.beyondFeeBp['1Y'] ?? 0) - (r.peers['1Y'].medianBp ?? 0) > STAGE2_DEFAULTS.d6PeerMarginBp ? 'one year' : 'three years';
  return txt(`beyond them over ${off} only (${read})`);
}
const ownCell = (r: D6Row, t: '1Y' | '3Y'): Cell => { const v = r.beyondFeeBp[t]; return v === null ? gapC(!('bp' in r.td[t]) ? D6_GAP_TEXT[r.td[t].why] : D6_GAP_TEXT['no-expense-ratio']) : num(v, bps(v)); };
const peerCell = (r: D6Row, t: '1Y' | '3Y'): Cell => { const p = r.peers[t]; return p.medianBp === null ? gapC('no other fund of its index, plan kind and date with the period and its own fee on file') : num(p.medianBp, bps(p.medianBp)); };

// ------------------------------------------------------------------------------------------------- cost efficiency

/** The fund of a cost line: the cost section names a line by the instrument name (the holding's), its fund by the holding's
 * fund key; else the fund whose label is the name. */
export function fundOfLine(f: PortfolioFacts): Map<string, FundFact> {
  const byKey = new Map(f.funds.map((x) => [x.key, x]));
  const out = new Map<string, FundFact>(f.funds.map((x) => [x.label, x]));
  for (const h of f.holdings) { const fd = h.fundKey !== null ? byKey.get(h.fundKey) : undefined; if (fd) out.set(h.name, fd); }
  return out;
}

const ASSUMED = new Set(['pms-default', 'aif-default']);

/** W-217: a column of rupee cells (the number in rupees) printed in one unit: the column's own unit, rupees a year, to
 * the rupee (a lakh figure to one decimal would print a small fee as "Rs 0.0 lakh"); a cell's words after the figure
 * (" (assumed)") are kept. */
function oneUnit(rows: TableRow[], key: string): void {
  const unit = 'rupees' as const;
  for (const r of rows) {
    const c = r.cells[key];
    if (!c || !('n' in c)) continue;
    const tail = / \(assumed\)$/.test(c.text) ? ' (assumed)' : '';
    r.cells[key] = num(c.n, `${money(c.n / 1e7, unit)}${tail}`);
  }
}

/** W-217 (V-198 finding 9): a line of the debt look-through's issuer list that is no issuer, by the rules the dashboard
 * already has: cash and repo (the look-through's own test for lines that name no company, company.ts namesNoCompany), gold
 * and silver (the commodity rule, classify/commodity.ts), REIT and InvIT units (the product-class rules' "REITs and
 * InvITs"); else null (an issuer). */
const PRODUCT_RULES = parseProductClassRules(rawProductClassRules);
/** W-222 (D263): money-market placements that are not an issuer's paper, as the debt look-through writes them, word for
 * word ("&" as "and"). The look-through carries no instrument or asset class per line, so this short pinned list of
 * money-market TERMS (never a fund house's or a company's own name) adds what the cash and repo rule does not see: call
 * money, and the clearing corporation's line (CCIL, the counterparty of tri-party repo). Measured both ways over every debt
 * look-through name of data/refdata (tests/unit/insights/stage2-r7-fixes.test.ts). */
export const MONEY_MARKET_TERMS: readonly string[] = Object.freeze(['treps', 'tri party repo', 'cblo', 'ccil', 'clearing corporation of india', 'call money',
  'reverse repo', 'repo instruments', 'net receivables', 'net payables', 'net current asset', 'net current assets', 'cash and cash equivalent', 'cash and cash equivalents']);
const MM_RUNS = MONEY_MARKET_TERMS.map((t) => nameWords(t));
const hasRun = (hay: readonly string[], run: readonly string[]): boolean => {
  for (let i = 0; i + run.length <= hay.length; i++) if (run.every((w, j) => hay[i + j] === w)) return true;
  return false;
};
export const isMoneyMarketLine = (label: string): boolean => { const w = nameWords(label); return MM_RUNS.some((r) => hasRun(w, r)); };
export function nonIssuerOf(label: string): string | null {
  if (namesNoCompany(label)) return 'cash, repo or a line that names no issuer';
  if (isMoneyMarketLine(label)) return 'a money-market placement, not an issuer\'s paper';
  if (COMMODITY_WORDS.test(label.toLowerCase())) return 'gold or silver';
  if (nonMfRule(label, PRODUCT_RULES)?.label === 'REITs and InvITs') return 'REIT or InvIT units';
  return null;
}

export function costEvidence(f: PortfolioFacts): PageEvidence {
  const c = f.stage2?.cost;
  if (!c || c.kind === 'missing') return { tables: [], charts: [] };
  const cost = c.v;
  const byLabel = fundOfLine(f);
  const holdingsOf = new Map<string, string[]>();
  for (const h of f.holdings) holdingsOf.set(h.name, [...(holdingsOf.get(h.name) ?? []), h.plan.kind === 'value' ? String(h.plan.v) : 'not stated']);
  const fof = new Set(f.stage2?.fundOfFunds ?? []);
  const columns: Column[] = [
    { key: 'line', header: 'Holding', unit: 'name', base: 'the cost section\'s lines' },
    { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value' },
    { key: 'plan', header: 'Plan held', unit: 'text', base: 'the scheme name' },
    { key: 'ratio', header: 'Expense ratio', unit: 'basis points a year', base: 'the line\'s own value' },
    { key: 'rupees', header: 'Fee a year', unit: 'Rs a year', base: 'the line\'s own value' },
    { key: 'direct', header: 'Direct plan\'s ratio', unit: 'basis points a year', base: 'the line\'s own value' },
    { key: 'diffRs', header: 'Above Direct, a year', unit: 'Rs a year', base: 'the line\'s own value' },
    { key: 'diffBp', header: 'Above Direct', unit: 'basis points a year', base: 'the line\'s own value' },
    { key: 'note', header: 'Note', unit: 'text', base: 'the Expense Ratio file and the cost section' },
  ];
  const rows: TableRow[] = [];
  const fee: ChartPoint[] = []; const feeBp: ChartPoint[] = [];
  const lines = [...cost.lines].filter((l) => l.cr > 0).sort((a, b) => b.cr - a.cr || (a.name < b.name ? -1 : 1));
  for (const l of lines) {
    const fd = byLabel.get(l.name);
    const plans = [...new Set(holdingsOf.get(l.name) ?? [])];
    const cells: Record<string, Cell> = { line: txt(fundName(l.name)), value: num(l.cr, money(l.cr, 'Cr')) };
    cells.plan = l.group === 'MF' || l.group === 'SIF' ? txt(plans.length === 1 ? (plans[0] === 'regular' ? 'Regular' : plans[0] === 'direct' ? 'Direct' : plans[0]!) : plans.length > 1 ? 'more than one' : 'not stated') : gapC('not a mutual fund');
    if (ASSUMED.has(l.source)) {
      cells.ratio = gapC(`fee not disclosed: the cost section assumes ${bps((l.er ?? 0) * 1e4)}`);
      cells.rupees = l.rupeesPerYear === null ? gapC('not priced') : num(l.rupeesPerYear, `${money(l.rupeesPerYear / 1e7)} (assumed)`);
      cells.note = txt('PMS or AIF: the cost section\'s assumption, shown apart');
    } else if (l.er === null) {
      cells.ratio = gapC('no ratio on file for the plan held'); cells.rupees = gapC('left out');
    } else {
      cells.ratio = num(l.er * 1e4, bps(l.er * 1e4));
      cells.rupees = num(l.rupeesPerYear!, money(l.rupeesPerYear! / 1e7));
      if (l.er > 0 && l.rupeesPerYear !== null) { fee.push({ label: fundName(l.name), y: l.rupeesPerYear }); feeBp.push({ label: fundName(l.name), y: l.er * 1e4 }); }
    }
    const dir = fd?.ter.direct;
    if (plans.length === 1 && plans[0] === 'regular' && l.er !== null && !ASSUMED.has(l.source)) {
      if (dir && dir.kind === 'value') {
        const d = l.er * 1e4 - dir.v;
        cells.direct = num(dir.v, bps(dir.v)); cells.diffBp = num(d, bps(d)); cells.diffRs = num((l.cr * 1e7 * d) / 1e4, money((l.cr * d) / 1e4));
      } else { cells.direct = gapC('no Direct ratio on file'); cells.diffBp = gapC('not priced'); cells.diffRs = gapC('not priced'); }
    }
    if (fd && fof.has(fd.key)) cells.note = txt('fund of funds: the fee of the schemes it holds is not on file');
    if (l.source === 'no-fee' || l.source === 'sgb') cells.note = txt('no fund fee');
    rows.push({ cells });
  }
  const totalRs = (cost.totalBp / 1e4) * cost.pricedCr * 1e7;
  rows.push({ kind: 'total', cells: {
    line: txt('Portfolio cost (the IPS Portfolio Cost row)'), value: num(cost.pricedCr, money(cost.pricedCr, 'Cr')), ratio: num(cost.totalBp, bps(cost.totalBp)), rupees: num(totalRs, money(totalRs / 1e7)),
    note: txt(`on the ${cost.pricedCr < cost.bookCr - 0.005 ? 'value that has a ratio' : 'whole portfolio'}, each fund at the plan it is held in, the PMS and AIF fee assumed`),
  } });
  // W-217: one unit per money column, the column's own (rupees a year)
  for (const k of ['rupees', 'diffRs']) oneUnit(rows, k);
  return {
    tables: [withReasonCodes({ id: 'cost.lines', title: 'Cost by holding, as the cost section prices it, with its total', columns, rows })],
    charts: fee.length > 0 ? [{
      id: 'cost.fees', title: 'Annual fee by fund', kind: 'bar', x: { label: 'Fund', unit: 'name' }, y: { label: 'Fee a year', unit: 'Rs a year' },
      y2: { label: 'Expense ratio', unit: 'basis points of its own value' },
      series: [{ name: 'Rupees a year', points: fee, axis: 'y' }, { name: 'Basis points of its own value', points: feeBp, axis: 'y2' }], leftOut: 'PMS and AIF (fee assumed) and funds with no ratio on file',
    }] : [],
  };
}

// ------------------------------------------------------------------------------------------------- debt portfolio

export function debtEvidence(f: PortfolioFacts): PageEvidence {
  const book = bookOf(f);
  const tables: EvidenceTable[] = [];
  const charts: ChartData[] = [];
  const dq = f.stage2?.debtQuality;
  if (dq && dq.kind === 'value' && dq.v.exposureCr > 0) {
    const rows: TableRow[] = dq.v.groups.map((g) => ({ cells: { group: txt(g.label), value: num(g.cr, money(g.cr, 'Cr')), share: num(g.pct, sharePct(g.pct)) } }));
    const sumPct = dq.v.groups.reduce((t, g) => t + g.pct, 0);
    rows.push({ kind: 'total', cells: { group: txt('Debt held through the funds'), value: num(dq.v.exposureCr, money(dq.v.exposureCr, 'Cr')), share: num(sumPct, sharePct(sumPct)) } });
    tables.push({ id: 'debt.ratings', title: 'Rating groups of the debt held through the funds', columns: [
      { key: 'group', header: 'Rating group', unit: 'label', base: 'the funds\' rating mix' },
      { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'debt exposure' },
      { key: 'share', header: 'Share of debt', unit: '%', base: 'the debt held through the funds' },
    ], rows });
  }
  const d = f.detail;
  if (d && d.debt.kind === 'value' && d.debt.v.issuers.length > 0) {
    const row = ipsRowOf(d, 'snIssuer');
    const limit = row ? row.max : d.profile.kind === 'value' ? d.profile.v.singleIssuerDebtPct : null;
    // W-217: the lines that are no issuer (cash and repo, gold and silver, REIT and InvIT units) are shown apart and never
    // read against the single-issuer limit; the two tables' totals add up to the look-through's issuer list
    const all = [...d.debt.v.issuers].sort((a, b) => b.pct - a.pct || (a.label < b.label ? -1 : 1));
    const issuers = all.filter((i) => nonIssuerOf(i.label) === null);
    const others = all.filter((i) => nonIssuerOf(i.label) !== null);
    const top = issuers.slice(0, 10);
    const rest = issuers.slice(10);
    const sum = (xs: typeof all, k: 'cr' | 'pct'): number => xs.reduce((t, x) => t + x[k], 0);
    const iRows: TableRow[] = top.map((i) => ({ cells: {
      issuer: txt(i.label), value: num(i.cr, money(i.cr, 'Cr')), share: num(i.pct, SOVEREIGN.test(i.label) ? sharePct(i.pct) : sharePctBeside(i.pct, limit)), limit: limit === null ? gapC('no profile chosen') : num(limit, sharePct(limit)), // W-240: beside the limit
      status: SOVEREIGN.test(i.label) ? txt('sovereign: not read against the limit') : limit === null ? gapC('no limit') : txt(aboveIpsMax(i.pct, limit) ? 'above' : 'within'),
    } }));
    if (rest.length > 0) iRows.push({ kind: 'line', cells: { issuer: txt(`${rest.length} smaller issuer${rest.length === 1 ? '' : 's'}`), value: num(sum(rest, 'cr'), money(sum(rest, 'cr'), 'Cr')), share: num(sum(rest, 'pct'), sharePct(sum(rest, 'pct'))) } });
    iRows.push({ kind: 'total', cells: { issuer: txt('All issuers'), value: num(sum(issuers, 'cr'), money(sum(issuers, 'cr'), 'Cr')), share: num(sum(issuers, 'pct'), sharePct(sum(issuers, 'pct'))) } });
    tables.push({ id: 'debt.issuers', title: 'Largest issuers against the single-issuer limit', columns: [
      { key: 'issuer', header: 'Issuer', unit: 'name', base: 'the debt looked through' },
      { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'debt exposure' },
      { key: 'share', header: 'Share of debt', unit: '%', base: 'the debt looked through' },
      { key: 'limit', header: 'Single-issuer limit', unit: '%', base: 'the IPS profile' },
      { key: 'status', header: 'Against the limit', unit: 'text', base: 'the single-issuer limit' },
    ], rows: iRows });
    if (others.length > 0) {
      const oRows: TableRow[] = others.map((i) => ({ cells: { line: txt(i.label), kind: txt(nonIssuerOf(i.label)!), value: num(i.cr, money(i.cr, 'Cr')), share: num(i.pct, sharePct(i.pct)) } }));
      oRows.push({ kind: 'total', cells: { line: txt('All lines that are not issuers'), value: num(sum(others, 'cr'), money(sum(others, 'cr'), 'Cr')), share: num(sum(others, 'pct'), sharePct(sum(others, 'pct'))) } });
      tables.push({ id: 'debt.nonIssuers', title: 'Lines of the debt look-through that are not issuers, not read against the single-issuer limit', columns: [
        { key: 'line', header: 'Line', unit: 'name', base: 'the debt looked through' },
        { key: 'kind', header: 'What it is', unit: 'text', base: 'the dashboard\'s own rules for cash and repo, money-market placements, gold and silver, REITs and InvITs' },
        { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'debt exposure' },
        { key: 'share', header: 'Share of debt', unit: '%', base: 'the debt looked through' },
      ], rows: oRows });
    }
    charts.push({ id: 'debt.issuers', title: 'Issuer exposure', kind: 'bar', x: { label: 'Issuer', unit: 'name' }, y: { label: 'Share of debt', unit: '%' },
      series: [{ name: 'Share of debt', points: top.map((i) => ({ label: i.label, y: i.pct })) }], leftOut: [rest.length > 0 ? `${rest.length} smaller issuers` : '', others.length > 0 ? `${others.length} lines that are not issuers` : ''].filter((x) => x !== '').join('; ') || null });
  }
  const bonds = datableBondsOf(f);
  if (bonds.length > 0) {
    const from = Number(f.asOf.slice(0, 4));
    const by = new Map<string, number>();
    let datedCr = 0;
    for (const h of bonds) {
      const r = maturityYearOf(h.name, from);
      const cr = val(h.valueCr)!;
      const key = 'year' in r ? String(r.year) : r.perpetual ? 'no maturity (perpetual, AT-1, Tier I)' : r.callYear !== undefined ? `call date${r.callYear ? ` ${r.callYear}` : ''}: not a maturity` : `not dated: ${r.why}`;
      if ('year' in r) datedCr += cr;
      by.set(key, (by.get(key) ?? 0) + cr);
    }
    const keys = [...by.keys()].sort((a, b) => (/^\d{4}$/.test(a) ? 0 : 1) - (/^\d{4}$/.test(b) ? 0 : 1) || (a < b ? -1 : 1));
    tables.push({ id: 'debt.maturities', title: 'Bonds held directly by maturity year', columns: [
      { key: 'year', header: 'Maturity', unit: 'year or line', base: 'the bond\'s name' },
      { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value' },
      { key: 'share', header: 'Share of dated bonds', unit: '%', base: 'the bonds held directly with a maturity year' },
    ], rows: keys.map((k) => ({ kind: /^\d{4}$/.test(k) ? undefined : 'line', cells: { year: txt(k), value: num(by.get(k)!, money(by.get(k)!, 'Cr')), share: /^\d{4}$/.test(k) && datedCr > 0 ? frac(by.get(k)! / datedCr) : gapC('not dated') } })) });
    const ladder = keys.filter((k) => /^\d{4}$/.test(k));
    if (ladder.length > 0) charts.push({ id: 'debt.ladder', title: 'Maturity ladder of the bonds held directly', kind: 'ladder', x: { label: 'Year', unit: 'year' }, y: { label: 'Value', unit: 'Rs Cr' },
      series: [{ name: 'Bonds held directly', points: ladder.map((k) => ({ label: k, x: Number(k), y: by.get(k)! })) }], leftOut: keys.length > ladder.length ? 'bonds with no maturity, a call date or no year in the name' : null });
  }
  const du = f.stage2?.duration;
  if (du && du.kind === 'value') {
    const band = d ? ipsRowOf(d, 'modDur') : undefined;
    const rows: TableRow[] = (du.v.funds ?? []).map((x) => ({ cells: { fund: txt(fundName(x.name)), value: num(x.cr, money(x.cr, 'Cr')), years: x.years === null ? gapC('no duration on file') : num(x.years, `${years2(x.years)} years`) } }));
    if ((du.v.hybridCr ?? 0) > 0.0001) rows.push({ kind: 'line', cells: { fund: txt('Hybrid funds\' debt sleeves (in the portfolio figure)'), value: num(du.v.hybridCr!, money(du.v.hybridCr!, 'Cr')), years: gapC('not listed fund by fund') } });
    rows.push({ kind: 'total', cells: {
      fund: txt('Debt funds, weighted by value'), value: num(du.v.baseCr, money(du.v.baseCr, 'Cr')), years: num(du.v.years, `${years2(du.v.years)} years`),
      band: band ? num(band.max, `${years2(band.max)} years (${band.band.replace('-', ' to ')})`) : gapC('no profile chosen'),
    } });
    tables.push({ id: 'debt.duration', title: 'Modified duration by debt fund, and the portfolio\'s figure against the band', columns: [
      { key: 'fund', header: 'Fund', unit: 'name', base: 'the debt mutual funds' },
      { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value (a hybrid at its debt share)' },
      { key: 'years', header: 'Modified duration', unit: 'years', base: 'the fund\'s record (MF Monitor)' },
      { key: 'band', header: 'Profile\'s ceiling', unit: 'years', base: 'the IPS profile' },
    ], rows });
  }
  return { tables: tables.map(withReasonCodes), charts };
}

// ------------------------------------------------------------------------------------------------- PMS and AIF

export function alternatesEvidence(f: PortfolioFacts): PageEvidence {
  const book = bookOf(f);
  const lines = f.funds.filter((x) => x.product.kind === 'value' && (x.product.v === 'PMS' || x.product.v === 'AIF') && fundCr(x) > 0).sort(byValueThenKey);
  if (lines.length === 0) return { tables: [], charts: [] };
  const d = STAGE2_DEFAULTS;
  const rows: TableRow[] = lines.map((x) => {
    const product = (x.product as { v: string }).v;
    const ticket = product === 'PMS' ? d.g1PmsTicketCr : d.g1AifTicketCr;
    const hs = x.holdingIds.map((id) => f.detail?.holdings[id]?.returns).filter((r) => r !== undefined);
    const dates = hs.map((r) => (r!.purchaseDate.kind === 'value' ? r!.purchaseDate.v : null)).filter((s): s is string => s !== null).sort();
    const days = dates.length > 0 ? daysBetween(dates[0]!, f.asOf) : null;
    const inv = hs.length > 0 && hs.every((r) => r!.investedCr.kind === 'value') ? hs.reduce((t, r) => t + (r!.investedCr as { v: number }).v, 0) : null;
    const one = hs.length === 1 ? hs[0]! : null;
    const cr = fundCr(x);
    return { cells: {
      line: txt(fundName(x.label)), product: txt(product), manager: x.fundHouse ? txt(x.fundHouse) : gapC('not given'),
      // W-247 (KI-539): a line under the ticket never prints as the ticket (format.ts crBeside)
      value: num(cr, crBeside(cr, ticket)), share: shareCell(cr, book),
      ticket: num(ticket, money(ticket, 'Cr')), under: txt(cr < ticket ? 'yes' : 'no'),
      held: days === null ? gapC('no purchase date') : num(days / 365.25, `${ratio(days / 365.25)} years`),
      invested: inv === null ? gapC('not in the IRR file') : num(inv, money(inv, 'Cr')),
      xirr: !one ? gapC(hs.length > 1 ? 'several holdings: no single XIRR' : 'not in the IRR file') : one.xirr.kind === 'value' ? num(one.xirr.v, sharePct(one.xirr.v)) : gapC('no XIRR on file'),
      benchmark: one && one.benchmarkName.kind === 'value' ? txt(one.benchmarkName.v) : gapC('no benchmark named'),
    } };
  });
  const total = lines.reduce((t, x) => t + fundCr(x), 0);
  rows.push({ kind: 'total', cells: { line: txt('All PMS and AIF lines'), value: num(total, money(total, 'Cr')), share: shareCell(total, book) } });
  const mgr = new Map<string, number>();
  for (const x of lines) mgr.set(x.fundHouse ?? 'manager not given', (mgr.get(x.fundHouse ?? 'manager not given') ?? 0) + fundCr(x));
  return {
    tables: [withReasonCodes({ id: 'alternates.lines', title: 'PMS strategies and AIFs: value, ticket, time held and return', columns: [
      { key: 'line', header: 'Strategy', unit: 'name', base: 'the PMS and AIF lines' },
      { key: 'product', header: 'Product', unit: 'text', base: 'the holdings report' },
      { key: 'manager', header: 'Manager', unit: 'name', base: 'the holdings report' },
      { key: 'value', header: 'Value', unit: 'Rs Cr', base: 'market value as the holdings report gives it' },
      { key: 'share', header: 'Share of portfolio', unit: '%', base: 'the portfolio' },
      { key: 'ticket', header: 'Minimum ticket', unit: 'Rs Cr', base: 'the regulator\'s minimum for a new investment' },
      { key: 'under', header: 'Under the ticket', unit: 'yes or no', base: 'the minimum ticket' },
      { key: 'held', header: 'Time held', unit: 'years', base: 'from the first purchase' },
      { key: 'invested', header: 'Money put in', unit: 'Rs Cr', base: 'the IRR file' },
      { key: 'xirr', header: 'XIRR', unit: '% a year', base: 'the client\'s own cash flows' },
      { key: 'benchmark', header: 'Read against', unit: 'name', base: 'the IRR file or the returns data' },
    ], rows })],
    charts: [{
      id: 'alternates.exposure', title: 'Strategy and manager exposure', kind: 'bar', x: { label: 'Strategy or manager', unit: 'name' }, y: { label: 'Value', unit: 'Rs Cr' },
      series: [{ name: 'By strategy', points: lines.map((x) => ({ label: fundName(x.label), y: fundCr(x) })) }, { name: 'By manager', points: [...mgr.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map(([k, v]) => ({ label: k, y: v })) }],
      leftOut: null,
    }],
  };
}

/** A table as plain text (for the owner's draft and for reading in a test): header with units, then each row. */
export function printTable(t: EvidenceTable): string {
  const head = t.columns.map((c) => `${c.header}${c.unit && c.unit !== 'name' && c.unit !== 'text' && c.unit !== 'label' ? ` (${c.unit})` : ''}`);
  const cell = (c: Cell | undefined): string => (!c ? '' : 'gap' in c ? `[${c.code ?? c.gap}]` : 't' in c ? c.t : c.text);
  const out = [t.title, `| ${head.join(' | ')} |`, `|${t.columns.map(() => '---').join('|')}|`];
  for (const r of t.rows) out.push(`| ${t.columns.map((c) => cell(r.cells[c.key])).join(' | ')} |`);
  if (t.reasons && t.reasons.length > 0) out.push(`Not read: ${t.reasons.map((r) => `[${r.code}] ${r.text}`).join('; ')}.`);
  out.push(`Bases: ${t.columns.filter((c) => c.base).map((c) => `${c.header}: ${c.base}`).join('; ')}.`);
  return out.join('\n');
}

/** A chart's data as plain text. */
export function printChart(c: ChartData): string {
  const s = c.series.map((x) => `${x.name}: ${x.points.map((p) => `${p.label} ${p.x !== undefined && c.kind === 'scatter' ? `(${ratio(p.x)}, ${ratio(p.y)})` : ratio(p.y)}`).join('; ')}`).join('\n');
  return `Chart data, ${c.title} (${c.x.label} against ${c.y.label}, ${c.y.unit}${c.y2 ? `; and ${c.y2.label}, ${c.y2.unit}, on a second axis` : ''}):\n${s}${c.leftOut ? `\nLeft out: ${c.leftOut}.` : ''}`;
}
