// covers: AC-19 BR-13.3 BR-13.4
// Acceptance case AC-19, extreme values, as far as the Review Only build has the parts: one synthetic family "extremes" through
// the real store (base file, IRR file, the month's monitors, a one-line PMS statement and a Screener pack), its screen
// view-models of every section, the full deck of the picker, section 2's slide and the workbook; then a family of one holding
// and a family of 150 holdings (the deck's paging). The run and the readers: tests/helpers/full-review.ts over W-86's
// tests/helpers/two-families.ts. Every Office file is read as zip/XML, never by Excel or PowerPoint.
//
// The documents' words:
//   docs/new-build/08-regression-test-plan.md, row AC-19:
//     "| AC-19 Extreme values | `ac-19-extreme-values.test.ts` | `extremes` (zero CMV rows, negative gains, 1,000% XIRR, tiny
//      holdings, huge AUM change, ER of 30%) | Full review | No NaN or Infinity in any output; outliers flagged with source kept;
//      invalid records excluded with reasons without corrupting valid totals; deck pagination holds | M13 |"
//   the fixture table: "| `extremes` | edge values | AC-19 |"
//   docs/new-build/05-feature-parity-matrix.md:
//     "| BR-13.3 | Outlier checks (six sigma where meaningful); keep source; review required | `engine/validate/outliers.ts` |
//      `acceptance/ac-19` | not started |"
//     "| BR-13.4 | Missing data, duplicates, conflicting names, incomplete benchmarks, partial look-through, invalid denominators,
//      unexpected categories, incomplete lots, stale data, inconsistent workbooks, overflow handled | validation catalogue |
//      `acceptance/ac-11`, `ac-12`, `ac-18`, `ac-19` | not started |"
//     "| AC-19 | Extreme values | `acceptance/ac-19-extreme-values.test.ts` | not started |"
//
// NOT TESTABLE YET (the part is not built; never counted as passed): "huge AUM change" (no previous review to compare with);
// "ER of 30%" (no expense ratio is read: cost analysis C-25 is not built); "outliers flagged": the robust-z checks of
// engine/validate/catalogue-2.ts are built but the store does not run them, and the extreme-XIRR and tiny-holding checks are
// left unregistered for want of a documented threshold (UNREGISTERED_CHECKS). What is asserted of that clause is the "source
// kept" half: the 1,000% and -99.9% figures are printed as read, with their provenance, never clipped.
//
// Hand-worked known answers (rupees; the file is in rupee columns, the review shows Crore):
//   holding                       client  CMV               invested          base XIRR
//   EXT Zero Value Fund           One                 0            1,00,000     10
//   EXT Negative Gain Fund        One         15,00,000           20,00,000     10
//   EXT Tiny Fund                 One                 1                   1     10
//   EXT Huge Fund                 Two    5,00,00,00,000      4,00,00,00,000     10   (Rs 500 crore beside Rs 1)
//   EXT Rocket Fund               One         11,00,000            1,00,000   1000
//   EXT Wipeout Fund              One             1,000           10,00,000  -99.9
//   EXT Flat Fund                 One         10,00,000           10,00,000      0
//   EXT Unknown Return Fund       One         30,00,000           25,00,000  blank
//   EXT Invalid Value Fund        One              "NA"            7,00,000     10   (invalid: excluded, OD-8)
//   EXT Single Line PMS (PMS)     Two      5,00,00,000         4,00,00,000     10
//   MF_NAME (large cap)           One      2,00,00,000         1,50,00,000     10
//   MF2_NAME (flexi cap)          Two      1,00,00,000         1,20,00,000     10
//   Valid CMV: 5,000,000,000 + 50,000,000 + 20,000,000 + 10,000,000 + 3,000,000 + 1,500,000 + 1,100,000 + 1,000,000 + 1,000
//              + 1 + 0 = 5,086,601,001 = 508.6601001 Cr (the invalid row's 9,99,999 is in no total: 508.6700999 would be wrong).
//   Valid invested: 4,000,000,000 + 40,000,000 + 15,000,000 + 12,000,000 + 2,500,000 + 2,000,000 + 1,000,000 + 1,000,000
//              + 100,000 + 100,000 + 1 = 4,073,700,001 = 407.3700001 Cr. Gain 101.2901 Cr.
//   Client One: 2,00,00,000 + 30,00,000 + 15,00,000 + 11,00,000 + 10,00,000 + 1,000 + 1 + 0 = 2,66,01,001 = 2.6601001 Cr;
//   Client Two: 500 + 5 + 1 = 506 Cr; together 508.6601001.
//   Weights: Rs 1 / 5,086,601,001 = 0.00000002% and Rs 1,000 = 0.00002%: both print "0.00%", never "-0.00%" or "%".
//   IRR file (actual/365): Rocket -10,000 on 30 Sep 2025 and 1,10,000 on 30 Sep 2026 (365 days): 11^1 - 1 = 1,000%; Wipeout
//   -10,000 and 10: 0.001 - 1 = -99.9%.
//   One-holding family: EXT Solo Fund 12,34,567 (0.1234567 Cr), invested 10,00,000 (0.1 Cr).
//   150-holding family: holding k (1..150) CMV 1,00,000 k, invested 90,000 k: CMV 1,00,000 x 11,325 = 113.25 Cr, invested
//   90,000 x 11,325 = 101.925 Cr (1 + ... + 150 = 150 x 151 / 2 = 11,325).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Value } from '../../app/src/model/value.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { MF_NAME, MF2_NAME, xlsxOf } from '../helpers/two-families.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { closeTo } from '../helpers/formula-eval.ts';
import { SOA_HEADER, soaRow } from '../fixtures/make-client-uploads.ts';
import { FUND_HEADER, dateCell, fundRow, toWorkbook } from '../fixtures/make-irr-files.ts';
import { baseWith, badSeen, rawPartHits, runFamily, seenOf, type FamilyRun } from '../helpers/full-review.ts';
import { MISSING_MARKER } from '../../app/src/config/formats.ts';
import { CHROME } from '../../app/src/exports/pptx/chrome.ts';
import { CONTENT_AREA } from '../../app/src/exports/pptx/fit.ts';
import { UNREGISTERED_CHECKS } from '../../app/src/engine/validate/catalogue-2.ts';

