// covers: DA-12 AC-20
// CR-0063 (D457): Cost and Tax Impact (C-39) in the With Rebalancing deck, through the real store: straight after Portfolio
// Actions when the transactions file gives the lots, every cell the view-model's and the hand-worked answer's, one native table
// and one text box inside the content area; Portfolio Actions' footnote carries the figure in place of "not assessed"; without
// the file no slide, one line of what is missing, and the picker says what to load. Invented book (tests/helpers/plan-tax-book.ts).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { C39_LAYOUT, C39_TABLE_HEAD, c39Lines, c39Printed } from '../../../app/src/exports/pptx/components/C-39-plan-tax.ts';
import { C27_TAX_NOTE } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { PLAN_TAX, noPlanTax, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { withTaxNote } from '../../../app/src/exports/pptx/screen-deck.ts';
import { CLIENT_PLAN, DRAWN_HERE, TOGGLES } from '../../../app/src/exports/pptx/client-plan.ts';
import { isBuilt } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { slideProse } from '../../../app/src/exports/pptx/prose.ts';
import { FUND_HEADER, toWorkbook } from '../../fixtures/make-irr-files.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { deckOfBook, topUp, type BookDeck } from '../../helpers/deck-books-run.ts';
import type { DeckBook } from '../../fixtures/deck-books.ts';
import { assertContentArea } from './sheet-deck.ts';
import { AMBER, CEDAR, FIR, FUND, KIND, KINDS_BOOK, KINDS_RELEASED, KINDS_SALES, KINDS_VALUE_BOOK, KINDS_VALUE_SALES, ONE, PLAN_TAX_BOOK, REST_BOOK, REST_FUND, SALES, TWO, VALUE, VALUE_BOOK, VALUE_SALES, familyOf, sell, topUpRupees } from '../../helpers/plan-tax-book.ts';
import { flow, hold, type TabBook } from '../../helpers/tax-tab-book.ts';
import { TAX_GRANDFATHER_NOTE } from '../../../app/src/views/tax-vm.ts';
import { WS } from '../../../app/src/views/worksheet-vm.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const xlsx = loadSheetJS();
const BOOK: DeckBook = { id: 'small', title: 'the plan-tax book', holdings: PLAN_TAX_BOOK.book.length, members: 2, distributors: 1, book: PLAN_TAX_BOOK.book };
const fileOf = (b: TabBook) => (store: Store): void => {
  store.dispatch({ type: 'irr-picked', fileName: 'plan-tax-transactions.xlsx', bytes: toWorkbook(xlsx, [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...b.flows] }]) });
  store.dispatch({ type: 'irr-accept' });
};
const file = fileOf(PLAN_TAX_BOOK);
const deck = (plan: (s: Store) => void, withFile: boolean, after?: (s: Store) => void): Promise<BookDeck> => deckOfBook(BOOK, { channel: 'release', profile: 1, rebalance: (s) => { if (withFile) file(s); plan(s); }, ...(after ? { after, download: { kind: 'picked' } as const } : {}) });
/** The second book (what an estimate leaves out and has to say), every holding but one sold; `after` unticks slides. */
const KINDS: DeckBook = { id: 'small', title: 'the left-out book', holdings: KINDS_BOOK.book.length, members: 1, distributors: 1, book: KINDS_BOOK.book };
const kindsDeck = (after?: (s: Store) => void, placed = false, sales: ReadonlyArray<readonly [string, number]> = KINDS_SALES): Promise<BookDeck> => deckOfBook(KINDS, { channel: 'release', profile: 1, rebalance: (s) => { fileOf(KINDS_BOOK)(s); sell(sales)(s); if (placed) topUpRupees(KIND.kept, KINDS_RELEASED)(s); }, ...(after ? { after, download: { kind: 'picked' } as const } : {}) });
const untick = (id: string) => (s: Store): void => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id, on: false }); };
/** Every sentence a deck prints, with its slide: shapes and table cells. */
const sentencesOf = (d: BookDeck): Array<{ id: string; text: string }> => d.inv.slides.flatMap((sl, i) => [...sl.shapes.map((o) => o.text), ...sl.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))]
  .flatMap((t) => t.split(/(?<=\.)\s+|\n/)).filter((t) => t !== '').map((text) => ({ id: d.ofSlide[i]!, text })));
