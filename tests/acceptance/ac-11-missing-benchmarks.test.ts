// covers: AC-11 BR-13.4 KI-073
// Acceptance case AC-11, missing benchmarks, as far as today's build has the parts (a PROOF piece: tests only, no app code).
// The fixture `bench-gaps` does not exist as a file: it is built here, in memory, as an invented family that goes through the
// real store as an analyst would (tests/helpers/full-review.ts runFamily over the invented monitors of tests/fixtures/
// make-monitors.ts and an IRR file of two instruments): the base file, the month's monitors, the IRR file, then the full deck,
// section 2's slide and the workbook. Office files are read as zip/XML only.
//
// The row, in the plan's words (docs/new-build/08-regression-test-plan.md, line 65):
//   "| AC-11 Missing benchmarks | `ac-11-missing-benchmarks.test.ts` | `bench-gaps` | Performance and returns | Missing series
//    shown as a status with a footnote (never an all-dash row, KI-073); OD-7 "no benchmark" categories footnoted; comparisons
//    excluded on both sides (OD-4) | M3 |"
// BR-13.4 (docs/new-build/05-feature-parity-matrix.md, line 410) is the business rule behind it; KI-073 is the legacy defect
// (a benchmark row of dashes). The three clauses, and where each is found today:
//   1. A benchmark the table names whose series the month's data lacks (engine/returns/performance.ts groupsOf and buildBucket:
//      the name goes to `missingBenchmarks`, no row is made). Screen (views/performance.ts), deck (C-22) and workbook
//      (Performance sheet) each print it as a status: "Benchmark returns not in the data, so not shown: <name> (<group>)." on
//      the screen and the slide footnote, a Note row "Benchmark returns not in the data, so not shown: <name>."
//      with the status NOT AVAILABLE IN SUPPLIED DATA in the sheet. Never a row of dashes.
//   2. A category the table names no benchmark for (OD-7: balanced advantage here): "No benchmark is named yet for <category>."
//      on the screen and the slide; "No benchmark is named yet for this category (OD-7)." in the sheet.
//   3. A category label the table does not recognise: "The category <label> was not recognised, so no benchmark is shown for it."
//      (the same words on the screen, the slide and the sheet's Note row, which says "The category was not recognised ...").
//   4. "Comparisons excluded on both sides (OD-4)": here "OD-4" is the IRR reconciliation (docs/new-build/03-architecture.md
//      line 268 and engine/returns/scope.ts: "an instrument whose benchmark flows give no rate is excluded from both sides and
//      listed"). The fund-versus-benchmark comparison per category (the Observations line "<fund> 1Y: x% against <benchmark>
//      y%") is the other comparison: it is made only where a benchmark row exists.
//
// The family (invented; rupees; the two funds of the Equity group and the three of the others are the invented schemes of the
// monitor fixtures, and "Aditya Birla SL Large Cap Fund-Reg(G)" is the public scheme name W-86's families use, which no
// monitor carries, so its row is "not matched to reference data"):
//   holding                          category                  asset   CMV (rupees)
//   MF_NAME                          Large Cap Fund            Equity  2,50,00,000   not in the monitors (unmatched)
//   Alpha Flexi Cap Fund-Reg(G)      Flexi Cap Fund            Equity     90,00,000   benchmark Nifty 500 - TRI named, its series is not in the monitors
//   Alpha Liquid Fund-Reg(G)         Liquid Fund               Debt       60,00,000   benchmark CRISIL Liquid Debt Index IS in the monitors (the control)
//   Beta Flexi Cap Fund-Reg(G)       Balanced Advantage Fund   Hybrid     60,00,000   OD-7: no benchmark named
//   Beta Liquid Fund-Reg(G)          Quark Mystery Fund        Equity     60,00,000   a label the table does not know
// IRR file (actual/365): MF_NAME -2,00,00,000 on 11 Mar 2024 and +2,50,00,000 on 30 Sep 2026, its benchmark -2,00,00,000 and
// +2,40,00,000 on the same days (valid); Alpha Flexi -1,50,00,000 and +1,95,00,000 on the same days, its benchmark flows ONLY
// the outflow -1,50,00,000 (one sign: no rate exists, so the instrument is invalid on the benchmark side).
//   Days 11 Mar 2024 to 30 Sep 2026: to 11 Mar 2026 is 365 + 365 = 730 (29 Feb 2024 is before the start); 11 Mar to 30 Sep is
//   20 (the rest of March) + 30 + 31 + 30 + 31 + 31 + 30 = 203; 933 in all.
//   Fund XIRR of MF_NAME: 1.25^(365/933) - 1 = 9.12%; its benchmark 1.20^(365/933) - 1 = 7.39% (AC-03's known answers).
//   Alpha Flexi on its own would be 1.30^(365/933) - 1 = 10.81% (ln 1.3 = 0.262364; x 0.391211 = 0.102640; e^0.102640 = 1.10810).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { PerformanceVM } from '../../app/src/views/performance.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { MF_NAME } from '../helpers/two-families.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { closeTo } from '../helpers/formula-eval.ts';
import { FUND_HEADER, BENCH_HEADER, dateCell, fundRow, toWorkbook } from '../fixtures/make-irr-files.ts';
import { baseWith, runFamily, seenOf, type FamilyRun } from '../helpers/full-review.ts';
import { MISSING_MARKER } from '../../app/src/config/formats.ts';
import { STATUS } from '../../app/src/model/status.ts';

