// "Apply plan to Portfolio Rebalancing" (the live page's aiaApplyToRebal, U-33): the draft written as ordinary plan rows,
// which stay editable in the worksheet. One row per assessed position, Retain included, as the live page writes one per
// holding it assessed; a position held in several plans or by several clients is one row over all its holdings with the
// client "All clients (combined)", so every plan and client is cut by the same percent (OD-31, pro rata). The rationale is
// the draft's own clauses without the destination clauses (the live page's). Amounts are written as amounts in whole paise
// (OD-19: kept in full), so the plan sells what the draft sells, to the nearest 0.001 unit of a holding with units on file
// (CR-0070), the nearest whole unit of what trades on an exchange (D487) and to the paisa of any other.

import { appProse } from '../../model/prose.ts';
import type { Destination, FundChoice, ScenarioPlan, ScenarioRow } from '../../model/scenario.ts';
import type { AiaRec, AiaResult } from './types.ts';
import type { FundListEntry } from '../../views/worksheet-fund-list.ts';
import { PAISE_PER_CRORE } from '../scenario.ts';

/** A plan row without its id (the store gives it). */
export type AiaRowInput = ScenarioRow extends infer R ? (R extends ScenarioRow ? Omit<R, 'id'> : never) : never;

const paise = (cr: number): number => Math.round(cr * PAISE_PER_CRORE);

function fundOf(d: AiaRec['destinations'][number], list: readonly FundListEntry[] | null): FundChoice {
  if (d.kind === 'Top-Up' && d.holdingIds.length) return { kind: 'held', holdingIds: d.holdingIds };
  const e = list?.find((x) => x.choice.list === 'MF_PERF' && x.choice.key === d.name);
  return e ? e.choice : { kind: 'typed', name: d.name };
}

/** The destinations of a release, each an amount; parts that round past the release give back the excess from the largest. */
function destinationsOf(r: AiaRec, releasePaise: number, list: readonly FundListEntry[] | null): Destination[] {
  const parts = r.destinations.map((d) => paise(d.amount));
  let over = parts.reduce((a, b) => a + b, 0) - releasePaise;
  while (over > 0) {
    const i = parts.indexOf(Math.max(...parts));
    const cut = Math.min(over, parts[i]!);
    parts[i] = parts[i]! - cut;
    over -= cut;
  }
  return r.destinations.map((d, i) => ({ fund: fundOf(d, list), share: { basis: 'amount' as const, paise: parts[i]! } }));
}

export function aiaPlanRows(P: AiaResult, list: readonly FundListEntry[] | null): AiaRowInput[] {
  if (!P.ok) return [];
  return P.recs.map((r): AiaRowInput => {
    const holdingIds = r.members.map((m) => m.id);
    const rationale = appProse(r.rationale.filter((x) => x.kind !== 'destination').map((x) => x.text).join(' '));
    if (r.action === 'Exit') {
      const value = r.members.reduce((a, m) => a + paise(m.cmv), 0);
      return { action: 'Exit', holdingIds, client: 'combined', destinations: destinationsOf(r, value, list), rationale };
    }
    if (r.action === 'Partial Rebalance') {
      const rel = paise(r.release);
      return { action: 'Partial Rebalance', holdingIds, client: 'combined', redeem: { basis: 'amount', paise: rel }, destinations: destinationsOf(r, rel, list), rationale };
    }
    return { action: 'Retain', holdingIds, client: 'combined', rationale };
  });
}

/** The live page's confirmation, in the worksheet's words, when the plan already holds rows (null: nothing to overwrite). */
export function aiaOverwriteQuestion(plan: ScenarioPlan): string | null {
  const n = plan.rows.length;
  if (n === 0) return null;
  return `The rebalancing plan already has ${n} row${n === 1 ? '' : 's'}.\n\nApplying the AI Analyst draft will overwrite that work.\n\nContinue?`;
}
