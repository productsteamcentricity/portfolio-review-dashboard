// covers: E-149 M12a
// The drawdown index file readers (ingest/index-series-files.ts) on small synthetic workbooks written with SheetJS:
// header names checked (missing, extra and repeated columns refused), the column read named by the caller, a zero or a
// blank is no value, a row after the as-on date is ignored, holes reported and not filled, one index per file, newest
// first in the file and ascending days out, and no sheet name kept. Dates are Excel serials made from DayNumbers, so
// the results are the same in IST and in UTC.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readWorkbook } from '../../../app/src/ingest/workbook.ts';
import { GAP_DAYS, IndexFileError, readIndexFile } from '../../../app/src/ingest/index-series-files.ts';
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
  // the TR column of this file is all zeros: no point at all, never a level of 0
  assert.equal(readIndexFile(wb, { layout: 'index-table', column: 'TR Prices', asOn: AS_ON }).points.length, 0);
});

test('a row after the as-on date is ignored', () => {
  const wb = workbook('table', [H1, ['X', 150, 160, ser(2026, 2, 1)], ['X', 100, 120, ser(2026, 1, 31)]]);
  const r = readIndexFile(wb, { layout: 'index-table', column: 'TR Prices', asOn: AS_ON });
  assert.deepEqual(r.points, [{ day: AS_ON, level: 120 }]);
  assert.deepEqual(r.skipped, [{ row: 2, reason: 'after-as-on' }]);
});

test('a hole is reported and not filled; duplicates, bad dates and bad levels are counted', () => {
  const wb = workbook('table', [
    H1,
    ['X', 'n.a.', 1, ser(2026, 1, 30)],
    ['X', 101, 1, ser(2026, 1, 20)],
    ['X', 999, 1, ser(2026, 1, 20)], // a second row for a day already read
    ['X', -5, 1, ser(2026, 1, 9)],
    ['X', 'abc', 1, ser(2026, 1, 8)],
    ['X', 100, 1, 'not a date'],
    [],
    ['X', 100, 1, '2026-01-10'],
  ]);
  const r = readIndexFile(wb, { layout: 'index-table', column: 'PR Prices', asOn: AS_ON });
  assert.deepEqual(r.points.map((p) => [dayToIso(p.day), p.level]), [['2026-01-10', 100], ['2026-01-20', 101]]);
  assert.ok(day(2026, 1, 20) - day(2026, 1, 10) > GAP_DAYS);
  assert.deepEqual(r.gaps, [{ after: day(2026, 1, 10), before: day(2026, 1, 20) }]);
  assert.deepEqual(r.counts.skipped, {
    'blank-row': 1, 'repeated-header': 0, 'no-index-name': 0, 'no-value': 1, 'invalid-level': 2,
    'unreadable-date': 1, 'after-as-on': 0, 'duplicate-day': 1,
  });
});

test('price history: Price is read; the sheet name is not kept', () => {
  const wb = workbook('XAG_USD Historical Data (11)', [
    H2,
    [ser(2026, 1, 6), 12, 11, 13, 10, null, 0.09],
    [ser(2026, 1, 5), 11, 10, 12, 9, null, 0.1],
    [ser(2026, 1, 2), 10, 10, 10, 10, null, 0],
  ]);
  const r = readIndexFile(wb, { layout: 'price-history', column: 'Price', asOn: AS_ON });
  assert.deepEqual(r.points.map((p) => p.level), [10, 11, 12]);
  assert.equal(r.indexName, null);
  assert.ok(!JSON.stringify(r).includes('XAG') && !JSON.stringify(r).includes('USD'));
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
  assert.throws(() => readIndexFile(l2, { layout: 'price-history', column: 'PR Prices', asOn: AS_ON }), (e: unknown) => e instanceof IndexFileError && e.reason === 'wrong-column');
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
