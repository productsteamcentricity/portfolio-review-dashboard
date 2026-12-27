// covers: E-55 DA-18 OD-1
// C-11 AMC allocation (CR-0038) on the engine's concentration of a synthetic book, in Crore (book 100.00): Bravo 20.01 (above the 20%
// cap: strictly above), Alpha 20.00 (within: exactly the cap is no breach), Charlie 19.99, Delta 19.00, Echo 18.00, no house given
// 3.00. One native bar chart over the full width: Bravo's bar red, the others gold; the cap in the footnote. A client's scope has no
// cap test: no cap in words, no red bar.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { reviewOf } from '../../helpers/lookthrough-world.ts';
import { AMC_CAP_PCT, amcHouseNames, computeAmc } from '../../../app/src/engine/aggregate/amc.ts';
import { AMC_NOT_GIVEN_LABEL, buildAmcVM } from '../../../app/src/views/amc.ts';
import type { AmcVM } from '../../../app/src/views/overlap-vm.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { bookEdges, bookSentence, C11_LAYOUT, C11_NOT_DRAWN, c11HousesPerSlide, c11Included, renderC11 } from '../../../app/src/exports/pptx/components/C-11-amc-allocation.ts';
import { colour } from '../../../app/src/exports/pptx/chrome.ts';
import { flowBlocks } from '../../../app/src/exports/pptx/paginate.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { chartDetail } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';

const CR = 1e7;
let n = 0;
const row = (amc: string, cr: number): BookRow => bookRow({ name: `Made Up Fund ${++n}`, asset: 'Equity', amc, mv: Math.round(cr * CR), folio: `A${n}` });
const BOOK = (): BookRow[] => [row('Alpha', 20), row('Bravo', 20.01), row('Charlie', 19.99), row('Delta', 19), row('Echo', 18), row('', 3)];
function vmOf(cap: number | null): AmcVM {
  const hs = reviewOf(BOOK()).holdings.filter((h) => h.inclusion.status === 'included');
  return buildAmcVM({ amc: computeAmc(hs, cap, amcHouseNames(hs)), holdings: hs });
}
const footOf = (s: Slide): string => s.shapes.find((x) => x.name === 'chrome footnote')!.text;
const draw = (vm: AmcVM, scopeLabel = 'Family') => deckOf((pptx) => renderC11(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel, asOnText: '30 Sep 2026' }));

