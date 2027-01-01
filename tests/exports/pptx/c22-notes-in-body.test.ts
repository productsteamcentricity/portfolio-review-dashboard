// covers: AC-11 AC-20 KI-480
// CR-0039 (the owner's brief of 26 Dec 2026, which replaces D107 and D110 here): a bucket with no row takes no slide of its own;
// its notes go to the footnote of the table before it when there is room. Only when no bucket has a table does C-22 print one
// slide with the notes in a text box, at a size the fit helper chooses, whole notes only. Hand-written engine results (synthetic
// names) through the real view-model and the real C-22 renderer.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BenchRow, FundRow, PerfBucket, PerfGroup, PerformanceResult } from '../../../app/src/engine/returns/performance.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { PerformanceVM } from '../../../app/src/views/performance.ts';
import { buildPerformanceVM } from '../../../app/src/views/performance.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { colour, CHROME, FOOTNOTE_LINES, typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { C22_NAMES, C22_SIZES, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { assertContentArea, assertLint, deckOf } from './sheet-deck.ts';

const prov = { sources: [], method: 't' };
const DAY: Value<DayNumber> = { kind: 'value', v: 20757 as DayNumber, unit: 'date', prov } as Value<DayNumber>;
const v = (x: number): Value<number> => ({ kind: 'value', v: x, unit: 'pct', prov } as unknown as Value<number>);
const R = { '1Y': v(7.1), '3Y': v(6.2) };
const fund = (name: string, key: string | null, r: FundRow['r'] = R): FundRow => ({ name, key, holdingIds: [], plan: 'regular', inception: null, aum: v(1), r, mcap: {}, debt: {} } as unknown as FundRow);
const BENCH: BenchRow = { name: 'Invented Liquid Index', r: R };
const group = (label: string, funds: FundRow[]): PerfGroup => ({ label, funds, benchmarks: [BENCH], missingBenchmarks: [], noBenchmarkNamed: false, noBenchmarkReason: null });
const bucket = (key: string, groups: PerfGroup[]): PerfBucket => ({ key, cols: ['1Y', '3Y'], mcap: false, debt: true, hasBenchmarks: true, asOn: DAY, benchAsOn: DAY, groups } as unknown as PerfBucket);
const vmOf = (...buckets: PerfBucket[]): PerformanceVM => buildPerformanceVM({ regular: buckets, direct: null, noDirectTwin: [], leftOut: [] } as unknown as PerformanceResult);
const SHOWN = group('Overnight Fund', [fund('Alpha Overnight Fund', 'K2')]);
const NO_RETURNS = group('Liquid Fund', [fund('Alpha Empty Liquid Fund', 'K1', {})]);
/** A view-model whose bucket `i` carries these notes (a test of the layout only: the sentences are synthetic). */
const withNotes = (vm: PerformanceVM, i: number, notes: string[], sectionNotes: string[] = vm.notes): PerformanceVM =>
  ({ ...vm, notes: sectionNotes, buckets: vm.buckets.map((b, j) => (j === i ? { ...b, notes } : b)) });
const render = (vm: PerformanceVM) => deckOf((p) => renderC22(p, vm, { logo: null, measure: cambria, previewMarker: null }));
const shape = (s: { shapes: Array<{ name: string; text: string }> }, name: string) => s.shapes.find((x) => x.name === name);

describe('C-22: a bucket with no table (CR-0039)', () => {
  test('beside tables: no slide of its own; the last footnote counts its holding and does not name it (V-231)', async () => {
    const vm = vmOf(bucket('Equity MF', [SHOWN]), bucket('Hybrid MF', [NO_RETURNS]), bucket('Debt MF', [SHOWN]));
    const { inv } = await render(vm);
    assert.equal(inv.slides.length, 1);
    const s = inv.slides[0]!;
    assert.equal(shape(s, 'chrome title')!.text, 'PERFORMANCE SHEET: EQUITY MF AND DEBT MF');
    assert.equal(s.tables.length, 2);
    assert.ok(!s.shapes.some((x) => x.name === C22_NAMES.notes));
    const foot = shape(s, 'chrome footnote')!.text;
    assert.ok(foot.includes(' 1 holding (Hybrid MF) has no returns in the data. ') && !foot.includes('Alpha Empty Liquid Fund'), foot);
    assertContentArea(s); assertLint(s);
  });

  test('alone: one slide, the notes in one text box at 12 pt or more, the bucket and its plan in the footnote; whole notes only', async () => {
    const one = vmOf(bucket('Debt MF', [NO_RETURNS]));
    const many = withNotes(one, 0, Array.from({ length: 60 }, (_x, i) => `Synthetic note ${i + 1}: ${'Zeta Invented Long Named Synthetic Fund '.repeat(5).trim()}.`));
    for (const vm of [one, many]) {
      const { inv } = await render(vm);
      assert.equal(inv.slides.length, 1);
      const s = inv.slides[0]!;
      const box = s.shapes.find((x) => x.name === C22_NAMES.notes)!;
      const printed = box.text.split('\n');
      assert.deepEqual(printed, vm.buckets[0]!.notes.slice(0, printed.length), 'whole notes, in order');
      assert.ok(printed.length === vm.buckets[0]!.notes.length || printed.length > 5);
      for (const r of box.runs) { assert.ok(r.size! >= 12); assert.equal(r.colour?.toUpperCase(), colour('textBody').replace('#', '').toUpperCase()); }
      const foot = shape(s, 'chrome footnote')!.text;
      assert.equal(foot, `${vm.buckets[0]!.title}.`);
      assert.ok(cambria.lines(foot, typeSize('footnote'), false, CHROME.footnote.w) <= FOOTNOTE_LINES);
      assert.equal(s.notes, '');
      assertContentArea(s);
    }
    assert.equal(C22_SIZES.roles[C22_NAMES.notes], 'body', 'declared body, so AC-20 does not read it as a footnote');
  });

  test('a mark is printed only beside its note: a marker note no row carries is not in the footnote', async () => {
    const vm = withNotes(vmOf(bucket('Equity MF', [SHOWN])), 0, ['* Weighted returns: a marked figure is provisional.', 'A plain note.']);
    const { inv } = await render(vm);
    const foot = shape(inv.slides[0]!, 'chrome footnote')!.text;
    assert.ok(foot.includes('A plain note.') && !foot.includes('provisional'), foot);
  });
});