// ---- the family `bench-gaps` ---------------------------------------------------------------------------------------------
const ONE = 'ACB Client One';
const ADV = 'ACB Adviser North';
const FLEXI = 'Alpha Flexi Cap Fund-Reg(G)';
const row = (name: string, asset: string, mv: number, o: Partial<BookRow>): BookRow => bookRow({ name, asset, mv, invested: mv * 0.8, client: ONE, dist: ADV, ...o });
const BOOK: BookRow[] = [
  row(MF_NAME, 'Equity', 25000000, { amc: 'ACB North Mutual Fund', folio: 'ACB-F001', cat: 'Large Cap Fund' }),
  row(FLEXI, 'Equity', 9000000, { amc: 'ACB East Mutual Fund', folio: 'ACB-F002', cat: 'Flexi Cap Fund' }),
  row('Alpha Liquid Fund-Reg(G)', 'Debt', 6000000, { amc: 'ACB South Mutual Fund', folio: 'ACB-F003', cat: 'Liquid Fund' }),
  row('Beta Flexi Cap Fund-Reg(G)', 'Hybrid', 6000000, { amc: 'ACB West Mutual Fund', folio: 'ACB-F004', cat: 'Balanced Advantage Fund' }),
  row('Beta Liquid Fund-Reg(G)', 'Equity', 6000000, { amc: 'ACB West Mutual Fund', folio: 'ACB-F005', cat: 'Quark Mystery Fund' }),
];
const IRR = toWorkbook(loadSheetJS(), [
  { name: 'SI Xirr', rows: [FUND_HEADER,
    fundRow(ONE, MF_NAME, 'ACB-F001', 'Equity', dateCell(2024, 3, 11), 'Purchase', null, 50, -20000000, ADV),
    fundRow(ONE, MF_NAME, 'ACB-F001', 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, 25000000, ADV),
    fundRow(ONE, FLEXI, 'ACB-F002', 'Equity', dateCell(2024, 3, 11), 'Purchase', null, 50, -15000000, ADV),
    fundRow(ONE, FLEXI, 'ACB-F002', 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, 19500000, ADV),
  ] },
  { name: 'SI Bmxirr', rows: [BENCH_HEADER,
    [ONE, MF_NAME, 'Equity', 'Mutual Funds', dateCell(2024, 3, 11), 'ACB Sample Index', -20000000],
    [ONE, MF_NAME, 'Equity', 'Mutual Funds', dateCell(2026, 9, 30), 'ACB Sample Index', 24000000],
    [ONE, FLEXI, 'Equity', 'Mutual Funds', dateCell(2024, 3, 11), 'ACB Sample Index', -15000000],
  ] },
]);

let memo: Promise<FamilyRun> | null = null;
const family = (): Promise<FamilyRun> => (memo ??= runFamily({ baseName: 'acb-family.xlsx', base: baseWith(BOOK), irr: IRR }));

