// Hybrid schemes: the sleeve split (parity row E-38; KI-055, KI-118, KI-342) and net equity (E-134; OD-30a, Q-50). Pure.
//
// The split is the live page's, unchanged (07_engine.js, the hybrid branch of the look-through):
//   - equity sleeve: the stored equity weight. Market cap and sector mixes are shares of the sleeve; a stock's weight is
//     already a share of the whole scheme (KI-055).
//   - debt sleeve: the stored debt weight when it and the equity weight add up to at most 105, else 100 less the equity
//     weight. A scheme that hedges reports its stocks and the cash against its short futures, so the two weights add up
//     to more than 100 (27 of 244 schemes above 105 in the October 2026 data, arbitrage schemes near 170).
//
// A record whose two stated weights add up to more than 100 (KI-342) follows the owner's ruling of 3 Dec 2026 (hybridSleeves):
//   "Check if the cash position shows negative, if yes then subtract it from equities because hybrid funds might have hedged
//   their equity positions which will overstate their equity holdings, its important to have a look at the net equity
//   exposure. If the cash position is not given, then scale down to 100%."
// The cash position is the debt analytics' rating line "Cash & Equivalent", a share of the debt sleeve, times the stated debt
// weight. A cash position of zero or more, or a total still above 100 after the subtraction, is not covered by the ruling:
// such a record keeps the split above and says so in its rule. In the October 2026 data every one of the 87 records above 100
// gives a positive cash position (no record of the three analytics blocks holds a negative number), so none is changed yet.
//
// Net equity: the equity of an arbitrage scheme is matched by short futures, so it carries no market direction. The gross
// figure stays the one every block uses (OD-30a); the second, labelled figure leaves arbitrage schemes' equity out. Equity
// savings and balanced advantage schemes also hedge part of their equity; the source does not say how much per scheme, so
// nothing is taken out for them. The Moderator's default, pending the owner.

import type { SleeveSum, SleeveSumRule } from '../../model/lookthrough.ts';

/** Above this sum of the two stored weights the debt weight is not used (07_engine.js: (d.weight+_ew)<=105). Up to it the
 * stored weight is used, so a record whose weights add up to more than 100 and at most 105, and that no rule of the owner's
 * ruling of 3 Dec 2026 covers, is counted above its value: equity plus debt exposure is up to 5% more than the value held
 * (60 of the 239 hybrid records with both weights in the October 2026 data, the worst 103.90; all 60 give a positive cash
 * position, a case the ruling does not cover). KI-342; known answers pin each case. */
export const SLEEVE_SUM_MAX = 105;

/**
 * The debt sleeve's share of the scheme, percent number, from the stored weights, and where it came from. Null when the
 * record has neither weight: the live page then assumed the whole scheme is debt; here the sleeve has no data (no scheme of
 * the October 2026 data is like that).
 */
export function debtSleeveWeight(equityWeight: number | null, debtWeight: number | null): { weightPct: number; weightFrom: 'source' | 'complement' } | null {
  if (debtWeight !== null && (equityWeight === null || debtWeight + equityWeight <= SLEEVE_SUM_MAX)) return { weightPct: debtWeight, weightFrom: 'source' };
  return equityWeight === null ? null : { weightPct: Math.max(0, 100 - equityWeight), weightFrom: 'complement' };
}

/** The split of a hybrid record, and for a record whose stated weights add up to more than 100 what was stated and the rule
 * applied. `equityFactor` is what the stated equity weight was multiplied by: the company lines, weights in the whole
 * scheme, take the same factor so that they stay inside the sleeve. */
export type HybridSplit = {
  equityPct: number | null;
  debt: { weightPct: number; weightFrom: 'source' | 'complement' | 'scaled' } | null;
  equityFactor: number;
  sleeveSum: SleeveSum | null;
};

/** The owner's ruling of 3 Dec 2026 on a record above 100 (see the header); `cashOfDebtPct` is the rating line "Cash &
 * Equivalent" as the source gives it (a share of the debt sleeve), null when the source has none. */
export function hybridSleeves(equityWeight: number | null, debtWeight: number | null, cashOfDebtPct: number | null): HybridSplit {
  const stored: HybridSplit = { equityPct: equityWeight, debt: debtSleeveWeight(equityWeight, debtWeight), equityFactor: 1, sleeveSum: null };
  if (equityWeight === null || debtWeight === null || !(equityWeight > 0) || equityWeight + debtWeight <= 100) return stored;
  const cashPct = cashOfDebtPct === null ? null : (cashOfDebtPct * debtWeight) / 100;
  const stated = (rule: SleeveSumRule): SleeveSum => ({ statedEquityPct: equityWeight, statedDebtPct: debtWeight, cashPct, rule });
  if (cashPct === null) {
    const k = 100 / (equityWeight + debtWeight);
    return { equityPct: equityWeight * k, debt: { weightPct: debtWeight * k, weightFrom: 'scaled' }, equityFactor: k, sleeveSum: stated('scaled-to-100') };
  }
  if (!(cashPct < 0)) return { ...stored, sleeveSum: stated('not-ruled-cash-not-negative') };
  const net = Math.max(0, equityWeight + cashPct);
  if (net + debtWeight > 100 + SUM_ROUNDING) return { ...stored, sleeveSum: stated('not-ruled-over-100-after-cash') };
  return { equityPct: net, debt: { weightPct: debtWeight, weightFrom: 'source' }, equityFactor: net / equityWeight, sleeveSum: stated('negative-cash-from-equity') };
}

/** A total of 100 after the subtraction is within it, also when the arithmetic leaves a last digit over. */
const SUM_ROUNDING = 1e-9;

/** An arbitrage scheme by its category (the live page's routing test). */
export function isArbitrageCategory(category: string | null): boolean {
  return /arbitrage/i.test(category ?? '');
}

/** A scheme whose equity is hedged (Q-50): arbitrage by its category, its own name or the analytics record's name.
 * The Moderator's default, pending the owner. */
export function isHedgedScheme(category: string | null, name: string, sourceKey: string): boolean {
  return isArbitrageCategory(category) || /\barbitrage\b/i.test(name) || /\barbitrage\b/i.test(sourceKey);
}
