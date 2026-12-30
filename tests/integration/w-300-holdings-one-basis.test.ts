// covers: E-25 E-29 E-57 E-80 U-23 OD-18 CR-0072
// CR-0072: a client's holdings and the contributors and laggards beside them, on one basis. One made-up book through the Node wiring:
// a fund whose yearly return is above zero while its unrealised gain is below zero (units sold earlier), read on the screen, on the
// slide and in the workbook. Every client, folio, amount, date and return is invented; the scheme names are public.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { Review } from '../../app/src/model/review.ts';
import { ABSOLUTE_NOTE_DECK, buildHoldingsVM, UNITS_SOLD, XIRR_CAPTION, XIRR_CAPTION_DECK, type HoldingsVM } from '../../app/src/views/holdings.ts';
import { FUND_ROWS_KEPT, renderC21, rowsBeforeSameFund } from '../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { footnoteFits } from '../../app/src/exports/pptx/client-table.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../app/src/exports/xlsx/overview-workbook.ts';
import { buildOverviewVM } from '../../app/src/views/overview.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { assertContentArea, assertLint, deckOf, lib } from '../exports/pptx/sheet-deck.ts';

const LAKH = 100_000;
const CLIENT = 'Sample Member One';
let folio = 0;
/** One holding: invested and market value in Lakh, XIRR and benchmark XIRR in percent. */
const row = (name: string, invested: number, mv: number, xirr: number, bmxirr: number, over: Partial<BookRow> = {}): BookRow => ({
  client: CLIENT, name, cat: 'Flexi Cap Fund', asset: 'Equity', folio: `HB-${++folio}`, amc: '', product: 'Mutual Funds', dist: 'Centricity',
  units: 1000 + folio * 37, invested: invested * LAKH, mv: mv * LAKH, xirr, bmxirr, days: 900, purchase: [2024, 3, 13], ...over,
});
const reviewOfBook = (id: string, book: BookRow[]): Review => reviewOf(nodeWiring(), { id, bytes: bookBytes(loadSheetJS(), book) }).review;
const footOf = (s: { shapes: Array<{ name: string; text: string }> }): string => s.shapes.find((o) => o.name === 'chrome footnote')!.text.replace(/\s+/g, ' ');
const plain = (s: string): string => s.replace(/\u00a0/g, () => ' ');

/** The Bandhan fund: Rs 44 Lakh invested in the units still held, worth 40, beside a yearly return of 11.80% over all its units. */
const SOLD = 'Bandhan Flexi Cap Fund-Reg(G)';
const sold = reviewOfBook('sold', [row(SOLD, 44, 40, 11.8, 14.6), row('Axis Flexi Cap Fund-Reg(G)', 38, 50, 12.6, 12.1)]);

