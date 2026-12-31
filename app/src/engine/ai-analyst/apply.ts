// "Apply plan to Portfolio Rebalancing" (the live page's aiaApplyToRebal, U-33): the draft written as ordinary plan rows,
// which stay editable in the worksheet. One row per assessed position, Retain included, as the live page writes one per
// holding it assessed; a position held in several plans or by several clients is one row over all its holdings with the
// client "All clients (combined)", so every plan and client is cut by the same percent (OD-31, pro rata). The rationale is
// the draft's own clauses without the destination clauses (the live page's). Amounts are written as amounts in whole paise
// (OD-19: kept in full), so the plan sells what the draft sells, to the nearest 0.001 unit of a holding with units on file
// (CR-0070), the nearest whole unit of what trades on an exchange (D487) and to the paisa of any other. A cut that comes to no unit
// is no action (D507): the draft asks for it before it makes one (aiaNoUnitOf), and leaves the holding as it is (D514).

import { appProse } from '../../model/prose.ts';
import type { Destination, FundChoice, ScenarioPlan, ScenarioRow, ScenarioRowId } from '../../model/scenario.ts';
import type { Holding } from '../../model/holding.ts';
import type { ClientId } from '../../model/ids.ts';
import type { AiaCut, AiaInput, AiaRec, AiaResult } from './types.ts';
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

/** The destinations of a release, each an amount; parts that round past the release give back the excess from the largest. Where the draft places the
 * whole release, what they round short goes to the largest with room for it, as the draft's own tail does, else to the last one placed: so the plan
 * reads money for the whole of the sale (D493) and nets to zero, and the paisa takes no fund past its cap while another has room. */
function destinationsOf(r: AiaCut, releasePaise: number, list: readonly FundListEntry[] | null): Destination[] {
  const parts = r.destinations.map((d) => paise(d.amount));
  let over = parts.reduce((a, b) => a + b, 0) - releasePaise;
  if (over < 0 && parts.length > 0 && paise(r.release - r.destinations.reduce((a, d) => a + d.amount, 0)) === 0) {
    const short = -over, fits = r.destinations.map((d, i) => ((d.amount + (d.room ?? 0)) * PAISE_PER_CRORE >= parts[i]! + short ? parts[i]! : -1));
    parts[Math.max(...fits) < 0 ? parts.length - 1 : fits.indexOf(Math.max(...fits))]! += short;
  }
  while (over > 0) {
    const i = parts.indexOf(Math.max(...parts));
    const cut = Math.min(over, parts[i]!);
    parts[i] = parts[i]! - cut;
    over -= cut;
  }
  return r.destinations.map((d, i) => ({ fund: fundOf(d, list), share: { basis: 'amount' as const, paise: parts[i]! } }));
}

/** A cut as a plan row: the whole of the holding, or the amount of a Partial Rebalance. */
function cutRow(r: AiaCut, list: readonly FundListEntry[] | null, rationale: string): AiaRowInput {
  const holdingIds = r.members.map((m) => m.id), client = 'combined' as const;
  if (r.action === 'Exit') return { action: 'Exit', holdingIds, client, destinations: destinationsOf(r, r.members.reduce((a, m) => a + paise(m.cmv), 0), list), rationale };
  const rel = paise(r.release);
  return { action: 'Partial Rebalance', holdingIds, client, redeem: { basis: 'amount', paise: rel }, destinations: destinationsOf(r, rel, list), rationale };
}

export function aiaPlanRows(P: AiaResult, list: readonly FundListEntry[] | null): AiaRowInput[] {
  if (!P.ok) return [];
  return P.recs.map((r): AiaRowInput => {
    const rationale = appProse(r.rationale.filter((x) => x.kind !== 'destination').map((x) => x.text).join(' '));
    return r.action === 'Retain' ? { action: 'Retain', holdingIds: r.members.map((m) => m.id), client: 'combined', rationale } : cutRow(r, list, rationale);
  });
}

/** D514: what of a cut comes to no unit, as the plan's own engine reads the row it becomes (D507): it refuses the row and says what one unit is worth. */
export const aiaNoUnitOf = (review: { holdings: readonly Holding[]; clients: readonly { id: ClientId }[] }): NonNullable<AiaInput['noUnit']> => (cut) => {
  const o = applyScenario({ rows: [{ ...cutRow(cut, null, ''), id: 'draft' as ScenarioRowId }], keepUnallocatedAsCash: false }, review.holdings, review.clients);
  return (o.kind === 'refused' && o.refusals[0]!.unit) || null;
};

/** The live page's confirmation, in the worksheet's words, when the plan already holds rows (null: nothing to overwrite). */
export function aiaOverwriteQuestion(plan: ScenarioPlan): string | null {
  const n = plan.rows.length;
  if (n === 0) return null;
  return `The rebalancing plan already has ${n} row${n === 1 ? '' : 's'}.\n\nApplying the AI Analyst draft will overwrite that work.\n\nContinue?`;
}
