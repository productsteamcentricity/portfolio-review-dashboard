// covers: E-149 M12a
// The drawdown index file readers (ingest/index-series-files.ts) on small synthetic workbooks written with SheetJS:
// header names checked (missing, extra and repeated columns refused), the column read named by the caller, a zero or a
// blank is no value, a row after the as-on date is ignored, holes reported and not filled, one index per file, newest
// first in the file and ascending days out, and no sheet name kept. Dates are Excel serials made from DayNumbers, so
// the results are the same in IST and in UTC; dates written as text (W-21, Gate B S1) are read only when they can be
// read one way, and a file is refused, naming the row, rather than guessed.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWorkbook } from '../../../app/src/ingest/workbook.ts';
import { ERROR_TEXT, GAP_DAYS, IndexFileError, readIndexFile, type IndexFileErrorReason } from '../../../app/src/ingest/index-series-files.ts';
import { dayToExcelSerial, dayToIso, ymdToDay } from '../../../app/src/engine/dates.ts';
import { loadSheetJS, writeXlsx } from '../../helpers/sheetjs.ts';

const xlsx = loadSheetJS();
const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
const ser = (y: number, m: number, d: number): number => dayToExcelSerial(day(y, m, d));

function workbook(name: string, aoa: unknown[][]) {
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet(aoa), name);
  return readWorkbook(xlsx, writeXlsx(xlsx, wb));
}

const H1 = ['Index Name', 'PR Prices', 'TR Prices', 'Effective Date'];
const H2 = ['Date', 'Price', 'Open', 'High', 'Low', 'Vol.', 'Change %'];
const AS_ON = day(2026, 1, 31);

test('index table: the column named is read, newest first in, ascending out; zero and blank are no value', () => {
  const wb = workbook('table', [
    H1,
    ['Test Bond Index', 110, 0, ser(2026, 1, 5)],
    ['Test Bond Index', 0, 0, ser(2026, 1, 4)], // zero: no value, never a level
    ['Test Bond Index', null, 0, ser(2026, 1, 3)], // blank: no value
    ['Test Bond Index', 105, 0, ser(2026, 1, 2)],
    ['Test Bond Index', 100, 0, ser(2026, 1, 1)],
  ]);
  const r = readIndexFile(wb, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON, indexName: 'test bond  index' });
  assert.equal(r.indexName, 'Test Bond Index');
  assert.deepEqual(r.points.map((p) => [dayToIso(p.day), p.level]), [['2026-01-01', 100], ['2026-01-02', 105], ['2026-01-05', 110]]);
  assert.equal(r.counts.skipped['no-value'], 2);
  assert.deepEqual(r.skipped, [{ row: 3, reason: 'no-value' }, { row: 4, reason: 'no-value' }]);
  assert.equal(r.sheetPosition, 1);
  assert.equal(r.headerRow, 1);
  // the TR column of this file is all zeros: no point at all, never a level of 0, and the file is refused (W-21)
  assert.throws(() => readIndexFile(wb, { layout: 'index-table', column: 'TR Prices', asOn: AS_ON }), (e: unknown) => e instanceof IndexFileError && e.reason === 'no-points');
});

test('a row after the as-on date is ignored', () => {
  const wb = workbook('table', [H1, ['X', 150, 160, ser(2026, 2, 1)], ['X', 100, 120, ser(2026, 1, 31)]]);
  const r = readIndexFile(wb, { layout: 'index-table', column: 'TR Prices', asOn: AS_ON });
  assert.deepEqual(r.points, [{ day: AS_ON, level: 120 }]);
  assert.deepEqual(r.skipped, [{ row: 2, reason: 'after-as-on' }]);
});

test('a hole is reported and not filled; duplicates, empty dates and bad levels are counted', () => {
  const wb = workbook('table', [
    H1,
    ['X', 'n.a.', 1, ser(2026, 1, 30)],
    ['X', 101, 1, ser(2026, 1, 20)],
    ['X', 999, 1, ser(2026, 1, 20)], // a second row for a day already read: the upper row is kept
    ['X', -5, 1, ser(2026, 1, 9)],
    ['X', 'abc', 1, ser(2026, 1, 8)],
    ['X', 100, 1, null], // no date: skipped and counted
    [],
    ['X', 100, 1, '2026-01-07'],
  ]);
  const r = readIndexFile(wb, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON });
  assert.deepEqual(r.points.map((p) => [dayToIso(p.day), p.level]), [['2026-01-07', 100], ['2026-01-20', 101]]);
  assert.ok(day(2026, 1, 20) - day(2026, 1, 7) > GAP_DAYS);
  assert.deepEqual(r.gaps, [{ after: day(2026, 1, 7), before: day(2026, 1, 20) }]);
  assert.deepEqual(r.counts.skipped, {
    'blank-row': 1, 'repeated-header': 0, 'no-index-name': 0, 'no-value': 1, 'invalid-level': 2,
    'unreadable-date': 1, 'after-as-on': 0, 'duplicate-day': 1,
  });
});

