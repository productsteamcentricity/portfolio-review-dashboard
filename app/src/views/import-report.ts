// The import report of section 1 (the Validate and Preview stages of architecture §13.1): what the base-file reader
// read, from where, and what it left out and why (KI-074, OD-8, U-03, U-60). Selection and labelling only.

import type { SourceFile, SkipReason } from '../model/source.ts';
import type { XirrUnitChoice, XirrUnitQuestion } from '../model/validation.ts';
import type { BaseFileImport } from '../ingest/base-file.ts';
import type { Holding } from '../model/holding.ts';
import type { MoneyUnit } from '../engine/units.ts';
import { STATUS } from '../model/status.ts';
import { STATUS_PHRASE, plainText, plural } from './format.ts';
import { buildMatchingSection, type MatchingVM } from './matching.ts';
import type { MatchReport } from '../engine/match/resolve-holdings.ts';
import type { ConfirmedNames } from '../engine/match/near-names.ts';


export type ImportCount = { id: string; label: string; value: number };
export type SkippedGroup = { reason: SkipReason; label: string; count: number; rows: number[]; withAmount: number };
export type ExcludedHolding = { name: string; rows: number[]; reason: string };
export type QuestionVM = {
  id: string;
  field: 'xirr' | 'bmXirr';
  column: string;
  prompt: string;
  evidence: string;
  options: Array<{ choice: XirrUnitChoice; label: string }>;
};

export type ImportReportVM = {
  fileName: string;
  bytes: number;
  sha256: string;
  /** One sentence: what was read from where. */
  summary: string;
  sheet: { name: string; headerRow: number } | null;
  sheetsTried: Array<{ sheet: string; outcome: string; headerRow: number | null }>;
  moneyUnit: string;
  columns: Array<{ header: string; field: string }>;
  counts: ImportCount[];
  skipped: SkippedGroup[];
  excluded: ExcludedHolding[];
  questions: QuestionVM[];
  /** What each holding was matched to (E-19). */
  matching: MatchingVM;
};

const UNIT_TEXT: Readonly<Record<MoneyUnit, string>> = {
  crore: 'Crore (columns marked Cr.)',
  lakh: 'Lakh (columns marked Lakh)',
  rupee: 'rupees (columns without a unit)',
};

const OUTCOME_TEXT: Readonly<Record<string, string>> = {
  used: 'read',
  'no-header': 'no header row found',
  'no-rows': 'header found, no rows below it',
  'not-needed': 'not needed',
};

export const SKIP_LABEL: Readonly<Record<SkipReason, string>> = {
  'blank-row': 'Blank rows',
  'repeated-header': 'Repeated header rows',
  'total-row': 'Total rows',
  'no-instrument-name': 'Rows without an Instrument Name',
};
const SKIP_ORDER: readonly SkipReason[] = ['no-instrument-name', 'total-row', 'repeated-header', 'blank-row'];

const CHOICE_LABEL: Readonly<Record<XirrUnitChoice, string>> = {
  percent: 'Percent numbers (8.79 means 8.79%)',
  fraction: 'Fractions (0.0879 means 8.79%)',
};

/**
 * Why a holding is excluded, as the import report words it (OD-8; KI-147): "market value not a number" with the
 * status "invalid source data" when its market value is text that is not an amount, else "no market value". The
 * workbook's Exclusion Reason says the same (exports/xlsx/overview-workbook.ts), so the outputs give one reason.
 */
export function exclusionReason(h: Holding): { phrase: string; status: string | null } {
  return h.cmv.kind === 'missing' && h.cmv.status === STATUS.INVALID_SOURCE
    ? { phrase: 'market value not a number', status: STATUS_PHRASE[STATUS.INVALID_SOURCE] }
    : { phrase: 'no market value', status: null };
}

