// PERF-06 Persistent trailing laggards (rule bank docs/new-build/observation-rule-bank.md §6.5; legacy L-T4 to L-T6):
//   "Trigger: a held fund behind its category benchmark on any of 1Y, 3Y or 5Y (severity watch, one evidence item per
//    tenor, as the legacy threat bullets do); attention when behind on at least `persistence_tenors` tenors."
//   "Text (RO): "{fund_list} lag on both the {tenor_a} and {tenor_b} readings, so they warrant a switch review rather
//    than continued monitoring." RB: links each fund to its action in the plan." (RB: M8; RB falls back to RO here.)
// Driver return, SWOT T (§6.10).
// Figures read, never computed: `perf.byFund.vsBenchmark` (the adapter's rows of the funds with at least one tenor where
// both the fund's return and its benchmark's are present; the benchmark is the one the engine identified, of the same
// as-on date). "Behind" is the fund's return STRICTLY below the benchmark's on a tenor where both are present; a missing
// tenor is neither behind nor ahead. With no comparable tenor in any fund the input is missing, so the rule is "not
// evaluated" with the reason.
// READINGS (W-93, owner's rulings of 8 and 9 Dec 2026): on each tenor the gap is the benchmark's figure minus the fund's,
// both AS PRINTED (two decimals, behindLine), counted in whole hundredths (printedGapHundredths), never a raw float
// difference: 12.10 against 12.00 prints "0.10" and lags. A gap of PERF_06_LAG_HUNDREDTHS (0.10 pp) or more is LAGGING;
// a gap of 0.01 to 0.09 is IN LINE ("for a fund behind the benchmark by less than 0.10 points, mention it is in line";
// exactly 0.10 lagging is a default of the Moderator, the owner's words leave 0.10 itself open).
// TEXT (W-93, W-101): two templates.
//   - diagnosis, the owner's sentences, filled only for a fund lagging on ANY TWO or on ALL THREE of 1Y, 3Y and 5Y
//     (rulings of 8 and 10 Dec 2026): "Singular for one fund (Recommended)": "Alpha Fund lags on both the 1Y and 3Y
//     readings, so it warrants a switch review rather than continued monitoring."; "Switch review" for 1Y and 5Y: "Alpha
//     Fund lags on both the 1Y and 5Y readings, so ..."; "Name all three (Recommended)": "Alpha Fund lags on all three
//     readings, 1Y, 3Y and 5Y, so ...". ONE template; its {lag_readings} fill is only ever a value of the frozen record
//     PERF_06_SWITCH_READINGS, looked up by the lagging set. The grammar fills (lags/lag, it/they, warrants/warrant) make
//     his singular plural for two or more funds: the plural is a default, not his words. The sentence fails the no-advice
//     guard ("switch") and prints as the one approved exception (compose.ts APPROVED_ADVICE_EXCEPTIONS matches this exact
//     template).
//   - implication, "continued monitoring" (his rule: "for a fund lagging benchmark in one time frame ... use continued
//     monitoring"), filled only for a watch (exactly one lagging reading). Its wording is the Moderator's default (ticket
//     check 5, W-93 default 5): the owner gave no sentence.
//   A finding fills one of the two only: the other part is left out (compose.ts: an unfilled part is left out).
// EVIDENCE (review V-50 M2): one item per fund per tenor it LAGS on, naming the benchmark and giving both figures and the
// difference in percentage points, each to two decimals (unchanged lines); and, for a fund that has a finding, one item
// per tenor it is IN LINE on: "<fund> 5Y: 14.00% against <benchmark> 14.09%, in line (0.09 pp behind)" (the owner's
// "mention it is in line"; wording a default); W-101 fix 1 (financial review; showing these lines is the owner's ruling of
// 10 Dec 2026, 'Accept both (Recommended)'): for a fund that has a finding, also one item per tenor it is AHEAD on
// ("<fund> 3Y: 14.00% against <benchmark> 13.00%, 1.00 pp ahead") or LEVEL on ("<fund> 3Y: 13.00% against <benchmark>
// 13.00%, level"), so a reading ahead is never read as a missing figure (wording the
// Moderator's default, awaiting the owner; "in line" stays reserved for a fund behind by under 0.10). A tenor with a
// missing figure prints no line. Within each fund the lines go in tenor order. The evidence part lists the items' lines.
// Findings (defaults awaiting the owner where the owner's rule does not say):
//   - attention: the funds lagging on at least `persistence_tenors`, and at least two, readings (W-101: any two of 1Y, 3Y
//     and 5Y, or all three), one finding per distinct set of lagging tenors (subject "behind on 1Y+3Y", "behind on 1Y+5Y",
//     "behind on 1Y+3Y+5Y"); the funds with the same set share it;
//   - watch: the funds lagging on exactly one reading (at the approved `persistence_tenors` of 2; any other set below a
//     raised threshold too, with no sentence), one finding per distinct set of lagging tenors (subject "behind on 1Y");
//     the funds with the same set share it;
//   - none: a fund lagging on no reading, in line on some (OWNER QUESTION, ticket check 5 card 1, option (a) built: no
//     card; "in line" is printed only beside a fund that lags on another reading). See the `lagging.length === 0` branch
//     in evaluate for where option (b) would go.
// Affected share: the funds' share of the mutual-fund book from `quants.fundShare` (optional: 0 without it, a default
// awaiting the owner). Severity weights per §4 item 4.

