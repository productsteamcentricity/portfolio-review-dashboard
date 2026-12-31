// The metric adapter (module M5b; docs/new-build/observation-rule-bank.md §2, "Paths are the contract between engine/
// and observations/"): one scope's engine results, copied into the metric paths the registered rules read. Section 3
// calls it (views/observations-vm.ts compositionFor), once per scope.
//
// What it does, and only that:
//   - COPIES figures: every number below is the engine's own Value, unrounded, with its provenance; nothing is summed,
//     divided, ranked or rounded here (a rule reads figures and never computes a new one; nor does its adapter);
//   - copies COVERAGE: a look-through figure carries the coverage of its sleeve (LookthroughCoverage.share), so the
//     framework's §4 item 2 gate and the rules' coverage clause see it;
//   - keeps a gap a gap: a figure the engine gives as missing stays missing with the engine's status and reason; a list
//     with one missing figure is missing as a whole (never a partial list read as whole); a figure NO engine produces is
//     a MissingValue NOT AVAILABLE naming the request to the engine's owner (ENGINE_REQUESTS), so the rule that needs it
//     is "not evaluated" with that reason, never silent and never fed a figure made here.
//
// Paths filled from the engines (model/lookthrough.ts ScopeLookthrough):
//   amc.rows                               AmcConcentration.houses (kind 'house') and .notGiven (kind 'not-given')
//   lookthrough.equity.positions.unique    EquityLookthrough.positions.unique, with the equity coverage
//   lookthrough.equity.companies           EquityLookthrough.companies.lines (full detail, not the folded `shown`)
//   lookthrough.equity.sectors             EquityLookthrough.sectors.lines
//   overlap.pairs                          OverlapResult.pairs (or OverlapResult.unavailable, as it is)
//   overlap.funds                          W-71: OverlapResult.funds, each fund's index, sourceKey, label and weightPct (the engine's
//                                          weight in the scope, a default base awaiting the owner); a list with one weight missing is
//                                          missing as a whole with the engine's reason, which names the fund. `passive` is copied from
//                                          the category-index row of the same record (index-proxy.ts categoryIndexRows, its word test)
//                                          when the caller passes the index results of THIS scope; else null (not known)
//   overlap.notCovered                     W-71: { holdings }: the length of OverlapResult.notCovered (holdings of funds without a
//                                          company list, outside the matrix), copied; CR-0076: without the arbitrage funds, which
//                                          are left out by rule (engine/overlap.ts withoutCompanyList), whatever their record holds
//   amc.top2Pct                            AmcConcentration.top2.pct (W-38: the two largest houses over the mutual-fund book)
//   lookthrough.equity.top10Pct            EquityLookthrough.top10.pct, with the equity coverage (W-38)
//   lookthrough.equity.sectorTop2Pct       EquityLookthrough.sectorTop2.pct, with the equity coverage (W-38)
//   lookthrough.equity.sectorTop3Pct       EquityLookthrough.sectorTop3.pct, with the equity coverage (W-38)
// A top share over fewer lines than its name (one house; fewer than 10 companies; two sectors) is the engine's figure over
// the lines there are (TopShare.n): the rules never print it as more (CON-02 needs a second house, CON-04 prints the top N
// from the company count, CON-06 names a third sector only when there is one).
// Paths filled from the returns engines (A26, additive; the caller passes them, see ReturnsForObservations):
//   perf.byFund                  PortfolioQuants.funds: each mutual fund (engine scheme key, one row across clients):
//                                name, category label, 1Y/3Y/5Y and its benchmark's, the benchmark only where the
//                                engine identified one of the same as-on date (else `benchWhy`); a missing return is
//                                left out of the row, never 0
//   perf.byFund.vsBenchmark      the same rows, only the funds with at least one tenor where both the fund's and the
//                                benchmark's return are present (PERF-06); missing, naming why, when no fund has one
//   quants.fundShare             PortfolioQuants.funds[].sharePct (share of ALL mutual-fund holdings of the scope); a
//                                list with one share missing is missing as a whole (PERF-07 is then not evaluated)
//   perf.portfolio.r3y           E-147's 3Y figure for the scope (PerformanceResult.weighted row, byTenor['3y'].figure)
//   de.portfolio.r3y             E-148's 3Y figure (directEquityCagr(..., '3y', scope).figure)
//   de.shareOfEquity             PortfolioQuants.directEquityShareOfEquity
// Paths filled from the index-proxy engine (A27, additive; the caller passes them, see IndexForObservations):
//   index.proxy[<index>]         the fund that stands for the index (engine/lookthrough/index-proxy.ts IndexProxy): fund, AUM,
//                                its record's as-on date and the footnote line; "not available: no proxy fund" when the rule found none
//   index.overlap[<index>]       the scope's overlap with the index through the proxy (a share of the equity looked through), the engine's
//                                Value, unrounded, with its coverage; missing as it is
//   index.activeShare[<index>]   rows: each fund and each category sleeve of the scope: `activeShare` and `overlap` where the engine has
//                                them, else `why` (never 0); missing when no proxy or no fund has a company list
//   index.scopeUnkeyed[<index>]  W-60 item 1: the scope-level result's share (0 to 1) of the scope's equity and of the proxy's that could
//                                not be compared (no company key), IndexComparison.unkeyed, copied; missing as the overlap is when unknown
//   index.fundsByCategoryIndex   W-60 (DIV-08): each equity fund of the scope against its CATEGORY's index (engine categoryIndexRows: the
//                                documented benchmark's index), with its category, passive flag, proxy fund and date, figures or `why`;
//                                missing when the scope has no such fund or no active one has a figure
//   index.sleevesByCategoryIndex W-60 (DIV-09): the same for each category sleeve, with its funds' own figures against that index
// <index> is one of INDEX_NAMES ("Nifty 500", ...). One scope: the results must carry the look-through scope's key; a mismatch
// or a missing label makes every index path missing, SCOPES_DIFFER (a family figure can never appear on a client's or an adviser's
// view). Without the argument every index path is missing, naming it.
// One scope (review V-50 L4, W-53b): `quants`, the MF 3Y and the direct-equity 3Y must each carry the look-through
// scope's key; a mismatch or a missing scope label makes every returns path missing, SCOPES_DIFFER, so the three rules
// are "not evaluated" (never a family figure on a client).
// A dated path (perf.portfolio.r3y, de.portfolio.r3y) with no as-on date, or built from tables of different months, is
// missing: PERF-10 compares the two months and never assumes them equal. Without the returns argument every one of
// these paths is missing, naming it, so the rules that read them are "not evaluated".
// Paths no engine produces: none since W-71 (ENGINE_REQUESTS is empty; the mechanism stays for the next one).

