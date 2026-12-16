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
// each fund's weight in the scope (`weightPct`, the engine's, two decimals: percent of the scope's market value, a base
// that is a default awaiting the owner, engine/overlap.ts FUND_WEIGHT_BASE_DEFAULT), the bank's "fund weights" (W-71).
// A pair figure is whole for its two funds (a fund enters the matrix only with a company list), so no coverage clause:
// the funds without a list are outside the matrix and never shown as 0% (OverlapResult.notCovered). The card says how many
// funds were compared and how many holdings were outside, the engine's own count (overlap.notCovered, optional) (W-71 4c).
// The owner's ruling of 10 Dec 2026, "Keep 2 and 3, drop 1 and 4": the bank's RO action sentence is dropped from Review
// Only, so the RO set departs from the bank's "A (RO)" and has no action part (evidence, diagnosis and implication only;
// nothing is awaited for it, so no "wording awaiting the owner" in its place). The RO sentence is in the bank's line 279
// only. RB keeps its own action word for word: {stronger_fund} needs the composite quality, which no engine gives yet:
// the RB action stays unfilled and is dropped (§4 item 1). Suppression by DIV-04 for the hub's pairs (line 287) is
// DIV-04's, not built yet.
// Withheld (W-71, compose.ts WITHHELD_FILL, exactly as the advice guard withholds a part; the card shows "wording awaiting the
// owner"; never in the text an analyst edits or exports):
//   - the diagnosis "Two active fees are being paid ..." when a fund of the pair is passive (the adapter's copy of the
//     category-index row's flag, a word test that is itself a default awaiting the owner), or when the app cannot tell
//     (flag null or absent). Default awaiting the owner: the pair still fires (the overlap is a fact).
// Defaults awaiting the owner: affected share = the two funds' weights together (the bank names the input, not the sum); the
// card-note wording below; no pointer wording is given (L-W2, L-O3), so no pointers.

import { defineRule } from '../framework.ts';
import { countOf, fmtPct } from './shared.ts';
import { plainText } from '../../views/format.ts';
import { WITHHELD_FILL } from '../compose.ts';
import { CARD_NOTES_FILL } from './div-08.ts';
import { OBSERVATION_THRESHOLDS } from '../thresholds.ts';
import type { ObservationInput } from '../../model/observation.ts';

type PairIn = { a: number; b: number; pct: number };
type FundIn = { index: number; sourceKey: string; label: string; weightPct: number; passive?: boolean | null };
type NotCoveredIn = { holdings: number };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isIdx = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;
const isPct = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isPairs = (v: unknown): v is readonly PairIn[] =>
  Array.isArray(v) && v.every((p) => isObj(p) && isIdx(p.a) && isIdx(p.b) && p.a < p.b && isPct(p.pct));
const isFunds = (v: unknown): v is readonly FundIn[] =>
  Array.isArray(v) && v.every((f, i) => isObj(f) && f.index === i && typeof f.sourceKey === 'string' && f.sourceKey !== ''
    && typeof f.label === 'string' && f.label !== '' && isPct(f.weightPct) && f.weightPct >= 0
    && (f.passive === undefined || f.passive === null || typeof f.passive === 'boolean'));
const isNotCovered = (v: unknown): v is NotCoveredIn => isObj(v) && isIdx(v.holdings);

/** W-71 4c, W-71b F2 (wording a default awaiting the owner): which funds were compared (`head`), and what the engine's count
 * counts (`tail`): OverlapResult.notCovered lists, one entry per HOLDING, the holdings of positive value of funds expected to hold
 * equity (an equity sleeve in the look-through's expected sleeves: equity and hybrid funds, funds of funds) that have no company
 * list; never a debt fund, a deposit, a bond, a REIT or a direct share. The words say that and nothing wider. */
export function comparedParts(funds: number, notCovered: NotCoveredIn | undefined): { head: string; tail: string } {
  const head = `the ${countOf(funds, 'fund')} with a company list`;
  if (notCovered === undefined) return { head, tail: 'the number of holdings of funds without a company list is not available' };
  const n = notCovered.holdings;
  if (n === 0) return { head, tail: 'no holding of a fund expected to hold equity is without one' };
  return n === 1
    ? { head, tail: '1 holding of a fund expected to hold equity has no company list and is outside the comparison' }
    : { head, tail: `${n} holdings of funds expected to hold equity have no company list and are outside the comparison` };
}
const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

/** W-71b (code review F4): a fund name in a card note on one line: control characters (a line break included) become a space,
 * then views/format.ts plainText (whitespace collapsed, en and em dashes to a hyphen-minus). */
const oneLine = (s: string): string => plainText(s.replace(/\p{Cc}/gu, ' '));

/** Why the diagnosis ("Two active fees") is not true for the pair, or null when both funds are known to be active (W-71 4b). */
function diagnosisWithheldWhy(fa: Pick<FundIn, 'label' | 'passive'>, fb: Pick<FundIn, 'label' | 'passive'>): string | null {
  const passive = [fa, fb].filter((f) => f.passive === true).map((f) => `${oneLine(f.label)} is passive (an index fund or ETF by the app's word test, a default awaiting the owner)`);
  const unknown = [fa, fb].filter((f) => f.passive !== true && f.passive !== false).map((f) => `the app cannot tell whether ${oneLine(f.label)} is passive (no index comparison of this scope gives its flag, or it is a fund of funds)`);
  const why = [...passive, ...unknown];
  return why.length === 0 ? null : why.join('; ');
}

/** W-80: the fixed internal text of a fund's passive flag in the evidence (never printed): true, false, or null / absent (not known). */
const passiveText = (v: boolean | null | undefined): string => (v === true ? 'passive' : v === false ? 'active' : 'not known');
/** W-115b: the flag back from its evidence text (passiveText's inverse), for the deck's rebuild of the card notes. */
export const passiveOf = (t: unknown): boolean | null => (t === 'passive' ? true : t === 'active' ? false : null);

