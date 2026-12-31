// covers: E-25 E-29 E-57 E-80 U-23 OD-18 CR-0072
// CR-0072: a client's holdings and the contributors and laggards beside them, on one basis. One made-up book through the Node wiring:
// a fund whose yearly return is above zero while its unrealised gain is below zero (units sold earlier), read on the screen, on the
// slide and in the workbook; and the two lists, one line for a fund across its folios, worked out by hand. Every client, folio, amount,
// date and return is invented; the scheme names are public.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { BookRow } from '../fixtures/make-books.ts';
import type { Holding } from '../../app/src/model/holding.ts';
import type { Review } from '../../app/src/model/review.ts';
import { absoluteNoteDeck, buildHoldingsVM, UNITS_SOLD, xirrCaption, type HoldingsVM } from '../../app/src/views/holdings.ts';
import { withMark } from '../../app/src/views/note-mark.ts';
import { BOTH_LISTS, buildBaseContributionsVM, LAGGARDS_NOTE, NO_CONTRIBUTOR_TEXT, WEIGHTED_FOLIOS } from '../../app/src/views/returns.ts';
import type { ReturnsScopeVM } from '../../app/src/views/returns-vm.ts';
import { FUND_ROWS_KEPT, renderC21, rowsBeforeSameFund } from '../../app/src/exports/pptx/components/C-21-holdings-sheet.ts';
import { C24_BASIS, C24_FOLIOS, C24_NAMES, C24_ONE_ROW, renderC24 } from '../../app/src/exports/pptx/components/C-24-fund-irr.ts';
import { cambria } from '../../app/src/exports/pptx/measure.ts';
import { footnoteFits } from '../../app/src/exports/pptx/client-table.ts';
import { buildOverviewWorkbook, workbookInputFrom } from '../../app/src/exports/xlsx/overview-workbook.ts';
import { buildOverviewVM } from '../../app/src/views/overview.ts';
import { bookBytes } from '../fixtures/make-books.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { readXlsx, sheetByName, sheetTable } from '../helpers/xlsx-read.ts';
import { assertContentArea, assertLint, deckOf, lib } from '../exports/pptx/sheet-deck.ts';
import { tableHeight } from '../acceptance/deck-acceptance-checks.ts';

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
    assert.deepEqual(t.find((r) => r[0] === 'Note')!.slice(0, 2), ['Note', `${xirrCaption('base')} ${UNITS_SOLD}`], 'the sheet\'s first note is the screen\'s caption');
  });

  test('the caption says it once on the screen, and the foot of the slide has it in its two lines', async () => {
    assert.equal(screen.clients[0]!.caption, `${xirrCaption('base')} ${UNITS_SOLD}`);
    const { inv } = await deckOf((p) => renderC21(p, deck, { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Sep 2026' }));
    assert.equal(footOf(inv.slides[0]!), `Portfolio as on 30 Sep 2026. ${xirrCaption('base', true)} ${UNITS_SOLD} * Total rows: XIRR and benchmark XIRR are averages of the portfolio file's figures, weighted by market value.`);
    assertLint(inv.slides[0]!);
  });

  /** The same book with its returns computed from the purchase rows (CR-0056), as a file of merged folios gives them. */
  const computed = (kinds: ReadonlyArray<'annual' | 'absolute' | null>): Review => ({
    ...sold, rowsOn: 20726, rowsOnImplied: true,
    holdings: sold.holdings.map((h, i): Holding => (kinds[i] ? { ...h, fromRows: { xirr: h.xirr, bmXirr: h.bmXirr, kind: kinds[i]! } } : h)),
  } as Review);

  test('a return computed from the purchase rows is of the units still held: alone in a table it needs no such word', () => {
    assert.equal(buildHoldingsVM(computed(['annual', 'annual'])).clients[0]!.caption, xirrCaption('base'));
    assert.equal(buildHoldingsVM(computed(['annual', null])).clients[0]!.caption, `${xirrCaption('base')} ${UNITS_SOLD}`);
    const none = { ...sold, holdings: sold.holdings.map((h) => ({ ...h, xirr: { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'invented' } })) } as unknown as Review;
    assert.equal(buildHoldingsVM(none).clients[0]!.caption, xirrCaption('base'), 'no return is printed');
  });

  test('both marks, a date the file implies and the clause: the slide\'s two lines hold them all', async () => {
    const review = computed(['annual', 'absolute']);
    const three = { ...review, holdings: [...review.holdings, { ...sold.holdings[0]!, id: 'third' as Holding['id'], instrumentName: 'Axis Focused Fund-Reg(G)' }] } as Review;
    const vm = buildHoldingsVM(three, { deck: true });
    const { inv } = await deckOf((p) => renderC21(p, vm, { logo: null, measure: cambria, previewMarker: null, asOnText: '30 Sep 2026' }));
    const f = footOf(inv.slides[0]!);
    // CR-0086: each note names its rows; the date the file implies is the as-on date, so it stands without that word
    for (const s of ["* XIRR (annualised) computed from the portfolio file's rows, to 30 Sep 2026: Bandhan Flexi Cap Fund-Reg(G).", absoluteNoteDeck('Axis Flexi Cap Fund-Reg(G)'), "each holding's from the portfolio file.", "* Beside a total row's figure: its holdings' average, weighted by market value.", UNITS_SOLD]) assert.ok(f.includes(s), `${s} not in: ${f}`);
    assert.ok(footnoteFits(f, cambria));
    // on the screen and in the workbook, where there is room, each mark keeps its whole note
    assert.ok(buildHoldingsVM(three).clients[0]!.notes.some((x) => x.startsWith('* Absolute return (held under one year), and its benchmark the same way, computed from the base file\'s purchase rows, to 30 Sep 2026')));
    // with the absolute return alone, the slide's note names the rows and the date itself
    const alone = buildHoldingsVM(computed(['absolute', 'absolute']), { deck: true }).clients[0]!.notes;
    assert.ok(alone.some((x) => x.startsWith('* ') && x.includes('computed from the portfolio file\'s purchase rows, to 30 Sep 2026')), alone.join(' | '));
  });
});

const BETA = { dist: 'Sample Distributor Beta' };
/** One fund in two folios of one distributor whose rows state different returns, one at two distributors, one in two plans. */
const book = reviewOfBook('folios', [
  row('Axis Large Cap Fund-Reg(G)', 60, 90, 14.2, 16.9), row('Bandhan Flexi Cap Fund-Reg(G)', 44, 40, 11.8, 14.6), row('Axis Flexi Cap Fund-Reg(G)', 38, 50, 12.6, 12.1),
  row('Mirae Asset Large Cap Fund-Reg(G)', 26, 35, 12.9, 12.2), row('Axis Value Fund-Reg(G)', 24, 30, 10.5, 11), row('Bandhan Flexi Cap Fund-Reg(G)', 18, 25, 9.1, 13.2),
  row('Axis Flexi Cap Fund-Reg(G)', 10, 12, 8.4, 12.1, BETA), row('Axis Value Fund-Dir(G)', 5, 6, 11.3, 11),
  row('HSBC Corporate Bond Fund-Reg(G)', 24, 28, 7.1, 6.9, { cat: 'Corporate Bond Fund', asset: 'Debt' }),
]);

describe('CR-0072 (2): one fund\'s folios stand together', () => {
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

  test('one fund by its scheme, however a holdings report writes it; a service and an AIF of one name stay two; a share bought in two ways is one', () => {
    const mid = { cat: 'Mid Cap Fund' }, hyb = { cat: 'Conservative Hybrid Fund', asset: 'Debt' }, share = { cat: '', product: 'Direct Equity' };
    const report = reviewOfBook('report', [
      row('HDFC Mid Cap Fund - Direct Plan - Growth', 20, 26, 11.5, 13, { ...BETA, ...mid }), row('HDFC Mid Cap Fund - Growth', 60, 90, 14.2, 13.1, { ...mid, product: 'MF' }),
      row('SBI Conservative Hybrid Fund - Regular Plan - Growth', 30, 36, 8.1, 8.6, hyb), row('SBI Conservative Hybrid Fund - Regular Plan - Monthly IDCW Payout', 20, 21, 7.4, 8.8, { ...BETA, ...hyb }),
      row('Motilal Oswal-Founders', 50, 58, 9.4, 12, { cat: '', product: 'PMS' }), row('Motilal Oswal Founders Fund', 40, 47, 10.2, 11, { cat: '', product: 'AIF' }),
      row('Kotak Emerging Equity Fund - Growth', 25, 33, 13.3, 13.9, mid), row('Kotak Mid Cap Fund - Regular Plan - Growth', 12, 15, 12.2, 13.9, { ...BETA, ...mid }), // its former name
      row('Sample Industries Ltd.', 10, 12, 9, 10, share), row('Sample Industries Ltd.', 9, 11, 8.5, 10, { ...BETA, ...share, product: 'Shares' }),
    ]);
    const lines = buildBaseContributionsVM(report, null as never).scopes.find((s) => s.kind === 'family')!.lines;
    assert.deepEqual(lines.map((l) => [l.label, l.allocation.display.text]).sort(), [ // of 349 Lakh
      ['HDFC Mid Cap', '33.24%'], ['Kotak Mid Cap', '13.75%'], ['Motilal Oswal Founders Fund', '13.47%'], ['Motilal Oswal-Founders', '16.62%'], ['SBI Conservative Hybrid', '16.33%'], ['Sample Industries Ltd.', '6.59%'],
    ]);
    const items = buildHoldingsVM(report).clients[0]!.rows.filter((r) => r.level === 'item'); // Portfolio Holdings reads the funds the same way
    assert.deepEqual([items.length, new Set(items.map((r) => r.fund!)).size], [10, 6]);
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

describe('CR-0072 (3): contributors and laggards, one line for a fund across its folios, every laggard on one basis', () => {
  const family = (review: Review, performance: unknown = null): ReturnsScopeVM => buildBaseContributionsVM(review, performance as never).scopes.find((s) => s.kind === 'family')!;
  const rows = (s: ReturnsScopeVM, id: 'contributors' | 'laggards'): string[][] => s.lists.find((l) => l.id === id)!.rows
    .map((r) => [r.label, r.allocation.display.text, withMark(r.xirr.display.text, r.xirr.display.marker), (id === 'laggards' ? r.against! : r.contribution).display.text]);
  const slide = async (s: ReturnsScopeVM) => {
    const { inv, result } = await deckOf((p) => renderC24(p, s, { logo: null, measure: cambria, previewMarker: null, sourceSentence: true, asOnText: '30 Sep 2026' }));
    assert.equal(result.pages, 1);
    assertContentArea(inv.slides[0]!); assertLint(inv.slides[0]!);
    // as the file prints it: the reason under a name in regular, and no row taller than planned, or the table runs into the foot
    for (const t of inv.slides[0]!.tables) {
      assert.ok(tableHeight(t) <= t.rows.reduce((h, r) => h + r.h, 0) + 0.05, `${t.name}: ${tableHeight(t)} pt as drawn`);
      for (const r of t.rows.filter((x) => x.cells[0]!.text.includes('\n'))) assert.deepEqual(r.cells[0]!.runs.map((x) => x.bold), [true, false], r.cells[0]!.text);
    }
    return { foot: footOf(inv.slides[0]!), of: (id: 'contributors' | 'laggards'): string[][] => inv.slides[0]!.tables.find((t) => t.name === C24_NAMES.table(id))!.rows.map((r) => r.cells.map((c) => plain(c.text))) };
  };
  const by = (s: ReturnsScopeVM): string => s.notes.find((n) => n.id === LAGGARDS_NOTE)!.text;

  test('folios whose returns no one return can be worked out from: their XIRRs are printed, and their gaps count by market value', async () => {
    const s = family(book);
    // of 316 Lakh. Bandhan: (40 x 11.80 + 25 x 9.10) / 316 = 2.21; its gaps -2.80 and -4.10: (40 x -2.80 + 25 x -4.10) / 65 = -3.30
    assert.deepEqual(rows(s, 'contributors'), [
      ['Axis Large Cap Fund-Reg(G)', '28.48%', '14.20%', '4.04 pp'], ['Axis Flexi Cap Fund-Reg(G)', '19.62%', '12.60% / 8.40%', '2.31 pp'], ['Bandhan Flexi Cap Fund-Reg(G)', '20.57%', '11.80% / 9.10%', '2.21 pp'],
      ['Mirae Asset Large Cap Fund-Reg(G)', '11.08%', '12.90%', '1.43 pp'], ['Axis Value', '11.39%', '10.50% / 11.30%', '1.21 pp'],
    ]);
    assert.deepEqual(rows(s, 'laggards'), [
      ['Bandhan Flexi Cap Fund-Reg(G)', '20.57%', '11.80% / 9.10%', '-3.30 pp'], ['Axis Large Cap Fund-Reg(G)', '28.48%', '14.20%', '-2.70 pp'],
      ['Axis Value', '11.39%', '10.50% / 11.30%', '-0.37 pp'], ['Axis Flexi Cap Fund-Reg(G)', '19.62%', '12.60% / 8.40%', '-0.31 pp'],
    ]);
    assert.equal(by(s), `Laggards: ranked by XIRR less benchmark XIRR, both since purchase, furthest behind first; ${WEIGHTED_FOLIOS}.`);
    // all four are contributors too: each says why, on the screen's row and under its name on the slide
    assert.deepEqual(s.lists.find((l) => l.id === 'laggards')!.rows.map((r) => r.reason), Array(4).fill(BOTH_LISTS.xirr));
    assert.ok(s.lists.find((l) => l.id === 'contributors')!.rows.every((r) => r.reason === undefined));
    const d = await slide(s);
    assert.deepEqual(d.of('laggards').slice(2).map((r) => r[0]), ['Bandhan Flexi Cap Fund-Reg(G)', 'Axis Large Cap Fund-Reg(G)', 'Axis Value', 'Axis Flexi Cap Fund-Reg(G)'].map((n) => `${n}\n${BOTH_LISTS.xirr}`));
    assert.ok(d.foot.includes(C24_BASIS.xirr) && d.foot.includes(C24_FOLIOS) && !d.foot.includes(C24_ONE_ROW), d.foot);
  });

  /** Every row bought on 30 Sep 2024 and valued two years of 365 days later, so (1 + r)^2 is market value over invested value. The Axis folios stand at
   * two distributors, so they are two holdings; at one (`dist`), one holding of two rows of the file. */
  const fits = (axis: ReadonlyArray<[number, number, number, number]>, dist?: string): Review => reviewOfBook('fits', [
    ...axis.map(([invested, mv, x, b], i) => row('Axis Flexi Cap Fund-Reg(G)', invested, mv, x, b, { purchase: [2024, 9, 30], days: 730, dist: dist ?? ['Alpha', 'Beta'][i]! })),
    row('Mirae Asset Large Cap Fund-Reg(G)', 50, 72, 20, 14, { purchase: [2024, 9, 30], days: 730 }),
    row('HSBC Corporate Bond Fund-Reg(G)', 60, 65.2, 4.24, 6, { purchase: [2024, 9, 30], days: 730, cat: 'Corporate Bond Fund', asset: 'Debt' }),
  ]);

  test('folios whose purchases give one return: the line contributes at the XIRR it prints, worked out by hand', async () => {
    // 40 grown to 48.40 (10% a year) and 10 to 14.40 (20%): 62.80 on 50, (1 + r)^2 = 1.256, r = 12.07%. Of 200 Lakh: 31.40% x 12.07% = 3.79, where the
    // average of the two rates, 12.29%, would give 3.86. The benchmark of both is 13%: 0.93 behind
    const axis: Array<[number, number, number, number]> = [[40, 48.4, 10, 13], [10, 14.4, 20, 13]];
    const s = family(fits(axis)), one = family(fits(axis, 'Alpha'));
    assert.deepEqual(rows(s, 'contributors'), [['Mirae Asset Large Cap Fund-Reg(G)', '36.00%', '20.00%', '7.20 pp'], ['Axis Flexi Cap Fund-Reg(G)', '31.40%', '12.07%*', '3.79 pp'], ['HSBC Corporate Bond Fund-Reg(G)', '32.60%', '4.24%', '1.38 pp']]);
    assert.equal(((Math.sqrt(62.8 / 50) - 1) * 100 * 0.314).toFixed(2), '3.79');
    assert.deepEqual(rows(s, 'laggards'), [['HSBC Corporate Bond Fund-Reg(G)', '32.60%', '4.24%', '-1.76 pp'], ['Axis Flexi Cap Fund-Reg(G)', '31.40%', '12.07%*', '-0.93 pp']]);
    assert.ok(!by(s).includes(WEIGHTED_FOLIOS));
    const d = await slide(s);
    assert.ok(d.foot.includes(C24_BASIS.xirr) && d.foot.includes(C24_ONE_ROW) && !d.foot.includes(C24_FOLIOS), d.foot);
    // folios the file's reader brought together already print the same, and Portfolio Holdings has them in one row too: nothing to say in the foot
    assert.deepEqual([rows(one, 'contributors'), rows(one, 'laggards')], [rows(s, 'contributors'), rows(s, 'laggards')]);
    assert.ok(!(await slide(one)).foot.includes(C24_ONE_ROW));
  });

  test('a long name is measured in the bold it prints in: no row takes a line the table did not plan', async () => {
    const words = 'Sample Large and Mid Cap Opportunities and Balanced Advantage Growth Fund';
    const plain3 = family(book), lines = plain3.lists.filter((l) => l.id !== 'drags').flatMap((l) => l.rows);
    assert.ok(lines.length >= 8);
    for (let letters = 44; letters <= 72; letters += 2) for (const why of [false, true]) {
      const s = structuredClone(plain3), name = `${words.slice(0, letters - 7).trimEnd()}-Reg(G)`;
      for (const l of s.lists) for (const r of l.rows) { r.label = name; if (!why) delete r.reason; }
      await slide(s); // holds every row to the height planned for it, and both tables to the slide's area
    }
  });

  test('a line that takes away is no contributor, however few the others are; with none that adds the list says so', () => {
    const s = family(fits([[40, 32.4, -10, 13], [10, 8.1, -10, 13]]));
    assert.deepEqual([rows(s, 'contributors').map((r) => r[0]), rows(s, 'laggards').map((r) => [r[0], r[3]])], [
      ['Mirae Asset Large Cap Fund-Reg(G)', 'HSBC Corporate Bond Fund-Reg(G)'], [['Axis Flexi Cap Fund-Reg(G)', '-23.00 pp'], ['HSBC Corporate Bond Fund-Reg(G)', '-1.76 pp']],
    ]);
    assert.equal(s.lists.find((l) => l.id === 'laggards')!.rows[0]!.reason, undefined, 'in one list only');
    const down = { ...sold, holdings: sold.holdings.map((h) => ({ ...h, xirr: { ...h.xirr, v: -2 } as Holding['xirr'] })) } as Review;
    assert.deepEqual([rows(family(down), 'contributors'), family(down).lists[0]!.emptyText], [[], NO_CONTRIBUTOR_TEXT]);
  });

  test('a file with no benchmark XIRR: every laggard by its 3Y return against its category benchmark, and the title, the head and the foot say so', async () => {
    const none = { kind: 'missing', status: 'NOT AVAILABLE IN SUPPLIED DATA', reason: 'invented' } as unknown as Holding['bmXirr'];
    const bare = { ...book, holdings: book.holdings.map((h) => ({ ...h, bmXirr: none })) } as Review;
    const ids = (n: string): string[] => bare.holdings.filter((h) => h.instrumentName.startsWith(n)).map((h) => h.id as string);
    const fund = (n: string, pct: number, tenor: '3Y' | '1Y' = '3Y') => ({ holdingIds: ids(n), excess: { pct, tenor, bench: 'invented' } });
    const s = family(bare, { regular: [{ groups: [{ funds: [fund('Bandhan Flexi', -1.4), fund('Axis Large', 0.8), fund('Axis Flexi', -2.6), fund('Mirae', -5, '1Y')] }] }] });
    assert.deepEqual(rows(s, 'laggards').map((r) => [r[0], r[3]]), [['Axis Flexi Cap Fund-Reg(G)', '-2.60 pp'], ['Bandhan Flexi Cap Fund-Reg(G)', '-1.40 pp']]);
    assert.equal(by(s), "Laggards: ranked by 3Y return less the category benchmark's (less than half of the value ranked has an XIRR and a benchmark XIRR), furthest behind first; 3 lines have no 3Y return against a benchmark.");
    const d = await slide(s);
    assert.deepEqual([d.of('laggards')[0]![0], d.of('laggards')[1]![4], d.of('laggards')[2]![0]], ['TOP 2 LAGGARDS (By 3Y Return Against Category Benchmark)', '3Y Return less Benchmark', `Axis Flexi Cap Fund-Reg(G)\n${BOTH_LISTS['3Y']}`]);
    assert.ok(d.foot.includes(C24_BASIS['3Y']) && d.foot.includes('Laggards: 3 lines with no such figure are not ranked.'), d.foot);
  });
});