import type { ObservationInput, ObservationMode } from '../model/observation.ts';
import type { LookthroughLine, ScopeLookthrough } from '../model/lookthrough.ts';
import { STATUS } from '../model/status.ts';
import type { DayNumber, MissingValue, PresentValue, Provenance, Unit, Value } from '../model/value.ts';
import type { PortfolioQuants, QuantsFund, WeightedReturn } from '../model/returns.ts';
import { dayToIso } from '../engine/dates.ts';
import { withoutCompanyList } from '../engine/overlap.ts';
import { categoryIndexRows, INDEX_NAMES, isFundOfFundsName, NO_PROXY_REASON, NOT_EQUITY_WITH_INDEX, type ActiveShareRow, type CategoryIndexRow, type HeldFund, type IndexComparison, type IndexResults } from '../engine/lookthrough/index-proxy.ts';
import { countOf } from './rules/shared.ts';

/** The figures the rules need that no engine produces yet: path -> the request to the engine's owner. */
export const ENGINE_REQUESTS: Readonly<Record<string, string>> = Object.freeze({});

const METHOD = 'observations adapter: copied from';

const requested = (path: string): MissingValue => ({
  kind: 'missing', status: STATUS.NOT_AVAILABLE,
  reason: `not produced by any engine yet: ${ENGINE_REQUESTS[path]} (requested of the engine's owner)`,
});

/** A whole list built of several engine Values: its sources are theirs, in first-seen order. */
function listProv(values: readonly Value<unknown>[], from: string): Provenance {
  const sources: string[] = [];
  for (const v of values) for (const s of v.prov?.sources ?? []) if (!sources.includes(s)) sources.push(s);
  return { sources, method: `${METHOD} ${from}` };
}

/** The first missing Value of a list, as the whole list's gap, naming what it is. */
function firstGap(values: readonly Value<unknown>[], what: string): MissingValue | null {
  const m = values.find((v): v is MissingValue => v.kind === 'missing');
  return m ? { kind: 'missing', status: m.status, reason: `${what}: ${m.reason}` } : null;
}

/** Carries the sleeve's coverage onto a figure; the lower one when the figure has its own. A sleeve whose coverage is
 * missing gives the figure as missing: a figure of unknown coverage is never read as whole. */
function withCoverage<T>(v: Value<T>, share: Value<number>): Value<T> {
  if (v.kind === 'missing') return v;
  if (share.kind === 'missing') return { kind: 'missing', status: share.status, reason: `the look-through coverage is not known: ${share.reason}` };
  const coverage = v.coverage === undefined ? share.v : Math.min(v.coverage, share.v);
  return { ...v, coverage };
}

function present<T>(v: T, unit: Unit, prov: Provenance): PresentValue<T> {
  return { kind: 'value', v, unit, prov };
}

/** A look-through series as the rules read it (rules/shared.ts SeriesLine), each pct the engine's. */
function seriesOf(lines: readonly LookthroughLine[], exposure: Value<number>, from: string): Value<unknown> {
  if (exposure.kind === 'missing') return { kind: 'missing', status: exposure.status, reason: `${from}: ${exposure.reason}` };
  const gap = firstGap(lines.map((l) => l.pct), `${from}, a line's share`);
  if (gap) return gap;
  const rows = lines.map((l) => ({ key: l.key, label: l.label, kind: l.kind, pct: (l.pct as PresentValue<number>).v }));
  return present(rows, 'pct', listProv(lines.map((l) => l.pct), from));
}

/** amc.rows: the houses, largest first as the engine orders them, then the holdings with no house given. */
function amcRows(s: ScopeLookthrough): Value<unknown> {
  const a = s.amc;
  if (a.book.kind === 'missing') return { kind: 'missing', status: a.book.status, reason: `AmcConcentration.book: ${a.book.reason}` };
  const pcts = [...a.houses.map((h) => h.pct), ...(a.notGiven ? [a.notGiven.pct] : [])];
  const gap = firstGap(pcts, 'AmcConcentration, a share');
  if (gap) return gap;
  const v = (x: Value<number>): number => (x as PresentValue<number>).v;
  const rows = [
    // W-75c: the engine's cap verdict (null when the scope is not tested), the one the fund-house table and C-11 show
    ...a.houses.map((h) => ({ key: h.key, name: h.name, pct: v(h.pct), kind: 'house' as const, breach: h.breach })),
    ...(a.notGiven ? [{ key: 'not-given', name: 'House not given', pct: v(a.notGiven.pct), kind: 'not-given' as const }] : []),
  ];
  return present(rows, 'pct', listProv(pcts, 'AmcConcentration.houses and .notGiven'));
}

function overlapPairs(s: ScopeLookthrough): Value<unknown> {
  const o = s.overlap;
  if (o.unavailable !== null) return o.unavailable;
  const gap = firstGap(o.pairs.map((p) => p.pct), 'OverlapResult.pairs, a pair\'s figure');
  if (gap) return gap;
  const rows = o.pairs.map((p) => ({ a: p.a, b: p.b, pct: (p.pct as PresentValue<number>).v, commonCompanies: p.commonCompanies }));
  return present(rows, 'pct', listProv(o.pairs.map((p) => p.pct), 'OverlapResult.pairs'));
}

/** One fund of overlap.funds (rules/div-03.ts FundIn): the engine's fields, copied; `passive` null when not known. */
export type OverlapFundOut = { index: number; sourceKey: string; label: string; weightPct: number; passive: boolean | null };

/** W-71: each fund's passive flag from the category-index rows of the SAME scope (keyed provider|record, as the rows are); null
 * when the caller passed no index results or results of another scope (the index paths are then refused, SCOPES_DIFFER).
 * W-71b: a fund whose name or category says "Fund of Fund(s)" or "FoF" is neither active nor passive here (null, not known);
 * this mapping is DIV-03's alone: the rows' own flag, which DIV-08 and DIV-09 read, is not changed. */
