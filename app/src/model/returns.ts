// L4 returns results (contract I-31; architecture §6.4, §6.5, §8; docs/DATA_DICTIONARY.md §6 paths `irr.*`,
// `contrib.*`, `perf.portfolio.*`, `de.*`, §7; PRD R-AN-5, R-AN-10, R-HP-2; parity rows E-26 to E-29, E-142, E-147,
// E-148; OD-4, OD-26, D-023 points 3 and 4; KI-006, KI-047, KI-048, KI-049). Types only.
//
// Produced by engine/returns (M3a: xirr.ts, irr-tree.ts, contributions.ts, scope.ts; M3b: portfolio-returns.ts,
// stock-cagr.ts). Consumers: M3b (holdings, performance and Fund IRR outputs), M5b (rules), M7b, M8 (pre and post
// projection) and M13 (validation).
//
// Conventions (MOD-03's decision for I-31, inside architecture §6):
//   - Every return is a Value<number> with unit 'pct', a percent number: an XIRR of 8.79 means 8.79 % a year
//     (actual/365). A contribution is in percentage points ('pp'). A missing return is never 0 % (KI-006).
//   - Coverage: a figure computed over part of its base is a PresentValue with `coverage` (0 to 1, absent when
//     complete) and carries a `ReturnsCoverage` that says what the share is measured on and what was left out, so the
//     footnote can name it ("3Y covers x% of MF value; n funds without a 3Y return excluded").
//   - Status of a missing return, by `XirrGap` (the MissingValue's status is fixed by the gap):
//       no-irr-file, no-flows, no-benchmark    -> NOT AVAILABLE IN SUPPLIED DATA
//       one-sign, one-date, no-solution        -> INSUFFICIENT EVIDENCE (no rate of return exists, KI-047)
//       not-reconciled                         -> INSUFFICIENT EVIDENCE (a scope whose flows do not reconcile to its
//                                                 holdings, OD-4 per scope, Q-57)
//       under-one-year                         -> INSUFFICIENT EVIDENCE (the §6.4 example "XIRR under 12 months";
//                                                 applied only if the M3a financial review adopts it)
//       invalid-benchmark                      -> INVALID SOURCE DATA (the instrument leaves both sides, OD-4)
//   - Scope: every result names the scope it was computed for (model/scope.ts, contract I-45).

import type { DayNumber, Value } from './value.ts';
import type { ClientId, HoldingId } from './ids.ts';
import type { ScopeKey } from './scope.ts';

/** A dated cash flow as the XIRR solver takes it: money paid in negative, money out and closing values positive. */
export type CashFlow = { day: DayNumber; amount: number };

/** Why an XIRR (or a benchmark XIRR) is missing; each gap has one status (header above). */
export type XirrGap =
  | 'no-irr-file'
  | 'no-flows'
  | 'no-benchmark'
  | 'one-sign'
  | 'one-date'
  | 'no-solution'
  | 'not-reconciled'
  | 'under-one-year'
  | 'invalid-benchmark'
  /** CR-0036: a total over holdings whose transactions hold under 90% of its market value (or no share can be measured). */
  | 'under-coverage';

/** One XIRR (E-26: the legacy solver ported as is) over a set of flows. */
export type XirrResult = {
  /** Percent number a year ('pct'). Missing with the status of `gap`. */
  xirr: Value<number>;
  /** Why `xirr` is missing; null when it is present. */
  gap: XirrGap | null;
  /** The flows the figure is computed from: how many, the first and the last day (null when there are none). */
  flows: number;
  firstDay: DayNumber | null;
  lastDay: DayNumber | null;
};

/** What a partial figure covers (the coverage representation of I-31). */
export type ReturnsCoverage = {
  /** Share (0 to 1) of the base that the figure covers; equal to the Value's `coverage`, 1 when complete. */
  share: number;
  /**
   * What the share is measured on: current market value of the scope ('cmv'), the mutual-fund value ('mf-value',
   * D-023 point 3), the direct-equity value ('equity-value', D-023 point 4), or the money paid in ('flows-in').
   */
  basis: 'cmv' | 'mf-value' | 'equity-value' | 'flows-in';
  /** Items in the figure and items left out of it (holdings, funds, stocks or instruments, by the figure). */
  included: number;
  excluded: number;
};

/** The levels of the IRR tree (E-27): the legacy order, portfolio down to instrument. */
export type IrrLevel = 'portfolio' | 'client' | 'asset' | 'product' | 'instrument';

