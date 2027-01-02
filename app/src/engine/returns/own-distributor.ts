// One fund that one client holds through several distributors: which of its transactions are a holding's own (CR-0080). The current
// page's irrOwnFlows (index.html, tools/patches/2026-12-30-w310-3-whole-accounts.js) is the same rule;
// tests/parity/own-distributor.parity.test.ts runs both over generated funds.
//   The IRR file lists the fund as one instrument, its rows under two or more distributors. Each holding takes the flows of its own
//   distributor, its benchmark's over the same one, where all of this holds; otherwise the holdings share the instrument's flows, as before.
//   A change of distributor is no sale, and a report writes it in many ways or not at all, so:
//     0. every flow, of the fund and of its benchmark, names a distributor, and every holding one that has a Closing row, no two the same;
//     1. every distributor, held or sold out, is a whole account: the units bought less the units sold are the units of its Closing rows,
//        within UNITS_TOL of the larger of those bought and held. A payout is known by its transaction type and moves no units; any other
//        row without a price: shared;
//     2. no units that left one distributor came to another within MOVE_DAYS, in one row or in several (a sale and an equal purchase
//        elsewhere in one week share too);
//     3. where the base file states an XIRR for a holding, the holding's own is no farther from it than the fund's.
//   The folio is not the key: in the platform's files one folio number may stand under two distributors.
//   The two files write one distributor in two ways ("Sample Securities Limited (ARN-00001)" in the base file, "SAMPLE SECURITIES LIMITED"
//   in the IRR file): they are compared without the "(ARN-...)", case, spaces and full stops.
// The view of one distributor (CR-0089) takes its transactions by the same key and the same rule: distributorsOf and shareOfView, at the end.
// Pure: no globals.

import type { Holding } from '../../model/holding.ts';
import type { DistributorId, HoldingId } from '../../model/ids.ts';
import type { CashFlow } from '../../model/returns.ts';
import type { Transaction } from '../../model/transactions.ts';
import type { Value } from '../../model/value.ts';
import { baseLinesOf, fitOf, paidOf, worthOf } from './rows-xirr.ts';
import { DAYS_PER_YEAR, xirr } from './xirr.ts';

/** Two counts of units are the same within this share: amounts are net of stamp duty and exit load, and prices are rounded. */
export const UNITS_TOL = 0.015;
/** Units that left one distributor and as many that came to another within this many days are a move. */
export const MOVE_DAYS = 7;
/** A holding's own XIRR may be this much farther from the base file's than the fund's, in points: the rounding of a two-decimal file. */
const NO_FARTHER = 0.01;
/** The transaction type of a payout ("Dividend Payout", "IDCW"); a reinvestment is a purchase. */
const PAYOUT = /^\s*(dividend|idcw)\b(?!.*re-?\s?invest)/i;

const num = (v: Value<number>): number | null => (v.kind === 'value' ? v.v : null);

/** A distributor's name as the two files are compared by; empty when there is none. */
export const distributorKey = (label: string | null | undefined): string => String(label ?? '').replace(/\(\s*ARN[^)]*\)/gi, '').toUpperCase().replace(/[\s.]+/g, '');

/** The days the two files are valued on: the base file's (rowsOnOf) and the IRR file's last fund flow. */
export type FileDays = { base: number | null; irr: number | null };

/** The flows of an instrument under one distributor, and the holding they are (null: no holding of the instrument is with it). */
export type DistributorPart = { key: string; fund: Transaction[]; bench: Transaction[]; holdingId: HoldingId | null };

/** What the base file states as the XIRR of a holding's rows, from the lowest to the highest, in percent; a row under a year that states its
 *  absolute return counts by the XIRR of its own date and values. Null: it states none. `on`: the day the base file is valued on. */