function passiveOf(r: IndexResults | undefined, scopeKey: string): ReadonlyMap<string, boolean | null> | null {
  if (r === undefined || typeof scopeKey !== 'string' || scopeKey === '' || r.scope !== scopeKey) return null;
  return new Map(categoryIndexRows(r).filter((x) => x.kind === 'fund')
    .map((x) => [x.key, isFundOfFundsName(x.label) || isFundOfFundsName(x.category) ? null : x.passive] as const));
}

/** overlap.funds (W-71): copied from OverlapResult.funds; one missing weight makes the list missing with the engine's reason. */
function overlapFunds(s: ScopeLookthrough, passive: ReadonlyMap<string, boolean | null> | null): Value<unknown> {
  const o = s.overlap;
  if (o.unavailable !== null) return o.unavailable;
  const weights: Value<number>[] = o.funds.map((f) => f.weightPct);
  const gap = firstGap(weights, 'OverlapResult.funds, a fund\'s weight');
  if (gap) return gap;
  const rows: OverlapFundOut[] = o.funds.map((f, i) => ({
    index: f.index, sourceKey: f.sourceKey, label: f.label, weightPct: (weights[i] as PresentValue<number>).v,
    passive: passive?.get(`${f.provider}|${f.sourceKey}`) ?? null,
  }));
  return present(rows, 'pct', listProv(weights, 'OverlapResult.funds (weightPct)'));
}

/** overlap.notCovered (W-71): the number of holdings the engine lists as outside the matrix for want of a company list (OverlapResult.notCovered). */
function overlapNotCovered(s: ScopeLookthrough): Value<unknown> {
  const o = s.overlap;
  if (o.unavailable !== null) return o.unavailable;
  return present({ holdings: withoutCompanyList(o.notCovered).length }, 'count', { sources: [], method: `${METHOD} OverlapResult.notCovered (its length)` });
}

/**
 * The ObservationInput of one scope. `asOf` is the review's as-on date as an ISO date (the caller's: the engine keeps it
 * as a DayNumber). Pure: the same scope gives the same input.
 */
export function observationInputOf(scope: ScopeLookthrough, mode: ObservationMode, asOf: string, returns?: ReturnsForObservations, noReturnsWhy?: string, indexResults?: IndexResults, noIndexWhy?: string, fundValues?: ReadonlyMap<string, number>): ObservationInput {
  const eq = scope.equity;
  const share = eq.coverage.share;
  const metrics: Record<string, Value<unknown>> = {
    'amc.rows': amcRows(scope),
    'lookthrough.equity.positions.unique': withCoverage(eq.positions.unique, share),
    'lookthrough.equity.companies': withCoverage(seriesOf(eq.companies.lines, eq.exposure, 'EquityLookthrough.companies.lines'), share),
    'lookthrough.equity.sectors': withCoverage(seriesOf(eq.sectors.lines, eq.exposure, 'EquityLookthrough.sectors.lines'), share),
    'overlap.pairs': overlapPairs(scope),
    'overlap.funds': overlapFunds(scope, passiveOf(indexResults, scope.basis.key)),
    'overlap.notCovered': overlapNotCovered(scope),
    'amc.top2Pct': scope.amc.top2.pct,
    'lookthrough.equity.top10Pct': withCoverage(eq.top10.pct, share),
    'lookthrough.equity.sectorTop2Pct': withCoverage(eq.sectorTop2.pct, share),
    'lookthrough.equity.sectorTop3Pct': withCoverage(eq.sectorTop3.pct, share),
  };
  for (const path of Object.keys(ENGINE_REQUESTS)) metrics[path] = requested(path);
  Object.assign(metrics, returnsMetricsOf(returns, scope.basis.key, noReturnsWhy));
  Object.assign(metrics, indexMetricsOf(indexResults, scope.basis.key, noIndexWhy, fundValues ?? fundValuesOf(scope)));
  return { scopeKey: scope.basis.key, mode, asOf, metrics };
}

// ---- The returns paths (A26; PERF-06, PERF-07, PERF-10). Copied from the engines' results; nothing computed here.

/** The returns results of the same scope, as the caller computed them (engine/returns). */
export type ReturnsForObservations = {
  quants: PortfolioQuants;
  /** E-147's 3Y figure for the scope; null when the caller has none. */
  mfR3y: WeightedReturn | null;
  /** E-148's 3Y figure for the scope; null when the caller has none. */
  deR3y: WeightedReturn | null;
  /** Why `mfR3y` is null, when the caller knows (carried into the missing path's reason). */
  mfR3yWhy?: string;
  /** Why `deR3y` is null, when the caller knows. */
  deR3yWhy?: string;
};

/** The reason every returns path carries when the arguments are not all of the look-through's scope (L4). */
export const SCOPES_DIFFER = 'inputs are from different scopes';

/** One fund as perf.byFund gives it (rules/perf-06.ts PerfFundRow): a missing figure is absent, never 0. */
export type PerfFundRowOut = {
  key: string; name: string; category: string | null;
  /** W-108d: the fund's scheme (QuantsFund.scheme), present only when it differs from `key` (a Direct-plan fund), so a
   * book with no Direct-plan holding gives the same rows as before. */
  scheme?: string;
  /** D312: an index fund or ETF. */
  indexFund?: boolean;
  r1y?: number; r3y?: number; r5y?: number;
  bench: string | null; benchWhy?: string;
  bm1y?: number; bm3y?: number; bm5y?: number;
};

export const RETURNS_PATHS = ['perf.byFund', 'perf.byFund.vsBenchmark', 'quants.fundShare', 'perf.portfolio.r3y', 'de.portfolio.r3y', 'de.shareOfEquity'] as const;

const TENOR_FIELDS = [['1Y', 'r1y', 'bm1y'], ['3Y', 'r3y', 'bm3y'], ['5Y', 'r5y', 'bm5y']] as const;

