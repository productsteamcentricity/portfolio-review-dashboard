// CR-0051: what the adviser's plan does to the measures the observations speak of, now and after it. Every figure is one the engines
// already gave (the after-plan of the store: its totals, its holdings, its fund houses); nothing here is a second calculation.

import type { AmcConcentration, ScopeLookthrough } from '../model/lookthrough.ts';
import type { Holding } from '../model/holding.ts';
import type { AfterPlan } from '../views/rebalancing-after.ts';
import type { Move } from './plan.ts';
import { equityKnownOf, fundBookKnownOf } from './net-equity.ts';
import type { HoldingLookthrough } from '../model/lookthrough.ts';
import { fundName } from '../insights/language/format.ts';

export type Sides<T> = { now: T; after: T };
export type PlanOutcome = {
  /** The money that leaves the holdings the plan reduces or exits, Crore, and its share of the value now, percent. */
  movedCr: number; movedPct: number;
  /** The mutual funds held, each scheme once; null where a line after the plan may be one and it is not known (D440). */
  funds: Sides<number> | null;
  /** The fund houses above the cap for one house, largest first; null where the house of a fund held after the plan is not known (D440). */
  above: Sides<string[]> | null;
  /** The debt class: its share of the portfolio, percent, and its value, and the equity class's value, Crore. */
  equityPct: Sides<number>; debtPct: Sides<number>; debtCr: Sides<number>; equityCr: Sides<number>;
  /** CR-0058 (D436): the equity content of every line is known, now and after the plan; else no share of equity after it is stated. */
  equityKnown: boolean;
  /** The value of each holding after the plan, and of all of them, Crore. */
  valueAfter: ReadonlyMap<string, number>; wholeAfter: number;
  /** What the plan does with each holding it changes, by its value before and after. */
  moves: ReadonlyMap<string, Move>;
};

const PAISE_IN_CRORE = 1e9;
const cmv = (h: Holding): number => (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v : 0);
/** The mutual funds of a scope's fund-house figures, each scheme once, whatever its plan. */
export function fundsHeld(x: Pick<ScopeLookthrough, 'amc'> | null, holdings: readonly Holding[]): number | null {
  if (!x) return null;
  const ids = new Set<string>([...x.amc.houses.flatMap((h) => h.holdingIds), ...(x.amc.notGiven?.holdingIds ?? [])]);
  return new Set(holdings.filter((h) => ids.has(h.id)).map((h) => fundName(h.instrumentName).toLowerCase())).size;
}
const above = (a: AmcConcentration | undefined): string[] | null => (a?.breaches ? a.houses.filter((h) => a.breaches!.includes(h.key)).map((h) => h.name) : null);

/** Null when the plan moves no money. */
export function planOutcomeOf(after: AfterPlan | null | undefined, holdings: readonly Holding[], records: readonly HoldingLookthrough[] | null | undefined): PlanOutcome | null {
  if (!after || after.outcome.totals.released <= 0 || after.outcome.totals.portfolio <= 0) return null;
  const t = after.outcome.totals, then = after.outcome.after;
  const cls = (hs: readonly Holding[], c: string): number => hs.reduce((n, h) => n + (h.assetClass === c ? cmv(h) : 0), 0);
  const whole = (hs: readonly Holding[]): number => hs.reduce((n, h) => n + cmv(h), 0);
  const both = (c: string): Sides<number> => ({ now: cls(holdings, c), after: cls(then, c) });
  const debtCr = both('Debt'), equityCr = both('Equity'), share = (x: Sides<number>): Sides<number> => ({ now: (x.now / whole(holdings)) * 100, after: (x.after / whole(then)) * 100 });
  const [f0, f1, a0, a1] = [fundsHeld(after.curScope, holdings), fundsHeld(after.postScope, then), above(after.curScope?.amc), above(after.postScope?.amc)];
  const known = fundBookKnownOf(then);
  return {
    movedCr: t.released / PAISE_IN_CRORE, movedPct: (t.released / t.portfolio) * 100,
    funds: f0 === null || f1 === null || !known.funds ? null : { now: f0, after: f1 }, above: a0 === null || a1 === null || !known.houses ? null : { now: a0, after: a1 },
    equityKnown: equityKnownOf(holdings, records) && equityKnownOf(then, after.postHoldings), debtCr, equityCr, equityPct: share(equityCr), debtPct: share(debtCr),
    valueAfter: new Map(then.map((h) => [h.id as string, cmv(h) / PAISE_IN_CRORE])), wholeAfter: whole(then) / PAISE_IN_CRORE,
    moves: new Map(after.outcome.changes.filter((c) => c.after !== c.before).map((c) => [c.holdingId as string, { less: c.after < c.before, more: c.after > c.before, out: c.after === 0 }])),
  };
}
