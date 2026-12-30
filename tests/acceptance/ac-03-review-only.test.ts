// covers: AC-03 E-114 U-59 BR-5.1 BR-5.2 BR-5.4 BR-9.9
// Acceptance case AC-03, Review Only, as far as today's build has the parts (a PROOF piece: tests only, no app code). Three
// invented families go through the real store as an analyst would (tests/helpers/full-review.ts runFamily over W-86's
// tests/helpers/two-families.ts): the base file, the month's monitors, the IRR file (family A only) and a Screener pack; then
// the full deck of the picker in Review Only mode (the store's default) and the workbook. Every fact the row lists is looked
// for on the Review Snapshot (C-07, by its labelled lines) and in the workbook (sheet and cell), and each is classed: a value
// with its as-on date, left out (CR-0041: its figure is not known), an EXPECTED GAP (not printed at all though known, or
// printed wrongly: today's behaviour is asserted so the suite stays green, and the gap is reported), or
// NOT BUILT (no component or engine part exists yet; never counted as passed). Office files are read as zip/XML only.
//
// The documents' words:
//   docs/new-build/08-regression-test-plan.md, row AC-03:
//     "| AC-03 Review Only | `ac-03-review-only.test.ts` | `family-a`; `family-a-no-irr`; `family-single-fund` (no overlap pair
//      possible) | Mode RO | One Snapshot (RO variant). **Present**, as a value with its as-on date or as a status with a
//      footnote, never dropped: current value, invested value, unrealised G/L, asset allocation, market-cap exposure, sector
//      exposure, performance against benchmarks (basis named), risk-adjusted metrics (or INSUFFICIENT EVIDENCE),
//      concentration, overlap and fund-quality findings (a fired rule or the neutral fact line); each figure equals the
//      view-model. **Absent**: any pre/post figure, destination fund name, rebalancing section or implied rebalance. Audit
//      entry for the mode | M5 |"
//   the fixture table:
//     "| `family-a` | 2 clients, 2 distributors, about 30 holdings: equity, hybrid (incl. arbitrage and BAF), debt, commodity
//      MFs, a FoF, PMS, AIF, SIF, direct equity, bonds; Crore units; percent XIRR; one folio with joint holders in optional
//      holder columns | AC-01 to AC-05, most integration tests, ownership tests |"
//     "| `family-a-no-irr` | `family-a` without an IRR file | AC-03 (performance fact on the trailing basis) |"
//     "| `family-single-fund` | one equity MF only | AC-03 (overlap and concentration facts as neutral lines or statuses) |"
//   docs/new-build/05-feature-parity-matrix.md:
//     "| E-114 | Review Snapshot | `observations/snapshot.ts`, C-07 | `acceptance/ac-03` (eleven mandatory facts and three
//      findings present), `ac-04` (all mandatory RB slots present), `ac-05` | new. PR #154: the Review Only variant is built in
//      the screen's deck (several facts keep a dash with a true reason; no verdict rule yet; KI-387); PR #158: DIV-03 is fed,
//      so the overlap line and the highest pair agree (KI-390); PR #161: the upload line (KI-392). The RB variant is not
//      built. The built test is `exports/pptx/c07-review-snapshot.test.ts`, whose header covers E-121 and U-59 to U-61, not
//      this row; the row stays "not started" until a test header names it (the traceability rule) | not started |"
//     "| U-59 | Mode selector and Snapshot section | section 3 | `acceptance/ac-03`, `ac-04`, `ac-05` | new. PR #136: Review
//      Only is on; With Rebalancing is disabled and names the checks not met; the Snapshot strip is not built | in progress |"
//     "| BR-5.1 | Explicit mode; RO default; RB only with a valid proposal | U-59 | `acceptance/ac-03`, `ac-05` | not started |"
//     "| BR-5.2 | RO content, no pre/post or implied rebalance | C-07 RO | `acceptance/ac-03` | not started |"
//     "| BR-5.4 | Mode updates Snapshot, summaries, manifest, audit | manifest, audit log | `acceptance/ac-03`, `ac-04` | not
//      started |"
//     "| BR-9.9 | Conditional Snapshot per mode | C-07 | `acceptance/ac-03`, `ac-04` | not started |"
//     "| AC-03 | Review Only | `acceptance/ac-03-review-only.test.ts` | not started |"
//   The facts F1 to F11 are architecture §11's "Mandatory Review Only facts" (docs/new-build/03-architecture.md).
//
// The families (invented; the two look-through funds are public scheme names of the committed reference data, as W-86's
// families use them, so that an overlap pair exists; "Alpha Flexi Cap Fund-Reg(G)" is the monitor fixture's invented scheme):
//   "family A": clients ACQ Client One and Two, advisers ACQ Adviser North and South, six holdings, rupees:
//     holding                          client  adviser  fund house  asset   CMV          invested
//     MF_NAME (large cap)              One     North    North       Equity  2,50,00,000  2,00,00,000
//     MF2_NAME (flexi cap)             Two     South    South       Equity  1,80,00,000  1,50,00,000
//     Alpha Flexi Cap Fund-Reg(G)      One     South    East        Equity    90,00,000    80,00,000
//     ACQ Short Duration Debt Fund     Two     North    North       Debt    1,20,00,000  1,10,00,000
//     ACQ Balanced Advantage Fund      One     North    South       Hybrid    60,00,000    55,00,000
//     ACQ Value Strategy PMS (PMS)     Two     South    (none)      Equity    70,00,000    60,00,000
//   CMV 7,70,00,000 = 7.70 Cr; invested 6,55,00,000 = 6.55 Cr; gain 1.15 Cr; absolute return 1.15 / 6.55 = 17.56%.
//   Asset allocation: Equity 5.90 / 7.70 = 76.62%, Debt 1.20 / 7.70 = 15.58%, Hybrid 0.60 / 7.70 = 7.79%.
//   Fund houses of the mutual-fund book (the PMS is outside it): 7.00 Cr; North 2.50 + 1.20 = 3.70 / 7.00 = 52.86%, South
//   1.80 + 0.60 = 2.40 / 7.00 = 34.29%, East 0.90 / 7.00 = 12.86%: two houses above the 20% cap (CON-01 fires twice).
//   IRR file (family A only; actual/365): MF_NAME -2,00,00,000 on 11 Mar 2024, 2,50,00,000 on 30 Sep 2026 (933 days):
//   1.25^(365/933) - 1 = 9.12%; its benchmark -2,00,00,000 and 2,40,00,000 on the same days: 1.20^(365/933) - 1 = 7.39%.
//   "family A without IRR": the same base file, no IRR file. "single fund": MF_NAME alone, 50,00,000 CMV, 40,00,000 invested
//   (the review prints Lakh: 50.00, 40.00, gain 10.00, absolute return 25.00%), fund house North: 100.00% of the MF book.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { OverviewVM } from '../../app/src/views/overview-vm.ts';
import type { OverlapVM } from '../../app/src/views/overlap-vm.ts';
import { bookRow } from '../helpers/lookthrough.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { MF_NAME, MF2_NAME } from '../helpers/two-families.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { closeTo } from '../helpers/formula-eval.ts';
import { FUND_HEADER, BENCH_HEADER, dateCell, fundRow, toWorkbook } from '../fixtures/make-irr-files.ts';
import { AS_ON, baseWith, runFamily, seenOf, type FamilyRun } from '../helpers/full-review.ts';
import { MISSING_MARKER } from '../../app/src/config/formats.ts';
import { dayToExcelSerial, excelSerialToDay, formatDay } from '../../app/src/engine/dates.ts';
import { MODE_LABEL } from '../../app/src/views/observations-vm.ts';
import { equityVM } from '../../app/src/views/lookthrough.ts';
import { buildAmcVM } from '../../app/src/views/amc.ts';

