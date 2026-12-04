// Debt Analytics (architecture §14 sheet 8; parity row E-82, KI-085, N-1; plan M4c, A32): the debt look-through of the
// FAMILY scope as one table, in the columns of Equity Analytics (equity-analytics.ts, whose row writer it shares).
//
// Every number is the engine's field (model/lookthrough.ts DebtLookthrough), as it is: no sum, share, rounding or re-basing.
// Blocks: the exposure and the credit exposure; the three credit buckets and the two lines beside them (with the unmapped
// labels and the debt the source gives no rating for), as shares of the debt exposure; the buckets again as shares of the
// credit exposure (a second basis, so its own block); the in-default line; the seven rating groups, every rating label,
// the sectors and the issuers: ALL the engine's lines in its order. The lines the screen folds under 2% are kept as their
// own rows (deck design system §2.4: the sheet keeps the full detail) and their Note says so with the fold default. Then
// yield to maturity and modified duration, each with its basis and coverage (the screen's sentences, debtVM), the coverage,
// the holdings included and each excluded holding as a Note row with its reason code.
//
// KI-039 (top-30 issuers): the share of each scheme's debt that the source's issuer list covers is the engine's
// `issuerCoverage` (client readers part 2, A14), not on this base: the row "Issuer list coverage" reads it when the result
// carries it, else is a Note row saying it is not computed. Never 100% by assumption.
//
// Scope: the family only (DEFAULT AWAITING THE OWNER, see equity-analytics.ts).

import type { SheetSpec } from '../spec.ts';
import type { Value } from '../../../model/value.ts';
import type { DebtLookthrough, RatingBucketLine } from '../../../model/lookthrough.ts';
import type { LookthroughExport, LtLine } from './equity-analytics.ts';
import { SHEETS } from '../sheet-names.ts';
import { STATUS } from '../../../model/status.ts';
import { coverageLines, exclusionLines, familyScopeOf, ltSheet, seriesLines, vmNotes } from './equity-analytics.ts';
import { debtVM, LT_CONTRIBUTORS_SHARE_OF, LT_DEBT_NO_DATE, LT_DEBT_YTM_MEANING, LT_NOTES } from '../../../views/lookthrough.ts';

/** KI-039: the Note of the issuer list coverage row while the engine does not compute it. */
export const ISSUER_COVERAGE_NOT_COMPUTED = 'Top-30 issuer coverage not computed (KI-039): the source lists at most 30 issuers of a scheme.';

/** The engine's KI-039 figure, when the result carries it (client readers part 2; optional until then). */
type WithIssuerCoverage = DebtLookthrough & { issuerCoverage?: { pct: Value<number> } };

const DEBT = 'debt looked through';
const CREDIT = 'credit exposure (the three buckets)';