/** The import report's text of the reason ("market value not a number (invalid source data)"). */
export function exclusionReasonText(h: Holding): string {
  const r = exclusionReason(h);
  return r.status === null ? r.phrase : `${r.phrase} (${r.status})`;
}

/**
 * Only an XIRR-unit question is rendered here: the base file's questions are typed `XirrUnitQuestion[]`, so a question
 * of another kind (a capital-gains repeats question) cannot reach this function. Narrowed by type, no run-time test.
 */
function question(q: XirrUnitQuestion): QuestionVM {
  return {
    id: q.id,
    field: q.field,
    column: plainText(q.column),
    prompt: plainText(q.prompt),
    evidence: `${plural(q.evidence.values, 'unformatted number', 'unformatted numbers')}, the largest ${q.evidence.maxAbs} in size.`,
    options: q.options.map((choice) => ({ choice, label: CHOICE_LABEL[choice] })),
  };
}

/** The import report of one base file. `names` (CR-0075): the fund names the analyst confirmed. */
export function buildImportReport(source: SourceFile, base: BaseFileImport, match: MatchReport | null = null, names: ConfirmedNames = {}): ImportReportVM {
  const c = base.counts;
  const sheet = base.sheet;
  const summary = sheet
    ? `Read ${plural(c.holdings, 'holding', 'holdings')} from sheet "${plainText(sheet.name)}" (header in row ${sheet.headerRow}):`
      + ` ${c.included} included, ${c.excluded} excluded.`
    : 'No sheet of this file has a header row with Client and Instrument columns, so no holding was read.';

  const skipped: SkippedGroup[] = [];
  for (const reason of SKIP_ORDER) {
    const rows = base.skipped.filter((s) => s.reason === reason);
    if (rows.length === 0) continue;
    skipped.push({
      reason,
      label: SKIP_LABEL[reason],
      count: rows.length,
      rows: rows.map((r) => r.at.row),
      withAmount: rows.filter((r) => r.hasMoney).length,
    });
  }

  const excluded: ExcludedHolding[] = base.holdings
    .filter((h) => h.inclusion.status === 'excluded')
    .map((h) => ({
      name: plainText(h.instrumentName),
      rows: h.rows.map((r) => r.row),
      reason: exclusionReasonText(h),
    }));

  // NB-05: the Account Name column, when the file has one: how many different names were read. Kept and shown only.
  const accountCounts: ImportCount[] = base.columns.some((col) => col.field === 'accountName')
    ? [{ id: 'account-names', label: 'Different account names read (listed in the workbook; no figure uses them)', value: new Set(base.holdings.flatMap((h) => h.accountNames ?? [])).size }]
    : [];

  return {
    fileName: plainText(source.fileName),
    bytes: source.bytes,
    sha256: source.id,
    summary,
    sheet: sheet ? { name: plainText(sheet.name), headerRow: sheet.headerRow } : null,
    sheetsTried: base.sheets.map((s) => ({ sheet: plainText(s.sheet), outcome: OUTCOME_TEXT[s.outcome] ?? s.outcome, headerRow: s.headerRow })),
    moneyUnit: base.moneyUnit ? UNIT_TEXT[base.moneyUnit] : 'not found: no money column',
    columns: base.columns.map((col) => ({ header: plainText(col.header), field: col.field })),
    counts: [
      { id: 'data-rows', label: 'Rows below the header', value: c.dataRows },
      { id: 'holding-rows', label: 'Rows read as holdings', value: c.holdingRows },
      { id: 'merged-rows', label: 'Rows merged into another holding (same folio key)', value: c.mergedRows },
      { id: 'holdings', label: 'Holdings', value: c.holdings },
      { id: 'included', label: 'Included in every total', value: c.included },
      { id: 'excluded', label: 'Excluded and listed (no market value)', value: c.excluded },
      ...accountCounts,
    ],
    skipped,
    excluded,
    questions: base.questions.map(question),
    matching: buildMatchingSection(match, base.holdings, names),
  };
}
