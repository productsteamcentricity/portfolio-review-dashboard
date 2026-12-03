// The validation catalogue, part 1 (architecture §16, severity model; capability E-124; requirement REQ-052). Each check
// reads finished results of other engines, changes nothing and hides nothing. A check whose input is absent is
// 'not-run' with its reason: neither passed nor failed. Part 2 (outliers, the gate on exports, error cards, the audit
// log, tax and observations checks) is not here. The architecture gives each check's severity and threshold but no
// message wording, so every message below is a default awaiting the owner (see CATALOGUE_1 `wording`).

import type { Holding } from '../../model/holding.ts';
import type { ReviewLookthrough, LookthroughBlock } from '../../model/lookthrough.ts';
import type { ReviewReturns } from '../returns/review-returns.ts';
import type { WeightedReturn } from '../../model/returns.ts';
import type { SourceFileId } from '../../model/ids.ts';
import type { Review } from '../../model/review.ts';
import type { Severity, ValidationResult, ValidationScope } from '../../model/validation.ts';

/** Architecture §16, High: "unmatched holdings above 5% of CMV". Strictly above: exactly 5% passes. */
export const UNMATCHED_CMV_LIMIT_PCT = 5;
/**
 * Architecture §16, Warning: "a holding younger than 12 months quoted with XIRR". The documents say 12 months and not
 * how it is counted: 365 days of "Avg. Holding Days" is a default awaiting the owner (calendar months would differ).
 */
export const YOUNG_HOLDING_DAYS = 365;

export type CheckOutcome = {
  ruleId: string;
  status: 'passed' | 'failed' | 'not-run';
  /** Why a check did not run; absent otherwise. */
  reason?: string;
  results: ValidationResult[];
};

export type CatalogueInput = {
  holdings: Review['holdings'];
  totals: Review['totals'];
  returns: ReviewReturns | null;
  lookthrough: ReviewLookthrough | null;
  /** Weighted 3Y and 5Y fund returns and direct-equity CAGRs of the review, when computed. */
  weightedReturns: readonly WeightedReturn[] | null;
  /** The scope the file-level results attach to. */
  sourceId: SourceFileId;
};

export type CatalogueEntry = {
  ruleId: string;
  what: string;
  severity: Severity;
  source: string;
  /** Where the message wording comes from. */
  wording: 'default awaiting the owner';
};

export const CATALOGUE_1: readonly CatalogueEntry[] = [
  { ruleId: 'validate.unmatched-above-5pct', what: 'Included holdings with no instrument match are more than 5% of the market value', severity: 'High', source: 'docs/new-build/03-architecture.md section 16 (High row); E-124', wording: 'default awaiting the owner' },
  { ruleId: 'validate.irr-not-reconciled', what: 'The IRR file does not reconcile to the base file holdings in a scope (OD-4)', severity: 'High', source: 'architecture section 16 (High row); OD-4; E-124', wording: 'default awaiting the owner' },
  { ruleId: 'validate.lookthrough-partial', what: 'Look-through coverage of the equity or debt sleeve is below 100%', severity: 'Warning', source: 'architecture section 16 (Warning row); E-124', wording: 'default awaiting the owner' },
  { ruleId: 'validate.young-holding-xirr', what: 'A holding held under 12 months is quoted with an XIRR', severity: 'Warning', source: 'architecture section 16 (Warning row); E-124', wording: 'default awaiting the owner' },
  { ruleId: 'validate.weighted-return-coverage', what: 'A weighted 3Y or 5Y fund return, or a direct-equity CAGR, covers less than 100% of its base', severity: 'Warning', source: 'architecture section 16 (Warning row); D-023; E-124', wording: 'default awaiting the owner' },
];

const pct1 = (x: number): string => `${(Math.round(x * 10) / 10).toFixed(1)}%`;
const included = (h: Holding): boolean => h.inclusion.status === 'included';

function make(ruleId: string, severity: Severity, scope: ValidationScope, message: string, n: number, count?: number): ValidationResult {
  const r: ValidationResult = {
    id: `${ruleId}:${n}`, ruleId, scope, message, severity,
    blocksPublication: severity === 'Blocking',
    resolution: severity === 'High' ? 'analyst-decision' : 'none',
    status: 'open',
  };
  if (count !== undefined) r.count = count;
  return r;
}

function outcome(ruleId: string, results: ValidationResult[]): CheckOutcome {
  return { ruleId, status: results.length === 0 ? 'passed' : 'failed', results };
}
const notRun = (ruleId: string, reason: string): CheckOutcome => ({ ruleId, status: 'not-run', reason, results: [] });

export function checkUnmatched(input: CatalogueInput): CheckOutcome {
  const id = 'validate.unmatched-above-5pct';
  const inc = input.holdings.filter(included);
  if (inc.length === 0) return notRun(id, 'no included holding');
  if (inc.some((h) => h.instrument === null)) return notRun(id, 'matching has not run for every included holding');
  if (input.totals.cmv.kind !== 'value' || input.totals.cmv.v <= 0) return notRun(id, 'the total market value is missing or not positive');
  const total = input.totals.cmv.v;
  const un = inc.filter((h) => h.instrument !== null && h.instrument.resolution.confidence === 'unmatched');
  if (un.some((h) => h.cmv.kind !== 'value')) return notRun(id, 'an unmatched holding has no market value');
  const cr = un.reduce((s, h) => s + (h.cmv.kind === 'value' ? h.cmv.v : 0), 0);
  const share = (cr / total) * 100;
  if (!(share > UNMATCHED_CMV_LIMIT_PCT)) return outcome(id, []);
  return outcome(id, [make(id, 'High', { kind: 'holdings', holdingIds: un.map((h) => h.id) },
    `${un.length} holding${un.length === 1 ? '' : 's'} with no instrument match ${un.length === 1 ? 'is' : 'are'} ${pct1(share)} of the market value, above the ${UNMATCHED_CMV_LIMIT_PCT}% limit. Match them or acknowledge this result to export.`,
    1, un.length)]);
}

