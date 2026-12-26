// covers: E-82 E-33 E-37 E-115 E-116 AC-07 KI-039 KI-085 Q-46 Q-47 M4
// The Debt Analytics sheet (app/src/exports/xlsx/sheets/debt-analytics.ts, architecture §14 sheet 8) on the synthetic
// sample of analytics-sample.ts: the buckets, the rating detail, issuers and sectors are the engine's full lines in its
// order, every number the engine's field; the sub-2% lines the screen folds are kept as their own rows (deck design system
// §2.4, AC-07) with the fold default in their Note; YTM and modified duration with their basis and coverage; KI-039: the
// top-30 issuer coverage is a Note row "not computed" until the engine carries it, then its figure (never 100%).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CellSpec, SheetSpec } from '../../../app/src/exports/xlsx/spec.ts';
import type { ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { Value } from '../../../app/src/model/value.ts';
import type { DayNumber } from '../../../app/src/model/value.ts';
import { debtAnalyticsSheet, ISSUER_COVERAGE_NOT_COMPUTED, MF_DATE_NOT_PASSED } from '../../../app/src/exports/xlsx/sheets/debt-analytics.ts';
import { LT_SHEET_HEADERS as H, SCOPE_NOTE } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { debtVM, LT_DEBT_AVERAGE_BASIS, LT_DEBT_YTM_MEANING, LT_NOTES } from '../../../app/src/views/lookthrough.ts';
import { dayToExcelSerial, formatDay } from '../../../app/src/engine/dates.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { BOOK_WITH_FOXTROT, FOXTROT, sample } from './analytics-sample.ts';

const S = sample();
const family = S.lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
const d = family.debt;
const sheet = debtAnalyticsSheet({ result: S.lt, error: null }, S.label);

const col = (sh: SheetSpec, name: string): number => sh.columns.findIndex((c) => c.header === name);
const cell = (sh: SheetSpec, r: CellSpec[], name: string): string | number | null => {
  const c = r[col(sh, name)];
  return c === null || c === undefined ? null : c.kind === 'fx' ? c.cached : c.v;
};
const rowsOf = (sh: SheetSpec, block: string): CellSpec[][] => sh.rows.filter((r) => cell(sh, r, H.block) === block);
const num = (x: Value<number>): number | null => (x.kind === 'value' ? x.v : null);

test('the sheet: its name, the same columns as Equity Analytics, numbers as numbers', () => {
  assert.equal(sheet.name, 'Debt Analytics');
  assert.deepEqual(sheet.columns.map((c) => c.header), Object.values(H));
  for (const r of sheet.rows) for (const name of [H.cr, H.pct, H.value]) {
    const c = r[col(sheet, name)];
    assert.ok(c === null || c === undefined || c.kind === 'num');
  }
});

test('the buckets and the lines beside them are the engine\'s, in order, with the Q-46 default mark', () => {
  const rs = rowsOf(sheet, 'Credit bucket');
  const lines = [...d.buckets.buckets, ...d.buckets.beside];
  assert.equal(rs.length, lines.length);
  lines.forEach((l, i) => {
    assert.equal(cell(sheet, rs[i]!, H.name), l.label);
    assert.equal(cell(sheet, rs[i]!, H.cr), num(l.cr));
    assert.equal(cell(sheet, rs[i]!, H.pct), num(l.pct));
    if (d.buckets.map.approved === null) assert.ok(String(cell(sheet, rs[i]!, H.note)).includes(LT_NOTES.q46));
  });
  const ofCredit = rowsOf(sheet, 'Credit bucket, of credit');
  assert.equal(ofCredit.length, 3);
  d.buckets.buckets.forEach((l, i) => assert.equal(cell(sheet, ofCredit[i]!, H.pct), num(l.pctOfCredit)));
});

test('rating groups, ratings, sectors and issuers: every engine line, the sub-2% lines kept as their own rows', () => {
  const series = [['Rating group', d.ratingGroups], ['Rating', d.ratings], ['Sector', d.sectors], ['Issuer', d.issuers]] as const;
  for (const [block, s] of series) {
    const rs = rowsOf(sheet, block);
    assert.equal(rs.length, s.lines.length, block);
    s.lines.forEach((l, i) => {
      assert.equal(cell(sheet, rs[i]!, H.name), l.label);
      assert.equal(cell(sheet, rs[i]!, H.cr), num(l.cr));
      assert.equal(cell(sheet, rs[i]!, H.pct), num(l.pct));
    });
  }
  /* Tiny Ltd., 1.5% of Delta's 20 Cr = 0.3 Cr of the 30 Cr of debt = 1.00%, is folded on the screen and kept here, with the
     fold default in its Note */
  assert.ok(d.issuers.folded?.keys.includes('Tiny Ltd.'));
  const tiny = rowsOf(sheet, 'Issuer').find((r) => cell(sheet, r, H.name) === 'Tiny Ltd.')!;
  assert.ok(Math.abs((cell(sheet, tiny, H.pct) as number) - 1) < 1e-9);
  assert.ok(String(cell(sheet, tiny, H.note)).includes(LT_NOTES.q47));
  assert.ok(!sheet.rows.some((r) => cell(sheet, r, H.kind) === 'folded'), 'no folded line: the sheet keeps the full detail');
});

/** CR-0036 (item 12): the averages' names say what they count (this book holds no hybrid fund with a debt part). */
const BASIS = ' (debt funds)';

test('YTM and modified duration: the engine\'s figures, with their basis and coverage', () => {
  const ytm = rowsOf(sheet, 'Yield').find((r) => cell(sheet, r, H.name) === `Yield to maturity${BASIS}`)!;
  assert.equal(cell(sheet, ytm, H.value), num(d.ytm.value));
  assert.equal(cell(sheet, ytm, H.value), 7);
  assert.ok(String(cell(sheet, ytm, H.note)).includes(LT_DEBT_YTM_MEANING));
  assert.ok(String(cell(sheet, ytm, H.note)).includes(LT_DEBT_AVERAGE_BASIS));
  const md = rowsOf(sheet, 'Yield').find((r) => cell(sheet, r, H.name) === `Modified duration in years${BASIS}`)!;
  assert.equal(cell(sheet, md, H.value), num(d.modifiedDuration.value));
  assert.equal(cell(sheet, md, H.unit), 'years');
  const cov = rowsOf(sheet, 'Coverage').find((r) => cell(sheet, r, H.name) === 'Coverage share')!;
  assert.equal(cell(sheet, cov, H.value), num(d.coverage.share));
});

test('KI-039, the engine\'s figure: Delta 100 (its issuers add to its total), Echo 97.00 (10 + 29 x 3 of 100), the family (100 x 20 + 97 x 10) / 30 = 99.00, whole', () => {
  const ic = d.issuerCoverage;
  const top = rowsOf(sheet, 'Issuer list coverage');
  assert.equal(top.length, 1);
  assert.equal(cell(sheet, top[0]!, H.pct), num(ic.pct));
  assert.ok(Math.abs((cell(sheet, top[0]!, H.pct) as number) - 99) < 1e-9);
  assert.equal(cell(sheet, top[0]!, H.status), null, 'every debt scheme has a figure: no partial mark');
  assert.ok(String(cell(sheet, top[0]!, H.shareOf)).includes('debt'));
  const schemes = rowsOf(sheet, 'Issuer list coverage, by scheme');
  assert.equal(schemes.length, ic.schemes.length);
  ic.schemes.forEach((s, i) => {
    assert.equal(cell(sheet, schemes[i]!, H.name), S.label(s.holdingId));
    assert.equal(cell(sheet, schemes[i]!, H.pct), num(s.pct));
  });
  assert.deepEqual(schemes.map((r) => Math.round((cell(sheet, r, H.pct) as number) * 100) / 100), [100, 97]);
  assert.ok(!sheet.rows.some((r) => String(cell(sheet, r, H.note)).includes(ISSUER_COVERAGE_NOT_COMPUTED)));
});

test('KI-039: a scheme with no stated total is a "not available" Note row with its reason; the family figure 99.00 then carries its coverage 0.75', () => {
  const F = sample(BOOK_WITH_FOXTROT);
  const fd = F.lt.scopes.find((s) => s.basis.scope.kind === 'family')!.debt;
  const sh = debtAnalyticsSheet({ result: F.lt, error: null }, F.label);
  const top = rowsOf(sh, 'Issuer list coverage')[0]!;
  assert.equal(cell(sh, top, H.pct), num(fd.issuerCoverage.pct));
  assert.ok(Math.abs((cell(sh, top, H.pct) as number) - 99) < 1e-9);
  assert.equal(cell(sh, top, H.status), STATUS.PARTIAL, 'a partly covered figure never reads as whole');
  assert.equal(cell(sh, top, H.value), (fd.issuerCoverage.pct as { coverage?: number }).coverage);
  assert.ok(Math.abs((cell(sh, top, H.value) as number) - 0.75) < 1e-9);
  const fox = rowsOf(sh, 'Issuer list coverage, by scheme').find((r) => cell(sh, r, H.name) === FOXTROT)!;
  assert.equal(cell(sh, fox, H.kind), 'Note');
  assert.equal(cell(sh, fox, H.pct), null, 'never 100 and never 0');
  assert.equal(cell(sh, fox, H.status), STATUS.NOT_AVAILABLE);
  assert.ok(String(cell(sh, fox, H.note)).includes('states no total'));
  assert.deepEqual(fd.issuerCoverage.without.map(F.label), [FOXTROT]);
});

test('KI-039: a result with the issuerCoverage field removed (an older engine) keeps the Note row "not computed"', () => {
  const { issuerCoverage: _drop, ...older } = d;
  const result: ReviewLookthrough = { ...S.lt, scopes: S.lt.scopes.map((s) => (s === family ? { ...s, debt: older as typeof d } : s)) };
  const sh = debtAnalyticsSheet({ result, error: null }, S.label);
  const rows = rowsOf(sh, 'Issuer list coverage');
  assert.equal(rows.length, 1);
  assert.equal(cell(sh, rows[0]!, H.kind), 'Note');
  assert.equal(cell(sh, rows[0]!, H.pct), null);
  assert.equal(cell(sh, rows[0]!, H.status), STATUS.NOT_AVAILABLE);
  assert.ok(String(cell(sh, rows[0]!, H.note)).includes(ISSUER_COVERAGE_NOT_COMPUTED));
  assert.equal(rowsOf(sh, 'Issuer list coverage, by scheme').length, 0);
});

test('F1: a Note row at the top names the scope (Family) and that the family only is a house default', () => {
  assert.equal(cell(sheet, sheet.rows[0]!, H.block), 'Scope');
  assert.equal(cell(sheet, sheet.rows[0]!, H.kind), 'Note');
  assert.ok(String(cell(sheet, sheet.rows[0]!, H.note)).includes(SCOPE_NOTE));
  assert.equal(cell(sheet, sheet.rows[0]!, H.name), 'Family');
});

test('F2: the MF Monitor\'s own date is printed beside yield and duration, as the screen states it', () => {
  const day = 20758 as DayNumber;
  const asOn: Value<DayNumber> = { kind: 'value', v: day, unit: 'date', prov: { sources: [], method: 'test' } };
  const sh = debtAnalyticsSheet({ result: S.lt, error: null, mfAsOn: asOn }, S.label);
  const vm = debtVM(family, { unit: 'crore', holdingLabel: S.label, mfAsOn: asOn });
  assert.ok(vm.asOn.includes(formatDay(day)));
  for (const name of [`Yield to maturity${BASIS}`, `Modified duration in years${BASIS}`]) {
    const r = rowsOf(sh, 'Yield').find((x) => cell(sh, x, H.name) === name)!;
    assert.ok(String(cell(sh, r, H.note)).includes(vm.asOn), name);
    assert.equal(cell(sh, r, H.asOn), dayToExcelSerial(day), name);
  }
  /* without the date in the input the sheet says the date is not passed to it, never that the yield has none */
  const ytm0 = rowsOf(sheet, 'Yield').find((r) => cell(sheet, r, H.name) === `Yield to maturity${BASIS}`)!;
  assert.ok(String(cell(sheet, ytm0, H.note)).includes(MF_DATE_NOT_PASSED));
  assert.equal(cell(sheet, ytm0, H.asOn), null);
});


test('no look-through, or a failed one: one Note row', () => {
  for (const input of [{ result: null, error: null }, { result: null, error: 'the rating map is missing' }]) {
    const sh = debtAnalyticsSheet(input, S.label);
    assert.equal(sh.rows.length, 1);
    assert.equal(cell(sh, sh.rows[0]!, H.kind), 'Note');
    assert.equal(cell(sh, sh.rows[0]!, H.status), STATUS.NOT_AVAILABLE);
  }
});
