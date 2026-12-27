// Portfolio Quants, current (parity rows E-132 and BR-7.2; architecture row "Portfolio Quants" and F8;
// docs/new-build/inputs/mf-screener.md §3, §4; open questions Q-20, Q-51; D-026). Engine only: no screen reads it yet.
//
//   - The book (W-108b; the Moderator's decision D128 (1) under the owner's delegation of 10 Dec 2026, he can overturn it):
//     the holdings of the fund-house book, holding by holding (inMfBook, aggregate/amc.ts: the KI-099 product test and no
//     negative row), so "the mutual fund book" is one set of holdings on every page. A holding outside it is not a fund
//     here even when the performance engine routes it to an MF bucket; a holding of it that the engine routes elsewhere
//     ("Mutual Fund SIF", "Mutual Fund (GIFT City)", "ETF Shares") is a fund with no returns.
//   - Funds: the mutual funds of the scope's Regular performance list (performance.ts computePerformance(...).regular,
//     the MF buckets), merged by the performance engine's own scheme key (the vendor key, or `name:<instrument name>`
//     for an unmatched holding), so a fund two clients hold in the family scope is ONE fund with the summed value. A
//     mutual fund the performance tables leave out for want of a class (leftOut 'mf-class-unknown') is still a mutual
//     fund of the book: it is a fund here, with no returns.
//   - The plan (W-108c; CLAUDE.md rule 3, never another plan's figure; the owner's item 27 of 7 Dec 2026, "Each
//     holding's own plan", KI-398; D128 (3) and D136 (2), the Moderator's decisions under the owner's delegation of
//     10 Dec 2026, he can overturn them): each holding is read at the plan perf.planReads gives it (mfPlanRead, the ONE
//     decision E-147 also takes). A Direct-plan holding is a fund of the Direct twin's key, with that twin's 1Y, 3Y and
//     5Y, as-on date and benchmark from perf.direct's row in the same bucket and group (so a Direct table dated apart
//     from the benchmarks gives "dates differ"); with no Direct record it is a fund of its own with no returns ("no
//     Direct plan of this scheme in the Direct data"), counted in the book and left out of every weight: never the
//     Regular figure. A Direct and a Regular holding of one scheme are two funds; where a row holds both plans, a fund's
//     name is the instrument name of its first holding of that plan. A holding with no plan entry is read as its row.
//   - Value and share: a fund's value is the sum of its holdings' market values at the review's as-on date; its share
//     is that value over the value of ALL mutual-fund holdings of the scope. A holding with no value makes its fund's
//     value missing, and the book's total missing, so every share is missing with the reason: never 0, never a share
//     over a smaller total (the Moderator's ruling for A26).
//   - Category: the category label as written on the fund's holdings, compared with case and spaces ignored; holdings
//     of one fund with different labels give no category (null, with the reason). A default awaiting the owner.
//   - Per category and in total: funds held, value, share, and the value-weighted 1Y, 3Y and 5Y returns (the fund rows'
//     MF_PERF figures, E-147's embedded source) and alpha, Sharpe, Sortino, SD, beta and downside capture from MF_RISK
//     (an argument: it is not an embedded block), each over the funds that have it, with coverage of the row's value:
//     funds at 50%, 30% and 20% with Sharpe 1.0, 0.5 and none give (0.5 x 1.0 + 0.3 x 0.5) / 0.8 = 0.8125 at 80%
//     covered, never 0.65. A row with a fund of unknown value has no weighted figure (its weights are not known).
//   - Not computed here, each a missing value with its reason: the Centricity score and rank (only from the Screener
//     pack, never in the repository, D-026), the 3Y rolling return (the pack's rolling summary), and the equity overlap
//     with Nifty 500 (the overlap engine's piece, A27).
//   - The fund's benchmark (PERF-06, PERF-07): its group's single benchmark row; with several, the row the
//     performance table names for the fund's category (ownBenchmarkName, CR-0036: the one map); else none, "benchmark not
//     identified". An index fund or ETF: its own index, or none (engine/returns/own-index.ts). A fund and a benchmark of different as-on dates are not compared: "dates differ".
//   - Direct equity's share of equity (PERF-10): the direct-equity holdings' value over the value of the holdings of
//     asset class Equity together with the direct-equity holdings (the base is a default awaiting the owner).
// Pure: the performance result, the holdings and the risk table are arguments.

