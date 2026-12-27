// covers: AC-03 E-114 U-59 BR-5.1 BR-5.2 BR-5.4 BR-9.9
// Acceptance case AC-03, Review Only, as far as today's build has the parts (a PROOF piece: tests only, no app code). Three
// invented families go through the real store as an analyst would (tests/helpers/full-review.ts runFamily over W-86's
// tests/helpers/two-families.ts): the base file, the month's monitors, the IRR file (family A only) and a Screener pack; then
// the full deck of the picker in Review Only mode (the store's default) and the workbook. Every fact the row lists is looked
// for on the Review Snapshot (C-07, by its shape names) and in the workbook (sheet and cell), and each is classed: a value
// with its as-on date, a status with its footnote, an EXPECTED GAP (the fact is dropped, printed as a dash "not shown on
// this slide yet", or printed wrongly: today's behaviour is asserted so the suite stays green, and the gap is reported), or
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
import { C07_NOT_SHOWN, NEUTRAL_NOT_BUILT } from '../../app/src/exports/pptx/components/C-07-review-snapshot.ts';
import { displayText } from '../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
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

// ---- the Review Snapshot (C-07), read by its shape names --------------------------------------------------------------
type Snap = { tile(id: string): { value: string; label: string }; onSlide: string; attention: string[]; verdict: string; count: number };
function snapshotOf(r: FamilyRun): Snap {
  const slides = r.fullInv.slides.filter((s) => s.shapes.some((x) => x.name === 'C-07 F1 value'));
  const s = slides[0]!;
  const text = (n: string): string => { const x = s.shapes.find((o) => o.name === n); assert.ok(x, `C-07 has the shape ${n}`); return x.text; };
  return {
    count: slides.length,
    tile: (id) => ({ value: text(`C-07 ${id} value`), label: text(`C-07 ${id} label`) }),
    onSlide: s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-07 notes').map((o) => o.text).join(' '),
    attention: s.shapes.filter((o) => /^C-07 attention \d+$/.test(o.name)).map((o) => o.text),
    verdict: text('C-07 verdict text'),
  };
}

/** The dash sentence of the slide that names a tile's label: its reason. */
function dashReason(snap: Snap, label: string): string | null {
  for (const m of snap.onSlide.matchAll(/A dash marks a fact (not shown on this slide|left blank, ([^.]+)): ([^:.]+)\./g)) {
    if (m[3]!.split(', ').includes(label)) return m[2] ?? C07_NOT_SHOWN;
  }
  return null;
}

// The as-on date sentences of the slide (dates of the committed reference data are matched by form, not by value).
const PORTFOLIO_DATE = 'Portfolio as on 30 Sep 2026.';
const EQUITY_DATE = /Equity analytics as on \d{1,2} [A-Z][a-z]{2} \d{4}/;
const COMPANY_LISTS_DATE = /Company lists as on \d{1,2} [A-Z][a-z]{2} \d{4}/;

type Verdict = 'value with date' | 'status with footnote' | 'EXPECTED GAP' | 'NOT BUILT';
type FactRow = { fact: string; where: string; seen: string; verdict: Verdict };