const ONE = 'EXT Client One';
const TWO = 'EXT Client Two';
const DIST = 'EXT Distributor';
const row = (name: string, mv: number, invested: number, o: Partial<BookRow> = {}): BookRow =>
  bookRow({ name, asset: 'Equity', mv, invested, client: ONE, dist: DIST, folio: `EXT-${name.replace(/\W/g, '').slice(3, 12)}`, ...o });

const EXTREMES: BookRow[] = [
  row('EXT Zero Value Fund', 0, 100000),
  row('EXT Negative Gain Fund', 1500000, 2000000),
  row('EXT Tiny Fund', 1, 1),
  row('EXT Huge Fund', 5000000000, 4000000000, { client: TWO }),
  row('EXT Rocket Fund', 1100000, 100000, { xirr: 1000 }),
  row('EXT Wipeout Fund', 1000, 1000000, { xirr: -99.9 }),
  row('EXT Flat Fund', 1000000, 1000000, { xirr: 0 }),
  row('EXT Unknown Return Fund', 3000000, 2500000),
  row('EXT Invalid Value Fund', 999999, 700000),
  row('EXT Single Line PMS', 50000000, 40000000, { product: 'PMS', client: TWO }),
  row(MF_NAME, 20000000, 15000000),
  row(MF2_NAME, 10000000, 12000000, { client: TWO }),
];
/** Row 7 (Unknown Return) has a blank XIRR; row 8 (Invalid Value) the market value "NA". */
const EXTREMES_BASE = baseWith(EXTREMES, { 7: { 'XIRR (%)': null }, 8: { 'Market Value (₹)': 'NA' } });
const X = loadSheetJS();
const EXTREMES_IRR = toWorkbook(X, [{ name: 'SI Xirr', rows: [
  FUND_HEADER,
  fundRow(ONE, 'EXT Rocket Fund', 'EXT-RocketFun', 'Equity', dateCell(2025, 9, 30), 'Purchase', null, 10, -10000, DIST),
  fundRow(ONE, 'EXT Rocket Fund', 'EXT-RocketFun', 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, 110000, DIST),
  fundRow(ONE, 'EXT Wipeout Fund', 'EXT-WipeoutFu', 'Equity', dateCell(2025, 9, 30), 'Purchase', null, 10, -10000, DIST),
  fundRow(ONE, 'EXT Wipeout Fund', 'EXT-WipeoutFu', 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, 10, DIST),
] }]);
/** The PMS statement: one line of 100%. */
const ONE_LINE_SOA = xlsxOf(['Statement'], { Statement: [SOA_HEADER, soaRow({ scheme: 'EXT Single Line PMS', company: 'EXT Only Company Ltd.', hold: 100, sector: 'Bank', mcap: 'Large Cap' })] });

