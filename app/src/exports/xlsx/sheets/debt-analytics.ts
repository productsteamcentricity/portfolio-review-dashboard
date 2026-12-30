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
// `issuerCoverage` (client readers part 2, A14, on main since 4 Dec 2026): the row "Issuer list coverage" prints its
// value-weighted figure with its own coverage, then one row per debt scheme (a scheme without a figure is a Note row with the
// engine's reason). A result without the field (an older engine) gives one Note row "not computed". Never 100% by assumption.
//
// Scope: the scope picked on the page (W-118b2, see equity-analytics.ts).

import type { SheetSpec } from '../spec.ts';
import type { DebtLookthrough, RatingBucketLine } from '../../../model/lookthrough.ts';
import type { LookthroughExport, LtLine } from './equity-analytics.ts';
import { SHEETS } from '../sheet-names.ts';
import { STATUS } from '../../../model/status.ts';
import { R_C16_NONE } from '../../../views/deck-picker-vm.ts';
import { contributorLines, coverageLines, exclusionLines, FAMILY_SCOPE_KEY, noneLine, scopeOf, ltSheet, scopeLine, seriesLines, uploadNoteLines, vmNotes } from './equity-analytics.ts';
import { contributorItems } from '../../upload-marks.ts';

const sentence = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);
import { notAnIssuer } from '../../../engine/lookthrough/issuer-lines.ts';
import { debtVM, LT_CONTRIBUTORS_SHARE_OF, LT_DEBT_NO_DATE, LT_DEBT_YTM_MEANING, LT_NOTES } from '../../../views/lookthrough.ts';

/** KI-039: the Note of the issuer list coverage row for a result that carries no `issuerCoverage` (an older engine). */
export const ISSUER_COVERAGE_NOT_COMPUTED = 'Top-30 issuer coverage not computed: the source lists at most 30 issuers of a scheme.';

/** W-55b (V-53 F2): said beside the yield and the duration when the workbook input carries no MF Monitor date. */
export const MF_DATE_NOT_PASSED = 'The MF Monitor\'s own date for the yield and the duration is not passed to this workbook (the screen states it).';

/** A result as an older engine built it, without `issuerCoverage` (main carries it since client readers part 2). */
type MaybeIssuerCoverage = Omit<DebtLookthrough, 'issuerCoverage'> & Partial<Pick<DebtLookthrough, 'issuerCoverage'>>;

const DEBT = 'debt looked through';
const CREDIT = 'credit exposure (the three buckets)';