import { defineRule } from '../framework.ts';
import type { Finding } from '../framework.ts';
import { fmtPct, isFiniteNum, isObj, isText, nameList } from './shared.ts';
import { displayRounded, formatIndian } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';
import type { ObservationInput } from '../../model/observation.ts';
import { OBSERVATION_THRESHOLDS } from '../thresholds.ts';

/** One fund as the adapter gives it (adapter.ts PerfFundRowOut). */
export type PerfFundRow = {
  key: string; name: string; category: string | null;
  /** W-108d: the fund's scheme when it differs from `key` (absent: the scheme is `key`); PERF-07 reads it. */
  scheme?: string;
  /** D312: an index fund or ETF, whose gap to its own index is cost and tracking difference: never a laggard here. */
  indexFund?: boolean;
  r1y?: number; r3y?: number; r5y?: number;
  bench: string | null; benchWhy?: string;
  bm1y?: number; bm3y?: number; bm5y?: number;
};
const optNum = (v: unknown): boolean => v === undefined || isFiniteNum(v);
export const isPerfFundRow = (v: unknown): v is PerfFundRow =>
  isObj(v) && isText(v.key) && isText(v.name) && (v.category === null || typeof v.category === 'string')
  && (v.bench === null || isText(v.bench)) && (v.scheme === undefined || isText(v.scheme))
  && optNum(v.r1y) && optNum(v.r3y) && optNum(v.r5y) && optNum(v.bm1y) && optNum(v.bm3y) && optNum(v.bm5y);

export type FundShare = { key: string; pct: number };
export const isFundShare = (v: unknown): v is FundShare => isObj(v) && isText(v.key) && isFiniteNum(v.pct);
export const isPerfFundRows = (v: unknown): v is readonly PerfFundRow[] => Array.isArray(v) && v.every(isPerfFundRow);
export const isFundShares = (v: unknown): v is readonly FundShare[] => Array.isArray(v) && v.every(isFundShare);

/** The tenors, shortest first, with the row's fields. */
export const PERF_TENORS = [['1Y', 'r1y', 'bm1y'], ['3Y', 'r3y', 'bm3y'], ['5Y', 'r5y', 'bm5y']] as const;
export type PerfTenor = (typeof PERF_TENORS)[number][0];

