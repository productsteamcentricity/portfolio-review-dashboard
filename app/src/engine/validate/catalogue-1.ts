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
  /** Facts the check counted that are not findings (rows left out, rows it could not read). Absent when there are none. */
  notes?: string[];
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
  /** Treatments the documents do not give, built as a default awaiting the owner (listed in the owner questions). */
  defaults?: readonly string[];
};

export const CATALOGUE_1: readonly CatalogueEntry[] = [
  { ruleId: 'validate.unmatched-above-5pct', what: 'Included holdings with no instrument match are more than 5% of the market value', severity: 'High', source: 'docs/new-build/03-architecture.md section 16 (High row); E-124; E-19', wording: 'default awaiting the owner',
    defaults: ['negative unmatched rows never reduce the unmatched share and are reported separately (default awaiting the owner)', 'holdings on the other route (BOND, OTHER, ETF classes) are not counted as unmatched (E-19)'] },
  { ruleId: 'validate.irr-not-reconciled', what: 'The IRR file does not reconcile to the base file holdings in a scope (OD-4)', severity: 'High', source: 'architecture section 16 (High row); OD-4; E-124', wording: 'default awaiting the owner' },
  { ruleId: 'validate.lookthrough-partial', what: 'Look-through coverage of the equity or debt sleeve is below 100%', severity: 'Warning', source: 'architecture section 16 (Warning row); E-124', wording: 'default awaiting the owner' },
  { ruleId: 'validate.young-holding-xirr', what: 'A holding held under 12 months is quoted with an XIRR', severity: 'Warning', source: 'architecture section 16 (Warning row); E-124', wording: 'default awaiting the owner' },
  { ruleId: 'validate.weighted-return-coverage', what: 'A weighted 3Y or 5Y fund return, or a direct-equity CAGR, covers less than 100% of its base', severity: 'Warning', source: 'architecture section 16 (Warning row); D-023; E-124', wording: 'default awaiting the owner' },
];

const pct1 = (x: number): string => `${(Math.round(x * 10) / 10).toFixed(1)}%`;

/**
 * A percent printed rounded DOWN to enough decimals that it never reads as the limit it failed: 99.996 is "99.9%", not
 * "100.0%", and 5.001 is "5.001%", not "5.0%". Starts at one decimal and adds decimals (up to six) while the text still
 * equals the limit.
 */
export function pctBeside(x: number, limit: number): string {
  let text = '';
  for (let dp = 1; dp <= 6; dp += 1) {
    const f = 10 ** dp;
    text = (Math.floor(x * f + 1e-7) / f).toFixed(dp);
    if (Number(text) !== limit) break;
  }
  return `${text}%`;
}
export const included = (h: Holding): boolean => h.inclusion.status === 'included';

export function make(ruleId: string, severity: Severity, scope: ValidationScope, message: string, n: number, count?: number): ValidationResult {
  const r: ValidationResult = {
    id: `${ruleId}:${n}`, ruleId, scope, message, severity,
    blocksPublication: severity === 'Blocking',
    resolution: severity === 'High' ? 'analyst-decision' : 'none',
    status: 'open',
  };
  if (count !== undefined) r.count = count;
  return r;
}

export function outcome(ruleId: string, results: ValidationResult[], notes: string[] = []): CheckOutcome {
  const o: CheckOutcome = { ruleId, status: results.length === 0 ? 'passed' : 'failed', results };
  if (notes.length > 0) o.notes = notes;
  return o;
}
export const notRun = (ruleId: string, reason: string, notes: string[] = []): CheckOutcome => {
  const o: CheckOutcome = { ruleId, status: 'not-run', reason, results: [] };
  if (notes.length > 0) o.notes = notes;
  return o;
};
const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/**
 * Holdings whose class has no universe to match against (fixed deposits, bonds and the like: the 'other' route of
 * match/resolve-holdings.ts, class BOND, OTHER or ETF) get confidence 'unmatched' but nothing could have resolved them.
 * Capability E-19 says "Unmatched only if nothing resolved": they are left out of this check and counted in a note.
 */
const NO_UNIVERSE_CLASSES: readonly string[] = ['BOND', 'OTHER', 'ETF'];

/** Money is compared as whole rupees (1 Crore = 10^7): exact for any figure given to seven decimals of a Crore. */
const RUPEES_PER_CRORE = 1e7;
const rupees = (cr: number): bigint => BigInt(Math.round(cr * RUPEES_PER_CRORE));

/**
 * The unmatched share is compared in integers: unmatched * 100 > limit * total (strictly above). Both sums are whole
 * rupees, so 0.07 of 1.40 Crore is exactly 5.00% and passes, with no floating-point share involved in the decision.
 * Negative unmatched rows (default awaiting the owner, Q7): never reduce the unmatched sum; counted and reported in a note.
 */