export function fundRowOut(f: QuantsFund): PerfFundRowOut {
  const row: PerfFundRowOut = { key: f.key, name: f.name, category: f.category, bench: f.benchmark.name };
  if (f.scheme !== f.key) row.scheme = f.scheme;
  if (f.indexFund) row.indexFund = true;
  if (f.benchmark.name === null) row.benchWhy = f.benchmark.why;
  for (const [t, r, bm] of TENOR_FIELDS) {
    const fv = f.r[t];
    if (fv.kind === 'value') row[r] = fv.v;
    const b = f.benchmark.name !== null ? f.benchmark.r[t] : undefined;
    if (b && b.kind === 'value') row[bm] = b.v;
  }
  return row;
}

const comparable = (r: PerfFundRowOut): boolean => TENOR_FIELDS.some(([, a, b]) => r[a] !== undefined && r[b] !== undefined);

function isoOf(d: Value<DayNumber>): string | undefined {
  return d.kind === 'value' ? dayToIso(d.v) : undefined;
}

/** A weighted figure with its as-on date carried, or missing when it has none or mixes months (never assumed equal). */
function datedFigure(fig: WeightedReturn | null, path: string, why?: string): Value<number> {
  if (fig === null) return { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: `${path}: the caller supplied no figure${why ? ` (${why})` : ''}` };
  const v = fig.value;
  if (v.kind === 'missing') return v;
  const iso = isoOf(fig.asOn);
  if (iso === undefined) return { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: `${path}: the figure has no as-on date, so its month cannot be compared` };
  const months = new Set((fig.parts ?? []).map((p) => isoOf(p.asOn)?.slice(0, 7) ?? 'undated'));
  months.add(iso.slice(0, 7));
  if (months.size > 1) return { kind: 'missing', status: STATUS.NOT_COMPARABLE, reason: `${path}: the figure is built from tables of different months or an undated one` };
  return { ...v, prov: { ...v.prov, asOf: iso } };
}

/** The scope labels of the arguments that are not `scopeKey` (an absent or empty label counts as not). */
function otherScopes(r: ReturnsForObservations, scopeKey: string): string[] {
  const out: string[] = [];
  const label = (x: unknown): string => (typeof x === 'string' && x !== '' ? x : 'no scope label');
  if (r.quants.scope !== scopeKey) out.push(`quants: ${label(r.quants.scope)}`);
  if (r.mfR3y !== null && r.mfR3y.scope !== scopeKey) out.push(`perf.portfolio.r3y: ${label(r.mfR3y.scope)}`);
  if (r.deR3y !== null && r.deR3y.scope !== scopeKey) out.push(`de.portfolio.r3y: ${label(r.deR3y.scope)}`);
  return out;
}

/** The returns paths alone (observationInputOf adds them to the look-through paths). `scopeKey` (the look-through's scope,
 * required) must be every argument's scope (L4); `noReturnsWhy` says why there are no returns, when there are none. */
export function returnsMetricsOf(r: ReturnsForObservations | undefined, scopeKey: string, noReturnsWhy?: string): Record<string, Value<unknown>> {
  if (r === undefined) {
    const why = noReturnsWhy ?? 'the caller passed no returns results (engine/returns) to the adapter';
    return Object.fromEntries(RETURNS_PATHS.map((p) => [p, { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: `${p}: ${why}` } satisfies MissingValue]));
  }
  // the scope is required (W-53c, review F4): no call skips this check; an empty key matches no argument
  const other = typeof scopeKey === 'string' && scopeKey !== '' ? otherScopes(r, scopeKey) : ['the look-through: no scope label'];
  if (other.length > 0) {
    const reason = `${SCOPES_DIFFER}: the look-through is of ${scopeKey || 'no scope label'}; ${other.join('; ')}`;
    return Object.fromEntries(RETURNS_PATHS.map((p) => [p, { kind: 'missing', status: STATUS.NOT_COMPARABLE, reason } satisfies MissingValue]));
  }
  const q = r.quants;
  const asOfIso = isoOf(q.sources.returns.asOn);
  const prov: Provenance = { sources: ['MF_PERF', 'BENCH_RET'], method: `${METHOD} PortfolioQuants.funds (engine/returns/quants.ts)`, ...(asOfIso ? { asOf: asOfIso } : {}) };
  const rows = q.funds.map(fundRowOut);
  const none = (why: string): MissingValue => ({ kind: 'missing', status: STATUS.NOT_APPLICABLE, reason: why });
  const byFund: Value<unknown> = rows.length === 0 ? none('perf.byFund: no mutual fund in the scope') : present(rows, 'pct', prov);
  const cmp = rows.filter(comparable);
  const whyNot = rows.filter((x) => !comparable(x)).slice(0, 3).map((x) => `${x.name}: ${x.benchWhy ?? 'no tenor with both returns present'}`).join('; ');
  const vsBench: Value<unknown> = rows.length === 0 ? none('perf.byFund.vsBenchmark: no mutual fund in the scope')
    : cmp.length === 0 ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: `perf.byFund.vsBenchmark: no fund has a tenor where both its return and its benchmark's are present (${whyNot})` }
      : present(cmp, 'pct', prov);
  const shareGap = firstGap(q.funds.map((f) => f.sharePct), 'quants.fundShare, a fund\'s share');
  const shares: Value<unknown> = q.funds.length === 0 ? none('quants.fundShare: no mutual fund in the scope')
    : shareGap ?? present(q.funds.map((f) => ({ key: f.key, pct: (f.sharePct as PresentValue<number>).v })), 'pct', { sources: [], method: `${METHOD} PortfolioQuants.funds[].sharePct` });
  return {
    'perf.byFund': byFund,
    'perf.byFund.vsBenchmark': vsBench,
    'quants.fundShare': shares,
    'perf.portfolio.r3y': datedFigure(r.mfR3y, 'perf.portfolio.r3y', r.mfR3yWhy),
    'de.portfolio.r3y': datedFigure(r.deR3y, 'de.portfolio.r3y', r.deR3yWhy),
    'de.shareOfEquity': q.directEquityShareOfEquity,
  };
}

// ---- The index paths (A27; index overlap and active share through index-fund proxies). Copied; nothing computed here.