import type { Holding } from '../../model/holding.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { ScopeKey } from '../../model/scope.ts';
import type { DayNumber, Provenance, Unit, Value } from '../../model/value.ts';
import type { PortfolioQuants, QuantsFund, QuantsFundBenchmark, QuantsMetric, QuantsRow } from '../../model/returns.ts';
import type { FundRow, PerfBucket, PerfGroup, PerformanceResult } from './performance.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { isIncluded } from '../aggregate/totals.ts';
import { inMfBook } from '../aggregate/amc.ts';
import { benchKey, ownBenchmarkName } from './performance.ts';
import { ownIndexNotOnFile } from './own-index.ts';
import { indexFundIds, isIndexHolding } from './index-holding.ts';
import { dayToIso } from '../dates.ts';

/** One fund's 3Y risk block as MF_RISK holds it (percent numbers for alpha, SD and downside capture; ratios else). */
export type MfRiskRecord = Partial<Record<'alpha' | 'beta' | 'sd' | 'sharpe' | 'sortino' | 'dc', number | null>> & { cat?: string | null };

/** MF_RISK, keyed by the fund's scheme key (the caller rekeys the block onto MF_PERF's keys, rekeyBlock, KI-052). */
export type MfRiskTable = {
  rows: Readonly<Record<string, MfRiskRecord | undefined>>;
  asOn: Value<DayNumber>;
  sourceIds?: readonly string[];
};

const RISK_METRICS = ['alpha', 'sharpe', 'sortino', 'sd', 'beta', 'dc'] as const;
const RISK_UNIT: Readonly<Record<(typeof RISK_METRICS)[number], Unit>> = { alpha: 'pct', sharpe: 'ratio', sortino: 'ratio', sd: 'pct', beta: 'ratio', dc: 'pct' };
const RETURN_TENOR = { r1y: '1Y', r3y: '3Y', r5y: '5Y' } as const;
const TENORS = ['1Y', '3Y', '5Y'] as const;

export const NOT_COMPUTED = {
  score: 'the Centricity score is read only from the MF Screener data pack loaded in the browser, never kept in the repository; not computed here',
  rank: 'the category rank is read only from the MF Screener data pack loaded in the browser, never kept in the repository; not computed here',
  roll3y: 'the 3Y rolling return comes from the MF Screener data pack\'s rolling summary; not computed here',
  overlap: 'the equity overlap with Nifty 500 is the overlap engine\'s figure (A27); not computed here',
} as const;

/** A category label compared as written, with case and spaces ignored (a default awaiting the owner). */
export function categoryLabelKey(label: string): string {
  return label.toLowerCase().replace(/\s+/g, '');
}

const METHOD = 'Portfolio Quants: value-weighted over the funds with the figure';
/** The performance engine's own words for a Direct-plan holding with no Direct record (performance.ts buildBucket). */
const NO_DIRECT_RECORD = 'no Direct plan of this scheme in the Direct data';

type Acc = { fund: QuantsFund; values: Array<Value<number>> };

function holdingValue(h: Holding | undefined, id: HoldingId): Value<number> {
  if (!h) return missing(STATUS.NOT_AVAILABLE, `holding ${id} is not in the scope`);
  const c = h.cmv;
  if (c.kind === 'missing') return missing(c.status, `the market value of ${h.instrumentName} is not available: ${c.reason}`);
  if (!(c.v >= 0)) return missing(STATUS.INVALID_SOURCE, `the market value of ${h.instrumentName} is negative`);
  return c;
}

function sumValues(values: readonly Value<number>[], what: string): Value<number> {
  let s = 0;
  for (const v of values) {
    if (v.kind === 'missing') return missing(v.status, `${what}: ${v.reason}`);
    s += v.v;
  }
  return present(s, 'cr', { sources: [], method: `${what}: the sum of the holdings' market values` });
}

