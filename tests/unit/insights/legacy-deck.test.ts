// covers: CR-0020 (ticket W221) the current dashboard's page-2 slides: nothing cut without a word, nothing past the foot band
// W-221 (review V-203 item 2): the plan the page's deck draws (app/src/insights/legacy-deck.ts) on the longest item set the
// fixture books make (the longest fund names, categories and three-part readings, more funds, categories, pairs and
// companies than a slide holds): every category and every fund prints once and in order, each table ends above the foot band,
// the closest pairs and the companies print the new deck's first six (C-45's C45_TOP) with a line saying how many of how many.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deck2CutNote, deck2Plan, deck2RowHeight, DECK2_FRAME, DECK2_TOP } from '../../../app/src/insights/legacy-deck.ts';
import { C45_TOP } from '../../../app/src/exports/pptx/components/C-45-funds-same-job.ts';
import type { CioPage2VM } from '../../../app/src/views/cio-pages-vm.ts';

const LONG_FUNDS = [
  'Aditya Birla SL CRISIL-IBX Financial Services 3 to 6 Months Debt Index Fund-Reg(G)', 'DSP Nifty Midcap 150 Quality 50 Index Fund-Reg(G)',
  'Aditya Birla SL BSE India Infrastructure Index Fund-Reg(G)', 'Motilal Oswal BSE Enhanced Value ETF', 'HDFC NIFTY200 Momentum 30 Index Fund-Reg(G)',
];
const READING = 'Persistent underperformer; Overlapping exposure; Sub-scale position';
function longest(funds: number, cats: number, pairs: number, cos: number): Extract<CioPage2VM, { mode: 'page' }> {
  return {
    mode: 'page', title: 'Mutual Funds: how many funds do the same job',
    opening: 'Rs 15.01 Cr sits in 18 equity funds whose 1,691 positions come to 792 companies. '.repeat(3).trim(),
    lines: ['Categories', 'Closest pairs', 'Companies held across funds', 'Sub-scale positions', 'The same scheme twice', 'Cost of the structure', 'Fund readings', 'Not mutual funds']
      .map((h) => ({ heading: h, text: 'Six funds, Rs 3.27 Cr, sit in the same category; the closest pair overlaps by 44% and shares 73 companies, with the rest under 30%.' })),
    funds: Array.from({ length: funds }, (_, i) => ({ key: `f${i}`, label: `${LONG_FUNDS[i % LONG_FUNDS.length]} ${i + 1}`, category: 'Solution Oriented,ETFs,FOFs', value: 'Rs 1.45 Cr', share: '4.1%', reading: READING })),
    categories: Array.from({ length: cats }, (_, i) => ({ category: `Sectoral and Thematic Equity, Index Funds and ETFs ${i + 1}`, funds: '9', value: 'Rs 6.85 Cr', share: '45.1%' })),
    pairs: Array.from({ length: pairs }, (_, i) => ({ a: LONG_FUNDS[i % 5]!, b: LONG_FUNDS[(i + 1) % 5]!, overlap: '44%', common: '73' })),
    companies: Array.from({ length: cos }, (_, i) => ({ label: `HDFC Bank Ltd. ${i + 1}`, funds: '12', value: 'Rs 1.32 Cr' })),
    heatFunds: [],
  };
}

describe('W-221 the page-2 slides of the current dashboard', () => {
  const vm = longest(25, 14, 15, 15);
  const plan = deck2Plan(vm);
  assert.equal(plan.mode, 'page');
  if (plan.mode !== 'page') return;
  const rowsOf = (b: string): string[][] => plan.slides.flatMap((s) => s.tables.filter((t) => t.block === b).flatMap((t) => t.rows));
  test('every category and every fund prints once, in order', () => {
    assert.deepEqual(rowsOf('categories').map((r) => r[0]), vm.categories.map((c) => c.category));
    assert.deepEqual(rowsOf('funds').map((r) => r[0]), vm.funds.map((f) => f.label));
  });
  test('no table and no note runs past the bottom of the content box (above the foot)', () => {
    for (const s of plan.slides) {
      for (const t of s.tables) assert.ok(t.y + t.rowH.reduce((a, b) => a + b, 0) <= DECK2_FRAME.bottom + 1e-9, `${t.block} ends at ${t.y + t.rowH.reduce((a, b) => a + b, 0)}`);
      for (const n of s.notes) assert.ok(n.y + n.h <= DECK2_FRAME.bottom + 1e-9);
      assert.ok(s.bottom <= DECK2_FRAME.bottom + 1e-9);
    }
  });
  test('row heights are measured: a three-part reading in a long fund row takes more than the house minimum', () => {
    const t = plan.slides.flatMap((s) => s.tables).find((x) => x.block === 'funds')!;
    assert.ok(t.rowH.slice(1).every((h, i) => Math.abs(h - deck2RowHeight(t.rows[i]!, t.colW)) < 1e-12));
    assert.ok(Math.max(...t.rowH) > 0.24);
    // 25 such rows do not fit one slide: the funds take more than one, each with its header
    assert.ok(plan.slides.filter((s) => s.tables.some((x) => x.block === 'funds')).length >= 2);
  });
  test('pairs and companies: the first six, as C-45, and a line naming how many of how many', () => {
    assert.equal(DECK2_TOP, C45_TOP);
    assert.equal(rowsOf('pairs').length, 6);
    assert.equal(rowsOf('companies').length, 6);
    const notes = plan.slides.flatMap((s) => s.notes.map((n) => n.text));
    assert.ok(notes.includes(deck2CutNote('pairs', 6, 15)!) && /6 closest of 15 pairs/.test(deck2CutNote('pairs', 6, 15)!));
    assert.ok(notes.includes(deck2CutNote('companies', 6, 15)!));
    assert.equal(deck2CutNote('pairs', 4, 4), null);
  });
  test('a short set: one slide of tables and one of funds, no note', () => {
    const p = deck2Plan(longest(3, 2, 2, 2));
    assert.ok(p.mode === 'page' && p.slides.length === 2 && p.slides.every((s) => s.notes.length === 0));
  });
  test('the slide text is the deck\'s house words: no dash, no "pp"', () => {
    for (const n of plan.slides.flatMap((s) => s.notes)) assert.ok(!/[\u2013\u2014]|\bpp\b/.test(n.text));
  });
});
