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
import { monitorSlotView } from '../../../app/src/ui/monitor-slot.ts';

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
    assert.deepEqual(m.pa!.reports[0]!.largest, { value: 31.12, name: 'Vela Emerging Leaders', period: '3Y' });
  });

  test('the columns in another order and named in other short forms give the same figures', () => {
    const head = ['Scheme Name', 'Since Inception', '1 Month', '3 M', '6 Mth', '1 Year', '2 Yr', '3Y', '5 Years', 'AUM (Cr)', 'Category', 'Inception Date', 'Large Cap', 'Mid Cap', 'Small Cap', 'Others'];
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

  test('D226 F1: the unit is the layout\'s: the vendor "Scheme Return" headings are percent as typed (15.34 stays 15.34)', () => {
    const head = ['Scheme Name', 'AUM', 'Scheme Return 1 Month', 'Scheme Return 3 Month', 'Scheme Return 6 Month', 'Scheme Return 1 Year', 'Scheme Return 2 Year', 'Scheme Return 3 Year', 'Scheme Return 5 Year', 'Scheme Return Since Inception', 'Large Cap', 'Mid Cap', 'Small Cap'];
    const r = readPaSheet('PMS', [head, ['Vela Quality Strategy', 12345000000, 1.23, -4.56, 0.8, 15.34, 12.01, 18.99, 16.5, 20.11, 60, 25, 15]]);
    assert.ok(r.ok);
    assert.deepEqual(r.records['Vela Quality Strategy']!.r, { '1M': 1.23, '3M': -4.56, '6M': 0.8, '1Y': 15.34, '2Y': 12.01, '3Y': 18.99, '5Y': 16.5, SI: 20.11 });
    assert.deepEqual(r.records['Vela Quality Strategy']!.mcap, { Large: 60, Mid: 25, Small: 15, Others: null });
    // shares typed as fractions on this layout, with no Others column: left empty and named, never read as 0.6 %
    const small = readPaSheet('PMS', [head, ['Vela Fractions', 12345000000, 1.23, -4.56, 0.8, 15.34, 12.01, 18.99, 16.5, 20.11, 0.6, 0.25, 0.1]]);
    assert.ok(small.ok);
    assert.deepEqual(small.records['Vela Fractions']!.mcap, { Large: null, Mid: null, Small: null, Others: null });
    assert.deepEqual(small.report.mcapLeftOut, [{ name: 'Vela Fractions', total: 0.95 }]);
    // D226 F2: the vendor's AUM is in rupees: 12,345,000,000 / 1e7 = 1,234.5, rounded 1,235 crore
    assert.equal(r.records['Vela Quality Strategy']!.aum, 1235);
    assert.deepEqual([r.report.returns, r.report.aumRupees, r.report.allSmall], ['percent', true, false]);
    assert.deepEqual(r.report.largest, { value: 20.11, name: 'Vela Quality Strategy', period: 'SI' });
  });

  test('D226 F1: one large fraction never changes the unit of the others (1.8 is 180 %, 0.15 is 15 %)', () => {
    const r = readPaSheet('PMS', [PMS_HEAD, ['x', 'Vela One', '', 1, 0.02, 0.05, 0.1, 1.8, 0.9, 0.45, 0.3, 0.35, null, null, null, null], ['x', 'Vela Two', '', 1, 0.01, 0.03, 0.06, 0.15, 0.13, 0.14, 0.12, 0.13, null, null, null, null]]);
    assert.ok(r.ok);
    assert.equal(r.records['Vela One']!.r['1Y'], 180);
    assert.equal(r.records['Vela Two']!.r['1Y'], 15);
    assert.deepEqual(r.report.largest, { value: 180, name: 'Vela One', period: '1Y' });
  });

  test('D226 F1: a short-heading sheet typed in percent is refused whole, naming the cell or the median', () => {
    const big = readPaSheet('PMS', [PMS_HEAD, ['x', 'Vela One', '', 1, 1.2, 3.4, 5, 15.3, 12, 18, 16, 20, null, null, null, null]]);
    assert.ok(!big.ok);
    assert.match(big.reason, /the 1 year return of Vela One is 15.3, which would be 1530%: the sheet is not used/);
    const med = readPaSheet('PMS', [PMS_HEAD, ['x', 'Vela One', '', 1, 1.2, 1.4, 1.6, 2, 2.2, 3, 3.1, 4, null, null, null, null]]);
    assert.ok(!med.ok);
    assert.match(med.reason, /half of them are above 1.5/);
  });

  test('D226 F1: a percent text cell ("12.5%") is read as written; the vendor layout of small values says so', () => {
    const r = readPaSheet('PMS', [PMS_HEAD, ['x', 'Vela One', '', 1, 0.01, 0.03, 0.06, '12.5%', 0.13, 0.14, 0.12, 0.13, null, null, null, null]]);
    assert.ok(r.ok);
    assert.deepEqual([r.records['Vela One']!.r['1Y'], r.records['Vela One']!.r['1M']], [12.5, 1]);
    const head = ['Scheme Name', 'Scheme Return 1 Month', 'Scheme Return 3 Month', 'Scheme Return 6 Month', 'Scheme Return 1 Year', 'Scheme Return 3 Year', 'Scheme Return 5 Year', 'Scheme Return Since Inception'];
    const s = readPaSheet('PMS', [head, ['Vela Short', 0.4, 1.2, null, null, null, null, 1.2]]);
    assert.ok(s.ok);
    assert.equal(s.report.allSmall, true);
  });

  test('D226 F2, F6, F8, F9: AUM above 1,000,000 crore refused; market cap not adding to about 100 left empty; two heading rows; a day number', () => {
    const aum = readPaSheet('AIF', [AIF_HEAD, ['AIF', 'Vela Big', '', 2e6, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07]]);
    assert.ok(!aum.ok);
    assert.match(aum.reason, /AUM of Vela Big is 2000000 crore, above the 10,00,000 crore/);
    const mc = readPaSheet('PMS', [PMS_HEAD, ['x', 'Vela Mixed', 43556, 1, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 80, 15, 3, 2], ['x', 'Vela Fine', '', 1, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, 0.08, 0.8, 0.15, 0.03, 0.02]]);
    assert.ok(mc.ok);
    assert.deepEqual(mc.records['Vela Mixed']!.mcap, { Large: null, Mid: null, Small: null, Others: null });
    assert.deepEqual(mc.report.mcapLeftOut, [{ name: 'Vela Mixed', total: 10000 }]);
    assert.deepEqual(mc.records['Vela Fine']!.mcap, { Large: 80, Mid: 15, Small: 3, Others: 2 });
    assert.equal(mc.records['Vela Mixed']!.inception, '2019-04-01', 'Excel day 43556 is 1 Apr 2019');
    const two = readPaSheet('PMS', [['Category', 'Scheme Name', 'AUM', 'Returns'], [null, null, null, '1M', '3M', '6M', '1Y', '3Y', '5Y', 'SI'], ['x', 'Vela', 1, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07]]);
    assert.ok(!two.ok);
    assert.match(two.reason, /the name and the return headings are not on one row/);
  });

  test('D226 F5, F7: a blank AIF category keeps the embedded one (by the monthly key); with neither, listed; "Iota" and "iota" are one', () => {
    const r = readPaSheet('AIF', [AIF_HEAD, ['', 'Vela Long-Short Fund', '', 1, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07], ['', 'Vela Unknown', '', 1, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07], ['', 'vela unknown', '', 1, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07]], new Set(), { 'Vela Long Short Fund': { category: 'AIF (CAT III) - Long Short' } });
    assert.ok(r.ok);
    assert.equal(r.records['Vela Long-Short Fund']!.category, 'AIF (CAT III) - Long Short');
    assert.deepEqual(r.report.categoryKept, ['Vela Long-Short Fund']);
    assert.deepEqual(r.report.categoryNone, ['Vela Unknown', 'vela unknown']);
    assert.deepEqual(Object.keys(r.records), ['Vela Long-Short Fund', 'Vela Unknown']);
    assert.deepEqual(r.report.duplicates, ['vela unknown']);
  });

  test('a name met twice keeps the first row with returns and is reported', () => {
    const r = readPaSheet('AIF', [AIF_HEAD, ['AIF', 'Vela  Twice', '', 1, null, null, null, null, null, null, null], ['AIF', 'Vela Twice', '', 2, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07], ['AIF', 'Vela Twice', '', 3, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09, 0.09]]);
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

describe('PMS/AIF performance slot words (D226 F1, F5, F10)', () => {
  test('the slot says the unit, the largest figure and what a missing AIF category means for tax', () => {
    const rows = [AIF_HEAD.filter((h) => h !== 'Category'), ['Vela No Category', '', 1, 0.01, 0.02, 0.03, 0.04, 0.05, 0.06, 0.07, null, null, null, null]];
    const m = loadPaPerformance(bytes([...liveLayout().slice(0, 1), ['AIF', rows]]), 'p.xlsx', X);
    assert.ok(!isMonitorError(m));
    const st = monitorSlotView('pms-aif', { fileName: 'p.xlsx', size: 1, loaded: m, error: null }, '31 Jul 2026').status;
    assert.match(st, /PMS returns read as fractions and shown as percent \(0\.153 shown as 15\.3%\); the largest is 31\.1%, Vela Emerging Leaders, 3 years\./);
    assert.match(st, /No category in the file or the embedded data: Vela No Category; the taxation section takes it as Category I or II unless the base file says Category III\./);
    assert.doesNotMatch(st, /\u2014|\u2013|was read/);
  });
});
