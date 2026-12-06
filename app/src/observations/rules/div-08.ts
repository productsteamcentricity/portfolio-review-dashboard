// DIV-08 Fund active share against its category index (rule bank docs/new-build/observation-rule-bank.md §6.1; v1+, the index
// proxy map, Q-30, G-4):
//   "Metric: active share = 100 minus the sum of min(fund weight, index weight), index proxied by a named index fund at a named
//    date."
//   "Trigger: active fund with active share under `fund_active_share_low_pct`, or a large-cap active fund with negative 3Y alpha."
//   "Text: "{fund} holds about {index_like_pct} of its portfolio in line with the {index}, and its three-year alpha is {alpha}:
//    active fees for index-like holdings.""
//   "Footnote: proxy fund and date."
// Driver return, SWOT W (§6.10). Threshold fund_active_share_low_pct (40, D-030), read from the table, never a literal.
//
// Figures read, never computed: `index.fundsByCategoryIndex` (adapter.ts; engine/lookthrough/index-proxy.ts categoryIndexRows):
// each equity fund of the scope with its category, its passive flag, its category's index (the documented benchmark's), the
// proxy fund and its date, and the engine's active share and overlap against that proxy, or the engine's reason for none.
//   - Active funds only: a passive fund (default awaiting the owner, index-proxy.ts PASSIVE_NOTE) is never judged.
//   - "under" is strictly below, judged at the printed precision (two decimals, as the PERF rules after their fix): 39.996 prints
//     40.00 and does not fire; 39.99 fires.
//   - The large-cap clause reads a 3Y alpha per fund from `risk.byFund.alpha3y` (rows { key, alpha }, keyed as the fund rows).
//     No engine produces that path yet (the per-fund risk ratios are not copied to the observations), so the clause is NOT
//     evaluated: the framework notes "optional input alpha not used" on every card, the text drops the alpha clause (§4
//     item 1), and a large-cap fund's evidence says the clause is not evaluated (ALPHA_NOT_EVALUATED). With the path, a large-cap active fund (category key "largecap") whose alpha prints below 0.00 fires.
//   - A fund whose figure is not available (no proxy for its category index, no category index, coverage below the engine's
//     coverage_silent, no company list) is not judged; when no active fund of the scope has a figure, the adapter gives the path
//     as missing with the engine's reasons, so the rule is "not evaluated", never silent and never a number.
// TEXT: the bank's sentence is the diagnosis, word for word, with ", and its three-year alpha is {alpha}" an optional clause
// ({alpha_clause}). The evidence part (default awaiting the owner: the bank words none) names the fund, its active share at two
// decimals, the index, the proxy fund and its date with the note that the proxy choice is itself a default awaiting the owner,
// and the share of the fund's equity that could not be compared when there is one; the §4 item 2 coverage clause below
// coverage_qualify. No sentence of the bank advises (compose.ts ADVICE_WORDS), so nothing is withheld; the guard stays in force.
// Defaults awaiting the owner: severity watch (the bank gives none); one observation per fund; affected share 0 (the row carries
// no share of the book); the alpha printed with two decimals and no unit.

import { defineRule } from '../framework.ts';
import type { Finding } from '../framework.ts';
import { coverageClause, fmtPct, isFiniteNum, isObj, isText } from './shared.ts';
import { displayRounded, formatIndian } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';
import { categoryKey } from '../../engine/classify/benchmarks.ts';
import { FUNDS_BY_CATEGORY_INDEX } from '../adapter.ts';

/** One row of the category-index paths (adapter.ts CategoryIndexRowOut), as the rules read it. */
export type CategoryRow = {
  key: string; label: string; kind: 'fund' | 'sleeve'; funds: number; category: string | null; passive: boolean;
  index: string | null; proxyFund: string | null; proxyAsOn: string | null;
  activeShare?: number; overlap?: number; coverage?: number; unkeyedShare?: number; why?: string;
  members?: Array<{ key: string; label: string; activeShare?: number; overlap?: number; why?: string }>;
  membersWhy?: string;
};

const pct0to100 = (v: unknown): boolean => v === undefined || (isFiniteNum(v) && v >= 0 && v <= 100);
const share0to1 = (v: unknown): boolean => v === undefined || (isFiniteNum(v) && v >= 0 && v <= 1);
const textOrNull = (v: unknown): boolean => v === null || isText(v);
/** A figure above 100 or below 0 (or a share outside 0 to 1) is not of the shape: the rule is "not evaluated", never printing it. */
const isMember = (v: unknown): boolean => isObj(v) && isText(v.key) && isText(v.label) && pct0to100(v.activeShare) && pct0to100(v.overlap);
export const isCategoryRow = (v: unknown): v is CategoryRow =>
  isObj(v) && isText(v.key) && isText(v.label) && (v.kind === 'fund' || v.kind === 'sleeve') && isFiniteNum(v.funds)
  && textOrNull(v.category) && typeof v.passive === 'boolean' && textOrNull(v.index) && textOrNull(v.proxyFund) && textOrNull(v.proxyAsOn)
  && pct0to100(v.activeShare) && pct0to100(v.overlap) && share0to1(v.coverage) && share0to1(v.unkeyedShare)
  && (v.activeShare === undefined) === (v.overlap === undefined)
  && (v.members === undefined || (Array.isArray(v.members) && v.members.every(isMember)));
