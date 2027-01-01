// CR-0071 (D476): the adviser's plan against the review's own limits, in one count that the screen, the deck and the workbook read.
// Each limit is tested on the portfolio after the plan by the function that tests it today:
//   - the ranges of the classes, the credit quality, one company, one sector and one issuer of the debt: the rows of IPS Profile
//     Compliance (engine/ips.ts ipsActuals), judged against the resolved profile by ipsDeviation, as the review's own facts take them
//     (insights/next-adapter.ts);
//   - one fund house: every house of the Fund Houses table (views/rebalancing-analytics-vm.ts housesSide) against the limit the
//     review's finding on fund houses reads (insights/tests/cio-b4.ts): the profile's Single AMC row, else the table's cap;
//   - one scheme: every line of the Single Scheme row (engine/ips.ts ipsSchemeLines) against that row's limit, the lines of one scheme
//     under two spellings or plans added together by the one scheme key (CR-0064);
//   - the closest pair of funds: the highest common weight among the pairs of the funds compared (engine/overlap.ts comparedFunds).
// With no risk profile chosen the review still tests four limits of its own (CR-0037, D302): one fund house, one scheme, one sector and
// one issuer (insights/defaults.ts, as its findings read them). They are tested here too; the ranges of the classes, the credit
// quality and one company have no limit then, and are not judged.
// CR-0076: where an arbitrage fund is held, the sizes, the sectors and the companies are those of the shares held (engine/ips-arbitrage.ts
// ipsActualsOf, lookthrough/block.ts sharesOf), and such a fund is in no overlap.
// It states and never advises: the plan is the adviser's. A limit whose figure after the plan is not known is not judged: it is listed
// with its reason, and nothing is claimed of it. No figure is calculated a second time here.

import type { Holding } from '../model/holding.ts';
import type { DisplayUnit } from '../model/review.ts';
import type { HoldingLookthrough, LookthroughSeries, ScopeLookthrough } from '../model/lookthrough.ts';
import type { AfterPlan } from './rebalancing-after.ts';
import { computeAssetAllocation, computeLiquidity } from '../engine/aggregate/allocation.ts';
import { computeTotals } from '../engine/aggregate/totals.ts';
import { IPS_ROWS, ipsDeviation, ipsSchemeLines, type IpsActual } from '../engine/ips.ts';
import { ipsActualsOf } from '../engine/ips-arbitrage.ts';
import { sharesOf } from '../engine/lookthrough/block.ts';
import { schemeKey, schemeKeyOfName } from '../engine/match/scheme-key.ts';
import type { IpsKey } from '../engine/ips-rows.ts';
import { NO_IPS_OVERRIDES, resolveIps, type IpsOverrides } from '../engine/ips-profiles.ts';
import { comparedFunds, withoutCompanyList } from '../engine/overlap.ts';
import { D030, PART2_DEFAULTS } from '../insights/defaults.ts';
import { nonIssuerOf } from '../insights/exposure.ts';
import { isRankableSector } from '../insights/stage3/lookthrough.ts';
import { isLiquidLine } from '../insights/tests/cio-b5.ts';
import { equityKnownOf, fundBookKnownOf, hybridHeld } from '../commentary/net-equity.ts';
import { leavesLess } from '../commentary/plan.ts';
import { housesSide } from './rebalancing-analytics-vm.ts';

export type LimitKind = 'class' | 'house' | 'scheme' | 'company' | 'sector' | 'issuer' | 'credit' | 'pair';
/** breaks: inside its limit today (or not held, or not computed, today) and outside after the plan. worse: outside on both sides and
 * further outside after the plan by `WORSE_POINTS` or more. left: outside on both sides, and no further or by less than that. closer:
 * the closest pair of funds after the plan has `CLOSER_POINTS` or more in common above the closest pair of today; where no pair is
 * compared today, it has as much in common as the review calls a high overlap. */
