// covers: DA-12 AC-20 U-35 BR-3.6
// CR-0066: one plan, three readers, the same figures: the slide Cost and Tax Impact of the deck, the sheet "Tax of the plan" of
// the workbook and the block "Tax of this plan" of section 6, through the real store (the base file, the transactions file, a
// plan made with the worksheet's own functions, the With Rebalancing mode). Then a surcharge rate is entered for one investor
// (D469) and all three move together. Synthetic book (tests/helpers/plan-tax-book.ts); the Office files are read as zip and
// XML, never opened in Office.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { h } from 'preact';
import { deckInputsOf, deckSourceCheck, deckSourceOf, planTaxOfState, workbookSourceCheck, type Store } from '../../app/src/ui/store.ts';
import { PLAN_TAX, type PlanTaxVM } from '../../app/src/views/plan-tax-vm.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_MONEY, PLAN_TAX_WORDS, planTaxLines, planTaxPrinted, withSurcharge } from '../../app/src/views/plan-tax-detail.ts';
import { PLAN_TAX_SHEET, PLAN_TAX_SHEET_HEADS, PLAN_TAX_TABLES } from '../../app/src/exports/xlsx/sheets/plan-tax.ts';
import { clientKeyOf } from '../../app/src/views/tax-vm.ts';
import { formatIndian } from '../../app/src/views/format.ts';
import { FUND_HEADER, toWorkbook } from '../fixtures/make-irr-files.ts';
import type { DeckBook } from '../fixtures/deck-books.ts';
import path from 'node:path';
import { loadSheetJS, REPO } from '../helpers/sheetjs.ts';
import { loadPptxGenJS } from '../helpers/pptxgenjs.ts';
import { NODE_BUILD, nodeWiring, type NodeWiring } from '../helpers/node-wiring.ts';
import { storeOf } from '../helpers/deck-books-run.ts';
import { slideInventory } from '../helpers/slide-inventory.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { DUNE, KNOWN, ONE, PLAN_TAX_BOOK, SALES, STEP, STEP_BOOK, STEP_SALES, TWO, sell } from '../helpers/plan-tax-book.ts';
import type { TabBook } from '../helpers/tax-tab-book.ts';
import { slideProse } from '../../app/src/exports/pptx/prose.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const BOOK: DeckBook = { id: 'small', title: 'the plan-tax book', holdings: PLAN_TAX_BOOK.book.length, members: 2, distributors: 1, book: PLAN_TAX_BOOK.book };
const H = PLAN_TAX_SHEET_HEADS;
const BLOCK = path.join(REPO, 'app', 'src', 'ui', 'components', 'plan-tax-block.tsx');

/** The store as an analyst leaves it: the book, its transactions file, the plan, the With Rebalancing mode. */
function planned(tab: TabBook = PLAN_TAX_BOOK, sales: ReadonlyArray<readonly [string, number]> = SALES): { store: Store; w: NodeWiring } {
  const w = nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD);
  const store = storeOf(tab === PLAN_TAX_BOOK ? BOOK : { ...BOOK, holdings: tab.book.length, members: new Set(tab.book.map((r) => r.client)).size, book: tab.book }, w);
  store.dispatch({ type: 'irr-picked', fileName: 'plan-tax-transactions.xlsx', bytes: toWorkbook(loadSheetJS(), [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...tab.flows] }]) });
  store.dispatch({ type: 'irr-accept' });
  sell(sales)(store);
  store.dispatch({ type: 'ips-profile', profile: 1 });
  return { store, w };
}

/** The plan's tax as section 6 asks for it (ui/sections/s6-rebalancing.tsx: the store's own reading). */
const screenVM = (store: Store): PlanTaxVM => planTaxOfState(store.get())!;