// ---- the families ----------------------------------------------------------------------------------------------------
const ONE = 'ACQ Client One';
const TWO = 'ACQ Client Two';
const NORTH = 'ACQ Adviser North';
const SOUTH = 'ACQ Adviser South';
const ALPHA = 'Alpha Flexi Cap Fund-Reg(G)';
const row = (name: string, asset: string, mv: number, invested: number, o: Partial<BookRow>): BookRow => bookRow({ name, asset, mv, invested, ...o });
const FAMILY_A: BookRow[] = [
  row(MF_NAME, 'Equity', 25000000, 20000000, { client: ONE, dist: NORTH, amc: 'ACQ North Mutual Fund', folio: 'ACQ-F001', cat: 'Large Cap Fund' }),
  row(MF2_NAME, 'Equity', 18000000, 15000000, { client: TWO, dist: SOUTH, amc: 'ACQ South Mutual Fund', folio: 'ACQ-F002', cat: 'Flexi Cap Fund' }),
  row(ALPHA, 'Equity', 9000000, 8000000, { client: ONE, dist: SOUTH, amc: 'ACQ East Mutual Fund', folio: 'ACQ-F003', cat: 'Flexi Cap Fund' }),
  row('ACQ Short Duration Debt Fund', 'Debt', 12000000, 11000000, { client: TWO, dist: NORTH, amc: 'ACQ North Mutual Fund', folio: 'ACQ-F004', cat: 'Short Duration Fund' }),
  row('ACQ Balanced Advantage Fund', 'Hybrid', 6000000, 5500000, { client: ONE, dist: NORTH, amc: 'ACQ South Mutual Fund', folio: 'ACQ-F005', cat: 'Balanced Advantage Fund' }),
  row('ACQ Value Strategy PMS', 'Equity', 7000000, 6000000, { client: TWO, dist: SOUTH, product: 'PMS', folio: 'ACQ-F006' }),
];
const SINGLE: BookRow[] = [row(MF_NAME, 'Equity', 5000000, 4000000, { client: ONE, dist: NORTH, amc: 'ACQ North Mutual Fund', folio: 'ACQ-S001', cat: 'Large Cap Fund' })];
const IRR_A = toWorkbook(loadSheetJS(), [
  { name: 'SI Xirr', rows: [FUND_HEADER,
    fundRow(ONE, MF_NAME, 'ACQ-F001', 'Equity', dateCell(2024, 3, 11), 'Purchase', null, 50, -20000000, NORTH),
    fundRow(ONE, MF_NAME, 'ACQ-F001', 'Equity', dateCell(2026, 9, 30), null, 'Closing', null, 25000000, NORTH),
  ] },
  { name: 'SI Bmxirr', rows: [BENCH_HEADER,
    [ONE, MF_NAME, 'Equity', 'Mutual Funds', dateCell(2024, 3, 11), 'ACQ Sample Index', -20000000],
    [ONE, MF_NAME, 'Equity', 'Mutual Funds', dateCell(2026, 9, 30), 'ACQ Sample Index', 24000000],
  ] },
]);