/** The fact table of one family: each fact the row lists, where it is on the Snapshot and what is printed, classed. */
function factTable(r: FamilyRun): FactRow[] {
  const snap = snapshotOf(r);
  const tileRow = (fact: string, id: string, date: string | RegExp | null): FactRow => {
    const t = snap.tile(id);
    const where = `C-07 ${id} "${t.label}"`;
    if (t.value !== MISSING_MARKER) {
      const dated = date === null ? false : typeof date === 'string' ? snap.onSlide.includes(date) : date.test(snap.onSlide);
      return { fact, where, seen: t.value, verdict: dated ? 'value with date' : 'EXPECTED GAP' };
    }
    const why = dashReason(snap, t.label);
    return { fact, where, seen: `${MISSING_MARKER} (${why ?? 'no reason on the slide'})`, verdict: why === null || why === C07_NOT_SHOWN ? 'EXPECTED GAP' : 'status with footnote' };
  };
  const finding = (fact: string, test: (x: string) => boolean): FactRow => {
    const i = snap.attention.findIndex(test);
    if (i < 0) return { fact, where: 'C-07 attention', seen: 'no row', verdict: 'EXPECTED GAP' };
    const x = snap.attention[i]!;
    const verdict: Verdict = x.includes(NEUTRAL_NOT_BUILT) ? 'EXPECTED GAP' : /^(Concentration|Overlap|Fund quality): /.test(x) ? 'status with footnote' : 'value with date';
    return { fact, where: `C-07 attention ${i + 1}`, seen: x.slice(0, 60), verdict };
  };
  return [
    tileRow('current value', 'F1', PORTFOLIO_DATE),
    tileRow('invested value', 'F2', PORTFOLIO_DATE),
    tileRow('unrealised G/L', 'F3', PORTFOLIO_DATE),
    tileRow('asset allocation', 'F4', PORTFOLIO_DATE),
    tileRow('market-cap exposure', 'F5', EQUITY_DATE),
    tileRow('sector exposure', 'F6', EQUITY_DATE),
    tileRow('performance against benchmarks (basis named)', 'F7', null),
    tileRow('risk-adjusted metrics (or INSUFFICIENT EVIDENCE)', 'F8', null),
    tileRow('concentration', 'F9', PORTFOLIO_DATE),
    tileRow('overlap', 'F10', COMPANY_LISTS_DATE),
    tileRow('fund quality', 'F11', null),
    finding('concentration finding', (x) => x.startsWith('Concentration:') || x.includes('per-house cap')),
    finding('overlap finding', (x) => x.startsWith('Overlap:') || /\boverlap\b/i.test(x.split('.')[0]!)),
    finding('fund-quality finding', (x) => x.startsWith('Fund quality:')),
  ];
}

/** The expected verdicts, fact by fact (the order of factTable), per family. Every EXPECTED GAP is in the report. */
const V = { v: 'value with date', s: 'status with footnote', g: 'EXPECTED GAP' } as const;
const EXPECTED: Record<FamilyId, Verdict[]> = {
  //            F1   F2   F3   F4   F5   F6   F7   F8   F9   F10  F11  conc. overlap fund quality
  // W-107a: the overlap finding of family A is DIV-03's neutral fact line (a status row with the rule's own line; was an
  // EXPECTED GAP, "its neutral fact line is not built yet")
  'family-a': [V.v, V.v, V.v, V.v, V.v, V.v, V.g, V.g, V.v, V.v, V.g, V.v, V.s, V.s],
  'family-a-no-irr': [V.v, V.v, V.v, V.v, V.v, V.v, V.g, V.g, V.v, V.v, V.g, V.v, V.s, V.s],
  'family-single-fund': [V.v, V.v, V.v, V.v, V.v, V.v, V.g, V.g, V.v, V.s, V.g, V.v, V.s, V.s],
};

// ---- the workbook -----------------------------------------------------------------------------------------------------
type Table = Array<Array<unknown>>;
const sheet = (r: FamilyRun, name: string): Table => sheetTable(sheetByName(readXlsx(r.files.book.bytes), name)) as Table;
const col = (t: Table, re: RegExp): number => { const j = t[0]!.findIndex((h) => typeof h === 'string' && re.test(h)); assert.ok(j >= 0, `a column ${re}`); return j; };
const near = (a: unknown, b: number, what: string): void => assert.ok(typeof a === 'number' && closeTo(a, b), `${what}: ${String(a)} is not ${b}`);

/** Texts of the deck (every slide shape, run, table cell, chart label, note and embedded chart cell) and of the workbook. */
const outputs = (r: FamilyRun) => seenOf(r).filter((s) => !s.where.startsWith('screen ') && s.text !== undefined) as Array<{ where: string; text: string }>;