export function checkUnmatched(input: CatalogueInput): CheckOutcome {
  const id = 'validate.unmatched-above-5pct';
  const inc = input.holdings.filter(included);
  if (inc.length === 0) return notRun(id, 'no included holding');
  if (inc.some((h) => h.instrument === null)) return notRun(id, 'matching has not run for every included holding');
  if (input.totals.cmv.kind !== 'value' || input.totals.cmv.v <= 0) return notRun(id, 'the total market value is missing or not positive');
  const totalR = rupees(input.totals.cmv.v);
  const unAll = inc.filter((h) => h.instrument !== null && h.instrument.resolution.confidence === 'unmatched');
  const noUniverse = unAll.filter((h) => h.instrument !== null && NO_UNIVERSE_CLASSES.includes(h.instrument.productClass));
  const un = unAll.filter((h) => !noUniverse.includes(h));
  if (un.some((h) => h.cmv.kind !== 'value')) return notRun(id, 'an unmatched holding has no market value');
  const val = (h: Holding): number => (h.cmv.kind === 'value' ? h.cmv.v : 0);
  const negative = un.filter((h) => val(h) < 0);
  const counted = un.filter((h) => val(h) >= 0);
  const notes: string[] = [];
  if (noUniverse.length > 0) {
    notes.push(`${noUniverse.length} ${plural(noUniverse.length, 'holding', 'holdings')} on a route with nothing to match against (fixed deposits, bonds and the like) ${plural(noUniverse.length, 'is', 'are')} not counted as unmatched.`);
  }
  if (negative.length > 0) {
    const sum = negative.reduce((acc, h) => acc + val(h), 0);
    notes.push(`${negative.length} unmatched ${plural(negative.length, 'holding has a negative market value', 'holdings have a negative market value')} (${sum.toFixed(2)} Cr in all); ${plural(negative.length, 'it does', 'they do')} not reduce the unmatched share.`);
  }
  const unR = counted.reduce((acc, h) => acc + rupees(val(h)), 0n);
  if (!(unR * 100n > BigInt(UNMATCHED_CMV_LIMIT_PCT) * totalR)) return outcome(id, [], notes);
  const share = (Number(unR) / Number(totalR)) * 100;
  return outcome(id, [make(id, 'High', { kind: 'holdings', holdingIds: counted.map((h) => h.id) },
    `${counted.length} ${plural(counted.length, 'holding with no instrument match is', 'holdings with no instrument match are')} ${pctBeside(share, UNMATCHED_CMV_LIMIT_PCT)} of the market value, above the ${UNMATCHED_CMV_LIMIT_PCT}% limit. Match them or acknowledge this result to export.`,
    1, counted.length)], notes);
}

export function checkIrrReconciled(input: CatalogueInput): CheckOutcome {
  const id = 'validate.irr-not-reconciled';
  if (input.returns === null) return notRun(id, 'no IRR file read');
  if (input.returns.scopes.length === 0) return notRun(id, 'the IRR results have no scope');
  // A scope with no fund flows is set reconciled by the engine without any comparison (returns/scope.ts): not checked.
  const checkable = input.returns.scopes.filter((s) => s.result.fund.flows > 0);
  const skipped = input.returns.scopes.length - checkable.length;
  const notes = skipped > 0 ? [`${skipped} ${plural(skipped, 'scope has', 'scopes have')} no fund flows and ${plural(skipped, 'was', 'were')} not checked.`] : [];
  if (checkable.length === 0) return notRun(id, 'no fund flows in any scope, so nothing was reconciled', notes);
  const results: ValidationResult[] = [];
  for (const s of checkable) {
    if (s.result.reconciliation.reconciled) continue;
    const why = s.result.reconciliation.reasons.length === 0 ? 'no reason given' : s.result.reconciliation.reasons.join(' ');
    results.push(make(id, 'High', { kind: 'file', sourceId: input.returns.sourceId },
      `The IRR flows do not reconcile to the base file for the scope ${s.key}, so its XIRR is not shown: ${why} Acknowledge this result to export.`,
      results.length + 1));
  }
  return outcome(id, results, notes);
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
        `Look-through covers ${pctBeside(share.v * 100, 100)} ${basis} of the ${sleeve} sleeve in the scope ${s.basis.key}; the rest has no company or issuer list.`,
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
  const unknown = withXirr.length - known.length;
  if (known.length === 0) return notRun(id, 'no holding with an XIRR has its holding days');
  const young = known.filter((h) => h.holdingDays.kind === 'value' && h.holdingDays.v < YOUNG_HOLDING_DAYS);
  // Rows that could not be read are never dropped: with none young the check cannot pass over them.
  const unknownText = `${unknown} ${plural(unknown, 'holding with an XIRR has', 'holdings with an XIRR have')} no holding days`;
  if (young.length === 0 && unknown > 0) return notRun(id, `${unknownText}, so their age could not be checked`);
  if (young.length === 0) return outcome(id, []);
  const more = unknown > 0 ? ` ${unknown} more ${plural(unknown, 'holding with an XIRR has', 'holdings with an XIRR have')} no holding days and could not be checked.` : '';
  return outcome(id, [make(id, 'Warning', { kind: 'holdings', holdingIds: young.map((h) => h.id) },
    `${young.length} holding${young.length === 1 ? ' is' : 's are'} held under 12 months (under ${YOUNG_HOLDING_DAYS} days) and ${young.length === 1 ? 'is' : 'are'} quoted with an XIRR, which can mislead.${more}`,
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
      `The ${w.tenor.toUpperCase()} ${what} for the scope ${w.scope} covers ${pctBeside(w.coverage.share * 100, 100)} of its base: ${w.coverage.excluded} of ${w.coverage.included + w.coverage.excluded} ${plural(w.coverage.excluded, 'items has', 'items have')} no figure for the period.`,
      results.length + 1, w.coverage.excluded));
  }
  if (checked === 0) return notRun(id, 'no applicable weighted return has a figure');
  return outcome(id, results);
}

export function runCatalogue1(input: CatalogueInput): CheckOutcome[] {
  return [checkUnmatched(input), checkIrrReconciled(input), checkLookthroughPartial(input), checkYoungHoldingXirr(input), checkWeightedReturnCoverage(input)];
}
