// covers: AC-11 AC-20 KI-480
// W-133: D84, D85 (2) and (3), D86 (the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn
// them). A performance group with no fund row is not drawn, so no benchmark row stands alone, and "Benchmarks as on <date>."
// (or "Benchmarks: <reason>.") prints only when a benchmark row is printed. A bucket with no row draws no table on the screen
// or on the slide C-22, leaves out the returns note and keeps the sentences that say why no fund is shown. No new words:
// every sentence below is one the view printed before. Hand-written engine results (synthetic names) through the real view,
// the real C-22 renderer and the real screen component; then the sample family "family-a-fifty" through the real store.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import type { BenchRow, FundRow, PerfBucket, PerfGroup, PerformanceResult } from '../../app/src/engine/returns/performance.ts';
import type { DayNumber, Value } from '../../app/src/model/value.ts';
import { STATUS } from '../../app/src/model/status.ts';
import type { PerformanceBucketVM, PerformanceVM } from '../../app/src/views/performance.ts';
import { buildPerformanceVM, RETURNS_NOTE } from '../../app/src/views/performance.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { CHROME, typeSize } from '../../app/src/exports/pptx/chrome.ts';
import { C22_NAMES, renderC22 } from '../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
import { assertContentArea, assertLint, deckOf } from '../exports/pptx/sheet-deck.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { loadLegacyHost, overviewVariants, sampleFixtures } from '../fixtures/make-books.ts';
import { runFamily } from '../helpers/full-review.ts';

const prov = { sources: [], method: 't' };
const DAY: Value<DayNumber> = { kind: 'value', v: 20757 as DayNumber, unit: 'date', prov } as Value<DayNumber>;
const v = (x: number): Value<number> => ({ kind: 'value', v: x, unit: 'pct', prov } as unknown as Value<number>);
const R = { '1Y': v(7.1), '3Y': v(6.2) };
const fund = (name: string, key: string | null, r: FundRow['r'] = R): FundRow => ({ name, key, holdingIds: [], plan: 'regular', inception: null, aum: v(1), r, mcap: {}, debt: {} } as unknown as FundRow);
const BENCH: BenchRow = { name: 'Invented Liquid Index', r: R };
const group = (label: string, funds: FundRow[], o: Partial<PerfGroup> = {}): PerfGroup => ({ label, funds, benchmarks: [BENCH], missingBenchmarks: [], noBenchmarkNamed: false, noBenchmarkReason: null, ...o });
const bucket = (key: string, groups: PerfGroup[], o: Partial<PerfBucket> = {}): PerfBucket => ({ key, cols: ['1Y', '3Y'], mcap: false, debt: true, hasBenchmarks: true, asOn: DAY, benchAsOn: DAY, groups, ...o } as unknown as PerfBucket);
const vmOf = (...buckets: PerfBucket[]): PerformanceVM => buildPerformanceVM({ regular: buckets, direct: null, noDirectTwin: [], leftOut: [] } as unknown as PerformanceResult);
const rowsOf = (b: PerformanceBucketVM): string[] => b.rows.map((x) => `${x.kind}:${x.name}`);

// a matched fund with no returns, alone in its group, with a benchmark (the ticket check's probe)
const NO_RETURNS = group('Liquid Fund', [fund('Alpha Empty Liquid Fund', 'K1', {})]);
// a PMS group that is not all equity (no benchmark by rule), whose only strategy is not matched
const PMS_NON_EQUITY = group('Fixed Income', [fund('Zeta Invented Debt PMS', null, {})], { benchmarks: [], noBenchmarkNamed: true, noBenchmarkReason: 'not-all-equity' });
const SHOWN = group('Overnight Fund', [fund('Alpha Overnight Fund', 'K2')]);
const SENT_NO_RETURNS = '1 holding has no returns in the data and is not shown: Alpha Empty Liquid Fund.';
const SENT_UNMATCHED_PMS = '1 holding is not matched to the return data, so its returns are not shown: Zeta Invented Debt PMS.';
const SENT_NOT_ALL_EQUITY = 'No benchmark is shown for Fixed Income: an equity index is used for a PMS or AIF group only when every holding in it is an equity holding.';

describe('bucketVM: a dropped group keeps its reasons (D84 (a)); the returns note only under a table (D85 (2))', () => {
  test('a matched fund with no returns and a benchmark: the group and its benchmark row are not drawn; the reason stays; no date', () => {
    const b = vmOf(bucket('Debt MF', [NO_RETURNS])).buckets[0]!;
    assert.deepEqual(b.rows, []);
    assert.deepEqual(b.notes, [SENT_NO_RETURNS]);
  });

  test('a PMS group that is not all equity, its strategy unmatched: not drawn; both reasons stay, in D80 order', () => {
    const b = vmOf(bucket('PMS', [PMS_NON_EQUITY], { benchAsOn: null })).buckets[0]!;
    assert.deepEqual(b.rows, []);
    assert.deepEqual(b.notes, [SENT_UNMATCHED_PMS, SENT_NOT_ALL_EQUITY]);
  });

  test('beside a shown group: the dropped groups\' reasons stay and the date prints, because a benchmark row is printed', () => {
    const b = vmOf(bucket('Debt MF', [SHOWN, NO_RETURNS, PMS_NON_EQUITY])).buckets[0]!;
    assert.deepEqual(rowsOf(b), ['group:Overnight Fund', 'fund:Alpha Overnight Fund', 'bench:Invented Liquid Index']);
    assert.deepEqual(b.notes, [RETURNS_NOTE, 'Benchmarks as on 31 Oct 2026.', SENT_UNMATCHED_PMS, SENT_NO_RETURNS, SENT_NOT_ALL_EQUITY]);
  });

  test('"Benchmarks: <reason>." (a date that could not be read) prints only when a benchmark row is printed', () => {
    const bad = { kind: 'missing', status: STATUS.INVALID_SOURCE, reason: 'benchmark date text unreadable' } as unknown as Value<DayNumber>;
    const withRow = vmOf(bucket('Debt MF', [SHOWN], { benchAsOn: bad })).buckets[0]!;
    assert.deepEqual(withRow.notes, [RETURNS_NOTE, 'Benchmarks: benchmark date text unreadable.']);
    const without = vmOf(bucket('Debt MF', [NO_RETURNS], { benchAsOn: bad })).buckets[0]!;
    assert.deepEqual(without.notes, [SENT_NO_RETURNS]);
  });
});

