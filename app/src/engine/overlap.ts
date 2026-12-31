// The overlap of the funds of one scope (parity row E-40; KI-041, KI-030; contract I-33 OverlapResult, OverlapSelection).
// Pure: the scope's holdings with their look-through records come in.
//
// The definition is the live page's (07_engine.js, "OVERLAP MATRIX"), kept as it is: the overlap of two funds is the sum,
// over the companies both hold, of the SMALLER of the two weights. Each weight is the one the source reports, a share of the
// WHOLE fund: never re-based to what the source lists, nor to the equity sleeve of a hybrid scheme. Lines of 0 or less and
// lines that name no company (cash, repo, "Others") are left out. The figure is rounded to two decimals, and 99.5 or more
// reads 100: two funds on one index differ by a few hundredths.
//
// A fund is one portfolio record, whatever the number of rows that hold it. A share held directly is no fund, and a fund
// without a company list is never shown at 0%: it is not in the matrix, and OverlapResult.notCovered (overlapNotCovered())
// lists it with its reason.
//
// CR-0076 (D491): an arbitrage fund is in no overlap, with a company list or without ("Leave them out", the owner, 30 Dec 2026): its
// shares are hedged and count as cash. notCovered lists it under its own code; withoutCompanyList() is the list without it.
//
// Differences from the live page, each in tests/parity/lookthrough-ledger.json:
//   - companies are told apart by ISIN where the stock reference has one (KI-041), an overseas company is not its Indian
//     namesake, and the source's line "Others" is not a company two funds have in common;
//   - an overlap never reads above 100: the live page shows up to 100.14, because the source lists a little
//     more than 100% of some index funds (KI-350);
//   - an equity scheme with a commodity word in its name has a company list, so it is in the matrix (KI-343);
//   - a holding of zero or negative value is not held, so it brings no fund into the matrix and leaves none out of it
//     (KI-348); the equity look-through lists it with its reason.

import type { Holding } from '../model/holding.ts';
import type { ClientId, DistributorId } from '../model/ids.ts';
import type { LookthroughExclusion, OverlapFund, OverlapPair, OverlapResult, OverlapSelection } from '../model/lookthrough.ts';
import type { MissingValue, Provenance, Value } from '../model/value.ts';
import { STATUS } from '../model/status.ts';
import { missing, present } from './value.ts';
import { sourcesOf } from './aggregate/totals.ts';
import { nameKey } from './match/normalize.ts';
import { isShareHolding } from './match/resolve-holdings.ts';
import { exclusionReason } from './lookthrough/provider.ts';
import { isArbitrageHolding } from './lookthrough/arbitrage.ts';
import type { Item } from './lookthrough/block.ts';

/** From this overlap on, two portfolios are the same one (the live page's rule). */
export const SAME_PORTFOLIO_PCT = 99.5;

/** Product classes of data/refdata/PRODUCT_CLASS_RULES.json that are no fund, so no overlap is missing for them. Any other class
 * without data (SIF, GIFT City and offshore funds, a class added later) is listed as not covered. */
export const CLASSES_NOT_FUNDS: ReadonlySet<string> = new Set([
  'US-dollar bonds (through LRS)', 'Rupee bonds and NCDs', 'Fixed deposits', 'REITs and InvITs', 'Unlisted shares', 'P2P lending',
]);

/** Company key to weight in the whole fund, percent number. */
type Weights = ReadonlyMap<string, number>;

/** The companies of a holding's record; null when it is no fund, an arbitrage fund, or has no company of positive weight. */
function weightsOf(x: Item): Weights | null {
  if (x.lt.provider === 'direct-equity' || x.lt.sourceKey === null || !x.lt.equity || isArbitrageHolding(x)) return null;
  const out = new Map<string, number>();
  for (const c of x.lt.equity.companies) if (c.pct > 0) out.set(c.key, (out.get(c.key) ?? 0) + c.pct);
  return out.size > 0 ? out : null;
}

/**
 * The funds the scope holds that belong to the equity look-through and have no company list, in review order, each with its
 * reason: not in the matrix, and never at 0%. One entry per holding. Shares, bonds, deposits, REITs and gold are no such
 * funds; a holding of zero or negative value is not held. (A fund the source lists in part is in the matrix, its overlaps then
 * being the least they can be: KI-030, OverlapFund.listedPct.) CR-0076: an arbitrage fund is here with its own code and reason,
 * left out by rule, whatever its record holds.
 */
