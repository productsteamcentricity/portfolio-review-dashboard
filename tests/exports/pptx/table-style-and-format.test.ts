// covers: AC-20 DA-31 BR-9.5
// CR-0035: the one table style (table-style.ts) and the one formatter (deck-format.ts) of the client-ready deck.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cellBorders, TABLE_ROW, tableCell } from '../../../app/src/exports/pptx/table-style.ts';
import { deckAmount, DECK_EMPTY, deckDate, deckDifference, deckMoney, deckPct, deckUnitName, deckValue, slideUnit } from '../../../app/src/exports/pptx/deck-format.ts';
import { displayMoney } from '../../../app/src/views/format.ts';
import { colour } from '../../../app/src/exports/pptx/chrome.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { Value } from '../../../app/src/model/value.ts';

test('every kind of row: its fill, its text colour, its weight', () => {
  const look = Object.fromEntries(Object.keys(TABLE_ROW).map((k) => { const o = tableCell(k as keyof typeof TABLE_ROW, 'x').options!; return [k, [o.fill!.color, o.color, o.bold, o.italic]]; }));
  assert.deepEqual(look, {
    header: ['000000', 'FFFFFF', true, false], assetClass: ['BFBFBF', '000000', true, false], product: ['D9D9D9', '000000', true, false],
    grandTotal: ['000000', 'FFFFFF', true, false], category: ['D9D9D9', '000000', true, false], benchmark: ['FFF8E1', '5C3E17', false, true],
    exit: ['FBE5D6', '000000', false, false], exitAction: ['FDE9D9', '000000', false, false], body: ['FFFFFF', '000000', false, false],
    sleeve: ['DBC8B2', '000000', true, false], reduced: ['FFF8E1', '000000', false, false], toppedUp: ['DBC8B2', '000000', false, false], added: ['E6F4E6', '000000', false, false], band: ['F4EEE6', '000000', false, false],
  });
});

test('every cell: four borders of its variant, 0.05 and 0.10 in margins, centred both ways, a name left', () => {
  const o = tableCell('body', '1.00').options!;
  assert.deepEqual([o.align, o.valign, o.margin], ['center', 'middle', [3.6, 7.2, 3.6, 7.2]]);
  assert.equal(o.border!.length, 4);
  assert.deepEqual([tableCell('body', 'A', { name: true, indent: 9 }).options!.align, tableCell('body', 'A', { name: true, indent: 9 }).options!.margin![3]], ['left', 16.2]);
  assert.equal(tableCell('header', 'A', { name: true }).options!.align, 'center');
  assert.deepEqual((['data', 'ink', 'allocation'] as const).map((v) => [cellBorders(v)[0].pt, cellBorders(v)[3].color]), [[0.5, 'D9D9D9'], [0.5, '000000'], [1, 'D9D9D9']]);
});

test('a negative figure is red, but white on a black row', () => {
  assert.equal(tableCell('body', '-1.00%', { negative: true }).options!.color, colour('negative'));
  assert.equal(tableCell('benchmark', '-1.00%', { negative: true }).options!.color, colour('negative'));
  assert.equal(tableCell('grandTotal', '-1.00%', { negative: true }).options!.color, 'FFFFFF');
});

test('a difference: basis points under 1%, a percentage from 1%, the side chosen on the figure printed', () => {
  assert.deepEqual([0.68, 0.994, 0.996, 1, 8.7, 14.62, -0.79, -6.35, 0].map((v) => deckDifference(v)), ['68 bps', '99 bps', '1.00%', '1.00%', '8.70%', '14.62%', '-79 bps', '-6.35%', '0 bps']);
  assert.deepEqual([0.68, 8.7, -0.79, 0, 0.001].map((v) => deckDifference(v, { signed: true })), ['+68 bps', '+8.70%', '-79 bps', '0 bps', '0 bps']);
});

test('amounts: one unit for a slide, shown with the amount or in the header; the figure is the screen\'s', () => {
  assert.deepEqual([slideUnit([0.6217, 0.3094]), slideUnit([0.6, 7.45]), slideUnit([-3]), slideUnit([0.996])], ['lakh', 'crore', 'crore', 'crore']);
  assert.deepEqual([deckMoney(0.6217, 'lakh'), deckMoney(-7.45, 'crore'), deckAmount(31.07, 'lakh'), deckUnitName('lakh')], ['₹62.17 L', '-₹7.45 Cr', '3,107.00', '₹ Lakh']);
  const v: Value<number> = { kind: 'value', v: 1.005, unit: 'crore', prov: { sources: [], method: 'test' } };
  for (const u of ['crore', 'lakh'] as const) assert.equal(deckAmount(1.005, u), displayMoney(v, u).text);
});

test('percentages, dates and empty cells', () => {
  assert.deepEqual([deckPct(37.465), deckPct(-0.001)], ['37.47%', '0.00%']);
  assert.equal(deckDate(ymdToDay(2027, 3, 7)!), '7 Mar 2027');
  assert.deepEqual(DECK_EMPTY, { unknown: 'NA', none: '-' });
  assert.equal(deckValue({ kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA' } as Value<number>, deckPct), 'NA');
});
