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
import { CLIENT_PLAN, DRAWN_HERE, TOGGLES } from '../../../app/src/exports/pptx/client-plan.ts';
import { isBuilt } from '../../../app/src/exports/pptx/deck-manifest.ts';
import { slideProse } from '../../../app/src/exports/pptx/prose.ts';
import { FUND_HEADER, toWorkbook } from '../../fixtures/make-irr-files.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { deckOfBook, topUp, type BookDeck } from '../../helpers/deck-books-run.ts';
import type { DeckBook } from '../../fixtures/deck-books.ts';
import { assertContentArea } from './sheet-deck.ts';
import { FUND, ONE, PLAN_TAX_BOOK, SALES, TWO, sell } from '../../helpers/plan-tax-book.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const xlsx = loadSheetJS();
const BOOK: DeckBook = { id: 'small', title: 'the plan-tax book', holdings: PLAN_TAX_BOOK.book.length, members: 2, distributors: 1, book: PLAN_TAX_BOOK.book };
const file = (store: Store): void => {
  store.dispatch({ type: 'irr-picked', fileName: 'plan-tax-transactions.xlsx', bytes: toWorkbook(xlsx, [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...PLAN_TAX_BOOK.flows] }]) });
  store.dispatch({ type: 'irr-accept' });
};
const deck = (plan: (s: Store) => void, withFile: boolean, after?: (s: Store) => void): Promise<BookDeck> => deckOfBook(BOOK, { channel: 'release', profile: 1, rebalance: (s) => { if (withFile) file(s); plan(s); }, ...(after ? { after, download: { kind: 'picked' } as const } : {}) });
/** Every sentence a deck prints, with its slide: shapes and table cells. */
const sentencesOf = (d: BookDeck): Array<{ id: string; text: string }> => d.inv.slides.flatMap((sl, i) => [...sl.shapes.map((o) => o.text), ...sl.tables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text)))]
  .flatMap((t) => t.split(/(?<=\.)\s+|\n/)).filter((t) => t !== '').map((text) => ({ id: d.ofSlide[i]!, text })));
/** A sentence that says the tax is not assessed (D459): it names the tax and "not assessed" and gives no estimate. */
const taxNotAssessed = (d: BookDeck): Array<{ id: string; text: string }> => sentencesOf(d).filter((x) => /\btax\b/i.test(x.text) && /not assessed/i.test(x.text) && !/estimat/i.test(x.text));
const slidesOf = (d: BookDeck, id: string) => d.inv.slides.filter((_s, i) => d.ofSlide[i] === id);
const footOf = (d: BookDeck, id: string): string => slidesOf(d, id)[0]!.shapes.find((o) => o.name === 'chrome footnote')!.text;
const planTaxOf = (d: BookDeck): PlanTaxVM => deckInputsOf(d.store.get(), 'compute')!.scenario!.planTax!;
const once = <T>(make: () => Promise<T>): (() => Promise<T>) => { let p: Promise<T> | null = null; return () => (p ??= make()); };
const WITH = once(() => deck(sell(), true));
const WITHOUT = once(() => deck(sell(), false));

describe('the plan of the deck: one place, on by default, drawn by the new dashboard alone', () => {
  test('C-39 stands straight after Portfolio Actions, is no toggle, and has a renderer though the catalogue the current page carries lists none', () => {
    const rb = CLIENT_PLAN.find((s) => s.id === 'rebalancing')!.slides;
    assert.equal(rb[rb.indexOf('C-27') + 1], 'C-39');
    assert.ok(!TOGGLES.includes('C-39'));
    assert.deepEqual(DRAWN_HERE, { 'C-39': 'Cost and tax impact' });
    assert.deepEqual([isBuilt('C-39'), isBuilt('C-39', ['C-27']), isBuilt('C-32'), isBuilt('C-33')], [true, false, false, false]);
  });
});

