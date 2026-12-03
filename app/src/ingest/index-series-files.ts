// Readers for the drawdown index files (W-13; E-149, C-43; the owner's rulings of 3 Dec 2026; model in
// model/index-series.ts `IndexFileRead`). Two layouts, both newest day first:
// - 'index-table': Index Name | PR Prices | TR Prices | Effective Date (NSE Indices and CRISIL downloads);
// - 'price-history': Date | Price | Open | High | Low | Vol. | Change % (the gold and silver histories).
// Strict:
// - the header row must hold exactly the layout's column names (any order, case and spacing ignored), within the first
//   HEADER_SCAN_ROWS rows of a sheet; a missing, repeated or extra column stops the read (IndexFileError);
// - the column read is the caller's (`column`), checked against the layout, never guessed;
// - a blank, a placeholder or a zero in that column is no value, never a level (the CRISIL Composite Bond file writes
//   0 before its base day); a negative or non-numeric value is an invalid level; each such row is counted;
// - dates through ingest/cells.ts readDate, as every other reader: an Excel serial or a date written as text becomes a
//   calendar day (DayNumber), so a result is the same in IST and in UTC;
// - a day after the review's as-on date is never used ('after-as-on');
// - 'index-table': one index per file (a second Index Name stops the read), and the expected name when given;
// - holes (consecutive points more than GAP_DAYS calendar days apart) are reported, never filled.
// Output keeps no sheet name and no cell text except the index name: a gold or silver sheet name carries a currency
// code, and no such wording may reach any output (owner, 3 Dec 2026). Pure: no global, no clock.

import type { Cell, Sheet, Workbook } from './workbook.ts';
import { cellText } from './workbook.ts';
import { readDate, readNumber } from './cells.ts';
import type { DayNumber } from '../model/value.ts';
import type { IndexFileColumn, IndexFileLayout, IndexFileRead, IndexFileSkipReason, IndexPoint } from '../model/index-series.ts';

export const INDEX_FILES_PARSER = 'index-series-files@1';
/** Header rows are looked for in the first rows of each sheet only. */
export const HEADER_SCAN_ROWS = 10;
/** A hole: more than this many calendar days between consecutive points (a long weekend with holidays stays below). */
export const GAP_DAYS = 7;

/** The exact column names of each layout. */
export const LAYOUT_HEADERS: Readonly<Record<IndexFileLayout, readonly string[]>> = {
  'index-table': ['Index Name', 'PR Prices', 'TR Prices', 'Effective Date'],
  'price-history': ['Date', 'Price', 'Open', 'High', 'Low', 'Vol.', 'Change %'],
};
const DATE_COLUMN: Readonly<Record<IndexFileLayout, string>> = { 'index-table': 'Effective Date', 'price-history': 'Date' };
const LEVEL_COLUMNS: Readonly<Record<IndexFileLayout, readonly IndexFileColumn[]>> = {
  'index-table': ['PR Prices', 'TR Prices'],
  'price-history': ['Price'],
};

export type IndexFileErrorReason = 'wrong-column' | 'no-header' | 'several-indices' | 'wrong-index';

export class IndexFileError extends Error {
  readonly reason: IndexFileErrorReason;
  constructor(reason: IndexFileErrorReason, message: string) {
    super(message);
    this.name = 'IndexFileError';
    this.reason = reason;
  }
}

export type IndexFileSpec = {
  layout: IndexFileLayout;
  column: IndexFileColumn;
  /** The review's as-on date: later rows are skipped. */
  asOn: DayNumber;
  /** 'index-table': the Index Name every row must carry (case and spacing ignored); omitted, any one name. */
  indexName?: string;
};

const norm = (s: string): string => s.replace(/\s+/g, ' ').trim().toLowerCase();
const rowTexts = (row: readonly Cell[] | undefined): string[] => (row ?? []).map((c) => norm(cellText(c)));

/** The column positions when `texts` is exactly the layout's header (each name once, nothing else); else null. */
function headerColumns(texts: readonly string[], names: readonly string[]): Map<string, number> | null {
  const filled = texts.filter((t) => t !== '');
  if (filled.length !== names.length) return null;
  const cols = new Map<string, number>();
  for (const name of names) {
    const at = texts.indexOf(norm(name));
    if (at < 0 || texts.lastIndexOf(norm(name)) !== at) return null;
    cols.set(name, at);
  }
  return cols;
}

