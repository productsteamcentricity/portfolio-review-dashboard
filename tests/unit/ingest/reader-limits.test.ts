// W-65: the workbook readers check the sheet limit BEFORE parsing the sheets, with the same reason and words as the
// check after the parse (which stays), and keep today's outcome for everything else. Workbooks are synthetic and built
// here (xlsx-zip-fixture.ts); none is committed.
// covers: E-01 E-10 U-12 M2.3 (the sheet limit before the parse in workbook.ts, load-monitor.ts, client-workbook.ts)

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readClientSheets, CLIENT_LIMITS, isClientUploadError } from '../../../app/src/ingest/client-workbook.ts';
import { loadMonitor, MONITOR_LIMITS, isMonitorError } from '../../../app/src/ingest/load-monitor.ts';
import { readWorkbook, WorkbookReadError } from '../../../app/src/ingest/workbook.ts';
import { BASE_FILE_LIMITS } from '../../../app/src/ingest/load-base.ts';
import { isZip, sheetCountBeforeParse, sheetLimitMessage } from '../../../app/src/ingest/sheet-count.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { sheetNames, sheetXml, xlsxBytes } from './xlsx-zip-fixture.ts';

const xlsx = loadSheetJS();
const BASE_MAX = BASE_FILE_LIMITS.maxSheets!;

/** Runs `f` and returns its result (or what it threw) with the time it took. */
function timed<T>(f: () => T): { out: T | unknown; ms: number } {
  const t = performance.now();
  let out: T | unknown;
  try { out = f(); } catch (e) { out = e; }
  return { out, ms: performance.now() - t };
}

function assertBaseRefused(out: unknown, n: number): void {
  assert.ok(out instanceof WorkbookReadError, String(out));
  assert.equal(out.reason, 'too-many-sheets');
  assert.equal(out.message, `the workbook has ${n} sheets, above the limit of ${BASE_MAX}`);
}

function assertUploadRefused(out: unknown, n: number, max: number): void {
  const r = out as { refused?: boolean; reason?: string; message?: string };
  assert.equal(r.refused, true);
  assert.equal(r.reason, 'too-many-sheets');
  assert.equal(r.message, `the workbook has ${n} sheets, above the limit of ${max}`);
}

describe('sheet count before the parse (sheet-count.ts)', () => {
  test('the names-only count equals the full parse\'s sheet count; null for non-zips and unreadable zips', () => {
    const b = xlsxBytes(['A', 'B', 'C'], [sheetXml([[1, 'x']]), null, null]);
    assert.equal(isZip(b), true);
    assert.equal(sheetCountBeforeParse(xlsx, b), 3);
    assert.equal(xlsx.read(b, { type: 'array' }).SheetNames.length, 3);
    assert.equal(sheetCountBeforeParse(xlsx, new TextEncoder().encode('Scheme,Weight\nA,1\n')), null);
    assert.equal(sheetCountBeforeParse(xlsx, new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3, 4, 5, 6, 7, 8, 9])), null);
    assert.equal(sheetLimitMessage(41, 40), 'the workbook has 41 sheets, above the limit of 40');
  });

  test('no sheet is parsed when the names-only pass is over the limit (a recording SheetJS)', () => {
    const b = xlsxBytes(sheetNames(BASE_MAX + 1));
    const calls: string[] = [];
    const rec = {
      ...xlsx,
      read(data: Uint8Array, opts: Record<string, unknown>) { calls.push(opts.bookSheets ? 'names' : 'full'); return xlsx.read(data, opts); },
    };
    assertBaseRefused(timed(() => readWorkbook(rec, b, BASE_FILE_LIMITS)).out, BASE_MAX + 1);
    assert.deepEqual(calls, ['names']);
    calls.length = 0;
    assertUploadRefused(loadMonitor('mf-regular', xlsxBytes(sheetNames(MONITOR_LIMITS.maxSheets + 1)), 'f.xlsx', rec), MONITOR_LIMITS.maxSheets + 1, MONITOR_LIMITS.maxSheets);
    assert.deepEqual(calls, ['names']);
    calls.length = 0;
    assertUploadRefused(readClientSheets(xlsxBytes(sheetNames(CLIENT_LIMITS.maxSheets + 1)), rec), CLIENT_LIMITS.maxSheets + 1, CLIENT_LIMITS.maxSheets);
    assert.deepEqual(calls, ['names']);
  });
});

describe('thousands of empty sheets are refused quickly by all three readers', () => {
  for (const n of [2000, 10000]) {
    test(`${n} empty sheets: refused for too many sheets, each in under 1.5 s`, () => {
      const b = xlsxBytes(sheetNames(n));
      const base = timed(() => readWorkbook(xlsx, b, BASE_FILE_LIMITS));
      assertBaseRefused(base.out, n);
      const mon = timed(() => loadMonitor('mf-regular', b, 'f.xlsx', xlsx));
      assertUploadRefused(mon.out, n, MONITOR_LIMITS.maxSheets);
      const cli = timed(() => readClientSheets(b, xlsx));
      assertUploadRefused(cli.out, n, CLIENT_LIMITS.maxSheets);
      for (const t of [base, mon, cli]) assert.ok(t.ms < 1500, `took ${Math.round(t.ms)} ms`);
    });
  }
});