function statedXirr(h: Holding, on: number | null): { lo: number; hi: number } | null {
  let lo = Infinity;
  let hi = -Infinity;
  for (const l of baseLinesOf(h)) {
    const pct = num(l.xirr);
    if (pct === null) continue;
    const day = num(l.purchaseDate as Value<number>);
    const paid = paidOf(l);
    const worth = worthOf(l);
    let x = pct;
    if (on !== null && day !== null && day < on && on - day < DAYS_PER_YEAR && paid > 0 && worth > 0) {
      const f = fitOf(day, paid, worth, pct, on);
      if (f.whole && !f.year) x = num(xirr([{ day, amount: -paid }, { day: on, amount: worth }]).xirr) ?? pct;
    }
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  return lo <= hi ? { lo, hi } : null;
}

const flowsOf = (ts: readonly Transaction[]): CashFlow[] => ts.map((t) => ({ day: t.day, amount: t.amountRupees }));

/** The XIRR of flows of the IRR file, in percent, valued as the base file values the holdings `held`, on its own day: the transactions up to
 *  that day and the holdings' value then; the flows as they are where the two files are of one day, or a day is not known. */
function xirrAtBase(ts: readonly Transaction[], held: readonly Holding[], { base, irr }: FileDays): number | null {
  if (base === null || irr === null || base === irr) return num(xirr(flowsOf(ts)).xirr);
  const before = ts.filter((t) => t.direction !== 'valuation' && t.day <= base); // every part has a Closing row (rule 0)
  return num(xirr([...flowsOf(before), { day: base, amount: held.reduce((s, h) => s + worthOf(h), 0) }]).xirr);
}

const sameUnits = (a: number, b: number): boolean => Math.abs(a - b) <= UNITS_TOL * Math.max(a, b) + 1e-9;

/** Units that left or came to one distributor (`at`), from a day to a day. */
type Units = { at: string; from: number; to: number; units: number };

/** The units of every run of one distributor's rows within MOVE_DAYS, a single row included; on one day the larger first, so the file's order says nothing. */
function runsOf(rows: Units[]): Units[] {
  rows.sort((a, b) => a.from - b.from || b.units - a.units);
  const out: Units[] = [];
  rows.forEach((first, i) => {
    let units = 0;
    for (let k = i; k < rows.length && rows[k]!.to - first.from <= MOVE_DAYS; k++) { units += rows[k]!.units; out.push({ at: first.at, from: first.from, to: rows[k]!.to, units }); }
  });
  return out;
}

/** Rules 1 and 2: every distributor is a whole account, and no units went from one to another. */
function unitsStay(parts: readonly DistributorPart[]): boolean {
  const left: Units[] = [];
  const came: Units[] = [];
  for (const p of parts) {
    const into: Units[] = [];
    const outOf: Units[] = [];
    let held = 0;
    for (const t of p.fund) {
      const closing = t.direction === 'valuation';
      if (!closing && PAYOUT.test(t.typeLabel ?? '')) continue;
      const price = num(t.price);
      if (price === null || !(price > 0)) return false;
      const units = Math.abs(t.amountRupees) / price;
      if (closing) held += units;
      else if (units > 0) (t.amountRupees < 0 ? into : outOf).push({ at: p.key, from: t.day, to: t.day, units });
    }
    const sum = (rows: readonly Units[]): number => rows.reduce((s, r) => s + r.units, 0);
    const bought = sum(into);
    if (Math.abs(bought - sum(outOf) - held) > UNITS_TOL * Math.max(bought, held) + 1e-9) return false;
    came.push(...runsOf(into));
    left.push(...runsOf(outOf));
  }
  return !left.some((o) => came.some((i) => o.at !== i.at && Math.max(o.to, i.to) - Math.min(o.from, i.from) <= MOVE_DAYS && sameUnits(o.units, i.units)));
}

/** An instrument's flows by distributor, in the file's order, where each of its holdings (`held`; none for a fund sold out) takes its own; null where
 *  they share them. */
export function partsByDistributor(held: readonly Holding[], fund: readonly Transaction[], bench: readonly Transaction[], days: FileDays): DistributorPart[] | null {
  const by = new Map<string, DistributorPart>();
  for (const t of fund) {
    const key = distributorKey(t.distributorLabel);
    const p = by.get(key);
    if (p) p.fund.push(t); else by.set(key, { key, fund: [t], bench: [], holdingId: null });
  }
  if (by.size < 2 || by.has('')) return null;
  for (const t of bench) {
    const key = distributorKey(t.distributorLabel);
    if (key === '') return null;
    by.get(key)?.bench.push(t); // the benchmark of a distributor with no fund flow is no holding's
  }
  const own = new Map<HoldingId, DistributorPart>();
  for (const h of held) {
    const p = by.get(distributorKey(h.distributorLabel));
    if (!p || p.holdingId !== null || !p.fund.some((t) => t.direction === 'valuation')) return null;
    p.holdingId = h.id;
    own.set(h.id, p);
  }
  const parts = [...by.values()];
  if (!unitsStay(parts)) return null;
  const far = (h: Holding, v: number | null): number => {
    const s = statedXirr(h, days.base);
    return s === null ? 0 : v === null ? Infinity : Math.max(s.lo - v, v - s.hi, 0);
  };
  const whole = xirrAtBase(parts.flatMap((p) => p.fund), held, days);
  const agrees = (h: Holding): boolean => { const d = far(h, xirrAtBase(own.get(h.id)!.fund, [h], days)); return d < Infinity && d <= far(h, whole) + NO_FARTHER; };
  return held.every(agrees) ? parts : null;
}

/** Whose a flow is: the distributor of the base file (or the flow's own, where the base file has none of that name); null where the file does not say.
 *  `maybe`: every distributor it may be. */
export type FlowOwner = { id: DistributorId | null; maybe: readonly DistributorId[] };

/** The ARN a distributor's name states, without leading zeros; empty when there is none. */
const arnOf = (label: string | null): string => (/\(\s*ARN([^)]*)\)/i.exec(label ?? '')?.[1] ?? '').replace(/\D+/g, '').replace(/^0+(?=\d)/, '');