/** The rebalancing section of the deck plan (deck-manifest.ts, modes ['RB']): no component of it may be in a Review Only deck. */
const RB_SECTION = ['C-20:proposed', 'C-27', 'C-30', 'C-31', 'C-32', 'C-33', 'C-39', 'C-28', 'C-15:post', 'C-16:post', 'C-17:post', 'C-29', 'C-23', 'C-40', 'C-26'];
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
      // D227: no verdict is written (SYN-01 is not built); the banner carries the Asset Allocation slide's own sentence.
      assert.match(snap.verdict, /^INSIGHT {2}The portfolio is reviewed against the Balanced risk profile, with /);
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
      const ov = r.screen['s2Overview'] as OverviewVM;
      const kpi = (k: string): string => displayText(ov.kpis.find((x) => x.id === k)!.figure.display);
      assert.deepEqual(['F1', 'F2', 'F3'].map((f) => snap.tile(f).value), ['cmv', 'invested', 'gain'].map(kpi));
      assert.equal(snap.tile('F4').value, ov.allocation.rows.filter((x) => x.kind === 'asset').map((x) => `${x.label} ${displayText(x.pct.display)}`).join(', '));
      const scope = r.state.lookthrough.result!.scopes.find((s) => s.key === 'family') ?? r.state.lookthrough.result!.scopes[0]!;
      const unit = r.state.review!.displayUnit;
      const eq = equityVM(scope, { unit, holdingLabel: (h: string) => r.state.review!.holdings.find((x) => x.id === h)?.instrumentName ?? '' } as never);
      assert.equal(snap.tile('F5').value, eq.marketCap.rows.map((x) => `${x.label} ${displayText(x.pct.display)}`).join(', '));
      assert.equal(snap.tile('F6').value, displayText(eq.topThreeSectors.display));
      const amc = buildAmcVM({ amc: scope.amc, holdings: r.state.review!.holdings, unit });
      assert.equal(snap.tile('F9').value, displayText(amc.rows.find((x) => x.kind === 'house')!.pct.display));
      const overlap = (r.screen['s4Overlap'] as OverlapVM[])[0]!;
      if (id === 'family-single-fund') assert.equal(overlap.pairs.length, 0, 'one fund: no pair');
      else assert.equal(snap.tile('F10').value, displayText(overlap.pairs[0]!.figure.display));
    });

    test('the hand-worked figures of the Snapshot', async () => {
      const snap = snapshotOf(await RUNS[id]());
      const t = (f: string) => snap.tile(f).value;
      if (id === 'family-single-fund') {
        assert.deepEqual([t('F1'), t('F2'), t('F3'), t('F4'), t('F9')], ['50.00', '40.00', '10.00', 'Equity 100.00%', '100.00%']);
        assert.match(snap.tile('F1').label, /\(L\)$/);
        assert.ok(snap.onSlide.includes('Absolute Return: 25.00%.'), 'F3 with its % of invested');
      } else {
        assert.deepEqual([t('F1'), t('F2'), t('F3'), t('F4'), t('F9')], ['7.70', '6.55', '1.15', 'Equity 76.62%, Debt 15.58%, Hybrid 7.79%', '52.86%']);
        assert.match(snap.tile('F1').label, /\(Cr\.\)$/);
        assert.ok(snap.onSlide.includes('Absolute Return: 17.56%.'), 'F3 with its % of invested');
        assert.ok(snap.onSlide.includes('Above the 20.00% cap: ACQ North Mutual Fund, ACQ South Mutual Fund.'));
      }
    });

    test('EXPECTED GAPS of the facts strip: F7, F8 and F11 are dashes "not shown on this slide"; F9 and F10 lack their second half', async () => {
      const snap = snapshotOf(await RUNS[id]());
      // EXPECTED GAP (C-07-review-snapshot.ts c07Facts: F7, F8 and F11 are dashOf(..., C07_NOT_SHOWN) whatever the data; the
      // C-07 renderer of screen-deck.ts passes no performance, returns or quants view-model). The row wants a value with its
      // basis and date or a status (INSUFFICIENT EVIDENCE for F8).
      for (const f of ['F7', 'F8', 'F11']) {
        assert.equal(snap.tile(f).value, MISSING_MARKER, `${f} is a dash today`);
        assert.equal(dashReason(snap, snap.tile(f).label), C07_NOT_SHOWN, `${f}: "${C07_NOT_SHOWN}" today`);
      }
      assert.ok(!snap.onSlide.includes('INSUFFICIENT EVIDENCE'), 'EXPECTED GAP: F8 prints no INSUFFICIENT EVIDENCE status today');
      // W-107b (was the EXPECTED GAP of c07Facts F9, "The top 10 stock share is not shown on this slide."; decision D4, the
      // Moderator's decision under the owner's delegation of 10 Dec 2026, he can overturn it): the top 10 company share is a
      // note of its own (words: D113), equal to the engine's figure (equity.ts top10) through the screen's equityVM.
      assert.ok(!snap.onSlide.includes('The top 10 stock share is not shown on this slide.'), 'the gap sentence is gone');
      {
        const r = await RUNS[id]();
        const scope = r.state.lookthrough.result!.scopes.find((s) => s.key === 'family') ?? r.state.lookthrough.result!.scopes[0]!;
        const eq = equityVM(scope, { unit: r.state.review!.displayUnit, holdingLabel: (h: string) => r.state.review!.holdings.find((x) => x.id === h)?.instrumentName ?? '' } as never);
        const t = eq.topTen;
        assert.equal(t.figure.value.kind, 'value', 'the engine has a top 10 figure for this family');
        assert.equal(t.count, scope.equity.top10.n);
        assert.ok(t.count >= 2, `ranked companies: ${t.count}`);
        // the words: the Moderator's decision D113 under the owner's delegation of 10 Dec 2026 (he can overturn it)
        assert.ok(snap.onSlide.includes(`The ${t.count} largest companies are ${displayText(t.figure.display)} of the gross equity looked through.`), snap.onSlide);
      }
      // W-107a (was the EXPECTED GAP of c07Facts F10): "the share of pairs at or above the high-overlap threshold" ends the F10
      // note, counted over the funds ticked in section 4 (all of them here) at the approved 35% (D-030), never the analyst's
      // threshold; the counts are taken from the screen's own overlap list (section 4, every pair with its printed figure).
      const r = await RUNS[id]();
      const shareRe = /(\d+) of the (\d+) (?:pairs share|pair shares) 35\.00% or more\./;
      if (id === 'family-single-fund') assert.doesNotMatch(snap.onSlide, shareRe, 'one fund: no pair, no share sentence');
      else {
        assert.equal(r.state.overlap.selected, null, 'every fund is ticked in section 4');
        const pairs = (r.screen['s4Overlap'] as OverlapVM[])[0]!.pairs;
        const high = pairs.filter((p) => Number(displayText(p.figure.display).replace('%', '')) >= 35).length;
        const total = pairs.length;
        assert.ok(total >= 1);
        const want = total === 1 ? `${high} of the 1 pair shares 35.00% or more.` : `${high} of the ${total} pairs share 35.00% or more.`;
        assert.match(snap.onSlide, new RegExp(`[0-9.]+%\\. ${want.replace(/[.]/g, '\\.')}`), snap.onSlide);
      }
    });

    test('the three findings: concentration, overlap and fund quality each have a row (a fired rule or a status)', async () => {
      const snap = snapshotOf(await RUNS[id]());
      // concentration: CON-01 fires (a house above the 20% cap) in every family
      assert.ok(snap.attention.some((x) => x.includes('past the 20% per-house cap')), 'CON-01 fired');
      // fund quality: a status leading with what the app could not do and why (PERF-06 has no benchmark comparison)
      // W-115a1 re-pin (D102, D103, D109; ticket check 19 amendment 6): the plain reason of the allow-list, PERF-07 counted, no id
      const fq = snap.attention.find((x) => x.startsWith('Fund quality:'))!;
      assert.equal(fq, 'Fund quality: 1 test could not be assessed: no fund could be compared with its benchmark on any reading. 1 other test found nothing. Some tests of this kind are not yet part of this review.');
      const ol = snap.attention.find((x) => x.startsWith('Overlap:'))!;
      if (id === 'family-single-fund') {
        // the single fund: the overlap is a status (no pair is possible), never a figure invented
        // W-115a1 re-pin (D103 E3: the engine's own reason, on the allow-list; no id)
        assert.equal(ol, 'Overlap: could not be assessed: the portfolio holds fewer than two funds with equity. Some tests of this kind are not yet part of this review.');
        assert.equal(snap.tile('F10').value, MISSING_MARKER);
        assert.equal(dashReason(snap, snap.tile('F10').label), 'the overlap of this portfolio is not available: the portfolio holds fewer than two funds with equity');
      } else {
        // W-107a (was the EXPECTED GAP of familyStatus, NEUTRAL_NOT_BUILT): DIV-03 evaluated and silent gives the overlap
        // family's neutral fact line, DIV-03's own silent line as section 3 prints it (the screen's view-model, cross-output)
        const s3 = (await RUNS[id]()).screen['s3Observations'] as { notFired: { ruleId: string; line: string }[] };
        const line = s3.notFired.find((n) => n.ruleId === 'DIV-03')!.line;
        assert.ok(line.startsWith('DIV-03, silent: trigger not met; no pair of the 2 funds with a company list is at or above 35.00%; '), line);
        // W-115a1 re-pin (D103 E4, D109): the screen keeps its line; the slide prints its note alone, upper-case first letter
        const note = line.slice('DIV-03, silent: trigger not met; '.length);
        assert.equal(ol, `Overlap: no finding on the data supplied. ${note.charAt(0).toUpperCase()}${note.slice(1)}. Some tests of this kind are not yet part of this review.`);
        assert.ok(!ol.includes(NEUTRAL_NOT_BUILT), ol);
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
      const exported = r.book.cells.filter((c) => typeof c.v === 'string' && /slides=C-01 /.test(c.v)).map((c) => String(c.v));
      assert.equal(exported.length, 1, 'the full deck export is in the Audit Log with its slide ids');
      const ids = /slides=([^;]*)/.exec(exported[0]!)![1]!.split(' ');
      assert.equal(ids.filter((x) => x === 'C-07').length, 1, 'one C-07');
      assert.deepEqual(ids.filter((x) => RB_SECTION.includes(x)), [], 'no rebalancing component');
      // CON-01's action sentence (the rule bank's "A (RO)") is not in a Review Only deck: the owner's ruling of 8 Dec 2026,
      // "Drop it in Review Only (Recommended)" (app/src/observations/rules/con-01.ts: the RO set has no action part; the
      // sentence stays for the rebalancing review). Not on any slide, note or cell (C-07 and C-13 among them), nor on screen.
      assert.ok(out.some((s) => s.where.includes('C-07')) && out.some((s) => s.where.includes('C-13')), 'C-07 and C-13 were read');
      assert.deepEqual(seenOf(r).filter((s) => s.text !== undefined && /\btrim/i.test(s.text)).map((s) => s.where), [], 'no "trim" in the deck, the workbook or the screen');
      const con01 = snapshotOf(r).attention.filter((x) => x.includes('past the 20% per-house cap'));
      assert.ok(con01.length > 0, 'a CON-01 attention row');
      for (const row of con01) {
        assert.ok(!row.includes('Action:'), `no "Action:" label: ${row}`);
        // the row's text before its data-quality line: exactly the two parts, labelled
        const main = row.split(String.fromCharCode(10))[0]!;
        assert.match(main, /^Diagnosis: \S.* runs \S+ of the mutual fund book, past the 20% per-house cap\. Implication: (.*)$/);
        assert.equal(main, `Diagnosis: ${/^Diagnosis: (.*?) Implication: /.exec(main)![1]} Implication: ${CON01_IMPLICATION}`);
        assert.ok(!row.includes(CON01_ACTION));
      }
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
      assert.ok(rows.some((x) => /^bytes=\d+; fileName=\S.*; kind=pptx; mode=RO; sha256=[0-9a-f]{64}; slides=C-01 /.test(String(x[detail]))), 'key order: bytes, fileName, kind, mode, sha256, slides');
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
      assert.ok(ea.some((x) => typeof x[note] === 'string' && EQUITY_DATE.test(x[note])), 'the equity analytics date, in a note');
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
  test('the Performance slide (C-22) carries the trailing returns with their date and basis; C-07 F7 stays a dash (EXPECTED GAP)', async () => {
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
    // with its basis") exists anywhere: NOT BUILT; C-07 F7 is the dash "not shown on this slide".
    const snap = snapshotOf(r);
    assert.equal(snap.tile('F7').value, MISSING_MARKER);
    assert.ok(!outputs(r).some((s) => /weighted (?:average )?3Y/i.test(s.text)));
  });

  test('family A with IRR: the deck has the fund XIRR (C-24) but C-07 F7 does not take it (EXPECTED GAP)', async () => {
    const r = await RUNS['family-a']();
    const c24 = r.fullInv.slides.find((s) => s.shapes.some((x) => x.name === 'C-24 contributors table'))!;
    const row1 = c24.tables.find((t) => t.name === 'C-24 contributors table')!.rows.find((x) => x.cells[0]?.text === MF_NAME)!;
    assert.equal(row1.cells[3]!.text, '9.12%', 'the fund XIRR from the IRR file'); // W-186: the fourth column (Market Value the second)
    assert.equal(snapshotOf(r).tile('F7').value, MISSING_MARKER);
  });
});