export type LimitStatus = 'breaks' | 'worse' | 'closer' | 'left';
export type PlanLimit = {
  kind: LimitKind;
  status: LimitStatus;
  /** The same on every reader: the IPS row's key, "house:<name>", "scheme:<line key>" or "pair". */
  key: string;
  /** What the figure is of: the class or the rating as the IPS table names it; the company, sector or issuer that is the largest after
   * the plan; the fund house; the scheme; or the two funds of the pair. */
  subject: string;
  /** The limit as the IPS table prints its band, and its bounds, percent; null for the closest pair, which has no limit. */
  band: string | null;
  min: number | null;
  max: number | null;
  /** Percent. `now`: the same subject today; null where it is not held, or not computed, today. */
  now: number | null;
  after: number;
  /** Today's largest company, sector or issuer where it is another one, and today's closest pair: the figure the limit read today.
   * A pair without it: no pair of funds is compared today. */
  was?: { subject: string; pct: number; funds?: readonly [string, string] };
  /** The two funds of the pair, as held. */
  funds?: readonly [string, string];
};
export type PlanLimits = {
  /** What the plan breaks, then what it makes worse, then the pair it brings closer, then what it leaves outside its limit. */
  limits: PlanLimit[];
  count: Readonly<Record<LimitStatus, number>>;
  /** Limits with no verdict after the plan, each with its reason. Nothing is claimed of them. */
  notJudged: Array<{ key: string; subject: string; why: string }>;
  /** What the shares are of. `takenOut`: the portfolio is worth less after the plan, so a share after it is one of what stays invested
   * (D443); `sharesHeld`: an arbitrage fund is held, now or after it, so a sector or a company is a share of the shares held (CR-0076);
   * `hybrid`: a hybrid fund is held, now or after it, which the ranges of Equity and Debt count by its parts, unlike the asset class. */
  base: { takenOut: boolean; sharesHeld: boolean; hybrid: boolean };
};
export type LimitsInput = {
  /** The review's holdings and their look-through records today. */
  holdings: readonly Holding[];
  records: readonly HoldingLookthrough[] | null;
  unit: DisplayUnit;
  /** The IPS profile chosen, with the analyst's own values; null: none is chosen, and the review's own four limits are read. */
  profile: number | null;
  overrides?: IpsOverrides;
};

/** D476: the closest pair is "closer" where the plan raises the highest common weight by this many points or more. */
export const CLOSER_POINTS = 5;
/** A breach is "worse" where the plan takes it further outside its limit by a tenth of a percentage point or more, on the figures as
 * printed: a smaller move is no news on any page, and one count serves the screen, the deck and the workbook. */
export const WORSE_POINTS = 0.1;
const KINDS: readonly LimitKind[] = ['class', 'house', 'scheme', 'company', 'sector', 'issuer', 'credit', 'pair'];
const STATUSES: readonly LimitStatus[] = ['breaks', 'worse', 'closer', 'left'];
/** The rows of the IPS table read whole, each a share. The Single Scheme and Single AMC rows are read line by line, below. */
const ROWS: ReadonlyArray<readonly [IpsKey, LimitKind]> = [
  ['effEq', 'class'], ['effDebt', 'class'], ['reit', 'class'], ['commodity', 'class'],
  ['snStock', 'company'], ['snSector', 'sector'], ['snIssuer', 'issuer'],
  ['rtSOV', 'credit'], ['rtAAA', 'credit'], ['rtAAp', 'credit'], ['rtAA', 'credit'], ['rtBBB', 'credit'], ['rtUR', 'credit'],
];
/** The series a row on "the largest" reads (engine/ips.ts ipsActuals). */
const SERIES: Partial<Record<IpsKey, (s: ScopeLookthrough) => LookthroughSeries | undefined>> = {
  snStock: (s) => sharesOf(s).companies, snSector: (s) => sharesOf(s).sectors, snIssuer: (s) => s.debt?.issuers,
};
/** A line of cash in a table of sectors or companies is no sector and no company (the ruling of 30 Dec 2026 on arbitrage funds). */
const CASH = /\bcash\b/i;
/** Whether a line names no company, sector or issuer, by the rules the review's own findings have: cash; a catch-all sector
 * (insights/stage3/lookthrough.ts); a line of the issuer list that is no issuer (insights/exposure.ts). Such a line is passed over, as
 * those findings pass it over, and the largest that names something is judged. */
