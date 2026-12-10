// PERF-07 Weight against quality inside a category (rule bank docs/new-build/observation-rule-bank.md §6.5):
//   "Trigger: inside one category a higher-weight fund trails a lower-weight fund by at least `weight_quality_gap_pp`
//    on 3Y."
//   "Text: "{weak_list} lag the same benchmark that {strong_list} beat comfortably: the better {category} managers are
//    carrying the smaller cheques.""
// Driver return, SWOT W (§6.10).
// Figures read, never computed: `perf.byFund` (each fund's category label and 3Y return, and its benchmark's 3Y where
// the engine identified one of the same as-on date) and `quants.fundShare` (each fund's share of ALL mutual-fund
// holdings of the scope, an engine figure: engine/returns/quants.ts). A share list with one share missing is missing as
// a whole, so the rule is "not evaluated" with that reason (never a share over a smaller total).
// Category: the label as written, case and spaces ignored (a default awaiting the owner); a fund with no single label
// is in no category. "Higher weight": a strictly larger share. The gap is the lower-weight fund's 3Y minus the
// higher-weight fund's 3Y, compared at 9 decimals (so 13.00 - 10.00 is exactly 3).
// One finding per category: {weak_list} the higher-weight funds of the firing pairs, {strong_list} the lower-weight
// funds of those pairs that are not themselves weak. The sentence states that the weak funds lag the benchmark and the
// strong ones beat it: it is filled only when every fund named has the same identified benchmark with a 3Y figure,
// every weak fund is strictly below it and every strong fund strictly above it, judged at the printed precision (W-75)
// ("comfortably": settled for Review Only, which no longer prints it (the ruling below); still not measured in RB, where
// a strong fund 0.01 pp above the benchmark at the printed precision fills the text); otherwise {weak_list} is left
// unfilled, the composition withholds the text and the evidence stands.
// Defaults awaiting the owner: severity 'attention'; affected share = the weak funds' shares of the book.
// The owner's rulings of 10 Dec 2026, "Keep 2 and 3, drop 1 and 4" (the smaller-cheques sentence is dropped from Review
// Only and stays for the rebalancing review) and "Drop "comfortably" too (Recommended)" (Review Only prints "Alpha Fund
// lag the same benchmark that Beta Fund beat."; the rebalancing review keeps the full sentence). So the RO set departs
// from the bank's PERF-07 text (words removed, no word added), and the RB set is the bank's full sentence word for word
// (it keeps "comfortably" and the clause, and reads {category}).

import { defineRule } from '../framework.ts';
import type { Finding } from '../framework.ts';
import { isFundShares, isPerfFundRows } from './perf-06.ts';
import type { PerfFundRow } from './perf-06.ts';
import { nameList } from './shared.ts';
import { categoryLabelKey } from '../../engine/returns/quants.ts';
import { displayRounded } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';

const at9 = (x: number): number => Math.round(x * 1e9) / 1e9;
/** W-75 item 2: "lag" and "beat" are judged on the figures as printed (two decimals, the display rule D-039), as PERF-06 judges
 * "behind" (perf-06.ts behindTenors): a fund at 12.004 against a benchmark at 12.0041 prints 12.00 against 12.00 and neither lags
 * nor beats it. The rule bank states no rounding for comparisons: a default awaiting the owner (the Moderator's rule). The
 * trigger's gap stays as it was (at9, unrounded): it prints no figure. */
const printed = (v: number): number => displayRounded(v, DEFAULT_DECIMALS);

export const PERF_07 = defineRule({
  id: 'PERF-07',
  version: 1,
  family: 'performance',
  modes: ['RO', 'RB'],
  section: 'performance',
  driver: 'return',
  swot: ['W'],
  inputs: {
    funds: { path: 'perf.byFund', is: isPerfFundRows },
    shares: { path: 'quants.fundShare', is: isFundShares },
  },
  thresholds: ['weight_quality_gap_pp'],
  templates: {
    RO: {
      diagnosis: '{weak_list} lag the same benchmark that {strong_list} beat.',
      evidence: '',
      implication: '',
    },
    RB: {
      diagnosis: '{weak_list} lag the same benchmark that {strong_list} beat comfortably: the better {category} managers are carrying the smaller cheques.',
      evidence: '',
      implication: '',
    },
  },
  evaluate(ctx) {
    const gapBar = ctx.t.weight_quality_gap_pp;
    const share = new Map(ctx.values.shares.map((s) => [s.key, s.pct]));
    const cats = new Map<string, { label: string; funds: Array<PerfFundRow & { r3y: number; pct: number }> }>();
    for (const f of ctx.values.funds) {
      const pct = share.get(f.key);
      if (f.category === null || f.r3y === undefined || pct === undefined) continue;
      const k = categoryLabelKey(f.category);
      const c = cats.get(k) ?? { label: f.category, funds: [] };
      c.funds.push({ ...f, r3y: f.r3y, pct });
      cats.set(k, c);
    }
    const findings: Finding[] = [];
    for (const [k, c] of cats) {
      const weak = new Set<string>();
      const strongAll = new Set<string>();
      // Defaults awaiting the owner (review V-50 L5): two funds of EQUAL share are never a pair (neither is "higher
      // weight"), and a fund of zero value is a "lower-weight" fund like any other.
      for (const hi of c.funds) {
        for (const lo of c.funds) {
          // W-75b: "higher weight" on the shares as the evidence prints them (two shares printing the same are never a pair)
          if (printed(hi.pct) > printed(lo.pct) && at9(lo.r3y - hi.r3y) >= gapBar) { weak.add(hi.key); strongAll.add(lo.key); }
        }
      }
      if (weak.size === 0) continue;
      const weakFunds = c.funds.filter((f) => weak.has(f.key));
      const strongFunds = c.funds.filter((f) => strongAll.has(f.key) && !weak.has(f.key));
      const named = [...weakFunds, ...strongFunds];
      const bench = named[0]?.bench ?? null;
      const textHolds = strongFunds.length > 0 && bench !== null
        && named.every((f) => f.bench === bench && f.bm3y !== undefined)
        && weakFunds.every((f) => printed(f.r3y) < printed(f.bm3y!)) && strongFunds.every((f) => printed(f.r3y) > printed(f.bm3y!));
      const ev = (f: PerfFundRow & { r3y: number; pct: number }) => [
        ctx.evidence('funds', { metric: `perf.byFund[${f.key}].r3y`, value: f.r3y, unit: 'pct' }),
        ctx.evidence('shares', { metric: `quants.fundShare[${f.key}]`, value: f.pct, unit: 'pct' }),
      ];
      findings.push({
        severity: 'attention' as const,
        subject: `category ${k}`,
        affectedShare: Math.min(1, Math.max(0, weakFunds.reduce((a, f) => a + f.pct, 0) / 100)),
        evidence: [...weakFunds, ...c.funds.filter((f) => strongAll.has(f.key) && !weak.has(f.key))].flatMap(ev),
        fills: {
          ...(textHolds ? { weak_list: nameList(weakFunds.map((f) => f.name)) } : {}),
          strong_list: nameList(strongFunds.map((f) => f.name)),
          category: c.label,
        },
      });
    }
    return findings;
  },
});
