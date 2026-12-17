// covers: E-08 U-08 KI-033 CR-0018 (ticket W190, decision D221)
// W-190: the PMS/AIF performance workbook (app/src/ingest/pa-performance.ts), read by headings. Parity with the live page's
// positional parsePMS / parsePAsheet (index.html 09_parsers.js) on the same synthetic workbook in the live layout, to the
// digit; hand-worked figures for percent-formatted and percent-typed files; refusals by name. Synthetic names only.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { loadPaPerformance, periodOf, readPaSheet } from '../../../app/src/ingest/pa-performance.ts';
import { isMonitorError, loadMonitor, type MonitorSheetJS } from '../../../app/src/ingest/load-monitor.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { loadLegacyEngine } from '../../helpers/legacy-engine.ts';
import { regularMonitor, type Workbook } from '../../fixtures/make-monitors.ts';

type X = MonitorSheetJS & { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
const X = loadSheetJS() as unknown as X;

/** A workbook of the given sheets; `percent` lists "sheet!r,c" cells given the number format 0.00%. */
function bytes(sheets: Array<[string, unknown[][]]>, percent: ReadonlySet<string> = new Set()): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const [n, rows] of sheets) {
    const ws = X.utils['aoa_to_sheet']!(rows, { cellDates: true }) as Record<string, { z?: string }>;
    for (const k of percent) {
      const [s, rc] = k.split('!');
      if (s !== n) continue;
      const [r, c] = rc!.split(',').map(Number);
      const a = X.utils['encode_cell']!({ r, c }) as string;
      if (ws[a]) ws[a]!.z = '0.00%';
    }
    X.utils['book_append_sheet']!(wb, ws, n);
  }
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true }));
}

const PMS_HEAD = ['Category', 'Scheme Name', 'Inception', 'AUM', '1M', '3M', '6M', '1Y', '2Y', '3Y', '5Y', 'SI', 'Large', 'Mid', 'Small', 'Others'];
const AIF_HEAD = ['Category', 'Scheme Name', 'Inception', 'AUM', '1M', '3M', '6M', '1Y', '3Y', '5Y', 'SI', 'Large', 'Mid', 'Small', 'Others'];
/** The live layout: every return and share a plain fraction (the live page multiplies them all by 100). */
function liveLayout(): Array<[string, unknown[][]]> {
  return [
    ['PMS', [PMS_HEAD,
      ['Multi Cap', 'Vela Quality Strategy', new Date(2019, 3, 1), 1234.5, 0.0123, -0.0456, 0.0789, 0.1534, 0.1201, 0.1899, 0.1650, 0.2011, 0.6, 0.25, 0.1, 0.05],
      ['Mid & Small Cap', 'Vela Emerging Leaders', '2021-07-15', 87, 0.0311, 0.0912, null, 0.2875, '-', 0.3112, null, 0.2766, 0.12, 0.44, 0.39, 0.05],
    ]],
    ['AIF', [AIF_HEAD,
      ['AIF (CAT III) - Listed Equity', 'Vela Long Short Fund', new Date(2022, 0, 10), 300, 0.061, 0.058, -0.084, 0.073, 0.191, null, 0.191, 0.1, 0.03, 0.82, 0.05],
    ]],
  ];
}