type FamilyId = 'family-a' | 'family-a-no-irr' | 'family-single-fund';
const RUNS: Record<FamilyId, () => Promise<FamilyRun>> = (() => {
  const memo = new Map<FamilyId, Promise<FamilyRun>>();
  const once = (id: FamilyId, f: () => Promise<FamilyRun>) => () => { if (!memo.has(id)) memo.set(id, f()); return memo.get(id)!; };
  return {
    'family-a': once('family-a', () => runFamily({ baseName: 'acq-family.xlsx', base: baseWith(FAMILY_A), irr: IRR_A, pack: true })),
    'family-a-no-irr': once('family-a-no-irr', () => runFamily({ baseName: 'acq-family.xlsx', base: baseWith(FAMILY_A), pack: true })),
    'family-single-fund': once('family-single-fund', () => runFamily({ baseName: 'acq-single.xlsx', base: baseWith(SINGLE) })),
  };
})();
const FAMILIES = Object.keys(RUNS) as FamilyId[];

// ---- the Review Snapshot (C-07) and the findings (C-44), read by their shape names -----------------------------------
// CR-0050 (the owner's design): the Snapshot is cards, rows and a strip of measures; a fact whose figure is not known is left out, and
// the largest sectors stand on Equity Analytics. CR-0061: the Snapshot says the largest one: within its limit in the card of the
// market-cap shares, with its share; above its limit as a row.
type Snap = { line(label: string): string | null; lines: string[]; footnote: string; findings: string[]; count: number; /** The share of the largest fund house, a measure of the strip. */ houses: string | null };
function snapshotOf(r: FamilyRun): Snap {
  const slides = r.fullInv.slides.filter((s) => s.shapes.some((x) => x.name === 'C-07 view'));
  const s = slides[0]!, own = (n: RegExp): string[] => s.shapes.filter((o) => n.test(o.name)).map((o) => o.text.replace(/\n/g, ' '));
  const lines = own(/^C-07 (?:view|card \d+|row \d+|row \d+ (?:figure|tag)|measure \d+|steps)$/);
  return {
    houses: lines.find((x) => x.startsWith('Largest fund house '))?.slice('Largest fund house '.length) ?? null,
    count: slides.length, lines, footnote: s.shapes.find((o) => o.name === 'chrome footnote')!.text,
    line: (what) => lines.find((x) => new RegExp(what).test(x)) ?? null,
    findings: r.fullInv.slides.flatMap((x) => x.shapes.filter((o) => o.name === 'C-44 text').flatMap((o) => o.text.split('\n'))),
  };
}

const PORTFOLIO_DATE = 'Portfolio as on 30 Sep 2026.';
const EQUITY_DATE = /Equity holdings as on \d{1,2} [A-Z][a-z]{2} \d{4}\./;

type Verdict = 'value with date' | 'left out' | 'EXPECTED GAP' | 'NOT BUILT';
/** The value today: on the first card, on a card of its own, or on the strip. */
const VALUE = '(?:now worth|The value of the portfolio today|^Value today)';
type FactRow = { fact: string; where: string; seen: string; verdict: Verdict };

/** The fact table of one family: each fact the row lists, where it is and what is printed, classed. */
function factTable(r: FamilyRun): FactRow[] {
  const snap = snapshotOf(r);
  const line = (fact: string, label: string, date: string | RegExp, has?: RegExp): FactRow => {
    const t = snap.line(label);
    if (t === null) return { fact, where: `C-07 "${label}"`, seen: 'no line', verdict: 'left out' };
    const dated = typeof date === 'string' ? snap.footnote.includes(date) : date.test(snap.footnote);
    return { fact, where: `C-07 "${label}"`, seen: t, verdict: dated && (has ?? /\d/).test(t) ? 'value with date' : 'EXPECTED GAP' };
  };
  const finding = (fact: string, re: RegExp): FactRow => {
    const x = snap.findings.find((y) => re.test(y));
    return { fact, where: 'C-44', seen: x?.slice(0, 80) ?? 'no bullet', verdict: x === undefined ? 'left out' : 'value with date' };
  };
  return [
    line('current value', VALUE, PORTFOLIO_DATE, /₹/),
    line('invested value', ' invested', PORTFOLIO_DATE, /₹[\d.]+ (?:Cr|L)/),
    line('unrealised G/L', '(?:gain on the money invested|a gain of|below the money invested)', PORTFOLIO_DATE, /₹/),
    line('asset allocation', '(?:share of the value|Equity(?:,| and)|hybrid and debt)', PORTFOLIO_DATE),
    line('market-cap exposure', 'cap share of the equity', EQUITY_DATE),
    line('sector exposure', '(?:One sector above its limit|The largest sector is )', EQUITY_DATE),
    line('performance against benchmarks (basis named)', '\\(XIRR\\)', PORTFOLIO_DATE),
    line('risk-adjusted metrics (or INSUFFICIENT EVIDENCE)', '^3Y Sharpe ratio \\(weighted\\)', /risk data as on/),
    line('concentration', '(?:[Ff]und houses? above the cap|Largest fund house)', PORTFOLIO_DATE),
    line('overlap', '^Highest overlap', EQUITY_DATE),
    finding('concentration finding', /Fund-house concentration exceeds|exceeds the limit for one scheme/),
    finding('overlap finding', /largely the same shares|[Ff]und count overstates/),
    finding('fund-quality finding', /underperformed (?:its|their) benchmark|behind (?:its|their) (?:category peers|benchmark)|No active (?:equity )?fund/),
  ];
}