/** A fund's benchmark refused because both dates are known and differ (W-156: the deck compares it exactly, D112). */
export const BENCH_DATES_DIFFER = 'dates differ: the fund\'s returns and the benchmark\'s are of different as-on dates';

/** The benchmark of one fund in its group (see the header). */
function fundBenchmark(group: PerfGroup, category: string | null, bucket: PerfBucket, fund: FundRow): QuantsFundBenchmark {
  const rows = group.benchmarks;
  // CR-0036 (item 4): an index fund or ETF is read against its own index, or against none
  let row = fund.indexFund ? fund.bench ?? null : rows.length === 1 ? rows[0]! : null;
  if (fund.indexFund && row === null) return { name: null, why: ownIndexNotOnFile(category, fund.name) };
  if (row === null && rows.length === 0) return { name: null, why: 'benchmark not identified: the performance table names no benchmark row for the group' };
  if (row === null) {
    const own = category === null ? null : ownBenchmarkName(bucket.key, category, fund.name); // CR-0036: the one benchmark map
    const want = own === null ? null : benchKey(own);
    row = want === null ? null : rows.find((b) => benchKey(b.name) === want) ?? null;
    // a default awaiting the owner: several rows and none named by the benchmark table for the category
    if (row === null) return { name: null, why: 'benchmark not identified: the group has several benchmark rows and none is the one the benchmark table names for the fund\'s category' };
  }
  const f = bucket.asOn;
  const b = bucket.benchAsOn;
  if (f.kind === 'missing' || b === null || b.kind === 'missing') return { name: null, why: 'dates differ: the as-on date of the fund\'s returns or of the benchmark\'s is not known' };
  if (f.v !== b.v) return { name: null, why: BENCH_DATES_DIFFER };
  const r: Partial<Record<'1Y' | '3Y' | '5Y', Value<number>>> = {};
  for (const t of TENORS) r[t] = row.r[t] ?? missing(STATUS.NOT_AVAILABLE, `no ${t} figure for ${row.name}`);
  return { name: row.name, r };
}

function categoryOf(ids: readonly HoldingId[], byId: ReadonlyMap<HoldingId, Holding>): { category: string | null; why?: string } {
  const labels = ids.map((id) => byId.get(id)?.categoryLabel ?? null);
  const given = labels.filter((l): l is string => l !== null && l.trim() !== '');
  if (given.length === 0) return { category: null, why: 'no category label on the fund\'s holdings' };
  if (given.length < labels.length) return { category: null, why: 'a holding of the fund has no category label' };
  const keys = new Set(given.map(categoryLabelKey));
  if (keys.size > 1) return { category: null, why: `the fund's holdings give different category labels: ${[...new Set(given)].join('; ')}` };
  return { category: given[0]!.trim() };
}

function weighted(members: readonly QuantsFund[], pick: (f: QuantsFund) => number | null, unit: Unit, what: string, prov: Provenance): Value<number> {
  const unknown = members.find((f) => f.valueCr.kind === 'missing');
  if (unknown) return missing(STATUS.NOT_AVAILABLE, `${what}: the value of ${unknown.name} is not available, so the weights are not known`);
  let base = 0;
  let covered = 0;
  let sum = 0;
  for (const f of members) {
    const w = (f.valueCr as { v: number }).v;
    base += w;
    const m = pick(f);
    if (m === null) continue;
    covered += w;
    sum += w * m;
  }
  if (base <= 0) return missing(STATUS.NOT_APPLICABLE, `${what}: no fund with a positive value`);
  if (covered <= 0) return missing(STATUS.NOT_AVAILABLE, `${what}: no fund of the row has the figure`);
  const share = covered / base;
  return present(sum / covered, unit, prov, share < 1 ? { coverage: share } : undefined);
}