describe('C-11 AMC allocation', () => {
  test('20.01% is a breach (red bar), 20.00% is not; the AMC not given bar; one native chart, no table', async () => {
    const vm = vmOf(AMC_CAP_PCT);
    assert.ok(c11Included(vm));
    assert.deepEqual(vm.rows.map((r) => [r.name, r.pct.display.text, r.capStatus]), [
      ['Bravo', '20.01%', 'above'], ['Alpha', '20.00%', 'within'], ['Charlie', '19.99%', 'within'], ['Delta', '19.00%', 'within'], ['Echo', '18.00%', 'within'], [AMC_NOT_GIVEN_LABEL, '3.00%', null]]);
    const { inv, result } = await draw(vm);
    assert.equal(inv.slides.length, 1);
    const s = inv.slides[0]!;
    assert.equal(s.shapes.find((o) => o.name === 'chrome title')!.text, 'AMC ALLOCATION (ACROSS MUTUAL FUNDS)');
    assert.equal(s.tables.length, 0);
    const c = s.charts[0]!;
    assert.deepEqual([s.charts.length, c.type], [1, 'barChart']);
    assert.deepEqual(c.categories, ['Bravo', 'Alpha', 'Charlie', 'Delta', 'Echo', AMC_NOT_GIVEN_LABEL]);
    assert.deepEqual(c.values, [20.01, 20, 19.99, 19, 18, 3]);
    assert.deepEqual(c.pointColours, [colour('negative'), ...Array.from({ length: 5 }, () => colour('gold'))].map((x) => x.replace('#', '')));
    assert.match(c.xml, /formatCode="0\.00&quot;%&quot;"/, 'two decimals and the percent sign');
    assert.equal(chartDetail(c.xml).catAxis!.rotation, 0);
    assert.deepEqual(result.figures.map((x) => x.text), ['20.01%', '20.00%', '19.99%', '19.00%', '18.00%', '3.00%']);
    const panel = s.shapes.find((o) => o.name === 'C-11 panel')!;
    assert.deepEqual([panel.x, panel.w], [13, 934], 'the full width');
    assertContentArea(s);
    assertLint(s);
    assert.ok(footOf(s).startsWith(`Weights normalised to the Mutual Fund book (100%). Per-AMC cap = ${vm.cap.text}; breaches shown in red. Portfolio as on 30 Sep 2026. Funds with no fund house given `), footOf(s));
    assert.equal(s.notes, '');
    assert.ok(s.xml.includes(MARKER));
  });

  test('the cap is the view-model\'s, never a number of the slide: another cap, other red bars and other words', async () => {
    const vm = vmOf(18.5);
    const { inv } = await draw(vm);
    assert.deepEqual(inv.slides[0]!.charts[0]!.pointColours.map((x) => x === colour('negative').replace('#', '')), [true, true, true, true, false, false]);
    assert.ok(footOf(inv.slides[0]!).includes(`Per-AMC cap = ${vm.cap.text};`) && vm.cap.text!.startsWith('18.5'), footOf(inv.slides[0]!));
    assert.ok(footOf((await draw(vmOf(40))).inv.slides[0]!).includes('; no fund house is above it.'));
  });

  test('a book with no share at all (every house of nil or negative value): the slide says the chart is not drawn, no deck refuses', async () => {
    const vm = vmOf(AMC_CAP_PCT);
    const none = { ...vm, rows: vm.rows.map((r) => ({ ...r, capStatus: null, pct: { ...r.pct, shown: { kind: 'missing', status: 'NOT APPLICABLE', reason: 'invented' } } })) } as unknown as AmcVM;
    const { inv } = await draw(none);
    assert.deepEqual([inv.slides.length, inv.slides[0]!.charts.length], [1, 0]);
    assert.equal(inv.slides[0]!.shapes.find((o) => o.name === 'C-11 chart empty')!.text, C11_NOT_DRAWN);
    assert.ok(footOf(inv.slides[0]!).includes('Not drawn, no share known: Bravo, Alpha'), footOf(inv.slides[0]!));
    assertContentArea(inv.slides[0]!);
  });

  test('a client scope (no cap test): shares only, no cap in words, no red bar', async () => {
    const { inv } = await draw(vmOf(null), 'Client: Synthetic');
    const s = inv.slides[0]!;
    assert.ok(s.charts[0]!.pointColours.every((x) => x === colour('gold').replace('#', '')));
    assert.ok(!/cap|breach/i.test(footOf(s)), footOf(s));
  });

  test('W-62b follow-up 1: a negative mutual-fund row and holdings outside the book are said on the slide; none, no note', async () => {
    const book = [...BOOK(), bookRow({ name: 'Made Up Negative Fund', asset: 'Equity', amc: 'Alpha', mv: -0.5 * CR, folio: 'N1' }),
      bookRow({ name: 'Made Up PMS', asset: 'Equity', amc: 'Alpha', product: 'PMS', mv: 4 * CR, folio: 'P1' })];
    const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
    const vm = buildAmcVM({ amc: computeAmc(hs, AMC_CAP_PCT, amcHouseNames(hs)), holdings: hs });
    assert.deepEqual(bookEdges(vm), ['1 mutual fund holding of negative value is left out of every share.']);
    const OF = 'Weights normalised to the Mutual Fund book (100%)';
    assert.equal(bookSentence(vm), `${OF}; 1 holding that is not a mutual fund, ₹4.00 Crore, is not in it.`);
    const outside = (holdingCount: number, over: object) => bookSentence({ ...vm, outsideBook: { ...vm.outsideBook, holdingCount, cmv: { ...vm.outsideBook.cmv, ...over } } });
    assert.equal(outside(3, {}), `${OF}; 3 holdings that are not mutual funds, ₹4.00 Crore, are not in it.`);
    assert.equal(outside(2, { value: { kind: 'missing', status: 'not available', reason: 'x' } }), `${OF}; 2 holdings that are not mutual funds are not in it.`);
    const foot = footOf((await draw(vm)).inv.slides[0]!);
    for (const x of [bookSentence(vm), ...bookEdges(vm)]) assert.ok(foot.includes(x), foot);
    assert.equal(foot.match(/mutual fund (book|value)/gi)!.length, 1, 'what the shares are of is said once');
    assert.deepEqual([bookSentence(vmOf(AMC_CAP_PCT)), bookEdges(vmOf(AMC_CAP_PCT))], [`${OF}.`, []]);
  });

  test('the insight in one box under the chart, without a marker; many notes keep the footnote to two lines and are reported', async () => {
    const vm = vmOf(AMC_CAP_PCT);
    const extra = Array.from({ length: 14 }, (_x, k) => ({ id: `long-${k}`, text: `Synthetic note ${k} of a house share, a plain sentence that takes its room on the line.` }));
    const { inv, result } = await deckOf((pptx) => renderC11(pptx, { ...vm, notes: [...vm.notes, ...extra] }, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel: 'Family', asOnText: '30 Sep 2026', insight: 'Bravo holds 20.01% (p) of the book.' }));
    const s = inv.slides[0]!;
    const box = s.shapes.find((o) => o.name === 'C-11 insight')!;
    const panel = s.shapes.find((o) => o.name === 'C-11 panel')!;
    assert.equal(box.text, 'INSIGHT  Bravo holds 20.01% of the book.');
    assert.ok(box.y >= panel.y + panel.h && Math.abs(box.w - 934) < 0.1);
    assert.ok(footOf(s).startsWith('Weights normalised to the Mutual Fund book (100%). Per-AMC cap = '));
    assert.ok(cambria.lines(footOf(s), 8, false, 931) <= 2);
    assert.ok(result.overflowNotes.length > 0 && extra.every((e) => footOf(s).includes(e.text) !== result.overflowNotes.includes(e.text)));
    assertContentArea(s);
  });

  test('more houses than one slide holds: a chart on each slide, every house once, each chart with a name of its own', async () => {
    const most = c11HousesPerSlide(C11_LAYOUT.area.h - 2 * C11_LAYOUT.pad.y);
    assert.ok(most >= 25, `${most}`);
    const { inv, result } = await draw(((): AmcVM => {
      const hs = reviewOf(Array.from({ length: most + 1 }, (_x, i) => row(`House ${i + 1}`, 1 + i * 0.01))).holdings;
      return buildAmcVM({ amc: computeAmc(hs, AMC_CAP_PCT, amcHouseNames(hs)), holdings: hs });
    })());
    assert.equal(result.pages, 2);
    assert.equal(new Set(inv.slides.flatMap((s) => s.charts[0]!.categories)).size, most + 1);
    assert.equal(new Set(inv.slides.map((s) => s.charts[0]!.name)).size, 2);
  });

  test('flowBlocks: a block continues in the next column with its label and header again; the total closes the last piece only', () => {
    const rows = Array.from({ length: 10 }, (_x, i) => ({ i, total: i === 9 }));
    const pages = flowBlocks([{ id: 'a', labelH: 10, headerH: 10, rows, heights: rows.map(() => 10), isTotal: (r) => r.total }],
      [{ x: 0, top: 0, bottom: 60 }, { x: 100, top: 0, bottom: 60 }], [{ x: 0, top: 0, bottom: 60 }, { x: 100, top: 0, bottom: 60 }], 5);
    const pieces = pages.flat();
    assert.deepEqual(pieces.map((p) => p.rows.map((r) => r.i)), [[0, 1, 2, 3], [4, 5, 6, 7], [8, 9]]);
    assert.deepEqual(pieces.map((p) => [p.column, p.continued, p.last]), [[0, false, false], [1, true, false], [0, true, true]]);
    assert.equal(pages.length, 2);
  });
});
