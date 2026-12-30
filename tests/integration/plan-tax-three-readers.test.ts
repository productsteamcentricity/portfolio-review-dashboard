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
import { KNOWN, ONE, PLAN_TAX_BOOK, TWO, sell } from '../helpers/plan-tax-book.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const BOOK: DeckBook = { id: 'small', title: 'the plan-tax book', holdings: PLAN_TAX_BOOK.book.length, members: 2, distributors: 1, book: PLAN_TAX_BOOK.book };
const H = PLAN_TAX_SHEET_HEADS;
const BLOCK = path.join(REPO, 'app', 'src', 'ui', 'components', 'plan-tax-block.tsx');

/** The store as an analyst leaves it: the book, its transactions file, the plan, the With Rebalancing mode. */
function planned(): { store: Store; w: NodeWiring } {
  const w = nodeWiring({ ...NODE_BUILD, channel: 'release' } as typeof NODE_BUILD);
  const store = storeOf(BOOK, w);
  store.dispatch({ type: 'irr-picked', fileName: 'plan-tax-transactions.xlsx', bytes: toWorkbook(loadSheetJS(), [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...PLAN_TAX_BOOK.flows] }]) });
  store.dispatch({ type: 'irr-accept' });
  sell()(store);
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
  await store.exportWorkbook();
  const sheet = sheetTable(sheetByName(readXlsx(w.last.xlsx!.bytes), PLAN_TAX_SHEET));
  const { PlanTaxBlock } = await loadTsx(BLOCK) as { PlanTaxBlock: unknown };
  const vm = screenVM(store);
  const screen = render(h(PlanTaxBlock as never, { vm, choice: store.get().tax, onChoice: () => undefined, open: true }));
  return { slideCells, sheet, screen, vm: vm as On, deckVM: deckInputsOf(store.get(), 'compute')!.scenario!.planTax as On };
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
    assert.match(r.screen.byId.get('plan-tax-headline') ?? '', /^Estimated tax on the sales, worked on the number of units sold, oldest first: ₹10\.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate\. Exit load: not assessed\.$/);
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
});
