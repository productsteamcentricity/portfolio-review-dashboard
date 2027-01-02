// The SWOT of section 3, the slide C-14 and the Observations sheet (W-185): observations/swot.ts run on the new build's own
// figures of ONE scope. This module only copies figures into the SWOT's input; every share is the engine's:
//   - the allocation by asset class and the liquidity lines: engine/aggregate/allocation.ts over the scope's holdings (the
//     overview's own functions);
//   - market caps, sectors and companies (shares of the equity sleeve): the scope's equity look-through (component lines);
//   - the overlap pairs and their funds: the scope's OverlapResult; the fund houses above the cap: its AmcConcentration;
//   - the performance tables: the store's PerformanceResult (the Regular list), each fund of the scope against its own
//     category's benchmark (CR-0036: the one benchmark map, FundRow.bench);
//   - the negative contributions: the Contributions of the scope (engine/returns/scope.ts), from the IRR file or, without one,
//     from the base file's XIRRs, as the live page and the contributors' own slide (D213 (5));
//   - each holding's XIRR and benchmark XIRR: the review's one figure (engine/returns/holding-returns.ts, D213).
// The Moderator's decision D211 (d) (under the owner's delegation of 10 Dec 2026; he can overturn it): the SWOT is of the
// scope picked in section 3 when the look-through has it, else of the family, with the section's existing sentence for it.

import type { Holding } from '../model/holding.ts';
import type { ReviewLookthrough, ScopeLookthrough, LookthroughSeries } from '../model/lookthrough.ts';
import type { Review } from '../model/review.ts';
import type { ScopeReturns } from '../model/returns.ts';
import type { Scope } from '../model/scope.ts';
import type { Value } from '../model/value.ts';
import { scopeKeyOf } from '../engine/scope.ts';
import { computeScopeReturns } from '../engine/returns/scope.ts';
import { rowsOnOf } from '../engine/returns/holding-returns.ts';
import type { PerformanceResult } from '../engine/returns/performance.ts';
import { indexFundIds, isIndexHolding } from '../engine/returns/index-holding.ts';
import { isTrackerFundOfFunds } from '../engine/returns/own-index.ts';
import { arbitrageCashLine } from '../engine/lookthrough/block.ts'; // CR-0076
import { flowsOfScope, type ReviewReturns } from '../engine/returns/review-returns.ts';
import { computeAssetAllocation, computeLiquidity } from '../engine/aggregate/allocation.ts';
import { computeTotals, isIncluded } from '../engine/aggregate/totals.ts';
import { isDirectEquityProduct } from '../engine/match/resolve-holdings.ts';
import { isCommodityHolding } from '../engine/classify/commodity.ts';
import { profileNameOf } from './profile-choice.ts'; // CR-0037
import { formatDay } from '../engine/dates.ts';
import { sleeveXirr } from '../engine/returns/sleeve-xirr.ts';
import { swotOf, swotShown, type SwotBook, type SwotHolding, type SwotMode, type SwotPerfBucket, type SwotResult, type SwotShares, type SwotShown, type SwotWeight } from '../observations/swot.ts';
import { LOOKTHROUGH_FAILED_LEAD, NO_LOOKTHROUGH_LEAD } from './observations-vm.ts';
import { glanceOf, glanceShown, type GlanceBook, type GlanceResult, type GlanceShown } from '../observations/glance.ts';

export type SwotInputs = {
  review: Pick<Review, 'asOn' | 'holdings' | 'clients' | 'distributors'>;
  lookthrough: { result: ReviewLookthrough | null; error: string | null };
  scopeKey: string;
  performance: PerformanceResult | null;
  irrReturns: ReviewReturns | null;
  mode: SwotMode;
  /** The risk profile chosen for the review (an index of IPS_PROFILES); left out or null: none, and the glance names none. */
  profile?: number | null;
};