const NAMES_NONE: Partial<Record<LimitKind, (label: string) => boolean>> = {
  company: (l) => CASH.test(l), sector: (l) => CASH.test(l) || !isRankableSector(l), issuer: (l) => nonIssuerOf(l) !== null,
};
/** The rows that read the debt; the others read the equity, where the class is no row of its own. */
const DEBT_ROWS: ReadonlySet<LimitKind> = new Set(['issuer', 'credit']);
const two = (v: number): number => Math.round(v * 100) / 100;

/** The line a row on "the largest" reads, with its name (engine/ips.ts topShare), but a line that names nothing. */
function topLine(s: LookthroughSeries | undefined, none: (label: string) => boolean): { label: string; pct: number } | null {
  let best: { label: string; pct: number } | null = null;
  for (const l of s?.lines ?? []) if (l.kind === 'component' && l.pct.kind === 'value' && !none(l.label) && (best === null || l.pct.v > best.pct)) best = { label: l.label, pct: l.pct.v };
  return best;
}
const shareOf = (s: LookthroughSeries | undefined, label: string): number | null => {
  const l = s?.lines.find((x) => x.kind === 'component' && x.label === label);
  return l && l.pct.kind === 'value' ? l.pct.v : null;
};

type Band = { band: string; min: number; max: number };
const upTo = (max: number): Band => ({ band: `0-${max}%`, min: 0, max });
/** The limit of each row: the chosen profile's, with the analyst's own values. With no profile chosen: the review's own limits for one
 * sector, one issuer and one scheme, as its findings B3, F1 and B5 read them (insights/defaults.ts), and none for any other row. */
function bandsOf(profile: number | null, overrides: IpsOverrides): (key: IpsKey) => Band | null {
  if (profile !== null) { const res = resolveIps(profile, overrides); return (key) => res.limits[key]; }
  const own: Partial<Record<IpsKey, number>> = { snSector: PART2_DEFAULTS.b3SectorMaxPctOfEquity, snIssuer: PART2_DEFAULTS.f1IssuerMinPctOfDebt, snScheme: PART2_DEFAULTS.b5TopLinePct };
  return (key) => { const max = own[key]; return max === undefined ? null : upTo(max); };
}
/** A row's share, percent, with its distance beyond the band (0 inside it); or why it has none. */
export type Judged = { actual: number; dev: number } | { actual: null; why: string };
/** A row's share against its band, as the IPS table judges it: 0 inside, else the distance beyond the band, percent. */
function judge(a: IpsActual, band: string): Judged {
  if (a.v === null) return { actual: null, why: a.why };
  const dev = ipsDeviation(a.v, band, 'pct');
  return dev === null ? { actual: null, why: 'the band of this limit does not read as a range' } : { actual: a.v * 100, dev };
}
function statusOf(now: { dev: number } | null, after: { dev: number }): Exclude<LimitStatus, 'closer'> | null {
  if (after.dev === 0) return null;
  if (now === null || now.dev === 0) return 'breaks';
  return two(two(Math.abs(after.dev)) - two(Math.abs(now.dev))) >= WORSE_POINTS ? 'worse' : 'left';
}
/** The IPS table's own actuals of one side, with the value its shares are of. The cost row is not read here. */
function actualsOf(holdings: readonly Holding[], scope: ScopeLookthrough | null, records: readonly HoldingLookthrough[] | null): { actuals: Record<IpsKey, IpsActual>; total: number } {
  const totals = computeTotals(holdings);
  const actuals = ipsActualsOf({
    holdings, totals, assets: computeAssetAllocation(holdings, totals), liquidity: computeLiquidity(holdings, totals), family: scope,
    lookthroughs: records ? new Map(records.map((x) => [x.holdingId, x])) : null, cost: null,
  });
  return { actuals, total: totals.cmv.kind === 'value' ? totals.cmv.v : 0 };
}
/** The rows of the IPS table this count reads whole, judged on one side: the review's holdings and look-through today, or the plan's
 * after-list and its look-through. For today they are the rows of the review's own facts (insights/next-adapter.ts), which a test holds. */