/** "x% of value covered", the coverage note of a Quants figure (architecture: "x% of value scored"). */
export function coverageNote(v: Value<number>): string | null {
  if (v.kind === 'missing') return null;
  const c = v.coverage ?? 1;
  return `${(Math.round(c * 10000) / 100).toFixed(2)}% of value covered`;
}

/**
 * C-20a (ticket check 24): the share of the row's value that has a Quants figure, as a percent Value (a figure with no
 * coverage mark is 100), so a view prints it through views/format.ts and multiplies nothing. A missing figure gives its
 * own missing value, reason unchanged. The same coverage coverageNote words.
 */
export function coveragePct(v: Value<number>): Value<number> {
  if (v.kind === 'missing') return v;
  return present((v.coverage ?? 1) * 100, 'pct', { sources: [...v.prov.sources], method: 'the share of the row\'s value that has the figure (Portfolio Quants coverage)' });
}

/**
 * E-132 for one scope. `holdings` are the scope's holdings (those computePerformance was given); `perf` is that
 * call's result; `risk` is MF_RISK keyed by scheme key, or null when it is not supplied (every ratio then missing).
 * `perfCoversMore` (W-53b, section 3): `perf` was computed on MORE holdings than `holdings` (the family's, as the store
 * keeps it) and `holdings` are ALL the included holdings of one scope: each performance row is read for its holdings in
 * `holdings` only, and a row with none of them is not a fund of the scope. The figures are the scheme's and the
 * group's, so the result equals a run on the scope's own tables, with one cautious difference: a group the family's
 * tables give several benchmark rows (categories of other holders placed in it) may leave a fund's benchmark "not
 * identified" where the scope's own tables would give the one row (never another benchmark's figure).
 * Without it, a row's holding outside `holdings` makes its value missing (a guard against a partial scope).
 */