/** A sentence that says the tax is not assessed (D459): it names the tax and "not assessed" and gives no estimate. */
const taxNotAssessed = (d: BookDeck): Array<{ id: string; text: string }> => sentencesOf(d).filter((x) => /\btax\b/i.test(x.text) && /not assessed/i.test(x.text) && !/estimat/i.test(x.text));
const slidesOf = (d: BookDeck, id: string) => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id);
const footOf = (d: BookDeck, id: string): string => slidesOf(d, id)[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text;
const planTaxOf = (d: BookDeck): PlanTaxVM => deckInputsOf(d.store.get(), 'compute')!.scenario!.planTax!;
/** CR-0066: the line the slide picker shows under Cost and Tax Impact (as ui/components/deck-picker.tsx builds its plan). */
const pickerNote = (d: BookDeck): string | undefined => withTaxNote(d.plan, deckInputsOf(d.store.get(), 'compute')!).notes['C-39'];
const once = <T>(make: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= make()); };
const WITH = once(() => deck(sell(), true));
const WITHOUT = once(() => deck(sell(), false));
/** The same plan with the slide left out by the analyst; the second book with the slide and without it. Each built once. */
const ALONE = once(() => deck(sell(), true, untick('C-39')));
const KINDS_WITH = once(() => kindsDeck());
/** The second book's fund bought before 1 Feb 2018 sold alone, the slide left out: the figure and its basis have room in the footnote. */
const OLD_ALONE = once(() => kindsDeck(untick('C-39'), false, [[KIND.old, 10000]]));
/** The second book with every holding but one sold and the cash kept, the slide left out: with the shorter clause the figure and its basis have room. */
const KINDS_ALONE = once(() => kindsDeck(untick('C-39')));
/** The third book (holdings worked on value, for either of two reasons), one investor; `after` unticks slides. */
const VALUE_DECK: DeckBook = { id: 'small', title: 'the on-value book', holdings: VALUE_BOOK.book.length, members: 1, distributors: 1, book: VALUE_BOOK.book };
const valueDeck = (sales: ReadonlyArray<readonly [string, number]>, after?: (s: Store) => void): Promise<BookDeck> =>
  deckOfBook(VALUE_DECK, { channel: 'release', profile: 1, rebalance: (s) => { fileOf(VALUE_BOOK)(s); sell(sales)(s); }, ...(after ? { after, download: { kind: 'picked' } as const } : {}) });
const VALUE_ALL = [VALUE_SALES.noUnits, VALUE_SALES.switched, VALUE_SALES.units] as const;
const VALUE_WITH = once(() => valueDeck(VALUE_ALL));
const VALUE_ALONE = once(() => valueDeck(VALUE_ALL, untick('C-39')));
/** The second book with the two holdings on value added: the most a footnote has to say. */
const KINDS_VALUE: DeckBook = { id: 'small', title: 'the left-out book with holdings on value', holdings: KINDS_VALUE_BOOK.book.length, members: 1, distributors: 1, book: KINDS_VALUE_BOOK.book };
const kindsValueDeck = (after?: (s: Store) => void): Promise<BookDeck> =>
  deckOfBook(KINDS_VALUE, { channel: 'release', profile: 1, rebalance: (s) => { fileOf(KINDS_VALUE_BOOK)(s); sell(KINDS_VALUE_SALES)(s); }, ...(after ? { after, download: { kind: 'picked' } as const } : {}) });
/** Two funds of the second investor alone: every sale assessed, one investor. */
const TWO_ALONE = once(() => deck(sell(SALES.filter(([n]) => n === FUND.mid || n === FUND.value)), true));

describe('the plan of the deck: one place, on by default, drawn by the new dashboard alone', () => {
  test('C-39 stands straight after Portfolio Actions, is no toggle, and has a renderer though the catalogue the current page carries lists none', () => {
    const rb = CLIENT_PLAN.find((s) => s.id === 'rebalancing')!.slides;
    assert.equal(rb[rb.indexOf('C-27') + 1], 'C-39');
    assert.ok(!TOGGLES.includes('C-39'));
    assert.deepEqual(DRAWN_HERE, { 'C-39': 'Cost and tax impact', 'C-32': 'What to sell, and when' }); // CR-0067
    assert.deepEqual([isBuilt('C-39'), isBuilt('C-39', ['C-27']), isBuilt('C-32'), isBuilt('C-33')], [true, false, true, false]);
  });
});