export function judgedRows(holdings: readonly Holding[], scope: ScopeLookthrough | null, records: readonly HoldingLookthrough[] | null, profile: number, overrides: IpsOverrides = NO_IPS_OVERRIDES): Map<IpsKey, Judged> {
  const res = resolveIps(profile, overrides), { actuals } = actualsOf(holdings, scope, records);
  return new Map(ROWS.map(([key]) => [key, judge(actuals[key], res.limits[key].band)]));
}
const PAIR = 'The closest pair of funds';
type Overlap = ScopeLookthrough['overlap'] | null | undefined;
type Pair = { a: string; b: string; keys: readonly [string, string]; pct: number };
/** The pair of compared funds with the most in common; null where no pair is compared. */
function closestPair(o: Overlap): Pair | null {
  if (!o || o.unavailable !== null || o.funds.length < 2) return null;
  const own = new Set(comparedFunds(o)), fund = (i: number) => o.funds.find((f) => f.index === i);
  let best: Pair | null = null;
  for (const p of o.pairs) {
    const [a, b] = [fund(p.a), fund(p.b)];
    // two plans of one scheme are one fund (CR-0064): a switch of plan brings no two funds closer
    if (!a || !b || schemeKeyOfName(a.label) === schemeKeyOfName(b.label) || !own.has(p.a) || !own.has(p.b) || p.pct.kind !== 'value' || (best !== null && p.pct.v <= best.pct)) continue;
    best = { a: a.label, b: b.label, keys: [a.sourceKey, b.sourceKey], pct: p.pct.v };
  }
  return best;
}
/** What two funds have in common on a side; null where they are not both compared there. */
function pairOf(o: Overlap, keys: readonly [string, string]): number | null {
  if (!o || o.unavailable !== null) return null;
  const at = (k: string) => o.funds.find((f) => f.sourceKey === k)?.index, [a, b] = [at(keys[0]), at(keys[1])];
  const p = a === undefined || b === undefined ? undefined : o.pairs.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  return p && p.pct.kind === 'value' ? p.pct.v : null;
}
/** The closest pair of funds after the plan, where it is news: `CLOSER_POINTS` or more above the closest pair of today, with what the
 * two have in common today (nothing where one of them is new). Where no pair is compared today there is no pair to be closer than:
 * the pair is given where it is at or above the review's own band for a high overlap (insights/defaults.ts D030.pairHighPct, which
 * its finding on overlapping funds reads). No limit: a measure the plan may raise. */
export function pairLimit(now: Overlap, then: Overlap): PlanLimit | null {
  const p0 = closestPair(now), p1 = closestPair(then);
  if (p1 === null) return null;
  const pair = { kind: 'pair' as const, status: 'closer' as const, key: 'pair', subject: `${p1.a} and ${p1.b}`, funds: [p1.a, p1.b] as const, band: null, min: null, max: null, after: p1.pct };
  if (p0 === null) return p1.pct >= D030.pairHighPct ? { ...pair, now: null } : null;
  return two(p1.pct - p0.pct) >= CLOSER_POINTS ? { ...pair, now: pairOf(now, p1.keys), was: { subject: `${p0.a} and ${p0.b}`, pct: p0.pct, funds: [p0.a, p0.b] } } : null;
}

/** The limits the adviser's plan breaks, makes worse or leaves broken, and the pair of funds it brings closer; null without a plan that
 * moves money, and where nothing stays invested after it. The family's, as the plan is. */
