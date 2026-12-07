// CON-01 AMC cap breach (rule bank docs/new-build/observation-rule-bank.md:378-380):
//   line 379 "Trigger: any house above `amc_cap_pct` of the MF book."
//   line 380 "Text: "{amc} runs {pct} of the mutual fund book, past the {cap}% per-house cap. A manager exit, process
//            change or strategy drift at that house would move the whole portfolio." A (RO): "Trimming toward the cap
//            would cut house-level risk without disturbing the asset mix." A (RB): adds the post-proposal share."
// Driver risk, SWOT W then T (§6.10). The owner's ruling of 3 Dec 2026, "Family only" (OD-1): the cap is tested on the
// family scope only; a client's or an advisor's scope has its shares and no breach observation (silent here).
// "Strictly above 20.00%" (docs/DATA_DICTIONARY.md:684): a house at the cap is within it. W-75b: judged on the share as the
// sentence prints it (shared.ts pastCap; 20.004 prints 20.00 and is not past the cap; default awaiting the owner). The engine's
// `breaches` (engine/aggregate/amc.ts, unrounded with 1e-9) may differ for a share in (20, 20.005): reported, not changed here.
// One observation per house above the cap, the house's key as its subject.
// Default awaiting the owner: severity 'attention' (the bank gives none); affected share = the house's share of the MF
// book; the RB post-proposal clause is not built (M8: no scenario input yet), so RB prints the RO text.

import { defineRule } from '../framework.ts';
import { fmtPct, fmtThreshold, housesOnly, isAmcRows, pastCap } from './shared.ts';

export const CON_01 = defineRule({
  id: 'CON-01',
  version: 1,
  family: 'concentration',
  modes: ['RO', 'RB'],
  scopes: ['family'],
  section: 'concentration',
  driver: 'risk',
  swot: ['W', 'T'],
  legacy: ['L-C6', 'L-W1', 'L-T2'],
  inputs: {
    houses: { path: 'amc.rows', is: isAmcRows },
  },
  thresholds: ['amc_cap_pct'],
  templates: {
    RO: {
      diagnosis: '{amc} runs {pct} of the mutual fund book, past the {cap}% per-house cap.',
      evidence: '',
      implication: 'A manager exit, process change or strategy drift at that house would move the whole portfolio.',
      action: 'Trimming toward the cap would cut house-level risk without disturbing the asset mix.',
    },
  },
  evaluate(ctx) {
    if (ctx.scopeKey !== 'family') return [];
    const cap = ctx.t.amc_cap_pct;
    return housesOnly(ctx.values.houses)
      .filter((h) => pastCap(h.pct, cap))
      .map((h) => ({
        severity: 'attention' as const,
        subject: h.key,
        affectedShare: Math.min(1, h.pct / 100),
        evidence: [
          ctx.evidence('houses', { metric: `amc.rows[${h.key}].pct`, value: h.pct, unit: 'pct' }),
          ctx.evidence('houses', { metric: `amc.rows[${h.key}].name`, value: h.name, unit: 'label' }),
        ],
        fills: { amc: h.name, pct: fmtPct(h.pct), cap: fmtThreshold(cap) },
      }));
  },
});
