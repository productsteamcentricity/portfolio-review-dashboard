// covers: E-81 E-34 E-35 E-39 E-134 KI-085 M4
// The Equity Analytics sheet (app/src/exports/xlsx/sheets/equity-analytics.ts, architecture §14 sheet 7) on the synthetic
// sample of analytics-sample.ts: every number is the engine's field (not a rounded copy), the lines of each series are the
// engine's full lines in the engine's order, the known answer Large 62 / Mid 18 / Small 20 as numbers, the coverage line,
// each excluded holding as a Note row with its reason code, the screen's default marks in the Note cells; with no
// look-through or a failed one, one Note row; the workbook places the sheet after the allocation sheets.

import { noteWords } from '../../../app/src/views/note-mark.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CellSpec, SheetSpec } from '../../../app/src/exports/xlsx/spec.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { equityAnalyticsSheet, LEFT_OUT_NOTE, LT_SHEET_HEADERS, SCOPE_NOTE } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { equityVM, LT_MIX_SHARE_OF, LT_NOTES, LT_POSITIONS_LABEL } from '../../../app/src/views/lookthrough.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { sample } from './analytics-sample.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../../app/src/exports/xlsx/overview-workbook.ts';
import { buildHoldingsVM } from '../../../app/src/views/holdings.ts';
import { lookthroughForReview } from '../../../app/src/engine/lookthrough/review-lookthrough.ts';
import { checkWorkbookBytes } from '../../../scripts/office/run-acceptance.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';
import { committedLookthroughContext, committedRatingMap } from '../../helpers/lookthrough.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';

const S = sample();
const family = S.lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
const e = family.equity;
const sheet = equityAnalyticsSheet({ result: S.lt, error: null }, S.label);

const H = LT_SHEET_HEADERS;
const col = (sh: SheetSpec, name: string): number => sh.columns.findIndex((c) => c.header === name);
const cell = (sh: SheetSpec, r: CellSpec[], name: string): string | number | null => {
  const c = r[col(sh, name)];
  return c === null || c === undefined ? null : c.kind === 'fx' ? c.cached : c.v;
};
const rowsOf = (sh: SheetSpec, block: string): CellSpec[][] => sh.rows.filter((r) => cell(sh, r, H.block) === block);
const num = (x: Value<number>): number | null => (x.kind === 'value' ? x.v : null);

test('the columns: numbers as numbers, status and note in their own columns, frozen header, filter', () => {
  assert.deepEqual(sheet.columns.map((c) => c.header), [H.block, H.name, H.kind, H.cr, H.pct, H.shareOf, H.value, H.unit, H.asOn, H.status, H.note]);
  assert.equal(sheet.name, 'Equity Analytics');
  assert.deepEqual(sheet.freeze, { rows: 1, cols: 0 });
  assert.equal(sheet.filter, true);
  for (const r of sheet.rows) for (const name of [H.cr, H.pct, H.value]) {
    const c = r[col(sheet, name)];
    assert.ok(c === null || c === undefined || c.kind === 'num', `${name} holds a number or nothing`);
  }
});

test('known answer: Large 62.00, Mid 18.00, Small 20.00 of the 100 Cr looked through, as numbers', () => {
  const mc = rowsOf(sheet, 'Market cap');
  assert.deepEqual(mc.map((r) => cell(sheet, r, H.name)), ['Large Cap', 'Mid Cap', 'Small Cap']);
  const pct = mc.map((r) => cell(sheet, r, H.pct) as number);
  const cr = mc.map((r) => cell(sheet, r, H.cr) as number);
  [62, 18, 20].forEach((x, i) => {
    assert.ok(Math.abs(pct[i]! - x) < 1e-9, `share ${pct[i]} is ${x}`);
    assert.ok(Math.abs(cr[i]! - x) < 1e-9, `Crore ${cr[i]} is ${x}`);
  });
  assert.ok(mc.every((r) => cell(sheet, r, H.shareOf) === LT_MIX_SHARE_OF));
  const exp = rowsOf(sheet, 'Exposure').find((r) => cell(sheet, r, H.name) === 'Equity exposure')!;
  assert.ok(Math.abs((cell(sheet, exp, H.cr) as number) - 100) < 1e-9);
});

