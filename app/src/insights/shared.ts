// Calculations more than one CIO test (or page 2) reads, written once (W-198). Pure, deterministic: every list is put
// in a stated order (value, then key), never left in the order a Map or the input happened to give.

import type { Evidence, ObservationSeverity } from '../model/observation.ts';
import type { MissingStatus } from '../model/status.ts';
import { STATUS } from '../model/status.ts';
import type { Value } from '../model/value.ts';
import type { CompanyLine, FundFact, HoldingFact, OverlapPairFact, PortfolioFacts } from './facts.ts';
import type { CompanyRow, FundRow, HoldingRow, MissingFact, PairRow } from './finding.ts';
import { D030, INSIGHT_DEFAULTS, PAGE1_DEFAULTS } from './defaults.ts';

export const RUPEES_PER_CR = 1e7;
/** Removes float noise from a figure kept unrounded (sums of Crore and of percent numbers). */
export const clean = (x: number): number => Math.round(x * 1e9) / 1e9;
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export const missingFact = (fact: string, v: { status: MissingStatus; reason: string }): MissingFact => ({ fact, status: v.status, reason: v.reason });
export const absent = (fact: string, reason: string, status: MissingStatus = STATUS.NOT_AVAILABLE): MissingFact => ({ fact, status, reason });

/** The book's value, or what is missing. */
export function bookOf(facts: PortfolioFacts): { cr: number } | { missing: MissingFact } {
  const t = facts.totalValueCr;
  if (t.kind === 'missing') return { missing: missingFact('totalValueCr', t) };
  if (!(t.v > 0)) return { missing: absent('totalValueCr', 'the scope has no positive market value', STATUS.INVALID_SOURCE) };
  return { cr: t.v };
}

export const val = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);
export const asOfOf = (v: Value<unknown>, fallback: string): string => (v.kind === 'value' ? v.prov.asOf ?? fallback : fallback);
export const sourceOf = (v: Value<unknown>): string => (v.kind === 'value' && v.prov.sources.length > 0 ? v.prov.sources.join(' ') : 'engine');

/** An equity fund: an equity mutual fund or ETF (FRAMEWORK A1 to A3 "equity funds"). Hybrids and PMS or AIF are not. */
export const isEquityFund = (f: FundFact): boolean =>
  f.assetClass === 'Equity' && !f.hybrid && f.product.kind === 'value' && (f.product.v === 'MF' || f.product.v === 'ETF');

/** A fund's value, 0 when missing (the callers count the missing ones in their coverage). */
export const fundCr = (f: FundFact): number => val(f.valueCr) ?? 0;

/** Companies of positive weight (the overlap engine's rule: lines of 0 or less are no holding). */
export const companiesOf = (f: FundFact): CompanyLine[] | null =>
  f.companies.kind === 'value' ? f.companies.v.filter((c) => c.pct > 0) : null;

export function fundRow(f: FundFact, bookCr: number): FundRow {
  return {
    key: f.key, label: f.label, valueCr: fundCr(f), shareOfBookPct: clean((fundCr(f) / bookCr) * 100),
    category: f.category, fundHouse: f.fundHouse, passive: f.passive, hybrid: f.hybrid, product: f.product.kind === 'value' ? f.product.v : null,
  };
}

export function holdingRow(h: HoldingFact, bookCr: number): HoldingRow {
  const v = val(h.valueCr) ?? 0;
  return {
    id: h.id, name: h.name, fundKey: h.fundKey, valueCr: v, shareOfBookPct: clean((v / bookCr) * 100),
    plan: h.plan.kind === 'value' ? h.plan.v : null, distributor: h.distributor, client: h.client,
  };
}

/** Largest value first, then key: the one order of every fund list. */
export const byValueThenKey = (a: FundFact, b: FundFact): number => fundCr(b) - fundCr(a) || byText(a.key, b.key);

/** Effective number of funds: 1 / sum of squared weights (weights over the funds given). Null with no positive value. */
export function effectiveNumber(values: readonly number[]): number | null {
  const total = values.reduce((t, x) => t + x, 0);
  if (!(total > 0)) return null;
  const s = values.reduce((t, x) => t + (x / total) ** 2, 0);
  return clean(1 / s);
}

/** Positions (company lines summed over the funds) and distinct companies of a group of funds (the count without the index
 * funds, CIO-A1). The portfolio's own count is `equityPositions` of the facts, the equity look-through's (CR-0036). */
export function positionsOf(funds: readonly FundFact[]): { positions: number; distinct: number } {
  const seen = new Set<string>();
  let positions = 0;
  for (const f of funds) for (const c of companiesOf(f) ?? []) { positions++; seen.add(c.key); }
  return { positions, distinct: seen.size };
}

/**
 * Companies held by at least `minFunds` of the funds: each fund's weight and the rupees (Crore) it is of that fund's value;
 * most funds first, then the larger total, then key.
 */