describe('with the transactions file: Cost and Tax Impact', () => {
  test('one slide, straight after Portfolio Actions, in the default deck', async () => {
    const d = await WITH();
    const at = d.ofSlide.indexOf('C-27');
    assert.deepEqual([d.ofSlide.filter((x) => x === 'C-39').length, d.ofSlide[at + 1], d.ofSlide[at + 2], d.ofSlide[at + 3]], [1, 'C-39', 'C-32', 'C-54:post']); // CR-0067: the sales in stages after it
    const row = d.plan.manifest.slides.find((s) => s.id === 'C-39')!;
    assert.deepEqual([row.title, row.dataPresent, row.reason, row.built, row.byDefault], ['Cost and tax impact', true, null, true, true]);
  });
  test('the table: a row an investor and the total, each cell the view-model\'s and the answer worked by hand', async () => {
    const d = await WITH(), s = slidesOf(d, 'C-39')[0]!, vm = planTaxOf(d) as On;
    assert.equal(vm.kind, 'tax');
    const t = s.tables.find((x) => x.name === 'C-39 table')!;
    const cells = t.rows.map((r) => r.cells.map((c) => c.text));
    assert.deepEqual(cells[0], [...PLAN_TAX.heads]);
    assert.deepEqual(cells.slice(1), c39Lines(vm).map((l) => l.cells));
    // in ₹ Lakh. The answers by hand: tax 7,84,375 and 1,19,375 (total 9,03,750); with surcharge and cess 8,97,325 and 1,24,150
    // (total 10,21,475). As printed the two taxes, 7.84 and 1.19, miss their total 9.04 by a hundredth: the row takes it that then
    // stands nearest to its own figures, Two (1.20 for 1.19375, and 0.04 of surcharge and cess for 0.04775), not One (7.85, 1.12 for 1.1295).
    assert.deepEqual(cells.slice(1), [
      [ONE, '172.00', '64.00', '5.00', '3.00', '1.25', '2.00', '7.84', '1.13', '8.97'],
      [TWO, '40.50', '12.00', '0.50', '2.00', '1.25', '-', '1.20', '0.04', '1.24'],
      ['Total', '212.50', '76.00', '5.50', '5.00', '2.50', '2.00', '9.04', '1.17', '10.21'],
    ]);
  });
  test('the table adds up as printed: each column to its total, and the tax before surcharge and cess with them to the tax after', async () => {
    const vm = planTaxOf(await WITH()) as On, p = c39Printed(vm), rows = p.filter((x) => !x.row.total), total = p.find((x) => x.row.total)!;
    for (const k of ['redeemed', 'ltGains', 'stGains', 'lossUsed', 'exemptionUsed', 'slabGain', 'tax', 'extra', 'taxTotal'] as const) assert.equal(rows.reduce((a, r) => a + (r.at[k] ?? 0), 0), total.at[k], k);
    for (const r of p) assert.equal((r.at.tax as number) + (r.at.extra as number), r.at.taxTotal, r.row.label);
    // rounding alone is moved: with two investors no printed figure is further than two hundredths of a lakh from the engine's own
    for (const r of p) for (const k of ['tax', 'extra', 'taxTotal'] as const) assert.ok(Math.abs((r.at[k] as number) / 100 - (r.row[k] as number) / 1e5) <= 0.02 + 1e-9, `${r.row.label} ${k}`);
    assert.equal(total.at.taxTotal, 1021, 'the total with surcharge and cess is the engine\'s own figure, rounded');
  });
  test('two native tables and one text box, inside the content area, few objects, no picture, no notes', async () => {
    const d = await WITH(), s = slidesOf(d, 'C-39')[0]!;
    assertContentArea(s);
    // CR-0067: the plan has sales with a later date and the deck holds What to Sell, and When: the investors' table and, beside the
    // text, the two ways (c39-two-ways.test.ts has their cells and their place); a deck without them has the one table (c39-text-room.test.ts)
    assert.deepEqual(s.tables.map((t) => t.name), ['C-39 table', 'C-39 stages table']);
    assert.ok(!/<p:pic\b/.test(s.xml) || s.shapes.filter((o) => o.kind === 'picture').every((o) => o.name.startsWith('chrome ')), 'no picture of a table');
    const own = s.shapes.filter((o) => !o.name.startsWith('chrome '));
    assert.deepEqual(own.map((o) => o.name).sort(), ['C-39 stages heading', 'C-39 stages table', 'C-39 table', 'C-39 table heading', 'C-39 text', 'C-39 text heading']);
    assert.ok(s.shapes.filter((o) => o.kind === 'shape' && o.text !== '').length <= C39_LAYOUT.textBoxBudget, 'text boxes');
    assert.ok(s.shapes.length <= 12, `${s.shapes.length} objects`); // the layout's six (title band, rule, foot band, logo, title, footnote) and the slide's six
    assert.equal(s.notes, '');
  });
  test('the words: the title, the two headings, every paragraph of the view-model, the footnote; a client\'s words only', async () => {
    const d = await WITH(), s = slidesOf(d, 'C-39')[0]!, vm = planTaxOf(d) as On;
    const text = (name: string): string => s.shapes.find((o) => o.name === name)!.text;
    assert.equal(text('chrome title'), 'COST AND TAX IMPACT');
    assert.deepEqual([text('C-39 table heading'), text('C-39 text heading')], [C39_TABLE_HEAD, PLAN_TAX.textHead]);
    assert.equal(C39_TABLE_HEAD, 'TAX ON THE SALES OF THE PLAN, BY INVESTOR (₹ LAKH)');
    assert.deepEqual(text('C-39 text').split('\n'), vm.paragraphs.map((p) => slideProse(`${p.lead} ${p.text}`)));
    assert.equal(text('chrome footnote'), 'Estimates at the values of 30 Sep 2026, worked on the number of units sold, oldest first, on purchase lots rebuilt from the transactions on file. Planning estimates, not tax advice.');
    const all = s.shapes.map((o) => o.text).join('\n');
    assert.ok(!/[\u2013\u2014]/.test(all), 'no long dash in a sentence (D-029)');
    assert.ok(!/\bIRR\b|base file|PARTIAL|NOT AVAILABLE|harvest|section \d/i.test(all), 'no file name, no engine word, no screen reference');
    assert.match(all, /Debt Mutual Funds, Sec\. 76 \(old 50AA\): short term at the slab rate/);
  });
  test('Portfolio Actions: its footnote carries the tax figure and the exit load, in place of "not assessed"', async () => {
    const d = await WITH(), foot = footOf(d, 'C-27');
    assert.ok(foot.includes('Estimated tax on the sales, on units, oldest first: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate. Exit load: not assessed.'), foot);
    assert.ok(!foot.includes(C27_TAX_NOTE));
  });
});