// ---- the sentences each clause prints ------------------------------------------------------------------------------------
// KI-480 (D63): the Large Cap group, left off the table (its only fund is unmatched), still gives its missing series
const MISSING_SERIES = 'Benchmark returns not in the data, so not shown: Nifty 100 - TRI (Large Cap Funds) and Nifty 500 - TRI (Diversified Funds).';
const NOT_NAMED = 'No benchmark is named yet for Balanced Advantage Fund.';
const NOT_RECOGNISED = 'The category Quark Mystery Fund was not recognised, so no benchmark is shown for it.';
// W-115c (D126 (5), the Moderator's decision under the owner's delegation of 10 Dec 2026; he can overturn it): the slide's one
// sentence for a category with no benchmark named or not recognised; the screen and the sheet keep the two reasons.
const DECK_NOT_NAMED = 'No benchmark is shown for the category Balanced Advantage Fund.';
const DECK_NOT_RECOGNISED = 'No benchmark is shown for the category Quark Mystery Fund.';
const SHEET_MISSING_SERIES = 'Benchmark returns not in the data, so not shown: Nifty 500 - TRI.';
const SHEET_NOT_NAMED = 'No benchmark is named yet for this category.';
const SHEET_NOT_RECOGNISED = 'The category was not recognised, so no benchmark is shown for it.';
const OD4 = `1 instrument is left out of both the fund and the benchmark figures because its benchmark flows are not valid: ${FLEXI} (${ONE}), the benchmark flows give no rate (one-sign).`;

type Table = Array<Array<unknown>>;
const sheet = (r: FamilyRun, name: string): Table => sheetTable(sheetByName(readXlsx(r.files.book.bytes), name)) as Table;
const col = (t: Table, re: RegExp): number => { const j = t[0]!.findIndex((h) => typeof h === 'string' && re.test(h)); assert.ok(j >= 0, `a column ${re}`); return j; };
const perfSlides = (r: FamilyRun) => r.fullInv.slides.filter((s) => s.shapes.some((x) => x.name === 'chrome title' && x.text === 'PERFORMANCE'));
const footnotes = (r: FamilyRun): string[] => perfSlides(r).map((s) => s.shapes.find((x) => x.name === 'chrome footnote')!.text);
const bucket = (vm: PerformanceVM, key: string) => vm.buckets.find((b) => b.key === key)!;