/** A return at the precision the evidence prints it, SIGNED (W-53d, review V-50c B1): views/format.ts displayRounded, the
 * display rule (D-039) on the size with the sign kept, so a tie goes away from zero (-2.005 gives -2.01) and a figure that
 * rounds to zero is 0, never -0. */
const printed = (v: number): number => displayRounded(v, DEFAULT_DECIMALS);
/** A signed percentage as the performance tables print one (formatIndian: a hyphen-minus when negative, D-029). */
const pctText = (v: number): string => `${formatIndian(v, DEFAULT_DECIMALS)}%`;

/**
 * The tenors on which the fund is strictly behind its benchmark, where both are present (shortest first). Behind is
 * judged at the PRINTED precision (W-53c, review F3): 11.996 against 12.004 prints 12.00 against 12.00 and is not
 * behind, so no line ever reads "0.00 pp behind". The rule bank states no rounding convention for comparisons (§1
 * Evidence: values unrounded; §4 has none): DECISION_LOG item 25 records it as built. W-93: the rule now splits these
 * tenors into lagging and in line (perfReadings); behind = lagging or in line.
 */
export function behindTenors(f: PerfFundRow): PerfTenor[] {
  const out: PerfTenor[] = [];
  for (const [t, r, bm] of PERF_TENORS) {
    const a = f[r];
    const b = f[bm];
    if (a !== undefined && b !== undefined && printed(a) < printed(b)) out.push(t);
  }
  return out;
}

/**
 * The diagnosis template (W-93, W-101): the owner's sentences of 8 and 10 Dec 2026, "Singular for one fund (Recommended)"
 * ("Alpha Fund lags on both the 1Y and 3Y readings, so it warrants a switch review rather than continued monitoring."),
 * "Switch review" for 1Y and 5Y and "Name all three (Recommended)" ("Alpha Fund lags on all three readings, 1Y, 3Y and 5Y,
 * so it warrants a switch review rather than continued monitoring."), with grammar fills for the verb and pronoun (the
 * plural for two or more funds is a default) and {lag_readings}, only ever a value of PERF_06_SWITCH_READINGS. Its "a
 * switch review" fails the project's no-advice guard (compose.ts ADVICE_WORDS) and prints as the approved exception
 * (compose.ts APPROVED_ADVICE_EXCEPTIONS matches this exact text). "switch" stays in the template, never in a fill: the
 * guard reads templates only.
 */
export const PERF_06_SWITCH_TEXT = '{fund_list} {lag_verb} on {lag_readings}, so {pronoun} {warrant_verb} a switch review rather than continued monitoring.';
/** W-101: the {lag_readings} fill of the diagnosis, by the set of lagging tenors (shortest first, joined by "+"). Closed and
 * frozen: the fill is looked up here, never built, so the sentence can only name a set the owner's words cover. */
export const PERF_06_SWITCH_READINGS: Readonly<Record<string, string>> = Object.freeze({
  '1Y+3Y': 'both the 1Y and 3Y readings',
  '3Y+5Y': 'both the 3Y and 5Y readings',
  '1Y+5Y': 'both the 1Y and 5Y readings',
  '1Y+3Y+5Y': 'all three readings, 1Y, 3Y and 5Y',
});
/** The implication template of a watch (W-93): "continued monitoring", the owner's words for one reading; the sentence
 * itself is the Moderator's default wording (ticket check 5, W-93 default 5), not the owner's. */
export const PERF_06_MONITOR_TEXT = '{fund_list} {lag_verb} on {monitor_readings}, so {pronoun} {warrant_verb} continued monitoring.';

/** W-93: a printed gap of this many hundredths of a percentage point (0.10 pp) or more is lagging; 1 to 9 is in line (the
 * owner's "less than 0.10 points ... in line"; exactly 0.10 lagging is a default). A constant, not a threshold row: the
 * threshold table mirrors the rule bank (thresholds.test.ts), which has no such row. */
export const PERF_06_LAG_HUNDREDTHS = 10;

