// Hybrid schemes: the sleeve split (parity row E-38; KI-055, KI-118, KI-342) and net equity (E-134; OD-30a, Q-50). Pure.
//
// The stored split is the live page's (07_engine.js, the hybrid branch of the look-through):
//   - equity sleeve: the stored equity weight. Market cap and sector mixes are shares of the sleeve; a stock's weight is
//     already a share of the whole scheme (KI-055).
//   - debt sleeve: the stored debt weight when it and the equity weight add up to at most 105, else 100 less the equity
//     weight.
//
// The vendor's negative rows (KI-342; the owner's ruling of 3 Dec 2026). The monthly build drops every vendor row whose
// holding is 0 or below, so a scheme that reports a negative cash line or short futures legs adds up to more than 100 in
// HYBRID_ANALYTICS (87 of 239 records with both weights in the October 2026 data). The build keeps those rows for the new
// application in data/refdata/vendor-rows/HYBRID_NEGATIVE_ROWS.json (buildtools/build_refresh.js buildNegativeRows), and
// they are counted here as the owner ruled:
//   - a negative cash line reduces the debt and cash sleeve; equity stays as the fund holds it ("Reduce debt/cash");
//   - short futures legs: the shares held are the gross equity; gross less the short legs is the net equity exposure
//     ("Show gross and net"); the hedged share of the sleeve (`hedgedPct`) comes from the legs;
//   - sold options (the option kinds, below 0) are netted against equity the same way ("Net them like futures"): the
//     hedged share is (short futures + sold options) over gross, and net is gross less both; the two totals stay apart;
//   - any other negative derivative row (interest-rate swaps, the vendor's "Other Derivaties") is not an equity hedge: a
//     line of its own, as its sign says, in neither sleeve.
// The file keeps codes, not names (it is public): ISINs, fixed kinds, the debt mixes' own labels and numbers.
// With the rows counted a record that adds up to 100 (within SUM_TOLERANCE) is ruled ('vendor-rows'). A record that still
// does not, or that adds up to more than 100 without rows, is left as stored and marked as not ruled.
//
// Net equity without row data: the equity of an arbitrage scheme is matched by short futures, so it carries no market
// direction (E-134, the all-or-nothing flag isHedgedScheme). A scheme whose rows rule it and list short legs takes its hedged
// share from them, and the flag is not used for it; any other scheme keeps the flag (no rows read, rows not at 100, or no
// legs listed: in October 2026 the vendor lists no legs for 28 of the 40 schemes the flag calls arbitrage).

import type { SleeveSum, SleeveSumRule } from '../../model/lookthrough.ts';

/** Above this sum of the two stored weights the debt weight is not used (07_engine.js: (d.weight+_ew)<=105). Up to it the
 * stored weight is used. Only a record the rows do not rule takes this split. KI-342; known answers pin each case. */
export const SLEEVE_SUM_MAX = 105;

/** How far from 100 a record may add up and still count as 100: the vendor's weights are rounded to 4 places, and a
 * scheme's rows to 6. */
export const SUM_TOLERANCE = 0.02;

/**
 * The debt sleeve's share of the scheme, percent number, from the stored weights, and where it came from. Null when the
 * record has neither weight: the live page then assumed the whole scheme is debt; here the sleeve has no data (no scheme of
 * the October 2026 data is like that).
 */
export function debtSleeveWeight(equityWeight: number | null, debtWeight: number | null): { weightPct: number; weightFrom: 'source' | 'complement' } | null {
  if (debtWeight !== null && (equityWeight === null || debtWeight + equityWeight <= SLEEVE_SUM_MAX)) return { weightPct: debtWeight, weightFrom: 'source' };
  return equityWeight === null ? null : { weightPct: Math.max(0, 100 - equityWeight), weightFrom: 'complement' };
}

/** A negative cash row: its value (percent of the scheme, below 0) and the debt sleeve's sector, rating and issuer lines the
 * monthly build gives it (null: the build found no label the debt mixes already use, and the row is taken off no line of
 * that mix; none in October 2026). */
export type NegativeCashRow = { pct: number; sector: string | null; rating: string | null; issuer: string | null };
/** The kinds of the other negative derivative rows (buildtools/build_refresh.js OTHER_KINDS). The option kinds are sold
 * options and net equity; the other two do not. A kind the engine does not know is read as 'other-derivative'. */