/** One node of the IRR tree: the fund's own XIRR and the benchmark XIRR over the same flows (E-27, E-28). */
export type IrrNode = {
  level: IrrLevel;
  /** Unique within the tree: the path of the node's keys from the portfolio. */
  key: string;
  parentKey: string | null;
  /** As shown: a client's display label, an asset class, a product or an instrument name. Client data. */
  label: string;
  /** The client of a client-level node and of the nodes under it; null at portfolio level. */
  clientId: ClientId | null;
  fund: XirrResult;
  bench: XirrResult;
  /** The benchmark's name, "Blended" when the node's benchmark flows name several, null when they name none. */
  benchmarkName: string | null;
  /** The current holdings the node joins to (client id and instrument); empty for a fully redeemed instrument. */
  holdingIds: HoldingId[];
  /** True for an instrument with flows and no current holding: kept in since-inception totals, footnoted (OD-4). */
  redeemed: boolean;
  /** CR-0089, the view of a distributor: `redeemed` there, and the client still holds the fund, with no distributor of the view. Absent otherwise. */
  heldElsewhere?: true;
  /**
   * W-152: set (and `redeemed` false) on an instrument no holding joins whose name is a similar name of a holding of its
   * client that the join refused (IrrReconciliation.refusedJoins, over the whole review): "not matched to a holding",
   * never "Redeemed". Absent on every other node.
   */
  refusedFor?: HoldingId[];
};

/** How the flows of a scope reconcile to its holdings (OD-4; KI-049). */
export type IrrReconciliation = {
  /**
   * False when the scope's flows do not reconcile to its holdings: every XIRR of the scope is then missing with the
   * gap 'not-reconciled' (INSUFFICIENT EVIDENCE), never a figure. `reasons` says why, in plain sentences.
   */
  reconciled: boolean;
  reasons: string[];
  /** Clients with flows and no holding in the base file: left out of every figure and listed (OD-4). Client data. */
  irrOnlyClients: Array<{ clientLabel: string; flows: number }>;
  /** Redeemed instruments kept in the since-inception totals with a footnote (OD-4; OD-36 for client sheets). */
  redeemed: Array<{ clientId: ClientId; instrumentName: string; flows: number; heldElsewhere?: true }>;
  /** CR-0080: the distributors that a fund still held has flows under and no holding of it is with, where each holding has the flows of its own: they stay
   *  in the fund's line and in the totals of the tree, and are in no holding's figure. Absent when there is none. */
  otherDistributors?: Array<{ clientId: ClientId; instrumentName: string; distributorLabel: string; flows: number }>;
  /** Instruments whose benchmark flows are invalid, excluded from both sides with a footnote (OD-4). */
  invalidBenchmark: Array<{ clientId: ClientId; instrumentName: string; reason: string }>;
  /** Included holdings of the scope with no fund flow in the IRR file. */
  holdingsWithoutFlows: HoldingId[];
  /**
   * W-152 (the Moderator's decisions D147 and D149, under the owner's delegation of 10 Dec 2026; he can overturn them):
   * the scope's holdings without flows (a subset of `holdingsWithoutFlows`) for which the IRR file holds a similar name of
   * their client that the join refused; `irrNames` in the file's order. Data only: the join is not changed. Empty when a
   * join is given to computeScopeReturns.
   */
  refusedJoins: Array<{ holdingId: HoldingId; clientId: ClientId; irrNames: string[] }>;
  /** CR-0089, the view of a distributor: its holdings whose fund's transactions are not in it, as the file has them under another distributor or under
   *  none, or does not tell whose they are; they count as without transactions in the view's totals. Absent when there is none. */
  notInView?: HoldingId[];
  /** W-152: instruments with flows and no holding of the scope that are a similar name of a refused holding (not in `redeemed`). */
  notMatched: Array<{ clientId: ClientId; instrumentName: string; flows: number }>;
};

/**
 * Flows without a distributor (E-142; Q-57): reported on their own "unassigned" line with their share, never spread
 * across distributors.
 */
export type UnassignedFlows = {
  flows: number;
  instruments: number;
  /** The line's share of the scope's money paid in (the sum of its negative fund flows), percent number ('pct'). */
  sharePct: Value<number>;
  fund: XirrResult;
  bench: XirrResult;
};

/** One line of contributors and laggards (E-29): allocation times XIRR, an approximation, not an attribution. */
export type ContributionRow = {
  /** Unique within the list; the holdings of one fund are one line, across folios and plans (CR-0072). */
  key: string;
  label: string;
  holdingIds: HoldingId[];
  /** Market value, Crore. */
  cmv: Value<number>;
  /** Share of the scope's market value ('pct'). */
  allocationPct: Value<number>;
  /** The line's XIRR ('pct'). */
  xirr: Value<number>;
  /** CR-0056: no one XIRR: the XIRRs of the line's folios, as printed. */
  xirrText?: string;
  /** CR-0056: the figure is computed from the base file's rows (engine/returns/rows-xirr.ts): an XIRR, or the absolute return of a line
   * wholly under a year. */
  rowsKind?: 'annual' | 'absolute';
  /** allocationPct x xirr / 100, percentage points ('pp'); summed holding by holding where the line has no one XIRR (CR-0072). */
  contributionPp: Value<number>;
};