describe('at the sheet limit the outcome is today\'s; one over is refused', () => {
  test('base-file reader: 40 sheets read, 41 refused', () => {
    const at = readWorkbook(xlsx, xlsxBytes(sheetNames(BASE_MAX), [sheetXml([['Scheme', 1.5]])]), BASE_FILE_LIMITS);
    assert.equal(at.sheets.length, BASE_MAX);
    assert.deepEqual(at.sheets[0]!.rows, [[{ t: 's', v: 'Scheme' }, { t: 'n', v: 1.5, fmt: null, date: false }]]);
    assertBaseRefused(timed(() => readWorkbook(xlsx, xlsxBytes(sheetNames(BASE_MAX + 1)), BASE_FILE_LIMITS)).out, BASE_MAX + 1);
  });

  test('client reader: 150 sheets read, 151 refused', () => {
    const at = readClientSheets(xlsxBytes(sheetNames(CLIENT_LIMITS.maxSheets), [sheetXml([['Scheme', 2]])]), xlsx);
    assert.ok(!isClientUploadError(at));
    assert.equal(at.sheets.length, CLIENT_LIMITS.maxSheets);
    assert.deepEqual(JSON.parse(JSON.stringify(at.sheets[0]!.rows)), [['Scheme', 2]]);
    assertUploadRefused(readClientSheets(xlsxBytes(sheetNames(CLIENT_LIMITS.maxSheets + 1)), xlsx), CLIENT_LIMITS.maxSheets + 1, CLIENT_LIMITS.maxSheets);
  });

  test('monitor reader: 150 empty sheets go on to today\'s "no scheme" refusal, 151 are refused for the sheet limit', () => {
    const at = loadMonitor('mf-regular', xlsxBytes(sheetNames(MONITOR_LIMITS.maxSheets)), 'f.xlsx', xlsx);
    assert.ok(isMonitorError(at));
    assert.equal(at.reason, 'not-a-monitor');
    assertUploadRefused(loadMonitor('mf-regular', xlsxBytes(sheetNames(MONITOR_LIMITS.maxSheets + 1)), 'f.xlsx', xlsx), MONITOR_LIMITS.maxSheets + 1, MONITOR_LIMITS.maxSheets);
  });
});

describe('inputs that are not zips keep today\'s path', () => {
  test('text: SheetJS still reads it as a one-sheet book', () => {
    const text = new TextEncoder().encode('Scheme,Weight\nAlpha,1\n');
    assert.equal(sheetCountBeforeParse(xlsx, text), null);
    const r = readClientSheets(text, xlsx);
    assert.ok(!isClientUploadError(r));
    assert.equal(r.sheets.length, 1);
    assert.deepEqual(JSON.parse(JSON.stringify(r.sheets[0]!.rows)), [['Scheme', 'Weight'], ['Alpha', 1]]);
  });

  test('old .xls (BIFF8): no names-only pass; the after-parse sheet check still refuses 41 sheets', () => {
    const wb = xlsx.utils.book_new();
    for (const n of sheetNames(BASE_MAX + 1)) xlsx.utils.book_append_sheet(wb, xlsx.utils.aoa_to_sheet([[1]]), n);
    const out = xlsx.write(wb, { type: 'array', bookType: 'biff8' });
    const xls = out instanceof Uint8Array ? out : new Uint8Array(out as ArrayBuffer);
    assert.equal(isZip(xls), false);
    assert.equal(sheetCountBeforeParse(xlsx, xls), null);
    assertBaseRefused(timed(() => readWorkbook(xlsx, xls, BASE_FILE_LIMITS)).out, BASE_MAX + 1);
  });
});

describe('cell limits: no byte-count pre-check (none is provable)', () => {
  test('a sheet of a few long text cells (megabytes of XML) is still read by every reader', () => {
    const long = 'x'.repeat(50_000);
    const rows = Array.from({ length: 20 }, (_, i) => ['Row ' + (i + 1), long]);
    const b = xlsxBytes(['Notes'], [sheetXml(rows)], true);
    const base = readWorkbook(xlsx, b, BASE_FILE_LIMITS);
    assert.equal(base.sheets[0]!.rows.length, 20);
    const cli = readClientSheets(b, xlsx);
    assert.ok(!isClientUploadError(cli));
    assert.equal(cli.sheets[0]!.rows[19]![1], long);
    const mon = loadMonitor('mf-regular', b, 'f.xlsx', xlsx);
    assert.ok(isMonitorError(mon));
    assert.equal(mon.reason, 'not-a-monitor');
  });
});