/** The expected verdicts, fact by fact (the order of factTable), per family. Every EXPECTED GAP is in the report. */
const V = { v: 'value with date', o: 'left out', g: 'EXPECTED GAP' } as const;
const EXPECTED: Record<FamilyId, Verdict[]> = {
  // CR-0061: the largest sector is within its limit on each of these books, and the card of the market-cap shares says it with its
  // share. These funds have no risk data: that fact has slides of its own
  //            value inv. gain assets caps sect. return risk houses overlap | conc. overlap quality
  'family-a': [V.v, V.v, V.v, V.v, V.v, V.v, V.o, V.o, V.v, V.v, V.v, V.o, V.o],
  'family-a-no-irr': [V.v, V.v, V.v, V.v, V.v, V.v, V.o, V.o, V.v, V.v, V.v, V.o, V.o],
  'family-single-fund': [V.v, V.v, V.v, V.v, V.v, V.v, V.o, V.o, V.v, V.o, V.v, V.o, V.o],
};

// ---- the workbook -----------------------------------------------------------------------------------------------------
type Table = Array<Array<unknown>>;
const sheet = (r: FamilyRun, name: string): Table => sheetTable(sheetByName(readXlsx(r.files.book.bytes), name)) as Table;
const col = (t: Table, re: RegExp): number => { const j = t[0]!.findIndex((h) => typeof h === 'string' && re.test(h)); assert.ok(j >= 0, `a column ${re}`); return j; };
const near = (a: unknown, b: number, what: string): void => assert.ok(typeof a === 'number' && closeTo(a, b), `${what}: ${String(a)} is not ${b}`);

/** Texts of the deck (every slide shape, run, table cell, chart label, note and embedded chart cell) and of the workbook. */
const outputs = (r: FamilyRun) => seenOf(r).filter((s) => !s.where.startsWith('screen ') && s.text !== undefined) as Array<{ where: string; text: string }>;

/** The rebalancing section of the deck plan (deck-manifest.ts, modes ['RB']), no component of it may be in a Review Only deck. */
const RB_SECTION = ['C-54:pre', 'C-54:post', 'C-55', 'C-20:proposed', 'C-27', 'C-30', 'C-31', 'C-32', 'C-33', 'C-39', 'C-28', 'C-15:post', 'C-16:post', 'C-17:post', 'C-29', 'C-23', 'C-40', 'C-26'];
/** The row's "Absent" clauses as words a reader would see. */
const ABSENT: ReadonlyArray<{ clause: string; re: RegExp }> = [
  { clause: 'pre/post figure', re: /\bpre[- ]?(?:and|\/)[- ]?post\b|\b(?:pre|post)[- ](?:rebalanc\w*|proposal|switch|plan)\b|\bproposed\b/i },
  { clause: 'destination fund name', re: /\bdestination\b|\bswitch(?:ed|ing)? (?:in)?to\b|\breplace(?:d)? (?:by|with)\b/i },
  { clause: 'rebalancing section', re: /\brebalanc/i },
  { clause: 'implied rebalance', re: /\b(?:redemption plan|transition plan|reallocat\w*)\b/i },
];
/** CON-01's action sentence (observation-rule-bank.md, "A (RO)"): absent from a Review Only deck by the owner's ruling. */
const CON01_ACTION = 'Trimming toward the cap would cut house-level risk without disturbing the asset mix.';
/** CON-01's implication, kept in Review Only (it states a consequence, not an action). */
const CON01_IMPLICATION = 'A manager exit, process change or strategy drift at that house would move the whole portfolio.';