export function planLimits(inp: LimitsInput, after: AfterPlan | null): PlanLimits | null {
  if (!after || after.outcome.changes.every((c) => c.before === c.after)) return null;
  const limits: PlanLimit[] = [], notJudged: PlanLimits['notJudged'] = [];
  const held = after.outcome.after, now = after.curScope, then = after.postScope;
  // without a look-through of the portfolio after the plan, what today's look-through tests is listed as not judged
  const noLook = then === null ? (after.ltError ?? 'the look-through of the portfolio after the plan is not available') : null;
  const bandOf = bandsOf(inp.profile, inp.overrides ?? NO_IPS_OVERRIDES), limitOf = (b: Band) => ({ band: b.band, min: b.min, max: b.max });
  const a0 = actualsOf(inp.holdings, now, inp.records), a1 = actualsOf(held, then, after.postHoldings);
  if (a1.total <= 0) return null;
  const nameOf = (k: IpsKey): string => IPS_ROWS.find((r) => r[4] === k)![2];
  if (inp.profile === null) notJudged.push({ key: 'profile', subject: 'The ranges of the classes, the credit quality and one company', why: 'no risk profile is chosen, and the review has no limit of its own for them' });
  const classesKnown = equityKnownOf(inp.holdings, inp.records) && equityKnownOf(held, after.postHoldings);
  for (const [key, kind] of ROWS) {
    const lim = bandOf(key), name = nameOf(key);
    if (lim === null) continue;
    if (kind === 'class' && !classesKnown) { notJudged.push({ key, subject: name, why: 'the asset class or the equity content of a holding is not known, today or after the plan' }); continue; }
    const x0 = judge(a0.actuals[key], lim.band), x1 = judge(a1.actuals[key], lim.band);
    if (x1.actual === null) {
      // not computed after the plan: said only of a row the review computes today, and not where the plan leaves none of the class it reads
      const left = a1.actuals[DEBT_ROWS.has(kind) ? 'effDebt' : 'effEq'].v;
      if (x0.actual !== null && left !== 0) notJudged.push({ key, subject: name, why: x1.why });
      continue;
    }
    const series = SERIES[key];
    if (!series) {
      const status = statusOf(x0.actual === null ? null : x0, x1);
      if (status !== null) limits.push({ kind, status, key, subject: name, ...limitOf(lim), now: x0.actual, after: x1.actual });
      continue;
    }
    // a row on the largest line: the subject is the largest after the plan, with its own share today
    const none = NAMES_NONE[kind]!, top = then ? topLine(series(then), none) : null, was = now ? topLine(series(now), none) : null;
    const devOf = (l: { pct: number } | null): { dev: number } | null => { const dev = l === null ? null : ipsDeviation(l.pct / 100, lim.band, 'pct'); return dev === null ? null : { dev }; };
    const d1 = devOf(top), status = d1 === null ? null : statusOf(devOf(was), d1);
    if (top === null || status === null) continue;
    limits.push({ kind, status, key, subject: top.label, ...limitOf(lim), now: now ? shareOf(series(now), top.label) : null, after: top.pct, ...(was && was.label !== top.label ? { was: { subject: was.label, pct: was.pct } } : {}) });
  }
  // one scheme: every line of the Single Scheme row, each against that row's limit. With no profile chosen the limit is the one of the
  // review's finding on the largest line, which leaves money waiting in a liquid fund out (insights/tests/cio-b5.ts): so does this
  const known = fundBookKnownOf(held), scheme = bandOf('snScheme');
  const waits = (name: string, id: Holding['id'] | undefined): boolean =>
    inp.profile === null && isLiquidLine({ label: name, role: `category:${held.find((h) => h.id === id)?.categoryLabel ?? ''}` } as Parameters<typeof isLiquidLine>[0]);
  if (scheme === null) { /* no limit for a scheme */ }
  else if (!known.funds) notJudged.push({ key: 'snScheme', subject: nameOf('snScheme'), why: 'the kind of a holding after the plan is not on record' });
  else {
    const share = (hs: readonly Holding[], total: number) => {
      const held = new Map(hs.map((h) => [h.id, h])), by = new Map<string, { name: string; first: Holding['id'] | undefined; v: number | null; top: number }>();
      for (const l of ipsSchemeLines(hs)) {
        const first = l.holdings[0]?.id, h = first === undefined ? undefined : held.get(first), k = h ? schemeKey(h) : l.key, v = total > 0 ? l.cmv / total : null, own = by.get(k);
        if (!own) by.set(k, { name: l.name, first, v, top: l.cmv });
        else { if (l.cmv > own.top) { own.top = l.cmv; own.name = l.name; } own.v = own.v === null || v === null ? null : own.v + v; }
      }
      return by;
    };
    const s0 = share(inp.holdings, a0.total);
    for (const [k, l] of share(held, a1.total)) {
      if (waits(l.name, l.first)) continue;
      const d1 = l.v === null ? null : ipsDeviation(l.v, scheme.band, 'pct'), b = s0.get(k), d0 = b && b.v !== null ? ipsDeviation(b.v, scheme.band, 'pct') : null;
      const status = d1 === null ? null : statusOf(d0 === null ? null : { dev: d0 }, { dev: d1 });
      if (status !== null) limits.push({ kind: 'scheme', status, key: `scheme:${k}`, subject: l.name, ...limitOf(scheme), now: b && b.v !== null ? b.v * 100 : null, after: l.v! * 100 });
    }
  }
  // one fund house: every house of the Fund Houses table that the table tests, against the limit the review's finding reads
  // (insights/tests/cio-b4.ts): the profile's Single AMC row, which is the one cap unless the analyst set his own; else the table's cap
  const h0 = housesSide(now?.amc, inp.holdings, inp.unit), h1 = housesSide(then?.amc, held, inp.unit);
  const cap = bandOf('snAMC') ?? (h1 && h1.capPct !== null ? upTo(h1.capPct) : null);
  if (cap === null) { /* no cap is tested */ }
  else if (h1 === null) { if (h0 !== null && noLook !== null) notJudged.push({ key: 'snAMC', subject: nameOf('snAMC'), why: noLook }); }
  else if (!known.houses) notJudged.push({ key: 'snAMC', subject: nameOf('snAMC'), why: 'the fund house of a fund held after the plan is not on record' });
  else {
    const devOf = (x: { pct: number | null; above: boolean | null }): number | null => (x.pct === null || x.above === null ? null : ipsDeviation(x.pct / 100, cap.band, 'pct'));
    for (const r of h1.rows) {
      const d1 = devOf(r), b = h0?.rows.find((x) => x.name === r.name) ?? null, d0 = b ? devOf(b) : null;
      const status = d1 === null ? null : statusOf(d0 === null ? null : { dev: d0 }, { dev: d1 });
      if (status !== null) limits.push({ kind: 'house', status, key: `house:${r.name}`, subject: r.name, ...limitOf(cap), now: d0 === null ? null : b!.pct, after: r.pct! });
    }
  }
  // the closest pair of funds. A fund the plan buys that has no company list is in no pair: that is said, never read as nothing in common.
  // Not of one that no count of pairs compares whatever its record: an arbitrage fund (CR-0076), a hybrid fund, a PMS or an AIF
  const pair = pairLimit(now?.overlap, then?.overlap), today = new Set(inp.holdings.map(schemeKey)), by = new Map(held.map((h) => [h.id, h]));
  const hybrids = new Set((after.postHoldings ?? []).filter((x) => x.expected.includes('equity') && x.expected.includes('debt')).map((x) => x.holdingId));
  const open = withoutCompanyList(then?.overlap.notCovered ?? []).some((x) => {
    const h = by.get(x.holdingId);
    return !h || (!today.has(schemeKey(h)) && !hybrids.has(h.id) && !/^(?:PMS|AIF)$/.test(h.instrument?.productClass ?? h.productLabel ?? ''));
  });
  if (noLook !== null) { if (closestPair(now?.overlap) !== null) notJudged.push({ key: 'pair', subject: PAIR, why: noLook }); }
  else {
    if (pair !== null) limits.push(pair);
    if (open) notJudged.push({ key: 'pair', subject: PAIR, why: 'a fund the plan buys has no company list on record, so what it has in common with the other funds is not known' });
  }
  limits.sort((x, y) => STATUSES.indexOf(x.status) - STATUSES.indexOf(y.status) || KINDS.indexOf(x.kind) - KINDS.indexOf(y.kind) || y.after - x.after || (x.subject < y.subject ? -1 : x.subject > y.subject ? 1 : 0));
  const count = Object.fromEntries(STATUSES.map((s) => [s, limits.filter((l) => l.status === s).length])) as Record<LimitStatus, number>;
  return { limits, count, notJudged, base: { takenOut: leavesLess(a0.total, a1.total), sharesHeld: !!(now?.arbitrage?.sharesAlone || then?.arbitrage?.sharesAlone), hybrid: hybridHeld([...inp.holdings, ...held]) } };
}