type WeightIn = Pick<FundIn, 'label' | 'weightPct'>;
/**
 * The card note of the pair's two fund weights. 'card' is the screen's and the workbook's line (byte for byte the line this rule
 * has always written); 'deck' is the client deck's form without the working mark (W-115b; the Moderator's decision D102 under
 * the owner's delegation of 10 Dec 2026, he can overturn it; ticket check 21 amendment 2: the deck rebuilds both forms from the
 * observation's evidence and compares the card line by equality).
 */
export function fundWeightsLine(fa: WeightIn, fb: WeightIn, form: 'card' | 'deck'): string {
  return `Fund weights: ${oneLine(fa.label)} ${fmtPct(fa.weightPct)}, ${oneLine(fb.label)} ${fmtPct(fb.weightPct)}${form === 'card' ? ' of the scope\'s market value (the base a default awaiting the owner)' : ' of the portfolio\'s market value'}.`;
}
/** The card note of the withheld diagnosis, or null when nothing is withheld. Not printed on a deck in any case (W-115b; the
 * Moderator's decision D126 (1), same delegation). */
export function diagnosisWithheldLine(fa: Pick<FundIn, 'label' | 'passive'>, fb: Pick<FundIn, 'label' | 'passive'>): string | null {
  const why = diagnosisWithheldWhy(fa, fb);
  return why === null ? null : `Diagnosis withheld (wording awaiting the owner): ${why}.`;
}

/** W-60b H1 / W-71 4c: what a SILENT DIV-03 tested, for section 3's line (rules/index.ts OUTCOME_NOTES). */
export function div03OutcomeNote(m: ObservationInput['metrics']): string | null {
  const f = m['overlap.funds'];
  const p = m['overlap.pairs'];
  if (f?.kind !== 'value' || !isFunds(f.v) || p?.kind !== 'value' || !isPairs(p.v)) return null;
  const nc = m['overlap.notCovered'];
  const high = OBSERVATION_THRESHOLDS.values.overlap_pair_high_pct;
  const { head, tail } = comparedParts(f.v.length, nc?.kind === 'value' && isNotCovered(nc.v) ? nc.v : undefined);
  return `no pair of ${head} is at or above ${fmtPct(high)}; ${tail}`;
}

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
    notCovered: { path: 'overlap.notCovered', is: isNotCovered, optional: true },
  },
  thresholds: ['overlap_pair_high_pct', 'overlap_pair_very_high_pct'],
  templates: {
    RO: {
      evidence: '{fund_a} and {fund_b} share {pair_pct} of their holdings.',
      diagnosis: 'Two active fees are being paid for substantially the same portfolio.',
      implication: 'The second fund adds little diversification.',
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
    const c = comparedParts(funds.length, ctx.values.notCovered);
    const compared = `Compared: ${c.head}. ${capital(c.tail)}.`;
    const out = [];
    for (const p of ctx.values.pairs) {
      if (p.pct < high) continue;
      const fa = funds[p.a];
      const fb = funds[p.b];
      // A pair naming a fund the list lacks is not a figure the rule can state: the guard of the whole input cannot
      // see it, so the rule fails (an error naming it), never a sentence with a hole.
      if (fa === undefined || fb === undefined) throw new Error(`overlap pair ${p.a}-${p.b} names a fund that overlap.funds lacks`);
      const diagWhy = diagnosisWithheldWhy(fa, fb);
      const diagLine = diagnosisWithheldLine(fa, fb);
      const notes = [compared, fundWeightsLine(fa, fb, 'card'), ...(diagLine === null ? [] : [diagLine])];
      out.push({
        severity: p.pct >= veryHigh ? 'attention' as const : 'watch' as const,
        subject: `${fa.sourceKey}|${fb.sourceKey}`,
        affectedShare: Math.min(1, (fa.weightPct + fb.weightPct) / 100),
        evidence: [
          ctx.evidence('pairs', { metric: `overlap.pairs[${p.a},${p.b}].pct`, value: p.pct, unit: 'pct' }),
          ctx.evidence('funds', { metric: `overlap.funds[${p.a}].label`, value: fa.label, unit: 'label' }),
          ctx.evidence('funds', { metric: `overlap.funds[${p.b}].label`, value: fb.label, unit: 'label' }),
          // W-80: the card also depends on each fund's weight (the note and the affected share) and passive flag (the diagnosis),
          // so both are in the fingerprint: a changed one flags a stored analyst edit as stale. Not printed while the card is
          // shown; evidence lines print only for an observation suppressed for wording or a failed gate (observations-vm.ts
          // suppressed list), which would print these bare ("active", "not known"); DIV-03 is never so suppressed today.
          // The three flag texts are a default awaiting the owner.
          ctx.evidence('funds', { metric: `overlap.funds[${p.a}].weightPct`, value: fa.weightPct, unit: 'pct' }),
          ctx.evidence('funds', { metric: `overlap.funds[${p.b}].weightPct`, value: fb.weightPct, unit: 'pct' }),
          ctx.evidence('funds', { metric: `overlap.funds[${p.a}].passive`, value: passiveText(fa.passive), unit: 'label' }),
          ctx.evidence('funds', { metric: `overlap.funds[${p.b}].passive`, value: passiveText(fb.passive), unit: 'label' }),
        ],
        fills: {
          fund_a: fa.label, fund_b: fb.label, pair_pct: fmtPct(p.pct),
          ...(diagWhy === null ? {} : { [WITHHELD_FILL]: 'diagnosis' }),
          [CARD_NOTES_FILL]: notes.join('\n'),
        },
      });
    }
    return out;
  },
});
