// PERF-07 Weight against quality inside a category (rule bank docs/new-build/observation-rule-bank.md §6.5):
//   "Trigger: inside one category a higher-weight fund trails a lower-weight fund by at least `weight_quality_gap_pp`
//    on 3Y."
//   "Text: "{weak_list} lag the same benchmark that {strong_list} beat comfortably: the better {category} managers are
//    carrying the smaller cheques."" (the bank words it as one sentence; the evidence part below is not the bank's)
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
// strong ones beat it: it is filled only when every fund of the pairs has the same identified benchmark with a 3Y figure,
// no weak fund is ahead of it and no strong fund behind it by PERF-06's band or more (W-75, at the printed precision),
// and at least one fund remains on EACH side once the funds inside the band are dropped (D29 below); otherwise
// {weak_list} and {evidence_list} are left unfilled, the composition withholds the text ("gate failed") and the evidence
// items stand.
// D29 (W-116), the Moderator's decision under the owner's delegation of 10 Dec 2026 (he can overturn it); a rule
// threshold, not only wording: PERF-07 uses PERF-06's own "in line" band (PERF_06_LAG_HUNDREDTHS and
// printedGapHundredths, imported from perf-06.ts, never restated here): a fund whose 3Y gap to the benchmark, both as
// printed, is under that many hundredths of a point either way (in line, level, or ahead by less) is dropped from BOTH
// lists: it neither "lags" nor "beat", and is not named. At the band's edge the fund is outside it, as PERF-06 judges
// (exactly 0.10 pp behind lags; mirrored, exactly 0.10 pp ahead beats). So a fund 0.05 pp behind is not named and a
// fund 4.00 pp behind still is. ("comfortably" is still not measured in RB beyond the band.)
// D18 and D28 (W-116), the Moderator's decisions under the owner's delegation of 10 Dec 2026 (he can overturn them): an
// evidence part, '{evidence_list}.' (PERF-06's own template form), in both sets. Each fund of the pairs with a benchmark
// and both 3Y figures gets one label Evidence item holding PERF-06's own 3Y line (perf-06.ts behindLine, inLineLine,
// aheadOrLevelLine, chosen by the printed gap as PERF-06 chooses them), so a withheld card's item list reads as PERF-06
// reads. {evidence_list} joins the lines of the NAMED funds only (weak, then strong), with PERF-06's "; ": only "pp
// behind" and "pp ahead" lines can be in it. It is filled exactly when {weak_list} is. The weights are not added.
// Defaults awaiting the owner: severity 'attention'; affected share = the weak funds' shares of the book.
// The owner's rulings of 10 Dec 2026, "Keep 2 and 3, drop 1 and 4" (the smaller-cheques sentence is dropped from Review
// Only and stays for the rebalancing review) and "Drop "comfortably" too (Recommended)" (Review Only prints "Alpha Fund
// lag the same benchmark that Beta Fund beat."; the rebalancing review keeps the full sentence). So the RO diagnosis
// departs from the bank's PERF-07 text (words removed, no word added), and the RB diagnosis is the bank's full sentence
// word for word (it keeps "comfortably" and the clause, and reads {category}). Both sets print the evidence part after it.

import { defineRule } from '../framework.ts';
import type { Finding } from '../framework.ts';
import { aheadOrLevelLine, behindLine, inLineLine, isFundShares, isPerfFundRows, PERF_06_LAG_HUNDREDTHS, printedGapHundredths } from './perf-06.ts';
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

/** W-116 (D28): a fund's 3Y line in PERF-06's own form, chosen by the printed gap as PERF-06 chooses it (perf-06.ts
 * tenorLine, re-stated with its exported helpers): behind by PERF-06's band or more, in line, else ahead or level; null
 * when a figure is missing. */
