// covers: E-25 E-29 E-57 E-80 U-23 OD-18 CR-0072
// CR-0072: a client's holdings and the contributors and laggards beside them, on one basis. One made-up book through the Node wiring:
// a fund whose yearly return is above zero while its unrealised gain is below zero (units sold earlier), read on the screen, on the
// slide and in the workbook. Every client, folio, amount, date and return is invented; the scheme names are public.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { Review } from '../../app/src/model/review.ts';
import { ABSOLUTE_NOTE_DECK, buildHoldingsVM, UNITS_SOLD, XIRR_CAPTION, XIRR_CAPTION_DECK } from '../../app/src/views/holdings.ts';
import { renderC21 } from '../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { footnoteFits } from '../../app/src/exports/pptx/client-table.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../app/src/exports/xlsx/overview-workbook.ts';
import { buildOverviewVM } from '../../app/src/views/overview.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { assertLint, deckOf } from '../exports/pptx/sheet-deck.ts';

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