export type SwotVM = {
  /** The I-45 key of the scope the boxes are of. */
  scopeKey: string;
  /** D211 (d): the sentence when the boxes are the family's in place of the scope picked; null otherwise. */
  familyOnly: string | null;
  result: SwotResult;
  shown: SwotShown;
  /** What the boxes rest on, and the as-on date. */
  footnote: string;
};

export const SWOT_FAMILY_ONLY = 'The SWOT below is drawn for the family only.';
export const SWOT_BASIS = 'The four boxes rest on the portfolio\'s allocation, liquidity and returns, the look-through of the funds and shares, their overlap, the fund-house shares, the performance tables and, where supplied, the transaction history';

const num = (v: Value<number>): number | null => (v.kind === 'value' && Number.isFinite(v.v) ? v.v : null);
const components = (s: LookthroughSeries): SwotWeight[] =>
  s.lines.filter((l) => l.kind === 'component').flatMap((l) => { const p = num(l.pct); return p === null ? [] : [{ k: l.label, pct: p }]; });
const largestFirst = (xs: SwotWeight[]): SwotWeight[] => xs.slice().sort((a, b) => b.pct - a.pct);
const sharesIn = (e: ScopeLookthrough['equity']): SwotShares => ({ mcap: components(e.marketCap), sectors: largestFirst(components(e.sectors)), stocks: largestFirst(components(e.companies)) });
/** The equity a scope's sentences read; CR-0076: with the shares alone beside it where arbitrage funds are held, and none where only their
 * cash is left (nothing is then said about sizes, sectors or stocks). */
function equityOf(scope: ScopeLookthrough | null): SwotBook['equity'] {
  if (!scope || scope.equity.contributors.length === 0) return null;
  const alone = scope.arbitrage?.sharesAlone, cash = alone ? arbitrageCashLine(scope.equity) : null;
  if (!alone || !cash) return sharesIn(scope.equity);
  return alone.exposure.kind === 'missing' ? null : { ...sharesIn(scope.equity), beside: { cash: num(cash.pct) ?? 0, onShares: sharesIn(alone) } };
}

/** A holding's XIRR and benchmark XIRR, percent numbers, as the SWOT and the glance read them: ONE place, so the source of a
 * holding's XIRR can be changed here alone (null when missing). */
export function holdingXirr(h: Pick<Holding, 'xirr' | 'bmXirr'>): { xirr: number | null; bmXirr: number | null } {
  return { xirr: num(h.xirr), bmXirr: num(h.bmXirr) };
}

export function swotHoldingOf(h: Holding): SwotHolding {
  const ref = h.instrument;
  const matched = !!ref && ref.vendorKey !== undefined;
  const cls = ref?.productClass;
  return {
    name: h.instrumentName,
    asset: h.assetClass ?? (h.assetLabel || 'Other'),
    product: h.product,
    category: h.categoryLabel ?? '',
    cmv: num(h.cmv) ?? 0,
    ...holdingXirr(h),
    ...(h.folioLines && !h.returnsAsLoaded && !h.fromRows ? { lines: h.folioLines.map((l) => ({ cmv: num(l.cmv) ?? 0, ...holdingXirr(l) })) } : {}), // CR-0056
    src: matched && (cls === 'MF' || cls === 'ETF') ? 'MF' : matched && cls === 'PMS' ? 'PMS' : matched && cls === 'AIF' ? 'AIF' : null,
    share: isDirectEquityProduct(h.product),
    indianIsin: cls === 'EQUITY' && /^IN[E9]/i.test(String(ref?.isin ?? '').trim()),
    commodity: isCommodityHolding({ assetLabel: h.assetLabel, name: h.instrumentName, category: h.categoryLabel, product: h.product }),
  };
}

