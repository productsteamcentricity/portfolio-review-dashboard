// covers: DA-12 AC-20 U-35 BR-3.6
// The tax group joined (CR-0066, CR-0067, CR-0070): one plan, four readers, one entry. An exchange-traded fund is sold whole and a
// share is bought with the money, through the real store (the portfolio file, the transactions file, the worksheet's own functions,
// the With Rebalancing mode). Cost and Tax Impact (its table and, beside its text, "All now" against "In stages"), What to Sell, and
// When, the block "Tax of this plan" of section 6 and the sheet "Tax of the plan" of the workbook give the answers worked by hand
// (tests/helpers/plan-tax-book.ts, the fifth book). Then ONE surcharge rate is entered, once, and all four move together: the plan's
// tax and the same sales in stages take the analyst's entries by one mapping (views/plan-tax-vm.ts planTaxInputsOf). The purchase is
// worth its whole shares and the rest stays as cash (D510): it asks nothing of the tax, since only sales are taxed. And an investor
// reads one value on both slides, also where the roundings miss the total (the rule of Cost and Tax Impact, a hundredth a row).
// Invented books; the Office files are read as zip and XML, never opened in Office.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { h } from 'preact';
import { deckInputsOf, planTaxOfState, type Store } from '../../app/src/ui/store.ts';
import { C39_STAGES, c39Printed } from '../../app/src/exports/pptx/components/C-39-plan-tax.ts';
import { slideProse } from '../../app/src/exports/pptx/prose.ts';
import { PLAN_TAX_SHEET, PLAN_TAX_SHEET_HEADS, PLAN_TAX_TABLES } from '../../app/src/exports/xlsx/sheets/plan-tax.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_WORDS, planTaxLines, withSurcharge } from '../../app/src/views/plan-tax-detail.ts';
import { planTaxInputsOf, type PlanTaxVM } from '../../app/src/views/plan-tax-vm.ts';
import type { PlanStagesVM } from '../../app/src/views/plan-stages-vm.ts';
import { clientKeyOf } from '../../app/src/views/tax-vm.ts';
import { addRowInput, worksheetVM } from '../../app/src/views/worksheet-vm.ts';
import { ymdToDay } from '../../app/src/engine/dates.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import { FUND_HEADER, toWorkbook } from '../fixtures/make-irr-files.ts';
import { storeOf } from '../helpers/deck-books-run.ts';
import { NODE_BUILD, nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { ELM, JOIN, JOIN_BOOK, JOIN_KNOWN, sell } from '../helpers/plan-tax-book.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { loadSheetJS, REPO } from '../helpers/sheetjs.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { flow, hold, type TabBook } from '../helpers/tax-tab-book.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';

type TaxOn = Extract<PlanTaxVM, { kind: 'tax' }>;
type StagesOn = Extract<PlanStagesVM, { kind: 'stages' }>;
const H = PLAN_TAX_SHEET_HEADS;
const BLOCK = path.join(REPO, 'app', 'src', 'ui', 'components', 'plan-tax-block.tsx');
const bookOf = (b: TabBook, title: string): DeckBook => ({ id: 'small', title, holdings: b.book.length, members: new Set(b.book.map((r) => r.client)).size, distributors: 1, book: b.book });

/** A store with a book and its transactions file, before any plan. */
function loaded(b: TabBook, title: string): { store: Store; w: NodeWiring } {
  const w = nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD);
  const store = storeOf(bookOf(b, title), w);
  store.dispatch({ type: 'irr-picked', fileName: 'join-transactions.xlsx', bytes: toWorkbook(loadSheetJS(), [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...b.flows] }]) });
  store.dispatch({ type: 'irr-accept' });
  return { store, w };
}

/** The fifth book as an analyst leaves it: the exchange-traded fund sold whole and, with `buy`, all of the money typed into the share. */
function joined(buy = true): { store: Store; w: NodeWiring } {
  const { store, w } = loaded(JOIN_BOOK, 'the join book');
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  const [etf, share] = [JOIN.etf, JOIN.share].map((n) => (vm.kind === 'review' ? vm.entries.find((x) => x.name === n) : undefined));
  assert.ok(etf && share, 'both are held');
  const row = addRowInput(etf, etf.clients[0]!.client as string, 'Exit', null)!;
  store.dispatch({ type: 'plan-row-add', row: (buy ? { ...row, destinations: [{ fund: { kind: 'held', holdingIds: share.holdingIds }, share: { basis: 'amount', paise: JOIN_KNOWN.redeemed * 100 } }] } : row) as never });
  store.dispatch({ type: 'plan-cash', on: !buy });
  store.dispatch({ type: 'ips-profile', profile: 1 });
  store.dispatch({ type: 'review-mode', mode: 'RB' });
  return { store, w };
}

