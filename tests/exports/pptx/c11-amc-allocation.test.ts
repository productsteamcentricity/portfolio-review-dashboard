// covers: E-55 DA-18 OD-1
// C-11 AMC allocation (A33, plan M4c) on the engine's concentration of a synthetic book, in Crore (book 100.00):
//   Bravo 20.01 (above the 20% cap: strictly above), Alpha 20.00 (within: exactly the cap is not a breach), Charlie 19.99,
//   Delta 19.00, Echo 18.00, no house given 3.00. Bars: Bravo's red, the others gold; one cap line; "AMC not given" a row.
//   A client's scope (no cap test): no cap column, no cap line, no red bar.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../../fixtures/make-books.ts';
import { bookRow } from '../../helpers/lookthrough.ts';
import { reviewOf } from '../../helpers/lookthrough-world.ts';
import { AMC_CAP_PCT, amcHouseNames, computeAmc } from '../../../app/src/engine/aggregate/amc.ts';
import { AMC_NOT_GIVEN_LABEL, buildAmcVM, deckCapSentence } from '../../../app/src/views/amc.ts';
import type { AmcVM } from '../../../app/src/views/overlap-vm.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { c11Included, renderC11 } from '../../../app/src/exports/pptx/components/C-11-amc-allocation.ts';
import { colour } from '../../../app/src/exports/pptx/chrome.ts';
import { flowBlocks } from '../../../app/src/exports/pptx/paginate.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';

const CR = 1e7;
let n = 0;
const row = (amc: string, cr: number): BookRow => bookRow({ name: `Made Up Fund ${++n}`, asset: 'Equity', amc, mv: Math.round(cr * CR), folio: `A${n}` });
const BOOK = (): BookRow[] => [row('Alpha', 20), row('Bravo', 20.01), row('Charlie', 19.99), row('Delta', 19), row('Echo', 18), row('', 3)];
function vmOf(cap: number | null): AmcVM {
  const hs = reviewOf(BOOK()).holdings.filter((h) => h.inclusion.status === 'included');
  return buildAmcVM({ amc: computeAmc(hs, cap, amcHouseNames(hs)), holdings: hs });
}
const draw = (vm: AmcVM, scopeLabel = 'Family') => deckOf((pptx) => renderC11(pptx, vm, { logo: null, measure: cambria, previewMarker: MARKER, scopeLabel, asOnText: '30 Sep 2026' }));