/**
 * CR-0089: whose each flow of the IRR file is, for the view of a distributor. distributorKey leaves the ARN out, so it cannot tell two distributors of
 * one name apart: where the two files state more than one ARN under a key, a flow belongs to the distributor whose ARN it states, and one that states
 * none to nobody. Where several distributors of the base file have one key and no second ARN, the one written as the flow is.
 */
export function distributorsOf(holdings: readonly Holding[], flows: readonly Transaction[]): (t: Transaction) => FlowOwner {
  const named = new Map<string, { base: Map<DistributorId, string>; arns: Set<string> }>();
  const at = (label: string | null): { base: Map<DistributorId, string>; arns: Set<string> } => {
    const key = distributorKey(label), g = named.get(key) ?? { base: new Map(), arns: new Set() };
    named.set(key, g);
    const arn = arnOf(label);
    if (arn !== '') g.arns.add(arn);
    return g;
  };
  for (const h of holdings) if (h.distributorId !== null) at(h.distributorLabel).base.set(h.distributorId, arnOf(h.distributorLabel));
  const labels = new Map<DistributorId, string | null>();
  for (const t of flows) if (t.distributorId !== null && !labels.has(t.distributorId)) { labels.set(t.distributorId, t.distributorLabel); at(t.distributorLabel); }
  const ownerOf = (id: DistributorId, label: string | null): FlowOwner => {
    const g = named.get(distributorKey(label)), arn = arnOf(label);
    const only = (x: DistributorId): FlowOwner => ({ id: x, maybe: [x] });
    if (!g || g.base.size === 0 || distributorKey(label) === '') return only(id);
    let ids = [...g.base.keys()];
    if (g.arns.size > 1) {
      const without = ids.filter((x) => g.base.get(x) === '');
      if (arn === '') return { id: null, maybe: ids };
      ids = ids.filter((x) => g.base.get(x) === arn);
      if (ids.length === 0) return without.length > 0 ? { id: null, maybe: without } : only(id);
    }
    return ids.length === 1 ? only(ids[0]!) : ids.includes(id) ? only(id) : { id: null, maybe: ids };
  };
  const owners = new Map<DistributorId, FlowOwner>([...labels].map(([id, label]) => [id, ownerOf(id, label)]));
  const nobody: FlowOwner = { id: null, maybe: [] };
  return (t) => (t.distributorId === null ? nobody : owners.get(t.distributorId)!);
}

type Sides = { fund: readonly Transaction[]; bench: readonly Transaction[] };
const moneyIn = (ts: readonly Transaction[]): number => ts.reduce((s, t) => s + (t.direction !== 'valuation' && t.amountRupees < 0 ? -t.amountRupees : 0), 0);
/** The benchmark rows buy for the same money as the fund rows, within the tolerance of the units. */
const sameMoney = ({ fund, bench }: Sides): boolean => sameUnits(moneyIn(fund), moneyIn(bench));
/** How many more sales, payouts, Closing rows and purchases the benchmark has than the fund. */
const moreRows = ({ fund, bench }: Sides): number[] => {
  const of = (ts: readonly Transaction[], kind: number): number => ts.filter((t) => t.amountRupees !== 0 && (t.direction === 'valuation' ? 2 : t.amountRupees < 0 ? 3 : PAYOUT.test(t.typeLabel ?? '') ? 1 : 0) === kind).length;
  return [0, 1, 2, 3].map((kind) => of(bench, kind) - of(fund, kind));
};

