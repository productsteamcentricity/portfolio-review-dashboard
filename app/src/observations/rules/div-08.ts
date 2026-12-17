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
// each fund of the scope with its category, its passive and equity-scheme flags, its category's index (the documented
// benchmark's), the proxy fund and its date, and the engine's active share and overlap against that proxy, or the reason for none.
//   - JUDGED (adapter.ts isFundCandidate + notJudgedWhy, the one definition the adapter's "not evaluated" uses): an active fund
//     (a passive one, index-proxy.ts PASSIVE_NOTE, is never judged) that is an unhedged EQUITY scheme whose category has a documented
//     index of its own (W-60b, Gate B V-57 B1: hybrid, arbitrage, debt, commodity, fund-of-funds and index-less categories are "not an
//     equity scheme with an index of its own"; a default awaiting the owner, index-proxy.ts isEquityScheme), with a figure. For an
//     equity scheme both sides' weights are shares of the fund's whole portfolio (the record's market-cap mix adds to 100), so
//     "of its portfolio" in the bank's sentence is true.
//   - "under" is strictly below, judged at the printed precision (two decimals): 39.996 prints 40.00 and does not fire.
//   - The large-cap clause reads a 3Y alpha per fund from `risk.byFund.alpha3y` (rows { key, alpha }). No engine produces that
//     path yet, so the clause is NOT tested: the outcome says so whenever the scope holds a large-cap active equity fund (W-60b H1).
//   - WHAT WAS TESTED (W-60b H1): when a candidate was not judged, the outcome says "tested on N of M active equity funds" and
//     names the others with their reasons: on a fired card as a card-only line, on a silent result through OUTCOME_NOTES
//     (rules/index.ts, read by the section's view-model). When none is judged the adapter gives the path as missing, so the rule
//     is "not evaluated" with every reason.
//   - W-60c H2: M in "tested on N of M" is every active equity scheme the rule should judge HELD in the scope (adapter.ts
//     isInRuleScope: an equity scheme of a category with an index of its own, or whose category cannot be read), with or without a
//     company list (the engine's `held` funds: a fund with no look-through record is a row with its reason); N those compared; each
//     of the M - N is accounted for with its reason, none dropped; funds outside the rule (not equity schemes of such a category) are
//     listed after them, "outside this rule".
//   - W-64 K1: both lists are grouped by reason (adapter.ts notJudgedList): a reason with more than five funds prints its count, five
//     names (largest market value first) and "and K more"; the counts add to M - N. Five names is a default awaiting the owner.
// TEXT: the bank's sentence is the diagnosis, word for word, with ", and its three-year alpha is {alpha}" an optional clause. The
// evidence part (wording a default awaiting the owner) names the fund, its active share of its portfolio at two decimals, the
// category index, the proxy fund and its date, and ONCE the part of the fund that is cash or holdings not matched to a listed
// company (it counts as different from the index); the §4 item 2 qualifier only for the proxy's own unmatched part, and
// (W-60c B3) only from the engine's `unkeyed.proxy` (the row's proxyUnkeyedShare), never inferred from the combined coverage. The default
// markers (category index, proxy fund, wording) are CARD-ONLY lines (W-60b M2): carried in the fill CARD_NOTES_FILL, which no
// template reads, so they are never in the text an analyst edits or exports; the view-model shows them with the card's notes.
// Defaults awaiting the owner: severity watch; one observation per fund; affected share 0; the alpha printed with two decimals.

import { defineRule } from '../framework.ts';
import type { Finding } from '../framework.ts';
import { countOf, fmtPct, isFiniteNum, isObj, isText } from './shared.ts';
import { displayRounded, formatIndian } from '../../views/format.ts';
import { DEFAULT_DECIMALS } from '../../config/formats.ts';
import { categoryKey } from '../../engine/classify/benchmarks.ts';
import { FUNDS_BY_CATEGORY_INDEX, isFundCandidate, isInRuleScope, notJudgedList, notJudgedWhy } from '../adapter.ts';