describe('PMS/AIF performance reader: parity with the live positional reader', () => {
  test('a workbook in the live layout gives the live figures, to the digit (PMS with 2Y, AIF without)', () => {
    const sheets = liveLayout();
    const b = bytes(sheets);
    const m = loadPaPerformance(b, 'PMS AIF performance.xlsx', X);
    assert.ok(!isMonitorError(m), JSON.stringify(m));
    const wb = (X as unknown as { read(d: Uint8Array, o: Record<string, unknown>): { SheetNames: string[]; Sheets: Record<string, unknown> } }).read(b, { type: 'array', cellDates: true });
    const get = (n: string) => X.utils['sheet_to_json']!(wb.Sheets[n], { header: 1, raw: true });
    const { E } = loadLegacyEngine() as unknown as { E: { parsers: { parsePMS(n: string[], g: (s: string) => unknown): Record<string, unknown> } } };
    const live = E.parsers.parsePMS(wb.SheetNames, get);
    assert.equal(live.mode, 'performance');
    assert.equal(JSON.stringify(m.blocks.PMS_PERF), JSON.stringify(live.PMS_PERF));
    assert.equal(JSON.stringify(m.blocks.AIF_PERF), JSON.stringify(live.AIF_PERF));
    // hand-worked: 0.0123 is 1.23 %, -0.0456 is -4.56 %, a dash is empty, the inception date cell is its day
    const v = m.blocks.PMS_PERF!['Vela Quality Strategy']!;
    assert.deepEqual(v.r, { '1M': 1.23, '3M': -4.56, '6M': 7.89, '1Y': 15.34, '2Y': 12.01, '3Y': 18.99, '5Y': 16.5, SI: 20.11 });
    assert.deepEqual(v.mcap, { Large: 60, Mid: 25, Small: 10, Others: 5 });
    assert.equal(v.inception, '2019-04-01');
    assert.equal(v.aum, 1234.5);
    assert.equal(m.blocks.PMS_PERF!['Vela Emerging Leaders']!.r['2Y'], null);
    assert.equal('2Y' in m.blocks.AIF_PERF!['Vela Long Short Fund']!.r, false);
    assert.equal(m.date, '', 'the file states no date (CR-0018)');
    assert.equal(m.kind, 'pms-aif');
    assert.deepEqual([m.pa!.pms, m.pa!.aif], [2, 1]);
    assert.deepEqual(m.pa!.reports.map((r) => [r.sheet, r.returns, r.mcap]), [['PMS', 'fraction', 'fraction'], ['AIF', 'fraction', 'fraction']]);
  });

  test('the columns in another order and named as the vendor names them give the same figures', () => {
    const head = ['Scheme Name', 'Scheme Return Since Inception', 'Scheme Return 1 Month', 'Scheme Return 3 Month', 'Scheme Return 6 Month', 'Scheme Return 1 Year', 'Scheme Return 2 Year', 'Scheme Return 3 Year', 'Scheme Return 5 Year', 'AUM (Cr)', 'Category', 'Inception Date', 'Large Cap', 'Mid Cap', 'Small Cap', 'Others'];
    const r = readPaSheet('PMS', [head, ['Vela Quality Strategy', 0.2011, 0.0123, -0.0456, 0.0789, 0.1534, 0.1201, 0.1899, 0.1650, 1234.5, 'Multi Cap', '2019-04-01', 0.6, 0.25, 0.1, 0.05]]);
    assert.ok(r.ok);
    assert.deepEqual(r.records['Vela Quality Strategy']!.r, { '1M': 1.23, '3M': -4.56, '6M': 7.89, '1Y': 15.34, '2Y': 12.01, '3Y': 18.99, '5Y': 16.5, SI: 20.11 });
    assert.equal(r.records['Vela Quality Strategy']!.category, 'Multi Cap');
  });
});

describe('PMS/AIF performance reader: percent or fraction is never a blind times 100', () => {
  test('percent-formatted fractions read as percent: 0.0123 shown as 1.23 %', () => {
    const rows = [AIF_HEAD, ['AIF', 'Vela Long Short Fund', '', 300, 0.0123, 0.5, 2.1, 0.15, 0.2, 0.3, 0.4, 0.1, 0.2, 0.3, 0.4]];
    // every return cell formatted as a percent: 2.1 is 210 %, read as typed in the cell (a fraction), never left as 2.1
    const pct = new Set(Array.from({ length: 7 }, (_, i) => `AIF!1,${4 + i}`));
    const m = loadPaPerformance(bytes([['AIF', rows]], pct), 'p.xlsx', X);
    assert.ok(!isMonitorError(m));
    assert.deepEqual(m.blocks.AIF_PERF!['Vela Long Short Fund']!.r, { '1M': 1.23, '3M': 50, '6M': 210, '1Y': 15, '3Y': 20, '5Y': 30, SI: 40 });
    assert.equal(m.blocks.PMS_PERF, undefined, 'no PMS sheet: the PMS table stays embedded');
  });

  test('plain percent figures (one above 1.5) are read as typed: 15.34 stays 15.34', () => {
    const r = readPaSheet('PMS', [PMS_HEAD, ['Multi Cap', 'Vela Quality Strategy', '', 50, 1.23, -4.56, 0.8, 15.34, 12.01, 18.99, 16.5, 20.11, 60, 25, 10, 5]]);
    assert.ok(r.ok);
    assert.deepEqual(r.records['Vela Quality Strategy']!.r, { '1M': 1.23, '3M': -4.56, '6M': 0.8, '1Y': 15.34, '2Y': 12.01, '3Y': 18.99, '5Y': 16.5, SI: 20.11 });
    assert.deepEqual(r.records['Vela Quality Strategy']!.mcap, { Large: 60, Mid: 25, Small: 10, Others: 5 });
    assert.equal(r.report.returns, 'percent');
  });

  test('a name met twice keeps the first row with returns and is reported', () => {
    const r = readPaSheet('AIF', [AIF_HEAD, ['AIF', 'Vela  Twice', '', 1, null, null, null, null, null, null, null], ['AIF', 'Vela Twice', '', 2, 1, 2, 3, 4, 5, 6, 7], ['AIF', 'Vela Twice', '', 3, 9, 9, 9, 9, 9, 9, 9]]);
    assert.ok(r.ok);
    assert.equal(r.records['Vela Twice']!.aum, 2);
    assert.deepEqual(r.report.duplicates, ['Vela Twice', 'Vela Twice']);
  });
});

