// Series of a look-through block and the rules that shorten them (contract I-33 LookthroughSeries; parity rows E-34, E-36,
// E-116; Q-47; AC-07, AC-08). Pure.
//
//   - `lines` is the full detail. What the source does not itemise is a line of its own, so the lines sum to 100.
//   - `shown` folds components of one dimension into one line that names the dimension ("Other issuers under 2%"). A line
//     for what the source does not itemise is never folded, because it is not known to be small. A negative component (a
//     hedge, a short position) is never folded either: it is not small, and folded it would net against small positive
//     lines.
//   - The legacy page cut its lists (10 sectors, 20 stocks, 12 debt sectors, 20 issuers) and dropped the rest without a
//     line; here the rest is always there.

import type { FoldRule, LookthroughBasis, LookthroughDimension, LookthroughLine, LookthroughSeries } from '../../model/lookthrough.ts';
import type { Provenance } from '../../model/value.ts';
import { present } from '../value.ts';

/** E-116, Q-47: components strictly under this share of the debt exposure are folded on the debt issuer, sector and
 * rating-detail charts; never on the buckets, the seven groups or equity. The three charts that fold are the three
 * series of computeDebt (debt.ts) given the 'under' rule; a known answer on the blocks pins which fold and which never do
 * (tests/unit/lookthrough/known-answers.test.ts). The Moderator's default, pending the owner. */
export const DEBT_OTHERS_THRESHOLD_PCT = 2;

/** The legacy list lengths of the equity block (07_engine.js:2104-2105), kept; the rest is folded, not dropped. */
export const TOP_EQUITY_SECTORS = 10;
export const TOP_COMPANIES = 20;

/** A difference between a basis and the sum of its lines smaller than this share (percent) is the source's own rounding
 * (it gives four decimals), shows as 0.00 and gets no line. */
export const REST_MIN_PCT = 0.005;

/** One component's exposure before it becomes a line. */
export type Amount = { key: string; label: string; cr: number };

export type SeriesInput = {
  dimension: LookthroughDimension;
  basis: LookthroughBasis;
  /** The basis' exposure, Crore; 0 or less gives an empty series. */
  exposure: number;
  amounts: readonly Amount[];
  /** A fixed order of keys; keys outside it follow, largest first. Without it the order is largest first. */
  order?: readonly string[];
  rule: FoldRule;
  /** CR-0040: lines that belong to the basis and are not of the dimension (no issuer, no credit rating): after the components, never
   * folded, never ranked. */
  beside?: readonly Amount[];
  /** CR-0040 (V-234 F6): a line beside that would print as 0.00 joins the folded line, where there is one. */
  foldSmallBeside?: boolean;
  /** The label of the folded line. */
  foldedLabel?: string;
  /** The label of the line for what the source does not itemise. */
  restLabel: string;
  /** The label of that line when it is negative (the source's weights add up to more than the basis); restLabel if absent. */
  negativeRestLabel?: string;
  prov: Provenance;
};

/** The label of a fold under a threshold: "Other issuers under 2%". */
export function underLabel(what: string, thresholdPct: number): string {
  return `Other ${what} under ${thresholdPct}%`;
}

const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

export function buildSeries(s: SeriesInput): LookthroughSeries {
  const out: LookthroughSeries = { dimension: s.dimension, basis: s.basis, lines: [], shown: [], rule: s.rule, folded: null };
  if (!(s.exposure > 0)) return out;
  const line = (key: string, label: string, kind: LookthroughLine['kind'], cr: number): LookthroughLine =>
    ({ key, label, kind, cr: present(cr, 'cr', s.prov), pct: present((cr / s.exposure) * 100, 'pct', s.prov) });
  const rank = (k: string): number => {
    const i = s.order ? s.order.indexOf(k) : -1;
    return i < 0 ? Number.MAX_SAFE_INTEGER : i;
  };
  const sorted = [...s.amounts].sort((a, b) => (rank(a.key) - rank(b.key)) || (b.cr - a.cr) || byCodeUnit(a.label, b.label) || byCodeUnit(a.key, b.key));
  const components = sorted.map((a) => ({ a, line: line(a.key, a.label, 'component', a.cr) }));
  let sum = 0;
  for (const { a } of components) sum += a.cr;
  const beside = (s.beside ?? []).filter((a) => a.cr !== 0).map((a) => line(`beside:${a.key}`, a.label, 'not-itemised', a.cr));
  for (const a of s.beside ?? []) sum += a.cr;
  const restCr = s.exposure - sum;
  const rest = Math.abs((restCr / s.exposure) * 100) >= REST_MIN_PCT ? [line('rest:not-itemised', restCr < 0 ? s.negativeRestLabel ?? s.restLabel : s.restLabel, 'not-itemised', restCr)] : [];
  out.lines = [...components.map((c) => c.line), ...beside, ...rest];

  const isFolded = (i: number, cr: number): boolean => cr >= 0
    && (s.rule.kind === 'top' ? i >= s.rule.limit : s.rule.kind === 'under' ? (cr / s.exposure) * 100 < s.rule.thresholdPct : false);
  const kept = components.filter((c, i) => !isFolded(i, c.a.cr));
  const folded = components.filter((c, i) => isFolded(i, c.a.cr));
  if (folded.length === 0) {
    out.shown = out.lines;
    return out;
  }
  const tiny = (s.foldSmallBeside ? s.beside ?? [] : []).filter((a) => a.cr > 0 && (a.cr / s.exposure) * 100 < REST_MIN_PCT);
  let foldedCr = 0;
  for (const a of [...folded.map((c) => c.a), ...tiny]) foldedCr += a.cr;
  const foldedLine = line('rest:folded', s.foldedLabel ?? 'Others', 'folded', foldedCr);
  out.shown = [...kept.map((c) => c.line), foldedLine, ...beside.filter((l) => !tiny.some((a) => l.key === `beside:${a.key}`)), ...rest];
  out.folded = { count: folded.length + tiny.length, pct: foldedLine.pct, keys: [...folded.map((c) => c.a.key), ...tiny.map((a) => `beside:${a.key}`)] };
  return out;
}

/** Adds exposure to a component; the first label seen for a key is kept. */
export function addAmount(m: Map<string, Amount>, key: string, label: string, cr: number): void {
  const a = m.get(key);
  if (a) a.cr += cr;
  else m.set(key, { key, label, cr });
}