test('daily history: the level column is read; the sheet name and the column header are not kept', () => {
  const wb = workbook('QZX_QZY Historical Data (11)', [
    H2,
    [ser(2026, 1, 6), 12, 11, 13, 10, null, 0.09],
    [ser(2026, 1, 5), 11, 10, 12, 9, null, 0.1],
    [ser(2026, 1, 2), 10, 10, 10, 10, null, 0],
  ]);
  const r = readIndexFile(wb, { layout: 'daily-history', column: 'Price', asOn: AS_ON });
  assert.deepEqual(r.points.map((p) => p.level), [10, 11, 12]);
  assert.equal(r.indexName, null);
  assert.ok(!/qzx|qzy|historical|price/i.test(JSON.stringify(r)));
});

test('headers are checked, never assumed', () => {
  const missing = workbook('table', [['Index Name', 'PR Prices', 'Effective Date'], ['X', 1, ser(2026, 1, 1)]]);
  assert.throws(() => readIndexFile(missing, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON }), (e: unknown) => e instanceof IndexFileError && e.reason === 'no-header');
  const extra = workbook('table', [[...H1, 'Notes'], ['X', 1, 1, ser(2026, 1, 1), '']]);
  assert.throws(() => readIndexFile(extra, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON }), (e: unknown) => e instanceof IndexFileError && e.reason === 'no-header');
  const repeated = workbook('table', [['Index Name', 'PR Prices', 'PR Prices', 'Effective Date'], ['X', 1, 1, ser(2026, 1, 1)]]);
  assert.throws(() => readIndexFile(repeated, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON }), (e: unknown) => e instanceof IndexFileError && e.reason === 'no-header');
  // a layout 2 file is not a layout 1 file, and the reverse
  const l2 = workbook('s', [H2, [ser(2026, 1, 1), 1, 1, 1, 1, null, 0]]);
  assert.throws(() => readIndexFile(l2, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON }), IndexFileError);
  assert.throws(() => readIndexFile(l2, { layout: 'daily-history', column: 'PR Prices', asOn: AS_ON }), (e: unknown) => e instanceof IndexFileError && e.reason === 'wrong-column');
  // header in a later row, in another order, other case and spacing
  const moved = workbook('table', [['Downloaded data'], [], ['effective  date', 'TR PRICES', 'index name', 'PR Prices'], [ser(2026, 1, 1), 7, 'X', 6]]);
  const r = readIndexFile(moved, { layout: 'index-table', column: 'TR Prices', asOn: AS_ON });
  assert.equal(r.headerRow, 3);
  assert.deepEqual(r.points.map((p) => p.level), [7]);
});

test('one index per file, and the expected one', () => {
  const two = workbook('table', [H1, ['A', 1, 1, ser(2026, 1, 2)], ['B', 1, 1, ser(2026, 1, 1)]]);
  assert.throws(() => readIndexFile(two, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON }), (e: unknown) => e instanceof IndexFileError && e.reason === 'several-indices');
  const one = workbook('table', [H1, ['A', 1, 1, ser(2026, 1, 2)]]);
  assert.throws(() => readIndexFile(one, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON, indexName: 'B' }), (e: unknown) => e instanceof IndexFileError && e.reason === 'wrong-index');
});

// ---- W-21, Gate B S1: dates written as text ---------------------------------------------------------------------

const refused = (reason: IndexFileErrorReason, row: number | null) => (e: unknown): boolean =>
  e instanceof IndexFileError && e.reason === reason && e.row === row && e.message === ERROR_TEXT[reason]('daily-history', row ?? 0);
const history = (dates: unknown[]) => workbook('s', [H2, ...dates.map((d, i) => [d, 10 + dates.length - i, 1, 1, 1, null, 0])]);
const LATE = day(2026, 12, 31);
const read2 = (dates: unknown[]) => readIndexFile(history(dates), { layout: 'daily-history', column: 'Price', asOn: LATE });

test('S1: a month-first text date that could be read either way refuses the file, naming the row; never guessed', () => {
  // 1 June or 6 January? (the merged reader read it as 1 June, silently)
  assert.throws(() => read2(['01/06/2026', '01/05/2026']), refused('ambiguous-date', 2));
  assert.match(ERROR_TEXT['ambiguous-date']('daily-history', 2), /^row 2 /);
});