const FIELD: Readonly<Record<PerfTenor, 'r1y' | 'r3y' | 'r5y'>> = { '1Y': 'r1y', '3Y': 'r3y', '5Y': 'r5y' };
const BM: Readonly<Record<PerfTenor, 'bm1y' | 'bm3y' | 'bm5y'>> = { '1Y': 'bm1y', '3Y': 'bm3y', '5Y': 'bm5y' };

/** One tenor of one fund as the evidence states it: "<fund> 3Y: 12.00% against <benchmark> 13.50%, 1.50 pp behind". The
 * difference is taken between the two figures AS PRINTED, so it reconciles with them (12.004 against 13.506 prints 12.00,
 * 13.51 and 1.51; default awaiting the owner, see behindTenors). */
export function behindLine(f: PerfFundRow, t: PerfTenor): string {
  const a = printed(f[FIELD[t]]!);
  const b = printed(f[BM[t]]!);
  // printed only when behind (b > a at the printed precision): the difference is positive
  return `${f.name} ${t}: ${pctText(a)} against ${f.bench ?? 'its benchmark'} ${pctText(b)}, ${formatIndian(b - a, DEFAULT_DECIMALS)} pp behind`;
}

/** W-93: an in-line tenor as the evidence states it: "<fund> 5Y: 14.00% against <benchmark> 14.09%, in line (0.09 pp
 * behind)". The same figures and difference as behindLine (wording a default awaiting the owner). */
export function inLineLine(f: PerfFundRow, t: PerfTenor): string {
  const a = printed(f[FIELD[t]]!);
  const b = printed(f[BM[t]]!);
  return `${f.name} ${t}: ${pctText(a)} against ${f.bench ?? 'its benchmark'} ${pctText(b)}, in line (${formatIndian(b - a, DEFAULT_DECIMALS)} pp behind)`;
}

/** W-101 fix 1: a tenor the fund is ahead on, or level with, as the evidence states it: "<fund> 3Y: 14.00% against
 * <benchmark> 13.00%, 1.00 pp ahead" / "..., level". The same printed figures as behindLine; the difference is the fund's
 * printed figure minus the benchmark's, formatted as behindLine's (wording the Moderator's default, awaiting the owner). */
export function aheadOrLevelLine(f: PerfFundRow, t: PerfTenor): string {
  const a = printed(f[FIELD[t]]!);
  const b = printed(f[BM[t]]!);
  const head = `${f.name} ${t}: ${pctText(a)} against ${f.bench ?? 'its benchmark'} ${pctText(b)}, `;
  return printedGapHundredths(f, t) === 0 ? `${head}level` : `${head}${formatIndian(a - b, DEFAULT_DECIMALS)} pp ahead`;
}

/**
 * W-93: the gap on one tenor, the benchmark's figure minus the fund's, both AS PRINTED (two decimals), in WHOLE hundredths
 * of a percentage point; null when either figure is missing. Never a raw float difference: 12.10 against 12.00 is
 * 0.0999999999999996 in floating point but prints "0.10", and is 10 here.
 */
export function printedGapHundredths(f: PerfFundRow, t: PerfTenor): number | null {
  const a = f[FIELD[t]];
  const b = f[BM[t]];
  if (a === undefined || b === undefined) return null;
  return Math.round(printed(b) * 100) - Math.round(printed(a) * 100);
}

/** W-93: the tenors a fund LAGS on (printed gap of PERF_06_LAG_HUNDREDTHS or more) and those it is IN LINE on (1 to 9
 * hundredths), each shortest first. A missing tenor, or one not behind, is in neither. */
export function perfReadings(f: PerfFundRow): { lagging: PerfTenor[]; inLine: PerfTenor[] } {
  const lagging: PerfTenor[] = [];
  const inLine: PerfTenor[] = [];
  for (const [t] of PERF_TENORS) {
    const g = printedGapHundredths(f, t);
    if (g === null || g <= 0) continue;
    (g >= PERF_06_LAG_HUNDREDTHS ? lagging : inLine).push(t);
  }
  return { lagging, inLine };
}

