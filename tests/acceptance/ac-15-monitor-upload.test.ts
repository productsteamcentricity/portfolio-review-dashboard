// covers: AC-15 OD-11
// Acceptance case AC-15, the UPLOAD HALF ONLY (a PROOF piece: tests only, no app code). The monthly half of the row (the
// update path: "new sheet reported", "vintage dates updated", "upload path gives the same records as the update") is OUT of
// scope here: it belongs to M11, where the plan itself leaves it UNCLEAR, and nothing in this file claims it.
//
// The row, in the plan's words (docs/new-build/08-regression-test-plan.md, line 69; the fixtures of its lines 121 to 133):
//   "| AC-15 Updated MF and SIF Monitor | `ac-15-monitor-update.test.ts` | `monitor-m1`, `monitor-m2`, `sif-m2-moved-header` |
//    Update | Header drift tolerated; new sheet reported; ER as percent with values above 5% dropped and counted; vintage
//    dates updated; upload path gives the same records as the update (OD-11) | M11 (parsers in M2.3) |"
// The fixtures are built here, in memory, from tests/fixtures/make-monitors.ts (invented schemes; nothing is a vendor file):
// `sif-m2-moved-header` is sifMonitor() with its header row moved down and its columns reordered and re-spelled.
//
// What the upload path (ingest/load-monitor.ts loadMonitor, section 1's slots U-08 to U-10) does today, clause by clause:
//   1. Header drift tolerated (SIF Monitor): the header row is found anywhere in the first 20 rows (cells.ts findHeader: the
//      first row whose first cell contains "scheme name"), each column by its header text (trimmed, lower case) and its
//      listed spellings. PROVEN: the moved, reordered, re-spelled file gives the same record as the plain one. The first
//      column must stay "Scheme Name" and the "as on" text must stay in the first six rows: a drift of those two is not
//      tolerated (and not claimed).
//   2. New sheet reported: loadMonitor reads an extra sheet (its schemes are in the blocks and in the counts) but REPORTS
//      nothing about it: the result has no list of sheets read, new or unknown. EXPECTED GAP 1 (pinned below).
//   3. ER as percent, values above 5% dropped and counted (OD-11): the reader of the "Ratio" column
//      (ingest/vendor/monitor-expense.ts readMonitorExpense) does this, on a percent file and on a fraction file alike.
//      PROVEN at reader level. EXPECTED GAP 2: loadMonitor does not call it; the upload's result carries no expense ratio,
//      so through the upload path the clause is not reachable (nothing in app/src calls readMonitorExpense).
//   4. Wrong-slot files are refused naming both kinds: PROVEN (re-pointed: tests/unit/ingest/load-monitor.test.ts :104-129
//      holds the full matrix and the text of what was seen; two cases are repeated here, with the words asserted).
//   5. "Vintage dates updated", "upload path gives the same records as the update": the monthly half, left out.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { isMonitorError, loadMonitor, type LoadedMonitor, type MonitorSheetJS } from '../../app/src/ingest/load-monitor.ts';
import { EXPENSE_CAP, readMonitorExpense } from '../../app/src/ingest/vendor/monitor-expense.ts';
import { directMonitor, regularMonitor, sifMonitor, type Workbook } from '../fixtures/make-monitors.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';

const X = loadSheetJS() as unknown as MonitorSheetJS & { utils: Record<string, (...a: unknown[]) => unknown>; write(wb: unknown, o: Record<string, unknown>): ArrayBuffer };
function toBytes(w: Workbook): Uint8Array {
  const wb = X.utils['book_new']!();
  for (const n of w.names) X.utils['book_append_sheet']!(wb, X.utils['aoa_to_sheet']!(w.sheets[n] ?? [], { cellDates: true }), n);
  return new Uint8Array(X.write(wb, { type: 'array', bookType: 'xlsx', cellDates: true }));
}
const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));
const loaded = (kind: Parameters<typeof loadMonitor>[0], w: Workbook): LoadedMonitor => {
  const m = loadMonitor(kind, toBytes(w), 'monitor.xlsx', X);
  assert.ok(!isMonitorError(m), `${kind} was refused: ${isMonitorError(m) ? m.message : ''}`);
  return m;
};

// ---- clause 1: header drift (the fixture sif-m2-moved-header) ------------------------------------------------------------
/** sifMonitor() with its header row at row 6 (three extra rows above its old place), the columns after "Scheme Name" reordered, and three
 * headers re-spelled in forms the reader lists ("AUM (Cr)", "Since Incep", "Fund Manager 1") or that differ only in case and
 * spaces; one unknown column ("Rating") added. The data row follows its columns. */