export const indexPath = (kind: 'proxy' | 'overlap' | 'activeShare', index: string): string => `index.${kind}[${index}]`;
export const INDEX_PATHS: readonly string[] = INDEX_NAMES.flatMap((i) => (['proxy', 'overlap', 'activeShare'] as const).map((k) => indexPath(k, i)));
/** W-60 item 1 (review V-56b F1): index.scopeUnkeyed[<index>], the scope-level result's share of each side's equity that could not
 * be compared (no company key), as the fund and sleeve rows carry it (`unkeyedShare`). Copied from IndexComparison.unkeyed. */
export const scopeUnkeyedPath = (index: string): string => `index.scopeUnkeyed[${index}]`;
export const INDEX_UNKEYED_PATHS: readonly string[] = INDEX_NAMES.map(scopeUnkeyedPath);
/** One value of index.scopeUnkeyed[<index>]: shares 0 to 1 of the scope's equity looked through (`book`) and of the proxy's (`proxy`). */
export type IndexScopeUnkeyedOut = { book: number; proxy: number };
/** W-60 (DIV-08, DIV-09): each fund, and each category sleeve, of the scope against its CATEGORY's index (engine categoryIndexRows). */
export const FUNDS_BY_CATEGORY_INDEX = 'index.fundsByCategoryIndex';
export const SLEEVES_BY_CATEGORY_INDEX = 'index.sleevesByCategoryIndex';
const CATEGORY_INDEX_PATHS: readonly string[] = [FUNDS_BY_CATEGORY_INDEX, SLEEVES_BY_CATEGORY_INDEX];

/** The figures of one comparison as a row carries them: present where the engine has them, else `why` (never 0). */
export type ComparisonOut = {
  activeShare?: number; overlap?: number; coverage?: number;
  /** Share (0 to 1) of the row's OWN equity with no company key (the engine's `unkeyed.book`). */
  unkeyedShare?: number;
  /** W-60c B3: share (0 to 1) of the PROXY fund's equity with no company key (the engine's `unkeyed.proxy`); the only figure a
   * sentence about the proxy's coverage may print. */
  proxyUnkeyedShare?: number;
  why?: string;
};
/** One row of index.fundsByCategoryIndex / index.sleevesByCategoryIndex. `index` null with `why` when the category has no proxied
 * index; `proxyFund` and `proxyAsOn` (ISO, null when the data records none) name the proxy. */
export type CategoryIndexRowOut = ComparisonOut & {
  key: string; label: string; kind: 'fund' | 'sleeve'; funds: number; category: string | null; passive: boolean;
  /** W-60b B1: an unhedged equity scheme (engine isEquityScheme); false = never judged, "not an equity scheme with an index of its own". */
  equityScheme: boolean;
  index: string | null; proxyFund: string | null; proxyAsOn: string | null;
  /** W-64 K1 (additive): a FUND row's market value in the scope, Crore, copied from the look-through's overlap fund of the same
   * record (OverlapFund.cmv); absent when the fund has none (no look-through record). Read only to order the names of a list. */
  marketValue?: number;
  /** A sleeve's funds against the same index; `membersWhy` when not every fund of the sleeve has a row. */
  members?: Array<ComparisonOut & { key: string; label: string }>;
  membersWhy?: string;
};

/** One row of index.activeShare[<index>]: the figures where the engine has them, else `why`; never 0. */
export type IndexActiveShareRowOut = {
  key: string; label: string; kind: 'fund' | 'sleeve'; funds: number;
  activeShare?: number; overlap?: number; coverage?: number; why?: string;
  /** Share (0 to 1) of the row's equity with no company key, which could not be compared (the engine's `unkeyed.book`). */
  unkeyedShare?: number;
};

function comparisonOut(c: IndexComparison): ComparisonOut {
  const a = c.activeShare;
  const o = c.overlap;
  if (a.kind === 'value' && o.kind === 'value') {
    const out: ComparisonOut = { activeShare: a.v, overlap: o.v };
    if (a.coverage !== undefined) out.coverage = a.coverage;
    if (c.unkeyed.book !== null) out.unkeyedShare = c.unkeyed.book;
    if (c.unkeyed.proxy !== null) out.proxyUnkeyedShare = c.unkeyed.proxy;
    return out;
  }
  return { why: a.kind === 'missing' ? a.reason : o.kind === 'missing' ? o.reason : 'not computed' };
}

function categoryRowOut(r: CategoryIndexRow, fundValues?: ReadonlyMap<string, number>, held: readonly HeldFund[] = []): CategoryIndexRowOut {
  const out: CategoryIndexRowOut = {
    key: r.key, label: r.label, kind: r.kind, funds: r.funds, category: r.category, passive: r.passive, equityScheme: r.equityScheme, index: r.index,
    proxyFund: r.proxy?.fund ?? null, proxyAsOn: r.proxy?.asOn ?? null,
    ...(r.comparison === null ? { why: r.why ?? 'not computed' } : comparisonOut(r.comparison)),
  };
  const mv = r.kind === 'fund' ? fundValues?.get(r.key) : undefined;
  if (mv !== undefined) out.marketValue = mv;
  if (r.members !== undefined) out.members = r.members.map((m) => ({ key: m.key, label: m.label, ...comparisonOut(m.comparison) }));
  if (r.membersWhy !== undefined) out.membersWhy = r.membersWhy;
  if (r.kind === 'sleeve') {
    // W-64b F1: the engine names EVERY fund of a sleeve without a figure (index-proxy.ts categoryIndexRows `named`); the same funds,
    // in the same words, are named here at most five, the largest holding value first, then "and K more"
    const inCat = held.filter((f) => f.category === r.label);
    const without = inCat.filter((f) => !(r.members ?? []).some((m) => m.key === f.key));
    const capped = cappedNamed(without, fundValues);
    const p1 = `${(r.members ?? []).length} of the ${r.funds} funds held in the sleeve have a figure of their own; without one: `;
    if (out.membersWhy !== undefined && out.membersWhy.startsWith(p1) && without.length > 0) out.membersWhy = p1 + capped;
    const p0 = `0 of the ${r.funds} funds held in the sleeve have a figure of their own: `;
    if (out.why !== undefined && out.why.startsWith(p0) && inCat.length > 0) out.why = p0 + cappedNamed(inCat, fundValues);
  }
  return out;
}

