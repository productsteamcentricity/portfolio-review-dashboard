// covers: DA-12 AC-20
// CR-0063: Cost and Tax Impact (C-39) never leaves a paragraph of its text off, whatever the family's size. The text at its longest
// (four things left out, a lot bought before 1 Feb 2018, holdings worked on value for both reasons) beside 1, 2, 4, 8, 12 and 16
// investors, through the real store and deck: every paragraph of the view-model is on the slide, in its order, "Not included"
// first; the table is whole on the first slide; the text stands under it while it has room there, at a smaller type before a slide
// is added, and on a slide of its own where it has none. Invented books (tests/helpers/plan-tax-book.ts).
// CR-0067, D529: these books hold units that are long term only later, so by the rule their sales have later dates, and Cost and Tax
// Impact may then carry the two ways, "All now" beside "In stages", in a second table. The room of the text for itself is measured
// here, as before, with every sale set to now by the adviser ("When to sell"): no later date, so one way and one table. The slide
// with the two ways is measured in c39-two-ways.test.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { C39_LAYOUT, C39_TABLE_HEAD } from '../../../app/src/exports/pptx/components/C-39-plan-tax.ts';
import { richLines } from '../../../app/src/exports/pptx/components/C-04-market-update.ts';
import { FIT } from '../../../app/src/exports/pptx/fit.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { slideProse } from '../../../app/src/exports/pptx/prose.ts';
import { PLAN_TAX, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { withWhen } from '../../../app/src/views/worksheet-vm.ts';
import { FUND_HEADER, toWorkbook } from '../../fixtures/make-irr-files.ts';
import type { DeckBook } from '../../fixtures/deck-books.ts';
import { deckOfBook, type BookDeck } from '../../helpers/deck-books-run.ts';
import { AMBER, KINDS_VALUE_BOOK, KINDS_VALUE_SALES, PLAN_TAX_BOOK, VALUE_BOOK, VALUE_SALES, familyOf, sell } from '../../helpers/plan-tax-book.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import type { TabBook } from '../../helpers/tax-tab-book.ts';
import { assertContentArea } from './sheet-deck.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const xlsx = loadSheetJS();
const deckOf = (b: TabBook, members: number, sales?: ReadonlyArray<readonly [string, number]>): Promise<BookDeck> => {
  const book: DeckBook = { id: 'small', title: `a family of ${members}`, holdings: b.book.length, members, distributors: 1, book: b.book };
  return deckOfBook(book, { channel: 'release', profile: 1, rebalance: (s: Store) => {
    s.dispatch({ type: 'irr-picked', fileName: 'plan-tax-transactions.xlsx', bytes: toWorkbook(xlsx, [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...b.flows] }]) });
    s.dispatch({ type: 'irr-accept' });
    sell(sales)(s);
    // CR-0067: every sale now, so no later date and no two ways
    for (const r of s.get().scenario.plan.rows) { const row = withWhen(r, 'now'); if (row) s.dispatch({ type: 'plan-row-change', id: r.id, row }); }
  } });
};
const slidesOf = (d: BookDeck) => d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-39');
const vmOf = (d: BookDeck): On => deckInputsOf(d.store.get(), 'compute')!.scenario!.planTax as On;
type Slides = ReturnType<typeof slidesOf>;
const textsOf = (slides: Slides) => slides.flatMap((s) => s.shapes.filter((o) => o.name === 'C-39 text'));

/**
 * What holds for every deck: each paragraph of the view-model is drawn once, in its order; the type is the deck's; the lines of the
 * text, measured here, are inside their box; the table is on one slide, whole, and ends above the text.
 */