/** The three readers of one state: the slide's table, the sheet's lines by investor, the block's rows. */
async function readers(store: Store, w: NodeWiring) {
  const out = await store.exportFrameDeck({ kind: 'full' });
  assert.equal(out.kind, 'deck');
  const inv = await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip as never);
  const slide = inv.slides.find((sl) => sl.tables.some((t) => t.name === 'C-39 table'))!;
  const slideCells = slide.tables.find((t) => t.name === 'C-39 table')!.rows.map((r) => r.cells.map((c) => c.text));
  const slideText = slide.shapes.find((o) => o.name === 'C-39 text')!.text;
  await store.exportWorkbook();
  const sheet = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), PLAN_TAX_SHEET));
  const { PlanTaxBlock } = await loadTsx(BLOCK) as { PlanTaxBlock: unknown };
  const vm = screenVM(store);
  const screen = render(h(PlanTaxBlock as never, { vm, choice: store.get().tax, onChoice: () => undefined, open: true }));
  return { slideCells, slideText, sheet, screen, vm: vm as On, deckVM: deckInputsOf(store.get(), 'compute')!.scenario!.planTax as On };
}

/** A printed cell of the slide as hundredths of a ₹ Lakh: a number, nothing ("-", "Nil") or not known ("NA"). */
const cents = (text: string): number | null => (text === PLAN_TAX_WORDS.unknown ? null : text === PLAN_TAX_WORDS.none || text === PLAN_TAX_WORDS.nil ? 0 : Math.round(Number(text.replace(/,/g, () => '')) * 100));

function agree(r: Awaited<ReturnType<typeof readers>>): void {
  const { slideCells, sheet, screen, vm, deckVM } = r;
  // the screen and the deck read one result: the same object, not a second calculation
  assert.equal(vm, deckVM);
  const lines = planTaxLines(vm, PLAN_TAX_WORDS), printed = planTaxPrinted(vm);
  // 1. the slide, cell for cell
  assert.deepEqual(slideCells[0], [...PLAN_TAX.heads]);
  assert.deepEqual(slideCells.slice(1), lines.map((l) => l.cells));
  // 2. the screen: the same cells in the same order, a row an investor and the total
  for (const l of lines) assert.ok((screen.byId.get(`plan-tax-row-${l.key}`) ?? '').startsWith(l.cells.join(' ')), `the block's row of ${l.cells[0]}: ${screen.byId.get(`plan-tax-row-${l.key}`)}`);
  // 3. the sheet: beside each line of an investor the slide's figure, and the amount in rupees is the view-model's own
  assert.deepEqual(sheet[0], [...H]);
  const col = (head: typeof H[number]): number => H.indexOf(head);
  const L = PLAN_TAX_DETAIL.investorLines;
  for (const [i, p] of printed.entries()) for (const [j, k] of PLAN_TAX_MONEY.entries()) {
    const row = sheet.find((x) => x[0] === PLAN_TAX_TABLES.investor && x[col('Investor')] === p.row.label && x[col('Line')] === L[k])!;
    const onSlide = row[col('On the slide (₹ Lakh)')] as number | null;
    assert.equal(onSlide === null ? null : Math.round(onSlide * 100), p.at[k], `${p.row.label} ${k}: the sheet's figure of the slide`);
    assert.equal(cents(slideCells[i + 1]![j + 1]!), p.row.noRate && (k === 'tax' || k === 'extra' || k === 'taxTotal') ? null : p.at[k], `${p.row.label} ${k}: the slide's cell`);
    const rupees = row[col('Amount (₹)')] as number | null;
    assert.ok(rupees === null ? p.row[k] === null : Math.abs(rupees - (p.row[k] as number)) < 0.006, `${p.row.label} ${k}: rupees`);
  }
}