function perfOf(perf: PerformanceResult | null, ids: ReadonlySet<string>): SwotPerfBucket[] | null {
  if (!perf) return null;
  const tenors = ['1Y', '3Y', '5Y'] as const;
  const rOf = (r: Partial<Record<string, Value<number>>>) => {
    const o: Partial<Record<'1Y' | '3Y' | '5Y', number>> = {};
    for (const t of tenors) { const v = r[t]; const n = v ? num(v) : null; if (n !== null) o[t] = n; }
    return o;
  };
  return perf.regular.map((bk) => ({
    cols: bk.cols,
    // CR-0036 (item 4): each fund against its own category's benchmark, so a group of several categories is read fund by fund
    groups: bk.groups.flatMap((g) => g.funds.map((f0) => ({
      // CR-0018: a PMS or AIF row of another date than its table is not compared (the live otherDate)
      funds: [f0].filter((f) => f.ownAsOn === undefined && f.holdingIds.some((id) => ids.has(id))).map((f) => ({ name: f.name, r: rOf(f.r), ...(f.indexFund ? { indexFund: true as const } : {}) })),
      bench: f0.bench ? { name: f0.bench.name, r: rOf(f0.bench.r) } : null,
    }))),
  }));
}

function dragsOf(irr: ReviewReturns | null, key: string, review: Pick<Review, 'holdings' | 'clients' | 'distributors'> & Partial<Pick<Review, 'asOn' | 'rowsOn' | 'rowsShort'>>): SwotBook['drags'] {
  const s = irr ? irr.scopes.find((x) => x.key === key)?.result : baseResultOf(key, review);
  if (!s) return null;
  const c = s.contributions;
  return c.drags.flatMap((k) => {
    const row = c.rows.find((r) => r.key === k);
    const x = row ? num(row.xirr) : null, p = row ? num(row.contributionPp) : null;
    return row && p !== null ? [{ name: row.label, xirr: x, contribution: p }] : [];
  });
}

/** Without an IRR file: the scope's contributions from the base file's XIRRs (as views/returns.ts buildBaseContributionsVM). */
function baseResultOf(key: string, review: Pick<Review, 'holdings' | 'clients' | 'distributors'> & Partial<Pick<Review, 'asOn' | 'rowsOn' | 'rowsShort'>>): ScopeReturns | null {
  const scopes: Scope[] = [{ kind: 'family' }, ...review.clients.map((c): Scope => ({ kind: 'client', clientIds: [c.id] })),
    ...review.distributors.map((d): Scope => ({ kind: 'advisor', distributorIds: [d.id] }))];
  const scope = scopes.find((x) => scopeKeyOf(x) === key);
  return scope ? computeScopeReturns(scope, null, review.holdings, { rowsOn: rowsOnOf(review) }) : null;
}

/** CR-0028 (KI-535): each asset sleeve of the scope by the sleeve rule (engine/returns/sleeve-xirr.ts), in the holdings' order. */
function sleevesOf(holdings: readonly Holding[], irr: ReviewReturns | null, key: string): NonNullable<SwotBook['sleeves']> {
  const by = new Map<string, Holding[]>();
  for (const h of holdings) { const a = swotHoldingOf(h).asset; const g = by.get(a); if (g) g.push(h); else by.set(a, [h]); }
  const out: Record<string, { cmv: number; xirr: number | null; bmXirr: number | null; coverage: number | null }> = {};
  const flows = flowsOfScope(irr, key);
  for (const [a, hs] of by) {
    const s = sleeveXirr(hs, flows);
    out[a] = { cmv: hs.reduce((x, h) => x + (num(h.cmv) ?? 0), 0), xirr: num(s.fund), bmXirr: num(s.bench), coverage: s.one ? null : s.coverage };
  }
  return out;
}