/** W-64b F1: a printed name is cut at this many characters, with "..." (default awaiting the owner). */
export const NAME_MAX_CHARS = 120;
/** W-64b F1: a printed reason is cut at this many characters, with "..." (default awaiting the owner); above the longest reason the capped
 * lists give (a sleeve reason naming five funds of 120 characters), so a fold count is never cut. */
export const REASON_MAX_CHARS = 1000;
/** W-64b F1: at most this many reasons are printed in one list; the rest are counted in one closing clause (default awaiting the owner). */
export const REASON_GROUPS_MAX = 6;
const cut = (s: string, max: number): string => (s.length > max ? `${s.slice(0, max - 3)}...` : s);
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** W-64b L2/F2: the largest value first; a row without one last; ties, and the rest, by name (code-unit order, the same everywhere). */
const byValueThenName = (a: { label: string; v?: number }, b: { label: string; v?: number }): number => {
  if (a.v !== undefined && b.v !== undefined && a.v !== b.v) return b.v - a.v;
  if ((a.v === undefined) !== (b.v === undefined)) return a.v === undefined ? 1 : -1;
  return byText(a.label, b.label);
};
/** The engine's "A (why), B (why)" of a sleeve's funds, at most five, the largest holding value first, then "and K more". */
function cappedNamed(fs: readonly HeldFund[], values?: ReadonlyMap<string, number>): string {
  const xs = fs.map((f) => ({ label: f.label, v: values?.get(f.key), why: f.why ?? 'the engine gives no comparison for this fund' })).sort(byValueThenName);
  const shown = xs.slice(0, NAMES_PER_REASON).map((x) => `${cut(x.label, NAME_MAX_CHARS)} (${x.why})`).join(', ');
  return xs.length > NAMES_PER_REASON ? `${shown} and ${xs.length - NAMES_PER_REASON} more` : shown;
}

/** W-64b L2: each fund's HOLDING market value in the scope, keyed as the index rows are (provider|record, or name:<instrument> without a
 * record, index-proxy.ts heldFundsOf): the scope's own holding values of the fund. An ORDERING KEY only: never printed, never a figure
 * of a sentence. `items` are the scope's included holdings (engine/lookthrough itemsOf). */
export function fundOrderValues(items: ReadonlyArray<{ h: { instrumentName: string }; lt: { provider: string; sourceKey: string | null }; cmv: number }>): Map<string, number> {
  const out = new Map<string, number>();
  for (const x of items) {
    if (!(x.cmv > 0)) continue;
    const key = x.lt.sourceKey !== null ? `${x.lt.provider}|${x.lt.sourceKey}` : `name:${x.h.instrumentName}`;
    out.set(key, (out.get(key) ?? 0) + x.cmv);
  }
  return out;
}

// W-60b (Gate B V-57 B2, F1): what each rule JUDGES, one definition read by the adapter (path missing when nothing is judged) and by
// the rules (DIV-08, DIV-09) and their outcome notes, so "silent" always means every candidate was tested and none met the rule.
type RowLike = Pick<CategoryIndexRowOut, 'kind' | 'passive' | 'index' | 'activeShare' | 'why' | 'funds' | 'members' | 'membersWhy' | 'label'> & { equityScheme?: boolean; category?: string | null; marketValue?: number };
/** A DIV-08 candidate: an active (not passive) fund. */
export const isFundCandidate = (r: RowLike): boolean => r.kind === 'fund' && !r.passive;
/** A DIV-09 candidate: an active sleeve of two or more funds (one fund is DIV-08's; default awaiting the owner). */
export const isSleeveCandidate = (r: RowLike): boolean => r.kind === 'sleeve' && !r.passive && r.funds >= 2;
const categoryKnown = (r: RowLike): boolean => typeof r.category === 'string' && r.category.trim() !== '';

// W-64 K3 / W-64b L1: an equity holding (an equity mutual fund, PMS or AIF alike: the rows carry no product) whose known category has
// no proxied index. The engine's reason (index-proxy.ts categoryIndexOf, via benchmarks.ts) says which of three cases it is, and each
// gets its own true words (wording defaults awaiting the owner):
//   none documented      -> "no documented index for its category (...)", the rule does not apply;
//   two documented (Multi Cap) -> "two documented benchmarks for its category, so not compared with a single index (...)", does not apply;
//   documented, no proxy -> "its category's documented benchmark, <b>, has no index-fund proxy available here (...)", a MISSING INPUT.
export const NO_DOCUMENTED_INDEX = 'no documented index for its category';
export const TWO_BENCHMARKS = 'two documented benchmarks for its category, so not compared with a single index';
const PROXY_GAP = /^the documented benchmark of "(.*)", (.*), is not one of the proxied indexes$/;
type NoIndexCase = { kind: 'none' | 'two' | 'no-proxy' | 'other'; inner: string };
function noIndexCase(why: string | undefined): NoIndexCase {
  const prefix = `${NOT_EQUITY_WITH_INDEX} (`;
  if (why === undefined || !why.startsWith(prefix) || !why.endsWith(')')) return { kind: 'other', inner: why ?? '' };
  const inner = why.slice(prefix.length, -1).replace(/^no category index: /, '');
  if (PROXY_GAP.test(inner)) return { kind: 'no-proxy', inner };
  if (inner.startsWith('the reference tables name different indexes for ')) return { kind: 'two', inner };
  if (inner.startsWith('no benchmark is documented for ') || inner === 'no category given') return { kind: 'none', inner };
  return { kind: 'other', inner };
}
const isNoIndexRow = (r: RowLike): boolean => r.equityScheme !== false && r.index === null && categoryKnown(r);
/** W-64b L1 (a): a documented benchmark with no index-fund proxy here: the missing piece is an input (the proxy). */
const missingProxy = (r: RowLike): boolean => isNoIndexRow(r) && noIndexCase(r.why).kind === 'no-proxy';
/** W-64 K2: the rule does not APPLY to the row (the data is there): not an unhedged equity scheme, or an equity holding whose known
 * category has no documented index or two of them. A documented benchmark without a proxy is a missing input (W-64b L1). */
