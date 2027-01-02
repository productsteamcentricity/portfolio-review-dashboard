// covers: DA-12 AC-20
// CR-0067 and D529 on Cost and Tax Impact (C-39): the two ways of the same sales, "All now" beside "In stages", in a second native table.
// (1) The lines as the slide prints them, from lines made here with invented figures: a figure not known reads "NA", never "Nil"; a
// side with no figure of its kind is empty; what selling everything now sells in a later year reads "-"; the line of the tax in all is
// drawn as a total. (2) When a deck has them: only where a sale has a later date; in a deck that also holds What to Sell, and When
// only where they add no slide; in a deck without it always, with that slide's words on the dates and on the tax after the slide's
// own paragraphs. (3) Where they stand, through the real store and deck, beside the text at its longest and 1 to 16 investors. With
// What to Sell, and When in the deck: on the right of the text under the table (1, 2, 4 investors); not at all where they would cost a
// slide (8, 12: one slide, as without them, and no sentence points to the other slide); beside the text on the slide the text has of
// its own anyway (16). Without that slide: wherever they have room, whatever it takes. Every paragraph is drawn in each case, and
// every cell of the second table is the line's own. (4) CR-0082, from the review of the join (V-274): units still in a lock-in are in
// no value of either table (D539); a tax of exactly nothing reads "Nil" in both tables and another amount of nothing "-"; the text is
// set no larger than the investors' figures, down to 10 pt; and a deck without What to Sell, and When has no sentence on that slide's
// column of the value of a unit. Invented books (tests/helpers/plan-tax-book.ts, tests/helpers/plan-stages-book.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { C39_LAYOUT, C39_STAGES, C39_STAGES_HEAD, c39Printed, c39StageLines, c39StagesOf } from '../../../app/src/exports/pptx/components/C-39-plan-tax.ts';
import { richLines } from '../../../app/src/exports/pptx/components/C-04-market-update.ts';
import { FIT } from '../../../app/src/exports/pptx/fit.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { slideProse } from '../../../app/src/exports/pptx/prose.ts';
import { stagesAlone, type PlanStagesVM, type StageCompareLine } from '../../../app/src/views/plan-stages-vm.ts';
import type { PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { FUND_HEADER, toWorkbook } from '../../fixtures/make-irr-files.ts';
import type { DeckBook } from '../../fixtures/deck-books.ts';
import { deckOfBook, type BookDeck } from '../../helpers/deck-books-run.ts';
import { AMBER, ELM, JOIN, JOIN_BOOK, KINDS_VALUE_BOOK, KINDS_VALUE_SALES, familyOf, sell } from '../../helpers/plan-tax-book.ts';
import { BAND_BOOK, COSTS_MORE, FUND, ONE, SOLD, STAGES_BOOK, TWO } from '../../helpers/plan-stages-book.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import type { TabBook } from '../../helpers/tax-tab-book.ts';
import { assertContentArea } from './sheet-deck.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
type StagesOn = Extract<PlanStagesVM, { kind: 'stages' }>;
const line = (id: string, label: string, allNow: number | null, staged: number | null, difference: number | null = allNow === null || staged === null ? null : staged - allNow): StageCompareLine => ({ id, label, allNow, staged, difference });

describe('the lines of the two ways as the slide prints them', () => {
  test('amounts in ₹ Lakh as the line gives them; "-" for what selling everything now sells in a later year; the tax in all drawn as a total', () => {
    const lines = c39StageLines([
      line('value-2026', 'Value sold in 2026-27', 4250, 3000), line('value-2027', 'Value sold in 2027-28', 0, 1250),
      line('long', 'Long-term gains', 500, 725), line('short', 'Short-term gains', 225, 0),
      line('tax-2026', 'Tax 2026-27', 96, 61), line('tax-2027', 'Tax 2027-28, at today\'s rates', 0, 9), line('tax', 'Tax with surcharge and cess', 96, 70),
      line('band', 'Of the difference, surcharge alone', null, null, -3),
    ], 2026);
    assert.deepEqual(lines.map((l) => l.cells), [
      ['Value sold in 2026-27', '42.50', '30.00', '-12.50'], ['Value sold in 2027-28', '-', '12.50', '12.50'],
      ['Long-term gains', '5.00', '7.25', '2.25'], ['Short-term gains', '2.25', '0.00', '-2.25'],
      ['Tax 2026-27', '0.96', '0.61', '-0.35'], [slideProse('Tax 2027-28, at today\'s rates'), '-', '0.09', '0.09'], ['Tax with surcharge and cess', '0.96', '0.70', '-0.26'],
      ['Of the difference, surcharge alone', '', '', '-0.03'],
    ]);
    assert.deepEqual(lines.map((l) => [l.key, l.kind]).filter(([, k]) => k !== 'body'), [['tax', 'grandTotal']]);
  });
  test('a figure that is not known reads NA, never Nil and never the mark of nothing (V-260): no figure on the dates, no figure if sold now, no comparison', () => {
    // every gain on the dates at the slab rate: the tax in stages has no figure, and so has the difference
    const noStaged = c39StageLines([line('slab', 'Gains at the slab rate, in no tax figure', 100, 200), line('tax-2026', 'Tax 2026-27', null, 0), line('tax-2027', 'Tax 2027-28, at today\'s rates', 0, null), line('tax', 'Tax with surcharge and cess', 0, null)], 2026);
    assert.deepEqual(noStaged.map((l) => l.cells.slice(1)), [['1.00', '2.00', '1.00'], ['NA', '0.00', 'NA'], ['-', 'NA', 'NA'], ['0.00', 'NA', 'NA']]);
    // no figure if sold now, and the tax of the gains that turn long term stands apart: its "All now" side is empty, not NA
    const apart = c39StageLines([line('tax-2027', 'Tax 2027-28, at today\'s rates', 0, 39), line('turned', 'Of it on gains at the slab rate if sold now', null, 39), line('tax', 'Tax on the other gains, with surcharge and cess', null, 0, null)], 2026);
    assert.deepEqual(apart.map((l) => l.cells.slice(1)), [['-', '0.39', '0.39'], ['', '0.39', ''], ['NA', '0.00', 'NA']]);
    for (const l of [...noStaged, ...apart]) assert.ok(!l.cells.includes('Nil'), l.cells.join(' | '));
  });
  test('a deck has them only where a sale has a later date; without What to Sell, and When they come with that slide\'s words on the dates and the tax (D529)', () => {
    const compare = [line('tax', 'Tax with surcharge and cess', 96, 70)];
    const tax = { id: 'tax', lead: 'Tax, all now or on this date.', text: 'If everything is sold now, the estimated tax with surcharge and cess is ₹0.96 L; sold from 6 May 2027 it is ₹0.70 L.' };
    const foot = [
      'Value of one unit: market value over units on 30 Sep 2026, used for every date; later amounts move with the market.',
      '2027-28: its rules are not confirmed; this year\'s rates are used and no exemption is assumed for that year.',
      'Tax: with surcharge and cess, shared over the funds by their taxed gain.', 'Exit load: not assessed. Planning estimates, not tax advice.',
    ];
    const stages = (onlyTicked: string | null): PlanStagesVM => ({
      kind: 'stages', compare, onlyTicked, engine: { fy: 2026, years: [{ fy: 2026 }, { fy: 2027 }] }, oneUnit: 'Value of one unit', dates: [{ label: 'Now, 30 Sep 2026' }, { label: 'From 6 May 2027' }], foot,
      paragraphs: [tax, { id: 'left-out', lead: 'In neither total.', text: 'One holding.' }, { id: 'dates', lead: 'How the dates are set.', text: 'Each unit is sold once it is long term, the oldest units first.' }],
    } as unknown as PlanStagesVM);
    const lines = [{ key: 'tax', kind: 'grandTotal', cells: ['Tax with surcharge and cess', '0.96', '0.70', '-0.26'] }];
    assert.deepEqual(c39StagesOf(stages(null), true), { lines, alone: false, notes: [] }, 'with that slide in the deck: the lines, and nothing to say here');
    // without it: the dates, how they are set, and the line of that slide's footnote on the later year, in one paragraph; then its
    // paragraph on the tax. Its lines on the funds' shares and on the exit load stay with it, and what neither total has is not
    // repeated (Cost and Tax Impact names it for its own figures). V-274: nor is its line on the value of a unit, which opens with the
    // name of a column this slide does not have (before: that sentence stood here, "Value of one unit: ...")
    const alone = c39StagesOf(stages(null), false)!;
    assert.deepEqual(alone, { lines, alone: true, notes: [
      { id: 'dates', lead: 'In stages.', text: `The dates: now, 30 Sep 2026; from 6 May 2027. Each unit is sold once it is long term, the oldest units first. ${foot[1]}` },
      tax,
    ] });
    assert.ok(!alone.notes.some((p) => p.text.includes('Value of one unit') || p.text.includes('market value over units')), 'no sentence on a column the slide does not have');
    for (const withDates of [true, false]) {
      assert.equal(c39StagesOf(stages('Every sale is set to now: the tax is on Cost and Tax Impact.'), withDates), null, 'no sale has a later date: the two ways are one');
      assert.equal(c39StagesOf({ kind: 'none', reason: 'nothing to sell yet' }, withDates), null);
      assert.equal(c39StagesOf(undefined, withDates), null);
    }
  });
});

const xlsx = loadSheetJS();
const deckOf = (b: TabBook, members: number, sales: ReadonlyArray<readonly [string, number]>, after?: (s: Store) => void): Promise<BookDeck> => {
  const book: DeckBook = { id: 'small', title: `a family of ${members}`, holdings: b.book.length, members, distributors: 1, book: b.book };
  return deckOfBook(book, { channel: 'release', profile: 1, rebalance: (s: Store) => {
    s.dispatch({ type: 'irr-picked', fileName: 'plan-tax-transactions.xlsx', bytes: toWorkbook(xlsx, [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...b.flows] }]) });
    s.dispatch({ type: 'irr-accept' });
    sell(sales)(s);
  }, ...(after ? { after, download: { kind: 'picked' } as const } : {}) });
};
const slidesOf = (d: BookDeck) => d.inv.slides.filter((_s, i) => d.ofSlide[i] === 'C-39');
type Slides = ReturnType<typeof slidesOf>;
const vmOf = (d: BookDeck): On => deckInputsOf(d.store.get(), 'compute')!.scenario!.planTax as On;
const stagesOf = (d: BookDeck): StagesOn => deckInputsOf(d.store.get(), 'compute')!.scenario!.planStages as StagesOn;
const textsOf = (slides: Slides) => slides.flatMap((s) => s.shapes.filter((o) => o.name === 'C-39 text'));

