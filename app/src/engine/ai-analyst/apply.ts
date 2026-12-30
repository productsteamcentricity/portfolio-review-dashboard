// "Apply plan to Portfolio Rebalancing" (the live page's aiaApplyToRebal, U-33): the draft written as ordinary plan rows,
// which stay editable in the worksheet. One row per assessed position, Retain included, as the live page writes one per
// holding it assessed; a position held in several plans or by several clients is one row over all its holdings with the
// client "All clients (combined)", so every plan and client is cut by the same percent (OD-31, pro rata). The rationale is
// the draft's own clauses without the destination clauses (the live page's). Amounts are written as amounts in whole paise
// (OD-19: kept in full), so the plan sells what the draft sells, to the nearest 0.001 unit of a holding with units on file
// (CR-0070), the nearest whole unit of what trades on an exchange (D487) and to the paisa of any other. A sale that comes to no
// unit is no action (D507): the plan's engine refuses it, so its row is left out and named, and so is a proposed fund whose money
// buys no unit; that money then stands as not yet allocated.

import { appProse } from '../../model/prose.ts';
import type { Destination, FundChoice, ScenarioPlan, ScenarioRefusal, ScenarioRow, ScenarioRowId } from '../../model/scenario.ts';
import type { Holding } from '../../model/holding.ts';
import type { ClientId } from '../../model/ids.ts';
import type { AiaRec, AiaResult } from './types.ts';
import type { FundListEntry } from '../../views/worksheet-fund-list.ts';
import { applyScenario, PAISE_PER_CRORE } from '../scenario.ts';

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

/** What of the draft no plan can hold, with the engine's refusal (D507). */
export type AiaLeftOut = { name: string; refusal: ScenarioRefusal };

/** The draft as a plan of the review's holdings: its rows, less the sales and the proposed funds that come to no unit, each of them named. */
export function aiaPlanOf(P: AiaResult, list: readonly FundListEntry[] | null, review: { holdings: readonly Holding[]; clients: readonly { id: ClientId }[] }): { rows: AiaRowInput[]; left: AiaLeftOut[] } {
  const left: AiaLeftOut[] = [];
  let rows = aiaPlanRows(P, list).map((row, i) => ({ row, name: P.recs[i]!.name }));
  for (;;) {
    const o = applyScenario({ rows: rows.map((x, i) => ({ ...x.row, id: `draft:${i}` as ScenarioRowId })), keepUnallocatedAsCash: false }, review.holdings, review.clients);
    const none = new Map((o.kind === 'refused' ? o.refusals : []).filter((r) => r.unit !== undefined).map((r) => [r.row - 1, r] as const));
    if (none.size === 0) return { rows: rows.map((x) => x.row), left };
    for (const [i, refusal] of none) left.push({ name: rows[i]!.name, refusal });
    // a proposed fund is taken out of its row, and the row is read again; a sale goes with its row
    rows = rows.flatMap((x, i) => {
      const at = none.get(i)?.unit?.fund?.at;
      return at !== undefined && 'destinations' in x.row ? [{ ...x, row: { ...x.row, destinations: x.row.destinations.filter((_, j) => j !== at) } }] : none.has(i) ? [] : [x];
    });
  }
}

/** The live page's confirmation, in the worksheet's words, when the plan already holds rows (null: nothing to overwrite). */
export function aiaOverwriteQuestion(plan: ScenarioPlan): string | null {
  const n = plan.rows.length;
  if (n === 0) return null;
  return `The rebalancing plan already has ${n} row${n === 1 ? '' : 's'}.\n\nApplying the AI Analyst draft will overwrite that work.\n\nContinue?`;
}