export function sharedCompanies(funds: readonly FundFact[], minFunds = 2): CompanyRow[] {
  const by = new Map<string, CompanyRow>();
  for (const f of [...funds].sort(byValueThenKey)) {
    for (const c of companiesOf(f) ?? []) {
      let r = by.get(c.key);
      if (!r) by.set(c.key, (r = { key: c.key, label: c.label, via: [], totalCr: 0 }));
      const cr = clean((fundCr(f) * c.pct) / 100);
      r.via.push({ fund: f.key, weightPct: c.pct, valueCr: cr });
      r.totalCr = clean(r.totalCr + cr);
    }
  }
  return [...by.values()].filter((r) => r.via.length >= minFunds)
    .sort((a, b) => b.via.length - a.via.length || b.totalCr - a.totalCr || byText(a.key, b.key));
}

/** The pairs of the matrix among the given funds, as rows with their kind (FRAMEWORK A2 "could mislead"). */
export function pairRows(pairs: readonly OverlapPairFact[], funds: ReadonlyMap<string, FundFact>): PairRow[] {
  const out: PairRow[] = [];
  for (const p of pairs) {
    const a = funds.get(p.a);
    const b = funds.get(p.b);
    if (!a || !b) continue;
    out.push({
      a: p.a, b: p.b, pct: p.pct, commonCompanies: p.commonCompanies,
      sameHouse: a.fundHouse !== null && a.fundHouse === b.fundHouse, kind: pairKind(a, b),
    });
  }
  return out.sort((x, y) => y.pct - x.pct || byText(x.a, y.a) || byText(x.b, y.b));
}

/** CR-0036: the pairs compared, the one basis of every count of fund pairs (engine/overlap.ts comparedFunds): the funds with a
 * company list, hybrid funds and PMS and AIF strategies apart. */
export function comparedPairs(facts: Pick<PortfolioFacts, 'overlap' | 'funds'>): PairRow[] {
  if (facts.overlap.kind === 'missing') return [];
  const funds = new Map(facts.funds.map((f) => [f.key, f]));
  const compared = (key: string): boolean => { const f = funds.get(key)!; return !f.hybrid && !(f.product.kind === 'value' && (f.product.v === 'PMS' || f.product.v === 'AIF')); };
  return pairRows(facts.overlap.v, funds).filter((p) => compared(p.a) && compared(p.b));
}

export function pairKind(a: FundFact, b: FundFact): PairRow['kind'] {
  if (a.hybrid !== b.hybrid) return 'hybrid-equity';
  if (a.passive === null || b.passive === null) return 'unknown';
  if (a.passive && b.passive) return 'index-index';
  if (a.passive || b.passive) return 'index-active';
  return 'active';
}

/** Connected groups of funds whose pairs are at or above `bandPct` (FRAMEWORK A2), each sorted by value then key; the
 * groups by value, largest first. */
export function clustersOf(pairs: readonly PairRow[], funds: ReadonlyMap<string, FundFact>, bandPct: number): FundFact[][] {
  // W-201 (review item 12): an index fund beside an active one is the same market, never a link that joins two clusters:
  // clusters form on the other edges first; index-to-active pairs among funds left outside them form their own clusters
  const at = pairs.filter((p) => p.pct >= bandPct);
  const first = joined(at.filter((p) => p.kind !== 'index-active'), funds);
  const inFirst = new Set(first.flatMap((g) => g.map((f) => f.key)));
  const second = joined(at.filter((p) => p.kind === 'index-active' && !inFirst.has(p.a) && !inFirst.has(p.b)), funds);
  const total = (g: FundFact[]): number => g.reduce((t, f) => t + fundCr(f), 0);
  return [...first, ...second].sort((a, b) => total(b) - total(a) || byText(a[0]!.key, b[0]!.key));
}

function joined(edges: readonly PairRow[], funds: ReadonlyMap<string, FundFact>): FundFact[][] {
  const parent = new Map<string, string>();
  const find = (k: string): string => { let r = k; while (parent.get(r) !== r) r = parent.get(r)!; parent.set(k, r); return r; };
  for (const p of edges) for (const k of [p.a, p.b]) if (!parent.has(k)) parent.set(k, k);
  for (const p of edges) {
    const [ra, rb] = [find(p.a), find(p.b)];
    if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  }
  const groups = new Map<string, FundFact[]>();
  for (const k of parent.keys()) {
    const r = find(k);
    const f = funds.get(k);
    if (!f) continue;
    let g = groups.get(r);
    if (!g) groups.set(r, (g = []));
    g.push(f);
  }
  const total = (g: FundFact[]): number => g.reduce((t, f) => t + fundCr(f), 0);
  return [...groups.values()].map((g) => g.sort(byValueThenKey))
    .sort((a, b) => total(b) - total(a) || byText(a[0]!.key, b[0]!.key));
}