export const ruleDoesNotApply = (r: RowLike): boolean => r.equityScheme === false || (isNoIndexRow(r) && !missingProxy(r));
function noIndexWhy(why: string | undefined): string {
  const c = noIndexCase(why);
  if (c.kind === 'none') return `${NO_DOCUMENTED_INDEX} (${c.inner})`;
  if (c.kind === 'two') return `${TWO_BENCHMARKS} (${c.inner})`;
  if (c.kind === 'no-proxy') {
    const m = PROXY_GAP.exec(c.inner)!;
    return `its category's documented benchmark, ${m[2]}, has no index-fund proxy available here, so it is not compared ("${m[1]}")`;
  }
  return why ?? NO_DOCUMENTED_INDEX;
}
/** Why a candidate is not judged; null when it is: an equity scheme with its own category index and every figure the rule prints. */
export function notJudgedWhy(r: RowLike): string | null {
  if (isNoIndexRow(r)) return noIndexWhy(r.why);
  if (r.index === null || r.equityScheme === false) return r.why ?? NOT_EQUITY_WITH_INDEX;
  if (r.activeShare === undefined) return r.why ?? 'not computed';
  if (r.kind === 'sleeve') {
    if (r.membersWhy !== undefined) return r.membersWhy;
    const members = r.members ?? [];
    if (members.length !== r.funds) return `${members.length} of the ${countOf(r.funds, 'fund')} held in the sleeve have a figure of their own`;
    const gap = members.find((m) => m.activeShare === undefined);
    if (gap) return `its fund ${gap.label} has no figure of its own: ${gap.why ?? 'not computed'}`;
  }
  return null;
}
/** W-60c H2: a candidate the rule SHOULD judge (counted in "tested on N of M"): an unhedged equity scheme whose category has an index
 * of its own, or whose category cannot be read ("category not known", never dropped), or (W-64b L1 a) whose documented benchmark has no
 * proxy here (a missing input, so not compared rather than outside the rule). */
export const isInRuleScope = (r: RowLike): boolean => r.equityScheme !== false && (r.index !== null || !categoryKnown(r) || missingProxy(r));
/** W-64 K1: at most this many names per reason in a list; the others are counted ("and K more"). Default awaiting the owner. */
export const NAMES_PER_REASON = 5;
/** One reason of a not-judged list: its exact reason, how many rows give it, and their names in order (largest holding value first,
 * rows with none last, ties and the rest by name). */
export type NotJudgedGroup = { reason: string; count: number; names: string[] };
/** W-64 K1, W-64b F2: the not-judged rows grouped by their exact reason; the largest group first, ties by reason text, so the result
 * does not depend on the order the rows come in. No row is dropped: the counts add to the number of rows not judged. */
export function notJudgedGroups(rows: readonly RowLike[]): NotJudgedGroup[] {
  const by = new Map<string, Array<{ label: string; v?: number }>>();
  for (const x of rows) {
    const w = notJudgedWhy(x);
    if (w === null) continue;
    let g = by.get(w);
    if (!g) by.set(w, (g = []));
    g.push(x.marketValue === undefined ? { label: x.label } : { label: x.label, v: x.marketValue });
  }
  return [...by].map(([reason, xs]) => ({ reason, count: xs.length, names: xs.sort(byValueThenName).map((x) => x.label) }))
    .sort((a, b) => b.count - a.count || byText(a.reason, b.reason));
}
/** The not-judged candidates as text (W-64 K1, W-64b F1): at most REASON_GROUPS_MAX reasons, the largest first; a reason of one row as
 * "A: reason", of more as "K funds: reason (A, B, C, D, E and K-5 more)"; then, when there are more reasons, "and R other reasons
 * (K funds)". Every name is cut at NAME_MAX_CHARS and every reason at REASON_MAX_CHARS. */
export function notJudgedList(rows: readonly RowLike[], max = NAMES_PER_REASON): string {
  const groups = notJudgedGroups(rows);
  const noun = rows.some((x) => x.kind === 'sleeve') ? 'sleeve' : 'fund';
  const shown = groups.slice(0, REASON_GROUPS_MAX).map((g) => {
    const reason = cut(g.reason, REASON_MAX_CHARS);
    const names = g.names.slice(0, max).map((n) => cut(n, NAME_MAX_CHARS));
    if (g.count === 1) return `${names[0]}: ${reason}`;
    return `${countOf(g.count, noun)}: ${reason} (${names.join(', ')}${g.count > max ? ` and ${g.count - max} more` : ''})`;
  });
  const rest = groups.slice(REASON_GROUPS_MAX);
  // W-75 item 6: "(1 fund)", never "(1 funds)"
  if (rest.length > 0) shown.push(`and ${countOf(rest.length, 'other reason')} (${countOf(rest.reduce((t, g) => t + g.count, 0), noun)})`);
  return shown.join('; ');
}

/** One of the two category-index paths: missing when the scope has no such row, or when no candidate is judged (each rule is then
 * "not evaluated" with the engine's reasons, each candidate named); a passive row is carried and never judged. */
function categoryPath(rows: readonly CategoryIndexRowOut[], kind: 'fund' | 'sleeve', r: IndexResults): Value<unknown> {
  const what = kind === 'fund' ? 'equity fund' : 'category sleeve';
  if (rows.length === 0) {
    // W-64b L4: no sleeve of two or more funds can exist (every fund held has a known category, none shared by two): the rule does not apply
    const held = r.held ?? [];
    const cats = held.map((f) => f.category);
    if (kind === 'sleeve' && held.length > 0 && cats.every((c) => c !== null && c.trim() !== '') && new Set(cats).size === cats.length) {
      return { kind: 'missing', status: STATUS.NOT_APPLICABLE, reason: 'no category sleeve of two or more active funds in the scope' };
    }
    const anyProxy = r.byIndex.some((e) => e.proxy.choice.kind === 'proxy' && e.proxy.holdings !== null);
    return { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: anyProxy ? `no ${what} of the scope has a company list to compare` : `${NO_PROXY_REASON} for any index, so no ${what} is compared` };
  }
  const candidates = rows.filter(kind === 'fund' ? isFundCandidate : isSleeveCandidate);
  if (!candidates.some((x) => notJudgedWhy(x) === null)) {
    const reason = candidates.length === 0
      ? (kind === 'fund' ? 'no active fund in the scope (every fund is an index fund or ETF)' : 'no category sleeve of two or more active funds in the scope')
      : `no active ${what}${kind === 'sleeve' ? ' of two or more funds' : ''} of the scope could be compared with its category index (${notJudgedList(candidates)})`;
    // W-64 K2: NOT APPLICABLE when the data is there and the rule does not apply to any candidate (none, or each outside the rule);
    // NOT AVAILABLE only when an input is missing (a fund without look-through, an unknown category, no proxy)
    const status = candidates.every(ruleDoesNotApply) ? STATUS.NOT_APPLICABLE : STATUS.NOT_AVAILABLE;
    return { kind: 'missing', status, reason };
  }
  return present([...rows], 'pct', { sources: ['EQUITY_ANALYTICS', 'MF_PERF'], method: `${METHOD} categoryIndexRows (engine/lookthrough/index-proxy.ts); the category index is the documented benchmark's` });
}