describe('with the transactions file: Cost and Tax Impact', () => {
  test('one slide, straight after Portfolio Actions, in the default deck', async () => {
    const d = await WITH();
    const at = d.ofSlide.indexOf('C-27');
    assert.deepEqual([d.ofSlide.filter((x) => x === 'C-39').length, d.ofSlide[at + 1], d.ofSlide[at + 2]], [1, 'C-39', 'C-54:post']);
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
    // (total 10,21,475). As printed the two taxes, 7.84 and 1.19, miss their total 9.04 by a hundredth: it stands on the larger.
    assert.deepEqual(cells.slice(1), [
      [ONE, '172.00', '64.00', '5.00', '3.00', '1.25', '2.00', '7.85', '1.12', '8.97'],
      [TWO, '40.50', '12.00', '0.50', '2.00', '1.25', '-', '1.19', '0.05', '1.24'],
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
  test('one native table and one text box, inside the content area, few objects, no picture, no notes', async () => {
    const d = await WITH(), s = slidesOf(d, 'C-39')[0]!;
    assertContentArea(s);
    assert.equal(s.tables.length, 1);
    assert.ok(!/<p:pic\b/.test(s.xml) || s.shapes.filter((o) => o.kind === 'picture').every((o) => o.name.startsWith('chrome ')), 'no picture of a table');
    const own = s.shapes.filter((o) => !o.name.startsWith('chrome '));
    assert.deepEqual(own.map((o) => o.name).sort(), ['C-39 table', 'C-39 table heading', 'C-39 text', 'C-39 text heading']);
    assert.ok(s.shapes.filter((o) => o.kind === 'shape' && o.text !== '').length <= C39_LAYOUT.textBoxBudget, 'text boxes');
    assert.ok(s.shapes.length <= 10, `${s.shapes.length} objects`); // the layout's six (title band, rule, foot band, logo, title, footnote) and the slide's four
    assert.equal(s.notes, '');
  });
  test('the words: the title, the two headings, every paragraph of the view-model, the footnote; a client\'s words only', async () => {
    const d = await WITH(), s = slidesOf(d, 'C-39')[0]!, vm = planTaxOf(d) as On;
    const text = (name: string): string => s.shapes.find((o) => o.name === name)!.text;
    assert.equal(text('chrome title'), 'COST AND TAX IMPACT');
    assert.deepEqual([text('C-39 table heading'), text('C-39 text heading')], [C39_TABLE_HEAD, PLAN_TAX.textHead]);
    assert.equal(C39_TABLE_HEAD, 'TAX ON THE SALES OF THE PLAN, BY INVESTOR (₹ LAKH)');
    assert.deepEqual(text('C-39 text').split('\n'), vm.paragraphs.map((p) => slideProse(`${p.lead} ${p.text}`)));
    assert.equal(text('chrome footnote'), 'Estimates at the values of 30 Sep 2026, on purchase lots rebuilt from the transactions on file. Planning estimates, not tax advice.');
    const all = s.shapes.map((o) => o.text).join('\n');
    assert.ok(!/[\u2013\u2014]/.test(all), 'no long dash in a sentence (D-029)');
    assert.ok(!/\bIRR\b|base file|PARTIAL|NOT AVAILABLE|harvest|section \d/i.test(all), 'no file name, no engine word, no screen reference');
    assert.match(all, /Debt Mutual Funds, Sec\. 76 \(old 50AA\): short term at the slab rate/);
  });
  test('Portfolio Actions: its footnote carries the tax figure and the exit load, in place of "not assessed"', async () => {
    const d = await WITH(), foot = footOf(d, 'C-27');
    assert.ok(foot.includes('Estimated tax on the sales: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate. Exit load: not assessed.'), foot);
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
    const d = await deck(sell(SALES.filter(([n]) => n === FUND.mid || n === FUND.value)), true);
    assert.deepEqual(taxNotAssessed(d), []);
    assert.ok(sentencesOf(d).some((x) => x.id === 'C-55' && x.text.includes('The tax on the sales is estimated on the slide Cost and Tax Impact; the exit load is not assessed')));
  });
  test('the slide left out by the analyst: the figure stays under Portfolio Actions, and Rebalance and Why points there', async () => {
    const d = await deck(sell(), true, (s) => { deckInputsOf(s.get(), 'compute'); s.dispatch({ type: 'deck-pick', id: 'C-39', on: false }); });
    assert.ok(!d.ofSlide.includes('C-39') && d.ofSlide.includes('C-27') && d.ofSlide.includes('C-55'));
    assert.deepEqual(taxNotAssessed(d), []);
    assert.ok(footOf(d, 'C-27').includes('Estimated tax on the sales: ₹10.21 L'));
    assert.ok(sentencesOf(d).some((x) => x.id === 'C-55' && x.text.includes('The tax is estimated for the sales that could be assessed, under Portfolio Actions;')));
  });
  test('without the figure the check bites: Portfolio Actions and Rebalance and Why both say that the tax is not assessed', async () => {
    assert.deepEqual([...new Set(taxNotAssessed(await WITHOUT()).map((x) => x.id))].sort(), ['C-27', 'C-55']);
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
  test('the same plan, the same other slides: the file adds the one slide and changes one sentence', async () => {
    const [a, b] = [await WITH(), await WITHOUT()];
    assert.deepEqual(a.ofSlide.filter((x) => x !== 'C-39' && x !== 'C-24'), b.ofSlide.filter((x) => x !== 'C-24'));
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
    const d = await deck(sell(SALES.filter(([n]) => n === FUND.mid || n === FUND.value)), true);
    const t = slidesOf(d, 'C-39')[0]!.tables[0]!;
    assert.deepEqual(t.rows.slice(1).map((r) => r.cells.map((c) => c.text)), [[TWO, '33.50', '12.00', '0.50', '2.00', '1.25', '-', '1.19', '0.05', '1.24']]);
    assert.ok(footOf(d, 'C-27').includes('Estimated tax on the sales: ₹1.24 L with surcharge and cess. Exit load: not assessed.'));
  });
});