describe('D459: a deck that gives the tax of the plan says nowhere that the tax is not assessed', () => {
  test('with the figure: no sentence of any slide; Rebalance and Why says where the estimate is, and that it is of the sales that could be assessed', async () => {
    const d = await WITH();
    assert.deepEqual(taxNotAssessed(d), []);
    const why = slidesOf(d, 'C-55').flatMap((sl) => sl.shapes.map((o) => o.text)).join('\n');
    assert.ok(why.includes('The tax is estimated for the sales that could be assessed, on the slide Cost and Tax Impact; the exit load is not assessed and is to be confirmed before an order is placed.'), why);
  });
  test('every sale assessed: the plain sentence', async () => {
    const d = await TWO_ALONE();
    assert.deepEqual(taxNotAssessed(d), []);
    assert.ok(sentencesOf(d).some((x) => x.id === 'C-55' && x.text.includes('The tax on the sales is estimated on the slide Cost and Tax Impact; the exit load is not assessed')));
  });
  test('D460, the slide left out by the analyst: the figure stays under Portfolio Actions WITH its basis, and Rebalance and Why points there', async () => {
    const d = await ALONE();
    assert.ok(!d.ofSlide.includes('C-39') && d.ofSlide.includes('C-27') && d.ofSlide.includes('C-55'));
    assert.deepEqual(taxNotAssessed(d), []);
    const foot = footOf(d, 'C-27'), vm = planTaxOf(d) as On;
    for (const s of vm.actionsAlone) assert.ok(foot.includes(s), s);
    assert.ok(foot.includes('Estimated tax on the sales, on units, oldest first: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate. Basis: other income taken as nil for the surcharge; the yearly exemption taken as unused; not tax advice. Exit load: not assessed.'), foot);
    assert.ok(foot.includes(WS.adviser), 'the basis pushes out no word on whose the actionables are');
    assert.ok(sentencesOf(d).some((x) => x.id === 'C-55' && x.text.includes('The tax is estimated for the sales that could be assessed, under Portfolio Actions;')));
    assert.ok(!('notices' in d.store.get().exportLog.at(-1)!.detail), 'nothing to tell the adviser');
    // nor before the download: the footnote has room for the figure with its basis, so the picker has no line under the slide
    for (const x of [d, await WITH()]) assert.equal(pickerNote(x), undefined);
  });
  test('D460, no room for the basis (four things left out, and the whole of the sales placed): no figure, and the adviser is told', async () => {
    // CR-0067: What to Sell, and When left out as well, for it would give the figure with its basis (c32-redemption.test.ts)
    const withSlide = await kindsDeck(undefined, true), d = await kindsDeck((s) => { untick('C-39')(s); untick('C-32')(s); }, true);
    // with the slide the same plan prints its figure
    assert.ok(footOf(withSlide, 'C-27').includes('Estimated tax on the sales, on units, oldest first: ₹0.36 L with surcharge and cess') && footOf(withSlide, 'C-27').includes(WS.reconciled));
    assert.ok(!('notices' in withSlide.store.get().exportLog.at(-1)!.detail));
    const foot = footOf(d, 'C-27');
    assert.ok(foot.includes('Tax on the sales: not shown here. Exit load: not assessed.') && foot.includes(WS.reconciled) && foot.includes(WS.adviser), foot);
    const all = sentencesOf(d);
    assert.deepEqual(all.filter((x) => /Estimated tax|estimated for the sales|other income|₹0\.36 L/.test(x.text)), [], 'no figure and no pointer to one anywhere in the deck');
    assert.equal(d.store.get().exportLog.at(-1)!.detail.notices, PLAN_TAX.hiddenNotice);
    assert.ok(!all.some((x) => /Tick Cost and Tax Impact/i.test(x.text)), 'what the adviser is told is on no slide');
    // and he reads it BEFORE the download: the picker says it under Cost and Tax Impact, while the slide is still ticked too
    for (const x of [withSlide, d]) assert.equal(pickerNote(x), PLAN_TAX.hiddenBefore);
    assert.equal(PLAN_TAX.hiddenBefore, 'Without this slide the deck does not print the estimated tax of the plan: its basis does not fit the footnote of Portfolio Actions.');
    assert.ok(!all.some((x) => x.text.includes(PLAN_TAX.hiddenBefore)), 'on no slide either');
  });
  test('D460, the invariant on every deck here: a deck that prints the figure prints its basis, on the slide or in the same footnote', async () => {
    for (const d of [await WITH(), await ALONE(), await KINDS_WITH(), await KINDS_ALONE(), await OLD_ALONE(), await VALUE_WITH(), await VALUE_ALONE()]) {
      const all = sentencesOf(d), figure = all.filter((x) => /^Estimated tax on the sales, on units, oldest first: ₹/.test(x.text));
      assert.ok(figure.length > 0 && figure.every((x) => x.id === 'C-27'));
      const basis = all.filter((x) => /other income/.test(x.text)).map((x) => x.id);
      assert.ok(d.ofSlide.includes('C-39') ? basis.includes('C-39') : basis.includes('C-27'), `${d.ofSlide.includes('C-39') ? 'with' : 'without'} the slide: ${basis.join(' ')}`);
    }
  });
  test('without the figure the check bites: Portfolio Actions and Rebalance and Why both say that the tax is not assessed', async () => {
    assert.deepEqual([...new Set(taxNotAssessed(await WITHOUT()).map((x) => x.id))].sort(), ['C-27', 'C-55']);
  });
});