export function debtAnalyticsSheet(lt: LookthroughExport, label: (id: string) => string, scopeKey: string = FAMILY_SCOPE_KEY): SheetSpec {
  const got = scopeOf(lt, scopeKey, 'Debt look-through'); // W-118b2: the scope picked on the page
  if ('note' in got) return ltSheet(SHEETS.debtAnalytics, [got.note]);
  const scope = got.scope;
  const d = scope.debt;
  const vm = debtVM(scope, { unit: 'crore', holdingLabel: label, ...(lt.mfAsOn ? { mfAsOn: lt.mfAsOn } : {}) });
  /* W-55b (V-53 F2): the screen's own date sentence (views/lookthrough.ts debtAsOn) when the date is passed */
  const dateNote = lt.mfAsOn ? sentence(vm.asOn) : MF_DATE_NOT_PASSED;
  const mfDay = lt.mfAsOn ? { asOn: lt.mfAsOn } : {};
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
  const ic = (d as MaybeIssuerCoverage).issuerCoverage;
  /* KI-039 (W-55b): the engine's figure as it is: the value-weighted share of the schemes' debt their issuer lists cover, its
     own coverage (the share of the debt whose schemes have a figure) beside it, then each scheme; a scheme without a figure
     is a Note row with the engine's reason (blank, never 100, never 0) */
  const icCov = ic && ic.pct.kind === 'value' ? ic.pct.coverage : undefined;
  const issuerLines: LtLine[] = ic ? [
    {
      block: 'Issuer list coverage', name: 'Issuer list coverage', pct: ic.pct,
      shareOf: 'the debt of the schemes with a figure, weighted by debt exposure', ...(icCov !== undefined ? { value: icCov, unit: 'ratio (0 to 1): debt with a figure' } : {}),
      notes: [
        'The share of each scheme\'s debt that its issuer list covers (the source lists at most 30 issuers of a scheme), over the total its record states (its rating mix).',
        ...(icCov !== undefined ? ['Partial: the schemes with a figure carry the share of the debt in Value; the schemes without one are listed below.'] : []),
      ],
    },
    ...ic.schemes.map((s): LtLine => ({
      block: 'Issuer list coverage, by scheme', name: label(s.holdingId), ...(s.pct.kind === 'missing' ? { kind: 'Note' } : {}),
      pct: s.pct, shareOf: 'the scheme\'s debt as its record states it (its rating mix)',
    })),
  ] : [{ block: 'Issuer list coverage', name: 'Issuer list coverage', kind: 'Note', status: [STATUS.NOT_AVAILABLE], notes: [ISSUER_COVERAGE_NOT_COMPUTED] }];

  const lines: LtLine[] = [
    { block: 'Exposure', name: 'Debt exposure', cr: d.exposure, notes: [...vmNotes(vm.exposure, vm.notes), ...(vm.arbitrage?.note ? [vm.arbitrage.note] : [])] }, // CR-0076
    ...(vm.arbitrage?.asHeld ? [{ block: 'Exposure', name: 'Arbitrage funds counted as held', kind: 'Note', notes: [vm.arbitrage.asHeld] }] : []),
    ...uploadNoteLines('Exposure', 'sheet', contributorItems(d.contributors, label)), // W-74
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
    ...seriesLines('Issuer', d.issuers, vm.issuersOf, folded(d.issuers)),
    ...(vm.directBonds ? [{ block: 'Issuer', name: 'Bonds held directly', kind: 'Note', cr: d.issuerBase.directBonds.cr, notes: [vm.directBonds] }] : []),
    ...d.notIssuers.lines.filter((l) => l.kind === 'component').map((l): LtLine => ({ block: 'Not an issuer', name: l.label, kind: 'component', cr: l.cr, pct: l.pct, shareOf: vm.issuersOf, notes: [`${notAnIssuer(l.label)?.what ?? ''}: not read against the single-issuer limit.`.replace(/^./, (c) => c.toUpperCase())] })),
    ...issuerLines,
    { block: 'Yield', name: vm.ytm.label, value: d.ytm.value, unit: 'percent', ...mfDay, status: partial(d.ytm), notes: [LT_DEBT_YTM_MEANING, ...avgNotes(vm.ytm), dateNote] },
    { block: 'Yield', name: 'Yield to maturity: debt exposure it rests on', cr: d.ytm.base },
    { block: 'Yield', name: vm.modifiedDuration.label, value: d.modifiedDuration.value, unit: 'years', ...mfDay, status: partial(d.modifiedDuration), notes: [...avgNotes(vm.modifiedDuration), dateNote] },
    { block: 'Yield', name: 'Modified duration: debt exposure it rests on', cr: d.modifiedDuration.base },
    /* the debt analytics' own standing; with the MF Monitor's date the screen's sentence says both */
    { block: 'Yield', name: 'Note', kind: 'Note', notes: [lt.mfAsOn ? dateNote : `${LT_DEBT_NO_DATE}.`] },
    ...coverageLines(d.coverage),
    ...contributorLines(d.contributors, label, LT_CONTRIBUTORS_SHARE_OF.debt), // W-74: the mark of an uploaded statement in Note
    ...exclusionLines(d.exclusions, label),
  ];
  return ltSheet(SHEETS.debtAnalytics, [scopeLine(scope), ...noneLine(scope, R_C16_NONE, d.exposure, d.ratings.shown.length + d.issuers.shown.length), ...lines]); // W-118b2: amendment 10
}