/** CR-0089: the accounts are told apart on the fund's rows, so the benchmark's are checked against them: a part's own buy for the same money, and where it
 *  has a row of a kind too many or too few, no other account (nor a distributor with benchmark rows alone) has one too few or too many. None: nothing to mix. */
function benchmarkIsOwn(p: Sides, others: readonly Sides[]): boolean {
  if (p.bench.length === 0) return true;
  const mine = moreRows(p), theirs = others.map(moreRows);
  return sameMoney(p) && mine.every((n, kind) => n === 0 || !theirs.some((o) => o[kind]! * n < 0));
}
const BENCH_UNTOLD = 'its benchmark rows under one distributor do not match its fund rows there';
const BLANK_IN_BASE = 'a holding of it has no distributor in the base file; add it there';

/** What the view of some distributors has of an instrument: all of its flows, none, its own distributors' parts, or a reason why the file does not
 *  tell which are its own. */
export type ViewShare = 'whole' | 'none' | DistributorPart[] | { untold: string };

export function shareOfView(x: { held: readonly Holding[]; fund: Transaction[]; bench: Transaction[]; parts: DistributorPart[] | null }, inView: (d: DistributorId) => boolean, ownerOf: (t: Transaction) => FlowOwner): ViewShare {
  const owners = [...new Set(x.fund.map(ownerOf))];
  if (!owners.some((o) => o.maybe.some(inView))) return 'none';
  const blank = x.held.some((h) => h.distributorId === null);
  if (owners.every((o) => o.maybe.length > 0 && o.maybe.every(inView))) {
    if (blank) return { untold: BLANK_IN_BASE };
    if (!x.held.every((h) => inView(h.distributorId!))) return { untold: 'its flows are under one distributor and a holding of it is with another' };
    // benchmark rows of an account whose fund rows are not in the file are not the view's
    const bench = x.bench.filter((t) => { const o = ownerOf(t); return o.maybe.length === 0 || o.maybe.some(inView); });
    if (bench.length === x.bench.length || sameMoney(x)) return 'whole';
    return bench.length === 0 || sameMoney({ fund: x.fund, bench }) ? [{ key: '', fund: x.fund, bench, holdingId: null }] : { untold: BENCH_UNTOLD };
  }
  if (owners.some((o) => o.id === null && o.maybe.length > 0)) return { untold: 'its flows name a distributor that may be more than one of this portfolio\'s' };
  const parts = x.parts ?? (x.held.length === 0 ? partsByDistributor([], x.fund, x.bench, { base: null, irr: null }) : null);
  const mine = parts?.filter((p) => p.fund.some((t) => ownerOf(t).maybe.some(inView)));
  const own = (p: DistributorPart): boolean => {
    const ids = new Set(p.fund.map((t) => ownerOf(t).id)), h = x.held.find((y) => y.id === p.holdingId);
    return ids.size === 1 && (!h || ids.has(h.distributorId));
  };
  if (parts && mine?.every(own)) {
    const inParts = new Set(parts.flatMap((p) => p.bench)), sides: Sides[] = [...parts, { fund: [], bench: x.bench.filter((t) => !inParts.has(t)) }];
    return mine.every((p) => benchmarkIsOwn(p, sides.filter((o) => o !== p))) ? mine : { untold: BENCH_UNTOLD };
  }
  const keys = new Map(x.fund.flatMap((t) => { const { id } = ownerOf(t); return id === null ? [] : [[id, distributorKey(t.distributorLabel)] as const]; }));
  if (!blank && new Set(keys.values()).size < keys.size) return { untold: 'its flows are under distributors of one name with different ARNs, which this page does not tell apart within one fund' };
  return { untold: blank ? BLANK_IN_BASE : 'its flows are under more than one distributor, or some under none, and the transactions do not show which are whose' };
}
