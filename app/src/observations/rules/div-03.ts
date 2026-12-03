// DIV-03 High-overlap pair (rule bank docs/new-build/observation-rule-bank.md:275-280):
//   line 276 "Inputs: `overlap.pairs[]`, fund weights, composite quality when available."
//   line 277 "Trigger: any pair at or above `overlap_pair_high_pct`; attention at `overlap_pair_very_high_pct`."
//   line 278 "E: "{fund_a} and {fund_b} share {pair_pct} of their holdings." D: "Two active fees are being paid for
//            substantially the same portfolio.""
//   line 279 "I: "The second fund adds little diversification." A (RO): "Consolidating the pair would keep the exposure
//            with one fee." A (RB): "Consolidating into {stronger_fund} keeps the exposure with one fee.""
// Driver risk, SWOT W then O (§6.10). One observation per pair at or above the bar (35%, D-030), the pair's two fund
// keys as its subject; severity watch below `overlap_pair_very_high_pct`, attention at or above it (line 277).
// Inputs read, never computed: the engine's pairs (model/lookthrough.ts OverlapPair, `pct` read as a number: rounded to
// two decimals by the engine, 99.5 and above reads 100, E-40) and its funds (OverlapFund: index, sourceKey, label) with
// each fund's weight in the scope (`weightPct`, percent of the scope's value), the bank's "fund weights".
// A pair figure is whole for its two funds (a fund enters the matrix only with a company list), so no coverage clause:
// the funds without a list are outside the matrix and never shown as 0% (OverlapResult.notCovered).
// RB: {stronger_fund} needs the composite quality, which no engine gives yet: the RB action stays unfilled and is
// dropped (§4 item 1). Suppression by DIV-04 for the hub's pairs (line 287) is DIV-04's, not built yet.
// Default awaiting the owner: affected share = the two funds' weights together (the bank names the input, not the sum);
// no pointer wording is given (L-W2, L-O3), so no pointers.

import { defineRule } from '../framework.ts';
import { fmtPct } from './shared.ts';

type PairIn = { a: number; b: number; pct: number };
type FundIn = { index: number; sourceKey: string; label: string; weightPct: number };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isIdx = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isPct = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPairs = (v: unknown): v is readonly PairIn[] =>
  Array.isArray(v) && v.every((p) => isObj(p) && isIdx(p.a) && isIdx(p.b) && p.a < p.b && isPct(p.pct));
const isFunds = (v: unknown): v is readonly FundIn[] =>
  Array.isArray(v) && v.every((f, i) => isObj(f) && f.index === i && typeof f.sourceKey === 'string' && f.sourceKey !== ''
    && typeof f.label === 'string' && f.label !== '' && isPct(f.weightPct) && f.weightPct >= 0);

export const DIV_03 = defineRule({
  id: 'DIV-03',
  version: 1,
  family: 'overlap',
  modes: ['RO', 'RB'],
  section: 'construction',
  driver: 'risk',
  swot: ['W', 'O'],
  legacy: ['L-W2', 'L-O3'],
  inputs: {
    pairs: { path: 'overlap.pairs', is: isPairs },
    funds: { path: 'overlap.funds', is: isFunds },
  },
  thresholds: ['overlap_pair_high_pct', 'overlap_pair_very_high_pct'],
  templates: {
    RO: {
      evidence: '{fund_a} and {fund_b} share {pair_pct} of their holdings.',
      diagnosis: 'Two active fees are being paid for substantially the same portfolio.',
      implication: 'The second fund adds little diversification.',
      action: 'Consolidating the pair would keep the exposure with one fee.',
    },
    RB: {
      evidence: '{fund_a} and {fund_b} share {pair_pct} of their holdings.',
      diagnosis: 'Two active fees are being paid for substantially the same portfolio.',
      implication: 'The second fund adds little diversification.',
      action: 'Consolidating into {stronger_fund} keeps the exposure with one fee.',
    },
  },
  evaluate(ctx) {
    const { overlap_pair_high_pct: high, overlap_pair_very_high_pct: veryHigh } = ctx.t;
    const funds = ctx.values.funds;
    const out = [];
    for (const p of ctx.values.pairs) {
      if (p.pct < high) continue;
      const fa = funds[p.a];
      const fb = funds[p.b];
      // A pair naming a fund the list lacks is not a figure the rule can state: the guard of the whole input cannot
      // see it, so the rule fails (an error naming it), never a sentence with a hole.
      if (fa === undefined || fb === undefined) throw new Error(`overlap pair ${p.a}-${p.b} names a fund that overlap.funds lacks`);
      out.push({
        severity: p.pct >= veryHigh ? 'attention' as const : 'watch' as const,
        subject: `${fa.sourceKey}|${fb.sourceKey}`,
        affectedShare: Math.min(1, (fa.weightPct + fb.weightPct) / 100),
        evidence: [
          ctx.evidence('pairs', { metric: `overlap.pairs[${p.a},${p.b}].pct`, value: p.pct, unit: 'pct' }),
          ctx.evidence('funds', { metric: `overlap.funds[${p.a}].label`, value: fa.label, unit: 'label' }),
          ctx.evidence('funds', { metric: `overlap.funds[${p.b}].label`, value: fb.label, unit: 'label' }),
        ],
        fills: { fund_a: fa.label, fund_b: fb.label, pair_pct: fmtPct(p.pct) },
      });
    }
    return out;
  },
});
