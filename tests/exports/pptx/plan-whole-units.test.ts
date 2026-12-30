// covers: DA-12 AC-20 U-35
// CR-0070 (D487): what trades on an exchange is sold and bought in whole units, and every output of a plan reads the same ones: the tax slide
// (C-39), Portfolio Actions (C-27), the holdings after the plan (C-28) and the workbook, through the real store, against answers worked by
// hand. Every name, amount, unit, price and date is invented.
//
// One investor, as on 30 Sep 2026.
//   An equity ETF, 10,000 units at Rs 250 (Rs 25,00,000), bought in three lots: 4,000 at Rs 100 on 10 Jan 2022, 3,500 at Rs 160 on 15 Feb
//   2024, 2,500 at Rs 220 on 1 Jul 2026. Rs 20,00,100 of it typed as sold is 8,000.4 units: 8,000 are sold, Rs 20,00,000. Oldest first: 4,000
//   at a gain of Rs 150 (6,00,000) and 3,500 at Rs 90 (3,15,000), long term; 500 at Rs 30 (15,000), short term. Tax: (9,15,000 - 1,25,000) x
//   12.5% = 98,750, and 15,000 x 20% = 3,000: 1,01,750; no surcharge; cess 4,070; 1,05,820.
//   A share, 50 at Rs 1,30,000 (Rs 65,00,000), all bought on 20 Nov 2023 at Rs 1,00,000. Rs 9,70,000 typed is 7.46 of them: 7, Rs 9,10,000;
//   Rs 10,00,000 typed is 7.69: 8, Rs 10,40,000. Rs 9,50,000 of it typed into the liquid fund is Rs 40,000 more than the first brings, and
//   leaves Rs 90,000 of the second, where 50,000 were to stay.
//   A liquid fund, 1,000 units at Rs 1,100: Rs 9,50,000 buys 863.636 more. Rs 5,00,000 of it typed as sold is 454.545 units, Rs 4,99,999.50;
//   all of it into the share buys 3, Rs 3,90,000 (D510), and Rs 1,09,999.50 stays as cash. Rs 1,50,000.25 typed as sold is 136.364 units,
//   Rs 1,50,000.40; beside a Top-Up of the share typed as Rs 2,00,000, which buys 1, Rs 20,000.40 is left (D516), not the Rs 70,000 over.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { REBALANCING_NOTE_WHOLE, REBALANCING_SHEET } from '../../../app/src/exports/xlsx/sheets/rebalancing.ts';
import { addRowInput, worksheetVM, WS } from '../../../app/src/views/worksheet-vm.ts';
import type { DeckBook } from '../../fixtures/deck-books.ts';
import { FUND_HEADER, toWorkbook } from '../../fixtures/make-irr-files.ts';
import { storeOf } from '../../helpers/deck-books-run.ts';
import { loadPptxGenJS } from '../../helpers/pptxgenjs.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { NODE_BUILD, nodeWiring } from '../../helpers/node-wiring.ts';
import { slideInventory, type SlideInventory } from '../../helpers/slide-inventory.ts';
import { flow, hold } from '../../helpers/tax-tab-book.ts';
import { readXlsx, sheetByName, sheetTable } from '../../helpers/xlsx-read.ts';

const FERN = 'Sample Investor Fern';
const ETF = 'Sample Sierra Largecap ETF', KILO = 'Sample Kilo Industries Limited', LIQUID = 'Sample Iota Liquid Fund - Regular Plan - Growth';
const rows = [
  hold(FERN, ETF, 'Large Cap Fund', 'Equity', 'ETF', 10_000, 1_510_000, 2_500_000),
  hold(FERN, KILO, 'Direct Equity', 'Equity', 'Equity', 50, 5_000_000, 6_500_000, { amc: '' }),
  hold(FERN, LIQUID, 'Liquid Fund', 'Debt', 'Mutual Funds', 1000, 1_000_000, 1_100_000),
];
const flows = [
  flow(FERN, ETF, [2022, 1, 10], 'Purchase', 100, -400_000), flow(FERN, ETF, [2024, 2, 15], 'Purchase', 160, -560_000), flow(FERN, ETF, [2026, 7, 1], 'Purchase', 220, -550_000),
  flow(FERN, KILO, [2023, 11, 20], 'Buy', 100_000, -5_000_000), flow(FERN, LIQUID, [2025, 12, 1], 'Purchase', 1000, -1_000_000),
];
const BOOK: DeckBook = { id: 'small', title: 'the whole-units book', holdings: rows.length, members: 1, distributors: 1, book: rows };

