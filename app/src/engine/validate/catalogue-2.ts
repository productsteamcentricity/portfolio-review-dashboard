// The validation catalogue, part 2: outlier checks (architecture section 16, "Outlier checks", lines 724 to 726; the
// Warning row, line 711, "an outlier flag"; AC-19 in docs/new-build/08-regression-test-plan.md line 73). Each check
// reads values handed to it, changes nothing and hides nothing; a check whose input is absent is 'not-run' with its
// reason. No message wording is given by any document: every message is a default awaiting the owner, states only
// figures the check computed, and gives no advice.
//
// REGISTERED (the documents give the threshold, six sigma and 30 points; the scale 1.4826 is a default): the robust-z
// outlier checks.
//   architecture line 724-726: "robust z-scores (median and MAD) per category for monthly reference changes and per
//   holding for values; flag at six sigma where at least 30 comparable points exist; flagged values keep their source
//   and need review; unusual is not an error."
//   measured: for each category, z = (x - median) / (scale * MAD) over the category's comparable points.
//   threshold: flag when |z| is at or above 6 ("flag at six sigma"); a category with fewer than 30 comparable points is
//   not checked ("where at least 30 comparable points exist": exactly 30 is checked). Both figures from line 725.
//   severity: Warning (line 711).
//   NOT given by the documents, so defaults awaiting the owner: the MAD scale (1.4826, the usual constant that makes MAD
//   an estimate of a standard deviation; the documents say "six sigma" without it), which "values" are measured per
//   holding, and what the "category" is. The checks therefore take their groups of points as input: the caller decides
//   the value and the category; without groups they are not-run.
//
// NOT REGISTERED (the documents name the case but give no threshold): checkExtremeXirr and checkTinyHoldings, from AC-19
// line 73 ("1,000% XIRR, tiny holdings ... outliers flagged with source kept"). AC-19 lists them as test data, not as
// rules; each takes its threshold as a required parameter and is absent from CATALOGUE_2 and runCatalogue2.

import type { ValidationResult } from '../../model/validation.ts';
import type { SourceFileId } from '../../model/ids.ts';
import { make, notRun, outcome, included, type CatalogueEntry, type CheckOutcome } from './catalogue-1.ts';
import type { CatalogueInput } from './catalogue-1.ts';

/** Architecture line 725: "flag at six sigma". */
export const OUTLIER_SIGMA = 6;
/** Architecture line 725: "at least 30 comparable points". */
export const OUTLIER_MIN_POINTS = 30;
/** Default awaiting the owner: the constant that turns MAD into a standard-deviation estimate (not in the documents). */
export const MAD_SCALE_DEFAULT = 1.4826;

export type OutlierPoint = {
  /** What the point is (a holding id or a reference series key). */
  id: string;
  value: number;
  /** Where the value came from, kept on every flag ("flagged values keep their source"). */
  source: string;
};
export type OutlierGroup = { category: string; points: readonly OutlierPoint[] };
export type OutlierParams = { sigma: number; minPoints: number; madScale: number };
export const OUTLIER_DEFAULTS: OutlierParams = { sigma: OUTLIER_SIGMA, minPoints: OUTLIER_MIN_POINTS, madScale: MAD_SCALE_DEFAULT };

export type OutlierFlag = { category: string; id: string; value: number; median: number; z: number; source: string };
export type OutlierOutcome = CheckOutcome & { flags: OutlierFlag[] };

export type OutlierInput = {
  /** Monthly reference changes, one group per category (the caller chooses the series and the category). */
  referenceChanges: readonly OutlierGroup[] | null;
  /** One value per holding, one group per category (the caller chooses the value and the category). */
  holdingValues: readonly OutlierGroup[] | null;
  sourceId: SourceFileId;
};

function median(sorted: readonly number[]): number {
  const n = sorted.length;
  const mid = n >> 1;
  return n % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}