describe('C-11 AMC allocation', () => {
  test('20.01% is a breach (red bar, "Above the cap"), 20.00% is not; the AMC not given row; one cap line', async () => {
    const vm = vmOf(AMC_CAP_PCT);
    assert.ok(c11Included(vm));
    assert.deepEqual(vm.rows.map((r) => [r.name, r.pct.display.text, r.capStatus]), [
      ['Bravo', '20.01%', 'above'], ['Alpha', '20.00%', 'within'], ['Charlie', '19.99%', 'within'], ['Delta', '19.00%', 'within'], ['Echo', '18.00%', 'within'], [AMC_NOT_GIVEN_LABEL, '3.00%', null]]);
    const { inv } = await draw(vm);
    assert.equal(inv.slides.length, 1);
    const s = inv.slides[0]!;
    const t = s.tables.find((x) => x.name === 'C-11 houses table')!;
    assert.deepEqual(t.rows.slice(1, 3).map((r) => [r.cells[0]!.text, r.cells[3]!.text, r.cells[4]!.text]), [['Bravo', '20.01%', 'Above the cap'], ['Alpha', '20.00%', 'Within the cap']]);
    assert.equal(t.rows[6]!.cells[0]!.text, AMC_NOT_GIVEN_LABEL);
    const bars = s.shapes.filter((o) => / bar \d+$/.test(o.name));
    assert.equal(bars.length, 6, 'a bar per house and the not-given line, none for the total');
    const fill = (i: number) => bars.find((o) => o.name.endsWith(` bar ${i}`))!.fill;
    assert.equal(fill(1), colour('negative'));
    for (const i of [2, 3, 4, 5, 6]) assert.equal(fill(i), colour('gold'), `bar ${i}`);
    assert.equal(s.shapes.filter((o) => o.name === 'C-11 cap line').length, 1);
    assertContentArea(s);
    assertLint(s);
    const foot = s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-11 notes').map((o) => o.text).join(' ');
    assert.ok(foot.includes('Family.') && foot.includes('Portfolio as on 30 Sep 2026.') && foot.includes(vm.capSentence), foot);
    assert.ok(s.xml.includes(MARKER));
    // W-62b follow-up 7: the bars' scale is said (on the slide or in its notes).
    assert.ok(`${foot} ${s.notes}`.includes('Each bar runs from 0 to the larger of the largest share and the 20.00% cap.'));
  });

  test('a client scope (no cap test): shares only, no cap column, no cap line, no red bar', async () => {
    const vm = vmOf(null);
    const { inv } = await draw(vm, 'Client: Synthetic');
    const s = inv.slides[0]!;
    const t = s.tables.find((x) => x.name === 'C-11 houses table')!;
    assert.ok(!t.rows[0]!.cells.some((c) => c.text === 'Cap'));
    assert.equal(s.shapes.filter((o) => o.name === 'C-11 cap line').length, 0);
    assert.ok(s.shapes.filter((o) => / bar \d+$/.test(o.name)).every((o) => o.fill === colour('gold')));
    assert.ok(s.shapes.some((o) => o.name === 'chrome footnote' && o.text.includes(deckCapSentence(vm.capSentence))));
  });

  test('W-62b follow-up 1: a negative mutual-fund row and holdings outside the book are said on the slide with the view-model figures; none, no note', async () => {
    const book = [...BOOK(), bookRow({ name: 'Made Up Negative Fund', asset: 'Equity', amc: 'Alpha', mv: -0.5 * CR, folio: 'N1' }),
      bookRow({ name: 'Made Up PMS', asset: 'Equity', amc: 'Alpha', product: 'PMS', mv: 4 * CR, folio: 'P1' })];
    const hs = reviewOf(book).holdings.filter((h) => h.inclusion.status === 'included');
    const vm = buildAmcVM({ amc: computeAmc(hs, AMC_CAP_PCT, amcHouseNames(hs)), holdings: hs });
    assert.equal(vm.excluded.length, 1);
    assert.equal(vm.outsideBook.holdingCount, 1);
    const foot = (inv: Awaited<ReturnType<typeof draw>>['inv']) => inv.slides.flatMap((s) => s.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-11 notes').map((o) => o.text)).join(' ');
    const with_ = foot((await draw(vm)).inv);
    assert.ok(with_.includes(`Mutual-fund rows of negative value, left out of the book and of every share: Made Up Negative Fund ${vm.excluded[0]!.cmv.display.text} Crore`), with_);
    assert.ok(with_.includes(`Outside the mutual-fund book, in no share and outside the cap: 1 holding, ${vm.outsideBook.cmv.display.text} Crore.`), with_);
    const plain = foot((await draw(vmOf(AMC_CAP_PCT))).inv);
    assert.ok(!/negative value, left out|Outside the mutual-fund book/.test(plain));
  });

  test('W-62c (c): forced overflow: the cap sentence, the book, the scale and the notes of printed figures stay on the slide; no overlap', async () => {
    const vm = vmOf(AMC_CAP_PCT);
    const extra = Array.from({ length: 14 }, (_x, k) => ({ id: `long-${k}`, text: `Synthetic note ${k} of a house share: it must stay on the slide whatever its length, as the rule says, never only in the notes.` }));
    const r0 = vm.rows[0]!;
    const v2: AmcVM = { ...vm, notes: [...vm.notes, ...extra], rows: [{ ...r0, pct: { ...r0.pct, notes: [...r0.pct.notes, ...extra.map((e) => e.id)] } }, ...vm.rows.slice(1)] };
    const { inv } = await draw(v2);
    const page = inv.slides[0]!;
    const t = page.shapes.filter((o) => o.name === 'chrome footnote' || o.name === 'C-11 notes').map((o) => o.text).join(' ');
    for (const x of ['Family.', 'Portfolio as on 30 Sep 2026.', vm.capSentence, 'Each bar runs from 0 to the larger', ...extra.map((e) => e.text)]) assert.ok(t.includes(x), x.slice(0, 50));
    for (const s of inv.slides) {
      assertContentArea(s);
      const box = s.shapes.find((o) => o.name === 'C-11 notes');
      if (box) for (const tb of s.tables) assert.ok(tb.y + tb.h <= box.y + 0.05, `slide ${s.index}: ${tb.name} overlaps the notes box`);
    }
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