describe('V-256, the delta: a holding worked on value is named under its true reason, with the slide and without it', () => {
  const S = VALUE_SALES;
  const A = `1 holding sold is worked on value: no units on file (${VALUE.noUnits} (₹3.00 L)).`;
  const B = `1 holding sold is worked on value: a purchase without a price in the transactions file (a switch-in, as a rule) (${VALUE.switched} (₹7.50 L)).`;
  // both: ONE sentence names the holdings worked on value, each reason with its own
  const AB = `2 holdings sold are worked on value: no units on file (${VALUE.noUnits} (₹3.00 L)); a purchase without a price in the transactions file (a switch-in, as a rule) (${VALUE.switched} (₹7.50 L)).`;
  const BASIS = 'other income taken as nil for the surcharge; the yearly exemption taken as unused; not tax advice.';
  const textOf = (d: BookDeck): string => slidesOf(d, 'C-39')[0]!.shapes.find((o) => o.name === 'C-39 text')!.text;
  const saying = (d: BookDeck, what: RegExp): string[] => sentencesOf(d).filter((x) => what.test(x.text)).map((x) => `${x.id}: ${x.text}`);
  test('both reasons beside a holding on units, the slide ticked: each said of its own holding, and the split by term called approximate', async () => {
    const d = await VALUE_WITH(), sl = slidesOf(d, 'C-39')[0]!, text = textOf(d);
    // by hand (tests/helpers/plan-tax-book.ts): redeemed 19,50,000; long term 7,00,000; short term 50,000; tax 81,875; with cess 85,150
    assert.deepEqual(sl.tables[0]!.rows.slice(1).map((r) => r.cells.map((c) => c.text)), [[CEDAR, '19.50', '7.00', '0.50', '-', '1.25', '-', '0.82', '0.03', '0.85']]);
    assert.ok(text.includes(`as if the whole plan were carried out on that day. ${AB} ${PLAN_TAX.onValueSplit} Rates: `), text);
    assert.equal(sl.shapes.find((o) => o.name === 'chrome footnote')!.text, 'Estimates at the values of 30 Sep 2026, worked on the number of units sold, oldest first, on purchase lots rebuilt from the transactions on file. Planning estimates, not tax advice.');
    assert.ok(footOf(d, 'C-27').includes('Estimated tax on the sales, on units, oldest first: ₹0.85 L with surcharge and cess. Exit load: not assessed.'), footOf(d, 'C-27'));
    assertContentArea(sl);
  });
  test('the same plan with the slide left out: the short basis under Portfolio Actions counts the holdings worked on value', async () => {
    const d = await VALUE_ALONE(), foot = footOf(d, 'C-27');
    assert.ok(!d.ofSlide.includes('C-39'));
    assert.ok(foot.includes(`Estimated tax on the sales, on units, oldest first: ₹0.85 L with surcharge and cess. Basis: 2 holdings worked on value; ${BASIS} Exit load: not assessed.`), foot);
    assert.deepEqual(taxNotAssessed(d), []);
    assert.ok(!('notices' in d.store.get().exportLog.at(-1)!.detail), 'nothing to tell the adviser');
  });
  test('no units on file, alone: the slide, its foot and Portfolio Actions say "on value" with that reason; ticked and unticked', async () => {
    const d = await valueDeck([S.noUnits]), alone = await valueDeck([S.noUnits], untick('C-39'));
    assert.ok(textOf(d).includes(`Each sale is worked on value: no units on file. The amount of the plan is taken from the oldest purchases first, at the values of 30 Sep 2026, as if the whole plan were carried out on that day. ${PLAN_TAX.onValueSplit} Rates: `), textOf(d));
    assert.equal(footOf(d, 'C-39'), 'Estimates at the values of 30 Sep 2026, worked on value, oldest purchase first (no units on file), on purchase lots rebuilt from the transactions on file. Planning estimates, not tax advice.');
    assert.ok(footOf(d, 'C-27').includes('Estimated tax on the sales, worked on value, oldest purchase first (no units on file): ₹0.10 L with surcharge and cess. Exit load: not assessed.'), footOf(d, 'C-27'));
    assert.ok(footOf(alone, 'C-27').includes(`Estimated tax on the sales, worked on value, oldest purchase first (no units on file): ₹0.10 L with surcharge and cess. Basis: ${BASIS} Exit load: not assessed.`), footOf(alone, 'C-27'));
    for (const x of [d, alone]) assert.deepEqual(saying(x, /number of units|on units|without a price|switch-in/), [], 'no word of units, and not the other reason');
  });
  test('a purchase without a price, alone: the true reason on the slide, and "no units on file" in no sentence of either deck', async () => {
    const d = await valueDeck([S.switched]), alone = await valueDeck([S.switched], untick('C-39'));
    assert.ok(textOf(d).includes(`Each sale is worked on value: a purchase without a price in the transactions file (a switch-in, as a rule). The amount of the plan is taken from the oldest purchases first, at the values of 30 Sep 2026, as if the whole plan were carried out on that day. ${PLAN_TAX.onValueSplit} Rates: `), textOf(d));
    assert.equal(footOf(d, 'C-39'), 'Estimates at the values of 30 Sep 2026, worked on value, oldest purchase first, on purchase lots rebuilt from the transactions on file. Planning estimates, not tax advice.');
    // 5,000 units on file, half sold: long-term gain 2,50,000 less 1,25,000 at 12.5% = 15,625; with cess 16,250
    assert.ok(footOf(d, 'C-27').includes('Estimated tax on the sales, worked on value, oldest purchase first: ₹0.16 L with surcharge and cess. Exit load: not assessed.'), footOf(d, 'C-27'));
    assert.ok(footOf(alone, 'C-27').includes(`Estimated tax on the sales, worked on value, oldest purchase first: ₹0.16 L with surcharge and cess. Basis: ${BASIS} Exit load: not assessed.`), footOf(alone, 'C-27'));
    for (const x of [d, alone]) assert.deepEqual(saying(x, /no units on file|number of units|on units/), [], 'the fund has its units on file');
  });
  test('D460 with the shorter clause: the second book, four things left out and the cash kept, now prints its figure with its basis', async () => {
    const d = await KINDS_ALONE(), foot = footOf(d, 'C-27');
    assert.ok(foot.includes('Estimated tax on the sales, on units, oldest first: ₹0.36 L with surcharge and cess, excluding 1 holding not assessed, 1 holding with no cost on file, units in lock-in and gains at the slab rate. Basis: other income taken as nil for the surcharge; the yearly exemption taken as unused; tax on units bought before 1 Feb 2018 may be overstated; not tax advice. Exit load: not assessed.'), foot);
    assert.ok(foot.includes(WS.adviser) && !('notices' in d.store.get().exportLog.at(-1)!.detail));
  });
  test('D460, the most a footnote has to say (four things left out, a lot of before 1 Feb 2018, holdings worked on value): on the slide all of it; without the slide no figure', async () => {
    // CR-0067: What to Sell, and When left out as well, for it would give the figure with its basis (c32-redemption.test.ts)
    const d = await kindsValueDeck(), alone = await kindsValueDeck((s) => { untick('C-39')(s); untick('C-32')(s); });
    // long term 4,05,000 + 50,000 + 2,50,000 less 1,25,000 at 12.5% = 72,500; short term 50,000 at 20% = 10,000; cess 4% of 82,500: 85,800
    const text = textOf(d);
    assert.ok(text.includes(AB) && text.includes(PLAN_TAX.onValueSplit), text);
    assert.ok(footOf(d, 'C-27').includes('Estimated tax on the sales, on units, oldest first: ₹0.86 L with surcharge and cess, excluding 1 holding not assessed, 1 holding with no cost on file, units in lock-in and gains at the slab rate. Exit load: not assessed.'), footOf(d, 'C-27'));
    for (const sl of slidesOf(d, 'C-39')) assertContentArea(sl);
    const foot = footOf(alone, 'C-27');
    assert.ok(foot.includes('Tax on the sales: not shown here. Exit load: not assessed.') && foot.includes(WS.adviser), foot);
    assert.deepEqual(saying(alone, /Estimated tax|estimated for the sales|other income|worked on value|₹0\.86 L/), [], 'no figure, no basis and no pointer to one anywhere in the deck');
    assert.equal(alone.store.get().exportLog.at(-1)!.detail.notices, PLAN_TAX.hiddenNotice);
    for (const x of [d, alone]) assert.equal(pickerNote(x), PLAN_TAX.hiddenBefore, 'said in the picker, ticked or not');
  });
});