const asc = (a: number, b: number): number => a - b;
const round3 = (x: number): string => String(Math.round(x * 1000) / 1000);

function robustCheck(id: string, groups: readonly OutlierGroup[] | null, params: OutlierParams, scopeOf: (flags: OutlierFlag[]) => ValidationResult['scope'], noun: string): OutlierOutcome {
  const none = (reason: string, notes: string[] = []): OutlierOutcome => ({ ...notRun(id, reason, notes), flags: [] });
  if (groups === null || groups.length === 0) return none('no points were supplied');
  const results: ValidationResult[] = [];
  const flags: OutlierFlag[] = [];
  const notes: string[] = [];
  let checked = 0;
  for (const g of groups) {
    const pts = g.points.filter((p) => Number.isFinite(p.value));
    const dropped = g.points.length - pts.length;
    if (dropped > 0) notes.push(`${g.category}: ${dropped} ${dropped === 1 ? 'point is' : 'points are'} not a finite number and ${dropped === 1 ? 'was' : 'were'} left out.`);
    if (pts.length < params.minPoints) {
      notes.push(`${g.category}: ${pts.length} comparable ${pts.length === 1 ? 'point' : 'points'}, fewer than ${params.minPoints}, so it was not checked.`);
      continue;
    }
    const med = median(pts.map((p) => p.value).sort(asc));
    const mad = median(pts.map((p) => Math.abs(p.value - med)).sort(asc));
    if (!(mad > 0)) {
      notes.push(`${g.category}: the median absolute deviation is zero, so it was not checked.`);
      continue;
    }
    checked += 1;
    // |x - median| >= sigma * scale * MAD, the comparison of "at six sigma" without dividing.
    const flagged = pts.filter((p) => Math.abs(p.value - med) >= params.sigma * params.madScale * mad);
    if (flagged.length === 0) continue;
    const gf = flagged.map((p) => ({ category: g.category, id: p.id, value: p.value, median: med, z: (p.value - med) / (params.madScale * mad), source: p.source }));
    flags.push(...gf);
    const worst = gf.reduce((a, b) => (Math.abs(b.z) > Math.abs(a.z) ? b : a));
    results.push(make(id, 'Warning', scopeOf(gf),
      `${flagged.length} of ${pts.length} ${noun} in ${g.category} ${flagged.length === 1 ? 'is' : 'are'} ${params.sigma} or more robust standard deviations from the median ${round3(med)}; the furthest is ${round3(worst.value)} (z = ${round3(worst.z)}). Unusual values are not errors.`,
      results.length + 1, flagged.length));
  }
  if (checked === 0) return none('no category has enough comparable points with a nonzero spread', notes);
  return { ...outcome(id, results, notes), flags };
}

export function checkReferenceChangeOutliers(input: OutlierInput, params: OutlierParams = OUTLIER_DEFAULTS): OutlierOutcome {
  return robustCheck('validate.outlier-reference-change', input.referenceChanges, params, () => ({ kind: 'file', sourceId: input.sourceId }), 'monthly changes');
}

export function checkHoldingValueOutliers(input: OutlierInput, params: OutlierParams = OUTLIER_DEFAULTS): OutlierOutcome {
  return robustCheck('validate.outlier-holding-value', input.holdingValues, params,
    (flags) => ({ kind: 'holdings', holdingIds: flags.map((f) => f.id) as Extract<ValidationResult['scope'], { kind: 'holdings' }>['holdingIds'] }), 'holding values');
}

/**
 * AC-19 line 73 names a "1,000% XIRR" as extreme test data; no document gives the limit, so it is a required parameter:
 * flags included holdings whose XIRR (percent number) is above `limitPct` in size. Not registered in the catalogue.
 */
