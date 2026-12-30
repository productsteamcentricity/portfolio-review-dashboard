// CR-0051: what the adviser's plan does to the measures the observations speak of, now and after it. Every figure is one the engines
// already gave (the after-plan of the store: its totals, its holdings, its fund houses); nothing here is a second calculation.

import type { AmcConcentration, ScopeLookthrough } from '../model/lookthrough.ts';
import type { Holding } from '../model/holding.ts';
import type { AfterPlan } from '../views/rebalancing-after.ts';
import { shiftOf, type Move, type Shift } from './plan.ts';
import { equityKnownOf, fundBookKnownOf, hybridHeld } from './net-equity.ts';
import type { EquityLooked } from './rebalancing-analytics.ts';
import type { HoldingLookthrough } from '../model/lookthrough.ts';
import { schemeKey } from '../views/weighted-analytics.ts';
import { switchesOf } from './scheme-switch.ts';

export type Sides<T> = { now: T; after: T };
export type PlanOutcome = {
  /** The money that leaves the holdings the plan reduces or exits, Crore, and its share of the value now, percent. */
  movedCr: number; movedPct: number;
  /** The mutual funds held, each scheme once; null where a line after the plan may be one and it is not known (D442). */
  funds: Sides<number> | null;
  /** The fund houses above the cap for one house, largest first; null where the house of a fund held after the plan is not known (D442). */
  above: Sides<string[]> | null;
  /** The debt class: its share of the portfolio, percent, and its value, and the equity class's value, Crore. */
  equityPct: Sides<number>; debtPct: Sides<number>; debtCr: Sides<number>; equityCr: Sides<number>;
  /** CR-0058 (D436): the equity content of every line is known, now and after the plan; else no share of equity after it is stated. */
  equityKnown: boolean;
  /** A hybrid fund is held, now or after the plan: a share by asset class then says that it is one. */
  hybrid: boolean;
  /** The classes now and after the plan, and the profile's share of equity, for plan.ts classAfter. */
  shift: Shift; looked: EquityLooked | null;
  /** What part of the portfolio these holdings are after the plan, percent (`shareAfter`). */
  share: (ids: readonly string[]) => number | null;
  /** What the plan does with each holding it changes, by its value before and after. */
  moves: ReadonlyMap<string, Move>;
};

const PAISE_IN_CRORE = 1e9;
const cmv = (h: Holding): number => (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : 0);
/** The mutual funds of a scope's fund-house figures, each scheme once, whatever its plan. */
export function fundsHeld(x: Pick<ScopeLookthrough, 'amc'> | null, holdings: readonly Holding[]): number | null {
  if (!x) return null;
  const ids = new Set<string>([...x.amc.houses.flatMap((h) => h.holdingIds), ...(x.amc.notGiven?.holdingIds ?? [])]);
  return new Set(holdings.filter((h) => ids.has(h.id)).map(schemeKey)).size;
}
/** CR-0059 (D444), CR-0064 (D462): what part of the portfolio these holdings are after a plan, percent: with what the plan puts into other
 * lines of the same scheme, a new line for another member of the family or another plan of it. */
export const shareAfter = (held: readonly Holding[], then: readonly Holding[]) => (ids: readonly string[]): number | null => {
  const was = new Map(held.map((h) => [h.id as string, cmv(h)])), own = held.filter((h) => ids.includes(h.id)), all = then.reduce((n, h) => n + cmv(h), 0);
  const keys = new Set(own.map(schemeKey)), listed = (h: Holding): string[] => (h.instrument?.vendorKey && h.instrument.productClass !== 'MF' ? [h.instrument.vendorKey] : []), vendor = new Set(own.flatMap(listed));
  const same = (h: Holding): boolean => keys.has(schemeKey(h)) || listed(h).some((k) => vendor.has(k)); // a mutual fund by the one key; a strategy of another kind by its record too
  return all > 0 ? (then.reduce((n, h) => n + (ids.includes(h.id) ? cmv(h) : same(h) ? Math.max(0, cmv(h) - (was.get(h.id) ?? 0)) : 0), 0) / all) * 100 : null;
};
const above = (a: AmcConcentration | undefined): string[] | null => (a?.breaches ? a.houses.filter((h) => a.breaches!.includes(h.key)).map((h) => h.name) : null);

/** Null when the plan moves no money. */
export function planOutcomeOf(after: AfterPlan | null | undefined, holdings: readonly Holding[], records: readonly HoldingLookthrough[] | null | undefined, looked: EquityLooked | null): PlanOutcome | null {
  if (!after || after.outcome.totals.released <= 0 || after.outcome.totals.portfolio <= 0) return null;
  const t = after.outcome.totals, then = after.outcome.after;
  const cls = (hs: readonly Holding[], c: string): number => hs.reduce((n, h) => n + (h.assetClass === c ? cmv(h) : 0), 0);
  const whole = (hs: readonly Holding[]): number => hs.reduce((n, h) => n + cmv(h), 0);
  const both = (c: string): Sides<number> => ({ now: cls(holdings, c), after: cls(then, c) });
  const debtCr = both('Debt'), equityCr = both('Equity'), share = (x: Sides<number>): Sides<number> => ({ now: (x.now / whole(holdings)) * 100, after: whole(then) > 0 ? (x.after / whole(then)) * 100 : 0 });
  const [f0, f1, a0, a1] = [fundsHeld(after.curScope, holdings), fundsHeld(after.postScope, then), above(after.curScope?.amc), above(after.postScope?.amc)];
  const known = fundBookKnownOf(then), was = new Map(holdings.map((h) => [h.id as string, h])), is = new Map(then.map((h) => [h.id as string, h]));
  const moved = shiftOf([...new Set([...was.keys(), ...is.keys()])].map((id) => ({ cls: (is.get(id) ?? was.get(id))!.assetClass, before: was.has(id) ? cmv(was.get(id)!) : 0, after: is.has(id) ? cmv(is.get(id)!) : 0 })), () => false);
  // D475: where nothing stays invested no share after the plan is worked or said: the equity's is then not known, as where a line has no split
  const equityKnown = !moved.none && equityKnownOf(holdings, records) && equityKnownOf(then, after.postHoldings), shift: Shift = { ...moved, unknown: !equityKnown };
  const hybrid = hybridHeld([...holdings, ...then]), switched = switchesOf(holdings, after.outcome);
  return {
    movedCr: t.released / PAISE_IN_CRORE, movedPct: (t.released / t.portfolio) * 100,
    funds: f0 === null || f1 === null || !known.funds ? null : { now: f0, after: f1 }, above: a0 === null || a1 === null || !known.houses || moved.none ? null : { now: a0, after: a1 },
    equityKnown, hybrid, shift, looked, share: shareAfter(holdings, then), debtCr, equityCr, equityPct: share(equityCr), debtPct: share(debtCr),
    moves: new Map(after.outcome.changes.filter((c) => c.after !== c.before).map((c) => [c.holdingId as string, switched.get(c.holdingId)?.move ?? { less: c.after < c.before, more: c.after > c.before, out: c.after === 0 }])),
  };
}
