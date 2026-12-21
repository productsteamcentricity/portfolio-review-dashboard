// Page 2, "Mutual funds: how many funds do the same job" (FRAMEWORK d; AUDIT 1b page 2, element by element), as plain
// data: the figures, the tables and the chart specs, with no text. Built from the facts with the same calculations the
// tests use (insights/shared.ts, readings.ts) and from the selected findings, never a second calculation of a figure.
// Page 1 is a later ticket (select.ts page1Input is its hook).

import type { PortfolioFacts } from './facts.ts';
import type { CompanyRow, FundRow, HoldingRow, InsightFinding, PairRow } from './finding.ts';
import type { Selection } from './select.ts';
import type { ReadingRow } from './readings.ts';
import { readingsOf } from './readings.ts';
import { categoryKey } from './tests/cio-a3.ts';
import { D030, INSIGHT_DEFAULTS } from './defaults.ts';
import {
  bookOf, byValueThenKey, clean, effectiveNumber, fundCr, fundRow, holdingRow, isEquityFund, linesOf, pairRows, positionsOf, sharedCompanies, subScale,
} from './shared.ts';
import type { H1Figures } from './tests/cio-h1.ts';
import type { H2Figures } from './tests/cio-h2.ts';
// W-199 (part 2)
import type { TestResult } from './finding.ts';
import { familyOf, page1Select, selectAll, type NeutralLine } from './select.ts';
import type { X3Figures } from './tests/cio-x3.ts';

export type CategoryTableRow = { category: string; funds: FundRow[]; valueCr: number; shareOfEquityFundsPct: number };

/** Chart specs: data only; the screen and the slide draw them. */
export type HeatmapSpec = { kind: 'heatmap'; funds: string[]; labels: string[]; cells: Array<{ a: string; b: string; pct: number }>; bandsPct: readonly number[] };
export type TableSpec = { kind: 'table'; id: 'top-pairs' | 'category'; columns: string[]; rowCount: number };

export type Page2Data = {
  /** 'page' when the book holds page2MinEquityFunds equity funds or more; else 'note' (a line on page 1, FRAMEWORK d). */
  mode: 'page' | 'note';
  equityFunds: { count: number; valueCr: number; shareOfBookPct: number; withList: number };
  mutualFunds: { count: number; valueCr: number };
  /** W-201 round 2 (the Moderator's 9): PMS and AIF strategies are not mutual funds: named once with their value, never
   * in the page's tables or pairs. */
  notMutualFunds?: { count: number; valueCr: number };
  /** W-205 (review item 7): hybrid funds of the overlap left out of the pairs (page 1 and page 2 read the same pairs). */
  hybridsLeftOut?: number;
  hybridsLeftOutLabels?: string[];
  categories: CategoryTableRow[];
  /** Pair counts at each band over all pairs, and the top pairs by overlap. */
  pairBands: Array<{ bandPct: number; pairs: number }>;
  pairsTotal: number;
  topPairs: PairRow[];
  commonCompanies: CompanyRow[];
  positions: { positions: number; distinct: number } | null;
  effectiveFunds: number | null;
  duplicates: { twoPlans: HoldingRow[][]; twoDistributors: HoldingRow[][] };
  subScale: { lines: HoldingRow[]; valueCr: number };
  cost: { regularGap: H1Figures | null; disclosed: H2Figures | null };
  readings: ReadingRow[];
  charts: { heatmap: HeatmapSpec | null; topPairs: TableSpec; category: TableSpec };
};

const first = <F>(sel: Selection, id: string): InsightFinding<F> | undefined => {
  const all = [...sel.ranked, ...sel.supporting, ...sel.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]);
  return all.find((f) => f.testId === id) as InsightFinding<F> | undefined;
};
const allOf = (sel: Selection, id: string): InsightFinding[] =>
  [...sel.ranked, ...sel.supporting, ...sel.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]).filter((f) => f.testId === id);