export function checkExtremeXirr(input: Pick<CatalogueInput, 'holdings'>, limitPct: number): CheckOutcome {
  const id = 'validate.extreme-xirr';
  if (typeof limitPct !== 'number' || !Number.isFinite(limitPct)) return notRun(id, 'the XIRR limit is not a finite number');
  const withX = input.holdings.filter((h) => included(h) && h.xirr.kind === 'value' && Number.isFinite(h.xirr.v));
  if (withX.length === 0) return notRun(id, 'no included holding has an XIRR');
  const hit = withX.filter((h) => h.xirr.kind === 'value' && Math.abs(h.xirr.v) > limitPct);
  if (hit.length === 0) return outcome(id, []);
  return outcome(id, [make(id, 'Warning', { kind: 'holdings', holdingIds: hit.map((h) => h.id) },
    `${hit.length} ${hit.length === 1 ? 'holding has' : 'holdings have'} an XIRR above ${limitPct}% in size.`, 1, hit.length)]);
}

/**
 * AC-19 line 73 names "tiny holdings" as test data; no document gives the size, so the share is a required parameter:
 * flags included holdings whose market value is below `minSharePct` percent of the total market value. Not registered.
 */
export function checkTinyHoldings(input: Pick<CatalogueInput, 'holdings' | 'totals'>, minSharePct: number): CheckOutcome {
  const id = 'validate.tiny-holdings';
  if (typeof minSharePct !== 'number' || !Number.isFinite(minSharePct)) return notRun(id, 'the minimum share is not a finite number');
  if (input.totals.cmv.kind !== 'value' || !(input.totals.cmv.v > 0)) return notRun(id, 'the total market value is missing or not positive');
  const total = input.totals.cmv.v;
  const withV = input.holdings.filter((h) => included(h) && h.cmv.kind === 'value');
  if (withV.length === 0) return notRun(id, 'no included holding has a market value');
  // cmv * 100 < minSharePct * total: no division, so the boundary is not moved by a rounded share.
  const tiny = withV.filter((h) => h.cmv.kind === 'value' && h.cmv.v * 100 < minSharePct * total);
  if (tiny.length === 0) return outcome(id, []);
  return outcome(id, [make(id, 'Warning', { kind: 'holdings', holdingIds: tiny.map((h) => h.id) },
    `${tiny.length} ${tiny.length === 1 ? 'holding is' : 'holdings are'} each below ${minSharePct}% of the total market value.`, 1, tiny.length)]);
}

export const CATALOGUE_2: readonly CatalogueEntry[] = [
  { ruleId: 'validate.outlier-reference-change', what: 'A monthly reference change is six or more robust standard deviations from its category median (at least 30 points)', severity: 'Warning', source: 'architecture section 16 lines 724-726, 711', wording: 'default awaiting the owner',
    defaults: ['MAD scale 1.4826', 'which monthly changes and which categories are supplied by the caller'] },
  { ruleId: 'validate.outlier-holding-value', what: 'A holding value is six or more robust standard deviations from its category median (at least 30 points)', severity: 'Warning', source: 'architecture section 16 lines 724-726, 711', wording: 'default awaiting the owner',
    defaults: ['MAD scale 1.4826', 'which holding value and which category are supplied by the caller'] },
];

/** Checks built but left out of the catalogue because a documented threshold is missing. */
export const UNREGISTERED_CHECKS: ReadonlyArray<{ ruleId: string; parameter: string; source: string }> = [
  { ruleId: 'validate.extreme-xirr', parameter: 'limitPct', source: 'AC-19 (08-regression-test-plan.md line 73): "1,000% XIRR", no limit given' },
  { ruleId: 'validate.tiny-holdings', parameter: 'minSharePct', source: 'AC-19 (08-regression-test-plan.md line 73): "tiny holdings", no size given' },
];

export function runCatalogue2(input: OutlierInput, params: OutlierParams = OUTLIER_DEFAULTS): OutlierOutcome[] {
  return [checkReferenceChangeOutliers(input, params), checkHoldingValueOutliers(input, params)];
}
