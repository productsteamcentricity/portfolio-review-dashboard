// What the concentration and overlap rules share (rule bank docs/new-build/observation-rule-bank.md §2, §4 items 1 and
// 2): the shapes of the engine figures they read, the guards that check them, and the formatting of a figure for a
// template. A rule reads figures; it never computes a new one: every percentage below is the engine's, unrounded, and
// is rounded here only for the text (views/format.ts excelFixed, the one rounding rule of the app, D-039).

import { displayRounded, excelFixed, formatIndian } from '../../views/format.ts';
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

/** The engine's allowance for a division's last digit at the cap (engine/aggregate/amc.ts ROUNDING). */
export const ENGINE_CAP_ROUNDING = 1e-9;
/** W-75c (financial review V-79 delta B1): the cap verdict is the ENGINE's, as the fund-house table (views/amc.ts) and slide C-11 show
 * it: the house's `breach` flag (engine/aggregate/amc.ts, unrounded share > cap + 1e-9), which the adapter copies into amc.rows; a row
 * without the flag (a typed input) gets the same comparison on the same unrounded figure. CON-01 fires on it and CON-02's "neither
 * breaches the cap" excludes on it: one test, the page's. */
export const aboveCap = (row: Pick<AmcRow, 'pct' | 'breach'>, cap: number): boolean =>
  (typeof row.breach === 'boolean' ? row.breach : row.pct > cap + ENGINE_CAP_ROUNDING);

/** The most decimals a share is printed with beside its cap verdict (views/amc.ts CAP_MAX_DECIMALS). */
const CAP_MAX_DECIMALS = 9;
/**
 * W-75c: a COPY of views/amc.ts capDecimals (not exported there; views/amc.ts is outside this lane), pinned equal to it by
 * tests/unit/observations/obs-cap-agreement.test.ts over a grid of shares and caps through buildAmcVM. The decimals of a share printed
 * beside its cap verdict: two, unless the share at two decimals reads as the cap itself; then the fewest that print it on the side of
 * the cap its verdict puts it (20.004 "20.004%" above, 19.996 "19.996%" within). A share within the cap equal to it prints as the cap.
 */
export function capShareDecimals(v: number, cap: number, above: boolean): number {
  if (displayRounded(v) !== displayRounded(cap)) return 2;
  if (!above && v >= cap) return 2;
  for (let d = 3; d <= CAP_MAX_DECIMALS; d++) {
    const r = displayRounded(v, d);
    if (above ? r > cap : r < cap) return d;
  }
  return 2;
}
/** W-75c: a house's share as the fund-house table prints it beside its cap verdict (views/format.ts displayPct at capShareDecimals). */
export const capShareText = (v: number, cap: number, above: boolean): string => `${formatIndian(v, capShareDecimals(v, cap, above))}%`;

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
export type AmcRow = { key: string; name: string; pct: number; kind?: 'house' | 'total' | 'not-given'; breach?: boolean | null };
export const isAmcRow = (v: unknown): v is AmcRow =>
  isObj(v) && isText(v.key) && isText(v.name) && isFiniteNum(v.pct)
  && (v.kind === undefined || v.kind === 'house' || v.kind === 'total' || v.kind === 'not-given')
  && (v.breach === undefined || v.breach === null || typeof v.breach === 'boolean');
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