/** The grammar fills of the two sentences: the owner's singular for one fund, the plural (a default) for two or more. */
const grammar = (n: number): Record<'lag_verb' | 'pronoun' | 'warrant_verb', string> =>
  n === 1 ? { lag_verb: 'lags', pronoun: 'it', warrant_verb: 'warrants' } : { lag_verb: 'lag', pronoun: 'they', warrant_verb: 'warrant' };

/** The {monitor_readings} fill of a watch, or null when no sentence is true for it (two or more readings below a raised
 * `persistence_tenors`, inert at the approved 2: the implication is then left out). Wording a default. */
const monitorReadings = (lagging: readonly PerfTenor[]): string | null =>
  lagging.length === 1 ? `the ${lagging[0]!} reading only` : null;

type FundReadings = { f: PerfFundRow; lagging: PerfTenor[]; inLine: PerfTenor[] };
/** W-101 fix 1: the evidence line of one tenor of a fund that has a finding: lagging, in line, ahead or level; null when a
 * figure is missing. */
function tenorLine(f: PerfFundRow, t: PerfTenor): string | null {
  const g = printedGapHundredths(f, t);
  if (g === null) return null;
  if (g >= PERF_06_LAG_HUNDREDTHS) return behindLine(f, t);
  if (g > 0) return inLineLine(f, t);
  return aheadOrLevelLine(f, t);
}
/** A fund's evidence lines in ladder order: every tenor with both figures (W-101 fix 1; before it, lagging and in line
 * only). */
const evidenceLines = (x: FundReadings): Array<{ t: PerfTenor; line: string }> =>
  PERF_TENORS.flatMap(([t]) => { const line = tenorLine(x.f, t); return line === null ? [] : [{ t, line }]; });

// ---- W-107a: the fund-quality neutral fact line (decision D5, the Moderator's decision under the owner's delegation of 10 Dec
// 2026; he can overturn it). Its last form, "D5 REVISED (R2, R3)": "as Set 2, with coverage "on at least one reading"; when
// PERF-06 is silent and shares are missing, the row ends at "(evaluated: ...)." and the "not built" tail is not printed."
// Set 2: the line reads "No fund lags its benchmark on two or more readings." ("lags" is PERF-06's own verb: behind by 0.10
// points or more on the printed figures) and prints only when PERF-06 was evaluated and produced no finding. A silent PERF-06
// means no fund lags on ANY reading, so the line is true at any persistence_tenors; a fund only "in line" (0.01 to 0.09 pp
// behind) does not lag and the line stays true of it.

/** D5 REVISED: the neutral line's words (lower case after "trigger not met; ", as the other outcome notes). ONE constant. */
export const PERF_06_NEUTRAL_TEXT = 'no fund lags its benchmark on two or more readings';

/**
 * W-107a (ticket check 9, W-107 amendment 3): the share of the mutual fund book (quants.fundShare, the percent of ALL
 * mutual-fund holdings of the scope) held by the funds PERF-06 could compare: the funds of perf.byFund.vsBenchmark, each with
 * at least one reading where both its return and its benchmark's are present (adapter.ts). The unrounded percent, or null
 * when either input is not a value, or a compared fund has no share (never a guessed 0). Pure: evaluate does not call it.
 */
export function perf06BookCoverage(m: ObservationInput['metrics']): number | null {
  const f = m['perf.byFund.vsBenchmark'];
  const s = m['quants.fundShare'];
  if (f?.kind !== 'value' || !isPerfFundRows(f.v) || s?.kind !== 'value' || !isFundShares(s.v)) return null;
  const share = new Map(s.v.map((x) => [x.key, x.pct]));
  let sum = 0;
  for (const x of f.v) {
    if (x.indexFund) continue; // D312
    const p = share.get(x.key);
    if (p === undefined) return null;
    sum += p;
  }
  return sum;
}