describe('PMS/AIF performance file: refusals by name', () => {
  test('a sheet without the return headings refuses the whole file, naming what is missing', () => {
    const m = loadPaPerformance(bytes([['PMS', [['Category', 'Scheme Name', '1M', '3M'], ['x', 'Vela Quality Strategy', 1, 2]]], liveLayout()[1]!]), 'p.xlsx', X);
    assert.ok(isMonitorError(m));
    assert.equal(m.reason, 'not-a-monitor');
    assert.match(m.message, /the sheet "PMS": heading missing: 6M, 1Y, 3Y, 5Y, SI; looked for a name heading/);
  });

  test('a file without a PMS or AIF sheet is refused with what was looked for', () => {
    const m = loadPaPerformance(bytes([['Sheet1', [['a', 'b'], [1, 2]]]]), 'p.xlsx', X);
    assert.ok(isMonitorError(m));
    assert.match(m.message, /no sheet named PMS or AIF; looked for a sheet named PMS and\/or a sheet named AIF/);
  });

  test('an MF Monitor in the PMS/AIF slot is refused by name; a PMS/AIF file in an MF Monitor slot too', () => {
    const reg: Workbook = regularMonitor();
    const wb = X.utils['book_new']!();
    for (const n of reg.names) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(reg.sheets[n] ?? [], { cellDates: true }), n);
    const monitorBytes = new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true }));
    const a = loadPaPerformance(monitorBytes, 'mf.xlsx', X);
    assert.ok(isMonitorError(a));
    assert.equal(a.reason, 'wrong-slot');
    assert.match(a.message, /this looks like an MF Monitor \(Regular\), not a PMS\/AIF performance file/);
    for (const kind of ['mf-regular', 'mf-direct', 'sif'] as const) {
      const b = loadMonitor(kind, bytes(liveLayout()), 'pa.xlsx', X);
      assert.ok(isMonitorError(b));
      assert.equal(b.reason, 'wrong-slot', kind);
      assert.match(b.message, /this looks like a PMS\/AIF performance file \(it has a sheet named PMS or AIF\)/);
    }
  });

  test('a client statement or a bonds sheet in the PMS/AIF slot is refused, naming its slot', () => {
    const soa = loadPaPerformance(bytes([['S', [['Product Category', 'Scheme Name', 'Company Name'], ['PMS', 'x', 'y']]]]), 's.xlsx', X);
    assert.ok(isMonitorError(soa) && soa.reason === 'wrong-slot' && /PMS\/AIF statement slot/.test(soa.message));
    const bonds = loadPaPerformance(bytes([['B', [['Instrument Name', '% Allocation', 'Rating', 'Issuer'], ['x', 100, 'AAA', 'y']]]]), 'b.xlsx', X);
    assert.ok(isMonitorError(bonds) && bonds.reason === 'wrong-slot' && /bonds slot/.test(bonds.message));
  });

  test('the heading forms of a period', () => {
    assert.deepEqual(['1M', '1 M', '1 Month', 'Scheme Return 1 Month', '1 Yr (%)', '10 Year', 'Since Inception', 'SI', 'AUM'].map(periodOf), ['1M', '1M', '1M', '1M', '1Y', null, 'SI', 'SI', null]);
  });
});