describe('CR-0072 (1): the gain of the units still held, under its own name, and what the return beside it counts', () => {
  const screen = buildHoldingsVM(sold);
  const deck = buildHoldingsVM(sold, { deck: true });

  test('the heading on the screen, on the slide and in the workbook; the row it is about', async () => {
    assert.equal(screen.columns.find((c) => c.id === 'gain')!.label, 'Unrealised Gain/Loss (L)');
    const line = screen.clients[0]!.rows.find((r) => r.name === SOLD)!;
    assert.deepEqual([line.cells.gain.text, line.cells.xirr.text], ['-4.00', '11.80%'], '40 less 44 Lakh; the file\'s own return');
    const { inv } = await deckOf((p) => renderC21(p, deck, { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Sep 2026' }));
    const head = inv.slides[0]!.tables[0]!.rows[0]!.cells.map((c) => plain(c.text));
    assert.ok(head.includes('Unrealised Gain/Loss (₹ L)') && !head.some((h) => /Total Gain/.test(h)), head.join(' | '));
    const t = sheetTable(sheetByName(readXlsx(buildOverviewWorkbook({ ...workbookInputFrom(sold, buildOverviewVM(sold)), clientHoldings: screen })), CLIENT));
    assert.ok(t[0]!.includes('Unrealised Gain/Loss (L)') && t[0]!.includes('Unrealised Gain/Loss Status') && !t[0]!.some((h) => /Total Gain/.test(String(h))), JSON.stringify(t[0]));
    assert.deepEqual(t.find((r) => r[0] === 'Note')!.slice(0, 2), ['Note', `${XIRR_CAPTION.base} ${UNITS_SOLD}`], 'the sheet\'s first note is the screen\'s caption');
  });

  test('the caption says it once on the screen, and the foot of the slide has it in its two lines', async () => {
    assert.equal(screen.clients[0]!.caption, `${XIRR_CAPTION.base} ${UNITS_SOLD}`);
    const { inv } = await deckOf((p) => renderC21(p, deck, { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Sep 2026' }));
    assert.equal(footOf(inv.slides[0]!), `Portfolio as on 30 Sep 2026. ${XIRR_CAPTION_DECK.none} ${UNITS_SOLD} NA: not available.`);
    assertLint(inv.slides[0]!);
  });

  /** The same book with its returns computed from the purchase rows (CR-0056), as a file of merged folios gives them. */
  const computed = (kinds: ReadonlyArray<'annual' | 'absolute' | null>): Review => ({
    ...sold, rowsOn: 20726, rowsOnImplied: true,
    holdings: sold.holdings.map((h, i): Holding => (kinds[i] ? { ...h, fromRows: { xirr: h.xirr, bmXirr: h.bmXirr, kind: kinds[i]! } } : h)),
  } as Review);

  test('a return computed from the purchase rows is of the units still held: alone in a table it needs no such word', () => {
    assert.equal(buildHoldingsVM(computed(['annual', 'annual'])).clients[0]!.caption, XIRR_CAPTION.base);
    assert.equal(buildHoldingsVM(computed(['annual', null])).clients[0]!.caption, `${XIRR_CAPTION.base} ${UNITS_SOLD}`);
    const none = { ...sold, holdings: sold.holdings.map((h) => ({ ...h, xirr: { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'invented' } })) } as unknown as Review;
    assert.equal(buildHoldingsVM(none).clients[0]!.caption, XIRR_CAPTION.base, 'no return is printed');
  });

  test('both marks, a date the file implies and the clause: the slide\'s two lines hold them all', async () => {
    const review = computed(['annual', 'absolute']);
    const three = { ...review, holdings: [...review.holdings, { ...sold.holdings[0]!, id: 'third' as Holding['id'], instrumentName: 'Axis Focused Fund-Reg(G)' }] } as Review;
    const vm = buildHoldingsVM(three, { deck: true });
    const { inv } = await deckOf((p) => renderC21(p, vm, { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Sep 2026' }));
    const f = footOf(inv.slides[0]!);
    for (const s of ['c: XIRR (annualised) computed from the portfolio file\'s purchase rows, to 30 Sep 2026, the valuation date implied by the portfolio file.', ABSOLUTE_NOTE_DECK, XIRR_CAPTION_DECK.none, UNITS_SOLD]) assert.ok(f.includes(s), `${s} not in: ${f}`);
    assert.ok(footnoteFits(f, cambria));
    // on the screen and in the workbook, where there is room, each mark keeps its whole note
    assert.ok(buildHoldingsVM(three).clients[0]!.notes.some((x) => x.startsWith('a: absolute return (held under one year), and its benchmark the same way, computed from the base file\'s purchase rows, to 30 Sep 2026')));
    // with the mark `a` alone, the slide's note names the rows and the date itself
    const alone = buildHoldingsVM(computed(['absolute', 'absolute']), { deck: true }).clients[0]!.notes;
    assert.ok(alone.some((x) => x.startsWith('a: ') && x.includes('computed from the portfolio file\'s purchase rows, to 30 Sep 2026')), alone.join(' | '));
  });
});

describe('CR-0072 (2): one fund\'s folios stand together', () => {
  const BETA = { dist: 'Sample Distributor Beta' };
  /** One fund in two folios of one distributor whose rows state different returns, one at two distributors, one in two plans. */
  const book = reviewOfBook('folios', [
    row('Axis Large Cap Fund-Reg(G)', 60, 90, 14.2, 16.9), row('Bandhan Flexi Cap Fund-Reg(G)', 44, 40, 11.8, 14.6), row('Axis Flexi Cap Fund-Reg(G)', 38, 50, 12.6, 12.1),
    row('Mirae Asset Large Cap Fund-Reg(G)', 26, 35, 12.9, 12.2), row('Axis Value Fund-Reg(G)', 24, 30, 10.5, 11), row('Bandhan Flexi Cap Fund-Reg(G)', 18, 25, 9.1, 13.2),
    row('Axis Flexi Cap Fund-Reg(G)', 10, 12, 8.4, 12.1, BETA), row('Axis Value Fund-Dir(G)', 5, 6, 11.3, 11),
    row('HSBC Corporate Bond Fund-Reg(G)', 24, 28, 7.1, 6.9, { cat: 'Corporate Bond Fund', asset: 'Debt' }),
  ]);

  test('the funds by their whole value, a fund\'s holdings next to each other by value: on the screen, on the slide and in the workbook', async () => {
    const want = [ // in Crore: 0.90; 0.65 in two folios; 0.62 at two distributors; 0.36 in two plans; 0.35
      ['Axis Large Cap Fund-Reg(G)', '0.90'], ['Bandhan Flexi Cap Fund-Reg(G)', '0.40'], ['Bandhan Flexi Cap Fund-Reg(G)', '0.25'], ['Axis Flexi Cap Fund-Reg(G)', '0.50'], ['Axis Flexi Cap Fund-Reg(G)', '0.12'],
      ['Axis Value Fund-Reg(G)', '0.30'], ['Axis Value Fund-Dir(G)', '0.06'], ['Mirae Asset Large Cap Fund-Reg(G)', '0.35'], ['HSBC Corporate Bond Fund-Reg(G)', '0.28'],
    ];
    const screen = buildHoldingsVM(book);
    assert.deepEqual(screen.clients[0]!.rows.filter((r) => r.level === 'item').map((r) => [r.name, r.cells.cmv.text]), want);
    const { inv } = await deckOf((p) => renderC21(p, buildHoldingsVM(book, { deck: true }), { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Sep 2026' }));
    const names = new Set(want.map((w) => w[0]!));
    assert.deepEqual(inv.slides[0]!.tables[0]!.rows.filter((r) => names.has(r.cells[0]!.text)).map((r) => [r.cells[0]!.text, r.cells[4]!.text]), want);
    const t = sheetTable(sheetByName(readXlsx(buildOverviewWorkbook({ ...workbookInputFrom(book, buildOverviewVM(book)), clientHoldings: screen })), CLIENT));
    assert.deepEqual(t.filter((r) => r[0] === 'Holding').map((r) => r[1]), want.map((w) => w[0]));
    // the order alone: the same rows as by value alone, and the same totals
    const cr = (v: { kind: string; v?: number }): number => (v.kind === 'value' ? v.v! : 0);
    const items = screen.clients[0]!.sheet.rows.filter((r) => r.level === 'item');
    assert.equal(items.reduce((s, r) => s + cr(r.cmv), 0).toFixed(6), cr(screen.clients[0]!.sheet.cmv).toFixed(6));
  });

  /** A table of `n` funds worth n, n - 1, ... 1 hundredths of a Crore, fund k in `folios(k)` holdings at two distributors, as the slide gets it. */
  const tableOf = (n: number, folios: (k: number) => number): HoldingsVM => {
    const one = book.holdings.find((h) => h.instrumentName.startsWith('Mirae'))!;
    const at = (v: number): Holding['cmv'] => ({ ...one.cmv, v } as Holding['cmv']);
    const holdings = Array.from({ length: n }, (_x, k) => Array.from({ length: folios(k) }, (_y, i): Holding => ({
      ...one, id: `f${k}-${i}` as Holding['id'], instrumentName: `Synthetic Fund ${String(k + 1).padStart(2, '0')}`, distributorLabel: i % 2 ? 'Beta' : 'Alpha',
      cmv: at((n - k) / 100 * (folios(k) - i) / (folios(k) * (folios(k) + 1) / 2)),
    }))).flat();
    return buildHoldingsVM({ ...book, holdings } as Review, { deck: true });
  };
  const opts = { logo: null, measure: cambria, previewMarker: null };
  const parted = (slides: Array<{ tables: Array<{ rows: Array<{ cells: Array<{ text: string }> }> }> }>): string[] => {
    const at = new Map<string, Set<number>>();
    slides.forEach((s, i) => s.tables[0]!.rows.forEach((r) => { const t = r.cells[0]!.text; if (t.startsWith('Synthetic')) at.set(t, (at.get(t) ?? new Set()).add(i)); }));
    return [...at].filter(([, p]) => p.size > 1).map(([t]) => t);
  };

  test('a page\'s end never parts a fund\'s folios: the page before ends a row earlier', async () => {
    // 2 group rows and 36 funds, each of the 18th and of no other in two folios: 39 rows and the Grand Total. By the page's room alone
    // page 1 takes 20 rows, the 18th fund's first folio the last of them (c21-holdings.test.ts, the same count)
    const vm = tableOf(36, (k) => (k === 17 ? 2 : 1));
    const free = { ...vm, clients: vm.clients.map((c) => ({ ...c, rows: c.rows.map(({ fund: _f, ...r }) => r) })) } as HoldingsVM;
    const before = (await deckOf((p) => renderC21(p, free, opts))).inv.slides, after = (await deckOf((p) => renderC21(p, vm, opts))).inv.slides;
    assert.deepEqual(parted(before), ['Synthetic Fund 18']);
    assert.deepEqual([parted(after), after.length], [[], before.length]);
    assert.equal(after[1]!.tables[0]!.rows[1]!.cells[0]!.text, 'Synthetic Fund 18');
    for (const s of after) assertContentArea(s);
  });

  test('it costs no slide, whatever the length; a longer fund runs on', () => {
    const pages = (vm: HoldingsVM): number => renderC21(new lib.PptxGenJS(), vm, opts).pages;
    for (let n = 14; n <= 44; n += 3) {
      const vm = tableOf(n, (k) => 1 + (k % 3));
      assert.equal(pages(vm), pages({ ...vm, clients: vm.clients.map((c) => ({ ...c, rows: c.rows.map(({ fund: _f, ...r }) => r) })) } as HoldingsVM), `${n} funds`);
    }
    const rows = (k: number) => tableOf(1, () => k).clients[0]!.rows;
    assert.deepEqual([rowsBeforeSameFund(rows(1)).size, rowsBeforeSameFund(rows(2)).size, rowsBeforeSameFund(rows(FUND_ROWS_KEPT)).size, rowsBeforeSameFund(rows(FUND_ROWS_KEPT + 1)).size], [0, 1, FUND_ROWS_KEPT - 1, 0]);
    assert.ok(pages(tableOf(3, () => 30)) <= 5, 'ninety rows of three funds fill their pages');
  });
});