describe('AC-11 bench-gaps: the screen (section 5)', () => {
  test('each gap is a status with its footnote, in the bucket it belongs to; the control group has its benchmark row', async () => {
    const vm = (await family()).screen['s5Performance'] as PerformanceVM;
    assert.deepEqual(vm.buckets.map((b) => b.key), ['Equity MF', 'Hybrid MF', 'Debt MF']);
    const eq = bucket(vm, 'Equity MF').notes;
    assert.ok(eq.includes(MISSING_SERIES), `clause 1: ${eq.join(' | ')}`);
    assert.ok(eq.includes(NOT_RECOGNISED), 'clause 3');
    assert.ok(bucket(vm, 'Hybrid MF').notes.includes(NOT_NAMED), 'clause 2');
    // the control: the Liquid Fund group's benchmark series IS in the data, so it is a row with figures and no gap sentence
    const debt = bucket(vm, 'Debt MF');
    assert.deepEqual(debt.rows.map((x) => `${x.kind}:${x.name}`), ['group:Liquid Fund', 'fund:Alpha Liquid Fund-Reg(G)', 'bench:CRISIL Liquid Debt Index']);
    assert.ok(!debt.notes.some((n) => /not in the data|not recognised|No benchmark is named/.test(n)));
  });

  test('never a row of dashes: the missing series is no row at all, and every benchmark row that is shown holds a figure (KI-073)', async () => {
    const vm = (await family()).screen['s5Performance'] as PerformanceVM;
    const benchRows = vm.buckets.flatMap((b) => b.rows.filter((x) => x.kind === 'bench'));
    assert.deepEqual(benchRows.map((x) => x.name), ['CRISIL Liquid Debt Index'], 'Nifty 500 - TRI has no row');
    for (const x of benchRows) {
      assert.ok(Object.values(x.cells).some((c) => c.text !== MISSING_MARKER), `${x.name} has a figure`);
    }
    // the group of the missing series and the groups with no benchmark named have fund rows only
    for (const key of ['Equity MF', 'Hybrid MF']) assert.deepEqual(bucket(vm, key).rows.filter((x) => x.kind === 'bench'), []);
  });

  test('a group whose funds are all unmatched is left off the screen, and its missing series (Nifty 100 - TRI) is still footnoted there (KI-480)', async () => {
    const vm = (await family()).screen['s5Performance'] as PerformanceVM;
    // MF_NAME is in no monitor, so the Large Cap Funds group has no fund to show and no row; its missing series is footnoted
    // as the workbook prints it (below), and the unmatched sentence stays its own sentence (D63).
    const eq = bucket(vm, 'Equity MF');
    assert.ok(!eq.rows.some((x) => x.name === 'Large Cap Funds'), 'the group has no row');
    assert.ok(eq.notes.includes(MISSING_SERIES), eq.notes.join(' | '));
    assert.ok(eq.notes.includes('1 holding is not matched to the return data, so its returns are not shown: Aditya Birla SL Large Cap Fund-Reg(G).'));
    // D80: the fund left out comes before the benchmark reasons on the screen too (one fact, one order)
    assert.ok(eq.notes.indexOf('1 holding is not matched to the return data, so its returns are not shown: Aditya Birla SL Large Cap Fund-Reg(G).') < eq.notes.indexOf(MISSING_SERIES));
    // the control group's notes hold neither
    assert.ok(!bucket(vm, 'Debt MF').notes.some((n) => /Nifty 100|not matched/.test(n)));
  });
});

describe('AC-11 bench-gaps: the deck (C-22 slides of section 5)', () => {
  test('the slide footnotes carry the three sentences; none carries them twice or for the control group', async () => {
    const r = await family();
    const notes = footnotes(r);
    assert.equal(notes.length, 3, 'one slide each for Equity, Hybrid and Debt');
    assert.equal(notes.filter((n) => n.includes(MISSING_SERIES)).length, 1);
    assert.equal(notes.filter((n) => n.includes(DECK_NOT_RECOGNISED)).length, 1);
    assert.equal(notes.filter((n) => n.includes(DECK_NOT_NAMED)).length, 1);
    assert.ok(!notes.some((n) => n.includes(NOT_RECOGNISED) || n.includes(NOT_NAMED)), 'the screen\'s reasons are not on a slide');
    assert.ok(notes[0]!.includes(MISSING_SERIES) && notes[0]!.includes(DECK_NOT_RECOGNISED), 'the Equity slide');
    // D80: on the slide the fund left out is said before the benchmark reasons, so a short footnote keeps it on the face
    const UNMATCHED = '1 holding is not matched to the return data, so its returns are not shown: Aditya Birla SL Large Cap Fund-Reg(G).';
    assert.ok(notes[0]!.includes(`${UNMATCHED} ${MISSING_SERIES} ${DECK_NOT_RECOGNISED}`), notes[0]);
    assert.ok(notes[1]!.includes(DECK_NOT_NAMED), 'the Hybrid slide');
    assert.ok(!/not in the data|not recognised|No benchmark is named|No benchmark is shown/.test(notes[2]!), 'the Debt slide has no gap');
    assert.ok(notes.every((n) => n.includes(`A dash marks a figure that is missing: ${STATUS.NOT_AVAILABLE.toLowerCase()}`)), 'the dash of a cell is footnoted with its status');
  });

  test('never a row of dashes: no table row of these slides is all dashes, and the missing series is not a row', async () => {
    const r = await family();
    const rows = perfSlides(r).flatMap((s) => s.tables.filter((t) => t.name === 'C-22 table').flatMap((t) => t.rows.map((x) => x.cells.map((c) => c.text))));
    assert.ok(rows.length >= 9, 'the three slides were read');
    assert.deepEqual(rows.filter((x) => x.slice(1).some((c) => c !== '') && x.slice(1).every((c) => c === MISSING_MARKER)), [], 'no row of dashes');
    assert.deepEqual(rows.filter((x) => x[0] === 'Nifty 500 - TRI'), [], 'no row for the missing series');
    // the control: the benchmark that is in the data is a row with figures (hand: the invented monitor's 1M 0.60 and 1Y 7.00)
    const liq = rows.find((x) => x[0] === 'CRISIL Liquid Debt Index')!;
    assert.ok(liq.includes('0.60%') && liq.includes('7.00%'));
  });
});