describe('V-256: what the estimate leaves out and has to say, on the second book', () => {
  test('the row by hand; every thing left out is named under Portfolio Actions and has its sentence on the slide', async () => {
    const d = await KINDS_WITH(), s = slidesOf(d, 'C-39')[0]!, vm = planTaxOf(d) as On;
    // D539: the plan names 19,20,000; the tax saver fund's units still in their lock-in, 15,000, cannot be sold and are no part of the
    // value redeemed: 19,05,000 (before: 19.20, beside a first paragraph that says they are in no figure)
    assert.deepEqual(s.tables[0]!.rows.slice(1).map((r) => r.cells.map((c) => c.text)), [[AMBER, '19.05', '4.05', '0.20', '-', '1.25', '0.20', '0.35', '0.01', '0.36']]);
    const foot = footOf(d, 'C-27'), text = s.shapes.find((o) => o.name === 'C-39 text')!.text;
    assert.ok(foot.includes('Estimated tax on the sales, on units, oldest first: ₹0.36 L with surcharge and cess, excluding 1 holding not assessed, 1 holding with no cost on file, units in lock-in and gains at the slab rate. Exit load: not assessed.'), foot);
    assert.equal(vm.leftOut.length, 4);
    for (const x of vm.leftOut) { assert.ok(foot.includes(x.short), x.short); assert.ok(text.includes(slideProse(x.long)), x.long); }
    assert.ok(text.includes(`${KIND.noCost} (₹8.00 L)`) && text.includes(`${KIND.noLots} (₹0.70 L)`));
  });
  test('units bought before 1 Feb 2018: how many and what they are worth, and that the tax on them may be overstated', async () => {
    const text = slidesOf(await KINDS_WITH(), 'C-39')[0]!.shapes.find((o) => o.name === 'C-39 text')!.text;
    assert.ok(text.includes(`Bought before 1 Feb 2018. The sales take 1 lot bought before 1 Feb 2018, worth ₹9.00 L. ${TAX_GRANDFATHER_NOTE}`), text);
    assert.match(text, /tax on those lots may be overstated/);
    // without the slide, in the basis: Rs 4,00,000 less Rs 1,25,000 at 12.5% is Rs 34,375; with cess Rs 35,750
    assert.ok(footOf(await OLD_ALONE(), 'C-27').includes('Estimated tax on the sales, on units, oldest first: ₹0.36 L with surcharge and cess. Basis: other income taken as nil for the surcharge; the yearly exemption taken as unused; tax on units bought before 1 Feb 2018 may be overstated; not tax advice. Exit load: not assessed.'), footOf(await OLD_ALONE(), 'C-27'));
  });
  test('a plan that sells only at a loss: no empty list of rates; "Nil" in the table and "nil" under Portfolio Actions', async () => {
    const d = await deck(sell([[FUND.value, 10000], [FUND.small, 10000]]), true);
    const all = sentencesOf(d).filter((x) => x.id === 'C-39' || x.id === 'C-27');
    assert.deepEqual(all.filter((x) => /Rates: *\.|: \.$|₹0\.00/.test(x.text)), []);
    assert.ok(all.some((x) => x.id === 'C-39' && x.text === 'The sales realise no gain, so no tax arises on them.'));
    assert.ok(all.some((x) => x.id === 'C-39' && /meet no gain of the plan; whether they can be carried forward is not assessed\.$/.test(x.text)));
    assert.ok(footOf(d, 'C-27').includes('Estimated tax on the sales, on units, oldest first: nil. Exit load: not assessed.'));
    const cells = slidesOf(d, 'C-39')[0]!.tables[0]!.rows.slice(1).map((r) => r.cells.map((c) => c.text));
    assert.deepEqual(cells.map((r) => r.slice(7)), [['Nil', 'Nil', 'Nil'], ['Nil', 'Nil', 'Nil'], ['Nil', 'Nil', 'Nil']]);
  });
});

