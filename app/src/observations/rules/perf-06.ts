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
// TEXT: none while the owner rules on the bank's word "switch" (see PERF_06_BANK_TEXT below).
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

/** The tenors on which the fund is strictly behind its benchmark, where both are present (shortest first). */
export function behindTenors(f: PerfFundRow): PerfTenor[] {
  const out: PerfTenor[] = [];
  for (const [t, r, bm] of PERF_TENORS) {
    const a = f[r];
    const b = f[bm];
    if (a !== undefined && b !== undefined && a < b) out.push(t);
  }
  return out;
}

/**
 * The rule bank's RO sentence (§6.5), word for word. NOT a template: its "warrant a switch review" is refused by the
 * project's guard against advice words in templates ("should, consider, recommend, buy, sell or switch"), so PERF-06
 * prints no sentence until the owner rules (owner question of A26). The fills are built for it already.
 */
export const PERF_06_BANK_TEXT = '{fund_list} lag on both the {tenor_a} and {tenor_b} readings, so they warrant a switch review rather than continued monitoring.';

const FIELD: Readonly<Record<PerfTenor, 'r1y' | 'r3y' | 'r5y'>> = { '1Y': 'r1y', '3Y': 'r3y', '5Y': 'r5y' };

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
  // No template while the owner rules on PERF_06_BANK_TEXT (its "switch" is refused by the project's no-advice guard,
  // tests/unit/observations/rules-batch-1.test.ts): the findings carry their evidence and fills, and no sentence.
  evaluate(ctx) {
    const need = ctx.t.persistence_tenors;
    const share = new Map((ctx.values.shares ?? []).map((s) => [s.key, s.pct]));
    const affected = (fs: readonly PerfFundRow[]): number => Math.min(1, Math.max(0, fs.reduce((a, f) => a + (share.get(f.key) ?? 0), 0) / 100));
    const ev = (f: PerfFundRow, t: PerfTenor) => ctx.evidence('funds', { metric: `perf.byFund[${f.key}].${FIELD[t]}`, value: f[FIELD[t]]!, unit: 'pct' });
    const attention = new Map<string, { a: PerfTenor; b: PerfTenor; funds: Array<{ f: PerfFundRow; behind: PerfTenor[] }> }>();
    const watch = new Map<PerfTenor, PerfFundRow[]>();
    for (const f of ctx.values.funds) {
      const behind = behindTenors(f);
      if (behind.length === 0) continue;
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
        fills: { fund_list: nameList(fs.map((f) => f.name)), tenor_a: g.a, tenor_b: g.b },
      });
    }
    for (const [t, fs] of watch) {
      findings.push({
        severity: 'watch' as const,
        subject: `behind on ${t}`,
        affectedShare: affected(fs),
        evidence: fs.map((f) => ev(f, t)),
        fills: { fund_list: nameList(fs.map((f) => f.name)), tenor_a: t },
      });
    }
    return findings;
  },
});
