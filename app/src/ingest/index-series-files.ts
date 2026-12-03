// Readers for the drawdown index files (W-13, W-21; E-149, C-43; the owner's rulings of 3 Dec 2026; model in
// model/index-series.ts `IndexFileRead`). Two layouts, both newest day first:
// - 'index-table': Index Name | PR Prices | TR Prices | Effective Date (NSE Indices and CRISIL downloads);
// - 'daily-history': a Date column, the level column and five more (the gold and silver histories).
// Strict:
// - the header row must hold exactly the layout's column names (any order, case and spacing ignored), within the first
//   HEADER_SCAN_ROWS rows of a sheet; a missing, repeated or extra column stops the read (IndexFileError);
// - the column read is the caller's (`column`), checked against the layout, never guessed;
// - a blank, a placeholder or a zero in that column is no value, never a level (the CRISIL Composite Bond file writes
//   0 before its base day); a negative or non-numeric value is an invalid level; each such row is counted;
// - dates (W-21, Gate B S1): an Excel serial is a calendar day; a date written as text is read only when it can be
//   read one way: year first ("2026-01-05"), a named month ("05 Jan 2026", "Jan 05, 2026"), or day and month in
//   figures where one of the two is above 12 (or both are equal). "01/05/2026" could be 1 May or 5 January: a row that
//   reads both ways follows the order of the file's own unambiguous rows ("31-03-2026" shows day first, W-35); a file
//   with no unambiguous row is refused (IndexFileError 'ambiguous-date', naming the row), never guessed. A file whose text dates are day
//   first in one row and month first in another is refused ('mixed-date-order'); text that is no date refuses the
//   file too ('unreadable-date'). An empty or placeholder date cell is a skipped row;
// - the rows must run newest day first, as both layouts do: a row with a later day than a row above it refuses the
//   file ('not-newest-first'), which also catches a misread date;
// - a file that gives no point at all is refused ('no-points'), so an unreadable file never passes as "no data";
// - a day after the review's as-on date is never used ('after-as-on');
// - 'index-table': one index per file (a second Index Name stops the read), and the expected name when given;
// - holes (consecutive points more than GAP_DAYS calendar days apart) are reported, never filled.
// Wording (W-21, Gate B S3): every message comes from ERROR_TEXT below, names the sheet row and never a cell's text, a
// sheet name or a column header, so no message carries a currency or price word (the gold and silver sheets and
// columns do). The header names in LAYOUT_HEADERS are internal identifiers, matched against the file only.
// Pure: no global, no clock.

import type { Cell, Sheet, Workbook } from './workbook.ts';
import { cellText } from './workbook.ts';
import { readNumber } from './cells.ts';
import { excelSerialToDay, ymdToDay } from '../engine/dates.ts';
import type { DayNumber } from '../model/value.ts';
import type { IndexFileColumn, IndexFileLayout, IndexFileRead, IndexFileSkipReason, IndexPoint } from '../model/index-series.ts';

export const INDEX_FILES_PARSER = 'index-series-files@2';

/** The reader's behaviours still the author's own (each marked in code where it is made). */
export const READER_DEFAULTS_AWAITING_OWNER = [
  'HEADER_SCAN_ROWS: the header row is looked for in the first 10 rows of a sheet',
  'GAP_DAYS: a hole is more than 7 calendar days between points',
  'of two rows for one day, the upper (first) row is kept',
] as const;

/**
 * Header rows are looked for in the first rows of each sheet only.
 * DEFAULT AWAITING THE OWNER (W-13's own choice): 10 rows.
 */
export const HEADER_SCAN_ROWS = 10;
/**
 * A hole: more than this many calendar days between consecutive points (a long weekend with holidays stays below).
 * DEFAULT AWAITING THE OWNER (W-13's own choice): 7 calendar days.
 */
export const GAP_DAYS = 7;