test('each series block is the engine\'s full lines, in its order, every number the engine field itself', () => {
  const series = [['Market cap', e.marketCap], ['Sector', e.sectors], ['Company', e.companies]] as const;
  for (const [block, s] of series) {
    const rs = rowsOf(sheet, block);
    assert.equal(rs.length, s.lines.length, `${block}: one row per engine line (full detail, never the folded list)`);
    s.lines.forEach((l, i) => {
      assert.equal(cell(sheet, rs[i]!, H.name), l.label);
      assert.equal(cell(sheet, rs[i]!, H.kind), l.kind);
      assert.equal(cell(sheet, rs[i]!, H.cr), num(l.cr));
      assert.equal(cell(sheet, rs[i]!, H.pct), num(l.pct));
    });
  }
  /* no total row: the series carries no total of its own */
  assert.ok(!sheet.rows.some((r) => cell(sheet, r, H.kind) === 'total'));
});

test('effective equity, the top sectors, the counts and the coverage are the engine\'s fields', () => {
  const ex = rowsOf(sheet, 'Exposure');
  const by = (name: string) => ex.find((r) => cell(sheet, r, H.name) === name)!;
  assert.equal(cell(sheet, by('Effective equity, gross'), H.cr), num(e.effective.gross.cr));
  assert.equal(cell(sheet, by('Effective equity, gross'), H.pct), num(e.effective.gross.pctOfCmv));
  assert.equal(cell(sheet, by('Hedged'), H.cr), num(e.effective.hedged.cr));
  assert.equal(cell(sheet, by('Effective equity, net'), H.pct), num(e.effective.net.pctOfCmv));
  /* the screen's default marks beside these figures are in their Note cells */
  assert.ok(String(cell(sheet, by('Effective equity, gross'), H.note)).includes(LT_NOTES.whole));
  assert.ok(String(cell(sheet, by('Effective equity, net'), H.note)).includes(LT_NOTES.q50));
  const top = rowsOf(sheet, 'Top sectors')[0]!;
  assert.equal(cell(sheet, top, H.pct), num(e.sectorTop3.pct));
  // CR-0058: the largest companies together, and no line that says they are left out
  const ten = rowsOf(sheet, 'Top companies');
  assert.equal(ten.length, 1);
  assert.equal(cell(sheet, ten[0]!, H.pct), num(e.top10.pct));
  assert.equal(cell(sheet, ten[0]!, H.name), `The ${e.top10.n} largest companies together`);
  assert.equal(cell(sheet, ten[0]!, H.shareOf), cell(sheet, top, H.shareOf));
  assert.doesNotMatch(LEFT_OUT_NOTE, /compan/);
  const counts = rowsOf(sheet, 'Count');
  assert.equal(cell(sheet, counts[0]!, H.name), LT_POSITIONS_LABEL);
  assert.equal(cell(sheet, counts[0]!, H.value), num(e.positions.total));
  assert.equal(cell(sheet, counts[1]!, H.value), num(e.positions.unique));
  assert.ok(String(cell(sheet, counts[0]!, H.note)).includes(LT_NOTES.positions));
  const cov = rowsOf(sheet, 'Coverage');
  const share = cov.find((r) => cell(sheet, r, H.name) === 'Coverage share')!;
  assert.equal(cell(sheet, share, H.value), num(e.coverage.share));
  assert.equal(cell(sheet, share, H.unit), 'ratio (0 to 1)');
  assert.equal(cell(sheet, cov.find((r) => cell(sheet, r, H.name) === 'Market value looked through')!, H.cr), num(e.coverage.coveredCr));
});

test('each excluded holding is a Note row with its reason code; the commodity is excluded by design', () => {
  const ex = rowsOf(sheet, 'Excluded holding');
  assert.equal(ex.length, e.exclusions.length);
  assert.ok(ex.length >= 1);
  e.exclusions.forEach((x, i) => {
    assert.equal(cell(sheet, ex[i]!, H.kind), 'Note');
    assert.equal(cell(sheet, ex[i]!, H.name), S.label(x.holdingId));
    assert.equal(cell(sheet, ex[i]!, H.cr), num(x.cmv));
    assert.ok(String(cell(sheet, ex[i]!, H.note)).startsWith(`${x.code}: `));
  });
  assert.ok(e.exclusions.some((x) => x.code === 'scheme-not-in-analytics'));
});