/** CR-0036 (item 6): a line ranked on its return against its benchmark. */
export type LaggardRow = Omit<ContributionRow, 'contributionPp'> & {
  /** On the list's one basis (`laggardBasis`): XIRR less benchmark XIRR, or the 3Y return less the category benchmark's ('pp'). */
  againstPp: Value<number>;
  /** CR-0072: the folios have no one figure on the basis: their own gaps, weighted by market value. */
  weighted?: true;
};

export type Contributions = {
  /** Shown with the figures (R-AN-10: the method labelled). */
  method: 'allocation-x-xirr';
  /** Every line with an XIRR, by contribution descending; a holding without an XIRR is left out, never counted as 0 %. */
  rows: ContributionRow[];
  /** Keys of the top five lines by contribution (the legacy contribLag order and ties). */
  contributors: string[];
  /** CR-0036 (item 6): the five lines furthest behind their benchmark, the furthest first; only lines behind it. A line can
   * also be a contributor: the two lists answer different questions. */
  laggards: LaggardRow[];
  /** CR-0072: the one basis every laggard is ranked on: since purchase (XIRR less benchmark XIRR), or over 3 years. */
  laggardBasis: 'xirr' | '3Y';
  /** Lines with a market value that have no return against a benchmark on that basis, so are not ranked as laggards; liquid and overnight
   * funds (`parked`) are left out of the ranking and counted apart. */
  notRanked: number;
  parked: number;
  /** D312: index funds and ETFs, not ranked: their gap to their index is cost and tracking difference. */
  indexFunds: number;
  /** CR-0044: how many of them are funds of funds that hold index funds or ETFs; absent when none is. */
  indexFofs?: number;
  /** Keys of every line with a negative contribution, most negative first. */
  drags: string[];
  /** The all-negative guard: true when no line contributes positively, so no line is called a contributor. */
  allNegative: boolean;
  /**
   * The scope's total market value (every holding of the scope): above zero, exactly zero or below zero. At a total of
   * 0 or below no line has a share of it, so no allocation, contribution or role is given (W-144b; the Moderator's
   * decisions D147 (2) and D149 under the owner's delegation of 10 Dec 2026).
   */
  base: 'positive' | 'zero' | 'negative';
  coverage: ReturnsCoverage;
};

/** The returns of one scope (E-142; R-AN-5): transaction XIRR, benchmark XIRR, the IRR tree and contributors. */
export type ScopeReturns = {
  scope: ScopeKey;
  /** The scope's own XIRR and benchmark XIRR over all its reconciled flows (`irr.portfolio.{fund,bench}`). */
  fund: XirrResult;
  bench: XirrResult;
  tree: IrrNode[];
  reconciliation: IrrReconciliation;
  /**
   * The unassigned line, on the family and advisor scopes. Null on a client scope, and when the file has no DISTRIBUTOR
   * column (no distributor breakdown is shown then).
   */
  unassigned: UnassignedFlows | null;
  contributions: Contributions;
  /** CR-0089: the money paid in, in rupees, of each instrument of which the view has its own distributor's part, by client id and normalised name. */
  paidInOfParts?: Record<string, number>;
};

/** A trailing-return tenor. */
export type ReturnTenor = '1y' | '3y' | '5y';

/**
 * Where a weighted return's inputs come from (D-023 points 3 and 4). One figure uses one primary source; a fund
 * missing there is filled from the next source only when that source has the same as-on date.
 */
export type ReturnsSource = 'uploaded-mf-monitor' | 'embedded-mf-monitor' | 'screener-pack' | 'analyst-price-file';

/**
 * A value-weighted return over current holdings (E-147: MF portfolio 3Y and 5Y; E-148: direct-equity CAGR; the
 * `perf.portfolio.*` and `de.portfolio.*` paths). Label: "weighted average return of current holdings", never the
 * portfolio's realised return. Items without the tenor are left out of the weights and counted in `coverage`.
 */