export function overlapNotCovered(items: readonly Item[]): LookthroughExclusion[] {
  const out: LookthroughExclusion[] = [];
  for (const x of items) {
    if (!(x.cmv > 0) || !x.lt.expected.includes('equity') || isShareHolding(x.h) || x.lt.provider === 'direct-equity' || weightsOf(x)) continue;
    if (isArbitrageHolding(x)) { out.push({ holdingId: x.h.id, code: 'arbitrage-fund', cmv: x.h.cmv, reason: exclusionReason('arbitrage-fund', 'equity', null) }); continue; }
    const e = x.lt.exclusions.find((y) => y.sleeve === 'equity');
    if (e?.code === 'class-without-data' && CLASSES_NOT_FUNDS.has(e.detail ?? '')) continue;
    out.push({
      holdingId: x.h.id, code: e?.code ?? 'sleeve-not-in-analytics', cmv: x.h.cmv,
      reason: e ? exclusionReason(e.code, e.sleeve, e.detail) : 'The analytics of this scheme name no company',
    });
  }
  return out;
}

/** The funds of `notCovered` that have no company list: without the arbitrage funds, which are left out by rule (CR-0076). A count or
 * a sentence of "funds without a company list" reads this. */
export const withoutCompanyList = (notCovered: readonly LookthroughExclusion[]): LookthroughExclusion[] => notCovered.filter((e) => e.code !== 'arbitrage-fund');

/** Where a holding's record comes from: an analytics block or an upload. */
const recordSources = (x: Item): string[] => x.lt.resolvedPct.prov?.sources ?? [];

type Entry = { items: Item[]; weights: Weights };

const distinct = <T>(xs: ReadonlyArray<T | null>): T[] => [...new Set(xs.filter((x): x is T => x !== null))];

/**
 * W-71: the base of a fund's weight (DIV-03's "fund weights"; the rule bank names no base). DEFAULT AWAITING THE OWNER: the fund's
 * market value as a percent of the scope's total market value (ScopeBasis.cmv, the denominator of every weight of the scope and the
 * total of the holdings sheet's Allocation % column). The other simple option: a percent of the equity funds looked through.
 */
export const FUND_WEIGHT_BASE_DEFAULT = 'a fund\'s weight is its market value as a percent of the scope\'s total market value';
/** Decimals of a fund's weight: judged and printed at this precision (the display rule's two decimals). */
export const FUND_WEIGHT_DECIMALS = 2;
const WEIGHT_SCALE = 10 ** FUND_WEIGHT_DECIMALS;

/** W-163 (D193): the two fixed parts of a missing fund weight's reason, "the weight of <fund> in the scope is not available:
 * <why>", exported so that the deck's form (views/lookthrough.ts deckScopeReason) compares the engine's own words. */
export const FUND_WEIGHT_REASON = { head: 'the weight of ', mid: ' in the scope is not available: ' } as const;
/** The fund's weight in its scope, or why there is none (never 0): see FUND_WEIGHT_BASE_DEFAULT. */
function weightOf(e: Entry, label: string, total: Value<number> | undefined, prov: Provenance): Value<number> {
  const no = (status: MissingValue['status'], why: string): MissingValue => missing(status, `${FUND_WEIGHT_REASON.head}${label}${FUND_WEIGHT_REASON.mid}${why}`, prov);
  if (total === undefined) return no(STATUS.NOT_AVAILABLE, 'the scope\'s total market value was not given to the overlap engine');
  if (total.kind === 'missing') return no(total.status, `the scope's total market value is not available: ${total.reason}`);
  const t = total.v;
  if (!Number.isFinite(t)) return no(STATUS.NOT_AVAILABLE, 'the scope\'s total market value is not a finite number');
  if (t === 0) return no(STATUS.NOT_APPLICABLE, 'the scope\'s total market value is 0');
  if (t < 0) return no(STATUS.NOT_APPLICABLE, 'the scope\'s total market value is negative');
  // a holding of the fund without a market value: the fund's value is not known (Item.cmv reads it as 0, which is never used here)
  const gap = e.items.find((x) => x.h.cmv.kind !== 'value');
  if (gap && gap.h.cmv.kind === 'missing') return no(gap.h.cmv.status, `the market value of its holding ${String(gap.h.id)} is missing: ${gap.h.cmv.reason}`);
  const v = e.items.reduce((s, x) => s + x.cmv, 0);
  if (!Number.isFinite(v)) return no(STATUS.NOT_AVAILABLE, 'its market value is not a finite number');
  if (v <= 0) return no(STATUS.NOT_APPLICABLE, `its market value is ${v === 0 ? '0' : 'negative'}`);
  if (v > t) return no(STATUS.NOT_COMPARABLE, 'its market value is above the scope\'s total market value (a holding of the scope has a negative market value)');
  return present(Math.round((v / t) * 100 * WEIGHT_SCALE) / WEIGHT_SCALE, 'pct', prov);
}