export function checkIrrReconciled(input: CatalogueInput): CheckOutcome {
  const id = 'validate.irr-not-reconciled';
  if (input.returns === null) return notRun(id, 'no IRR file read');
  const results: ValidationResult[] = [];
  for (const s of input.returns.scopes) {
    if (s.result.reconciliation.reconciled) continue;
    const why = s.result.reconciliation.reasons.length === 0 ? 'no reason given' : s.result.reconciliation.reasons.join(' ');
    results.push(make(id, 'High', { kind: 'file', sourceId: input.returns.sourceId },
      `The IRR flows do not reconcile to the base file for the scope ${s.key}, so its XIRR is not shown: ${why} Acknowledge this result to export.`,
      results.length + 1));
  }
  return outcome(id, results);
}

export function checkLookthroughPartial(input: CatalogueInput): CheckOutcome {
  const id = 'validate.lookthrough-partial';
  if (input.lookthrough === null) return notRun(id, 'no look-through computed');
  const results: ValidationResult[] = [];
  let checked = 0;
  for (const s of input.lookthrough.scopes) {
    const blocks: Array<[string, LookthroughBlock]> = [['equity', s.equity], ['debt', s.debt]];
    for (const [sleeve, b] of blocks) {
      const share = b.coverage.share;
      if (share.kind !== 'value') continue; // no holding belongs to the sleeve: nothing to cover
      checked += 1;
      if (share.v >= 1) continue;
      const basis = b.coverage.by === 'market-value' ? 'of the market value' : 'of the holdings';
      results.push(make(id, 'Warning', { kind: 'holdings', holdingIds: s.basis.holdingIds },
        `Look-through covers ${pct1(share.v * 100)} ${basis} of the ${sleeve} sleeve in the scope ${s.basis.key}; the rest has no company or issuer list.`,
        results.length + 1));
    }
  }
  if (checked === 0) return notRun(id, 'no scope has a holding in the equity or debt sleeve');
  return outcome(id, results);
}

export function checkYoungHoldingXirr(input: CatalogueInput): CheckOutcome {
  const id = 'validate.young-holding-xirr';
  const withXirr = input.holdings.filter((h) => included(h) && h.xirr.kind === 'value');
  if (withXirr.length === 0) return notRun(id, 'no included holding has an XIRR');
  const known = withXirr.filter((h) => h.holdingDays.kind === 'value');
  if (known.length === 0) return notRun(id, 'no holding with an XIRR has its holding days');
  const young = known.filter((h) => h.holdingDays.kind === 'value' && h.holdingDays.v < YOUNG_HOLDING_DAYS);
  if (young.length === 0) return outcome(id, []);
  return outcome(id, [make(id, 'Warning', { kind: 'holdings', holdingIds: young.map((h) => h.id) },
    `${young.length} holding${young.length === 1 ? ' is' : 's are'} held under 12 months (under ${YOUNG_HOLDING_DAYS} days) and ${young.length === 1 ? 'is' : 'are'} quoted with an XIRR, which can mislead.`,
    1, young.length)]);
}

export function checkWeightedReturnCoverage(input: CatalogueInput): CheckOutcome {
  const id = 'validate.weighted-return-coverage';
  if (input.weightedReturns === null) return notRun(id, 'no weighted return computed');
  const results: ValidationResult[] = [];
  let checked = 0;
  for (const w of input.weightedReturns) {
    // 3Y and 5Y of the fund portfolio; any tenor of the direct-equity CAGR (D-023 points 3 and 4).
    const applies = w.coverage.basis === 'equity-value' || (w.coverage.basis === 'mf-value' && (w.tenor === '3y' || w.tenor === '5y'));
    if (!applies || w.value.kind !== 'value') continue;
    checked += 1;
    if (w.coverage.share >= 1) continue;
    const what = w.coverage.basis === 'equity-value' ? 'direct-equity CAGR' : 'weighted fund return';
    results.push(make(id, 'Warning', { kind: 'file', sourceId: input.sourceId },
      `The ${w.tenor.toUpperCase()} ${what} for the scope ${w.scope} covers ${pct1(w.coverage.share * 100)} of its base: ${w.coverage.excluded} of ${w.coverage.included + w.coverage.excluded} items have no figure for the period.`,
      results.length + 1, w.coverage.excluded));
  }
  if (checked === 0) return notRun(id, 'no applicable weighted return has a figure');
  return outcome(id, results);
}

export function runCatalogue1(input: CatalogueInput): CheckOutcome[] {
  return [checkUnmatched(input), checkIrrReconciled(input), checkLookthroughPartial(input), checkYoungHoldingXirr(input), checkWeightedReturnCoverage(input)];
}