export const OTHER_KINDS = ['option-written-call', 'option-written-put', 'option-other', 'interest-rate-swap', 'other-derivative'] as const;
export type OtherKind = (typeof OTHER_KINDS)[number];
export const isOptionKind = (k: OtherKind): boolean => k.startsWith('option-');
/** The negative rows of one scheme: codes and numbers, no names. */
export type HybridNegativeRows = {
  cash: NegativeCashRow[];
  /** Short futures legs: the ISIN (null when the vendor gives none) and the value. */
  futures: Array<{ isin: string | null; pct: number }>;
  /** Any other negative derivative row: its kind, the value and the ISIN of the underlying (null when none). */
  other: Array<{ kind: OtherKind; pct: number; isin: string | null }>;
};

const str = (x: unknown): string | null => (typeof x === 'string' ? x : null);
const kindOf = (x: unknown): OtherKind => ((OTHER_KINDS as readonly unknown[]).includes(x) ? (x as OtherKind) : 'other-derivative');
const neg = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) && x < 0 ? x : null);
const list = (x: unknown): unknown[][] => (Array.isArray(x) ? x.filter((r): r is unknown[] => Array.isArray(r)) : []);

/** One scheme's entry of HYBRID_NEGATIVE_ROWS.json; null when it is not an object. A row whose value is not a number below
 * 0 is not read; a code or label that is not text reads as null. Rows: cash [pct, sector, rating, issuer], futures
 * [isin, pct], other [kind, pct, isin]. */
export function readNegativeRows(entry: unknown): HybridNegativeRows | null {
  if (entry === null || typeof entry !== 'object' || Array.isArray(entry)) return null;
  const e = entry as Record<string, unknown>;
  const out: HybridNegativeRows = { cash: [], futures: [], other: [] };
  for (const [v, sector, rating, issuer] of list(e.cash)) {
    const pct = neg(v);
    if (pct !== null) out.cash.push({ pct, sector: str(sector), rating: str(rating), issuer: str(issuer) });
  }
  for (const [isin, v] of list(e.futures)) {
    const pct = neg(v);
    if (pct !== null) out.futures.push({ isin: str(isin), pct });
  }
  for (const [kind, v, isin] of list(e.other)) {
    const pct = neg(v);
    if (pct !== null) out.other.push({ kind: kindOf(kind), pct, isin: str(isin) });
  }
  return out;
}

const total = (r: ReadonlyArray<{ pct: number }>): number => r.reduce((s, x) => s + x.pct, 0);

/** The split of a hybrid record. `equityPct` is the gross equity (the stored weight, the shares held); `shortFuturesPct`
 * the short futures legs and `shortOptionsPct` the sold options (each 0 or below) when the rows rule the record, else
 * null; `sleeveSum` what was stated and the rule, for a record the rows change or that does not add up to 100. */
export type HybridSplit = {
  equityPct: number | null;
  debt: { weightPct: number; weightFrom: 'source' | 'complement' | 'rows' } | null;
  shortFuturesPct: number | null;
  shortOptionsPct: number | null;
  sleeveSum: SleeveSum | null;
};

/** The split of a hybrid record from its stored weights and, when the scheme's rows were read, its negative rows. */
export function hybridSleeves(equityWeight: number | null, debtWeight: number | null, rows: HybridNegativeRows | null): HybridSplit {
  const stored: HybridSplit = { equityPct: equityWeight, debt: debtSleeveWeight(equityWeight, debtWeight), shortFuturesPct: null, shortOptionsPct: null, sleeveSum: null };
  const cash = rows ? total(rows.cash) : 0;
  const fut = rows ? total(rows.futures) : 0;
  const opt = rows ? total(rows.other.filter((r) => isOptionKind(r.kind))) : 0;
  const other = rows ? total(rows.other.filter((r) => !isOptionKind(r.kind))) : 0;
  const hasNegative = rows !== null && rows.cash.length + rows.futures.length + rows.other.length > 0;
  const mark = (rule: SleeveSumRule): SleeveSum => ({
    statedEquityPct: equityWeight, statedDebtPct: debtWeight,
    cashPct: hasNegative ? cash : null, shortFuturesPct: hasNegative ? fut : null, shortOptionsPct: hasNegative ? opt : null,
    otherDerivativesPct: hasNegative ? other : null, rule,
  });
  if (equityWeight === null && debtWeight === null) return stored;
  const stated = (equityWeight ?? 0) + (debtWeight ?? 0);
  if (hasNegative) {
    if (Math.abs(stated + cash + fut + opt + other - 100) > SUM_TOLERANCE) return { ...stored, sleeveSum: mark('not-ruled-not-100-after-rows') };
    const d = (debtWeight ?? 0) + cash;
    return { equityPct: equityWeight, debt: d > 0 ? { weightPct: d, weightFrom: 'rows' } : null, shortFuturesPct: fut, shortOptionsPct: opt, sleeveSum: mark('vendor-rows') };
  }
  if (equityWeight === null) return debtWeight! > 100 + SUM_TOLERANCE ? { ...stored, sleeveSum: mark('not-ruled-debt-over-100') } : stored;
  if (debtWeight !== null && stated > 100 + SUM_TOLERANCE) return { ...stored, sleeveSum: mark('not-ruled-over-100') };
  return stored;
}