const CR = 1e7;
const v = (x: Value<number>, what: string): number => { assert.equal(x.kind, 'value', `${what} is present`); return (x as { v: number }).v; };
const near = (a: number, b: number, what: string): void => assert.ok(closeTo(a, b), `${what}: ${a} is not ${b}`);

/** The three outputs hold no forbidden text, no empty percent sign and no number that is not finite. Today's one exception is
 * listed in `expected` by where it is and what it holds (EXPECTED GAP, below). */
function assertClean(r: FamilyRun, what: string, expected: (where: string) => boolean = () => false): void {
  const bad = badSeen(seenOf(r));
  assert.deepEqual(bad.filter((b) => !expected(b)), [], `${what}: forbidden text on a screen, slide or sheet`);
  assert.deepEqual(rawPartHits(r), [], `${what}: forbidden text in an XML part`);
}

const CONTENT_BOTTOM = CONTENT_AREA.y + CONTENT_AREA.h;
/** The bottom of every table on every slide: above the footnote line (CHROME.footnote.y), and a holdings table inside the
 * content area; a row is the row height the slide declares. */
function tableBottoms(r: FamilyRun): Array<{ slide: number; name: string; bottom: number; rows: number }> {
  return r.fullInv.slides.flatMap((s) => s.tables.map((t) => ({ slide: s.index, name: t.name, bottom: t.y + t.rows.reduce((a, x) => a + x.h, 0), rows: t.rows.length })));
}
const titleOf = (r: FamilyRun, i: number): string => r.fullInv.slides[i]!.shapes.find((x) => x.name === 'chrome title')?.text ?? '';