/** The exact column names of each layout: internal identifiers, matched against the file, never shown. */
export const LAYOUT_HEADERS: Readonly<Record<IndexFileLayout, readonly string[]>> = {
  'index-table': ['Index Name', 'PR Prices', 'TR Prices', 'Effective Date'],
  'daily-history': ['Date', 'Price', 'Open', 'High', 'Low', 'Vol.', 'Change %'],
};
/** How a layout is named in a message. */
export const LAYOUT_LABEL: Readonly<Record<IndexFileLayout, string>> = {
  'index-table': 'index table',
  'daily-history': 'daily history',
};
const DATE_COLUMN: Readonly<Record<IndexFileLayout, string>> = { 'index-table': 'Effective Date', 'daily-history': 'Date' };
const LEVEL_COLUMNS: Readonly<Record<IndexFileLayout, readonly IndexFileColumn[]>> = {
  'index-table': ['PR Prices', 'TR Prices'],
  'daily-history': ['Price'],
};

export type IndexFileErrorReason =
  | 'wrong-column'
  | 'no-header'
  | 'several-indices'
  | 'wrong-index'
  | 'bad-index-name'
  | 'ambiguous-date'
  | 'mixed-date-order'
  | 'unreadable-date'
  | 'not-newest-first'
  | 'no-points';

/** Every message the reader can give (the only place its text is written; the wording test reads each one). */
export const ERROR_TEXT: Readonly<Record<IndexFileErrorReason, (layout: IndexFileLayout, row: number) => string>> = {
  'wrong-column': (l) => `the column asked for is not one the ${LAYOUT_LABEL[l]} layout reads`,
  'no-header': (l) => `no sheet has the header row of the ${LAYOUT_LABEL[l]} layout (${LAYOUT_HEADERS[l].length} named columns, in the first ${HEADER_SCAN_ROWS} rows)`,
  'several-indices': (_l, row) => `row ${row} names a second index: a file holds one index`,
  'wrong-index': (_l, row) => `row ${row} names an index other than the one expected`,
  'bad-index-name': (l) => `the expected index name asked for is missing or not text, and the ${LAYOUT_LABEL[l]} layout needs one when a name is given`,
  'ambiguous-date': (_l, row) => `row ${row} has a date written as text that could be read day first or month first; the file is not read rather than guessed`,
  'mixed-date-order': (_l, row) => `row ${row} has a date written in the other order of day and month than an earlier row; the file is not read`,
  'unreadable-date': (_l, row) => `row ${row} has a date written as text that this reader cannot read without guessing`,
  'not-newest-first': (_l, row) => `row ${row} has a later day than a row above it; the file must list the newest day first`,
  'no-points': (l) => `the ${LAYOUT_LABEL[l]} file gives no day with a level up to the review date`,
};

export class IndexFileError extends Error {
  readonly reason: IndexFileErrorReason;
  /** The 1-based sheet row at fault, or null for the whole file. */
  readonly row: number | null;
  constructor(reason: IndexFileErrorReason, layout: IndexFileLayout, row: number | null = null) {
    super(ERROR_TEXT[reason](layout, row ?? 0));
    this.name = 'IndexFileError';
    this.reason = reason;
    this.row = row;
  }
}