const taxOf = (store: Store): TaxOn => { const t = planTaxOfState(store.get())!; assert.equal(t.kind, 'tax'); return t as TaxOn; };
const stagesOf = (store: Store): StagesOn => { const s = deckInputsOf(store.get(), 'compute')!.scenario!.planStages!; assert.equal(s.kind, 'stages'); return s as StagesOn; };

/** The four readers of one state: the two slides of the full deck, the block of section 6, the workbook's sheet. */
async function readers(store: Store, w: NodeWiring) {
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.equal(out.kind, 'deck');
  const inv = await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip as never), ofSlide = w.last.pptx!.numbering!.flatMap((n) => Array<string>(n.pages).fill(n.id));
  const on = (id: string) => inv.slides.filter((_s, i) => ofSlide[i] === id);
  const cells = (id: string, name: string): string[][] => on(id).flatMap((sl) => sl.tables.filter((t) => t.name === name)).flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text)));
  const text = (id: string, name: string): string => on(id).flatMap((sl) => sl.shapes.filter((o) => o.name === name)).map((o) => o.text).join('\n');
  await store.exportWorkbook();
  const sheet = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), PLAN_TAX_SHEET));
  const { PlanTaxBlock } = await loadTsx(BLOCK) as { PlanTaxBlock: unknown };
  const vm = taxOf(store);
  const screen = render(h(PlanTaxBlock as never, { vm, choice: store.get().tax, onChoice: () => undefined, open: true }));
  // the sheet's line of the investor's tax with surcharge and cess: the amount in rupees, and the slide's figure beside it
  const line = sheet.find((x) => x[0] === PLAN_TAX_TABLES.investor && x[H.indexOf('Investor')] === ELM && x[H.indexOf('Line')] === PLAN_TAX_DETAIL.investorLines.taxTotal)!;
  return {
    slides: on('C-39').length, c39: cells('C-39', 'C-39 table').slice(1), ways: cells('C-39', 'C-39 stages table'), c39Text: text('C-39', 'C-39 text'),
    c32: cells('C-32', 'C-32 table').find((r) => r[0] === JOIN.etf)!, c32Text: text('C-32', 'C-32 text'),
    sheet, sheetTax: [line[H.indexOf('Amount (₹)')], line[H.indexOf('On the slide (₹ Lakh)')]], block: screen.byId.get(`plan-tax-row-${planTaxLines(vm, PLAN_TAX_WORDS)[0]!.key}`) ?? '', vm, stages: stagesOf(store),
  };
}
/** The lines of the two ways that the entry does not move, and the head of the table. */
const WAYS_HEAD = [[...C39_STAGES.heads], ['Value sold in 2026-27', '30.00', '20.00', '-10.00'], ['Value sold in 2027-28', '-', '10.00', '10.00'], ['Long-term gains', '6.00', '10.00', '4.00'], ['Short-term gains', '4.00', '0.00', '-4.00']];
const LATER = slideProse('Tax 2027-28, at today\'s rates');
/** The row of What to Sell, and When up to its gain: the fund, the value of a unit, units and value on each of the three dates and on all, the gain. */
const C32_UNITS = [JOIN.etf, '1,000.0000', '1,000.000', '10.00', '1,000.000', '10.00', '1,000.000', '10.00', '3,000.000', '30.00', '10.00'];