/** Each fund's mean overlap with every other fund of the matrix (FRAMEWORK A2 hub; the sweep's "21% on average"). */
export function meanOverlap(pairs: readonly OverlapPairFact[]): Map<string, number> {
  const sum = new Map<string, number>();
  const n = new Map<string, number>();
  for (const p of pairs) for (const k of [p.a, p.b]) { sum.set(k, (sum.get(k) ?? 0) + p.pct); n.set(k, (n.get(k) ?? 0) + 1); }
  return new Map([...sum].map(([k, s]) => [k, clean(s / n.get(k)!)]));
}

/** Severity of a risk or construction finding by the share at stake (FRAMEWORK a, "Severity"). */
export const shareSeverity = (share: number): ObservationSeverity => (share >= INSIGHT_DEFAULTS.attentionShare ? 'attention' : 'watch');

/** Severity and materiality of a cost or return finding by rupees a year (FRAMEWORK a: "below Rs 1 lakh a year and below
 * 2 bps of the portfolio is supporting information only"). */
export function rupeeTest(rupeesPerYear: number, bookCr: number): { severity: ObservationSeverity; material: boolean; bookBps: number } {
  const d = INSIGHT_DEFAULTS;
  const bookBps = clean((rupeesPerYear / (bookCr * RUPEES_PER_CR)) * 1e4);
  const material = rupeesPerYear >= d.rupeeFloorPerYear || bookBps >= d.bookBpsFloor;
  const severity: ObservationSeverity = rupeesPerYear >= d.attentionRupeesPerYear || bookBps >= d.attentionBookBps ? 'attention' : 'watch';
  return { severity, material, bookBps };
}

/** A derived figure as a framework Evidence line (source 'engine', the review's date). */
export const derived = (facts: PortfolioFacts, metric: string, value: number | string, unit: Evidence['unit'], coverage?: number): Evidence => {
  const e: Evidence = { metric: `insights.${metric}`, value: typeof value === 'number' ? clean(value) : value, unit, source: 'engine', asOf: facts.asOf };
  if (coverage !== undefined) e.coverage = Math.max(0, Math.min(1, clean(coverage)));
  return e;
};

/** The sub-scale lines of the book (FRAMEWORK A4), shared by CIO-A4, the readings of CIO-D2 and page 2. A line is one fund
 * (or one holding that is no fund). Sub-scale: under D-030's small-position floor, or under the ticket floor in rupees;
 * and not the only line of its role (its category, else its asset class). A satellite (gold, overseas, fund of funds) is
 * never sub-scale clutter: it is returned apart. */
export type Line = { key: string; label: string; valueCr: number; role: string; satellite: boolean; holdings: HoldingFact[] };
export function linesOf(facts: PortfolioFacts): Line[] {
  const funds = new Map(facts.funds.map((f) => [f.key, f]));
  const by = new Map<string, Line>();
  for (const h of facts.holdings) {
    const v = val(h.valueCr);
    if (v === null) continue;
    const key = h.fundKey ?? `holding:${h.id}`;
    let l = by.get(key);
    if (!l) {
      const f = h.fundKey !== null ? funds.get(h.fundKey) : undefined;
      const cat = (f?.category ?? h.category ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
      by.set(key, (l = { key, label: f?.label ?? h.name, valueCr: 0, role: cat !== '' ? `category:${cat}` : `class:${h.assetClass ?? 'unknown'}`, satellite: f?.satellite ?? false, holdings: [] }));
    }
    l.valueCr = clean(l.valueCr + v);
    l.holdings.push(h);
  }
  return [...by.values()].sort((a, b) => b.valueCr - a.valueCr || byText(a.key, b.key));
}

export function subScale(lines: readonly Line[], bookCr: number): { small: Line[]; satellites: Line[] } {
  const roleCount = new Map<string, number>();
  for (const l of lines) roleCount.set(l.role, (roleCount.get(l.role) ?? 0) + 1);
  const under = lines.filter((l) => l.valueCr > 0
    // W-201 (review item 12): the ticket floor applies only to a line under a4TicketMaxPct of the book
    && ((l.valueCr / bookCr) * 100 < D030.smallPositionPct || (l.valueCr < INSIGHT_DEFAULTS.a4TicketFloorCr && (l.valueCr / bookCr) * 100 < PAGE1_DEFAULTS.a4TicketMaxPct))
    && (roleCount.get(l.role) ?? 0) > 1);
  return { small: under.filter((l) => !l.satellite), satellites: under.filter((l) => l.satellite) };
}

/** W-201 (review item 11): a finding on a count alone (CIO-A3, A5, A7) is material only when its value is at least D-030's
 * materiality weight (1%) of the book; below it, supporting information. */
export const countMaterial = (cr: number, bookCr: number): boolean => bookCr > 0 && (cr / bookCr) * 100 >= D030.materialityMinWeightPct;