describe('AC-11 bench-gaps: the workbook (Performance sheet)', () => {
  test('each gap is a Note row with the status NOT AVAILABLE IN SUPPLIED DATA (clause 1) or the sentence (clauses 2 and 3); no benchmark row for the missing series', async () => {
    const r = await family();
    const p = sheet(r, 'Performance');
    const [plan, group, kind, name, status] = [col(p, /^Plan$/), col(p, /^Group$/), col(p, /^Row$/), col(p, /^Name$/), col(p, /^Status$/)];
    const notes = p.filter((x) => x[kind] === 'Note');
    for (const planName of ['Regular', 'Direct']) {
      const mine = notes.filter((x) => x[plan] === planName);
      const at = (g: string) => mine.find((x) => x[group] === g)!;
      assert.equal(at('Diversified Funds')[name], SHEET_MISSING_SERIES, `${planName}: clause 1`);
      assert.equal(at('Diversified Funds')[status], STATUS.NOT_AVAILABLE, `${planName}: clause 1 carries its status`);
      assert.equal(at('Balanced Advantage Fund')[name], SHEET_NOT_NAMED, `${planName}: clause 2`);
      assert.equal(at('Quark Mystery Fund')[name], SHEET_NOT_RECOGNISED, `${planName}: clause 3`);
    }
    // never an all-dash row: every Benchmark row of the sheet has a number in some tenor column, and Nifty 500 has none
    const tenors = p[0]!.map((h, j) => (typeof h === 'string' && /^\d+[MY] \(%\)$|^SI \(%\)$/.test(h) ? j : -1)).filter((j) => j >= 0);
    const bench = p.filter((x) => x[kind] === 'Benchmark');
    assert.ok(bench.length >= 1);
    for (const x of bench) assert.ok(tenors.some((j) => typeof x[j] === 'number'), `${String(x[name])} has a figure`);
    assert.ok(!bench.some((x) => /Nifty 500/.test(String(x[name]))));
  });

  test('the workbook prints the status for the Large Cap group the screen and the slide leave off, as they now footnote it (KI-480)', async () => {
    const p = sheet(await family(), 'Performance');
    const kind = col(p, /^Row$/), name = col(p, /^Name$/), group = col(p, /^Group$/);
    const x = p.find((y) => y[kind] === 'Note' && y[group] === 'Large Cap Funds')!;
    assert.equal(x[name], 'Benchmark returns not in the data, so not shown: Nifty 100 - TRI.');
  });
});