describe('an investor whose every gain is at the slab rate', () => {
  test('his tax is not known here: "NA", never the mark of nothing; the gain stands in its own column and no figure is led with', async () => {
    const d = await deckOfBook(KINDS, { channel: 'release', profile: 1, rebalance: (s) => { fileOf(KINDS_BOOK)(s); sell([[KIND.bond, 10000]])(s); } });
    assert.deepEqual(slidesOf(d, 'C-39')[0]!.tables[0]!.rows.slice(1).map((r) => r.cells.map((c) => c.text)), [[AMBER, '1.20', '-', '0.20', '-', '-', '0.20', 'NA', 'NA', 'NA']]);
    assert.ok(footOf(d, 'C-27').includes("Tax on the sales: the gains of ₹0.20 L are taxed at the investor's slab rate, with no figure here. Exit load: not assessed."), footOf(d, 'C-27'));
  });
});

describe('without the transactions file: never silence, never an estimate from nothing', () => {
  test('no Cost and Tax Impact slide; the picker says what to load', async () => {
    const d = await WITHOUT();
    assert.ok(!d.ofSlide.includes('C-39'));
    const row = d.plan.manifest.slides.find((s) => s.id === 'C-39')!;
    assert.deepEqual([row.dataPresent, row.reason], [false, PLAN_TAX.none.file.reason]);
    assert.deepEqual(planTaxOf(d), noPlanTax('file'));
  });
  test('Portfolio Actions says in one line what is missing', async () => {
    const foot = footOf(await WITHOUT(), 'C-27');
    assert.ok(foot.includes('Tax on the sales: not assessed, as the transactions file is not loaded. Exit load: not assessed.'), foot);
  });
  test('the same plan, the same other slides: the file adds its two slides and changes one sentence', async () => {
    const [a, b] = [await WITH(), await WITHOUT()];
    assert.deepEqual(a.ofSlide.filter((x) => x !== 'C-39' && x !== 'C-32' && x !== 'C-24'), b.ofSlide.filter((x) => x !== 'C-24'));
  });
});

