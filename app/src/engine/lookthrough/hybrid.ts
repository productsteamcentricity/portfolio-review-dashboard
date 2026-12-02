// Hybrid schemes: the sleeve split (parity row E-38; KI-055, KI-118) and net equity (E-134; OD-30a, Q-50). Pure.
//
// The split is the live page's, unchanged (07_engine.js, the hybrid branch of the look-through):
//   - equity sleeve: the stored equity weight. Market cap and sector mixes are shares of the sleeve; a stock's weight is
//     already a share of the whole scheme (KI-055).
//   - debt sleeve: the stored debt weight when it and the equity weight add up to at most 105, else 100 less the equity
//     weight. A scheme that hedges reports its stocks and the cash against its short futures, so the two weights add up
//     to more than 100 (27 of 244 schemes above 105 in the October 2026 data, arbitrage schemes near 170).
//
// Net equity: the equity of an arbitrage scheme is matched by short futures, so it carries no market direction. The gross
// figure stays the one every block uses (OD-30a); the second, labelled figure leaves arbitrage schemes' equity out. Equity
// savings and balanced advantage schemes also hedge part of their equity; the source does not say how much per scheme, so
// nothing is taken out for them. The Moderator's default, pending the owner.

/** Above this sum of the two stored weights the debt weight is not used (07_engine.js: (d.weight+_ew)<=105). Up to it the
 * stored weight is used, so a record whose weights add up to more than 100 and at most 105 is counted above its value:
 * equity plus debt exposure is up to 5% more than the value held (60 of the 239 hybrid records with both weights in the
 * October 2026 data, the worst 103.90). The legacy rule, kept until the owner decides (KI-342); a known answer pins it. */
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

/** An arbitrage scheme by its category (the live page's routing test). */
export function isArbitrageCategory(category: string | null): boolean {
  return /arbitrage/i.test(category ?? '');
}

/** A scheme whose equity is hedged (Q-50): arbitrage by its category, its own name or the analytics record's name. The
 * Moderator's default, pending the owner. */
export function isHedgedScheme(category: string | null, name: string, sourceKey: string): boolean {
  return isArbitrageCategory(category) || /\barbitrage\b/i.test(name) || /\barbitrage\b/i.test(sourceKey);
}