test('S1: a named-month file is read (the merged reader gave no points, then the wrong reason)', () => {
  const r = read2(['Jan 06, 2026', 'Jan 05, 2026', '02 Jan 2026', 'December 31, 2025']);
  assert.deepEqual(r.points.map((p) => dayToIso(p.day)), ['2025-12-31', '2026-01-02', '2026-01-05', '2026-01-06']);
  assert.deepEqual(r.points.map((p) => p.level), [11, 12, 13, 14]);
});

test('S1: figures-only dates are read when one part is above 12; mixed orders, text and impossible days refuse', () => {
  assert.deepEqual(read2(['14/01/2026', '13/01/2026', '01/01/2026']).points.map((p) => dayToIso(p.day)), ['2026-01-01', '2026-01-13', '2026-01-14']);
  assert.deepEqual(read2(['01/14/2026', '01/13/2026']).points.map((p) => dayToIso(p.day)), ['2026-01-13', '2026-01-14']);
  assert.throws(() => read2(['01/14/2026', '13/01/2026']), refused('mixed-date-order', 3));
  assert.throws(() => read2(['yesterday']), refused('unreadable-date', 2));
  assert.throws(() => read2(['31/02/2026']), refused('unreadable-date', 2));
  assert.throws(() => read2(['05/01/26']), refused('unreadable-date', 2));
});

test('S1: rows must run newest first; a file with no point is refused', () => {
  assert.throws(() => read2([ser(2026, 1, 5), ser(2026, 1, 6)]), refused('not-newest-first', 3));
  assert.throws(() => read2([null, '-']), refused('no-points', null));
  // every date after the as-on date: no point, refused (not "no index series covers the period")
  assert.throws(() => readIndexFile(history([ser(2026, 2, 2)]), { layout: 'daily-history', column: 'Price', asOn: AS_ON }), refused('no-points', null));
});

// ---- W-35: L6, a figures-only text date takes the order of the file's own unambiguous rows; L4, the index name ----------

test('L6: a day and month that read both ways follow the unambiguous rows of the file', () => {
  // day first: 30/11 can only be day first, so 10/12, 11/12 and 12/12 are 10, 11 and 12 December (the first row is ambiguous)
  const dayFirst = read2(['12/12/2025', '11/12/2025', '10/12/2025', '30/11/2025']);
  assert.deepEqual(dayFirst.points.map((p) => dayToIso(p.day)), ['2025-11-30', '2025-12-10', '2025-12-11', '2025-12-12']);
  // the unambiguous row may come after the ambiguous ones, or before
  assert.deepEqual(read2(['31/12/2025', '12/12/2025', '11/12/2025', '05/12/2025']).points.map((p) => dayToIso(p.day)), ['2025-12-05', '2025-12-11', '2025-12-12', '2025-12-31']);
  // month first: 12/31 can only be month first, so 12/11 and 12/05 are 11 and 5 December
  assert.deepEqual(read2(['12/31/2025', '12/11/2025', '12/05/2025']).points.map((p) => dayToIso(p.day)), ['2025-12-05', '2025-12-11', '2025-12-31']);
  // no unambiguous row in the file: still refused, naming the first row that reads both ways
  assert.throws(() => read2(['12-12-2025', '11-12-2025']), refused('ambiguous-date', 3));
  assert.throws(() => read2(['01/06/2026', '01/05/2026']), refused('ambiguous-date', 2));
  // an unambiguous row of the other order still refuses the file
  assert.throws(() => read2(['31/12/2025', '12/31/2025']), refused('mixed-date-order', 3));
});

test('L4: a null or non-text expected index name is an IndexFileError, never a TypeError', () => {
  const one = workbook('table', [H1, ['A', 1, 1, ser(2026, 1, 2)]]);
  const bad = (e: unknown): boolean => e instanceof IndexFileError && e.reason === 'bad-index-name' && e.row === null;
  assert.throws(() => readIndexFile(one, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON, indexName: null }), bad);
  assert.throws(() => readIndexFile(one, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON, indexName: 7 as unknown as string }), bad);
  // omitted: any one name, as before; null on a daily history: no name wanted
  assert.equal(readIndexFile(one, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON }).points.length, 1);
  assert.equal(readIndexFile(workbook('s', [H2, [ser(2026, 1, 1), 5, 1, 1, 1, null, 0]]), { layout: 'daily-history', column: 'Price', asOn: AS_ON, indexName: null }).points.length, 1);
});