export function portfolioQuants(
  holdings: readonly Holding[],
  perf: PerformanceResult,
  opts: { scope: ScopeKey; risk?: MfRiskTable | null; perfCoversMore?: boolean },
): PortfolioQuants {
  const inScope = holdings.filter(isIncluded);
  const byId = new Map<HoldingId, Holding>(inScope.map((h) => [h.id, h]));
  const accs = new Map<string, Acc>();
  const order: string[] = [];
  let returnsAsOn: Value<DayNumber> | null = null;

  const indexIds = indexFundIds(perf);
  type Made = Omit<QuantsFund, 'key' | 'scheme' | 'plan' | 'name' | 'holdingIds' | 'valueCr' | 'sharePct' | 'category'>;
  const add = (key: string, name: string, ids: readonly HoldingId[], scheme: string, plan: QuantsFund['plan'], make: () => Made): void => {
    const known = accs.get(key);
    const values = ids.map((id) => holdingValue(byId.get(id), id));
    if (known) {
      known.fund.holdingIds.push(...ids);
      known.values.push(...values);
      return;
    }
    const base = make();
    const tracker = ids.some((id) => indexIds.has(id) || (byId.has(id) && isIndexHolding(byId.get(id)!))); // D312
    const fund: QuantsFund = { key, scheme, plan, name, category: null, holdingIds: [...ids], valueCr: missing(STATUS.NOT_AVAILABLE, 'not yet summed'), sharePct: missing(STATUS.NOT_AVAILABLE, 'not yet computed'), ...base, ...(tracker ? { indexFund: true as const } : {}) };
    accs.set(key, { fund, values });
    order.push(key);
  };

  /* W-108b (D128 (1)): the book is the fund-house book, holding by holding (inMfBook): a holding of a performance row that
     is outside it (a government security, a SIF product, NPS, a ULIP, a negative row) is not a holding of a fund here, and a
     row left with none is not a fund. A holding not in `holdings` is kept without perfCoversMore (the guard below). */
  const outsideBook = (id: HoldingId): boolean => {
    const h = byId.get(id);
    return h !== undefined && !inMfBook(h);
  };
  const idsOf = (ids: readonly HoldingId[]): readonly HoldingId[] => ids.filter((id) => !outsideBook(id) && (!opts.perfCoversMore || byId.has(id)));
  /* W-108c: the plan each holding is read at (see the header); no entry: as its row (a result built by hand) */
  const reads = perf.planReads ?? {};
  const directRowOf = (bucketKey: string, twin: string, id: HoldingId): { b: PerfBucket; g: PerfGroup; row: FundRow } | null => {
    for (const b of perf.direct ?? []) {
      if (b.key !== bucketKey) continue;
      for (const g of b.groups) for (const row of g.funds) if (row.plan === 'direct' && row.key === twin && row.holdingIds.includes(id)) return { b, g, row };
    }
    return null;
  };
  /* W-108d (ticket check 28, amendment 1): the scheme of a matched row is its holdings' own matcher key (all holdings of
     one row share it), never the row's key: since W-150 a Direct-plan holding's Regular-list row is keyed by its twin */
  const schemeOf = (ids: readonly HoldingId[], fallback: string): string => byId.get(ids[0]!)?.instrument?.vendorKey ?? fallback;
  const noRecord = (): Made => {
    const none = missing(STATUS.NOT_AVAILABLE, NO_DIRECT_RECORD);
    return { r: { '1Y': none, '3Y': none, '5Y': none }, asOn: missing(STATUS.NOT_AVAILABLE, 'no returns'), benchmark: { name: null, why: NO_DIRECT_RECORD } };
  };
  for (const bucket of perf.regular) {
    if (!bucket.key.endsWith(' MF')) continue;
    if (!bucket.groups.some((g) => g.funds.some((row) => idsOf(row.holdingIds).length > 0))) continue;
    returnsAsOn ??= bucket.asOn;
    for (const g of bucket.groups) {
      for (const row of g.funds) {
        const ids = idsOf(row.holdingIds);
        if (ids.length === 0) continue;
        const regularKey = row.key ?? `name:${row.name}`;
        const mixed = row.holdingIds.some((id) => { const p = reads[id]?.plan; return p === 'direct' || p === 'direct-no-record'; });
        if (!mixed) {
          const cat = categoryOf(ids, byId);
          add(regularKey, row.name, ids, row.key === null ? regularKey : schemeOf(ids, regularKey), row.key === null ? 'unmatched' : 'regular', () => ({ r: tenorsOf(row), asOn: bucket.asOn, benchmark: fundBenchmark(g, cat.category, bucket, row) }));
          continue;
        }
        /* the row holds a Direct-plan holding: each plan is its own fund, read at its own figures */
        const parts = new Map<string, { ids: HoldingId[]; plan: QuantsFund['plan']; make: (pids: readonly HoldingId[]) => ReturnType<typeof noRecord> }>();
        for (const id of ids) {
          const pr = reads[id];
          let key = regularKey;
          let plan: QuantsFund['plan'] = row.key === null ? 'unmatched' : 'regular';
          let make = (pids: readonly HoldingId[]): ReturnType<typeof noRecord> => ({ r: tenorsOf(row), asOn: bucket.asOn, benchmark: fundBenchmark(g, categoryOf(pids, byId).category, bucket, row) });
          if (pr?.plan === 'direct') {
            const d = directRowOf(bucket.key, pr.key, id);
            if (d) {
              key = pr.key;
              plan = 'direct';
              make = (pids) => ({ r: tenorsOf(d.row), asOn: d.b.asOn, benchmark: fundBenchmark(d.g, categoryOf(pids, byId).category, d.b, d.row) });
            } else {
              key = `direct-no-record:${regularKey}`;
              plan = 'direct-no-record';
              make = noRecord;
            }
          } else if (pr?.plan === 'direct-no-record') {
            key = `direct-no-record:${regularKey}`;
            plan = 'direct-no-record';
            make = noRecord;
          }
          const p = parts.get(key);
          if (p) p.ids.push(id);
          else parts.set(key, { ids: [id], plan, make });
        }
        for (const [key, p] of parts) add(key, byId.get(p.ids[0]!)?.instrumentName ?? row.name, p.ids, row.key === null ? regularKey : schemeOf(p.ids, regularKey), p.plan, () => p.make(p.ids));
      }
    }
  }
  for (const x of perf.leftOut) {
    if (x.reason !== 'mf-class-unknown' || !byId.has(x.holdingId) || outsideBook(x.holdingId)) continue;
    const h = byId.get(x.holdingId)!;
    const key = h.instrument?.vendorKey ?? `name:${h.instrumentName}`;
    const none = missing(STATUS.NOT_AVAILABLE, 'the mutual fund is of no known class, so it is not in the performance tables');
    add(key, h.instrumentName, [h.id], key, h.instrument?.vendorKey ? 'regular' : 'unmatched', () => ({
      r: { '1Y': none, '3Y': none, '5Y': none },
      asOn: missing(STATUS.NOT_AVAILABLE, 'no returns'),
      benchmark: { name: null, why: 'benchmark not identified: the mutual fund is of no known class' },
    }));
  }
  /* W-108b (D128 (1)): a holding of the fund-house book that the performance engine routes to no MF bucket ("Mutual Fund
     SIF" to SIF, "Mutual Fund (GIFT City)" by its rule, "ETF Shares" to Direct Equity) is a fund of the book with no
     returns, so the two books are the same holdings. */
  const taken = new Set<HoldingId>();
  for (const a of accs.values()) for (const id of a.fund.holdingIds) taken.add(id);
  for (const h of inScope) {
    if (taken.has(h.id) || !inMfBook(h)) continue;
    const none = missing(STATUS.NOT_AVAILABLE, 'the holding is not in the mutual-fund performance tables, so it has no returns here');
    const key = h.instrument?.vendorKey ?? `name:${h.instrumentName}`;
    add(key, h.instrumentName, [h.id], key, h.instrument?.vendorKey ? 'regular' : 'unmatched', () => ({
      r: { '1Y': none, '3Y': none, '5Y': none },
      asOn: missing(STATUS.NOT_AVAILABLE, 'no returns'),
      benchmark: { name: null, why: 'benchmark not identified: the holding is not in the mutual-fund performance tables' },
    }));
  }

  const funds: QuantsFund[] = order.map((k) => {
    const a = accs.get(k)!;
    a.fund.valueCr = sumValues(a.values, `the value of ${a.fund.name}`);
    const cat = categoryOf(a.fund.holdingIds, byId);
    a.fund.category = cat.category;
    if (cat.why !== undefined) a.fund.categoryWhy = cat.why;
    // a fund merged from groups whose benchmark choice differs keeps the first; its category decides PERF-07 only
    return a.fund;
  });

  const book = sumValues(funds.map((f) => f.valueCr), 'the value of the mutual-fund holdings of the scope');
  const shareOf = (v: Value<number>, what: string): Value<number> => {
    if (book.kind === 'missing') return missing(book.status, `${what}: the mutual-fund book's total is not known (${book.reason})`);
    if (v.kind === 'missing') return missing(v.status, `${what}: ${v.reason}`);
    if (book.v <= 0) return missing(STATUS.NOT_APPLICABLE, `${what}: the mutual-fund book has no positive value`);
    return present((v.v / book.v) * 100, 'pct', { sources: [], method: 'share of all mutual-fund holdings of the scope' });
  };
  for (const f of funds) f.sharePct = shareOf(f.valueCr, `the share of ${f.name}`);

  const risk = opts.risk ?? null;
  const returnsNote = { source: 'MF_PERF', asOn: returnsAsOn ?? missing(STATUS.NOT_AVAILABLE, 'no mutual-fund bucket') };
  const riskNote = risk ? { source: 'MF_RISK', asOn: risk.asOn } : null;
  const dated = (asOn: Value<DayNumber>, sources: readonly string[], what: string): Provenance => ({
    sources: [...sources], method: `${METHOD} (${what})`, ...(asOn.kind === 'value' ? { asOf: dayToIso(asOn.v) } : {}),
  });

  const rowOf = (category: string | null, members: readonly QuantsFund[]): QuantsRow => {
    const metrics = {} as Record<QuantsMetric, Value<number>>;
    for (const [m, t] of Object.entries(RETURN_TENOR) as Array<[QuantsMetric, '1Y' | '3Y' | '5Y']>) {
      metrics[m] = weighted(members, (f) => (f.r[t].kind === 'value' ? f.r[t].v : null), 'pct', `the weighted ${t} return`, dated(returnsNote.asOn, ['MF_PERF'], `${t}, MF_PERF`));
    }
    for (const m of RISK_METRICS) {
      metrics[m] = risk === null
        ? missing(STATUS.NOT_AVAILABLE, 'no risk ratios supplied (MF_RISK, or the Screener pack\'s 3Y risk block)')
        : weighted(members, (f) => {
          const x = risk.rows[f.key]?.[m];
          return typeof x === 'number' && Number.isFinite(x) ? x : null;
        }, RISK_UNIT[m], `the weighted ${m}`, dated(risk.asOn, risk.sourceIds ?? ['MF_RISK'], `${m}, MF_RISK`));
    }
    const value = sumValues(members.map((f) => f.valueCr), category === null ? 'the value of the mutual-fund book' : `the value of ${category}`);
    return {
      category,
      funds: members.length,
      valueCr: value,
      sharePct: shareOf(value, category === null ? 'the book\'s share' : `the share of ${category}`),
      metrics,
      score: missing(STATUS.NOT_AVAILABLE, NOT_COMPUTED.score),
      rank: missing(STATUS.NOT_AVAILABLE, NOT_COMPUTED.rank),
      roll3y: missing(STATUS.NOT_AVAILABLE, NOT_COMPUTED.roll3y),
    };
  };

  const cats = new Map<string, { label: string | null; members: QuantsFund[] }>();
  for (const f of funds) {
    const k = f.category === null ? '' : categoryLabelKey(f.category);
    const c = cats.get(k);
    if (c) c.members.push(f);
    else cats.set(k, { label: f.category, members: [f] });
  }
  const rows = [...cats.values()].map((c) => ({ ...rowOf(c.label, c.members), category: c.label ?? 'Category not known' }));

  return {
    scope: opts.scope,
    funds,
    rows,
    total: rowOf(null, funds),
    sources: { returns: returnsNote, risk: riskNote },
    overlapNifty500: missing(STATUS.NOT_AVAILABLE, NOT_COMPUTED.overlap),
    directEquityShareOfEquity: directEquityShare(inScope, perf),
  };
}

