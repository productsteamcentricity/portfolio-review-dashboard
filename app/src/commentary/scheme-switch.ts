// CR-0064 (D462): a plan that sells one plan of a scheme and buys another plan of it (Regular to Direct) changes no fund. For tax it is a
// sale, and the units are other units at another price; the scheme, its share of the portfolio and the number of schemes stay. This says
// which holdings are part of such a switch and what the plan does with the scheme as a whole; the rows of the plan keep their own words.

import type { Holding } from '../model/holding.ts';
import type { AfterPlan } from '../views/rebalancing-after.ts';
import { isDirectPlan, schemeKey } from '../views/weighted-analytics.ts';
import type { Move } from './plan.ts';

/** The scheme's key, what the plan does with the whole of it, and the plan its money goes into. */
export type SchemeSwitch = { key: string; move: Move };

/** By holding, before and after the plan: the switch its scheme is part of; a holding of any other scheme is absent. */
export function switchesOf(before: readonly Holding[], outcome: Pick<AfterPlan['outcome'], 'after' | 'changes'>): Map<string, SchemeSwitch> {
  const of = new Map([...before, ...outcome.after].map((h) => [h.id as string, h])), was = new Set(before.map((h) => h.id as string));
  const changed = new Map(outcome.changes.map((c) => [c.holdingId as string, c]));
  const schemes = new Map<string, Holding[]>();
  for (const h of of.values()) schemes.set(schemeKey(h), [...(schemes.get(schemeKey(h)) ?? []), h]);
  const out = new Map<string, SchemeSwitch>();
  for (const [key, own] of schemes) {
    const cs = own.flatMap((h) => { const c = changed.get(h.id); return c ? [{ direct: isDirectPlan(h.instrumentName), by: c.after - c.before }] : []; });
    const sold = cs.filter((c) => c.by < 0), bought = cs.filter((c) => c.by > 0);
    // the same plan again (another account of it) is no switch of plan
    const to = (['direct', 'regular'] as const).find((p) => bought.some((c) => c.direct === (p === 'direct')) && sold.some((c) => c.direct !== (p === 'direct')));
    if (!to) continue;
    const net = cs.reduce((n, c) => n + c.by, 0);
    // money of the scheme that stays in the plan it leaves, of any member: only a part of it moves
    const part = own.some((h) => isDirectPlan(h.instrumentName) !== (to === 'direct') && Math.round(changed.get(h.id)?.after ?? (h.inclusion.status === 'included' && h.cmv.kind === 'value' ? h.cmv.v * 1e9 : 0)) > 0);
    const move: Move = Math.round(net) === 0 ? { less: false, more: false, out: false, to, ...(part ? { part: true as const } : {}) } : { less: net < 0, more: net > 0, out: false };
    for (const h of own) if (was.has(h.id) || changed.has(h.id)) out.set(h.id, { key, move });
  }
  return out;
}

/** CR-0077 at the join of the deck's pieces (review V-270): what the plan's switches of plan mean for the weighted figures of Portfolio
 * Analytics. `toDirect`: a scheme is sold in its Regular plan and bought in its own Direct plan, in whole or in part, whatever else the
 * plan does with it: what moved is the same fund at the Direct plan's cost. `only`: every holding the plan changes is part of a scheme
 * whose value does not change (a switch of plan and nothing else, in either direction), so the mix of schemes does not move. */
export type SwitchMarks = { toDirect: boolean; only: boolean };
export function switchMarks(before: readonly Holding[], outcome: Pick<AfterPlan['outcome'], 'after' | 'changes'>): SwitchMarks {
  const of = switchesOf(before, outcome), held = new Map([...before, ...outcome.after].map((h) => [h.id as string, h]));
  const changed = outcome.changes.filter((c) => Math.abs(c.after - c.before) >= 1); // under one paisa is no change (weighted-analytics.ts planSwitched)
  const sides = new Map<string, { sold: boolean; bought: boolean }>();
  for (const c of changed) {
    const s = of.get(c.holdingId), h = held.get(c.holdingId);
    if (!s || !h) continue;
    const x = sides.get(s.key) ?? { sold: false, bought: false }, direct = isDirectPlan(h.instrumentName);
    sides.set(s.key, { sold: x.sold || (!direct && c.after < c.before), bought: x.bought || (direct && c.after > c.before) });
  }
  return { toDirect: [...sides.values()].some((x) => x.sold && x.bought), only: changed.length > 0 && changed.every((c) => of.get(c.holdingId)?.move.to !== undefined) };
}