type Out = { store: Store; inv: SlideInventory; ofSlide: string[]; sheet: (string | number | boolean | null)[][] };
/** `rupees` of the holding `name` typed as sold, `funds` rupees of it typed into the holding `into`, or, with `own`, typed as a Top-Up of its own: the deck, with
 * C-28, and the workbook, as downloaded. */
async function outputsOf(name: string, rupees: number, funds: number | null, cash: boolean, into = LIQUID, own = false): Promise<Out> {
  const w = nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD);
  const store = storeOf(BOOK, w);
  store.dispatch({ type: 'irr-picked', fileName: 'whole-units-transactions.xlsx', bytes: toWorkbook(loadSheetJS(), [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...flows] }]) });
  store.dispatch({ type: 'irr-accept' });
  const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
  const [e, fund] = [name, into].map((n) => (vm.kind === 'review' ? vm.entries.find((x) => x.name === n) : undefined));
  assert.ok(e && fund, `${name} is held`);
  const row = addRowInput(e, e.clients[0]!.client as string, 'Partial Rebalance', { basis: 'amount', paise: rupees * 100 })!;
  store.dispatch({ type: 'plan-row-add', row: { ...row, destinations: funds === null || own ? [] : [{ fund: { kind: 'held', holdingIds: fund.holdingIds }, share: { basis: 'amount', paise: funds * 100 } }] } as never });
  if (own) store.dispatch({ type: 'plan-row-add', row: addRowInput(fund, fund.clients[0]!.client as string, 'Top-Up', { basis: 'amount', paise: funds! * 100 })! as never });
  store.dispatch({ type: 'plan-cash', on: cash });
  store.dispatch({ type: 'ips-profile', profile: 1 });
  store.dispatch({ type: 'review-mode', mode: 'RB' });
  deckInputsOf(store.get(), 'compute');
  store.dispatch({ type: 'deck-pick', id: 'C-28', on: true }); // the holdings after the plan are on a deck when the analyst ticks them
  const out = await store.exportFrameDeck({ kind: 'picked' });
  assert.equal(out.kind, 'deck', JSON.stringify(out));
  const inv = await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip as never), ofSlide = w.last.pptx!.numbering!.flatMap((n) => Array<string>(n.pages).fill(n.id));
  await store.exportWorkbook();
  return { store, inv, ofSlide, sheet: sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), REBALANCING_SHEET)) as Out['sheet'] };
}
const slide = (o: Out, id: string): SlideInventory['slides'][number] => o.inv.slides[o.ofSlide.indexOf(id)]!;
const cellsOf = (o: Out, id: string): string[][] => slide(o, id).tables.flatMap((t) => t.rows.map((r) => r.cells.map((c) => c.text)));
const footOf = (o: Out, id: string): string => slide(o, id).shapes.find((x) => x.name === 'chrome footnote')!.text;
/** The plan's sheet from its units on: the row under the heading, by holding. */
const unitsOf = (o: Out, name: string): unknown[] => {
  const at = o.sheet.findIndex((r) => r[2] === 'Units held');
  return o.sheet.slice(at + 1).find((r) => r[1] === name)!.slice(2, 9);
};
const lineOf = (o: Out): string => { const vm = worksheetVM(o.store.get(), { status: o.store.scenarioStatus(), list: o.store.fundList() }); return vm.kind === 'review' ? vm.line ?? '' : ''; };