describe('one plan, an exchange-traded fund sold and a share bought: the four readers give the answers worked by hand', () => {
  test('nothing entered: 1.45 if sold now, 1.14 in stages, on both slides, on the screen and in the workbook', async () => {
    const { store, w } = joined();
    const r = await readers(store, w);
    // by hand (tests/helpers/plan-tax-book.ts): long term 6,00,000, short term 4,00,000, tax 1,39,375, with cess 1,44,950
    assert.deepEqual([r.vm.all.redeemed, r.vm.all.ltGains, r.vm.all.stGains, r.vm.all.tax, r.vm.all.taxTotal], [JOIN_KNOWN.redeemed, JOIN_KNOWN.ltGains, JOIN_KNOWN.stGains, JOIN_KNOWN.tax, JOIN_KNOWN.none.total]);
    assert.deepEqual([r.stages.engine.family.allNow, r.stages.engine.family.staged, r.stages.engine.years.map((y) => y.total)], [JOIN_KNOWN.none.total, JOIN_KNOWN.none.staged, [JOIN_KNOWN.none.thisYear, JOIN_KNOWN.none.later]]);
    // 1. Cost and Tax Impact: the investor's line, and beside the text the two ways, on one slide
    assert.equal(r.slides, 1);
    assert.deepEqual(r.c39, [[ELM, '30.00', '6.00', '4.00', '-', '1.25', '-', '1.39', '0.06', '1.45']]);
    assert.deepEqual(r.ways, [...WAYS_HEAD, ['Tax 2026-27', '1.45', '1.01', '-0.44'], [LATER, '-', '0.13', '0.13'], ['Tax with surcharge and cess', '1.45', '1.14', '-0.31']]);
    // 2. What to Sell, and When: 1,000 units on each date, and the same two taxes and the same difference in words
    assert.deepEqual(r.c32.slice(0, 13), [...C32_UNITS, '1.01', '0.13']);
    assert.ok(r.c32Text.includes('the estimated tax with surcharge and cess is ₹1.45 L; sold on these dates it is ₹1.14 L: ₹1.01 L for 2026-27 and ₹0.13 L for 2027-28. That is ₹0.31 L less'), r.c32Text);
    // 3. the block of section 6: the slide's cells; 4. the sheet: the amount in rupees, and the slide's figure beside it
    assert.ok(r.block.startsWith(r.c39[0]!.join(' ')), r.block);
    assert.deepEqual(r.sheetTax, [JOIN_KNOWN.none.total, 1.45]);
  });

  test('a surcharge rate of 15% entered once: all four move together, the plan in stages by the same mapping as the plan\'s tax', async () => {
    const { store, w } = joined();
    const elm = store.get().review!.clients.find((c) => c.label === ELM)!;
    store.dispatch({ type: 'tax-choice', choice: withSurcharge(store.get().tax, clientKeyOf(elm.id), 15) });
    // the one mapping: the entry is in the entries that both calculations take
    const entries = planTaxInputsOf(store.get().tax, store.get().review!, ymdToDay(2026, 9, 30)!);
    assert.deepEqual(entries.personYear.map((p) => [p.clientId, p.surchargePct]), [[elm.id, 15]]);
    const r = await readers(store, w);
    // by hand: 1,39,375 x 1.15 x 1.04 = 1,66,692.50 if sold now; 96,875 x 1.15 x 1.04 = 1,15,862.50 and 12,500 x 1.15 x 1.04 = 14,950 in stages
    assert.equal(r.vm.all.taxTotal, JOIN_KNOWN.at15.total);
    assert.deepEqual([r.stages.engine.family.allNow, r.stages.engine.family.staged, r.stages.engine.years.map((y) => y.total)], [JOIN_KNOWN.at15.total, JOIN_KNOWN.at15.staged, [JOIN_KNOWN.at15.thisYear, JOIN_KNOWN.at15.later]]);
    assert.deepEqual(r.c39, [[ELM, '30.00', '6.00', '4.00', '-', '1.25', '-', '1.39', '0.28', '1.67']]);
    assert.deepEqual(r.ways, [...WAYS_HEAD, ['Tax 2026-27', '1.67', '1.16', '-0.51'], [LATER, '-', '0.15', '0.15'], ['Tax with surcharge and cess', '1.67', '1.31', '-0.36']]);
    assert.deepEqual(r.c32.slice(0, 13), [...C32_UNITS, '1.16', '0.15']);
    assert.ok(r.c32Text.includes('the estimated tax with surcharge at the rate entered and cess is ₹1.67 L; sold on these dates it is ₹1.31 L: ₹1.16 L for 2026-27 and ₹0.15 L for 2027-28. That is ₹0.36 L less'), r.c32Text);
    assert.ok(r.block.startsWith(r.c39[0]!.join(' ')) && /\(used: 15%\)$/.test(r.block), r.block);
    assert.deepEqual(r.sheetTax, [JOIN_KNOWN.at15.total, 1.67]);
    // and Cost and Tax Impact says in its text that the rate is the one entered (What to Sell, and When says it in the sentence above)
    assert.ok(/Surcharge is taken at the rate entered/.test(r.c39Text), r.c39Text);
  });
});