describe('C-22: a bucket with no table among full ones (D84 (b), CR-0039)', () => {
  test('it takes no slide; the last footnote counts its holding with the reason, without its name (V-231); inside the content area; lint clean', async () => {
    const vm = vmOf(bucket('Equity MF', [SHOWN]), bucket('Hybrid MF', [NO_RETURNS]), bucket('Debt MF', [SHOWN]));
    const { inv, result } = await deckOf((p) => renderC22(p, vm, { logo: null, measure: cambria, previewMarker: null }));
    assert.equal(result.pages, 1);
    const s = inv.slides[0]!;
    assert.deepEqual(s.tables.map((t) => [t.name, t.rows[0]!.cells[0]!.text]), [[C22_NAMES.table(0), 'Equity MF'], [C22_NAMES.table(1), 'Debt MF']]);
    assert.ok(!s.shapes.some((x) => x.name === C22_NAMES.notes), 'no notes box on a slide with a table');
    assert.ok(s.shapes.find((x) => x.name === 'chrome footnote')!.text.includes(' 1 holding (Hybrid MF) has no returns in the data. '));
    assert.ok(!result.figures.some((f) => f.bucket === 'Hybrid MF'), 'no figure of the empty bucket');
    assertContentArea(s); assertLint(s);
  });
});

describe('screen: the hook-free bucket component (D85 (3))', () => {
  const file = path.join(import.meta.dirname, '..', '..', 'app', 'src', 'ui', 'sections', 's5-performance.tsx');
  test('an empty bucket renders its title and each note and no table; a bucket with rows still renders its table', async () => {
    const { PerformanceBucket } = (await loadTsx(file)) as { PerformanceBucket: (p: { b: PerformanceBucketVM }) => unknown };
    const vm = vmOf(bucket('Hybrid MF', [NO_RETURNS, PMS_NON_EQUITY], { benchAsOn: null }), bucket('Debt MF', [SHOWN]));
    const empty = render(PerformanceBucket({ b: vm.buckets[0]! }));
    assert.ok(!empty.elements.some((e) => e.startsWith('table')), empty.elements.join(' '));
    assert.ok(!empty.elements.some((e) => e.startsWith('div.table-scroll')));
    assert.ok(empty.text.includes(vm.buckets[0]!.title), empty.text);
    for (const n of vm.buckets[0]!.notes) assert.ok(empty.text.includes(n), n);
    assert.ok(!empty.text.includes(RETURNS_NOTE));
    const full = render(PerformanceBucket({ b: vm.buckets[1]! }));
    assert.ok(full.elements.includes('table.data performance'), full.elements.join(' '));
    assert.ok(full.text.includes('Alpha Overnight Fund') && full.text.includes(RETURNS_NOTE), full.text);
  });
});

describe('family-a-fifty, Debt MF (the financial review\'s F4)', () => {
  test('the bucket with no table takes no slide of its own (CR-0039); its two sentences are on the screen, in order', async () => {
    const host = loadLegacyHost();
    const s = sampleFixtures(host);
    const f = overviewVariants(host.XLSX, s.book, 'family-a').find((x) => x.id === 'family-a-fifty')!;
    const r = await runFamily({ baseName: `${f.id}.xlsx`, base: f.bytes });
    const b = (r.screen['s5Performance'] as PerformanceVM).buckets.find((x) => x.key === 'Debt MF')!;
    assert.deepEqual(b.rows, []);
    assert.equal(b.notes.length, 2, b.notes.join(' | '));
    assert.ok(b.notes[0]!.startsWith('6 holdings are not matched to the return data, so their returns are not shown: '), b.notes[0]);
    assert.ok(b.notes[1]!.startsWith('Benchmark returns not in the data, so not shown: '), b.notes[1]);
    const slides = r.fullInv.slides.filter((x) => x.shapes.some((y) => y.name === 'chrome title' && y.text.startsWith('PERFORMANCE SHEET')));
    assert.ok(slides.length > 0);
    for (const x of slides) {
      assert.ok(!x.tables.some((t) => t.rows[0]!.cells[0]!.text === 'Debt MF'));
      const foot = x.shapes.find((y) => y.name === 'chrome footnote')!.text;
      assert.ok(cambria.lines(foot, typeSize('footnote'), false, CHROME.footnote.w) <= 2 && !foot.includes('More notes'), foot);
      assert.equal(x.notes, '');
    }
  });
});