/** The coverage clause in the words of ticket check 9, R1 (D5 REVISED R2: "on at least one reading"); one function, for
 * C-07's status line and for tile F11 (W-108b). `pct` is perf06BookCoverage's percent, printed as the texts print one. */
export const perf06CoverageClause = (pct: number, active = false): string =>
  `${active ? 'active ' : ''}funds making up ${fmtPct(pct)} of the mutual fund book could be compared with their benchmarks on at least one reading`;

/** W-107a: PERF-06's outcome note for a SILENT result (rules/index.ts OUTCOME_NOTES; added by views/observations-vm.ts only
 * when the reason is exactly "trigger not met"): the neutral line and the coverage clause; null, and no line, when the
 * shares are missing (D5 REVISED R3).
 * W-107a-fix (decision D78, the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it;
 * financial review V-130b F2): the line prints only when the compared funds make up at least the rule bank's coverage_silent
 * of the mutual fund book (thresholds.json coverage_silent 0.50, D-030; observation-rule-bank.md lines 199 and 207), compared
 * on the unrounded percent as the framework compares coverage; below it, null and no line. The rule's own result and reason
 * are unchanged (that PERF-06 does not record PARTIAL COVERAGE below 0.50 is a known issue for the fund-quality piece). */
export function perf06OutcomeNote(m: ObservationInput['metrics']): string | null {
  const cov = perf06BookCoverage(m);
  if (cov === null || cov < OBSERVATION_THRESHOLDS.values.coverage_silent * 100) return null;
  // D312: with an index fund left out, the line speaks of active funds
  const v = m['perf.byFund.vsBenchmark'];
  const active = v?.kind === 'value' && isPerfFundRows(v.v) && v.v.some((x) => x.indexFund);
  return `${active ? PERF_06_NEUTRAL_TEXT.replace('no fund', 'no active fund') : PERF_06_NEUTRAL_TEXT}; ${perf06CoverageClause(cov, active)}`;
}