describe('the same plan without the transactions file: no figure anywhere, and each reader says why', () => {
  test('the block says what to load; the workbook has no such sheet and its Read Me gives the cause; the deck has no such slide', async () => {
    const w = nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD);
    const store = storeOf(BOOK, w);
    sell()(store);
    store.dispatch({ type: 'ips-profile', profile: 1 });
    await store.exportWorkbook();
    const wb = readXlsx(w.last.xlsx!.bytes);
    assert.ok(!wb.sheets.some((x) => x.name === PLAN_TAX_SHEET), 'no sheet');
    const leftOut = sheetTable(sheetByName(wb, 'Read Me and Controls')).filter((r) => r[0] === 'Sheet left out').map((r) => r[1]);
    assert.ok(leftOut.includes(`${PLAN_TAX_SHEET}: the transactions file is not loaded.`), leftOut.join(' | '));
    const out = await store.exportFrameDeck({ kind: 'full' });
    assert.equal(out.kind, 'deck');
    const inv = await slideInventory(w.last.pptx!.bytes, loadPptxGenJS().JSZip as never);
    assert.ok(!inv.slides.some((sl) => sl.tables.some((t) => t.name === 'C-39 table')), 'no slide');
    const s = store.get();
    const vm = planTaxOfState(s)!;
    assert.equal(vm.kind, 'none');
    const { PlanTaxBlock } = await loadTsx(BLOCK) as { PlanTaxBlock: unknown };
    assert.equal(render(h(PlanTaxBlock as never, { vm, choice: s.tax, onChoice: () => undefined })).byId.get('plan-tax-none'), 'Load the transactions file in section 1 (Uploads and inputs) to work out the tax of the plan.');
  });
});