/** A PMS or AIF strategy: the matcher's class, else the base file's product label (as insights/next-adapter.ts productOf). */
const isStrategy = (h: Holding): boolean => {
  const pc = h.instrument && h.instrument.resolution.confidence !== 'unmatched' ? h.instrument.productClass : null;
  return pc ? pc === 'PMS' || pc === 'AIF' : /\bpms\b|portfolio management|\baif\b|alternative/i.test(h.productLabel ?? '');
};

function fundOf(e: Entry, index: number, total: Value<number> | undefined): OverlapFund {
  const first = e.items[0]!;
  const holdings: Holding[] = e.items.map((x) => x.h);
  const prov = (method: string): Provenance => ({ sources: [...sourcesOf(holdings), ...recordSources(first)], method });
  let listed = 0;
  for (const w of e.weights.values()) listed += w;
  const weightProv = prov(`engine: the market value of the holdings of this fund as a percent of the scope's total market value, rounded to ${FUND_WEIGHT_DECIMALS} decimals (${FUND_WEIGHT_BASE_DEFAULT})`);
  return {
    index, sourceKey: first.lt.sourceKey!, label: first.h.instrumentName, provider: first.lt.provider, asOn: first.lt.asOn,
    holdingIds: holdings.map((h) => h.id),
    clientIds: distinct<ClientId>(holdings.map((h) => h.clientId)),
    distributorIds: distinct<DistributorId>(holdings.map((h) => h.distributorId)),
    cmv: present(e.items.reduce((s, x) => s + x.cmv, 0), 'cr', prov('engine: sum of the market values of the holdings of this fund')),
    companies: e.weights.size,
    listedPct: present(listed, 'pct', prov('engine: sum of the weights of the companies the source lists, as a share of the whole fund')),
    weightPct: weightOf(e, first.h.instrumentName, total, weightProv),
    /* W-85: the route of any holding of the record (two holdings of one record can carry different asset classes) */
    hybrid: e.items.some((x) => x.lt.expected.includes('equity') && x.lt.expected.includes('debt')),
    ...(holdings.some(isStrategy) ? { strategy: true as const } : {}),
  };
}

/** The sum over common companies of the smaller weight, and how many companies that is. */
function common(a: Weights, b: Weights): { sum: number; companies: number } {
  let sum = 0;
  let companies = 0;
  for (const [k, w] of a) {
    const v = b.get(k);
    if (v === undefined) continue;
    sum += Math.min(w, v);
    companies++;
  }
  return { sum, companies };
}

/** Two decimals, and 100 from 99.5 on: no pair reads above 100. */
const overlapPct = (sum: number): number => (sum >= SAME_PORTFOLIO_PCT ? 100 : Math.round(sum * 100) / 100);

/** CR-0076: the reason where the arbitrage funds are what leaves fewer than two funds to compare. */
export const NO_PAIR_ARBITRAGE = 'arbitrage funds are left out, and fewer than two other funds with equity are held';
/** A fund held by several holders or bought twice is one fund, also when it has no record. */
const fundName = (h: Holding): string => h.instrument?.vendorKey ?? nameKey(h.instrumentName);

/** Why there is no pair: too few funds with a company list, or too few funds. Where it is the arbitrage funds that make them too few,
 * it says so (CR-0076). */
function noPair(items: readonly Item[], funds: number): MissingValue {
  if (items.length === 0) return missing(STATUS.NOT_APPLICABLE, 'the scope has no included holding');
  const all = overlapNotCovered(items);
  const names = (es: readonly LookthroughExclusion[]): number => {
    const ids = new Set(es.map((e) => e.holdingId));
    return new Set(items.filter((x) => ids.has(x.h.id)).map((x) => fundName(x.h))).size;
  };
  const without = names(withoutCompanyList(all));
  if (funds + without >= 2) return missing(STATUS.NOT_AVAILABLE, 'fewer than two funds of the scope have a company list');
  return funds + names(all) >= 2
    ? missing(STATUS.NOT_APPLICABLE, NO_PAIR_ARBITRAGE)
    : missing(STATUS.NOT_APPLICABLE, 'the scope holds fewer than two funds with equity');
}