export type IndexFileSpec = {
  layout: IndexFileLayout;
  column: IndexFileColumn;
  /** The review's as-on date: later rows are skipped. */
  asOn: DayNumber;
  /**
   * 'index-table': the Index Name every row must carry (case and spacing ignored); omitted (undefined), any one name.
   * `null` is the series spec's "no name" (drawdown-map.ts DRAWDOWN_SERIES): allowed for 'daily-history', refused for
   * 'index-table' ('bad-index-name'), as is any value that is not text.
   */
  indexName?: string | null;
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

// ---- dates ------------------------------------------------------------------------------------------------------

const MONTHS = new Map<string, number>([
  ['jan', 1], ['feb', 2], ['mar', 3], ['apr', 4], ['may', 5], ['jun', 6],
  ['jul', 7], ['aug', 8], ['sep', 9], ['sept', 9], ['oct', 10], ['nov', 11], ['dec', 12],
  ['january', 1], ['february', 2], ['march', 3], ['april', 4], ['june', 6], ['july', 7],
  ['august', 8], ['september', 9], ['october', 10], ['november', 11], ['december', 12],
]);
const PLACEHOLDERS: ReadonlySet<string> = new Set(['-', '--', 'n.a.', 'n/a', 'na', 'nil']);

/** How one date cell reads. `order` says how a figures-only text date was read (evidence of the file's order). */
export type IndexDateRead =
  | { kind: 'date'; day: DayNumber; order: 'day-first' | 'month-first' | null }
  | { kind: 'empty' }
  | { kind: 'ambiguous' }
  | { kind: 'unreadable' };

/** Reads a date cell without guessing (see the header of this module). */
export function readIndexDate(cell: Cell | undefined, date1904: boolean, fileOrder: 'day-first' | 'month-first' | null = null): IndexDateRead {
  if (cell === null || cell === undefined) return { kind: 'empty' };
  if (cell.t === 'n') {
    const day = excelSerialToDay(cell.v, date1904);
    return day === null ? { kind: 'unreadable' } : { kind: 'date', day, order: null };
  }
  if (cell.t !== 's') return { kind: 'unreadable' };
  const s = cell.v.replace(/\s+/g, ' ').trim();
  if (s === '' || PLACEHOLDERS.has(s.toLowerCase())) return { kind: 'empty' };
  const ok = (day: DayNumber | null, order: 'day-first' | 'month-first' | null = null): IndexDateRead =>
    day === null ? { kind: 'unreadable' } : { kind: 'date', day, order };
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ]\d{1,2}:\d{2}(?::\d{2}(?:\.\d+)?)?Z?)?$/.exec(s);
  if (m) return ok(ymdToDay(Number(m[1]), Number(m[2]), Number(m[3])));
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  if (m) {
    const a = Number(m[1]);
    const b = Number(m[2]);
    const y = Number(m[3]);
    if (a === b) return ok(ymdToDay(y, a, b));
    if (a <= 12 && b <= 12) {
      // a day and month that read both ways take the order the file itself shows in its unambiguous rows (W-35, L6)
      if (fileOrder === null) return { kind: 'ambiguous' };
      return fileOrder === 'day-first' ? ok(ymdToDay(y, b, a), 'day-first') : ok(ymdToDay(y, a, b), 'month-first');
    }
    return a > 12 ? ok(ymdToDay(y, b, a), 'day-first') : ok(ymdToDay(y, a, b), 'month-first');
  }
  m = /^(\d{1,2})[ -]([A-Za-z]{3,9})[ ,-]+(\d{4})$/.exec(s);
  if (m) {
    const mon = MONTHS.get(m[2]!.toLowerCase());
    return mon === undefined ? { kind: 'unreadable' } : ok(ymdToDay(Number(m[3]), mon, Number(m[1])));
  }
  m = /^([A-Za-z]{3,9})\.? (\d{1,2}),? (\d{4})$/.exec(s);
  if (m) {
    const mon = MONTHS.get(m[1]!.toLowerCase());
    return mon === undefined ? { kind: 'unreadable' } : ok(ymdToDay(Number(m[3]), mon, Number(m[2])));
  }
  m = /^(\d{4})[ -]([A-Za-z]{3,9})[ -](\d{1,2})$/.exec(s);
  if (m) {
    const mon = MONTHS.get(m[2]!.toLowerCase());
    return mon === undefined ? { kind: 'unreadable' } : ok(ymdToDay(Number(m[1]), mon, Number(m[3])));
  }
  return { kind: 'unreadable' };
}

// ---- the reader -------------------------------------------------------------------------------------------------

