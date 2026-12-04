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
import { debtAnalyticsSheet, ISSUER_COVERAGE_NOT_COMPUTED } from '../../../app/src/exports/xlsx/sheets/debt-analytics.ts';
import { LT_SHEET_HEADERS as H } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';
import { LT_DEBT_AVERAGE_BASIS, LT_DEBT_YTM_MEANING, LT_NOTES } from '../../../app/src/views/lookthrough.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { sample } from './analytics-sample.ts';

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
  /* Tiny Ltd. at 1.5% is folded on the screen and kept here, with the fold default in its Note */
  assert.ok(d.issuers.folded?.keys.includes('Tiny Ltd.'));
  const tiny = rowsOf(sheet, 'Issuer').find((r) => cell(sheet, r, H.name) === 'Tiny Ltd.')!;
  assert.ok(Math.abs((cell(sheet, tiny, H.pct) as number) - 1.5) < 1e-9);
  assert.ok(String(cell(sheet, tiny, H.note)).includes(LT_NOTES.q47));
  assert.ok(!sheet.rows.some((r) => cell(sheet, r, H.kind) === 'folded'), 'no folded line: the sheet keeps the full detail');
});

test('YTM and modified duration: the engine\'s figures, with their basis and coverage', () => {
  const ytm = rowsOf(sheet, 'Yield').find((r) => cell(sheet, r, H.name) === 'Yield to maturity')!;
  assert.equal(cell(sheet, ytm, H.value), num(d.ytm.value));
  assert.equal(cell(sheet, ytm, H.value), 7);
  assert.ok(String(cell(sheet, ytm, H.note)).includes(LT_DEBT_YTM_MEANING));
  assert.ok(String(cell(sheet, ytm, H.note)).includes(LT_DEBT_AVERAGE_BASIS));
  const md = rowsOf(sheet, 'Yield').find((r) => cell(sheet, r, H.name) === 'Modified duration')!;
  assert.equal(cell(sheet, md, H.value), num(d.modifiedDuration.value));
  assert.equal(cell(sheet, md, H.unit), 'years');
  const cov = rowsOf(sheet, 'Coverage').find((r) => cell(sheet, r, H.name) === 'Coverage share')!;
  assert.equal(cell(sheet, cov, H.value), num(d.coverage.share));
});

test('KI-039: without the engine\'s figure a Note row says the top-30 issuer coverage is not computed; with it, the figure', () => {
  const rows = rowsOf(sheet, 'Issuer list coverage');
  assert.equal(rows.length, 1);
  assert.equal(cell(sheet, rows[0]!, H.kind), 'Note');
  assert.equal(cell(sheet, rows[0]!, H.pct), null);
  assert.equal(cell(sheet, rows[0]!, H.status), STATUS.NOT_AVAILABLE);
  assert.ok(String(cell(sheet, rows[0]!, H.note)).includes(ISSUER_COVERAGE_NOT_COMPUTED));
  /* a later engine (client readers part 2) carries issuerCoverage: the row reads it as it is */
  const pct: Value<number> = { kind: 'value', v: 87.5, unit: 'pct', prov: { sources: [], method: 'test' }, coverage: 0.9 };
  const withIt: ReviewLookthrough = { ...S.lt, scopes: S.lt.scopes.map((s) => (s === family ? { ...s, debt: { ...s.debt, issuerCoverage: { pct, schemes: [], without: [] } } } : s)) };
  const sh = debtAnalyticsSheet({ result: withIt, error: null }, S.label);
  const r = rowsOf(sh, 'Issuer list coverage');
  assert.equal(r.length, 1);
  assert.equal(cell(sh, r[0]!, H.pct), 87.5);
  assert.equal(cell(sh, r[0]!, H.status), STATUS.PARTIAL);
  const none: Value<number> = { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no record states a total' };
  const withMissing: ReviewLookthrough = { ...S.lt, scopes: S.lt.scopes.map((s) => (s === family ? { ...s, debt: { ...s.debt, issuerCoverage: { pct: none, schemes: [], without: [] } } } : s)) };
  const sm = debtAnalyticsSheet({ result: withMissing, error: null }, S.label);
  const m = rowsOf(sm, 'Issuer list coverage')[0]!;
  assert.equal(cell(sm, m, H.pct), null, 'never 100% for a missing figure');
  assert.ok(String(cell(sm, m, H.note)).includes('No record states a total'));
});

test('no look-through, or a failed one: one Note row', () => {
  for (const input of [{ result: null, error: null }, { result: null, error: 'the rating map is missing' }]) {
    const sh = debtAnalyticsSheet(input, S.label);
    assert.equal(sh.rows.length, 1);
    assert.equal(cell(sh, sh.rows[0]!, H.kind), 'Note');
    assert.equal(cell(sh, sh.rows[0]!, H.status), STATUS.NOT_AVAILABLE);
  }
});
