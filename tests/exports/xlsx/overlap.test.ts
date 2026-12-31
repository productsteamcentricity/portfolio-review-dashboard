// covers: E-83 E-40 KI-030 KI-401 KI-402 M4 CR-0076
// The Overlap sheet (app/src/exports/xlsx/sheets/overlap.ts, architecture §14 sheet 9): the numbered fund list, then every
// pair of the engine in its order (Fund A, Fund B, Overlap %, common companies, the screen's colour band in its legend's
// words, W-85), no merged cells; band edges 14.99 / 15.00 / 34.99 / 35.00 / 49.99 / 50.00; the funds without a company list
// and an unavailable overlap as Note rows; index overlap a Note row (E-131 not built); the hybrid funds' whole-fund note a
// Note row; with no look-through, one Note row.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { CellSpec, SheetSpec } from '../../../app/src/exports/xlsx/spec.ts';
import type { OverlapFund, OverlapPair, OverlapResult, ReviewLookthrough } from '../../../app/src/model/lookthrough.ts';
import type { HoldingId } from '../../../app/src/model/ids.ts';
import type { Value } from '../../../app/src/model/value.ts';
import { OVERLAP_HEADERS as H, overlapSheet, INDEX_OVERLAP_NOT_COMPUTED } from '../../../app/src/exports/xlsx/sheets/overlap.ts';
import { HEAT_BAND_FROM_PCT, OVERLAP_ARBITRAGE_NOTE, OVERLAP_MEASURE_NOTE, heatBand, heatBandLabel } from '../../../app/src/views/overlap.ts';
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
  weightPct: v(10), hybrid: false,
});
const pair = (a: number, b: number, pct: number): OverlapPair => ({ a, b, pct: v(pct), commonCompanies: 2 });

test('the columns: no merged cells, numbers as numbers, the band header names the screen\'s colour bands', () => {
  assert.equal(sheet.name, 'Overlap');
  assert.equal(H.band, 'Band (the screen\'s colour bands: Under 15%, 15% to under 35%, 35% to under 50%, 50% or more)');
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
    assert.ok(String(cell(sheet, pairs[i]!, H.note)).includes(OVERLAP_MEASURE_NOTE));
  });
  assert.equal(cell(sheet, pairs[0]!, H.pct), 20);
  assert.equal(cell(sheet, pairs[0]!, H.band), '15% to under 35%');
  assert.ok(sheet.rows.some((r) => cell(sheet, r, H.note) === INDEX_OVERLAP_NOT_COMPUTED));
});

test('W-85 band edges (the owner\'s 15 / 35 / 50): the screen\'s band of each figure, in its legend\'s words', () => {
  const figs = [0, 14.99, 15, 34.99, 35, 49.99, 50, 100];
  const o: OverlapResult = { funds: figs.map((_x, i) => fund(i)), pairs: figs.map((x, i) => pair(0, i === 0 ? 1 : i, x)), unavailable: null, notCovered: [] };
  o.pairs[0] = { ...o.pairs[0]!, commonCompanies: 0 }; /* 0.00 with no company in common: "Under 15%", 0 in Common Companies */
  const sh = overlapSheet({ result: withOverlap(o), error: null }, S.label);
  assert.deepEqual(rowsOf(sh, 'Pair').map((r) => cell(sh, r, H.band)), [
    'Under 15%', 'Under 15%', '15% to under 35%', '15% to under 35%', '35% to under 50%', '35% to under 50%', '50% or more', '50% or more',
  ]);
  assert.deepEqual(rowsOf(sh, 'Pair').map((r) => cell(sh, r, H.pct)), figs);
  assert.equal(cell(sh, rowsOf(sh, 'Pair')[0]!, H.common), 0);
  /* one function for the three places: each band is the screen's band of the same figure */
  assert.deepEqual(rowsOf(sh, 'Pair').map((r) => cell(sh, r, H.band)), figs.map((x) => heatBandLabel(heatBand(v(x), 1) as never)));
  assert.equal(HEAT_BAND_FROM_PCT.high, 35);
});

test('W-85: the hybrid funds of the sheet named in one Note row after the scope (and upload) rows; none without a hybrid', () => {
  const o: OverlapResult = { funds: [0, 1, 2].map((i) => ({ ...fund(i), hybrid: i > 0 })), pairs: [pair(0, 1, 20), pair(0, 2, 20), pair(1, 2, 20)], unavailable: null, notCovered: [] };
  const sh = overlapSheet({ result: withOverlap(o), error: null }, S.label);
  const notes = rowsOf(sh, 'Note');
  assert.equal(cell(sh, sh.rows[0]!, H.fundA), 'Scope: Family');
  const hy = notes.find((r) => cell(sh, r, H.fundA) === 'Hybrid funds')!;
  assert.equal(cell(sh, hy, H.note), `${OVERLAP_MEASURE_NOTE} This applies to: 2. Synthetic Fund 1; 3. Synthetic Fund 2.`);
  assert.equal(sh.rows.indexOf(hy), 1, 'right after the scope row when no fund is from an uploaded statement');
  const none = overlapSheet({ result: withOverlap({ ...o, funds: o.funds.map((f) => ({ ...f, hybrid: false })) }), error: null }, S.label);
  assert.ok(!rowsOf(none, 'Note').some((r) => cell(none, r, H.fundA) === 'Hybrid funds'));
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

test('CR-0076: an arbitrage fund held is a "Left out" row with the owner\'s reason, not a fund without a company list; no such row without one', () => {
  const [a, b] = [S.review.holdings[3]!.id, S.review.holdings[4]!.id];
  const o: OverlapResult = {
    funds: [0, 1].map(fund), pairs: [pair(0, 1, 20)], unavailable: null,
    notCovered: [{ holdingId: a, code: 'arbitrage-fund', reason: 'Arbitrage fund: left out of the overlap by rule', cmv: v(4, 'cr') },
      { holdingId: b, code: 'scheme-not-in-analytics', reason: 'The scheme is not in the analytics file of its asset class', cmv: v(5, 'cr') }],
  };
  const sh = overlapSheet({ result: withOverlap(o), error: null }, S.label);
  const out = rowsOf(sh, 'Left out');
  assert.deepEqual(out.map((r) => [cell(sh, r, H.fundA), cell(sh, r, H.cr), cell(sh, r, H.pct), cell(sh, r, H.note)]), [[S.label(a), 4, null, 'Arbitrage funds are left out: their shares are counted as cash. Not in the pairs, and not at 0% overlap.']]);
  assert.deepEqual(rowsOf(sh, 'Not covered').map((r) => cell(sh, r, H.fundA)), [S.label(b)]);
  assert.equal(OVERLAP_ARBITRAGE_NOTE, 'Arbitrage funds are left out: their shares are counted as cash.');
  assert.equal(rowsOf(overlapSheet({ result: withOverlap({ ...o, notCovered: o.notCovered.slice(1) }), error: null }, S.label), 'Left out').length, 0);
});

test('F1: the first row names the scope (Family) and that the family only is a house default', () => {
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
