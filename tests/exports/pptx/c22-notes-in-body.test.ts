// covers: AC-11 AC-20 KI-480
// W-140: D107 and D110 (the Moderator's decisions under the owner's delegation of 10 Dec 2026; he can overturn them) and the
// ticket check TC-19's four amendments. A C-22 page with no table prints its bucket's notes in one text box where the table
// would be ("C-22 notes", body size 9 pt, one paragraph per note, word for word and in the view-model's order); its footnote
// is the bucket's caption (and, on the component's last page, the section's notes). Notes that do not fit the body follow
// the caption into the footnote, and what does not fit there goes to the slide notes behind "More notes in the slide
// notes." (an existing sentence). A page with a table is unchanged. Hand-written engine results (synthetic names) through
// the real view-model and the real C-22 renderer.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BenchRow, FundRow, PerfBucket, PerfGroup, PerformanceResult } from '../../../app/src/engine/returns/performance.ts';
import type { DayNumber, Value } from '../../../app/src/model/value.ts';
import type { PerformanceVM } from '../../../app/src/views/performance.ts';
import { buildPerformanceVM } from '../../../app/src/views/performance.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { colour, CHROME, FOOTNOTE_LINES, typeSize } from '../../../app/src/exports/pptx/chrome.ts';
import { C22_LAYOUT, C22_NAMES, C22_SIZES, renderC22 } from '../../../app/src/exports/pptx/components/C-22-performance-sheet.ts';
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
const footLines = (t: string): number => cambria.lines(t, typeSize('footnote'), false, CHROME.footnote.w);
const MORE = 'More notes in the slide notes.';