/** The SWOT input of one scope: the scope's own figures, or null for a scope the caller must say is the family's. */
export function swotBookOf(inp: Omit<SwotInputs, 'mode'>, scope: ScopeLookthrough | null): SwotBook | null {
  const ids = scope ? new Set<string>(scope.basis.holdingIds) : null;
  const holdings = inp.review.holdings.filter((h) => isIncluded(h) && (ids === null || ids.has(h.id)));
  const totals = computeTotals(holdings);
  const total = num(totals.cmv);
  if (total === null) return null;
  const indexIds = indexFundIds(inp.performance); // D312
  const alloc = computeAssetAllocation(holdings, totals);
  const assets = alloc.assets.flatMap((a) => { const p = num(a.line.pct); return p === null ? [] : [{ k: a.line.label, pct: p }]; });
  const liq = computeLiquidity(holdings, totals).lines.flatMap((l) => { const p = num(l.pct); return p === null ? [] : [{ k: l.label, pct: p }]; });
  const ov = scope && scope.overlap.unavailable === null ? scope.overlap : null;
  const label = (i: number): string => ov?.funds.find((f) => f.index === i)?.label ?? '';
  return {
    holdings: holdings.map((h) => (isIndexHolding(h) || indexIds.has(h.id) ? { ...swotHoldingOf(h), indexFund: true, ...(isTrackerFundOfFunds(h.categoryLabel, h.instrumentName) ? { indexFof: true } : {}) } : swotHoldingOf(h))),
    totalCmv: total,
    assets,
    liquidity: liq.length ? liq : null,
    equity: equityOf(scope),
    overlapPairs: ov ? ov.pairs.flatMap((p) => { const v = num(p.pct); return v === null ? [] : [{ a: label(p.a), b: label(p.b), pct: v, i: p.a, j: p.b }]; })
      .sort((x, y) => x.i - y.i || x.j - y.j).map(({ a, b, pct }) => ({ a, b, pct })) : null,
    amcBreaches: scope ? scope.amc.houses.flatMap((h) => { const p = num(h.pct); return h.breach === true && p !== null ? [{ k: h.name, pct: p }] : []; }) : [],
    perf: perfOf(inp.performance, new Set(holdings.map((h) => h.id))),
    drags: dragsOf(inp.irrReturns, scope ? scope.basis.key : 'family', inp.review),
    sleeves: sleevesOf(holdings, inp.irrReturns, scope ? scope.basis.key : 'family'),
  };
}

/** The SWOT of the scope picked, in the mode; null when the scope has no total market value to share out. */
export function swotVM(inp: SwotInputs): SwotVM | null {
  const lt = inp.lookthrough;
  const own = lt.result?.scopes.find((s) => s.basis.key === inp.scopeKey) ?? null;
  const family = own ?? lt.result?.scopes.find((s) => s.basis.key === 'family') ?? null;
  const scope = own ?? family;
  const book = swotBookOf(inp, scope);
  if (!book) return null;
  const scopeKey = scope ? scope.basis.key : 'family';
  let familyOnly: string | null = null;
  if (scopeKey !== inp.scopeKey) familyOnly = SWOT_FAMILY_ONLY;
  if (!lt.result) familyOnly = `${inp.scopeKey === 'family' ? '' : `${SWOT_FAMILY_ONLY} `}${lt.error !== null ? `${LOOKTHROUGH_FAILED_LEAD} ${lt.error}` : NO_LOOKTHROUGH_LEAD}`;
  const result = swotOf(book);
  const asOn = inp.review.asOn.kind === 'value' ? `, as on ${formatDay(inp.review.asOn.v)}` : '';
  return { scopeKey, familyOnly, result, shown: swotShown(result, inp.mode), footnote: `${SWOT_BASIS}${asOn}.` };
}

// ---------------------------------------------------------------------------------------------------------------
// W-185 addition: "Portfolio at a glance" (observations/glance.ts), the live page's Current Portfolio sentences, for the same
// scope as the SWOT (D211 (d)); a sentence an observation card shown for that scope already states is dropped (`dropped`).

export type GlanceVM = { scopeKey: string; familyOnly: string | null; result: GlanceResult; shown: GlanceShown; /** a sentence shown reads the look-through (market caps, debt averages) */ readsLookthrough: boolean };