describe('an ETF bought in three lots, part of it sold: the tax slide, Portfolio Actions and the workbook read the same 8,000 units', async () => {
  const o = await outputsOf(ETF, 2_000_100, null, true);
  test('the plan: 8,000 of 10,000 units, Rs 20,00,000', () => {
    const out = o.store.scenarioStatus();
    assert.ok(out.kind === 'outcome' && out.outcome.kind === 'applied');
    assert.deepEqual(out.outcome.changes.map((c) => [c.before, c.after, c.units]), [[250_000_000, 50_000_000, { before: 10_000, after: 2_000 }]]);
    assert.equal(lineOf(o), ''); // all of it kept as cash; Rs 100 of Rs 20,00,000 is no reason for that
  });
  test('the tax slide: the three lots in turn, whole, and the tax worked by hand', () => {
    const cells = cellsOf(o, 'C-39');
    // in Rs Lakh: redeemed, long-term gains, short-term gains, losses used, the exemption, at the slab rate, tax, surcharge and cess, together
    assert.deepEqual(cells.find((r) => r[0] === FERN), [FERN, '20.00', '9.15', '0.15', '-', '1.25', '-', '1.02', '0.04', '1.06']);
    assert.match(footOf(o, 'C-39'), /number of units sold, oldest first/);
    const vm = deckInputsOf(o.store.get(), 'compute')!.scenario!.planTax!;
    assert.ok(vm.kind === 'tax');
    const r = vm.rows.find((x) => x.label === FERN)!;
    assert.deepEqual([r.redeemed, r.ltGains, r.stGains, r.tax, r.taxTotal].map((x) => Math.round((x as number) * 100) / 100), [2_000_000, 915_000, 15_000, 101_750, 105_820]);
  });
  test('Portfolio Actions: the amount of those units, not the one typed', () => {
    const row = cellsOf(o, 'C-27').find((r) => r[1]?.startsWith(ETF))!;
    assert.equal(row[2], '0.20\nof 0.25');
  });
  test('the workbook: units held, sold and left, their amount with every digit, and the percent that amount is (80.00, for 80.004 typed)', () => {
    assert.deepEqual(unitsOf(o, ETF), [10_000, 250, '', 8_000, null, 2_000, 'whole units']);
    assert.deepEqual(o.sheet.find((r) => r[1] === ETF)!.slice(2, 4), [0.2, 80]);
    assert.ok([REBALANCING_NOTE_WHOLE, WS.unitsWhole].every((x) => o.sheet.some((r) => r[0] === x)));
  });
});

describe('a share whose whole units bring less, or more, than typed: the foot of the deck and the workbook say by how much and why', async () => {
  const less = await outputsOf(KILO, 970_000, 950_000, false), more = await outputsOf(KILO, 1_000_000, 950_000, true);
  const WHY = 'Listed holdings trade in whole units, which leaves';
  test('7 shares bring Rs 9,10,000, the fund takes Rs 9,50,000', () => {
    const says = `More is being invested (\u20b940,000) than is being released. The plan needs a funding source. ${WHY} \u20b960,000 less to invest than planned.`;
    assert.equal(lineOf(less), says);
    for (const id of ['C-27', 'C-28']) assert.ok(footOf(less, id).includes(says), `${id}: ${footOf(less, id)}`);
    assert.ok(less.sheet.some((r) => r[0] === says));
    const total = less.sheet.find((r) => r[1] === 'Total: Amount Being Rebalanced')!, row = less.sheet.find((r) => r[1] === KILO)!;
    assert.deepEqual([total[2], total[6]], [0.091, 0.095], 'each total its own true sum');
    assert.deepEqual([row[2], row[3], row[6], row[7]], [0.091, 14, 0.095, 104.4], 'the percents of those amounts: 7 of 50 shares, 95 of 91');
    assert.ok(cellsOf(less, 'C-27').some((r) => r.includes('0.10 / 104.40%')), 'the same percent on the slide');
    assert.deepEqual([unitsOf(less, KILO), unitsOf(less, LIQUID)], [[50, 130_000, '', 7, null, 43, 'whole units'], [1_000, 1_100, '', null, 863.636, 1_863.636, null]]);
  });
  test('8 shares bring Rs 10,40,000, the fund takes Rs 9,50,000, the rest stays cash', () => {
    const says = `${WHY} \u20b940,000 more to invest than planned.`;
    assert.equal(lineOf(more), says);
    assert.ok(footOf(more, 'C-27').includes(says), footOf(more, 'C-27'));
    assert.ok(footOf(more, 'C-28').includes(`The figures after the plan exclude the \u20b990,000 kept as cash. ${says}`), footOf(more, 'C-28'));
    for (const id of ['C-54:post', 'C-55']) assert.ok(footOf(more, id).includes('\u20b990,000 not placed in a fund is outside the figures after the plan.'), `${id}: ${footOf(more, id)}`);
    assert.ok(more.sheet.some((r) => r[0] === says));
    assert.deepEqual([more.sheet.find((r) => r[1] === 'Total: Amount Being Rebalanced')![2], unitsOf(more, KILO)], [0.104, [50, 130_000, '', 8, null, 42, 'whole units']]);
    assert.equal(more.sheet.find((r) => r[1] === KILO)![3], 16);
  });
});