describe('D510: a purchase in whole units asks nothing of the tax: only sales are taxed', () => {
  test('the share bought is worth its 428 whole shares and Rs 4,000 stays as cash; the tax, its sales and the two ways are those of the sale alone', async () => {
    const bought = joined(true), alone = joined(false);
    const s = bought.store.scenarioStatus();
    assert.ok(s.kind === 'outcome' && s.outcome.kind === 'applied');
    // the plan: 3,000 units sold; 40 shares held, 428 bought at Rs 7,000, Rs 29,96,000; Rs 4,000 buys no whole share
    assert.deepEqual(s.outcome.changes.map((c) => [c.before, c.after, c.units]), [[JOIN_KNOWN.redeemed * 100, 0, { before: 3000, after: 0 }], [28000000, (280000 + JOIN_KNOWN.bought.value) * 100, { before: 40, after: 40 + JOIN_KNOWN.bought.shares }]]);
    assert.equal(s.outcome.unspent, JOIN_KNOWN.bought.unspent * 100);
    const a = taxOf(bought.store), b = taxOf(alone.store);
    // one sale in the tax, the exchange-traded fund's; the share is in no line of it
    assert.deepEqual(a.engine.sales.map((x) => [x.name, x.units, x.value]), [[JOIN.etf, 3000, JOIN_KNOWN.redeemed]]);
    assert.deepEqual(a.engine.sales, b.engine.sales);
    assert.deepEqual([a.rows, a.all, planTaxLines(a, PLAN_TAX_WORDS)], [b.rows, b.all, planTaxLines(b, PLAN_TAX_WORDS)]);
    assert.deepEqual(stagesOf(bought.store).compare, stagesOf(alone.store).compare);
    await bought.store.exportWorkbook();
    const sheet = sheetTable(sheetByName(readXlsx(bought.w.last.xlsx!.bytes), PLAN_TAX_SHEET));
    assert.ok(sheet.some((x) => x[H.indexOf('Fund')] === JOIN.etf) && !sheet.some((x) => x.includes(JOIN.share)), 'the sheet of the plan\'s tax has the sale and no line of the purchase');
  });
});

describe('an investor reads one value on both slides, also where the roundings miss the total', () => {
  // Invented: three investors, one fund each, bought at Rs 50 a unit on 1 Feb 2022 and worth Rs 100: Rs 10,00,100, Rs 5,00,400 and
  // Rs 2,00,400. In lakh 10.001, 5.004 and 2.004: rounded 10.00, 5.00 and 2.00, which is 17.00, and the total, Rs 17,00,900, is 17.01.
  // The hundredth goes to a row nearest to rounding up, the first of the two alike (5.01), not to the largest (10.01). A liquid fund
  // is kept, so that the plan does not sell the whole book.
  const WHO = ['Sample Investor Fir', 'Sample Investor Oak', 'Sample Investor Yew'], UNITS = [10001, 5004, 2004];
  const fund = (i: number): string => `Sample ${['Kappa', 'Lambda', 'Sigma'][i]} Flexi Cap Fund - Regular Plan - Growth`;
  const KEPT = 'Sample Omicron Liquid Fund - Regular Plan - Growth';
  const BOOK: TabBook = {
    book: [...WHO.map((who, i) => hold(who, fund(i), 'Flexi Cap Fund', 'Equity', 'Mutual Funds', UNITS[i]!, UNITS[i]! * 50, UNITS[i]! * 100)), hold(WHO[0]!, KEPT, 'Liquid Fund', 'Debt', 'Mutual Funds', 1000, 1000000, 1100000)],
    flows: [...WHO.map((who, i) => flow(who, fund(i), [2022, 2, 1], 'Purchase', 50, -UNITS[i]! * 50)), flow(WHO[0]!, KEPT, [2025, 12, 1], 'Purchase', 1000, -1000000)],
  };
  test('Cost and Tax Impact prints 10.00, 5.01 and 2.00 of 17.01, and What to Sell, and When the same for each investor and each fund', () => {
    const { store } = loaded(BOOK, 'three investors');
    sell(WHO.map((_w, i) => [fund(i), 10000] as const))(store);
    store.dispatch({ type: 'ips-profile', profile: 1 });
    const onC39 = c39Printed(taxOf(store)).map((p) => p.at.redeemed), stages = stagesOf(store);
    assert.deepEqual(onC39, [1000, 501, 200, 1701]);
    assert.deepEqual(stages.rows.filter((x) => x.kind !== 'sale').map((x) => x.value), onC39);
    assert.deepEqual(stages.rows.filter((x) => x.kind === 'sale').map((x) => x.value), onC39.slice(0, 3));
  });
});