function movedHeader(): Workbook {
  const w = sifMonitor();
  const rows = w.sheets['SIF'] as unknown[][];
  const head = rows[2]!;
  const data = rows[4]!;
  const category = rows[3]!;
  // the columns by their old index: 0 Scheme Name, 1 Category, 2 AUM, 3 1 Day, 4 1 Week, 5 1 Month, 6 3 Months, 7 Since Inception,
  // 8 Inception Date, 9 [Fund Manager 1], 10 Month End
  const order = [0, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
  const spell: Record<number, string> = { 2: 'AUM (Cr)', 7: 'Since Incep', 9: 'Fund Manager 1', 5: '  1 MONTH ' };
  const newHead = [...order.map((i) => spell[i] ?? head[i]), 'Rating'];
  const move = (r: unknown[]): unknown[] => [...order.map((i) => r[i]), 'A'];
  const moved: unknown[][] = [rows[0]!, rows[1]!, ['Vendor notice, not data'], [null], ['Another banner row'], newHead, category, move(data)];
  return { names: ['SIF'], sheets: { SIF: moved } };
}

describe('AC-15 upload (SIF Monitor): header drift tolerated', () => {
  test('the plain fixture reads the one scheme with the values worked out from its cells', () => {
    const m = loaded('sif', sifMonitor());
    // the fixture row: AUM 1534.97; 1 Day 0.1, 1 Week 0.5, 1 Month -4.9, 3 Months 2.25, Since Inception 3.5; inception 8 Jun
    // 2026; category "Equity Long-Short Fund"; manager "A. Manager"; "Month End" column "Alpha" (the fund house); as on 31 Oct 2026
    assert.equal(m.schemes, 1);
    assert.equal(m.date, '31 Oct 2026');
    assert.deepEqual(plain(m.blocks.SIF_PERF), {
      'Alpha Equity Long-Short Fund-Reg(G)': {
        type: 'sif', sheet: 'SIF', inception: '2026-06-08', aum: 1534.97, category: 'Equity Long-Short Fund', manager: 'A. Manager', amc: 'Alpha',
        r: { '1D': 0.1, '1W': 0.5, '1M': -4.9, '3M': 2.25, SI: 3.5 }, mcap: {},
      },
    });
  });

  test('the same file with its header row moved down, its columns reordered and re-spelled, and an unknown column added gives the same record', () => {
    const plainRead = loaded('sif', sifMonitor());
    const moved = movedHeader();
    // the fixture really is moved: the header is the 6th row, and the row at its old place (the 3rd) is a notice
    assert.equal((moved.sheets['SIF']![5] as unknown[])[0], 'Scheme Name');
    assert.equal((moved.sheets['SIF']![2] as unknown[])[0], 'Vendor notice, not data');
    const m = loaded('sif', moved);
    assert.equal(m.schemes, 1);
    assert.equal(m.date, '31 Oct 2026');
    assert.deepEqual(plain(m.blocks.SIF_PERF), plain(plainRead.blocks.SIF_PERF));
  });

  test('the limit of the tolerance: a header below row 20 is not found, and the file is refused as not a monitor, never read wrongly', () => {
    // findHeader looks at the first 20 rows (rows 0 to 19): 25 notice rows push the header out of sight
    const w = movedHeader();
    const rows = w.sheets['SIF'] as unknown[][];
    const far: unknown[][] = [rows[0]!, rows[1]!, ...Array.from({ length: 25 }, (_, i) => [`Notice ${i + 1}`]), ...rows.slice(5)];
    const r = loadMonitor('sif', toBytes({ names: ['SIF'], sheets: { SIF: far } }), 'far.xlsx', X);
    assert.ok(isMonitorError(r) && r.reason === 'not-a-monitor', JSON.stringify(r));
  });
});

// ---- clause 2: a new sheet ---------------------------------------------------------------------------------------------
describe('AC-15 upload (MF Monitor): an extra sheet', () => {
  const reg = regularMonitor();
  const extra: Workbook = {
    names: [...reg.names, 'Quark Growth Fund'],
    sheets: { ...reg.sheets, 'Quark Growth Fund': [['Home'], ['As on 2026-Nov-02'], ['Scheme Name', 'AUM (Cr.)', '1 Month', '1 Year', 'SINCE INCEPTION', 'Inception Date'], ['Gamma Quark Growth Fund-Reg(G)', 500, 1, 2, 3, '2016-01-01']] },
  };

  test('the extra sheet is read: one scheme more, with its own sheet name', () => {
    const before = loaded('mf-regular', reg);
    const after = loaded('mf-regular', extra);
    // by hand: the fixture's schemes are 2 (Flexi sheet) + 1 (Index) + 2 (Liquid) + 2 names new on the fourth sheet, whose third
    // name repeats one of the Flexi sheet's, so 7 distinct schemes; the extra sheet adds one new name: 8. Benchmarks stay 3.
    assert.equal(before.schemes, 7);
    assert.equal(after.schemes, 8);
    assert.equal(after.benchmarks, before.benchmarks);
    const gamma = (after.blocks.MF_PERF as Record<string, { sheet: string; aum: number | null; r: Record<string, number | null> }>)['Gamma Quark Growth Fund-Reg(G)']!;
    assert.deepEqual([gamma.sheet, gamma.aum, gamma.r['1M'], gamma.r['1Y'], gamma.r['SI']], ['Quark Growth Fund', 500, 1, 2, 3]);
  });

  test('EXPECTED GAP 1: nothing in the result reports that a sheet was new or unknown', () => {
    // The row wants a new sheet reported (the monthly half names it in the update's report; the upload's slot should say it
    // too). Today the result of loadMonitor is exactly kind, fileName, bytes, sha256, date, schemes, benchmarks and blocks:
    // no list of sheets read, no list of sheets not seen in the last issue, no warning. The only trace is the count that rose
    // and each scheme's own `sheet` field. Where it would change: LoadedMonitor and the end of loadMonitor in
    // app/src/ingest/load-monitor.ts (the parser's `stats` already counts sheets and is dropped there).
    const after = loaded('mf-regular', extra);
    assert.deepEqual(Object.keys(after).sort(), ['benchmarks', 'blocks', 'bytes', 'date', 'fileName', 'kind', 'schemes', 'sha256']);
    assert.doesNotMatch(JSON.stringify({ ...after, blocks: undefined }), /Quark Growth/);
  });
});

// ---- clause 3: the expense ratio -----------------------------------------------------------------------------------------
/** The Regular fixture's two sheets with a "Ratio" column, plus two rows on the Flexi sheet: "Delta" at exactly 5% and "Gamma"
 * at 7.5%. `fraction` writes every ratio as a fraction (1.5 becomes 0.015) instead of a percent number. The workbook is written
 * and read back through SheetJS as an uploaded file is. */
function withRatios(fraction: boolean): Workbook {
  const w = regularMonitor();
  const ratio = (v: number): number => (fraction ? v / 100 : v);
  const flexi = (w.sheets['Flexi Cap Fund'] as unknown[][]).map((r) => [...r]);
  const header = flexi.findIndex((r) => r[0] === 'Scheme Name');
  const c = flexi[header]!.indexOf('Ratio');
  assert.equal(c, 15, 'the Ratio column of the fixture');
  const extraRow = (name: string, v: number): unknown[] => { const r = new Array(17).fill(null) as unknown[]; r[0] = name; r[1] = 100; r[c] = ratio(v); return r; };
  // the fixture's own ratios are 1.5 and 1.2 (Flexi sheet) and 0.2 and 0.25 (Liquid sheet): as fractions
  flexi.forEach((r, i) => { if (i > header && typeof r[c] === 'number') r[c] = ratio(r[c] as number); });
  flexi.splice(header + 3, 0, extraRow('Delta Flexi Cap Fund-Reg(G)', 5), extraRow('Gamma Flexi Cap Fund-Reg(G)', 7.5));
  const liquid = (w.sheets['Liquid'] as unknown[][]).map((r) => [...r]);
  const lh = liquid.findIndex((r) => r[0] === 'Scheme Name');
  const lc = liquid[lh]!.indexOf('Ratio');
  liquid.forEach((r, i) => { if (i > lh && typeof r[lc] === 'number') r[lc] = ratio(r[lc] as number); });
  return { names: w.names, sheets: { ...w.sheets, 'Flexi Cap Fund': flexi, Liquid: liquid } };
}
const readBack = (w: Workbook) => {
  const wb = X.read(toBytes(w), { type: 'array', cellDates: true, cellNF: false, cellText: false, cellFormula: false });
  const aoa = (n: string): unknown[][] => X.utils.sheet_to_json(wb.Sheets[n], { header: 1, raw: true }) as unknown[][];
  return readMonitorExpense(wb.SheetNames, aoa as never);
};

describe('AC-15 upload (MF Monitor): the all-in expense ratio, percent or fraction (OD-11, KI-058)', () => {
  // By hand. Ratios of the file as percent numbers: Alpha Flexi 1.5, Beta Flexi 1.2, Delta 5, Gamma 7.5 (Flexi sheet); Alpha
  // Liquid 0.2, Beta Liquid 0.25 (Liquid sheet); the index row of the Liquid sheet has no ratio and is a benchmark anyway.
  // Positives sorted: 0.2, 0.25, 1.2, 1.5, 5, 7.5; median = (1.2 + 1.5) / 2 = 1.35, not below 0.05: the file states percent.
  // As fractions: 0.002, 0.0025, 0.012, 0.015, 0.05, 0.075. The cap is 5% = 0.05 and a value ABOVE it is dropped: 0.075 is,
  // 0.05 (exactly 5%) is not. So 5 are read and 1 is dropped, 0 not positive; 2 sheets have the column.
  // The same file written as fractions (0.015, 0.012, 0.05, 0.075, 0.002, 0.0025): median (0.012 + 0.015) / 2 = 0.0135,
  // below 0.05: the file states fractions; the same 5 are read, the same 1 dropped.
  const RECORDS = {
    'Alpha Flexi Cap Fund-Reg(G)': 0.015, 'Beta Flexi Cap Fund-Reg(G)': 0.012, 'Delta Flexi Cap Fund-Reg(G)': 0.05,
    'Alpha Liquid Fund-Reg(G)': 0.002, 'Beta Liquid Fund-Reg(G)': 0.0025,
  };

  test('the cap is 5%', () => assert.equal(EXPENSE_CAP, 0.05));

  test('a file stating percent numbers: read as fractions, the value above 5% dropped and counted, exactly 5% kept', () => {
    const e = readBack(withRatios(false));
    assert.equal(e.scale, 'percent');
    assert.deepEqual({ ...e.allIn }, RECORDS);
    assert.deepEqual(e.counts, { read: 5, droppedAboveCap: 1, droppedNotPositive: 0, sheetsWithColumn: 2 });
    assert.equal(e.allIn['Gamma Flexi Cap Fund-Reg(G)'], undefined, 'the 7.5% ratio is not in the records');
  });

  test('the same file stating fractions gives the same records and the same counts', () => {
    const e = readBack(withRatios(true));
    assert.equal(e.scale, 'fraction');
    assert.deepEqual({ ...e.allIn }, RECORDS);
    assert.deepEqual(e.counts, { read: 5, droppedAboveCap: 1, droppedNotPositive: 0, sheetsWithColumn: 2 });
  });

  test('EXPECTED GAP 2: the upload path does not read the ratio: its result has no expense record and nothing in the app calls the reader', () => {
    // The row wants ER as percent, above 5% dropped and counted, and the upload to give the same records as the update (OD-11).
    // The reader above does it; loadMonitor never calls it: LoadedMonitor has no expense field and `blocks` holds MF_PERF and
    // BENCH_RET only. (The ratio would also be a base ratio only from the Expense Ratio file: CLAUDE.md rule 3.) Where it would
    // change: the end of loadMonitor in app/src/ingest/load-monitor.ts and MonitorBlocks.
    const m = loaded('mf-regular', withRatios(false));
    assert.deepEqual(Object.keys(m.blocks).sort(), ['BENCH_RET', 'MF_PERF']);
    assert.ok(!JSON.stringify(m.blocks).includes('0.015'), 'no ratio figure in the blocks');
  });
});

// ---- clause 4: the wrong slot ------------------------------------------------------------------------------------------
describe('AC-15 upload: a file in the wrong slot is refused naming both kinds', () => {
  test('a SIF Monitor in the MF Monitor (Regular) slot, and an MF Monitor (Direct) in the Regular slot', () => {
    const sif = loadMonitor('mf-regular', toBytes(sifMonitor()), 'x.xlsx', X);
    assert.ok(isMonitorError(sif) && sif.reason === 'wrong-slot');
    assert.ok(sif.message.startsWith('this looks like a SIF Monitor, not an MF Monitor (Regular): pick it in the slot for a SIF Monitor;'), sif.message);
    const direct = loadMonitor('mf-regular', toBytes(directMonitor()), 'x.xlsx', X);
    assert.ok(isMonitorError(direct) && direct.reason === 'wrong-slot');
    assert.ok(direct.message.startsWith('this looks like an MF Monitor (Direct), not an MF Monitor (Regular): pick it in the slot for an MF Monitor (Direct);'), direct.message);
  });

  test('an MF Monitor (Regular) in the SIF slot', () => {
    const r = loadMonitor('sif', toBytes(regularMonitor()), 'x.xlsx', X);
    assert.ok(isMonitorError(r) && r.reason === 'wrong-slot');
    assert.ok(r.message.startsWith('this looks like an MF Monitor (Regular), not a SIF Monitor: pick it in the slot for an MF Monitor (Regular);'), r.message);
  });
});