/** Page 2's data; null when the book's value is missing (the page then says what is missing: a later ticket). */
export function page2Data(facts: PortfolioFacts, sel: Selection): Page2Data | null {
  const book = bookOf(facts);
  if ('missing' in book) return null;
  const eq = facts.funds.filter(isEquityFund).sort(byValueThenKey);
  const mf = facts.funds.filter((f) => f.product.kind === 'value' && (f.product.v === 'MF' || f.product.v === 'ETF' || f.product.v === 'SIF'));
  const eqCr = clean(eq.reduce((t, f) => t + fundCr(f), 0));
  const listed = eq.filter((f) => f.companies.kind === 'value');
  const cats = new Map<string, typeof eq>();
  for (const f of eq) {
    const k = categoryKey(f.category) ?? 'category not given';
    cats.set(k, [...(cats.get(k) ?? []), f]);
  }
  const categories: CategoryTableRow[] = [...cats.entries()].map(([k, fs]) => {
    const cr = clean(fs.reduce((t, f) => t + fundCr(f), 0));
    return { category: fs[0]!.category?.trim() || k, funds: fs.map((f) => fundRow(f, book.cr)), valueCr: cr, shareOfEquityFundsPct: clean(eqCr > 0 ? (cr / eqCr) * 100 : 0) };
  }).sort((a, b) => b.valueCr - a.valueCr || (a.category < b.category ? -1 : 1));
  const fundsByKey = new Map(facts.funds.map((f) => [f.key, f]));
  const eqKeys = new Set(eq.map((f) => f.key));
  const pairs = facts.overlap.kind === 'value' ? pairRows(facts.overlap.v, fundsByKey).filter((p) => eqKeys.has(p.a) && eqKeys.has(p.b)) : [];
  const strategies = facts.funds.filter((f) => f.product.kind === 'value' && (f.product.v === 'PMS' || f.product.v === 'AIF'));
  const small = subScale(linesOf(facts), book.cr).small;
  const heatFunds = [...new Set(pairs.flatMap((p) => [p.a, p.b]))].map((k) => fundsByKey.get(k)!).sort(byValueThenKey);
  const hybridsOut = facts.overlap.kind === 'value' ? [...new Set(facts.overlap.v.flatMap((x) => [x.a, x.b]).filter((k) => fundsByKey.get(k)?.hybrid === true))].sort() : [];
  return {
    mode: eq.length >= INSIGHT_DEFAULTS.page2MinEquityFunds ? 'page' : 'note',
    equityFunds: { count: eq.length, valueCr: eqCr, shareOfBookPct: clean((eqCr / book.cr) * 100), withList: listed.length },
    mutualFunds: { count: mf.length, valueCr: clean(mf.reduce((t, f) => t + fundCr(f), 0)) },
    notMutualFunds: { count: strategies.length, valueCr: clean(strategies.reduce((t, f) => t + fundCr(f), 0)) },
    hybridsLeftOut: hybridsOut.length, hybridsLeftOutLabels: hybridsOut.map((k) => fundsByKey.get(k)!.label),
    categories,
    pairBands: INSIGHT_DEFAULTS.pairBandsPct.map((b) => ({ bandPct: b, pairs: pairs.filter((p) => p.pct >= b).length })),
    pairsTotal: pairs.length,
    topPairs: pairs.slice(0, INSIGHT_DEFAULTS.topPairs),
    commonCompanies: sharedCompanies(listed).slice(0, INSIGHT_DEFAULTS.topCompanies),
    positions: listed.length > 0 ? positionsOf(listed) : null,
    effectiveFunds: effectiveNumber(listed.map(fundCr)),
    duplicates: { twoPlans: allOf(sel, 'CIO-A5').map((f) => f.rows.holdings), twoDistributors: allOf(sel, 'CIO-A7').map((f) => f.rows.holdings) },
    subScale: {
      lines: small.flatMap((l) => l.holdings.map((h) => holdingRow(h, book.cr))),
      valueCr: clean(small.reduce((t, l) => t + l.valueCr, 0)),
    },
    cost: { regularGap: first<H1Figures>(sel, 'CIO-H1')?.figures ?? null, disclosed: first<H2Figures>(sel, 'CIO-H2')?.figures ?? null },
    readings: readingsOf(facts, book.cr),
    charts: {
      heatmap: heatFunds.length >= 2
        ? { kind: 'heatmap', funds: heatFunds.map((f) => f.key), labels: heatFunds.map((f) => f.label), cells: pairs.map((p) => ({ a: p.a, b: p.b, pct: p.pct })), bandsPct: [D030.pairHighPct, ...INSIGHT_DEFAULTS.pairBandsPct].filter((x, i, a) => a.indexOf(x) === i).sort((x, y) => x - y) }
        : null,
      topPairs: { kind: 'table', id: 'top-pairs', columns: ['a', 'b', 'pct', 'commonCompanies', 'sameHouse', 'kind'], rowCount: Math.min(pairs.length, INSIGHT_DEFAULTS.topPairs) },
      category: { kind: 'table', id: 'category', columns: ['category', 'funds', 'valueCr', 'shareOfEquityFundsPct'], rowCount: categories.length },
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// W-199 (part 2): page 1 and the basis page, as plain data (FRAMEWORK b.7 and d). Each item carries its finding id, its
// figures, its evidence lines and drill-down rows, and a chart spec (FRAMEWORK a's "Chart or table" column); no text.

export type ChartSpec = { kind: 'kpi' | 'bar' | 'stacked-bar' | 'table' | 'heatmap' | 'waterfall' | 'scatter'; id: string; rowCount: number };
export type Page1Item = {
  findingId: string; testId: string; family: string; section: string; severity: string; evidenceClass: string; materiality: number;
  affectedValueCr: number; affectedShare: number; figures: unknown; evidence: InsightFinding['evidence']; rows: InsightFinding['rows'];
  chart: ChartSpec | null; children: string[];
};
export type Page1Data = {
  bookCr: number; asOf: string;
  overall: { restsOn: string[]; items: Page1Item[] };
  positives: Page1Item[]; attention: Page1Item[];
  /** Data limited, each with why (its class reasons: the input that would settle it). */
  toConfirm: Array<Page1Item & { why: string[] }>;
  neutral: NeutralLine[];
  /** W-201 round 2: items folded into another page-1 item (they print as one sentence there), with that item's id. */
  folded?: Array<Page1Item & { into: string }>;
};

const CHART_OF: Readonly<Record<string, ChartSpec['kind']>> = {
  'CIO-A1': 'kpi', 'CIO-A2': 'heatmap', 'CIO-A3': 'table', 'CIO-A4': 'table', 'CIO-A5': 'table', 'CIO-A7': 'table', 'CIO-B1': 'table', 'CIO-B3': 'bar', 'CIO-B4': 'bar',
  'CIO-B5': 'table', 'CIO-C2': 'table', 'CIO-C3': 'scatter', 'CIO-D1': 'table', 'CIO-D1P': 'kpi', 'CIO-D2': 'table', 'CIO-D4': 'waterfall', 'CIO-E1': 'stacked-bar', 'CIO-E2': 'stacked-bar',
  'CIO-F1': 'bar', 'CIO-H1': 'table', 'CIO-H2': 'bar', 'CIO-H2C': 'bar', 'CIO-X1': 'table',
};

function itemOf(f: InsightFinding): Page1Item {
  const kind = CHART_OF[f.testId];
  const rowCount = f.rows.companies.length + f.rows.funds.length + f.rows.holdings.length + f.rows.pairs.length;
  return {
    findingId: f.id, testId: f.testId, family: familyOf(f), section: f.section, severity: f.severity, evidenceClass: f.evidenceClass, materiality: f.materiality,
    affectedValueCr: f.affectedValueCr, affectedShare: f.affectedShare, figures: f.figures, evidence: f.evidence, rows: f.rows,
    chart: kind ? { kind, id: f.testId.toLowerCase(), rowCount } : null, children: (f.children ?? []).map((c) => c.id),
  };
}

/** Page 1's data from the tests' results; null when the book's value is missing. */
export function page1Data(facts: PortfolioFacts, results: readonly TestResult[]): Page1Data | null {
  const book = bookOf(facts);
  if ('missing' in book) return null;
  const p = page1Select(selectAll(results), results);
  return {
    bookCr: book.cr, asOf: facts.asOf,
    overall: { restsOn: p.overall.map((f) => f.id), items: p.overall.map(itemOf) },
    positives: p.positives.map(itemOf), attention: p.attention.map(itemOf),
    toConfirm: p.toConfirm.map((f) => ({ ...itemOf(f), why: f.classWhy })), neutral: p.neutral,
    folded: (p.folded ?? []).map((x) => ({ ...itemOf(x.f), into: x.into })),
  };
}

export type BasisPageData = {
  basis: X3Figures | null;
  toConfirm: Array<{ findingId: string; testId: string; valueCr: number; why: string[] }>;
  notEvaluated: Array<{ testId: string; reason: string }>;
  errors: Array<{ testId: string; reason: string }>;
};

/** The basis page's data (CIO-X3's figures, what is to be confirmed, what could not be evaluated). */
export function basisPageData(results: readonly TestResult[]): BasisPageData {
  const sel = selectAll(results);
  const x3 = [...sel.supporting, ...sel.ranked].find((f) => f.testId === 'CIO-X3');
  return {
    basis: x3 ? (x3.figures as unknown as X3Figures) : null,
    toConfirm: sel.toConfirm.map((f) => ({ findingId: f.id, testId: f.testId, valueCr: f.affectedValueCr, why: f.classWhy })),
    notEvaluated: sel.notEvaluated.map((n) => ({ testId: n.testId, reason: n.reason })),
    errors: sel.errors.map((e) => ({ testId: e.testId, reason: e.reason })),
  };
}