describe('AC-19 extremes: a full review of the edge values', () => {
  const run = runFamily({ baseName: 'ext-family.xlsx', base: EXTREMES_BASE, irr: EXTREMES_IRR, soa: ONE_LINE_SOA, pack: true });

  test('no NaN, Infinity, undefined, null, [object, -0.00 or an empty percent sign on any screen, slide, note or cell', async () => {
    const r = await run;
    // the scanner's positive control: each kind of bad output is found, and a true 0.00% is not
    const control = badSeen([{ where: 'a', text: '-0.00%' }, { where: 'b', num: Number.NaN }, { where: 'c', text: '%' }, { where: 'd', text: 'Infinity%' },
      { where: 'e', text: 'undefined' }, { where: 'f', text: '[object Object]' }, { where: 'g', text: '—%' }, { where: 'h', text: '0.00%' }]);
    assert.deepEqual(control.map((x) => x[0]), ['a', 'b', 'c', 'd', 'e', 'f', 'g']);
    assert.ok(seenOf(r).length > 1000, 'the screens, the two decks and the workbook were read');
    // CR-0038 and CR-0039 together: no slide of this deck keeps slide notes any more
    assert.ok(r.fullInv.slides.length >= 5);
    assert.deepEqual(r.fullInv.slides.filter((s) => s.notes !== '').map((s) => s.index), [], 'slides with notes');
    assertClean(r, 'extremes');
    // W-106 (KI-436): the Audit Log's Detail leaves a null key out (app/src/exports/xlsx/sheets/audit-log.ts detailText): the
    // High result acknowledged without a reference is there, with its decision, and no "reference" key and no word "null".
    const ack = r.book.cells.filter((c) => c.at.startsWith('Audit Log!') && typeof c.v === 'string' && c.v.includes('decision=acknowledged')).map((c) => String(c.v));
    assert.ok(ack.length >= 1, 'an acknowledged High result is in the Audit Log');
    for (const d of ack) {
      assert.ok(!/\breference=/.test(d) && !/\bnull\b/.test(d), `no null key in the Detail: ${d}`);
      assert.match(d, /\bruleId=\S/);
    }
  });

  test('the invalid row is excluded with its reason and is in no total; every total is the hand-worked sum of the valid rows', async () => {
    const { state: s, screen } = await run;
    const t = s.review!.totals;
    near(v(t.cmv, 'CMV'), 5086601001 / CR, 'total CMV (Cr)');
    near(v(t.invested, 'invested'), 4073700001 / CR, 'total invested (Cr)');
    near(v(t.gain, 'gain'), (5086601001 - 4073700001) / CR, 'gain (Cr)');
    assert.deepEqual([t.counts.included, t.counts.excluded], [11, 1]);
    // the reason, on the import report of section 1 and as a Warning that names the holding
    const rep = screen['s1ImportReport'] as { excluded: Array<{ name: string; reason: string }> };
    assert.deepEqual(rep.excluded.map((x) => [x.name, x.reason]), [['EXT Invalid Value Fund', 'no market value']]);
    const issue = s.review!.issues.find((i) => i.ruleId === 'base-file.no-market-value');
    assert.ok(issue && issue.severity === 'Warning' && JSON.stringify(issue).includes('EXT Invalid Value Fund'), 'a Warning names the excluded holding');
    assert.deepEqual(s.review!.gate, { blocking: 0, highOpen: 0, canExport: true, reasons: [] });
    assert.ok(s.review!.issues.some((i) => i.ruleId === 'reconcile.passed'), 'the reconciliation passes with the extremes');
    // the clients' totals (the overview's client matrix)
    const cols = s.vm!.matrices.client.columns;
    near(v(cols.find((c) => c.label === ONE)!.cmv.value, ONE), 26601001 / CR, 'Client One CMV');
    near(v(cols.find((c) => c.label === TWO)!.cmv.value, TWO), 506, 'Client Two CMV');
    // the grand total row of the screen's holdings (section 5) and of the overview
    near(v(s.vm!.allocation.rows.find((x) => x.kind === 'total')!.cmv.value, 'Grand Total'), 5086601001 / CR, 'Grand Total CMV');
    const hv = screen['s5Holdings'] as { clients: Array<{ title: string; rows: Array<{ level: string; name: string; cells: Record<string, { text: string }> }> }> };
    assert.ok(!JSON.stringify(hv).includes('EXT Invalid Value Fund'), 'the excluded holding is in no holdings table');
    assert.equal(hv.clients.find((c) => c.title === ONE)!.rows.find((x) => x.level === 'grand')!.cells['cmv']!.text, '2.66');
    assert.equal(hv.clients.find((c) => c.title === TWO)!.rows.find((x) => x.level === 'grand')!.cells['cmv']!.text, '506.00');
  });

  test('the workbook: the holdings as loaded are the valid rows; their market values add up to the total; the invalid row is in no sum', async () => {
    const r = await run;
    const wb = readXlsx(r.files.book.bytes);
    const held = sheetTable(sheetByName(wb, 'Holdings (as loaded)'));
    const name = held[0]!.indexOf('Instrument Name');
    const j = held[0]!.indexOf('Current Market Value (Cr.)');
    assert.ok(name >= 0 && j >= 0, 'Instrument Name and the CMV column in Crore');
    const body = held.slice(1).filter((x) => typeof x[name] === 'string' && x[name] !== '');
    const sum = body.reduce((a, x) => a + (typeof x[j] === 'number' ? x[j] : 0), 0);
    near(sum, 5086601001 / CR, 'the CMV column adds up to the total');
    const invalid = body.filter((x) => x[name] === 'EXT Invalid Value Fund');
    assert.ok(invalid.every((x) => x[j] === null), 'the invalid row, if listed, has no market value cell');
    // the excluded holding's own value is nowhere in the workbook as a number
    assert.ok(!r.book.cells.some((c) => typeof c.v === 'number' && (closeTo(c.v, 999999 / CR) || c.v === 999999)), 'the invalid value is in no cell');
    assert.ok(wb.sheets.length >= 8, 'the workbook opens through the project\'s reader, every sheet');
  });

  test('a missing return prints the missing mark, never 0; a return of 0 prints 0.00%; 1,000% and -99.9% are printed as read, with their source', async () => {
    const { screen, state: s } = await run;
    assert.equal(MISSING_MARKER, '—');
    const hv = screen['s5Holdings'] as { clients: Array<{ title: string; rows: Array<{ name: string; cells: Record<string, { text: string; footnoteStatus: string | null }> }> }> };
    const cell = (n: string, c: string): { text: string; footnoteStatus: string | null } => hv.clients.flatMap((x) => x.rows).find((x) => x.name === n)!.cells[c]!;
    assert.deepEqual(cell('EXT Unknown Return Fund', 'xirr'), { ...cell('EXT Unknown Return Fund', 'xirr'), text: MISSING_MARKER });
    assert.ok(cell('EXT Unknown Return Fund', 'xirr').footnoteStatus !== null, 'the missing mark names its status');
    assert.equal(cell('EXT Flat Fund', 'xirr').text, '0.00%');
    assert.equal(cell('EXT Rocket Fund', 'xirr').text, '1,000.00%');
    assert.equal(cell('EXT Wipeout Fund', 'xirr').text, '-99.90%');
    for (const n of ['EXT Tiny Fund', 'EXT Wipeout Fund', 'EXT Zero Value Fund']) assert.equal(cell(n, 'allocation').text, '0.00%', `${n}: a weight that rounds to 0.00%`);
    assert.equal(cell('EXT Zero Value Fund', 'cmv').text, '0.00');
    assert.equal(cell('EXT Negative Gain Fund', 'gain').text, '-0.05');
    // the IRR file's figures (section 5, the returns tree): computed, kept with their method, never clipped
    const tree = (s.irr.vm!.scopes.find((x) => x.key === 'family') ?? s.irr.vm!.scopes[0]!).tree as unknown as Array<{ label: string; fund: { value: Value<number>; display: { text: string } } }>;
    const fund = (n: string): { value: Value<number>; display: { text: string } } => tree.find((x) => x.label === n)!.fund;
    near(v(fund('EXT Rocket Fund').value, 'Rocket XIRR'), 1000, 'Rocket XIRR (%)');
    near(v(fund('EXT Wipeout Fund').value, 'Wipeout XIRR'), -99.9, 'Wipeout XIRR (%)');
    assert.deepEqual([fund('EXT Rocket Fund').display.text, fund('EXT Wipeout Fund').display.text], ['1,000.00%', '-99.90%']);
    for (const n of ['EXT Rocket Fund', 'EXT Wipeout Fund']) {
      const prov = (fund(n).value as { prov: { sources: string[]; method: string } }).prov;
      assert.ok(prov.sources.length === 1 && /IRR file/.test(prov.method), `${n}: the source and the method are kept`);
    }
    // the workbook: the missing return is a blank cell, never 0 (Holdings (as loaded), XIRR column)
    const held = sheetTable(sheetByName(readXlsx((await run).files.book.bytes), 'Holdings (as loaded)'));
    const x = held[0]!.findIndex((h) => typeof h === 'string' && /^XIRR/.test(h));
    const at = (n: string): unknown => held.find((r) => r[held[0]!.indexOf('Instrument Name')] === n)?.[x];
    assert.ok(x >= 0);
    assert.equal(at('EXT Unknown Return Fund'), null, 'the missing XIRR is a blank cell');
    assert.equal(at('EXT Flat Fund'), 0, 'the XIRR of 0 is the number 0');
    assert.equal(at('EXT Rocket Fund'), 1000);
  });

  test('the one-line statement (100%) and the Screener pack\'s missing return reach the review without a forbidden text', async () => {
    const { state: s, screen } = await run;
    assert.ok(s.clientUploads.soa?.loaded, 'the one-line statement is in use');
    assert.ok(JSON.stringify(screen['s4Lookthrough']).includes('EXT Only Company Ltd.'), 'its one company is on section 4');
    assert.ok(s.screener.stored?.current != null, 'the pack is stored');
  });

  test('outliers: the checks are not run today (not testable yet); the unregistered checks are the two AC-19 names', () => {
    // Not testable yet: the part is not built. Asserted only so that the day the store runs them, this test is revisited.
    assert.deepEqual(UNREGISTERED_CHECKS.map((c) => c.ruleId), ['validate.extreme-xirr', 'validate.tiny-holdings']);
  });
});