/** The hedged share of a record's equity sleeve from its short legs, percent number: the size of the short futures and the
 * sold options together over the gross equity. Above 100 when the legs are larger than the shares held (net short); 0
 * without legs. */
export function hedgedPctOfRows(grossEquityPct: number, shortFuturesPct: number, shortOptionsPct = 0): number {
  const legs = shortFuturesPct + shortOptionsPct;
  return grossEquityPct > 0 && legs < 0 ? (-legs / grossEquityPct) * 100 : 0;
}

/** A debt mix (shares of the stored sleeve) with the negative cash rows taken off their own lines: amounts in the scheme,
 * less the rows, as shares of the reduced sleeve. A line the rows name that the mix does not have is added, below 0; a row
 * with no line for the mix (null) is taken off no line of it. */
export function reduceMix(mix: ReadonlyArray<{ label: string; pct: number }>, storedDebtPct: number, reducedDebtPct: number,
  cash: readonly NegativeCashRow[], lineOf: (r: NegativeCashRow) => string | null): Array<{ label: string; pct: number }> {
  const amount = new Map<string, number>();
  for (const x of mix) amount.set(x.label, (amount.get(x.label) ?? 0) + (x.pct * storedDebtPct) / 100);
  for (const r of cash) { const l = lineOf(r); if (l !== null) amount.set(l, (amount.get(l) ?? 0) + r.pct); }
  return [...amount].map(([label, a]) => ({ label, pct: (a / reducedDebtPct) * 100 }));
}

/**
 * The owner's ruling of 3 Dec 2026 on negative lines in a debt breakdown: "Net into the cash line": a negative line is taken
 * off the cash line of the same breakdown, so every line shown is a net position, and the breakdown adds up to the same total.
 * The cash line of a breakdown is the line the scheme's negative cash rows name in it (the label the vendor gives its cash in
 * that mix: "Cash & Equivalent" in the rating mix, "Others" in the sector mix, "Net Current Asset" or "Cash & Cash Equivalent"
 * in the issuer mix in the October 2026 data); none when the rows name no line, or different lines. Where there is no cash
 * line, or it would go below 0 (also when it is itself the negative line), nothing is netted: the true values stay, each
 * negative line flagged by the view, and the case is with the owner (no rule of the engine's own).
 */
export type CashNetting = 'netted' | 'no-negative-line' | 'no-cash-line' | 'cash-line-below-zero';
export function netIntoCash(mix: ReadonlyArray<{ label: string; pct: number }>, cashLabel: string | null): { mix: Array<{ label: string; pct: number }>; result: CashNetting } {
  const same = mix.map((x) => ({ ...x }));
  const cash = cashLabel === null ? undefined : same.find((x) => x.label === cashLabel);
  const negative = same.filter((x) => x.pct < 0 && x !== cash);
  if (negative.length === 0) return { mix: same, result: cash !== undefined && cash.pct < 0 ? 'cash-line-below-zero' : 'no-negative-line' };
  if (cash === undefined) return { mix: same, result: 'no-cash-line' };
  let net = cash.pct;
  for (const x of negative) net += x.pct;
  if (net < 0) return { mix: same, result: 'cash-line-below-zero' };
  return { mix: same.filter((x) => !negative.includes(x)).map((x) => (x === cash ? { label: x.label, pct: net } : x)), result: 'netted' };
}

/** The cash line of a breakdown: the one line the scheme's negative cash rows name in it; null when they name none or several. */
export function cashLineOf(cash: readonly NegativeCashRow[], lineOf: (r: NegativeCashRow) => string | null): string | null {
  const labels = new Set(cash.map(lineOf));
  const [only] = [...labels];
  return labels.size === 1 && only !== undefined && only !== null ? only : null;
}

/** An arbitrage scheme by its category (the live page's routing test). */
export function isArbitrageCategory(category: string | null): boolean {
  return /arbitrage/i.test(category ?? '');
}

/** A scheme whose equity is hedged (Q-50): arbitrage by its category, its own name or the analytics record's name.
 * The Moderator's default, pending the owner. */
export function isHedgedScheme(category: string | null, name: string, sourceKey: string): boolean {
  return isArbitrageCategory(category) || /\barbitrage\b/i.test(name) || /\barbitrage\b/i.test(sourceKey);
}