/** Reads one drawdown index file (see the header of this module). Throws IndexFileError when the file is refused. */
export function readIndexFile(wb: Workbook, spec: IndexFileSpec): IndexFileRead {
  const layout = spec.layout;
  const names = LAYOUT_HEADERS[layout];
  if (!LEVEL_COLUMNS[layout].includes(spec.column)) throw new IndexFileError('wrong-column', layout);
  const given: unknown = spec.indexName;
  if (given !== undefined && given !== null && typeof given !== 'string') throw new IndexFileError('bad-index-name', layout);
  if (given === null && layout === 'index-table') throw new IndexFileError('bad-index-name', layout);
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
  if (!found) throw new IndexFileError('no-header', layout);

  const { sheet, cols } = found;
  const dateCol = cols.get(DATE_COLUMN[layout])!;
  const levelCol = cols.get(spec.column)!;
  const nameCol = layout === 'index-table' ? cols.get('Index Name')! : -1;
  const expected = typeof spec.indexName === 'string' ? norm(spec.indexName) : null;
  let indexName: string | null = null;
  const counts = emptyCounts();
  const skipped: IndexFileRead['skipped'] = [];
  const byDay = new Map<DayNumber, number>();
  let dataRows = 0;
  // The file's own day-month order, from its first row whose figures can be read one way only (a later row that shows the
  // other order refuses the file below); a row that reads both ways follows it, and with no such row it is refused.
  let order: 'day-first' | 'month-first' | null = null;
  let fileOrder: 'day-first' | 'month-first' | null = null;
  for (let i = found.header + 1; i < sheet.rows.length && fileOrder === null; i++) {
    const r = sheet.rows[i] ?? [];
    const d = readIndexDate(r[dateCol], wb.date1904);
    if (d.kind === 'date' && d.order !== null) fileOrder = d.order;
  }
  let previous: DayNumber | null = null;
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
        if (expected !== null && norm(name) !== expected) throw new IndexFileError('wrong-index', layout, sheetRow);
        indexName = name;
      } else if (norm(name) !== norm(indexName)) {
        throw new IndexFileError('several-indices', layout, sheetRow);
      }
    }
    const date = readIndexDate(row[dateCol], wb.date1904, fileOrder);
    if (date.kind === 'empty') {
      skip(sheetRow, 'unreadable-date');
      continue;
    }
    if (date.kind === 'ambiguous') throw new IndexFileError('ambiguous-date', layout, sheetRow);
    if (date.kind === 'unreadable') throw new IndexFileError('unreadable-date', layout, sheetRow);
    if (date.order !== null) {
      if (order !== null && order !== date.order) throw new IndexFileError('mixed-date-order', layout, sheetRow);
      order = date.order;
    }
    if (previous !== null && date.day > previous) throw new IndexFileError('not-newest-first', layout, sheetRow);
    previous = date.day;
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
      // DEFAULT AWAITING THE OWNER (W-13's own choice): of two rows for one day, the first (upper) row is kept.
      skip(sheetRow, 'duplicate-day');
      continue;
    }
    byDay.set(date.day, level.v);
  }

  if (byDay.size === 0) throw new IndexFileError('no-points', layout);
  const points: IndexPoint[] = [...byDay].map(([day, level]) => ({ day, level })).sort((a, b) => a.day - b.day);
  const gaps: IndexFileRead['gaps'] = [];
  for (let k = 1; k < points.length; k++) {
    if (points[k]!.day - points[k - 1]!.day > GAP_DAYS) gaps.push({ after: points[k - 1]!.day, before: points[k]!.day });
  }
  return {
    parserVersion: INDEX_FILES_PARSER,
    layout,
    sheetPosition: found.position,
    headerRow: found.header + 1,
    indexName,
    points,
    gaps,
    skipped,
    counts: { dataRows, points: points.length, skipped: counts },
  };
}
