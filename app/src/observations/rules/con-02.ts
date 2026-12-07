// CON-02 Top-two houses or near the cap (rule bank docs/new-build/observation-rule-bank.md:382-384):
//   line 383 "Trigger: top two at least `amc_top2_watch_pct`, or the largest within `amc_near_cap_pp` of the cap.
//            Severity watch."
//   line 384 "Text: "{amc_1} at {pct_1} and {amc_2} at {pct_2}: neither breaches the cap, but together they are more
//            than a third of the mutual fund book, so new money is better directed to other houses.""
// Driver risk, SWOT T (§6.10). The top-two share is the engine's figure `amc.top2Pct` (§2), never added up here.
// The rule speaks of the cap, which is tested on the family scope only (the owner's ruling of 3 Dec 2026, "Family
// only"): silent on a client's or an advisor's scope (default awaiting the owner). Its text says "neither breaches the
// cap", so it is silent when the largest house is above the cap (CON-01 speaks then).
// Wording: default awaiting the owner for the near-cap case alone (top two under `amc_top2_watch_pct`), which the bank
// does not word: "{amc_1} is within {near_pp} percentage points of the {cap}% cap" in place of the top-two clause.

import { defineRule, isNumber } from '../framework.ts';
import { fillTemplate, WITHHELD_FILL } from '../compose.ts';
import { fmtPct, fmtThreshold, housesOnly, isAmcRows } from './shared.ts';
import { displayRounded } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';

const CAP_ROUNDING = 1e-9;
/** line 384, the bank's clause. */
const TOP2_CLAUSE = 'together they are more than a third of the mutual fund book';
/** W-75 item 3: a third of the book at two decimals. The rule fires from `amc_top2_watch_pct` (33.00, D-030, unchanged), but
 * "more than a third" is not true for a top-two share that prints 33.00 to 33.33 (judged at two decimals, the display rule).
 * Default awaiting the owner: the rule still fires and the diagnosis that carries the clause is WITHHELD (compose.ts
 * WITHHELD_FILL; "wording awaiting the owner" on the screen, never in the text or an export), with the implication, which
 * begins "so" and gives the clause's consequence. Owner question: (a) as built, (b) fire only above 33.33, (c) the owner's
 * wording for this band. */
export const A_THIRD_PRINTED = 33.33;
/** wording: default awaiting the owner (the bank words only the top-two case). */
const NEAR_CAP_CLAUSE = '{amc_1} is within {near_pp} percentage points of the {cap}% cap';

export const CON_02 = defineRule({
  id: 'CON-02',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  scopes: ['family'],
  section: 'concentration',
  driver: 'risk',
  swot: ['T'],
  inputs: {
    houses: { path: 'amc.rows', is: isAmcRows },
    top2Pct: { path: 'amc.top2Pct', is: isNumber },
  },
  thresholds: ['amc_cap_pct', 'amc_top2_watch_pct', 'amc_near_cap_pp'],
  templates: {
    RO: {
      diagnosis: '{amc_1} at {pct_1} and {amc_2} at {pct_2}: neither breaches the cap, but {watch_clause},',
      evidence: '',
      implication: 'so new money is better directed to other houses.',
    },
  },
  evaluate(ctx) {
    if (ctx.scopeKey !== 'family') return [];
    const { amc_cap_pct: cap, amc_top2_watch_pct: top2Bar, amc_near_cap_pp: nearPp } = ctx.t;
    const houses = housesOnly(ctx.values.houses);
    const [h1, h2] = houses;
    if (h1 === undefined || h2 === undefined) return [];
    if (h1.pct > cap + CAP_ROUNDING) return [];
    const top2 = ctx.values.top2Pct;
    const top2Hit = top2 >= top2Bar;
    const nearHit = cap - h1.pct <= nearPp;
    if (!top2Hit && !nearHit) return [];
    const figures = { amc_1: h1.name, near_pp: fmtThreshold(nearPp), cap: fmtThreshold(cap) };
    const clause = fillTemplate(top2Hit ? TOP2_CLAUSE : NEAR_CAP_CLAUSE, figures);
    return [{
      severity: 'watch' as const,
      affectedShare: Math.min(1, top2 / 100),
      evidence: [
        ctx.evidence('houses', { metric: `amc.rows[${h1.key}].pct`, value: h1.pct, unit: 'pct' }),
        ctx.evidence('houses', { metric: `amc.rows[${h2.key}].pct`, value: h2.pct, unit: 'pct' }),
        ctx.evidence('top2Pct'),
      ],
      fills: {
        amc_1: h1.name, pct_1: fmtPct(h1.pct), amc_2: h2.name, pct_2: fmtPct(h2.pct),
        watch_clause: 'text' in clause ? clause.text : '',
        ...(top2Hit && displayRounded(top2, DEFAULT_DECIMALS) <= A_THIRD_PRINTED ? { [WITHHELD_FILL]: 'diagnosis,implication' } : {}),
      },
    }];
  },
});