export function glanceBookOf(inp: Omit<SwotInputs, 'mode'>, scope: ScopeLookthrough | null): GlanceBook | null {
  const ids = scope ? new Set<string>(scope.basis.holdingIds) : null;
  const holdings = inp.review.holdings.filter((h) => isIncluded(h) && (ids === null || ids.has(h.id)));
  const totals = computeTotals(holdings);
  const total = num(totals.cmv);
  if (total === null) return null;
  const assets = computeAssetAllocation(holdings, totals).assets.flatMap((a) => { const p = num(a.line.pct); return p === null ? [] : [{ k: a.line.label, pct: p }]; });
  const products = new Map<string, number>();
  for (const h of holdings) products.set(h.product, (products.get(h.product) ?? 0) + (num(h.cmv) ?? 0));
  const liq = computeLiquidity(holdings, totals).lines.flatMap((l) => { const p = num(l.pct); return p === null ? [] : [{ k: l.label, pct: p }]; });
  const eq = equityOf(scope), sizes = eq?.beside?.onShares.mcap.length === 0 ? null : eq; // CR-0076: that cash is no size
  const debt = scope && scope.debt.contributors.length > 0 ? scope.debt : null;
  const amc = scope && scope.amc.capPct !== null && scope.amc.bookHoldings > 0 ? scope.amc : null;
  const ng = amc?.notGiven ?? null;
  return {
    profile: profileNameOf(inp.profile),
    assets, products: [...products].map(([k, cmv]) => ({ k, cmv })), totalCmv: total,
    mcap: sizes ? sizes.mcap : null, ...(sizes?.beside ? { mcapBeside: { cash: sizes.beside.cash, onShares: sizes.beside.onShares.mcap } } : {}),
    debt: debt ? { ytm: num(debt.ytm.value), modDur: num(debt.modifiedDuration.value), highGradePct: components(debt.ratings).filter((r) => /sov|aaa|a1\+/i.test(r.k)).reduce((s, r) => s + r.pct, 0) } : null,
    amc: amc ? {
      capPct: amc.capPct!,
      houses: amc.houses.flatMap((h) => { const p = num(h.pct); return p === null ? [] : [{ name: h.name, pct: p, breach: h.breach === true }]; }),
      notGiven: ng && ng.holdingIds.length > 0 && num(ng.pct) !== null ? { count: ng.holdingIds.length, pct: num(ng.pct)!, capSafe: ng.capSafe } : null,
    } : null,
    liquidity: liq.length ? liq : null,
  };
}

/** The glance of the scope picked, in the mode, with the rules whose cards are shown for that scope (their sentences drop). */
export function glanceVM(inp: SwotInputs, shownRules: ReadonlySet<string>): GlanceVM | null {
  const lt = inp.lookthrough;
  const own = lt.result?.scopes.find((s) => s.basis.key === inp.scopeKey) ?? null;
  const scope = own ?? lt.result?.scopes.find((s) => s.basis.key === 'family') ?? null;
  const book = glanceBookOf(inp, scope);
  if (!book) return null;
  const scopeKey = scope ? scope.basis.key : 'family';
  let familyOnly: string | null = scopeKey !== inp.scopeKey ? GLANCE_FAMILY_ONLY : null;
  if (!lt.result) familyOnly = `${inp.scopeKey === 'family' ? '' : `${GLANCE_FAMILY_ONLY} `}${lt.error !== null ? `${LOOKTHROUGH_FAILED_LEAD} ${lt.error}` : NO_LOOKTHROUGH_LEAD}`;
  const result = glanceOf(book);
  const shown = glanceShown(result, inp.mode, shownRules);
  const readsLookthrough = book.mcap !== null || result.asset.some((x) => x.id === 'A2');
  return { scopeKey, familyOnly, result, shown, readsLookthrough };
}

export const GLANCE_FAMILY_ONLY = 'The portfolio at a glance is drawn for the family only.';