describe('AC-11 bench-gaps: comparisons are left out where a side is missing', () => {
  test('no fund-against-benchmark line for a group whose benchmark is missing, not named or not recognised; the control group has its line', async () => {
    const r = await family();
    const texts = seenOf(r).filter((s) => s.text !== undefined).map((s) => s.text!);
    // the control: 1Y 6.90% (the invented Alpha Liquid) against 7.00% (the index): 7.00 - 6.90 = 0.10 pp behind
    assert.ok(texts.some((t) => t.includes('Alpha Liquid Fund-Reg(G) 1Y: 6.90% against CRISIL Liquid Debt Index 7.00%, 0.10 pp behind.')), 'the comparison that can be made is made');
    for (const fund of [FLEXI, 'Beta Flexi Cap Fund-Reg(G)', 'Beta Liquid Fund-Reg(G)']) {
      assert.deepEqual(texts.filter((t) => new RegExp(`${fund.replace(/[()]/g, '\\$&')} \\d+Y: [^ ]+ against`).test(t)), [], `no comparison for ${fund}`);
    }
  });

  test('OD-4: the instrument whose benchmark flows give no rate is left out of BOTH sides, and listed with its reason on the screen, in the notes of the slide and in the sheet', async () => {
    const r = await family();
    const ret = JSON.stringify(r.screen['s5Returns']);
    assert.ok(ret.includes(OD4), 'screen');
    // the C-24 slide: its footnote is cut short here (the slide says "More notes in the slide notes."), and the sentence is in
    // the slide's notes, whole
    const c24 = r.fullInv.slides.find((s) => s.shapes.some((x) => x.name === 'C-24 contributors table'))!;
    assert.ok(c24.shapes.find((x) => x.name === 'chrome footnote')!.text.includes('More notes in the slide notes.'));
    // W-141 re-pin (D111, the Moderator's decision under the owner's delegation of 10 Dec 2026; D102): the slide notes print
    // the sentence whole without its id "(OD-4)"; the screen and the sheet keep it.
    assert.ok(c24.notes.includes(OD4.replace('', '')), 'the slide notes');
    assert.ok(!c24.notes.includes('(OD-4)'), 'no id in the slide notes');
    const fi = sheet(r, 'Fund IRR');
    const [part, label, fundX, benchX, flows] = [col(fi, /^Part$/), col(fi, /^Label$/), col(fi, /^Fund XIRR \(%\)$/), col(fi, /^Benchmark XIRR \(%\)$/), col(fi, /^Flows$/)];
    assert.ok(fi.some((x) => x[part] === 'Note' && x[label] === OD4), 'the sheet');
    // both sides of the headline cover the one valid instrument: 1.25^(365/933) - 1 and 1.20^(365/933) - 1, over 2 flows
    const head = fi.find((x) => x[part] === 'Headline')!;
    // CR-0036: that instrument holds under 90% of the value, so the headline has no XIRR; the instrument's own line has both
    assert.deepEqual([head[fundX] ?? null, head[benchX] ?? null], [null, null]);
    const line = fi.find((x) => x[0] === 'Family' && x[part] === 'Tree' && x[2] === 'Instrument')!;
    assert.ok(closeTo(line[fundX] as number, (Math.pow(1.25, 365 / 933) - 1) * 100), `fund side: ${String(line[fundX])}`);
    assert.ok(closeTo(line[benchX] as number, (Math.pow(1.2, 365 / 933) - 1) * 100), `benchmark side: ${String(line[benchX])}`);
    assert.equal(head[flows], 2, 'the two flows of the one valid instrument (the excluded instrument adds none)');
    // the tree holds the valid instrument only
    const tree = fi.filter((x) => x[0] === 'Family' && x[part] === 'Tree' && x[2] === 'Instrument').map((x) => x[label]);
    assert.deepEqual(tree, [MF_NAME]);
  });

  test('EXPECTED GAP 2: the excluded instrument keeps its own fund XIRR (10.81%) in the contributors table, with no benchmark beside it', async () => {
    // The row wants the instrument left out of both sides. The tree and the headline do it; the contributors table (KI-100,
    // engine/returns/scope.ts: "a holding joined to an instrument of the IRR file takes that instrument's transaction XIRR")
    // still prints the excluded instrument's fund XIRR, 1.30^(365/933) - 1 = 10.81%, as a contributor. It is a fund-side figure
    // with no comparison, so it is not a comparison on one side only, but the sheet and the slide list the instrument as left
    // out and also print a figure for it. Where it would change: computeContributions' input in engine/returns/scope.ts.
    const r = await family();
    const fi = sheet(r, 'Fund IRR');
    const [part, label, fundX, benchX] = [col(fi, /^Part$/), col(fi, /^Label$/), col(fi, /^Fund XIRR \(%\)$/), col(fi, /^Benchmark XIRR \(%\)$/)];
    const c = fi.find((x) => x[0] === 'Family' && x[part] === 'Contribution' && x[label] === FLEXI)!;
    assert.ok(closeTo(c[fundX] as number, (Math.pow(1.3, 365 / 933) - 1) * 100), `contributor fund XIRR: ${String(c[fundX])}`);
    assert.equal(c[benchX] ?? null, null, 'no benchmark figure beside it');
  });
});