describe('where the two ways stand: the second table has its place, and still no paragraph is left off', () => {
  const made = new Map<string, Promise<BookDeck>>();
  /** A family of n at the longest text. `alone`: the analyst has unticked What to Sell, and When. */
  const family = (n: number, alone = false): Promise<BookDeck> => made.get(`${n}${alone}`) ?? made.set(`${n}${alone}`, deckOf(familyOf(KINDS_VALUE_BOOK, AMBER, n), n, KINDS_VALUE_SALES,
    alone ? (s) => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id: 'C-32', on: false }); } : undefined)).get(`${n}${alone}`)!;
  type Place = 'beside the text under the table' | 'under the table, the text after it' | 'beside the text on its own slide' | 'not on this slide';
  const bottomOf = (t: Slides[number]['tables'][number]): number => t.y + t.rows.reduce((a, r) => a + r.h, 0);
  /** What holds wherever the two ways stand, and where they do not; the answer says where that is. `alone`: a deck without What to Sell, and When. */
  function assertWays(d: BookDeck, investors: number, alone = false): { slides: number; place: Place; size: number } {
    const slides = slidesOf(d), vm = vmOf(d), texts = textsOf(slides), stages = stagesOf(d);
    assert.ok(stages.kind === 'stages' && stages.onlyTicked === null, 'a sale has a later date');
    assert.equal(d.ofSlide.includes('C-32'), !alone, alone ? 'the deck is without What to Sell, and When' : 'the deck holds What to Sell, and When');
    // every paragraph of the view-model, once, in its order; in a deck without the other slide that slide's words follow them
    const said = [...vm.paragraphs, ...(alone ? stagesAlone(stages) : [])];
    assert.deepEqual(texts.flatMap((o) => o.text.split('\n')), said.map((p) => slideProse(`${p.lead} ${p.text}`)), `${investors} investors: every paragraph`);
    if (alone) assert.deepEqual(said.slice(vm.paragraphs.length).map((p) => [p.id, p.lead]), [['dates', 'In stages.'], ['tax', stages.paragraphs.find((p) => p.id === 'tax')!.lead]]);
    // D529, no "Refer to": nothing on the slide points to another slide
    for (const sl of slides) for (const o of sl.shapes) assert.ok(!/What to Sell|Refer to|next slide/i.test(o.text), o.text);
    const main = slides[0]!.tables.find((t) => t.name === 'C-39 table')!;
    assert.equal(main.rows.length, investors === 1 ? 2 : investors + 2, 'the table whole on the first slide');
    slides.forEach((sl, i) => {
      assertContentArea(sl);
      assert.equal(sl.shapes.find((o) => o.name === 'chrome title')!.text, slides.length === 1 ? 'COST AND TAX IMPACT' : `COST AND TAX IMPACT (${i + 1}/${slides.length})`);
      assert.ok(sl.shapes.filter((o) => o.kind === 'shape' && o.text !== '').length <= C39_LAYOUT.textBoxBudget, 'text boxes');
      assert.ok(sl.shapes.length <= 12, `${sl.shapes.length} objects`); // the layout's six and the slide's own: two tables, their headings, the text and its heading
    });
    for (const box of texts) {
      const sizes = [...new Set(box.runs.map((r) => r.size))];
      assert.equal(sizes.length, 1, 'one type in the text');
      const size = sizes[0] as number;
      assert.ok(size >= FIT.table.denseMin && size <= C39_LAYOUT.textMax, `the text at ${size} pt`);
      const ps = box.runs.flatMap((r, i) => (i % 2 === 0 ? [[{ text: r.text, bold: true }, { text: box.runs[i + 1]!.text }]] : []));
      const lines = ps.reduce((n, p) => n + richLines(p, size, box.w - 12, cambria), 0);
      assert.ok(lines * size * 1.17 + 0.35 * size * (ps.length - 1) <= box.h + 0.6, `${investors} investors: ${lines} lines of ${size} pt in ${box.h.toFixed(1)}`);
    }
    const text = texts[0]!, textOn = slides.findIndex((sl) => sl.shapes.includes(text)), size = text.runs[0]!.size as number;
    const waysOn = slides.map((sl) => sl.tables.filter((t) => t.name === 'C-39 stages table'));
    if (waysOn.flat().length === 0) {
      // left off: the slide is as it is without them, one table and the text at the full width, and their heading is not there either
      assert.ok(!alone, 'a deck without What to Sell, and When always has the two ways here');
      assert.deepEqual(slides.flatMap((sl) => sl.shapes.filter((o) => !o.name.startsWith('chrome ')).map((o) => o.name)).sort(), ['C-39 table', 'C-39 table heading', ...texts.flatMap(() => ['C-39 text', 'C-39 text heading'])].sort());
      assert.ok(texts.every((o) => o.w > 900), 'the text at the full width');
      return { slides: slides.length, place: 'not on this slide', size };
    }
    // the lines of the two ways, once, cell for cell
    assert.equal(waysOn.flat().length, 1, 'the two ways once');
    const ways = waysOn.flat()[0]!, at = waysOn.findIndex((x) => x.length === 1), slide = slides[at]!;
    assert.deepEqual(ways.rows.map((r) => r.cells.map((c) => c.text)), [[...C39_STAGES.heads], ...c39StageLines(stages.compare, stages.engine.fy).map((l) => l.cells)]);
    assert.equal(slide.shapes.find((o) => o.name === 'C-39 stages heading')!.text, C39_STAGES_HEAD);
    const place: Place = at === 0 && textOn === 0 ? 'beside the text under the table' : at === 0 ? 'under the table, the text after it' : 'beside the text on its own slide';
    // the two ways never stand over the table or the text, nor below the page
    if (at === 0) assert.ok(ways.y >= bottomOf(main) + 15, 'under the table and their own heading');
    if (textOn === at) assert.ok(text.x + text.w <= ways.x + 0.1 && texts.filter((o) => slides[at]!.shapes.includes(o)).every((o) => o.w < 600), 'the text keeps the left, the two ways the right');
    else assert.ok(texts.every((o) => o.w > 900), 'the text at the full width on its own slide');
    if (place === 'under the table, the text after it') assert.ok(Math.abs(ways.x - main.x) < 0.1, 'the two tables begin at the same edge');
    return { slides: slides.length, place, size };
  }
  /** [investors, slides, where the two ways stand, the least type of the text]: as measured; a change here is a change of the client's slide.
   * D529: 8 and 12 investors keep their one slide, the text at the type it has without the two ways (c39-text-room.test.ts). */
  const WAYS: ReadonlyArray<readonly [number, number, Place, number]> = [
    [1, 1, 'beside the text under the table', 9.5], [2, 1, 'beside the text under the table', 10], [4, 1, 'beside the text under the table', 9],
    [8, 1, 'not on this slide', 10], [12, 1, 'not on this slide', 9], [16, 2, 'beside the text on its own slide', 11.5],
  ];
  for (const [n, pages, place, least] of WAYS) test(`with What to Sell, and When in the deck, ${n} ${n === 1 ? 'investor' : 'investors'}: ${pages === 1 ? 'one slide' : `${pages} slides`}, the two ways ${place}`, async () => {
    const r = assertWays(await family(n), n);
    assert.deepEqual([r.slides, r.place], [pages, place], JSON.stringify(r));
    assert.ok(r.size >= least, `the text at ${r.size} pt, measured at ${least}`);
  });
  /** The same for a deck without What to Sell, and When (D529): the two ways whatever they take, and two paragraphs more. */
  const ALONE: ReadonlyArray<readonly [number, number, Place, number]> = [[2, 2, 'under the table, the text after it', 12], [8, 2, 'under the table, the text after it', 12]];
  for (const [n, pages, place, least] of ALONE) test(`without that slide in the deck, ${n} investors: the two ways ${place}, on ${pages} slides, with the dates and the tax in that slide's words`, async () => {
    const d = await family(n, true), r = assertWays(d, n, true);
    assert.deepEqual([r.slides, r.place], [pages, place], JSON.stringify(r));
    assert.ok(r.size >= least, `the text at ${r.size} pt, measured at ${least}`);
    // V-274: no sentence on the value of a unit, which the other slide's footnote says under the name of its own column
    assert.ok(textsOf(slidesOf(d)).every((o) => !/\bNAV\b|market value over units/.test(o.text)), 'no sentence on a column this slide does not have');
    assert.ok(stagesOf(d).foot.some((t) => /^NAV( or price)?: market value over units/.test(t)), 'the other slide\'s footnote has it');
    // the same figures as the deck that holds the other slide prints there: the lines are the plan's, whatever the deck holds
    assert.deepEqual(stagesOf(d).compare, stagesOf(await family(n)).compare);
  });
  test('"Marginal relief is not applied" (D548): on both slides where a surcharge is in the tax, and once where the other slide\'s words follow here', async () => {
    const RELIEF = 'Marginal relief is not applied.', count = (t: string): number => t.split(RELIEF).length - 1;
    const d = await deckOf(BAND_BOOK, 1, [[FUND.flexi, 10000]], (s) => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id: 'C-32', on: false }); });
    const text = textsOf(slidesOf(d)).map((o) => o.text).join('\n'), stages = stagesOf(d);
    assert.equal(count(stages.paragraphs.find((p) => p.id === 'tax')!.text), 1);
    assert.ok(text.includes('is not certain: it is surcharge'), text);
    assert.equal(count(text), 1, text);
  });
});

