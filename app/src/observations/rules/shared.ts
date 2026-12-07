// What the concentration and overlap rules share (rule bank docs/new-build/observation-rule-bank.md §2, §4 items 1 and
// 2): the shapes of the engine figures they read, the guards that check them, and the formatting of a figure for a
// template. A rule reads figures; it never computes a new one: every percentage below is the engine's, unrounded, and
// is rounded here only for the text (views/format.ts excelFixed, the one rounding rule of the app, D-039).

import { displayRounded, excelFixed } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';
import { notRankedWhy } from '../../engine/lookthrough/figures.ts';

/** A percent number for a text: two decimals, Excel's rounding, a hyphen-minus when negative (D-029). W-75 item 1: the sign
 * is the PRINTED figure's, so a value that rounds to zero at two decimals (-0.004) prints "0.00%", never "-0.00%". */
export function fmtPct(v: number): string {
  const fixed = excelFixed(v, DEFAULT_DECIMALS);
  return `${v < 0 && !/^[0.]*$/.test(fixed) ? '-' : ''}${fixed}%`;
}

/** W-75 item 6: a count and its noun, the noun singular for exactly 1 ("0 funds", "1 fund", "2 funds"). The one helper for every
 * count-plus-noun the observations print. `plural` defaults to the singular plus a plain "s" (no English rules: an irregular noun such
 * as "company" must pass its plural). Used with: fund, active equity fund, sleeve, other reason, rule. W-75b: never throws; a count
 * that is not a non-negative whole number (-1, 1.5, NaN) is printed as given, with the plural. */
export function countOf(n: number, singular: string, plural = `${singular}s`): string {
  return `${String(n)} ${n === 1 ? singular : plural}`;
}

/** W-75b: a percentage at the precision the texts print it (two decimals, the display rule D-039, signed, never -0). A rule that words
 * a comparison beside a printed figure ("past", "within", "behind", "more than") makes it on this number. */
export const printedPct = (v: number): number => displayRounded(v, DEFAULT_DECIMALS);
/** W-75b: a sum or difference of printed figures, kept at two decimals (removes float noise: 16.67 + 16.66 is 33.33 exactly). */
export const at2 = (v: number): number => Math.round(v * 100) / 100;

/** W-75b (financial review B1): "past the {cap}% per-house cap" is judged on the share AS PRINTED: 20.004 prints 20.00 and is not past
 * a 20% cap, 19.995 prints 20.00 and is not, 20.005 prints 20.01 and is. CON-01 fires on it and CON-02's "neither breaches the cap"
 * excludes on it: one test. The rule bank says "above" with no rounding: judging at the printed precision is a default awaiting the
 * owner (the Moderator's rule). The engine's own `breaches` flag (engine/aggregate/amc.ts) is unrounded and is not changed here. */
export const pastCap = (pct: number, cap: number): boolean => printedPct(pct) > cap;

/** A threshold for a text ("20" for the cap's "{cap}%"): as the table gives it, no rounding. */
export const fmtThreshold = (v: number): string => String(v);

export const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const isFiniteNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
export const isText = (v: unknown): v is string => typeof v === 'string' && v !== '';
export const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** A list of names for a text: "A", "A and B", "A, B and C". Wording: default awaiting the owner (the bank gives none). */
export function nameList(names: readonly string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * One fund house of the scope's mutual-fund book (model/lookthrough.ts AmcLine, its `pct` read as a number): the input
 * `amc.rows` is `AmcConcentration.houses`, largest first. A row marked 'total' (the screen's total row, from
 * `AmcConcentration.pctTotal`) or 'not-given' (holdings with no house, `notGiven`) is never a fund house: the rules skip it.
 */
export type AmcRow = { key: string; name: string; pct: number; kind?: 'house' | 'total' | 'not-given' };
export const isAmcRow = (v: unknown): v is AmcRow =>
  isObj(v) && isText(v.key) && isText(v.name) && isFiniteNum(v.pct)
  && (v.kind === undefined || v.kind === 'house' || v.kind === 'total' || v.kind === 'not-given');
export const isAmcRows = (v: unknown): v is readonly AmcRow[] => Array.isArray(v) && v.every(isAmcRow);
/** The fund houses alone: never the total row, never "house not given". */
export const housesOnly = (rows: readonly AmcRow[]): AmcRow[] => rows.filter((r) => (r.kind ?? 'house') === 'house');

/**
 * One line of a look-through series (model/lookthrough.ts LookthroughLine, its `pct` read as a number): a share of the
 * series' basis, largest component first. Only 'component' lines are a company or a sector; 'folded' and 'not-itemised'
 * lines are never one.
 */
export type SeriesLine = { key: string; label: string; kind: 'component' | 'folded' | 'not-itemised'; pct: number };
export const isSeriesLine = (v: unknown): v is SeriesLine =>
  isObj(v) && isText(v.key) && isText(v.label) && isFiniteNum(v.pct)
  && (v.kind === 'component' || v.kind === 'folded' || v.kind === 'not-itemised');
export const isSeriesLines = (v: unknown): v is readonly SeriesLine[] => Array.isArray(v) && v.every(isSeriesLine);
/** The component lines, largest first (ties by key, so the choice never depends on the source's order). W-38b (review V-34):
 * a line the engine never ranks as one of the largest of `dimension` (engine figures.ts notRankedWhy, the one definition the
 * engine's top shares use: a catch-all line such as the source's "Others" sector, a line of 0 or below) is left out, so a
 * rule never names it as one of the largest; it stays in the base (a default awaiting the owner). */
export const componentsByShare = (lines: readonly SeriesLine[], dimension: 'company' | 'equity-sector'): SeriesLine[] =>
  lines.filter((l) => l.kind === 'component' && notRankedWhy(dimension, l.label, l.pct) === null).sort((a, b) => b.pct - a.pct || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

/**
 * §4 item 2: a look-through figure whose coverage is below `coverage_qualify` says so: "across the {coverage_pct} of
 * {base} with look-through data". '' when the figure is whole or above the bar (the clause is dropped). The rule bank
 * does not word {base}: "the equity holdings" is the default awaiting the owner.
 */
export const COVERAGE_BASE_EQUITY = 'the equity holdings';
/** `coverage` is the LOWEST coverage of every look-through input the text rests on (RuleContext.lowestCoverage; review
 * V-21 R3), never one input's: a sentence is only as whole as its least covered figure. */
export function coverageClause(coverage: number | undefined, qualify: number, base: string): string {
  if (coverage === undefined || coverage >= qualify) return '';
  return ` across the ${fmtPct(coverage * 100)} of ${base} with look-through data`;
}
