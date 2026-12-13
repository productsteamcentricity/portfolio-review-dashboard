// Contributors and laggards (milestone M3a, NB-M3a; parity row E-29; contract I-31 Contributions; KI-006). A port of
// the legacy contribLag (index.html, 07_engine.js:2092):
//   - one line per instrument (the legacy grouped by holding name): its market value summed, its XIRR the market-value
//     weighted XIRR of its holdings;
//   - allocation = the line's market value over the scope's total market value (every holding of the scope, including
//     those without an XIRR, as the legacy totalCMV), contribution = allocation % x XIRR / 100, in percentage points:
//     an approximation, not an attribution (R-AN-10: the method is labelled);
//   - a holding without an XIRR, or without a positive market value, is left out of the lines and counted in the
//     coverage, never counted as 0% (KI-006);
//   - the legacy order and ties: contributors are the top five by contribution, then allocation, then market value;
//     laggards the bottom five of the other lines by the reverse order; drags every negative line, most negative first.
// One correction (E-29, "the all-negative guard"): when no line contributes positively, no line is called a
// contributor; the laggards are then the bottom five of all lines.
// W-144b (the Moderator's decisions D147 (2) and D149 under the owner's delegation of 10 Dec 2026): at a scope total of
// exactly 0 or below zero a share of it means nothing, so every line's allocation and contribution are NOT APPLICABLE
// (pctOf's reasons), no line is a contributor, laggard or drag, and `base` says which; the XIRRs and the coverage stay.
// Pure: no globals.

import type { Contributions, ContributionRow, ReturnsCoverage } from '../../model/returns.ts';
import type { HoldingId } from '../../model/ids.ts';
import type { Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { moneyTotal } from '../aggregate/sum.ts';

export const TOP_N = 5;

/** One holding of the scope, with its market value (Crore) and its XIRR (percent number), either possibly missing. */
export type ContributionInput = {
  holdingId: HoldingId;
  /** The line the holding belongs to (one instrument): holdings with the same key are one line. */
  lineKey: string;
  label: string;
  cmvCr: Value<number>;
  xirrPct: Value<number>;
};

type Line = { key: string; label: string; holdingIds: HoldingId[]; cmv: number; wx: number; alloc: number; fund: number; contrib: number };

export function computeContributions(inputs: readonly ContributionInput[], sources: readonly string[] = []): Contributions {
  const prov = (method: string) => ({ sources: [...sources], method });
  let total = 0;
  const parts: number[] = [];
  for (const h of inputs) if (h.cmvCr.kind === 'value') { total += h.cmvCr.v; parts.push(h.cmvCr.v); }
  // W-153 (the Moderator's decisions D149 (2) and D154 (1) under the owner's delegation of 10 Dec 2026): a total that is
  // zero to the paisa is exactly 0, so `base` is 'zero' for a rounding residue of either sign.
  total = moneyTotal(total, parts);
  const lines = new Map<string, Line>();
  let includedHoldings = 0;
  let coveredCmv = 0;
  for (const h of inputs) {
    if (h.xirrPct.kind !== 'value' || h.cmvCr.kind !== 'value' || !(h.cmvCr.v > 0)) continue;
    includedHoldings++;
    coveredCmv += h.cmvCr.v;
    const l = lines.get(h.lineKey) ?? { key: h.lineKey, label: h.label, holdingIds: [], cmv: 0, wx: 0, alloc: 0, fund: 0, contrib: 0 };
    l.holdingIds.push(h.holdingId);
    l.cmv += h.cmvCr.v;
    l.wx += h.xirrPct.v * h.cmvCr.v;
    lines.set(h.lineKey, l);
  }
  const base: Contributions['base'] = total > 0 ? 'positive' : total === 0 ? 'zero' : 'negative';
  const arr = [...lines.values()].map((l) => {
    const fund = l.wx / l.cmv;
    const alloc = total ? (l.cmv / total) * 100 : 0;
    return { ...l, fund, alloc, contrib: (alloc * fund) / 100 };
  });
  const desc = arr.slice().sort((a, b) => (b.contrib - a.contrib) || (b.alloc - a.alloc) || (b.cmv - a.cmv));
  const ranked = base === 'positive';
  const allNegative = ranked && !arr.some((x) => x.contrib > 0);
  const contributors = !ranked || allNegative ? [] : desc.slice(0, TOP_N).map((x) => x.key);
  const cset = new Set(contributors);
  const laggards = !ranked ? [] : arr.filter((x) => !cset.has(x.key))
    .sort((a, b) => (a.contrib - b.contrib) || (a.alloc - b.alloc) || (a.cmv - b.cmv))
    .slice(0, TOP_N).map((x) => x.key);
  const drags = !ranked ? [] : arr.filter((x) => x.contrib < 0).sort((a, b) => a.contrib - b.contrib).map((x) => x.key);
  const noShare = base === 'zero' ? 'the total market value is 0' : 'the total market value is below zero';

  const rows: ContributionRow[] = desc.map((l) => ({
    key: l.key,
    label: l.label,
    holdingIds: l.holdingIds,
    cmv: present(l.cmv, 'cr', prov('sum of the holdings\' market value')),
    allocationPct: ranked
      ? present(l.alloc, 'pct', prov('market value over the scope\'s total market value'))
      : missing(STATUS.NOT_APPLICABLE, noShare, prov('market value over the scope\'s total market value')),
    xirr: present(l.fund, 'pct', prov('market-value weighted XIRR of the holdings')),
    contributionPp: ranked
      ? present(l.contrib, 'pp', prov('allocation x XIRR (an approximation, not an attribution)'))
      : missing(STATUS.NOT_APPLICABLE, noShare, prov('allocation x XIRR (an approximation, not an attribution)')),
  }));
  const coverage: ReturnsCoverage = {
    share: total > 0 ? Math.min(1, coveredCmv / total) : 0,
    basis: 'cmv',
    included: includedHoldings,
    excluded: inputs.length - includedHoldings,
  };
  return { method: 'allocation-x-xirr', rows, contributors, laggards, drags, allNegative, base, coverage };
}