describe('D510: a sale that buys a share: 3 of them are held and worth 3 of them everywhere, and what buys none is said once, without the cash tick', async () => {
  const o = await outputsOf(LIQUID, 500_000, 500_000, false, KILO);
  const says = '\u20b91,10,000 of the purchases buys no whole unit and stays as cash.';
  test('the plan: every holding is worth its units, and the money before is the money after and the cash', () => {
    const s = o.store.scenarioStatus();
    assert.ok(s.kind === 'outcome' && s.outcome.kind === 'applied');
    const { totals: t, changes, unspent } = s.outcome;
    assert.deepEqual(changes.map((c) => [c.after, c.units!.after]), [[68_900_000_0, 53], [60_000_050, 545.455]]);
    assert.deepEqual([t.released, t.deployed, t.unallocated, unspent, t.portfolio - t.portfolioAfter], [49_999_950, 39_000_000, 10_999_950, 10_999_950, 10_999_950]);
  });
  test('the deck: 3 shares in the row, 53 in the holdings after the plan; the sentence once under each table', () => {
    assert.equal(lineOf(o), says);
    assert.ok(cellsOf(o, 'C-27').some((r) => r.includes('0.04 / 78.00%')), JSON.stringify(cellsOf(o, 'C-27')));
    const kilo = cellsOf(o, 'C-28').find((r) => r[1]?.startsWith(KILO))!; // now, proposed, after
    assert.deepEqual([kilo[3], kilo[5], kilo[6]], ['0.65', '0.04', '0.69'], kilo.join(' | '));
    for (const id of ['C-27', 'C-28']) assert.equal(footOf(o, id).split(says).length, 2, `${id}: ${footOf(o, id)}`);
    for (const id of ['C-54:post', 'C-55']) assert.ok(footOf(o, id).includes('\u20b91,10,000 not placed in a fund is outside the figures after the plan.'), `${id}: ${footOf(o, id)}`);
  });
  test('the workbook: the money and the percent of the 3 shares, 53 held after, the sentence at the foot', () => {
    assert.deepEqual(o.sheet.find((r) => r[1] === LIQUID)!.slice(2, 8), [0.04999995, 45.45, 'Partial Rebalance', KILO, 0.039, 78]);
    assert.deepEqual([unitsOf(o, KILO), unitsOf(o, LIQUID)], [[50, 130_000, '', null, 3, 53, 'whole units'], [1_000, 1_100, '', 454.545, null, 545.455, null]]);
    assert.equal(o.sheet.filter((r) => r[0] === says).length, 1);
  });
});

describe('D516: a purchase typed for more than the plan sells: the cash named is what the plan leaves, the same sum on every page and in the workbook', async () => {
  const o = await outputsOf(LIQUID, 150_000.25, 200_000, false, KILO, true);
  const says = '\u20b920,000 of the purchases buys no whole unit and stays as cash.';
  test('the line, under both tables and in the workbook; the slides on the holdings after the plan leave out the same Rs 20,000', () => {
    const s = o.store.scenarioStatus();
    assert.ok(s.kind === 'outcome' && s.outcome.kind === 'applied');
    assert.deepEqual([s.outcome.totals.released, s.outcome.totals.deployed, s.outcome.totals.unallocated, s.outcome.unspent], [15_000_040, 13_000_000, 2_000_040, 7_000_000]);
    assert.equal(lineOf(o), says);
    for (const id of ['C-27', 'C-28']) assert.equal(footOf(o, id).split(says).length, 2, `${id}: ${footOf(o, id)}`);
    for (const id of ['C-54:post', 'C-55']) assert.ok(footOf(o, id).includes('\u20b920,000 not placed in a fund is outside the figures after the plan.'), `${id}: ${footOf(o, id)}`);
    assert.equal(o.sheet.filter((r) => r[0] === says).length, 1);
    for (const id of ['C-27', 'C-28', 'C-54:post', 'C-55']) assert.ok(!/70,000/.test(footOf(o, id)), footOf(o, id));
  });
});