const line3Y = (f: PerfFundRow): string | null => {
  const g = printedGapHundredths(f, '3Y');
  if (g === null) return null;
  if (g >= PERF_06_LAG_HUNDREDTHS) return behindLine(f, '3Y');
  if (g > 0) return inLineLine(f, '3Y');
  return aheadOrLevelLine(f, '3Y');
};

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
      evidence: '{evidence_list}.',
      implication: '',
    },
    RB: {
      diagnosis: '{weak_list} lag the same benchmark that {strong_list} beat comfortably: the better {category} managers are carrying the smaller cheques.',
      evidence: '{evidence_list}.',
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
          // W-108d (D146, D153 (1) and (2), D154: the Moderator's decisions under the owner's delegation of 10 Dec 2026, he
          // can overturn them; ticket check 28, amendment 5): two funds of ONE scheme (the same `scheme`, the holding's
          // matcher key; absent, the fund's key) are never a pair: the Regular plan and its own Direct plan are one fund
          // compared with itself. When the only peer is the other plan the rule stays silent. A fund and ANOTHER scheme's
          // other plan stay a pair (D153 (2)): each is read at its own plan's figures against the same benchmark.
          if ((hi.scheme ?? hi.key) === (lo.scheme ?? lo.key)) continue;
          // W-75b: "higher weight" on the shares as the evidence prints them (two shares printing the same are never a pair)
          if (hi.indexFund) continue; // D312: an index fund is not judged for lagging a benchmark
          if (printed(hi.pct) > printed(lo.pct) && at9(lo.r3y - hi.r3y) >= gapBar) { weak.add(hi.key); strongAll.add(lo.key); }
        }
      }
      if (weak.size === 0) continue;
      const weakFunds = c.funds.filter((f) => weak.has(f.key));
      const strongFunds = c.funds.filter((f) => strongAll.has(f.key) && !weak.has(f.key));
      const paired = [...weakFunds, ...strongFunds];
      const bench = paired[0]?.bench ?? null;
      // D29: the printed 3Y gap (benchmark minus fund, whole hundredths, PERF-06's own measure); null when a figure is missing
      const gap = (f: PerfFundRow): number | null => printedGapHundredths(f, '3Y');
      // W-75 gate, kept: one identified benchmark with a 3Y figure for every fund of the pairs; no weak fund ahead and no
      // strong fund behind by the band or more (the wrong side)
      const sameBench = bench !== null && paired.every((f) => f.bench === bench && f.bm3y !== undefined);
      const wrongSide = weakFunds.some((f) => (gap(f) ?? 0) <= -PERF_06_LAG_HUNDREDTHS) || strongFunds.some((f) => (gap(f) ?? 0) >= PERF_06_LAG_HUNDREDTHS);
      // D29: the funds outside the band on their own side are named; the funds inside it are dropped from both lists
      const weakNamed = weakFunds.filter((f) => (gap(f) ?? 0) >= PERF_06_LAG_HUNDREDTHS);
      const strongNamed = strongFunds.filter((f) => (gap(f) ?? 0) <= -PERF_06_LAG_HUNDREDTHS);
      const textHolds = sameBench && !wrongSide && weakNamed.length > 0 && strongNamed.length > 0;
      const ev = (f: PerfFundRow & { r3y: number; pct: number }) => {
        const line = f.bench === null ? null : line3Y(f);
        return [
          ctx.evidence('funds', { metric: `perf.byFund[${f.key}].r3y`, value: f.r3y, unit: 'pct' }),
          ctx.evidence('shares', { metric: `quants.fundShare[${f.key}]`, value: f.pct, unit: 'pct' }),
          // D28: PERF-06's own item form (perf-06.ts: a label item holding the line, metric "<fund>.r3y-vs-bm3y")
          ...(line === null ? [] : [ctx.evidence('funds', { metric: `perf.byFund[${f.key}].r3y-vs-bm3y`, value: line, unit: 'label' })]),
        ];
      };
      findings.push({
        severity: 'attention' as const,
        subject: `category ${k}`,
        affectedShare: Math.min(1, Math.max(0, weakFunds.reduce((a, f) => a + f.pct, 0) / 100)),
        evidence: [...weakFunds, ...c.funds.filter((f) => strongAll.has(f.key) && !weak.has(f.key))].flatMap(ev),
        fills: {
          // D18/D28: evidence_list exists exactly when weak_list does (never the lines without their sentence); the named
          // funds' lines, weak then strong, the order of the sentence: "pp behind" and "pp ahead" lines only (D29)
          ...(textHolds ? {
            weak_list: nameList(weakNamed.map((f) => f.name)),
            evidence_list: [...weakNamed, ...strongNamed].map((f) => line3Y(f)!).join('; '),
          } : {}),
          strong_list: nameList((textHolds ? strongNamed : strongFunds).map((f) => f.name)),
          category: c.label,
        },
      });
    }
    return findings;
  },
});