export function debtAnalyticsSheet(lt: LookthroughExport, label: (id: string) => string): SheetSpec {
  const got = familyScopeOf(lt, 'Debt look-through');
  if ('note' in got) return ltSheet(SHEETS.debtAnalytics, [got.note]);
  const scope = got.scope;
  const d = scope.debt as WithIssuerCoverage;
  const vm = debtVM(scope, { unit: 'crore', holdingLabel: label });
  const bk = d.buckets;
  const bucketNotes = (id: string): string[] => vmNotes(vm.buckets.rows.find((r) => r.key === `lt.debt.buckets.${id}`)?.pct, vm.notes);
  const bucket = (l: RatingBucketLine): LtLine => ({
    block: 'Credit bucket', name: l.label, kind: 'component', cr: l.cr, pct: l.pct, shareOf: DEBT,
    notes: [...bucketNotes(l.id), ...(l.ratings.length ? [`Ratings in it: ${l.ratings.join(', ')}.`] : [])],
  });
  /* a line the screen folds under 2% is kept here as its own row, and says so */
  const folded = (s: DebtLookthrough['issuers']) => (key: string): { notes: string[] } => {
    const into = s.shown.find((l) => l.kind === 'folded');
    return s.folded?.keys.includes(key) && into ? { notes: [`On the screen this line is inside the row "${into.label}"; the sheet keeps it as its own row.`, LT_NOTES.q47] } : { notes: [] };
  };
  const partial = (x: DebtLookthrough['ytm']): string[] => (x.outside.lookedThrough.kind === 'value' && x.outside.lookedThrough.v < 1 ? [STATUS.PARTIAL] : []);
  const avgNotes = (a: typeof vm.ytm): string[] => [a.basis, ...vmNotes(a.figure, vm.notes)];
  const ic = d.issuerCoverage;

  const lines: LtLine[] = [
    { block: 'Exposure', name: 'Debt exposure', cr: d.exposure, notes: vmNotes(vm.exposure, vm.notes) },
    { block: 'Exposure', name: 'Credit exposure (the three buckets)', cr: bk.creditExposure },
    ...bk.buckets.map(bucket),
    ...bk.beside.map(bucket),
    ...(bk.unmapped ? [{ block: 'Credit bucket', name: 'Rating label not in the map', kind: 'component', cr: bk.unmapped.cr, pct: bk.unmapped.pct, shareOf: DEBT, notes: [`Labels: ${bk.unmapped.ratings.join(', ')}.`, ...bucketNotes('unmapped')] }] : []),
    ...(bk.notRated ? [{ block: 'Credit bucket', name: 'No rating line in the source', kind: 'not-itemised', cr: bk.notRated.cr, pct: bk.notRated.pct, shareOf: DEBT, notes: bucketNotes('not-rated') }] : []),
    ...bk.buckets.map((l): LtLine => ({ block: 'Credit bucket, of credit', name: l.label, kind: 'component', cr: l.cr, pct: l.pctOfCredit, shareOf: CREDIT, notes: bucketNotes(l.id) })),
    { block: 'In default', name: vm.inDefault.label, cr: bk.inDefault.cr, pct: bk.inDefault.pct, shareOf: DEBT },
    ...seriesLines('Rating group', d.ratingGroups, DEBT),
    ...seriesLines('Rating', d.ratings, DEBT, folded(d.ratings)),
    ...seriesLines('Sector', d.sectors, DEBT, folded(d.sectors)),
    ...seriesLines('Issuer', d.issuers, DEBT, folded(d.issuers)),
    ic
      ? { block: 'Issuer list coverage', name: 'Issuer list coverage', pct: ic.pct, shareOf: 'the debt of the schemes with the figure' }
      : { block: 'Issuer list coverage', name: 'Issuer list coverage', kind: 'Note', status: [STATUS.NOT_AVAILABLE], notes: [ISSUER_COVERAGE_NOT_COMPUTED] },
    { block: 'Yield', name: 'Yield to maturity', value: d.ytm.value, unit: 'percent', status: partial(d.ytm), notes: [LT_DEBT_YTM_MEANING, ...avgNotes(vm.ytm)] },
    { block: 'Yield', name: 'Yield to maturity: market value it rests on', cr: d.ytm.base },
    { block: 'Yield', name: 'Modified duration', value: d.modifiedDuration.value, unit: 'years', status: partial(d.modifiedDuration), notes: avgNotes(vm.modifiedDuration) },
    { block: 'Yield', name: 'Modified duration: market value it rests on', cr: d.modifiedDuration.base },
    /* the MF Monitor's own date is not in the workbook input, so only the debt analytics' standing is said */
    { block: 'Yield', name: 'Note', kind: 'Note', notes: [`${LT_DEBT_NO_DATE}.`] },
    ...coverageLines(d.coverage),
    ...d.contributors.map((c): LtLine => ({ block: 'Holding included', name: label(c.holdingId), cr: c.cr, pct: c.pct, shareOf: LT_CONTRIBUTORS_SHARE_OF.debt, asOn: c.asOn })),
    ...exclusionLines(d.exclusions, label),
  ];
  return ltSheet(SHEETS.debtAnalytics, lines);
}