describe('one plan, three readers: the slide, the sheet and the screen give the same figures', () => {
  test('as the plan stands: the answers worked by hand, in all three', async () => {
    const { store, w } = planned();
    const r = await readers(store, w);
    agree(r);
    assert.deepEqual(r.slideCells.at(-1), ['Total', '212.50', '76.00', '5.50', '5.00', '2.50', '2.00', '9.04', '1.17', '10.21']);
    const total = r.sheet.find((x) => x[0] === PLAN_TAX_TABLES.investor && x[1] === PLAN_TAX.totalLabel && x[H.indexOf('Line')] === PLAN_TAX_DETAIL.investorLines.taxTotal)!;
    assert.deepEqual([total[H.indexOf('Amount (₹)')], total[H.indexOf('On the slide (₹ Lakh)')]], [KNOWN.family.total, 10.21]);
    assert.match(r.screen.byId.get('plan-tax-headline') ?? '', /^Estimated tax on the sales, on units, oldest first: ₹10\.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate\. Exit load: not assessed\.$/);
    // the back calculation is in the sheet and on the screen: the units sold and the purchases they come from
    assert.ok(r.sheet.some((x) => x[0] === PLAN_TAX_TABLES.sales && x[H.indexOf('Line')] === 'Purchase taken' && x[H.indexOf('Units')] === 200000));
    assert.match(r.screen.byId.get('plan-tax-sale-s0') ?? '', new RegExp(`${formatIndian(240000, 3).replace(/\./, () => '\\.')} .*${formatIndian(12000000, 2).replace(/\./, () => '\\.')}`));
  });
  test('a file follows its inputs: a workbook or a deck made before a surcharge rate was entered is not saved after it', () => {
    const { store } = planned();
    const clicked = store.get();
    const book = workbookSourceCheck(clicked), deck = deckSourceCheck(deckSourceOf(clicked, { kind: 'full' })!);
    assert.deepEqual([book(store.get()), deck(deckSourceOf(store.get(), { kind: 'full' }))], [true, true], 'nothing changed: both are saved');
    const one = clicked.review!.clients.find((c) => c.label === ONE)!;
    store.dispatch({ type: 'tax-choice', choice: withSurcharge(store.get().tax, clientKeyOf(one.id), 15) });
    assert.deepEqual([book(store.get()), deck(deckSourceOf(store.get(), { kind: 'full' }))], [false, false], 'the rate moves the plan\'s tax: neither is saved');
    // the entry cleared: the plan's tax is as it was, and so are the files
    store.dispatch({ type: 'tax-choice', choice: withSurcharge(store.get().tax, clientKeyOf(one.id), null) });
    assert.deepEqual([book(store.get()), deck(deckSourceOf(store.get(), { kind: 'full' }))], [true, true]);
  });
  test('a surcharge rate entered for one investor moves all three together (D469)', async () => {
    const { store, w } = planned();
    const before = await readers(store, w);
    const one = store.get().review!.clients.find((c) => c.label === ONE)!;
    store.dispatch({ type: 'tax-choice', choice: withSurcharge(store.get().tax, clientKeyOf(one.id), 15) });
    const after = await readers(store, w);
    agree(after);
    // One: 7,84,375 x 1.15 x 1.04 = 9,38,112.50; Two as before; the family 10,62,262.50
    assert.deepEqual(after.vm.rows.map((x) => [x.label, x.taxTotal]), [[ONE, 938112.5], [TWO, KNOWN.two.total]]);
    assert.equal(after.vm.all.taxTotal, 938112.5 + KNOWN.two.total);
    assert.notDeepEqual(after.slideCells, before.slideCells);
    assert.equal(after.slideCells.at(-1)!.at(-1), '10.62');
    assert.match(after.screen.byId.get('plan-tax-row-c0') ?? '', /\(used: 15%\)$/);
    assert.match(before.screen.byId.get('plan-tax-row-c0') ?? '', /\(by the plan's gains: 10%\)$/);
  });
  test('D487, a plan with a share, an exchange-traded fund and a holding with a large unit: the three agree in figures and in words', async () => {
    const { store, w } = planned(STEP_BOOK, STEP_SALES);
    const r = await readers(store, w);
    agree(r);
    // by hand (tests/helpers/plan-tax-book.ts): redeemed 25,00,000; long term 10,45,000; short term 1,00,000; tax 1,35,000; with cess 1,40,400
    assert.deepEqual(r.slideCells.slice(1), [[DUNE, '25.00', '10.45', '1.00', '-', '1.25', '-', '1.35', '0.05', '1.40']]);
    // how it is worked: the whole unit, and the large unit under its own reason, the same sentence in all three
    const how = r.vm.paragraphs.find((p) => p.id === 'how')!, said = `${how.lead} ${how.text}`;
    assert.ok(how.text.includes(`to the nearest 0.001 unit, or whole unit for what trades on an exchange, taken from the oldest units first, as if the whole plan were carried out on that day. 1 holding sold is worked on value: 0.001 unit is worth more than ₹100 (${STEP.big} (₹15.00 L)). Rates: `), how.text);
    assert.ok(r.slideText.split('\n').includes(slideProse(said)), 'the slide');
    assert.ok(r.sheet.some((x) => x[0] === PLAN_TAX_TABLES.note && x[1] === said), 'the sheet');
    assert.equal(r.screen.byId.get('plan-tax-p-how'), said, 'the screen');
    // the sale's own line, in the sheet and on the screen: 10 whole shares; the large unit with its reason and no units
    const line = (fund: string) => r.sheet.find((x) => x[0] === PLAN_TAX_TABLES.sales && x[H.indexOf('Fund')] === fund && x[H.indexOf('Line')] === 'Sale')!;
    const of = (row: ReturnType<typeof line>): unknown[] => (['Units', 'Value a unit (₹)', 'Value (₹)', 'Note'] as const).map((head) => row[H.indexOf(head)]);
    assert.deepEqual(of(line(STEP.share)), [10, 6250, 62500, PLAN_TAX_DETAIL.onUnits]);
    assert.deepEqual(of(line(STEP.big)), [null, null, 1500000, 'Worked on value: 0.001 unit is worth more than ₹100']);
    assert.ok((r.screen.byId.get('plan-tax-sale-s2') ?? '').includes('Worked on value: 0.001 unit is worth more than ₹100'), r.screen.byId.get('plan-tax-sale-s2'));
  });
});