function emptyCounts(): Record<IndexFileSkipReason, number> {
  return { 'blank-row': 0, 'repeated-header': 0, 'no-index-name': 0, 'no-value': 0, 'invalid-level': 0, 'unreadable-date': 0, 'after-as-on': 0, 'duplicate-day': 0 };
}

/** Reads one drawdown index file (see the header of this module). Throws IndexFileError when the file is not the layout. */
export function readIndexFile(wb: Workbook, spec: IndexFileSpec): IndexFileRead {
  const names = LAYOUT_HEADERS[spec.layout];
  if (!LEVEL_COLUMNS[spec.layout].includes(spec.column)) {
    throw new IndexFileError('wrong-column', `the column "${spec.column}" is not one the ${spec.layout} layout reads`);
  }
  let found: { sheet: Sheet; position: number; header: number; cols: Map<string, number> } | null = null;
  for (let s = 0; s < wb.sheets.length && !found; s++) {
    const sheet = wb.sheets[s]!;
    const n = Math.min(sheet.rows.length, HEADER_SCAN_ROWS);
    for (let i = 0; i < n; i++) {
      const cols = headerColumns(rowTexts(sheet.rows[i]), names);
      if (cols) {
        found = { sheet, position: s + 1, header: i, cols };
        break;
      }
    }
  }
  if (!found) throw new IndexFileError('no-header', `no sheet has the ${spec.layout} header row (${names.join(', ')})`);

  const { sheet, cols } = found;
  const dateCol = cols.get(DATE_COLUMN[spec.layout])!;
  const levelCol = cols.get(spec.column)!;
  const nameCol = spec.layout === 'index-table' ? cols.get('Index Name')! : -1;
  const expected = spec.indexName === undefined ? null : norm(spec.indexName);
  let indexName: string | null = null;
  const counts = emptyCounts();
  const skipped: IndexFileRead['skipped'] = [];
  const byDay = new Map<DayNumber, number>();
  let dataRows = 0;
  const skip = (row: number, reason: IndexFileSkipReason): void => {
    counts[reason] += 1;
    skipped.push({ row, reason });
  };

  for (let i = found.header + 1; i < sheet.rows.length; i++) {
    const row = sheet.rows[i] ?? [];
    const texts = rowTexts(row);
    const sheetRow = i + 1;
    if (texts.every((t) => t === '')) {
      skip(sheetRow, 'blank-row');
      continue;
    }
    if (headerColumns(texts, names)) {
      skip(sheetRow, 'repeated-header');
      continue;
    }
    dataRows += 1;
    if (nameCol >= 0) {
      const name = cellText(row[nameCol]);
      if (name === '') {
        skip(sheetRow, 'no-index-name');
        continue;
      }
      if (indexName === null) {
        if (expected !== null && norm(name) !== expected) {
          throw new IndexFileError('wrong-index', `row ${sheetRow} names an index other than "${spec.indexName}"`);
        }
        indexName = name;
      } else if (norm(name) !== norm(indexName)) {
        throw new IndexFileError('several-indices', `row ${sheetRow} names a second index: a file holds one index`);
      }
    }
    const date = readDate(row[dateCol], wb.date1904);
    if (date.kind !== 'date') {
      skip(sheetRow, 'unreadable-date');
      continue;
    }
    if (date.day > spec.asOn) {
      skip(sheetRow, 'after-as-on');
      continue;
    }
    const level = readNumber(row[levelCol]);
    if (level.kind === 'empty' || level.kind === 'placeholder' || (level.kind === 'number' && level.v === 0)) {
      skip(sheetRow, 'no-value');
      continue;
    }
    if (level.kind !== 'number' || !(level.v > 0) || !Number.isFinite(level.v) || level.percentText || level.percentFormat) {
      skip(sheetRow, 'invalid-level');
      continue;
    }
    if (byDay.has(date.day)) {
      skip(sheetRow, 'duplicate-day');
      continue;
    }
    byDay.set(date.day, level.v);
  }

  const points: IndexPoint[] = [...byDay].map(([day, level]) => ({ day, level })).sort((a, b) => a.day - b.day);
  const gaps: IndexFileRead['gaps'] = [];
  for (let k = 1; k < points.length; k++) {
    if (points[k]!.day - points[k - 1]!.day > GAP_DAYS) gaps.push({ after: points[k - 1]!.day, before: points[k]!.day });
  }
  return {
    parserVersion: INDEX_FILES_PARSER,
    layout: spec.layout,
    column: spec.column,
    sheetPosition: found.position,
    headerRow: found.header + 1,
    indexName,
    points,
    gaps,
    skipped,
    counts: { dataRows, points: points.length, skipped: counts },
  };
}