export type WeightedReturn = {
  scope: ScopeKey;
  tenor: ReturnTenor;
  /** Percent number ('pct'), with `coverage` below 1 when items were left out. */
  value: Value<number>;
  source: ReturnsSource;
  /** The as-on date of the source's figures (of the primary source when `parts` lists several). */
  asOn: Value<DayNumber>;
  coverage: ReturnsCoverage;
  /**
   * Present when the figure is built from more than one source or as-on date (for example Regular and Direct plans
   * read from monitors of different dates): every part with its source, its as-on date and the share of the weights
   * it supplies (0 to 1; the shares sum to 1 within 1e-9). A rendering of such a figure names every part; `source`
   * and `asOn` stay the primary one. A single-source figure has no `parts` (absent, never a one-element list).
   */
  parts?: Array<{ source: ReturnsSource; asOn: Value<DayNumber>; share: number }>;
};

// ---- Portfolio Quants, current (E-132; architecture row "Portfolio Quants"; inputs/mf-screener.md §3, §4; Q-20, Q-51;
// D-026). Additive (A26): engine/returns/quants.ts produces these. Every figure is value-weighted over the funds that
// have it, with `coverage` on the Value (0 to 1, absent when complete); a fund without the metric is left out of the
// weights and counted, never 0.

/** The metrics of a Quants row: 1Y, 3Y and 5Y returns (E-147's sources) and the 3Y risk ratios (MF_RISK). */
export type QuantsMetric = 'r1y' | 'r3y' | 'r5y' | 'alpha' | 'sharpe' | 'sortino' | 'sd' | 'beta' | 'dc';

/** The source and date of one metric group (returns; risk ratios), as deck A notes them. */
export type QuantsSourceNote = { source: string; asOn: Value<DayNumber> };

/** One fund's benchmark for its comparison (PERF-06, PERF-07): the row chosen, or why there is none. */
export type QuantsFundBenchmark =
  | { name: string; r: Partial<Record<'1Y' | '3Y' | '5Y', Value<number>>> }
  | { name: null; why: string };

/** One mutual fund of the scope: its holdings merged by the engine's own scheme key. */
export type QuantsFund = {
  /** The performance engine's scheme key: the vendor key, or `name:<instrument name>` for an unmatched holding. */
  key: string;
  /** W-108d (D146, D153 (1), D154 (3): the Moderator's decisions under the owner's delegation of 10 Dec 2026, he can
   * overturn them): the scheme, the holding's own matcher key (`instrument.vendorKey`, the key mfPlanRead reads), or
   * `name:<instrument name>` for an unmatched holding; never the performance row's key (a Direct-plan holding's row is
   * keyed by its Direct twin) and never parsed from a name. Both plans of one scheme carry the same `scheme`. */
  scheme: string;
  /** D312: an index fund or ETF (index-holding.ts), present only when it is one. */
  indexFund?: true;
  /** W-108d: the plan the figures are READ AT (engine/returns/performance.ts mfPlanRead, the one plan decision): a
   * Direct-only scheme of the Regular block reads 'regular'; a fund with no returns row carries 'regular' when matched,
   * else 'unmatched'. It is NOT the plan held: no view may print it as such. */
  plan: 'regular' | 'direct' | 'direct-no-record' | 'unmatched';
  name: string;
  /** The category label as written on its holdings; null when they give none or give different ones (`categoryWhy`). */
  category: string | null;
  categoryWhy?: string;
  holdingIds: HoldingId[];
  /** The sum of the fund's holdings' market values (Crore); missing when one of them has no value. */
  valueCr: Value<number>;
  /** The fund's share of ALL mutual-fund holdings of the scope, a percent number; missing when the fund's value or the
   * book's total is not known (never a share over a smaller total). */
  sharePct: Value<number>;
  r: Record<'1Y' | '3Y' | '5Y', Value<number>>;
  /** As-on date of the fund's returns (its bucket's block). */
  asOn: Value<DayNumber>;
  benchmark: QuantsFundBenchmark;
};

/** A row of the category table, or the total. */
export type QuantsRow = {
  /** The category label as first written; null on the total row. */
  category: string | null;
  funds: number;
  valueCr: Value<number>;
  sharePct: Value<number>;
  metrics: Record<QuantsMetric, Value<number>>;
  /** Not computed here: score and rank only from the Screener pack (D-026), 3Y Roll from the pack's rolling summary. */
  score: Value<number>;
  rank: Value<number>;
  roll3y: Value<number>;
};

export type PortfolioQuants = {
  scope: ScopeKey;
  funds: QuantsFund[];
  rows: QuantsRow[];
  total: QuantsRow;
  sources: { returns: QuantsSourceNote; risk: QuantsSourceNote | null };
  /** Equity overlap with Nifty 500: not computed here (the overlap engine's piece, A27). */
  overlapNifty500: Value<number>;
  /** PERF-10's "direct equity ... of equity": the direct-equity holdings' value over the equity holdings' value, a
   * percent number (the base is a default awaiting the owner). */
  directEquityShareOfEquity: Value<number>;
};