/** The cells of a table of the slide, by its name. */
const cellsOf = (slides: Slides, name: string): string[][] => slides.flatMap((sl) => sl.tables.filter((t) => t.name === name)).flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text)));
/** The type a table's figures are set in: its first row of figures. */
const typeOf = (t: Slides[number]['tables'][number]): number => t.rows[1]!.cells[1]!.runs[0]!.size as number;

describe('V-274, on the slide: one value in both tables, one mark for nothing, and the text gives way before the figures', () => {
  test('D539, units still in a lock-in: the investors\' table and the two ways count what can be sold, and the sentence that they are in no figure is true', async () => {
    // by hand (tests/helpers/plan-stages-book.ts): One sells 1,71,50,000. Two's plan names 42,60,000, of which the tax saver fund's 4,000
    // units of 20 Nov 2025, 3,60,000, are still in their lock-in: 39,00,000 can be sold. In all 2,10,50,000, 1,90,00,000 of it in 2026-27
    // in stages (before: 42.60 and 214.10 in the first table beside 210.50 in the second)
    const d = await deckOf(STAGES_BOOK, 2, SOLD.map((n) => [n, 10000] as const)), slides = slidesOf(d);
    assert.deepEqual(cellsOf(slides, 'C-39 table').slice(1).map((r) => r.slice(0, 2)), [[ONE, '171.50'], [TWO, '39.00'], ['Total', '210.50']]);
    assert.deepEqual(cellsOf(slides, 'C-39 stages table')[1], ['Value sold in 2026-27', '210.50', '190.00', '-20.50']);
    assert.ok(textsOf(slides).some((o) => o.text.includes(slideProse('₹3.60 L of the sales is in units still inside their lock-in, which cannot be sold yet and are in no figure.'))), 'the first paragraph names what is in no figure');
    // and What to Sell, and When, the next slide, has the same value for each investor and in all (hundredths of a lakh)
    assert.deepEqual(stagesOf(d).rows.filter((r) => r.kind !== 'sale').map((r) => [r.name, r.value]), [[ONE, 17150], [TWO, 3900], ['Total', 21050]]);
    assert.deepEqual(c39Printed(vmOf(d)).map((p) => p.at.redeemed), [17150, 3900, 21050]);
  });
  test('a tax of exactly nothing reads "Nil" in both tables, another amount of nothing "-", and no cell of them 0.00', async () => {
    // invented (tests/helpers/plan-stages-book.ts COSTS_MORE): sold now, a short-term loss of 5,00,000 takes the gain of 4,00,000, so no
    // tax; in stages the gain waits for May 2027, long term by then: 4,00,000 x 12.5% and cess, 52,000
    const d = await deckOf(COSTS_MORE, 1, [[FUND.value, 10000], [FUND.flexi, 10000]]), slides = slidesOf(d);
    assert.deepEqual(cellsOf(slides, 'C-39 table').slice(1), [[ONE, '35.00', '-', '4.00', '4.00', '-', '-', 'Nil', 'Nil', 'Nil']]);
    const ways = cellsOf(slides, 'C-39 stages table');
    assert.deepEqual(ways.slice(1), [
      ['Value sold in 2026-27', '35.00', '15.00', '-20.00'], ['Value sold in 2027-28', '-', '20.00', '20.00'],
      ['Long-term gains', '-', '4.00', '4.00'], ['Short-term gains', '4.00', '-', '-4.00'],
      ['Tax 2026-27', 'Nil', 'Nil', 'Nil'], [slideProse('Tax 2027-28, at today\'s rates'), '-', '0.52', '0.52'], ['Tax with surcharge and cess', 'Nil', '0.52', '0.52'],
    ]);
    for (const r of ways) assert.ok(!r.includes('0.00'), r.join(' | '));
  });
  /** Invented (tests/helpers/plan-tax-book.ts, the fifth book): each investor sells an exchange-traded fund bought in three lots, so
   * the plan has later dates and the slide its second table; the text is short, so both stand under the investors' table. */
  const short = (n: number): Promise<BookDeck> => deckOf(familyOf(JOIN_BOOK, ELM, n), n, [[JOIN.etf, 10000]]);
  for (const n of [2, 8]) test(`${n} investors, the two ways on the slide: the text is set no larger than the investors' figures, and for that no smaller than 10 pt`, async () => {
    const slides = slidesOf(await short(n));
    const main = slides[0]!.tables.find((t) => t.name === 'C-39 table')!, ways = slides[0]!.tables.find((t) => t.name === 'C-39 stages table'), text = textsOf(slides)[0]!;
    assert.ok(slides.length === 1 && ways !== undefined && slides[0]!.shapes.includes(text), 'one slide: the table, the two ways and the text');
    const figures = typeOf(main), size = text.runs[0]!.size as number;
    assert.ok(size <= Math.max(C39_LAYOUT.textFloor, figures) + 1e-9, `${n} investors: the text at ${size} pt, the investors' figures at ${figures} pt, the two ways at ${typeOf(ways)} pt`);
    assert.ok(size >= C39_LAYOUT.textFloor, `${n} investors: the text at ${size} pt`);
  });
});