function assertText(d: BookDeck, investors: number): { slides: number; under: boolean; size: number } {
  const slides = slidesOf(d), vm = vmOf(d), texts = textsOf(slides);
  assert.equal(vm.kind, 'tax');
  assert.deepEqual(texts.flatMap((o) => o.text.split('\n')), vm.paragraphs.map((p) => slideProse(`${p.lead} ${p.text}`)), `${investors} investors: every paragraph of the view-model, once, in its order`);
  const tables = slides.flatMap((s) => s.tables);
  assert.deepEqual([slides[0]!.tables.length, tables.map((t) => t.rows.length)], [1, [investors === 1 ? 2 : investors + 2]], 'one table on the first slide: a row an investor, and the total');
  slides.forEach((s, i) => {
    assertContentArea(s);
    // the title counts the slides of the piece where it has more than one
    assert.equal(s.shapes.find((o) => o.name === 'chrome title')!.text, slides.length === 1 ? 'COST AND TAX IMPACT' : `COST AND TAX IMPACT (${i + 1}/${slides.length})`);
    assert.equal(s.shapes.find((o) => o.name === 'chrome footnote')!.text, slides[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text);
    assert.ok(s.shapes.length <= 10, `${s.shapes.length} objects`);
  });
  for (const box of texts) {
    const sizes = [...new Set(box.runs.map((r) => r.size))];
    assert.equal(sizes.length, 1, 'one type in the text');
    const size = sizes[0] as number;
    assert.ok(size >= FIT.table.denseMin && size <= C39_LAYOUT.textMax, `the text at ${size} pt`);
    const ps = box.runs.flatMap((r, i) => (i % 2 === 0 ? [[{ text: r.text, bold: true }, { text: box.runs[i + 1]!.text }]] : []));
    assert.equal(ps.length, box.paragraphs, 'a lead and its text to a paragraph');
    const lines = ps.reduce((n, p) => n + richLines(p, size, box.w - 12, cambria), 0);
    assert.ok(lines * size * 1.17 + 0.35 * size * (ps.length - 1) <= box.h + 0.6, `${investors} investors: ${lines} lines of ${size} pt in ${box.h.toFixed(1)}`);
  }
  const under = slides[0]!.shapes.some((o) => o.name === 'C-39 text');
  const heads = slides.map((s) => s.shapes.filter((o) => /heading$/.test(o.name)).map((o) => o.text));
  const own = slides.map((s) => s.shapes.filter((o) => !o.name.startsWith('chrome ')).map((o) => o.name).sort());
  if (under) {
    assert.equal(slides.length, 1);
    assert.deepEqual(heads, [[C39_TABLE_HEAD, PLAN_TAX.textHead]]);
    assert.deepEqual(own, [['C-39 table', 'C-39 table heading', 'C-39 text', 'C-39 text heading']]);
    const t = tables[0]!, head = slides[0]!.shapes.find((o) => o.name === 'C-39 text heading')!;
    assert.ok(t.y + t.rows.reduce((a, r) => a + r.h, 0) <= head.y + 0.1, 'the table ends above the text');
  } else {
    // the table for itself on the first slide, the text on its own after it
    assert.deepEqual(heads, [[C39_TABLE_HEAD], ...slides.slice(1).map(() => [PLAN_TAX.textHead])]);
    assert.deepEqual(own, [['C-39 table', 'C-39 table heading'], ...slides.slice(1).map(() => ['C-39 text', 'C-39 text heading'])]);
    assert.ok(slides.slice(1).every((s) => s.tables.length === 0));
  }
  return { slides: slides.length, under, size: texts[0]!.runs[0]!.size as number };
}

describe('the text at its longest beside a family: no paragraph is ever left off', () => {
  const FAMILY = [1, 2, 4, 8, 12, 16] as const;
  const made = new Map<number, Promise<BookDeck>>();
  const family = (n: number): Promise<BookDeck> => made.get(n) ?? made.set(n, deckOf(familyOf(KINDS_VALUE_BOOK, AMBER, n), n, KINDS_VALUE_SALES)).get(n)!;
  for (const n of FAMILY) test(`${n} ${n === 1 ? 'investor' : 'investors'}: every paragraph of the view-model is on the slide, the table whole, the text inside its box`, async () => {
    const d = await family(n), vm = vmOf(d);
    // the most the text has to say: six paragraphs, what the estimate leaves out first
    assert.deepEqual(vm.paragraphs.map((p) => p.id), ['left-out', 'how', 'surcharge', 'slab', 'grandfather', 'outside']);
    assert.equal(vm.rows.length, n);
    assertText(d, n);
  });
  test('a family of eight alike: the fund they all sell is named once, and the hundredths the rows miss their total by are spread, one a row', async () => {
    const d = await family(8), vm = vmOf(d);
    // the fund no purchase of which is on file, Rs 70,000 with each of the eight: named once (before: eight times, once an investor)
    assert.ok(vm.paragraphs[0]!.text.startsWith('8 holdings sold, worth ₹5.60 L, are outside the gains and the tax: Sample Nu Focused Fund - Regular Plan - Growth (8 investors, ₹5.60 L), as the transactions on file do not account for the units held.'), vm.paragraphs[0]!.text);
    // By hand, each investor (tests/helpers/plan-tax-book.ts): the plan names 29,70,000, of which the tax saver fund's 100 units bought
    // on 15 Jan 2024, 15,000, are still in their lock-in and cannot be sold: redeemed 29,55,000 (D539; before: the 15,000 stood among
    // the value redeemed, 29.70 and 237.60); long term 7,05,000; short term 70,000; exemption
    // 1,25,000; at the slab rate 20,000; tax 82,500 (0.825, which rounds to 0.83); with cess 85,800 (0.86). The family: tax 6,60,000
    // (6.60) and 6,86,400 (6.86). Eight times 0.83 is 6.64, four hundredths over; eight times 0.86 is 6.88, two over. The four and the
    // two are taken one a row from the first rows (alike, so the first), the two together where both fall: no investor reads more than
    // a hundredth from his own figure (before: one read 0.79), and "Surcharge and cess" (3,300: 0.03) reads 0.03 or 0.04.
    const own = ['29.55', '7.05', '0.70', '-', '1.25', '0.20'];
    const name = (i: number): string => `Sample Investor P0${i}`;
    assert.deepEqual(slidesOf(d)[0]!.tables[0]!.rows.slice(1).map((r) => r.cells.map((c) => c.text)), [
      ...[1, 2].map((i) => [name(i), ...own, '0.82', '0.03', '0.85']),
      ...[3, 4].map((i) => [name(i), ...own, '0.82', '0.04', '0.86']),
      ...[5, 6, 7, 8].map((i) => [name(i), ...own, '0.83', '0.03', '0.86']),
      ['Total', '236.40', '56.40', '5.60', '-', '10.00', '1.60', '6.60', '0.26', '6.86'],
    ]);
  });
  test('where the text stands: under the table while it has room, smaller before a slide is added, then on a slide of its own', async () => {
    const got: Array<[number, number, boolean, number]> = [];
    for (const n of FAMILY) { const r = assertText(await family(n), n); got.push([n, r.slides, r.under, r.size]); }
    assert.deepEqual(got.map(([n, slides, under]) => [n, slides, under]), EXPECTED.map(([n, slides, under]) => [n, slides, under]), JSON.stringify(got));
    // 11 pt or more as designed; under that only where it saves a slide
    for (const [n, , under, size] of got) assert.ok(size >= (EXPECTED.find((x) => x[0] === n)![3]), `${n}: ${size} pt${under ? ' under the table' : ' on its own slide'}`);
  });
});
/** [investors, slides, the text under the table, the least type]: as measured; a change here is a change of the client's slide.
 * CR-0066: a fund sold by several investors is named once with their number, so the notes of a family are shorter: four and eight
 * investors read at a larger type than before, and twelve now have the text under the table on ONE slide. */
const EXPECTED: ReadonlyArray<readonly [number, number, boolean, number]> = [[1, 1, true, 12], [2, 1, true, 11], [4, 1, true, 11], [8, 1, true, 10], [12, 1, true, 9], [16, 2, false, 11]];

describe('the other books of the piece: every paragraph is on the slide there too', () => {
  test('the first book (two investors), the third (holdings on value), and one sale alone', async () => {
    const first = await deckOf(PLAN_TAX_BOOK, 2), third = await deckOf(VALUE_BOOK, 1, [VALUE_SALES.noUnits, VALUE_SALES.switched, VALUE_SALES.units]), one = await deckOf(VALUE_BOOK, 1, [VALUE_SALES.units]);
    // as designed: one slide, the text under the table at 11 pt or more
    for (const [d, n] of [[first, 2], [third, 1], [one, 1]] as const) {
      const r = assertText(d, n);
      assert.deepEqual([r.slides, r.under], [1, true]);
      assert.ok(r.size >= C39_LAYOUT.textMin, `${r.size} pt`);
    }
    assert.equal(vmOf(first).paragraphs[0]!.id, 'left-out');
    assert.equal(vmOf(one).paragraphs[0]!.id, 'how'); // nothing is left out there
  });
  test('the types tried under the table end at the least type of a dense table', () => {
    assert.deepEqual([...C39_LAYOUT.textSizes], [12, 11, 10, FIT.table.denseMin]);
    assert.equal(C39_LAYOUT.textMin, 11);
  });
});
