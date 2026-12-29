// covers: E-71 E-127 DA-24 AC-20
// CR-0062 (fewer slides): the tables of the performance sheets share ONE slide whenever they fit on it at a type and a row height
// not under the deck's floor for a table (9 pt type; a point above and below a line, so a row of one line is 12.8 pt), where that
// saves a slide; only then a further slide. The proposed funds' tables (C-23, one title for all) all of them; the Performance Sheet
// (C-22), whose title names its tables, at most three. On the synthetic family of the performance view-model's tests (family-a),
// its lists lengthened with made-up funds. Read back from the file; PowerPoint is never started.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { PerformanceResult } from '../../../app/src/engine/returns/performance.ts';
import { buildPerformanceVM, type PerformanceVM } from '../../../app/src/views/performance.ts';
import { resolveHoldings } from '../../../app/src/engine/match/resolve-holdings.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { CONTENT_AREA, FIT } from '../../../app/src/exports/pptx/fit.ts';
import { C22_LAYOUT, c22Groups, c23Renderer, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { c23VM } from '../../../app/src/exports/pptx/screen-deck.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { committedMatchContext } from '../../helpers/match-blocks.ts';
import { fixtureById, nodeWiring, reviewOf } from '../../helpers/node-wiring.ts';
import { assertContentArea, assertLint, deckOf, tableSizes } from './sheet-deck.ts';

const W = nodeWiring();
const { review } = reviewOf(W, fixtureById('family-a'));
const { holdings } = resolveHoldings(review.holdings, committedMatchContext());
const RES = W.performance!(holdings, { blocks: {}, dates: {} }) as PerformanceResult;
const opts = { logo: null, measure: cambria, previewMarker: null };
const titleOf = (s: Slide): string => s.shapes.find((o) => o.name === 'chrome title')!.text;

/** The floor for a table, from fit.ts: 9 pt type and a point above and below a line. */
const FLOOR_PAD = FIT.onePagePads[FIT.onePagePads.length - 1]!;
const FLOOR_ROW = FIT.table.denseMin * FIT.leading + 2 * FLOOR_PAD;

/** The sheet of some buckets, one bucket's list `funds` made-up funds long (its second group, or its only one). */
function sheet(keys: readonly string[], grow?: { key: string; funds: number }): PerformanceVM {
  const res = structuredClone(RES);
  if (grow) {
    const b = res.regular.find((x) => x.key === grow.key)!;
    const g = b.groups[b.groups.length > 1 ? 1 : 0]!;
    const f = g.funds[0]!;
    g.funds = Array.from({ length: grow.funds }, (_x, i) => ({ ...f, name: `Synthetic Sample Fund ${String(i + 1).padStart(2, '0')}` }));
  }
  res.regular = res.regular.filter((b) => keys.includes(b.key));
  return buildPerformanceVM(res, 'regular');
}
const proposed = (vm: PerformanceVM): PerformanceVM => c23VM({ vm, amounts: new Map(), empty: null, noData: [] });
const c22 = async (vm: PerformanceVM): Promise<Slide[]> => (await deckOf((p) => renderC22(p, vm, opts))).inv.slides;
const c23 = async (vm: PerformanceVM): Promise<Slide[]> =>
  (await deckOf((p) => ({ ...c23Renderer(vm, cambria)(p as never, { id: 'C-23' } as never, { logo: null, previewMarker: null } as never) as { pages: number }, overflowNotes: [] }))).inv.slides;
const bodyRows = (s: Slide): number[] => s.tables.map((t) => t.rows.length - 1);
/** Every row of every table is at or above the floor, in type and in height, and the slide is whole. */
function assertAboveFloor(s: Slide): void {
  assert.ok(tableSizes(s)[0]! >= FIT.table.denseMin, `slide ${s.index}: type ${tableSizes(s)[0]} pt is under ${FIT.table.denseMin} pt`);
  for (const t of s.tables) for (const r of t.rows) assert.ok(r.h >= FLOOR_ROW - 0.01, `slide ${s.index}: a row ${r.h} pt high is under ${FLOOR_ROW} pt`);
  assertContentArea(s);
  assertLint(s);
}
/** The names of a view-model's rows, table after table. */
const names = (vm: PerformanceVM): string[] => vm.buckets.flatMap((b) => b.rows.map((r) => r.name));
const drawn = (slides: readonly Slide[]): string[] => slides.flatMap((s) => s.tables.flatMap((t) => t.rows.slice(1).map((r) => r.cells[0]!.text)));

test('the floor for a table is the code\'s: 9 pt type, a point above and below a line, a row of one line 12.8 pt', () => {
  assert.deepEqual([FIT.table.denseMin, FIT.leading, FLOOR_PAD], [9, 1.2, 1]);
  assert.ok(Math.abs(FLOOR_ROW - 12.8) < 1e-9);
  // the content area holds 33 such lines and not 34
  assert.ok(33 * FLOOR_ROW <= CONTENT_AREA.h && 34 * FLOOR_ROW > CONTENT_AREA.h);
});

test('C-23: the proposed funds\' five tables share one slide, one title, no table under the floor (they took two slides at the full row height)', async () => {
  const vm = proposed(sheet(['Debt MF', 'PMS', 'AIF', 'SIF', 'Direct Equity']));
  assert.equal(c22Groups(vm.buckets).length, 2, 'two slides\' worth at the full row height');
  const slides = await c23(vm);
  assert.equal(slides.length, 1);
  assert.equal(titleOf(slides[0]!), 'PERFORMANCE: PROPOSED FUNDS');
  assert.deepEqual(bodyRows(slides[0]!), vm.buckets.map((b) => b.rows.length));
  assert.deepEqual(slides[0]!.tables.map((t) => t.rows[0]!.cells[0]!.text), ['Debt MF', 'PMS', 'AIF', 'SIF', 'Direct Equity'], 'each table under its own name, in the sheet\'s order');
  assert.deepEqual(drawn(slides), names(vm), 'every row once, in order');
  assertAboveFloor(slides[0]!);
  // the tables stand one under the other, apart, and end where the content area ends
  const ends = slides[0]!.tables.map((t) => [t.y, t.y + t.rows.reduce((a, r) => a + r.h, 0)] as const);
  ends.slice(1).forEach(([top], i) => assert.ok(Math.abs(top - ends[i]![1] - C22_LAYOUT.gap) <= 0.6, `table ${i + 2} starts ${top - ends[i]![1]} pt under table ${i + 1}`));
  assert.ok(ends[ends.length - 1]![1] <= CONTENT_AREA.y + CONTENT_AREA.h + 0.05);
});

test('one table: on one slide up to the floor (33 lines of 12.8 pt), and only a table a row longer takes a second slide', async () => {
  for (const draw of [c22, c23]) {
    const fits = sheet(['Equity MF'], { key: 'Equity MF', funds: 21 });
    const vmFits = draw === c23 ? proposed(fits) : fits;
    assert.equal(vmFits.buckets[0]!.rows.length, 32, '32 rows and the header: 33 lines');
    const one = await draw(vmFits);
    assert.equal(one.length, 1);
    assert.doesNotMatch(titleOf(one[0]!), /\(\d+\/\d+\)/, 'no page count in the title of a table on one slide');
    assert.deepEqual(tableSizes(one[0]!), [FIT.table.denseMin]);
    assert.deepEqual(drawn(one), names(vmFits));
    assertAboveFloor(one[0]!);
    const longer = sheet(['Equity MF'], { key: 'Equity MF', funds: 22 });
    const vmLonger = draw === c23 ? proposed(longer) : longer;
    assert.equal(vmLonger.buckets[0]!.rows.length, 33, '34 lines: more than the content area holds at the floor');
    const two = await draw(vmLonger);
    assert.equal(two.length, 2);
    assert.deepEqual(two.map((s) => /\((\d\/\d)\)$/.exec(titleOf(s))?.[1]), ['1/2', '2/2']);
    for (const s of two) assertAboveFloor(s);
    assert.ok(tableSizes(two[0]!)[0]! > FIT.table.denseMin, 'two slides: the rows have the room of each, they are not at the floor');
  }
});

test('C-22: two slides\' tables share one when they fit at the floor and are at most three; tables that do not fit keep their slides', async () => {
  // Debt MF with a longer list, PMS and AIF: at the full row height Debt MF and PMS fill a slide and AIF has its own
  const vm = sheet(['Debt MF', 'PMS', 'AIF'], { key: 'Debt MF', funds: 6 });
  assert.deepEqual(c22Groups(vm.buckets).map((g) => g.tables.map((b) => b.key)), [['Debt MF', 'PMS'], ['AIF']]);
  const one = await c22(vm);
  assert.equal(one.length, 1);
  assert.equal(titleOf(one[0]!), 'PERFORMANCE SHEET: DEBT MF, PMS AND AIF', 'the title names the three tables of the slide');
  assert.deepEqual(bodyRows(one[0]!), vm.buckets.map((b) => b.rows.length));
  assert.deepEqual(drawn(one), names(vm));
  assertAboveFloor(one[0]!);
  // the footnote of the shared slide carries each table's plan and date once
  const foot = one[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text;
  for (const b of vm.buckets) assert.equal(foot.split(`${b.title}.`).length, 2, `${b.title} once in ${foot}`);
  // a Debt MF list three times as long: the three tables need more than the slide at the floor
  const long = sheet(['Debt MF', 'PMS', 'AIF'], { key: 'Debt MF', funds: 18 });
  const lines = long.buckets.reduce((a, b) => a + b.rows.length + 1, 0);
  assert.ok(lines * FLOOR_ROW + 2 * C22_LAYOUT.gap > CONTENT_AREA.h, `${lines} lines do not fit one slide at the floor`);
  const two = await c22(long);
  assert.equal(two.length, 2);
  assert.deepEqual(two.map(titleOf), ['PERFORMANCE SHEET: DEBT MF, PMS AND AIF (1/2)', 'PERFORMANCE SHEET: DEBT MF, PMS AND AIF (2/2)']);
  for (const s of two) assertAboveFloor(s);
});

test('C-22 names its tables in the title, so a slide has at most three; C-23, with one title, puts the same four tables on one slide', async () => {
  const vm = sheet(['PMS', 'AIF', 'SIF', 'Direct Equity']);
  const sheetSlides = await c22(vm);
  assert.deepEqual(sheetSlides.map(titleOf), ['PERFORMANCE SHEET: PMS, AIF AND SIF', 'PERFORMANCE SHEET: DIRECT EQUITY']);
  assert.deepEqual(sheetSlides.map((s) => s.tables.length), [3, 1]);
  assert.equal(C22_LAYOUT.most, 3);
  const own = await c23(proposed(vm));
  assert.deepEqual(own.map(titleOf), ['PERFORMANCE: PROPOSED FUNDS']);
  assert.deepEqual(own.map((s) => s.tables.length), [4]);
  assertAboveFloor(own[0]!);
  assert.ok(tableSizes(own[0]!)[0]! >= 12, 'four short tables: no smaller type than they had on two slides');
});