describe('C-22: a table-less page prints its notes in the body (D107, D110)', () => {
  test('the notes box: in the table\'s box, body size, body colour, top-left, paragraphs equal the notes; the footnote is the caption; 5 boxes', async () => {
    const vm = vmOf(bucket('Equity MF', [SHOWN]), bucket('Hybrid MF', [NO_RETURNS]), bucket('Debt MF', [SHOWN]));
    const { inv } = await render(vm);
    const s = inv.slides[1]!;
    const box = s.shapes.find((x) => x.name === C22_NAMES.notes)!;
    const t = C22_LAYOUT.table;
    assert.deepEqual([box.x, box.y, box.w, box.h].map((x) => Math.round(x * 10) / 10), [t.x, t.y, t.width, t.bottom - t.y]);
    assert.deepEqual(box.text.split('\n'), vm.buckets[1]!.notes);
    assert.equal(box.paragraphs, vm.buckets[1]!.notes.length);
    for (const r of box.runs) {
      assert.equal(r.size, typeSize('body'));
      assert.equal(r.size, 9, 'D110: the declared size is 9 pt');
      assert.equal(r.italic, false);
      assert.equal(r.colour?.toUpperCase(), colour('textBody').replace('#', '').toUpperCase());
    }
    assert.equal(shape(s, 'chrome footnote')!.text, `${vm.buckets[1]!.title}.`);
    // text boxes as AC-20 counts them: title, footnote, section label, notes (no preview marker in this deck) = 4; with the
    // preview marker of the real decks, 5 = the budget (AC-20's family draws it)
    const boxes = (x: typeof s): number => x.shapes.filter((y) => y.hasText && y.text.trim() !== '').length;
    assert.equal(boxes(s), 4);
    assert.equal(boxes(inv.slides[0]!), 3, 'a page with a table: title, footnote, section label');
    assert.equal(C22_LAYOUT.textBoxBudget, 5);
    assert.equal(C22_SIZES.roles[C22_NAMES.notes], 'body', 'D110: declared body, so AC-20 does not read it as a footnote');
    for (const x of inv.slides) { assertContentArea(x); assertLint(x); }
  });

  test('a marker note never prints on a page without its marker (TC-19 A2); the section notes close the last page\'s footnote', async () => {
    const base = vmOf(bucket('Equity MF', [SHOWN]), bucket('Debt MF', [NO_RETURNS]));
    const marker = 'p: a figure marked p is provisional.';
    const vm = withNotes(base, 1, ['1 holding has no returns in the data and is not shown: Alpha Empty Liquid Fund.', marker], ['Section note one.']);
    const { inv } = await render(vm);
    const s = inv.slides[1]!;
    assert.equal(shape(s, C22_NAMES.notes)!.text, '1 holding has no returns in the data and is not shown: Alpha Empty Liquid Fund.');
    assert.equal(shape(s, 'chrome footnote')!.text, `${vm.buckets[1]!.title}. Section note one.`);
    assert.ok(!shape(inv.slides[0]!, 'chrome footnote')!.text.includes('Section note one.'));
  });

  test('notes that do not fit the body: whole notes in the body, then the footnote, then the slide notes behind "More notes ..."; no sentence split', async () => {
    const name = (i: number): string => `Zeta Invented Long Named Synthetic Fund ${String(i).padStart(2, '0')}-Reg(G)`;
    // 60 notes, each naming 4 synthetic 60-character funds: far more than 36 body lines
    const notes = Array.from({ length: 60 }, (_x, i) => `Synthetic note ${i + 1}: ${[0, 1, 2, 3].map((k) => name(i * 4 + k).padEnd(60, 'x')).join(', ')}.`);
    const vm = withNotes(vmOf(bucket('Debt MF', [NO_RETURNS])), 0, notes);
    const { inv } = await render(vm);
    const s = inv.slides[0]!;
    assert.equal(inv.slides.length, 1, 'no page is added (D86)');
    const body = shape(s, C22_NAMES.notes)!.text.split('\n');
    const lines = body.reduce((a, x) => a + cambria.lines(x, typeSize('body'), false, C22_LAYOUT.table.width), 0);
    assert.ok(lines * C22_LAYOUT.notes.lineHeight <= C22_LAYOUT.table.bottom - C22_LAYOUT.table.y, `${lines} lines`);
    const next = notes[body.length]!;
    assert.ok((lines + cambria.lines(next, typeSize('body'), false, C22_LAYOUT.table.width)) * C22_LAYOUT.notes.lineHeight > C22_LAYOUT.table.bottom - C22_LAYOUT.table.y, 'the next note would not fit');
    assert.deepEqual(body, notes.slice(0, body.length), 'whole notes, in order');
    const foot = shape(s, 'chrome footnote')!.text;
    assert.ok(foot.startsWith(`${vm.buckets[0]!.title}. `) && foot.endsWith(MORE), foot);
    assert.ok(footLines(foot) <= FOOTNOTE_LINES);
    const inFoot = notes.slice(body.length).filter((x) => foot.includes(x));
    const inSlideNotes = notes.slice(body.length + inFoot.length);
    assert.deepEqual(inFoot, notes.slice(body.length, body.length + inFoot.length), 'the footnote continues in order');
    assert.equal(s.notes, inSlideNotes.join(' '), 'the rest in the slide notes, in order, whole');
  });

  test('control: a page with a table is byte-identical whether or not a table-less bucket stands beside it', async () => {
    const lone = await render(vmOf(bucket('Equity MF', [SHOWN]), bucket('Debt MF', [SHOWN])));
    const mixed = await render(vmOf(bucket('Equity MF', [SHOWN]), bucket('Hybrid MF', [NO_RETURNS]), bucket('Debt MF', [SHOWN])));
    const { lib } = await import('./sheet-deck.ts');
    const part = async (bytes: Uint8Array, n: number): Promise<string> => (await lib.JSZip.loadAsync(bytes)).file(`ppt/slides/slide${n}.xml`)!.async('string');
    assert.equal(await part(mixed.bytes, 1), await part(lone.bytes, 1));
    assert.ok(!(await part(mixed.bytes, 1)).includes(C22_NAMES.notes));
    assert.ok((await part(mixed.bytes, 2)).includes(C22_NAMES.notes));
    // the Debt page: the same XML but its running slide name (pptxgenjs names a slide by its position)
    const unnamed = (x: string): string => x.replace(/<p:cSld name="Slide \d+">/, '<p:cSld>');
    assert.ok(unnamed(await part(mixed.bytes, 3)) === unnamed(await part(lone.bytes, 2)), 'the Debt page is identical');
  });
});