describe('AC-19 one holding, and 150 holdings (the deck\'s paging)', () => {
  test('a family of one holding: its total, its 100.00% weight, every output clean', async () => {
    const r = await runFamily({ baseName: 'ext-solo.xlsx', base: baseWith([row('EXT Solo Fund', 1234567, 1000000)]) });
    near(v(r.state.review!.totals.cmv, 'CMV'), 0.1234567, 'CMV');
    near(v(r.state.review!.totals.invested, 'invested'), 0.1, 'invested');
    const hv = r.screen['s5Holdings'] as { clients: Array<{ rows: Array<{ name: string; cells: Record<string, { text: string }> }> }> };
    assert.equal(hv.clients.length, 1);
    assert.equal(hv.clients[0]!.rows.find((x) => x.name === 'EXT Solo Fund')!.cells['allocation']!.text, '100.00%');
    assertClean(r, 'one holding');
    for (const t of tableBottoms(r)) assert.ok(t.bottom <= CHROME.footnote.y, `slide ${t.slide} ${t.name} ends at ${t.bottom}`);
  });

  test('a family of 150 holdings: the holdings slide pages; every table ends above the footnote; each holding once; outputs clean', async () => {
    const book = Array.from({ length: 150 }, (_, k) => row(`EXT Paging Fund ${k + 1}`, 100000 * (k + 1), 90000 * (k + 1)));
    const r = await runFamily({ baseName: 'ext-paging.xlsx', base: baseWith(book), scopeClient: ONE });
    near(v(r.state.review!.totals.cmv, 'CMV'), 113.25, 'CMV');
    near(v(r.state.review!.totals.invested, 'invested'), 101.925, 'invested');
    const holdings = r.fullInv.slides.map((s, i) => ({ s, title: titleOf(r, i) })).filter((x) => /^PORTFOLIO HOLDINGS: .* \(\d+\/\d+\)$/.test(x.title));
    assert.ok(holdings.length >= 2, `the holdings slide is paged: ${holdings.map((x) => x.title).join(', ')}`);
    holdings.forEach((x, i) => assert.ok(x.title.endsWith(` (${i + 1}/${holdings.length})`), x.title));
    for (const t of tableBottoms(r)) assert.ok(t.bottom <= CHROME.footnote.y, `slide ${t.slide} ${t.name} ends at ${t.bottom}, below the footnote line ${CHROME.footnote.y}`);
    for (const { s } of holdings) for (const t of s.tables) assert.ok(t.y + t.rows.reduce((a, x) => a + x.h, 0) <= CONTENT_BOTTOM + 0.05, `slide ${s.index}: the holdings table ends above ${CONTENT_BOTTOM}`);
    // CR-0039: 150 funds of one category do not all fit a cell of "How Many Funds Do the Same Job": it names what fits, and how many more
    assert.ok(r.fullInv.slides.some((s) => s.tables.some((t) => t.name === 'C-45 table' && t.rows.some((x) => / and \d+ more$/.test(x.cells[2]!.text)))));
    const names = holdings.flatMap(({ s }) => s.tables.flatMap((t) => t.rows.map((x) => x.cells[0]?.text ?? ''))).filter((n) => n.startsWith('EXT Paging Fund'));
    assert.equal(names.length, 150, 'each holding once across the pages');
    assert.equal(new Set(names).size, 150);
    assertClean(r, '150 holdings');
    // the workbook: the client's sheet lists the 150 holdings
    const sheet = sheetTable(sheetByName(readXlsx(r.files.book.bytes), ONE));
    assert.equal(sheet.flat().filter((x) => typeof x === 'string' && x.startsWith('EXT Paging Fund')).length, 150);
  });
});