function tenorsOf(row: FundRow): Record<'1Y' | '3Y' | '5Y', Value<number>> {
  const out = {} as Record<'1Y' | '3Y' | '5Y', Value<number>>;
  for (const t of TENORS) out[t] = row.r[t] ?? missing(STATUS.NOT_AVAILABLE, `the table has no ${t} column for this bucket`);
  return out;
}

/** PERF-10's share (see the header): direct equity over the equity holdings, both from the holdings' market values. */
function directEquityShare(inScope: readonly Holding[], perf: PerformanceResult): Value<number> {
  const de = new Set<HoldingId>();
  for (const b of perf.regular) if (b.key === 'Direct Equity') for (const g of b.groups) for (const f of g.funds) for (const id of f.holdingIds) de.add(id);
  const equity = inScope.filter((h) => h.assetClass === 'Equity' || de.has(h.id));
  const deValue = sumValues(equity.filter((h) => de.has(h.id)).map((h) => holdingValue(h, h.id)), 'the value of the direct-equity holdings');
  const eqValue = sumValues(equity.map((h) => holdingValue(h, h.id)), 'the value of the equity holdings');
  if (deValue.kind === 'missing') return deValue;
  if (eqValue.kind === 'missing') return eqValue;
  if (eqValue.v <= 0) return missing(STATUS.NOT_APPLICABLE, 'the scope has no equity holding with a positive value');
  return present((deValue.v / eqValue.v) * 100, 'pct', { sources: [], method: 'direct-equity value over the value of the equity holdings (asset class Equity and direct equity)' });
}