export const PERF_06 = defineRule({
  id: 'PERF-06',
  version: 1,
  family: 'performance',
  modes: ['RO', 'RB'],
  section: 'performance',
  driver: 'return',
  swot: ['T'],
  legacy: ['L-T4', 'L-T5', 'L-T6'],
  inputs: {
    funds: { path: 'perf.byFund.vsBenchmark', is: isPerfFundRows },
    shares: { path: 'quants.fundShare', is: isFundShares, optional: true },
  },
  thresholds: ['persistence_tenors'],
  templates: {
    RO: {
      // the owner's sentences (rulings of 8, 9 and 10 Dec 2026); prints as the approved exception; attention findings only
      diagnosis: PERF_06_SWITCH_TEXT,
      // default awaiting the owner: the bank words no evidence part; this lists the evidence items' lines
      evidence: '{evidence_list}.',
      // "continued monitoring" (the owner's words; the sentence a default); watch findings only
      implication: PERF_06_MONITOR_TEXT,
    },
  },
  evaluate(ctx) {
    const need = ctx.t.persistence_tenors;
    const share = new Map((ctx.values.shares ?? []).map((s) => [s.key, s.pct]));
    const affected = (fs: readonly PerfFundRow[]): number => Math.min(1, Math.max(0, fs.reduce((a, f) => a + (share.get(f.key) ?? 0), 0) / 100));
    const ev = (f: PerfFundRow, t: PerfTenor, line: string) => ctx.evidence('funds', { metric: `perf.byFund[${f.key}].${FIELD[t]}-vs-${BM[t]}`, value: line, unit: 'label' });
    const evidenceOf = (xs: readonly FundReadings[]) => xs.flatMap((x) => evidenceLines(x).map(({ t, line }) => ev(x.f, t, line)));
    const linesOf = (xs: readonly FundReadings[]) => xs.flatMap((x) => evidenceLines(x).map(({ line }) => line)).join('; ');
    // W-101: one finding per distinct set of lagging tenors (key shortest first, e.g. "1Y+5Y"), attention or watch. Subjects
    // (the edit key's last part): "behind on 1Y+3Y" and "behind on 3Y+5Y" keep their funds and sentence; a fund lagging on
    // all three moves from "behind on 3Y+5Y" to "behind on 1Y+3Y+5Y" (an old edit is orphaned, or stale by fingerprint
    // beside a remaining 3Y+5Y fund); "behind on 1Y+5Y" is kept although it turns from watch to attention: stored edits
    // live only in memory and are cleared with the review (store.ts; no browser storage of edits), so no edit written
    // beside W-93's sentence can meet this code (V-103a note N1, answered by ticket check 6 amendment 5).
    const attention = new Map<string, FundReadings[]>();
    const watch = new Map<string, { lagging: PerfTenor[]; funds: FundReadings[] }>();
    for (const f of ctx.values.funds) {
      if (f.indexFund) continue; // D312 (the Moderator's decision of 26 Dec 2026): no verdict for trailing its own index
      const { lagging, inLine } = perfReadings(f);
      // OWNER QUESTION (ticket check 5, card 1), option (a) built: a fund lagging on no reading gets no finding, even when
      // it is in line on some. Option (b) ("a watch card saying it is in line") would replace this `continue` for a fund
      // with inLine.length > 0 by a watch finding of its own (subject e.g. "in line"), evidence = its in-line lines, no
      // sentence (monitor_readings unfilled).
      if (lagging.length === 0) continue;
      const x: FundReadings = { f, lagging, inLine };
      const k = lagging.join('+');
      // `>= 2` beside the threshold: the sentence names at least two tenors, so a persistence_tenors of 1 still needs two
      // to fill it (inert at the approved 2; review V-50 L6)
      if (lagging.length >= need && lagging.length >= 2) {
        const g = attention.get(k) ?? [];
        g.push(x);
        attention.set(k, g);
      } else {
        // one finding per distinct set of lagging tenors, shortest first (ticket check 5, W-93 amendment 2)
        const g = watch.get(k) ?? { lagging, funds: [] };
        g.funds.push(x);
        watch.set(k, g);
      }
    }
    const findings: Finding[] = [];
    for (const [k, xs] of attention) {
      const fs = xs.map((x) => x.f);
      const lagReadings = PERF_06_SWITCH_READINGS[k];
      // cannot happen at 1Y, 3Y and 5Y (every set of two or three has a value): thrown, so the framework reports an
      // error, never a sentence built here
      if (lagReadings === undefined) throw new Error(`PERF-06: no approved readings phrase for the lagging set ${k}`);
      findings.push({
        severity: 'attention' as const,
        subject: `behind on ${k}`,
        affectedShare: affected(fs),
        evidence: evidenceOf(xs),
        // monitor_readings is not filled: the implication (continued monitoring) is left out of an attention finding
        fills: { fund_list: nameList(fs.map((f) => f.name)), ...grammar(fs.length), lag_readings: lagReadings, evidence_list: linesOf(xs) },
      });
    }
    for (const [k, g] of watch) {
      const fs = g.funds.map((x) => x.f);
      const readings = monitorReadings(g.lagging);
      findings.push({
        severity: 'watch' as const,
        subject: `behind on ${k}`,
        affectedShare: affected(fs),
        evidence: evidenceOf(g.funds),
        // lag_readings is not filled, so the composer leaves the switch-review diagnosis out (W-53c); the implication says
        // continued monitoring
        fills: {
          fund_list: nameList(fs.map((f) => f.name)), ...grammar(fs.length), evidence_list: linesOf(g.funds),
          ...(readings !== null ? { monitor_readings: readings } : {}),
        },
      });
    }
    return findings;
  },
});
