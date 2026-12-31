// CR-0069 (W-297; U-72): what section 7, the workbook and a slide show of the accepted capital gains report, from the page's
// state: the year picked, the gains realised in it with their tax (views/realised-vm.ts) and the check of its sales
// (views/sales-check-vm.ts), at the review's one scope. Null without an accepted report, without a date to measure to, and
// for an adviser's scope, where section 7 draws no tax. The last result is kept while nothing it reads changes. No DOM.

import type { AuditEntry } from '../model/audit.ts';
import type { SourceFile } from '../model/source.ts';
import type { Review } from '../model/review.ts';
import type { DayNumber } from '../model/value.ts';
import type { IrrFileImport } from '../model/transactions.ts';
import type { CgImport } from '../ingest/capital-gains.ts';
import { reportSales } from '../engine/tax/sales-check.ts';
import { cgYearOf, type CgYear } from '../views/cg-year.ts';
import { buildRealisedVM, type RealisedVM } from '../views/realised-vm.ts';
import { buildSalesCheckVM, missedSales, salesFigures, type SalesCheckVM } from '../views/sales-check-vm.ts';
import { taxAsOnOf, taxOfReport, type AifTable } from '../views/tax-vm.ts';
import { LEFT_OUT_ADVISER, type TaxTransactionsInput } from '../exports/xlsx/sheets/tax-transactions.ts';
import { acceptedCg } from './cg-state.ts';
import type { AppState } from './store.ts';

export type CapitalGainsViews = { realised: RealisedVM; check: SalesCheckVM };

type Input = { cg: CgImport; irr: IrrFileImport | null; review: Review; year: CgYear; asOnDay: DayNumber; scopeKey: string };
function inputOf(s: AppState, own: boolean): Input | null {
  const cg = acceptedCg(s)?.cg ?? null;
  if (!cg || !s.review || s.scopeKey.startsWith('advisor:')) return null;
  const irr = s.irr.stage === 'review' && s.irr.error === null ? s.irr.loaded?.irr ?? null : null;
  const asOn = taxAsOnOf(s.review, s.upload.loaded?.base.latestValuationDate?.day ?? null, irr && irr.asOn.kind === 'value' ? irr.asOn.v : null);
  if (!asOn) return null;
  const year = cgYearOf(reportSales(cg), asOn.day, own ? null : s.cg.year);
  return { cg, irr, review: s.review, year, asOnDay: asOn.day, scopeKey: s.scopeKey };
}

/** `harvest`: true where a harvest stands under the block; the workbook's sheet and a slide have none to speak of (F17). */
function realisedOf(s: AppState, x: Input, aif: AifTable | null, harvest: boolean): RealisedVM {
  const { statement } = taxOfReport(x.review, x.cg, x.irr, x.asOnDay, s.tax, undefined, aif);
  return buildRealisedVM({ ...x, statement, choice: s.tax, harvest, missed: missedSales(x) });
}

let memo: { key: readonly unknown[]; out: CapitalGainsViews | null } | null = null;
/** The two blocks of section 7 for the year the analyst sees. `aif`: the AIF table of an uploaded performance file
 * (store.ts aifUploadedOf), as section 7's other tables take it. */
export function capitalGainsOf(s: AppState, aif: AifTable | null): CapitalGainsViews | null {
  const key = [s.cg, s.irr, s.review, s.upload.loaded, s.tax, s.scopeKey, aif];
  if (memo && memo.key.every((k, i) => k === key[i])) return memo.out;
  const x = inputOf(s, false);
  const out = x === null ? null : { realised: realisedOf(s, x, aif, x.irr !== null), check: buildSalesCheckVM(x) };
  memo = { key, out };
  return out;
}

/** The gains already realised in the review's own year, for a slide: null as above, and when the report holds no sale in it
 * (another year's gains and exemption are never shown as this year's). */
export function realisedOfReviewYear(s: AppState, aif: AifTable | null): RealisedVM | null {
  const x = inputOf(s, true);
  return x === null || !x.year.own ? null : realisedOf(s, x, aif, false);
}

/** The workbook's sheet: the two blocks of the year shown, and the sales behind them as numbers; at an adviser's scope why it is
 * left out; null without an accepted report. */
export function taxTransactionsOf(s: AppState, aif: AifTable | null): TaxTransactionsInput | null {
  if (acceptedCg(s) === null) return null;
  if (s.scopeKey.startsWith('advisor:')) return { leftOut: LEFT_OUT_ADVISER };
  const x = inputOf(s, false);
  const views = capitalGainsOf(s, aif);
  return x === null || views === null ? null : { ...views, realised: realisedOf(s, x, aif, false), sales: salesFigures(x) };
}
/** The accepted report's source record and the reader's entries (the read, and each answer about repeated rows), for the
 * workbook's Source Register, Read Me and Audit Log. */
export function reportRecordOf(s: AppState): { sources: SourceFile[]; audit: readonly AuditEntry[] } {
  const f = acceptedCg(s);
  return f === null ? { sources: [], audit: [] } : { sources: [{ ...f.source, stage: 'review' }], audit: f.cg.audit };
}