describe('a plan that sells nothing', () => {
  test('no slide, and Portfolio Actions says that no tax arises', async () => {
    const d = await deck((s) => { topUp(FUND.large, 0.05)(s); }, true);
    assert.ok(!d.ofSlide.includes('C-39'));
    assert.equal(d.plan.manifest.slides.find((s) => s.id === 'C-39')!.reason, PLAN_TAX.none.sale.reason);
    const foot = footOf(d, 'C-27');
    assert.ok(foot.includes('No holding is sold, so no tax or exit load arises.') && !foot.includes('not assessed'), foot);
  });
});

describe('one investor alone', () => {
  test('his row and no total row', async () => {
    const d = await TWO_ALONE();
    const t = slidesOf(d, 'C-39')[0]!.tables[0]!;
    assert.deepEqual(t.rows.slice(1).map((r) => r.cells.map((c) => c.text)), [[TWO, '33.50', '12.00', '0.50', '2.00', '1.25', '-', '1.19', '0.05', '1.24']]);
    assert.ok(footOf(d, 'C-27').includes('Estimated tax on the sales, on units, oldest first: ₹1.24 L with surcharge and cess. Exit load: not assessed.'));
  });
});

describe('CR-0074: one purchase without a price, its units the rest of the units on file', () => {
  test('the slides of the tax say it in one sentence each; nothing is worked on value; no tax of the value ledger', async () => {
    const d = await deckOfBook({ id: 'small', title: 'the rest-of-units book', holdings: 1, members: 1, distributors: 1, book: REST_BOOK.book }, { channel: 'release', profile: 1, rebalance: (s) => { fileOf(REST_BOOK)(s); sell([[REST_FUND, 10000]])(s); } });
    const vm = planTaxOf(d) as On, t = vm.engine.clients[0]!.total;
    // by hand in tests/helpers/plan-tax-book.ts: 79,375 and 4% cess
    assert.ok(t.kind === 'value' && Math.abs(t.v - 82550) < 0.01);
    const rest = sentencesOf(d).filter((x) => /rest of (?:the units|those) on file/.test(x.text));
    assert.equal(rest.find((x) => x.id === 'C-32')?.text, 'One purchase has no price: its units are the rest of those on file, taking the transactions as complete.');
    assert.deepEqual(rest.map((x) => x.id).sort(), ['C-32', 'C-39'], JSON.stringify(rest));
    assert.ok(rest.find((x) => x.id === 'C-39')!.text.startsWith('One purchase of 1 holding sold has no price on file, so its units are worked out as the rest of the units on file'));
    assert.ok(!sentencesOf(d).some((x) => /worked on value|matched on invested value/.test(x.text)));
  });
  // review V-294, F1: the foot of What to Sell, and When gives up its last lines where it is too long, and the last says that it is no advice
  const LAST = 'Exit load: not assessed. Planning estimates, not tax advice.', HAS = 'its units are the rest of those on file, taking the transactions as complete.';
  const holds = (d: Awaited<ReturnType<typeof deckOfBook>>, said: string): void => {
    const pages = slidesOf(d, 'C-32');
    assert.ok(pages.length > 0);
    for (const p of pages) { const all = p.shapes.map((x) => x.text).join('\n'); assert.ok(all.includes(said) && all.includes(LAST), all.slice(-900)); }
  };
  test('one investor, two sales, one date in March and one next year: no line of the foot is lost', async () => {
    const O = 'Sample Kappa Flexi Cap Fund - Regular Plan - Growth', Q = 'Sample Iota Liquid Fund - Regular Plan - Growth';
    const b: TabBook = {
      book: [...REST_BOOK.book, hold(FIR, O, 'Flexi Cap Fund', 'Equity', 'Mutual Funds', 10000, 1000000, 1200000), hold(FIR, Q, 'Liquid Fund', 'Debt', 'Mutual Funds', 1000, 1000000, 1100000)],
      flows: [...REST_BOOK.flows, flow(FIR, O, [2026, 5, 5], 'Purchase', 100, -1000000), flow(FIR, Q, [2025, 12, 1], 'Purchase', 1000, -1000000)],
    };
    holds(await deckOfBook({ id: 'small', title: 'two sales', holdings: 3, members: 1, distributors: 1, book: b.book }, { channel: 'release', profile: 1, rebalance: (s) => { fileOf(b)(s); sell([[REST_FUND, 10000], [O, 10000]])(s); } }), `One purchase has no price: ${HAS}`);
  });
  test('eight investors with every kind of note: the same', async () => {
    const amber = (r: TabBook['flows'][number]): TabBook['flows'][number] => r.map((c) => (c === FIR ? AMBER : c));
    const b = familyOf({ book: [...KINDS_VALUE_BOOK.book, ...REST_BOOK.book.map((r) => ({ ...r, client: AMBER }))], flows: [...KINDS_VALUE_BOOK.flows, ...REST_BOOK.flows.map(amber)] }, AMBER, 8);
    holds(await deckOfBook({ id: 'small', title: 'every note', holdings: b.book.length, members: 8, distributors: 1, book: b.book }, { channel: 'release', profile: 1, rebalance: (s) => { fileOf(b)(s); sell([...KINDS_VALUE_SALES, [REST_FUND, 10000]])(s); } }), `In 8 holdings one purchase has no price: ${HAS}`);
  });
});