/** The overlap of the funds held by a scope: `items` are its included holdings in review order (engine/lookthrough itemsOf);
 * `scopeTotal` the scope's total market value (ScopeBasis.cmv), the base of each fund's weight (W-71). Without it every
 * weight is missing, naming why. */
export function computeOverlap(items: readonly Item[], scopeTotal?: Value<number>): OverlapResult {
  const entries = new Map<string, Entry>();
  for (const x of items) {
    const weights = weightsOf(x);
    if (!weights) continue;
    const key = `${x.lt.provider}|${x.lt.sourceKey}`;
    const e = entries.get(key);
    if (e) e.items.push(x);
    else entries.set(key, { items: [x], weights });
  }
  const list = [...entries.values()];
  const prov: Provenance = { sources: [...new Set(list.flatMap((e) => recordSources(e.items[0]!)))], method: 'engine: sum over the companies in common of the smaller weight, each as its source reports it in the whole fund; 99.5 or more reads 100' };
  const pairs: OverlapPair[] = [];
  for (let a = 0; a < list.length; a++) {
    for (let b = a + 1; b < list.length; b++) {
      const c = common(list[a]!.weights, list[b]!.weights);
      pairs.push({ a, b, pct: present(overlapPct(c.sum), 'pct', prov), commonCompanies: c.companies });
    }
  }
  return { funds: list.map((e, i) => fundOf(e, i, scopeTotal)), pairs, unavailable: pairs.length > 0 ? null : noPair(items, list.length), notCovered: overlapNotCovered(items) };
}

/**
 * The pairs the analyst has chosen to see (U-26): among the funds picked, those at or above the threshold, largest first
 * (equal ones in matrix order). The threshold meets the rounded figure, so a pair that reads 35.00 is at 35. Choosing funds
 * changes no figure. Refuses an index the result does not have and a threshold outside 0 to 100.
 */
export function selectOverlap(result: OverlapResult, choice: { selected: readonly number[]; thresholdPct: number }): OverlapSelection {
  const { thresholdPct } = choice;
  if (!(thresholdPct >= 0 && thresholdPct <= 100)) throw new RangeError('an overlap threshold is a percent number from 0 to 100');
  const picked = new Set(choice.selected);
  for (const i of picked) if (result.funds[i] === undefined) throw new RangeError(`the overlap has no fund ${String(i)}`);
  const among = result.pairs.filter((p) => picked.has(p.a) && picked.has(p.b));
  const size = (p: OverlapPair): number => (p.pct.kind === 'value' ? p.pct.v : -1);
  return {
    selected: [...picked].sort((a, b) => a - b),
    thresholdPct,
    pairs: among.filter((p) => p.pct.kind === 'value' && p.pct.v >= thresholdPct).sort((p, q) => size(q) - size(p) || p.a - q.a || p.b - q.b),
    pairsAmongSelected: among.length,
  };
}

/**
 * CR-0036 (item 11 of the owner's brief of 26 Dec 2026): the one basis of a count of fund pairs. The pairs compared are those of
 * the funds with a company list, without hybrid funds (a hybrid is compared on the weights of its whole fund, debt
 * included) and without PMS and AIF strategies (no funds; the CIO pages read them on their own page). The matrix ticks these funds first, the snapshot counts their pairs, and the CIO pages read the same pairs
 * (insights/shared.ts comparedPairs). A fund the analyst ticks or unticks changes the matrix he sees, never these counts.
 */
export const comparedFunds = (result: Pick<OverlapResult, 'funds'>): number[] => result.funds.filter((f) => f.hybrid !== true && f.strategy !== true).map((f) => f.index);

/** The funds the matrix ticks: the analyst's own choice, else the funds compared (every fund when fewer than two are). */
export function tickedFunds(result: Pick<OverlapResult, 'funds'>, selected: readonly number[] | null): number[] {
  if (selected !== null) return selected.filter((i) => result.funds.some((f) => f.index === i));
  const eq = comparedFunds(result);
  return eq.length >= 2 ? eq : result.funds.map((f) => f.index);
}