function activeShareRowOut(r: ActiveShareRow): IndexActiveShareRowOut {
  const out: IndexActiveShareRowOut = { key: r.key, label: r.label, kind: r.kind, funds: r.funds };
  const a = r.comparison.activeShare;
  const o = r.comparison.overlap;
  if (a.kind === 'value' && o.kind === 'value') {
    out.activeShare = a.v;
    out.overlap = o.v;
    if (a.coverage !== undefined) out.coverage = a.coverage;
    if (r.comparison.unkeyed.book !== null) out.unkeyedShare = r.comparison.unkeyed.book;
  } else out.why = a.kind === 'missing' ? a.reason : o.kind === 'missing' ? o.reason : 'not computed';
  return out;
}

/** W-64 K1: each fund's market value in the scope (OverlapFund.cmv, the engine's), keyed as the index rows are (provider|record);
 * a fund without a present value is left out. Copied, never summed. */
export function fundValuesOf(scope: ScopeLookthrough): Map<string, number> {
  const out = new Map<string, number>();
  for (const f of scope.overlap.funds) if (f.cmv.kind === 'value') out.set(`${f.provider}|${f.sourceKey}`, f.cmv.v);
  return out;
}

/** The index paths alone (observationInputOf adds them). `scopeKey` (the look-through's scope, required) must be the results'
 * scope; `noIndexWhy` says why there are no results, when there are none; `fundValues` (W-64 K1, optional) each fund's market
 * value, read only to order names. */
export function indexMetricsOf(r: IndexResults | undefined, scopeKey: string, noIndexWhy?: string, fundValues?: ReadonlyMap<string, number>): Record<string, Value<unknown>> {
  const all = (status: MissingValue['status'], why: string): Record<string, Value<unknown>> =>
    Object.fromEntries([...INDEX_PATHS, ...INDEX_UNKEYED_PATHS, ...CATEGORY_INDEX_PATHS].map((p) => [p, { kind: 'missing', status, reason: `${p}: ${why}` } satisfies MissingValue]));
  if (r === undefined) return all(STATUS.NOT_AVAILABLE, noIndexWhy ?? 'the caller passed no index results (engine/lookthrough/index-proxy.ts) to the adapter');
  const label = (x: unknown): string => (typeof x === 'string' && x !== '' ? x : 'no scope label');
  // the scope is required: no call skips this check; an empty key matches no result
  if (typeof scopeKey !== 'string' || scopeKey === '' || r.scope !== scopeKey) {
    return all(STATUS.NOT_COMPARABLE, `${SCOPES_DIFFER}: the look-through is of ${label(scopeKey)}; index results: ${label(r.scope)}`);
  }
  const out: Record<string, Value<unknown>> = all(STATUS.NOT_AVAILABLE, 'no result for this index in the caller\'s index results');
  for (const e of r.byIndex) {
    const i = e.proxy.index;
    if (!INDEX_NAMES.includes(i)) continue;
    const c = e.proxy.choice;
    out[indexPath('proxy', i)] = c.kind === 'none'
      ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: c.reason }
      : present({
        index: i, fund: c.fundKey, aumCr: c.aumCr, candidates: c.candidates, ruleVersion: c.ruleVersion,
        asOn: isoOf(e.proxy.asOn) ?? null, footnote: e.proxy.footnote,
      }, 'label', { sources: ['EQUITY_ANALYTICS', 'MF_PERF'], method: `${METHOD} IndexProxy (engine/lookthrough/index-proxy.ts)`, ...(isoOf(e.proxy.asOn) ? { asOf: isoOf(e.proxy.asOn)! } : {}) });
    out[indexPath('overlap', i)] = e.overlap.overlap;
    const u = e.overlap.unkeyed;
    // W-60 item 1: the engine's split, as it is; null on either side (the sides were never known) keeps the overlap's own gap
    out[scopeUnkeyedPath(i)] = u.book !== null && u.proxy !== null
      ? present({ book: u.book, proxy: u.proxy } satisfies IndexScopeUnkeyedOut, 'ratio', { sources: ['EQUITY_ANALYTICS', 'MF_PERF'], method: `${METHOD} IndexComparison.unkeyed of the scope's overlap (engine/lookthrough/index-proxy.ts indexOverlap)` })
      : e.overlap.overlap.kind === 'missing' ? e.overlap.overlap : { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: `${scopeUnkeyedPath(i)}: the engine gives no split of the compared equity` };
    const rows = e.rows.map(activeShareRowOut);
    out[indexPath('activeShare', i)] = c.kind === 'none'
      ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: c.reason.startsWith(NO_PROXY_REASON) ? c.reason : `${NO_PROXY_REASON}: ${c.reason}` }
      : rows.length === 0
        ? { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: e.proxy.holdings === null ? `${i}: the proxy fund has no company list` : `${i}: no equity fund of the scope has a company list` }
        : present(rows, 'pct', { sources: ['EQUITY_ANALYTICS', 'MF_PERF'], method: `${METHOD} activeShareRows (engine/lookthrough/index-proxy.ts); ${e.proxy.footnote}` });
  }
  const cat = categoryIndexRows(r).map((x) => categoryRowOut(x, fundValues, r.held ?? []));
  out[FUNDS_BY_CATEGORY_INDEX] = categoryPath(cat.filter((x) => x.kind === 'fund'), 'fund', r);
  out[SLEEVES_BY_CATEGORY_INDEX] = categoryPath(cat.filter((x) => x.kind === 'sleeve'), 'sleeve', r);
  return out;
}