// =======================================================================================================================
for (const id of FAMILIES) {
  describe(`AC-03 Review Only: ${id}`, () => {
    test('one Snapshot, the Review Only variant, in the full deck; the mode is Review Only (the default)', async () => {
      const r = await RUNS[id]();
      assert.equal(r.state.observations.mode, 'RO', 'BR-5.1: Review Only is the default mode');
      const snap = snapshotOf(r);
      assert.equal(snap.count, 1, 'exactly one Review Snapshot (C-07) in the deck');
      assert.ok(snap.lines.every((l) => !l.includes(MISSING_MARKER)), 'CR-0041: a fact that is not known is left out, never a dash');
    });

    test('the fact table: every fact of the row, where it is on C-07 and what is printed', async () => {
      const r = await RUNS[id]();
      const table = factTable(r);
      assert.deepEqual(table.map((x) => [x.fact, x.verdict]), table.map((x, i) => [x.fact, EXPECTED[id][i]]),
        `${id}:\n${table.map((x) => `${x.fact} | ${x.where} | ${x.seen} | ${x.verdict}`).join('\n')}`);
    });

    test('each figure on the Snapshot equals the view-model of the screen', async () => {
      const r = await RUNS[id]();
      const snap = snapshotOf(r);
      const figures = (label: string): string[] => snap.line(label)!.match(/\d+\.\d\d%/g) ?? [];
      const shown = (f: { display: { text: string } }): string => f.display.text.replace(/ \([a-z]\)$/, '');
      const ov = r.screen['s2Overview'] as OverviewVM;
      const amount = (k: string): string => ov.kpis.find((x) => x.id === k)!.figure.display.text.replace(/[^\d.,]/g, '');
      for (const k of ['invested', 'gain']) assert.ok(snap.line('gain on the money invested')!.includes(`₹${amount(k)} `), k);
      assert.ok(snap.line(VALUE)!.includes(`₹${amount('cmv')} `), 'cmv');
      assert.deepEqual(figures('^(?:[\\d. /%]+ )?Equity(?:,| and|\\.)|share of the value'), ['Equity', 'Hybrid', 'Debt'].flatMap((k) => ov.allocation.rows.filter((x) => x.kind === 'asset' && x.label === k)).map((x) => shown(x.pct)));
      const scope = r.state.lookthrough.result!.scopes.find((s) => s.key === 'family') ?? r.state.lookthrough.result!.scopes[0]!;
      const unit = r.state.review!.displayUnit;
      const eq = equityVM(scope, { unit, holdingLabel: (h: string) => r.state.review!.holdings.find((x) => x.id === h)?.instrumentName ?? '' } as never);
      // CR-0061: the card's figure is the market-cap shares; its text may say the largest sector with its share, the screen's own too
      const caps = snap.line('cap share of the equity')!, words = caps.indexOf(' cap share of the equity');
      assert.deepEqual(caps.slice(0, words).match(/\d+\.\d\d%/g) ?? [], eq.marketCap.rows.filter((x) => /^(?:Large|Mid|Small) Cap$/i.test(x.label)).map((x) => shown(x.pct)).filter((x) => x !== '0.00%'));
      const sector = /The largest sector is (.+?): (\d+\.\d\d%) of the equity/.exec(caps.slice(words));
      assert.deepEqual(caps.slice(words).match(/\d+\.\d\d%/g) ?? [], sector ? [sector[2]] : [], 'no other share in the words of the card');
      if (sector) assert.equal(sector[2], shown(eq.sectors.rows.find((x) => x.label.toLowerCase() === sector[1]!.toLowerCase())?.pct ?? { display: { text: `no sector "${sector[1]}" on the screen` } }), sector[1]);
      const amc = buildAmcVM({ amc: scope.amc, holdings: r.state.review!.holdings, unit });
      assert.equal(snap.houses, shown(amc.rows.find((x) => x.kind === 'house')!.pct));
      const overlap = (r.screen['s4Overlap'] as OverlapVM[])[0]!;
      if (id === 'family-single-fund') { assert.equal(overlap.pairs.length, 0, 'one fund: no pair'); assert.equal(snap.line('^Highest overlap'), null); }
      else assert.equal(figures('^Highest overlap')[0], shown(overlap.pairs[0]!.figure));
    });

    test('the hand-worked figures of the Snapshot', async () => {
      const snap = snapshotOf(await RUNS[id]());
      if (id === 'family-single-fund') {
        assert.equal(snap.line('gain on the money'), '25.00% The gain on the money invested: ₹10.00 L on ₹40.00 L.');
        assert.equal(snap.line('^Equity share'), 'Equity share of the value 100.00%'); // at the foot: a class outside its range is not under What is working (CR-0058)
        assert.equal(snap.houses, '100.00%');
      } else {
        assert.equal(snap.line('gain on the money'), '17.56% The gain on the money invested: ₹1.15 Cr on ₹6.55 Cr.');
        assert.equal(snap.line('^Equity, hybrid'), 'Equity, hybrid and debt 76.62% / 7.79% / 15.58%'); // at the foot, as above
        assert.equal(snap.houses, '52.86%');
      }
    });

    test('Absent: no pre/post figure, destination fund name, rebalancing section or implied rebalance, on any slide, note or cell', async () => {
      const r = await RUNS[id]();
      const out = outputs(r);
      assert.ok(out.length > 500, 'the deck and the workbook were read');
      // the scanner's positive control: each clause catches a sentence of its kind
      const samples = ['Pre and post composition', 'Switch to ACQ Other Fund', 'Rebalancing proposal', 'Transition plan'];
      assert.deepEqual(ABSENT.map((a, i) => a.re.test(samples[i]!)), [true, true, true, true]);
      for (const a of ABSENT) assert.deepEqual(out.filter((s) => a.re.test(s.text)).map((s) => s.where), [], `Absent: ${a.clause}`);
      // the rebalancing section: none of its components is in the deck the Audit Log records, no slide carries its title
      // CR-0062: the deck opens with the logo page (C-56), then the cover
      const exported = r.book.cells.filter((c) => typeof c.v === 'string' && /slides=C-56 C-01 /.test(c.v)).map((c) => String(c.v));
      assert.equal(exported.length, 1, 'the full deck export is in the Audit Log with its slide ids');
      const ids = /slides=([^;]*)/.exec(exported[0]!)![1]!.split(' ');
      assert.equal(ids.filter((x) => x === 'C-07').length, 1, 'one C-07');
      assert.deepEqual(ids.filter((x) => RB_SECTION.includes(x)), [], 'no rebalancing component');
      // CON-01's action sentence (the rule bank's "A (RO)") is not in a Review Only deck: the owner's ruling of 8 Dec 2026,
      // "Drop it in Review Only (Recommended)" (app/src/observations/rules/con-01.ts: the RO set has no action part; the
      // sentence stays for the rebalancing review). Not on any slide, note or cell (C-07 and C-13 among them), nor on screen.
      assert.ok(out.some((s) => s.where.includes('C-07')) && out.some((s) => s.where.includes('C-13')), 'C-07 and C-13 were read');
      assert.deepEqual(seenOf(r).filter((s) => s.text !== undefined && /\btrim/i.test(s.text)).map((s) => s.where), [], 'no "trim" in the deck, the workbook or the screen');
      assert.deepEqual(out.filter((s) => s.text.includes(CON01_ACTION)).map((s) => s.where), [], 'no action sentence of CON-01');
      assert.ok(out.some((s) => s.text.includes(CON01_IMPLICATION)), 'its implication is kept');
    });

    test('Audit entry for the mode (BR-5.4): every export entry names the mode; the Read Me and _manifest name it; the deck does not', async () => {
      const r = await RUNS[id]();
      // W-106 (KI-421a): the three export entries (the full deck, section 2's slide, the workbook) carry mode=RO, read at the
      // click; no switch was made, so there is no mode-switch entry. The Moderator's decision D6 under the owner's delegation of
      // 10 Dec 2026 (he can overturn it): no own mode row for the workbook in its own Audit Log (KI-421b not built).
      const exports = r.state.exportLog.filter((e) => e.kind === 'export');
      assert.equal(exports.length, 3);
      assert.deepEqual(exports.map((e) => e.detail['mode']), ['RO', 'RO', 'RO']);
      assert.equal(r.state.exportLog.some((e) => e.kind === 'mode-switch'), false);
      // the workbook, made last, carries the two earlier export entries, each with "mode=RO" in its Detail
      const audit = sheet(r, 'Audit Log');
      const kind = col(audit, /^Kind$/);
      const detail = col(audit, /^Detail$/);
      const rows = audit.slice(1).filter((x) => x[kind] === 'export');
      assert.equal(rows.length, 2, 'the full deck and the slide, exported before the workbook');
      for (const x of rows) assert.match(String(x[detail]), /(^|; )mode=RO(; |$)/);
      assert.ok(rows.some((x) => /^bytes=\d+; fileName=\S.*; kind=pptx; mode=RO; sha256=[0-9a-f]{64}; slides=C-56 C-01 /.test(String(x[detail]))), 'key order: bytes, fileName, kind, mode, sha256, slides');
      // W-106 (KI-422): the Read Me's Mode row prints the screen's label (views/observations-vm.ts MODE_LABEL.RO)
      const readMe = sheet(r, 'Read Me and Controls');
      assert.deepEqual(readMe.find((x) => x[0] === 'Mode')?.slice(0, 3), ['Mode', 'Portfolio Review Only', null]);
      // W-106 (KI-423a): the _manifest sheet's mode key holds the code, after reviewFingerprint
      const manifest = sheet(r, '_manifest');
      const keys = manifest.map((x) => x[0]);
      assert.deepEqual(manifest.find((x) => x[0] === 'mode')?.slice(0, 2), ['mode', 'RO']);
      assert.equal(keys.indexOf('mode'), keys.indexOf('reviewFingerprint') + 1);
      // W-109b (KI-423b, D7: the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the deck
      // names the mode in its file properties only (docProps/core.xml, cp:category = the screen's label); no slide, layout,
      // master, notes or chart part names it, and no part holds the code or the option's name.
      const named = Object.entries(r.full.parts).filter(([, p]) => /Review Only|reviewMode|"RO"/.test(p)).map(([n]) => n);
      assert.deepEqual(named, ['docProps/core.xml']);
      assert.match(r.full.parts['docProps/core.xml'] as string, new RegExp(`<cp:category>${MODE_LABEL.RO}</cp:category>`));
    });

    test('the workbook: where each fact is, with its date or status', async () => {
      const r = await RUNS[id]();
      const book = readXlsx(r.files.book.bytes);
      const readMe = sheet(r, 'Read Me and Controls');
      assert.equal(readMe.find((x) => x[0] === 'As-on date')?.[1], dayToExcelSerial(AS_ON), 'Read Me: As-on date 30 Sep 2026');
      assert.ok(readMe.some((x) => x[1] === PORTFOLIO_DATE));
      // F1 to F3: Portfolio Overview, the Grand Total row
      const po = sheet(r, 'Portfolio Overview');
      const grand = po.find((x) => x[1] === 'Grand Total')!;
      const scale = id === 'family-single-fund' ? 1e5 : 1e7;
      near(grand[col(po, /^Current Market Value/)], (id === 'family-single-fund' ? 5000000 : 77000000) / scale, 'Portfolio Overview Grand Total CMV');
      near(grand[col(po, /^Investment Amount/)], (id === 'family-single-fund' ? 4000000 : 65500000) / scale, 'Grand Total invested');
      near(grand[col(po, /^Unrealised Gain\/Loss/)], (id === 'family-single-fund' ? 1000000 : 11500000) / scale, 'Grand Total gain');
      // F4: the asset rows' % CMV
      const pct = col(po, /^% CMV$/);
      const asset = (a: string) => po.find((x) => x[0] === 'Asset and product' && x[1] === a && (x[2] ?? null) === null)?.[pct];
      if (id === 'family-single-fund') near(asset('Equity'), 100, 'Equity %');
      else { near(asset('Equity'), 5900 / 77, 'Equity %'); near(asset('Debt'), 1200 / 77, 'Debt %'); near(asset('Hybrid'), 600 / 77, 'Hybrid %'); }
      // F5, F6: Equity Analytics; the date is in the exposure row's note.
      const ea = sheet(r, 'Equity Analytics');
      const asOn = col(ea, /^As On$/);
      const note = col(ea, /^Note$/);
      assert.ok(ea.some((x) => typeof x[note] === 'string' && /Equity analytics as on \d{1,2} [A-Z][a-z]{2} \d{4}/.test(x[note])), 'the equity analytics date, in a note');
      const caps = ea.filter((x) => x[0] === 'Market cap');
      const sectors = ea.filter((x) => x[0] === 'Sector');
      assert.ok(caps.length >= 3 && sectors.length >= 3);
      // W-106 (KI-425): the market-cap and sector rows carry the As On date when every holding included has one date, the same
      // day (the "Holding included" rows' own As On, and the day the exposure row's note states); else the cell is blank.
      const held = ea.filter((x) => x[0] === 'Holding included').map((x) => x[asOn]);
      assert.ok(held.length >= 1);
      const one = held.every((d) => typeof d === 'number' && d === held[0]) ? held[0] as number : null;
      for (const x of [...caps, ...sectors]) assert.equal(x[asOn] ?? null, one, `${x[0]} ${x[1]}: As On`);
      if (one !== null) {
        const exposureNote = String(ea.find((x) => x[1] === 'Equity exposure')![note]);
        assert.ok(exposureNote.includes(formatDay(excelSerialToDay(one)!)), `the exposure note states the same day: ${exposureNote}`);
      }
      // F7: family A, the Fund IRR sheet's headline, fund XIRR against benchmark XIRR on the same flows, its basis and date
      if (id === 'family-a') {
        const fi = sheet(r, 'Fund IRR');
        const head = fi.find((x) => x[1] === 'Headline');
        // CR-0036: the one fund with transactions holds under 90% of the value, so the portfolio has no XIRR; the fund's own line has
        const line = fi.find((x) => x[1] === 'Tree' && x[2] === 'Instrument');
        for (const [re, x, what] of [[/^Fund XIRR \(%\)$/, 1.25, 'fund'], [/^Benchmark XIRR \(%\)$/, 1.2, 'benchmark']] as const) {
          assert.equal(head![col(fi, re)] ?? null, null, `portfolio ${what} XIRR`);
          near(line![col(fi, re)], (Math.pow(x, 365 / 933) - 1) * 100, `${what} XIRR`);
        }
        assert.ok(fi.some((x) => typeof x[3] === 'string' && x[3].startsWith('XIRR computed by the app (actual/365)')), 'the basis');
        assert.ok(fi.some((x) => typeof x[3] === 'string' && x[3].includes('As-on date of the review: 30 Sep 2026.')), 'the date');
      } else {
        // no IRR file: no Fund IRR sheet; the per-fund trailing returns of the Performance sheet, each row with its As On date
        assert.equal(book.sheets.some((s) => s.name === 'Fund IRR'), false);
        const perf = sheet(r, 'Performance');
        const alpha = perf.filter((x) => x[col(perf, /^Name$/)] === ALPHA);
        if (id === 'family-a-no-irr') {
          assert.ok(alpha.length >= 1 && alpha.every((x) => typeof x[col(perf, /^As On$/)] === 'number'), 'trailing returns with their date');
          near(alpha.find((x) => x[0] === 'Regular')![col(perf, /^3Y \(%\)$/)], 6.6, 'the 3Y return of the monitor fixture');
        }
        assert.ok(readMe.some((x) => x[0] === 'Returns' && typeof x[1] === 'string' && x[1].startsWith('Returns up to one year are absolute; returns over one year are annualised.')), 'the basis named');
      }
      // F9 (W-114, KI-424 closed; D8, the Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it):
      // the Fund Houses sheet carries the family's fund-house shares as values, the screen's view-model figure in each cell, and
      // the cap sentence the screen and slide C-11 print (vm.capSentence)
      const fhSheets = book.sheets.filter((s) => /AMC|fund house/i.test(s.name));
      assert.deepEqual(fhSheets.map((s) => s.name), ['Fund Houses']);
      const fh = sheet(r, 'Fund Houses');
      const fhScope = r.state.lookthrough.result!.scopes.find((s) => s.basis.scope.kind === 'family')!;
      const amcVM = buildAmcVM({ amc: fhScope.amc, holdings: r.state.review!.holdings, unit: r.state.review!.displayUnit });
      const top = amcVM.rows.find((x) => x.kind === 'house')!;
      const share = fh.find((x) => x[0] === top.name)![col(fh, /^Share of the book \(%\)$/)] as number;
      assert.ok(top.pct.value.kind === 'value' && closeTo(share, top.pct.value.v), `the share cell is the view-model's: ${share}`);
      if (id === 'family-single-fund') assert.ok(closeTo(share, 100), 'one fund: 100% of the book');
      else {
        assert.ok(closeTo(share, 3700 / 70), `family A: 37.00 of 70.00 Crore, 52.857...: ${share}`);
        assert.equal(top.pct.display.text, '52.86%');
      }
      assert.ok(fh.some((x) => x[0] === 'Note' && x[col(fh, /^Note$/)] === amcVM.capSentence), `the cap sentence: ${amcVM.capSentence}`);
      // F10: the Overlap sheet's pair row (family A) or no pair (single fund)
      const ol = sheet(r, 'Overlap');
      const pairs = ol.filter((x) => x[0] === 'Pair');
      if (id === 'family-single-fund') assert.equal(pairs.length, 0);
      else {
        const overlap = (r.screen['s4Overlap'] as OverlapVM[])[0]!;
        assert.equal(pairs.length, 1);
        assert.equal((pairs[0]![col(ol, /^Overlap \(%\)$/)] as number).toFixed(2) + '%', overlap.pairs[0]!.figure.display.text);
        assert.ok(ol.filter((x) => x[0] === 'Fund').every((x) => typeof x[col(ol, /^As On$/)] === 'number'), 'each fund of the pair with its company-list date');
      }
      // F8 and F11: NOT BUILT (no Portfolio Quants, no fund-quality score): no such column or sheet
      // CR-0020: the CIO page "Fund quality and risk" (its sheet, its Read Me row, its Audit Log line) is a page of readings in
      // words and tables with no score, rank or rating; its own title is the one "fund quality" allowed, and the sheet is checked
      // for such a column below. Any other fund-quality wording (a score, a rating, a rank) still fails here.
      assert.equal(r.book.cells.some((c) => typeof c.v === 'string' && /sharpe|alpha \(|risk-adjusted|fund quality(?! and risk)|INSUFFICIENT EVIDENCE/i.test(c.v)), false);
      const fq = sheet(r, 'Fund Quality and Risk');
      assert.ok(fq.length > 0, 'the Fund Quality and Risk sheet is written');
      assert.equal(fq.flat().some((v) => typeof v === 'string' && /\b(?:scores?|scored|rank(?:s|ed|ing)?|ratings?|rated)\b|sharpe|INSUFFICIENT EVIDENCE/i.test(v)), false, 'no score, rank or rating column in the Fund Quality and Risk sheet');
    });
  });
}

describe('AC-03 family A without IRR: the performance fact on the trailing basis, the basis named', () => {
  test('the Performance slide (C-22) carries the trailing returns with their date and basis; the Snapshot has no Return line', async () => {
    const r = await RUNS['family-a-no-irr']();
    // CR-0039: short tables share a slide, the title names them, and the footnote opens with each table's plan and date
    const eq = r.fullInv.slides.find((s) => s.shapes.some((x) => x.name === 'chrome title' && x.text.startsWith('PERFORMANCE SHEET: EQUITY MF')))!;
    assert.ok(eq, 'the equity performance slide');
    const foot = eq.shapes.find((x) => x.name === 'chrome footnote')!.text;
    assert.match(foot, /^Equity MF, Regular plans, as on \d/, 'its as-on date');
    assert.ok(foot.includes('Returns up to one year are absolute; returns over one year are annualised.'), 'the basis named');
    const t = eq.tables.find((x) => x.name === 'C-22 table')!;
    const alpha = t.rows.find((x) => x.cells[0]?.text === ALPHA)!;
    assert.equal(alpha.cells[t.rows[0]!.cells.findIndex((c) => c.text === '3Y')]!.text, '6.60');
    assert.ok(foot.includes('Returns, market cap split and YTM in %.') || foot.includes('Returns and market cap split in %.'), 'the unit');
    // the benchmark of the fund's category is a status with its footnote (the series is not in the month's data)
    assert.match(foot, /Benchmark returns not in the data, so not shown: /);
    // EXPECTED GAP: no portfolio-level figure on the trailing basis (architecture §11 F7: "the weighted average 3Y return of
    // current holdings (D-023 point 3, with coverage) against the weighted category benchmark on the same funds, labelled
    // with its basis") exists anywhere: NOT BUILT; the Snapshot has no Return line without the portfolio's XIRR.
    assert.equal(snapshotOf(r).line('Return.'), null, 'CR-0041: no line without a portfolio return');
    assert.ok(!outputs(r).some((s) => /weighted (?:average )?3Y/i.test(s.text)));
  });

  test('family A with IRR: the deck has the fund XIRR (C-24) and the Snapshot takes the portfolio\'s only', async () => {
    const r = await RUNS['family-a']();
    const c24 = r.fullInv.slides.find((s) => s.shapes.some((x) => x.name === 'C-24 contributors table'))!;
    const row1 = c24.tables.find((t) => t.name === 'C-24 contributors table')!.rows.find((x) => x.cells[0]?.text === MF_NAME)!;
    assert.equal(row1.cells[3]!.text, '9.12%', 'the fund XIRR from the IRR file'); // W-186: the fourth column (Market Value the second)
    assert.equal(snapshotOf(r).line('Return.'), null, 'one holding of six has a return: no return of the portfolio is claimed');
  });
});