/** One row of the category-index paths (adapter.ts CategoryIndexRowOut), as the rules read it. */
export type CategoryRow = {
  key: string; label: string; kind: 'fund' | 'sleeve'; funds: number; category: string | null; passive: boolean; equityScheme: boolean;
  index: string | null; proxyFund: string | null; proxyAsOn: string | null;
  activeShare?: number; overlap?: number; coverage?: number; unkeyedShare?: number; proxyUnkeyedShare?: number; why?: string;
  /** W-64 K1: the fund's market value in the scope (adapter.ts), read only to order names. */
  marketValue?: number;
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
  && textOrNull(v.category) && typeof v.passive === 'boolean' && typeof v.equityScheme === 'boolean'
  && textOrNull(v.index) && textOrNull(v.proxyFund) && textOrNull(v.proxyAsOn)
  && pct0to100(v.activeShare) && pct0to100(v.overlap) && share0to1(v.coverage) && share0to1(v.unkeyedShare) && share0to1(v.proxyUnkeyedShare)
  && (v.activeShare === undefined) === (v.overlap === undefined)
  && (v.marketValue === undefined || (isFiniteNum(v.marketValue) && v.marketValue >= 0))
  && (v.members === undefined || (Array.isArray(v.members) && v.members.every(isMember)));
export const isCategoryRows = (v: unknown): v is readonly CategoryRow[] => Array.isArray(v) && v.every(isCategoryRow);

export type AlphaRow = { key: string; alpha: number };
export const isAlphaRows = (v: unknown): v is readonly AlphaRow[] => Array.isArray(v) && v.every((x) => isObj(x) && isText(x.key) && isFiniteNum(x.alpha));

/** A figure at the precision the card prints it (views/format.ts displayRounded, D-039; a tie away from zero, never -0). */
export const printed = (v: number): number => displayRounded(v, DEFAULT_DECIMALS);
/** A percent figure for the text, judged and printed at the same precision. */
export const pctText = (v: number): string => fmtPct(printed(v));

/** The fill that carries a card's card-only lines (one per line, joined by a line feed). No template reads it, so the lines never
 * enter the composed text; views/observations-vm.ts shows them among the card's notes. */
export const CARD_NOTES_FILL = 'card_notes';
/** Card-only default markers (W-60b M2), defaults awaiting the owner. */
export const CATEGORY_INDEX_DEFAULT = 'The category index is the index of the category\'s documented benchmark: a default awaiting the owner.';
export const PROXY_DEFAULT = 'The proxy fund (the largest index fund or ETF of that index by AUM, Q-30) is a default awaiting the owner.';
export const EVIDENCE_WORDING_DEFAULT = 'The wording of the evidence, including the cash and unmatched part, is a default awaiting the owner.';
export const ALPHA_NOT_TESTED = 'the large-cap clause (negative three-year alpha) was not tested: no three-year alpha per fund is in this review\'s data';

/** The proxy as the evidence names it: "index proxied by <fund>, holdings of <date>". */
export function proxyNote(r: Pick<CategoryRow, 'proxyFund' | 'proxyAsOn'>): string {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(r.proxyAsOn ?? '');
  const day = d ? `${Number(d[3])} ${'JanFebMarAprMayJunJulAugSepOctNovDec'.slice((Number(d[2]) - 1) * 3, Number(d[2]) * 3)} ${d[1]}` : r.proxyAsOn;
  return `index proxied by ${r.proxyFund ?? 'no fund'}, holdings of ${day ?? 'no recorded date'}`;
}

/** W-60b M1: the part of the fund (sleeve) with no company key is cash or holdings not matched to a listed company: it adds nothing
 * to the overlap, so it counts as different from the index. '' when none (or it prints 0.00). */
export function unkeyedClause(share: number | undefined, whose: string): string {
  if (share === undefined || printed(share * 100) <= 0) return '';
  return `; ${pctText(share * 100)} of ${whose} is cash or holdings that cannot be matched to a listed company, and counts as different from the index`;
}
/** W-60c B3 (a): the PROXY's own unmatched part, from the engine's `unkeyed.proxy` (the row's `proxyUnkeyedShare`) and nothing else;
 * never merged with the row's own part (unkeyedClause) or inferred from the combined coverage. Said (§4 item 2) only when the
 * proxy's matched part, 1 minus that share, is below coverage_qualify; '' otherwise or when the engine gives no figure. */
export function proxyUnkeyedClause(proxyShare: number | undefined, qualify: number): string {
  if (proxyShare === undefined || 1 - proxyShare >= qualify) return '';
  return `; ${pctText(proxyShare * 100)} of the proxy fund's portfolio is cash or holdings that cannot be matched to a listed company`;
}

/** W-60b H1: what DIV-08 did not test on a scope, or null when it tested every candidate and the alpha clause does not apply. */
export function div08OutcomeNote(rows: readonly CategoryRow[], alphaPresent: boolean): string | null {
  const cands = rows.filter(isFundCandidate);
  // W-60c H2: M counts every active equity scheme the rule should judge held in the scope (with or without a company list, and
  // "category not known"); N those compared; each of the M - N is named with its reason, none dropped
  const inScope = cands.filter(isInRuleScope);
  const tested = inScope.filter((r) => notJudgedWhy(r) === null);
  // W-64 K1: grouped by reason, at most five names per reason (adapter.ts notJudgedList); every fund is counted
  const notCompared = notJudgedList(inScope);
  const outside = notJudgedList(cands.filter((r) => !isInRuleScope(r)));
  const parts: string[] = [];
  if (notCompared !== '' || outside !== '') {
    parts.push(`tested on ${tested.length} of ${countOf(inScope.length, 'active equity fund')}${notCompared === '' ? '' : `; not compared: ${notCompared}`}${outside === '' ? '' : `; outside this rule: ${outside}`}`);
  }
  if (!alphaPresent && inScope.some((r) => categoryKey(r.category) === 'largecap')) parts.push(ALPHA_NOT_TESTED);
  return parts.length === 0 ? null : parts.join('; ');
}

export const DIV_08_BANK_TEXT = '{fund} holds about {index_like_pct} of its portfolio in line with the {index}, and its three-year alpha is {alpha}: active fees for index-like holdings.';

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
      evidence: '{fund}: active share {active_share} of its portfolio against the {index}, its category index ({proxy_note}){unkeyed_clause}{proxy_unkeyed_clause}.',
      implication: '',
    },
  },
  evaluate(ctx) {
    const { fund_active_share_low_pct: low, coverage_qualify: qualify } = ctx.t;
    const alphaBy = new Map((ctx.values.alpha ?? []).map((a) => [a.key, a.alpha]));
    const outcome = div08OutcomeNote(ctx.values.funds, ctx.values.alpha !== undefined);
    const findings: Finding[] = [];
    for (const f of ctx.values.funds) {
      if (!isFundCandidate(f) || notJudgedWhy(f) !== null || f.activeShare === undefined || f.overlap === undefined || f.index === null) continue;
      const under = printed(f.activeShare) < low; // the bank: "under"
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
          unkeyed_clause: unkeyedClause(f.unkeyedShare, 'the fund'),
          proxy_unkeyed_clause: proxyUnkeyedClause(f.proxyUnkeyedShare, qualify),
          [CARD_NOTES_FILL]: [CATEGORY_INDEX_DEFAULT, PROXY_DEFAULT, EVIDENCE_WORDING_DEFAULT, ...(outcome === null ? [] : [`DIV-08 on this scope: ${outcome}.`])].join('\n'),
        },
      });
    }
    return findings;
  },
});