export const isCategoryRows = (v: unknown): v is readonly CategoryRow[] => Array.isArray(v) && v.every(isCategoryRow);

export type AlphaRow = { key: string; alpha: number };
export const isAlphaRows = (v: unknown): v is readonly AlphaRow[] => Array.isArray(v) && v.every((x) => isObj(x) && isText(x.key) && isFiniteNum(x.alpha));

/** A figure at the precision the card prints it (views/format.ts displayRounded, D-039; a tie away from zero, never -0). */
export const printed = (v: number): number => displayRounded(v, DEFAULT_DECIMALS);
/** A percent figure for the text, judged and printed at the same precision. */
export const pctText = (v: number): string => fmtPct(printed(v));

/** The proxy note of the evidence: "index proxied by <fund>, holdings of <date>", the choice marked a default. */
export function proxyNote(r: Pick<CategoryRow, 'proxyFund' | 'proxyAsOn'>): string {
  return `index proxied by ${r.proxyFund ?? 'no fund'}, holdings of ${r.proxyAsOn ?? 'no recorded date'}; the proxy choice is a default awaiting the owner`;
}

/** "; 12.00% of the fund's equity could not be compared" when part of it has no company key; '' when none (or it prints 0.00). */
export function unkeyedClause(share: number | undefined, whose: string): string {
  if (share === undefined || printed(share * 100) <= 0) return '';
  return `; ${pctText(share * 100)} of ${whose} equity could not be compared`;
}

export const DIV_08_BANK_TEXT = '{fund} holds about {index_like_pct} of its portfolio in line with the {index}, and its three-year alpha is {alpha}: active fees for index-like holdings.';
export const ALPHA_NOT_EVALUATED = 'the large-cap clause (negative three-year alpha) is not evaluated: no engine gives a three-year alpha per fund to the observations';

export const DIV_08 = defineRule({
  id: 'DIV-08',
  version: 1,
  family: 'construction',
  modes: ['RO', 'RB'],
  section: 'construction',
  driver: 'return',
  swot: ['W'],
  inputs: {
    funds: { path: FUNDS_BY_CATEGORY_INDEX, is: isCategoryRows },
    alpha: { path: 'risk.byFund.alpha3y', is: isAlphaRows, optional: true },
  },
  thresholds: ['fund_active_share_low_pct', 'coverage_qualify'],
  templates: {
    RO: {
      // the bank's sentence, word for word; the alpha clause is optional (§4 item 1)
      diagnosis: '{fund} holds about {index_like_pct} of its portfolio in line with the {index}{alpha_clause}: active fees for index-like holdings.',
      // default awaiting the owner: the bank words no evidence part (its footnote: the proxy fund and date)
      evidence: '{fund}: active share {active_share} against the {index} ({proxy_note}){unkeyed_clause}{coverage_clause}{alpha_note}.',
      implication: '',
    },
  },
  evaluate(ctx) {
    const { fund_active_share_low_pct: low, coverage_qualify: qualify } = ctx.t;
    const alphaBy = new Map((ctx.values.alpha ?? []).map((a) => [a.key, a.alpha]));
    const findings: Finding[] = [];
    for (const f of ctx.values.funds) {
      if (f.kind !== 'fund' || f.passive || f.activeShare === undefined || f.overlap === undefined || f.index === null) continue;
      const as = printed(f.activeShare);
      const under = as < low; // the bank: "under"
      const alpha = alphaBy.get(f.key);
      const largeCap = categoryKey(f.category) === 'largecap';
      const negAlpha = largeCap && alpha !== undefined && printed(alpha) < 0;
      if (!under && !negAlpha) continue;
      const evidence = [
        ctx.evidence('funds', { metric: `${FUNDS_BY_CATEGORY_INDEX}[${f.key}].activeShare`, value: f.activeShare, unit: 'pct' }),
        ctx.evidence('funds', { metric: `${FUNDS_BY_CATEGORY_INDEX}[${f.key}].proxy`, value: `${f.index}: ${proxyNote(f)}`, unit: 'label' }),
      ];
      if (alpha !== undefined && largeCap) evidence.push(ctx.evidence('alpha', { metric: `risk.byFund.alpha3y[${f.key}]`, value: alpha, unit: 'pct' }));
      findings.push({
        severity: 'watch',
        subject: f.key,
        affectedShare: 0,
        evidence,
        fills: {
          fund: f.label,
          index_like_pct: pctText(f.overlap),
          index: f.index,
          alpha_clause: alpha !== undefined && largeCap ? `, and its three-year alpha is ${formatIndian(printed(alpha), DEFAULT_DECIMALS)}` : '',
          active_share: pctText(f.activeShare),
          proxy_note: proxyNote(f),
          unkeyed_clause: unkeyedClause(f.unkeyedShare, 'the fund\'s'),
          coverage_clause: coverageClause(f.coverage, qualify, 'the compared equity'),
          alpha_note: largeCap && alpha === undefined ? `; ${ALPHA_NOT_EVALUATED}` : '',
        },
      });
    }
    return findings;
  },
});
