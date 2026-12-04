// covers: E-83 E-40 D-030 KI-030 M4
// The Overlap sheet (app/src/exports/xlsx/sheets/overlap.ts, architecture §14 sheet 9): the numbered fund list, then every
// pair of the engine in its order (Fund A, Fund B, Overlap %, common companies, the D-030 observation band), no merged
// cells; band edges 34.99 / 35.00 / 49.99 / 50.00; the funds without a company list and an unavailable overlap as Note
// rows; index overlap a Note row (E-131 not built); with no look-through, one Note row.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CellSpec, SheetSpec } from '../../../app/src/exports/xlsx/spec.ts';
import type { OverlapFund, OverlapPair, OverlapResult, ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { OVERLAP_HEADERS as H, overlapSheet, INDEX_OVERLAP_NOT_COMPUTED } from '../../../app/src/exports/xlsx/sheets/overlap.ts';
import { HEAT_BAND_FROM_PCT, OVERLAP_GROSS_NOTE } from '../../../app/src/views/overlap.ts';
import { STATUS } from '../../../app/src/model/status.ts';
import { sample } from './analytics-sample.ts';
import { SCOPE_NOTE } from '../../../app/src/exports/xlsx/sheets/equity-analytics.ts';

const S = sample();
const family = S.lt.scopes.find((s) => s.basis.scope.kind === 'family')!;
const sheet = overlapSheet({ result: S.lt, error: null }, S.label);

const col = (sh: SheetSpec, name: string): number => sh.columns.findIndex((c) => c.header === name);
const cell = (sh: SheetSpec, r: CellSpec[], name: string): string | number | null => {
  const c = r[col(sh, name)];
  return c === null || c === undefined ? null : c.kind === 'fx' ? c.cached : c.v;
};
const rowsOf = (sh: SheetSpec, kind: string): CellSpec[][] => sh.rows.filter((r) => cell(sh, r, H.row) === kind);
const num = (x: Value<number>): number | null => (x.kind === 'value' ? x.v : null);
const v = (x: number, unit: 'pct' | 'cr' = 'pct'): Value<number> => ({ kind: 'value', v: x, unit, prov: { sources: [], method: 'test' } });

const withOverlap = (o: OverlapResult): ReviewLookthrough => ({ ...S.lt, scopes: S.lt.scopes.map((s) => (s === family ? { ...s, overlap: o } : s)) });
const fund = (i: number): OverlapFund => ({
  index: i, sourceKey: `Fund ${i}`, label: `Synthetic Fund ${i}`, provider: 'equity-vendor', asOn: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no date' },
  holdingIds: [`h${i}` as HoldingId], clientIds: [], distributorIds: [], cmv: v(10, 'cr'), companies: 3, listedPct: v(100),
});
const pair = (a: number, b: number, pct: number): OverlapPair => ({ a, b, pct: v(pct), commonCompanies: 2 });

test('the columns: no merged cells, numbers as numbers, the band header names the observation threshold', () => {
  assert.equal(sheet.name, 'Overlap');
  assert.ok(H.band.includes('D-030') && H.band.includes('35.00') && H.band.includes('50.00'));
  assert.deepEqual(sheet.freeze, { rows: 1, cols: 0 });
  assert.equal(sheet.filter, true);
  assert.ok(!('merges' in sheet));
  for (const r of sheet.rows) for (const name of [H.pct, H.common, H.cr, H.companies, H.listed]) {
    const c = r[col(sheet, name)];
    assert.ok(c === null || c === undefined || c.kind === 'num');
  }
});

test('the funds are the engine\'s, numbered as on screen; the pairs are the engine\'s in its order; A and B overlap 20.00', () => {
  const o = family.overlap;
  const funds = rowsOf(sheet, 'Fund');
  assert.equal(funds.length, o.funds.length);
  o.funds.forEach((f, i) => {
    assert.equal(cell(sheet, funds[i]!, H.noA), f.index + 1);
    assert.equal(cell(sheet, funds[i]!, H.fundA), f.label);
    assert.equal(cell(sheet, funds[i]!, H.cr), num(f.cmv));
    assert.equal(cell(sheet, funds[i]!, H.companies), f.companies);
    assert.equal(cell(sheet, funds[i]!, H.listed), num(f.listedPct));
  });
  const pairs = rowsOf(sheet, 'Pair');
  assert.equal(pairs.length, o.pairs.length);
  o.pairs.forEach((p, i) => {
    assert.equal(cell(sheet, pairs[i]!, H.noA), p.a + 1);
    assert.equal(cell(sheet, pairs[i]!, H.noB), p.b + 1);
    assert.equal(cell(sheet, pairs[i]!, H.pct), num(p.pct));
    assert.equal(cell(sheet, pairs[i]!, H.common), p.commonCompanies);
    assert.ok(String(cell(sheet, pairs[i]!, H.note)).includes(OVERLAP_GROSS_NOTE));
  });
  assert.equal(cell(sheet, pairs[0]!, H.pct), 20);
  assert.equal(cell(sheet, pairs[0]!, H.band), 'below the threshold');
  assert.ok(sheet.rows.some((r) => cell(sheet, r, H.note) === INDEX_OVERLAP_NOT_COMPUTED));
});

test('D-030 band edges: 35.00 overlapping, 34.99 below; 50.00 very high, 49.99 overlapping; the screen colours are another set', () => {
  const o: OverlapResult = { funds: [0, 1, 2, 3, 4].map(fund), pairs: [pair(0, 1, 34.99), pair(0, 2, 35), pair(0, 3, 49.99), pair(0, 4, 50), pair(1, 2, 100)], unavailable: null, notCovered: [] };
  const sh = overlapSheet({ result: withOverlap(o), error: null }, S.label);
  assert.deepEqual(rowsOf(sh, 'Pair').map((r) => cell(sh, r, H.band)), ['below the threshold', 'overlapping', 'overlapping', 'very high', 'very high']);
  assert.deepEqual(rowsOf(sh, 'Pair').map((r) => cell(sh, r, H.pct)), [34.99, 35, 49.99, 50, 100]);
  /* the screen's colour bands (a marked default) cut at other points: one basis per column, the colours are not printed */
  assert.notEqual(HEAT_BAND_FROM_PCT.high, 35);
});

test('a pair without a figure, the funds without a company list and an unavailable overlap are Note rows, never 0%', () => {
  const missing: OverlapPair = { a: 0, b: 1, pct: { kind: 'missing', status: STATUS.NOT_AVAILABLE, reason: 'no figure' }, commonCompanies: 0 };
  const o: OverlapResult = {
    funds: [0, 1].map(fund), pairs: [missing], unavailable: null,
    notCovered: [{ holdingId: S.review.holdings[3]!.id, code: 'scheme-not-in-analytics', reason: 'The scheme is not in the analytics file of its asset class', cmv: v(5, 'cr') }],
  };
  const sh = overlapSheet({ result: withOverlap(o), error: null }, S.label);
  const p = rowsOf(sh, 'Pair')[0]!;
  assert.equal(cell(sh, p, H.pct), null);
  assert.equal(cell(sh, p, H.band), null);
  assert.equal(cell(sh, p, H.status), STATUS.NOT_AVAILABLE);
  const nc = rowsOf(sh, 'Not covered')[0]!;
  assert.equal(cell(sh, nc, H.fundA), S.label(S.review.holdings[3]!.id));
  assert.equal(cell(sh, nc, H.pct), null);
  assert.ok(String(cell(sh, nc, H.note)).startsWith('scheme-not-in-analytics: '));
  const none: OverlapResult = { funds: [fund(0)], pairs: [], unavailable: { kind: 'missing', status: STATUS.NOT_APPLICABLE, reason: 'the scope holds fewer than two funds with equity' }, notCovered: [] };
  const su = overlapSheet({ result: withOverlap(none), error: null }, S.label);
  const u = rowsOf(su, 'Note').find((r) => cell(su, r, H.status) === STATUS.NOT_APPLICABLE)!;
  assert.ok(String(cell(su, u, H.note)).includes('The scope holds fewer than two funds with equity'));
  assert.equal(rowsOf(su, 'Pair').length, 0);
});

test('F1: the first row names the scope (Family) and that the family only is a default awaiting the owner', () => {
  assert.equal(cell(sheet, sheet.rows[0]!, H.row), 'Note');
  assert.equal(cell(sheet, sheet.rows[0]!, H.fundA), 'Scope: Family');
  assert.equal(cell(sheet, sheet.rows[0]!, H.note), SCOPE_NOTE);
});

test('no look-through, or a failed one: one Note row', () => {
  for (const input of [{ result: null, error: null }, { result: null, error: 'boom' }]) {
    const sh = overlapSheet(input, S.label);
    assert.equal(sh.rows.length, 1);
    assert.equal(cell(sh, sh.rows[0]!, H.row), 'Note');
    assert.equal(cell(sh, sh.rows[0]!, H.status), STATUS.NOT_AVAILABLE);
  }
});