test('below whole coverage (100 of 105 Cr) the shares of the part looked through carry PARTIAL COVERAGE', () => {
  assert.ok(e.coverage.share.kind === 'value' && e.coverage.share.v < 1);
  for (const r of rowsOf(sheet, 'Market cap')) assert.equal(cell(sheet, r, H.status), STATUS.PARTIAL);
});

test('in the workbook: after the allocation sheets, before the client sheets and Performance; the evaluator check passes; absent without the look-through', () => {
  const W = nodeWiring();
  const run = reviewOf(W, fixtureById('family-a'));
  const lt = lookthroughForReview(run.review, committedLookthroughContext(), { ratingMap: committedRatingMap(), amcCapPct: 20 });
  const base = { ...workbookInputFrom(run.review, run.vm), clientHoldings: buildHoldingsVM(run.review) };
  const bytes = buildOverviewWorkbook({ ...base, lookthrough: { result: lt, error: null } });
  const names = readXlsx(bytes).sheets.map((s) => s.name);
  const at = names.indexOf('Equity Analytics');
  assert.ok(at > names.indexOf('Portfolio Overview'));
  assert.ok(names.indexOf('Client Allocation') < at || names.indexOf('Client Allocation') === -1);
  assert.ok(names.indexOf('Distributor Allocation') < at || names.indexOf('Distributor Allocation') === -1);
  assert.ok(at < names.indexOf('Audit Log'));
  /* §14 order: 7 Equity Analytics, 8 Debt Analytics, 9 Overlap, next to each other */
  assert.deepEqual(names.slice(at, at + 3), ['Equity Analytics', 'Debt Analytics', 'Overlap']);
  const firstClient = names.indexOf(buildHoldingsVM(run.review).clients[0]!.title);
  if (firstClient >= 0) assert.ok(at < firstClient);
  const r = checkWorkbookBytes(bytes);
  assert.ok(r.pass, JSON.stringify(r.checks.filter((c) => !c.ok)));
  const t = sheetTable(sheetByName(readXlsx(bytes), 'Equity Analytics'));
  assert.deepEqual(t[0], Object.values(H));
  assert.ok(!readXlsx(buildOverviewWorkbook(base)).sheets.some((s) => s.name === 'Equity Analytics'));
});

test('F1, F3, F4: the scope Note row at the top; the figures left out said; the screen\'s coverage sentence beside the share', () => {
  assert.equal(cell(sheet, sheet.rows[0]!, H.block), 'Scope');
  assert.equal(cell(sheet, sheet.rows[0]!, H.name), 'Family');
  assert.equal(cell(sheet, sheet.rows[0]!, H.note), SCOPE_NOTE);
  assert.ok(sheet.rows.some((r) => cell(sheet, r, H.note) === LEFT_OUT_NOTE));
  const vm = equityVM(family, { unit: 'crore', holdingLabel: S.label });
  const share = rowsOf(sheet, 'Coverage').find((r) => cell(sheet, r, H.name) === 'Coverage share')!;
  assert.ok(String(cell(sheet, share, H.note)).includes(noteWords(vm.mix.text)));
});

test('no look-through, or a failed one: the sheet is written with one Note row, never empty, never zeros', () => {
  for (const input of [{ result: null, error: null }, { result: null, error: 'the rating map is missing' }]) {
    const sh = equityAnalyticsSheet(input, S.label);
    assert.equal(sh.rows.length, 1);
    assert.equal(cell(sh, sh.rows[0]!, H.kind), 'Note');
    assert.equal(cell(sh, sh.rows[0]!, H.cr), null);
    assert.equal(cell(sh, sh.rows[0]!, H.status), STATUS.NOT_AVAILABLE);
    assert.ok(String(cell(sh, sh.rows[0]!, H.note)).length > 0);
  }
  assert.ok(String(cell(equityAnalyticsSheet({ result: null, error: 'boom' }, S.label), equityAnalyticsSheet({ result: null, error: 'boom' }, S.label).rows[0]!, H.note)).includes('boom'));
});
