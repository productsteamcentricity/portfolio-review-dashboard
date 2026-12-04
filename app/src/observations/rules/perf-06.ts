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
// TEXT (review V-50 M1, W-53b): the bank's sentence split into the parts of §1's skeleton, word for word: the diagnosis
// "{fund_list} lag on both the {tenor_a} and {tenor_b} readings." and the implication "so they warrant a switch review
// rather than continued monitoring.". The implication fails the project's no-advice guard ("switch"), so the composer
// withholds that part (the card shows "wording awaiting the owner" in its place); the diagnosis prints. A watch (one
// tenor behind) has no tenor_b: its diagnosis is left out and it shows its evidence (W-53c). The split
// at the comma and the evidence part's wording are defaults awaiting the owner (the bank words no evidence part).
// EVIDENCE (review V-50 M2): one item per fund per tenor it is behind on, naming the benchmark and giving both figures
// and the difference in percentage points, each to two decimals (the bank's figures: "12.00", "13.50"); the evidence
// part lists the same lines.
// Findings (defaults awaiting the owner: the bank gives no grouping):
//   - attention: the funds behind on at least `persistence_tenors` tenors, one finding per pair of tenors named in the
//     text ({tenor_a} and {tenor_b}: the two longest tenors the fund is behind on, so a fund behind on all three is
//     quoted on 3Y and 5Y, which is true); evidence one item per fund per tenor it is behind on;
//   - watch: the funds behind on fewer tenors, one finding per tenor (the legacy bullet per tenor), evidence one item per
//     fund. The bank words no sentence for one tenor: {tenor_b} is not filled.
// Affected share: the funds' share of the mutual-fund book from `quants.fundShare` (optional: 0 without it, a default
// awaiting the owner). Severity weights per §4 item 4.

import { defineRule } from '../framework.ts';
import type { Finding } from '../framework.ts';
import { isFiniteNum, isObj, isText, nameList } from './shared.ts';
import { displayRounded, formatIndian } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';

/** One fund as the adapter gives it (adapter.ts PerfFundRowOut). */
export type PerfFundRow = {
  key: string; name: string; category: string | null;
  r1y?: number; r3y?: number; r5y?: number;
  bench: string | null; benchWhy?: string;
  bm1y?: number; bm3y?: number; bm5y?: number;
};
const optNum = (v: unknown): boolean => v === undefined || isFiniteNum(v);
export const isPerfFundRow = (v: unknown): v is PerfFundRow =>
  isObj(v) && isText(v.key) && isText(v.name) && (v.category === null || typeof v.category === 'string')
  && (v.bench === null || isText(v.bench))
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
 * Evidence: values unrounded; §4 has none): a default awaiting the owner.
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
 * The rule bank's RO sentence (§6.5), word for word. Its "warrant a switch review" fails the project's no-advice guard
 * (compose.ts ADVICE_WORDS), so the templates below carry it in two parts and the composer withholds the implication
 * until the owner rules (owner question of A26).
 */
export const PERF_06_BANK_TEXT = '{fund_list} lag on both the {tenor_a} and {tenor_b} readings, so they warrant a switch review rather than continued monitoring.';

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
      diagnosis: '{fund_list} lag on both the {tenor_a} and {tenor_b} readings.',
      // default awaiting the owner: the bank words no evidence part; this lists the evidence items' lines
      evidence: '{evidence_list}.',
      // the bank's own words; withheld by the composer's no-advice guard until the owner rules ("switch")
      implication: 'so they warrant a switch review rather than continued monitoring.',
    },
  },
  evaluate(ctx) {
    const need = ctx.t.persistence_tenors;
    const share = new Map((ctx.values.shares ?? []).map((s) => [s.key, s.pct]));
    const affected = (fs: readonly PerfFundRow[]): number => Math.min(1, Math.max(0, fs.reduce((a, f) => a + (share.get(f.key) ?? 0), 0) / 100));
    const ev = (f: PerfFundRow, t: PerfTenor) => ctx.evidence('funds', { metric: `perf.byFund[${f.key}].${FIELD[t]}-vs-${BM[t]}`, value: behindLine(f, t), unit: 'label' });
    const attention = new Map<string, { a: PerfTenor; b: PerfTenor; funds: Array<{ f: PerfFundRow; behind: PerfTenor[] }> }>();
    const watch = new Map<PerfTenor, PerfFundRow[]>();
    for (const f of ctx.values.funds) {
      const behind = behindTenors(f);
      if (behind.length === 0) continue;
      // `>= 2` beside the threshold: the bank's sentence names two tenors, so a persistence_tenors of 1 still needs two
      // to fill it (inert at the approved 2; review V-50 L6)
      if (behind.length >= need && behind.length >= 2) {
        const a = behind[behind.length - 2]!;
        const b = behind[behind.length - 1]!;
        const k = `${a}+${b}`;
        const g = attention.get(k) ?? { a, b, funds: [] };
        g.funds.push({ f, behind });
        attention.set(k, g);
      } else {
        for (const t of behind) watch.set(t, [...(watch.get(t) ?? []), f]);
      }
    }
    const findings: Finding[] = [];
    for (const [k, g] of attention) {
      const fs = g.funds.map((x) => x.f);
      findings.push({
        severity: 'attention' as const,
        subject: `behind on ${k}`,
        affectedShare: affected(fs),
        evidence: g.funds.flatMap((x) => x.behind.map((t) => ev(x.f, t))),
        fills: { fund_list: nameList(fs.map((f) => f.name)), tenor_a: g.a, tenor_b: g.b, evidence_list: g.funds.flatMap((x) => x.behind.map((t) => behindLine(x.f, t))).join('; ') },
      });
    }
    for (const [t, fs] of watch) {
      findings.push({
        severity: 'watch' as const,
        subject: `behind on ${t}`,
        affectedShare: affected(fs),
        evidence: fs.map((f) => ev(f, t)),
        // the bank words no sentence for one tenor: tenor_b is not filled, so the composer leaves the diagnosis out and the
        // watch shows its evidence (W-53c)
        fills: { fund_list: nameList(fs.map((f) => f.name)), tenor_a: t, evidence_list: fs.map((f) => behindLine(f, t)).join('; ') },
      });
    }
    return findings;
  },
});
