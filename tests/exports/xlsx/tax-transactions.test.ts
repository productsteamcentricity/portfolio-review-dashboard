// covers: U-71 U-72 E-141 E-151 E-155 D-036
// CR-0069 (W-297): the sheet "Tax and Transactions" (app/src/exports/xlsx/sheets/tax-transactions.ts), made by the real store
// and the real wiring from synthetic files and read back from the workbook's own bytes: the worked case of
// tests/fixtures/make-cg-sales.ts cell by cell, by hand; the report's own list without a transactions file; the report in the
// Source Register, the Read Me and the Audit Log; no PAN-shaped text in any part of the workbook with `cg-statement` loaded
// (design §3); the tax-rule table's date; what a client's and an adviser's scope give; nothing of it without a report; and a
// workbook never saved for another year or report than the one it was made from.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore, workbookSourceCheck, type Store } from '../../../app/src/ui/store.ts';
import { BUCKET_HEADS, GAINS_HEADS, LEFT_OUT_ADVISER, SIDES_NOTE, TAX_TRANSACTIONS_SHEET, taxTransactionsSheet } from '../../../app/src/exports/xlsx/sheets/tax-transactions.ts';
import { REALISED_LABEL } from '../../../app/src/views/realised-vm.ts';
import { capitalGainsOf, taxTransactionsOf } from '../../../app/src/ui/cg-views.ts';
import { SALES_METHOD, SALES_ONLY } from '../../../app/src/views/sales-check-vm.ts';
import { ratesOf, withRates } from '../../../app/src/views/tax-vm.ts';
import { dayToExcelSerial, ymdToDay } from '../../../app/src/engine/dates.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../../helpers/catalogue-ack.ts';
import { readXlsx, sheetByName, sheetTable, numberFormatAt, type ReadWorkbook } from '../../helpers/xlsx-read.ts';
import { AS_ON, TAB_BOOK, tabFiles } from '../../helpers/tax-tab-book.ts';
import { statementBytes, toLotSpec, type KaLot } from '../../fixtures/make-cg-tax-lots.ts';
import { cgFixtures, CLIENT_A, CLIENT_B } from '../../fixtures/make-cg-statements.ts';
import { CLIENT_C, everyResultBook, SALE, taxYearBook, workedBook, type SalesBook } from '../../fixtures/make-cg-sales.ts';

const xlsx = loadSheetJS();
const reportOf = (lots: readonly KaLot[]): Uint8Array => statementBytes(lots.map(toLotSpec), xlsx);
type Given = { report?: Uint8Array | null; flows?: SalesBook['flows'] | null; scope?: (s: Store) => string; before?: (s: Store) => void };

/** The page's store with the tab book, its transactions file (null: none) and the report (null: none), accepted. */
function open(g: Given): { store: Store; bytes: () => Promise<Uint8Array> } {
  const w = nodeWiring();
  const store = createStore({ wiring: w, prefs: memoryPrefs().prefs, logos: [] });
  const f = tabFiles({ book: TAB_BOOK.book, flows: g.flows ?? [] });
  store.dispatch({ type: 'file-picked', fileName: 'tab-book.xlsx', bytes: f.base });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: AS_ON });
  if (g.flows) { store.dispatch({ type: 'irr-picked', fileName: 'tab-irr.xlsx', bytes: f.irr }); store.dispatch({ type: 'irr-accept' }); }
  if (g.report) { store.dispatch({ type: 'cg-picked', fileName: 'gains.xlsx', bytes: g.report }); store.dispatch({ type: 'cg-accept' }); assert.equal(store.get().cg.stage, 'review'); }
  if (g.scope) store.dispatch({ type: 'scope-picked', key: g.scope(store) });
  g.before?.(store);
  return { store, bytes: async () => { acknowledgeAllCatalogue(store); await store.exportWorkbook(); return w.last.xlsx!.bytes; } };
}
type Rows = Array<Array<unknown>>;
const table = (wb: ReadWorkbook, name = TAX_TRANSACTIONS_SHEET): Rows => sheetTable(sheetByName(wb, name));
const names = (wb: ReadWorkbook): string[] => wb.sheets.map((s) => s.name);
/** A row's cells up to its last filled one. */
const filled = (r: readonly unknown[]): unknown[] => { let n = r.length; while (n > 0 && (r[n - 1] === null || r[n - 1] === '')) n--; return r.slice(0, n); };
const near = (r: readonly unknown[]): unknown[] => filled(r).map((v) => (typeof v === 'number' ? Math.round(v * 100) / 100 : v));
const day = (y: number, m: number, d: number): number => dayToExcelSerial(ymdToDay(y, m, d)!);
const at = (rows: Rows, first: string): number => { const i = rows.findIndex((r) => r[0] === first); assert.ok(i >= 0, first); return i; };

const worked = readXlsx(await open({ report: reportOf(workedBook().lots), flows: workedBook().flows }).bytes());

describe('the worked case, cell by cell (by hand in the fixture)', () => {
  const rows = table(worked);
  test('one row a sale, the differences first: units, then rupees, then the percent of the larger amount', () => {
    assert.deepEqual(rows[0], ['Investor', 'Scheme', 'Sale Date', 'Result', 'Units, Report', 'Units, File', 'Units, Difference', 'Amount, Report (\u20b9)', 'Amount, File (\u20b9)', 'Amount, Difference (\u20b9)',
      'Amount, Difference (%)', 'Cost (\u20b9)', 'Gain (\u20b9)', 'Rows, Report', 'Rows, File', 'Note']);
    assert.deepEqual(rows.slice(1, 5).map(near), [
      [CLIENT_A, SALE.CONTRA, day(2026, 8, 3), 'Only in the report', 500, null, null, 30000, null, null, null, 45000, -15000, '5', null, 'The transactions file holds the scheme, but no sale of it on this date.'],
      [CLIENT_A, SALE.FOCUSED, day(2026, 9, 1), 'Only in the transactions file', null, 100, null, null, 3000, null, null, null, null, null, '9', 'The report holds no sale of this scheme by the investor.'],
      [CLIENT_A, SALE.MID, day(2026, 6, 10), 'Units differ by 100.000', 300, 200, 100, 36000, 24000, 12000, 33.33, 30000, 6000, '4', '6', 'The amount differs by \u20b912,000.00.'],
      [CLIENT_A, SALE.BLUE, day(2026, 5, 15), 'Agrees', 1200, 1200, 0, 312000, 312000, 0, 0, 125000, 187000, '2, 3', '4'],
    ]);
    assert.deepEqual([numberFormatAt(worked, TAX_TRANSACTIONS_SHEET, 'C2'), numberFormatAt(worked, TAX_TRANSACTIONS_SHEET, 'E2').endsWith('0.000'), numberFormatAt(worked, TAX_TRANSACTIONS_SHEET, 'H2').endsWith('0.00')], ['d mmm yyyy', true, true]);
  });
  test('the filter holds the sales and nothing under them', () => {
    assert.match(sheetByName(worked, TAX_TRANSACTIONS_SHEET).xml, /<autoFilter ref="A1:P5"\/>/);
    assert.deepEqual(filled(rows[5]!), []);
  });
  test('under them the answer of the check, and that purchases are not checked', () => {
    const i = at(rows, 'Check of the year\u2019s sales: Tax year 2026-27, to 30 Sep 2026');
    assert.equal(rows[i + 1]![0], '1 of 4 sales agrees; 1 differs in units, 1 is only in the report and 1 is only in the transactions file.');
    const first = rows.map((r) => r[0]);
    for (const t of [SALES_ONLY, SIDES_NOTE]) assert.ok(first.includes(t), t);
    // how the check is made: the screen's paragraph word for word, one sentence a row, so that no line runs far past the table
    const from = first.indexOf(SIDES_NOTE) + 1, until = first.indexOf(null, from);
    assert.deepEqual([first.slice(from, until).join(' '), until - from], [SALES_METHOD, 7]);
    assert.ok(first.slice(from, until).every((t) => /^[A-Z].*\.$/.test(String(t)) && String(t).length < 280));
  });
  test('the year of the investor: gains and losses, the exemption, the tax at the rates typed', () => {
    const i = at(rows, 'Gains already realised in the year, in rupees: Tax year 2026-27, to 30 Sep 2026');
    assert.equal(rows[i + 1]![0], 'Net gain of \u20b91,78,000 realised in Tax year 2026-27, to 30 Sep 2026; indicative tax \u20b97,358, before surcharge.');
    assert.deepEqual(rows[i + 2]!.map((v) => v ?? ''), [...GAINS_HEADS]);
    assert.deepEqual(near(rows[i + 3]!), [CLIENT_A, 'None', null, 'Tax before surcharge', 6000, 0, 187000, -15000, 178000, 125000, 0, 7075, null, 283, 7358]);
    assert.deepEqual([rows[i + 4]![0], rows[i + 5]![0]], [`1 sale of ${CLIENT_A} is only in the transactions file: its gain is not in these figures.`, `No sale in the report this year for ${CLIENT_B}.`], 'one investor: no total row');
    const b = at(rows, 'How the tax is worked out, in rupees');
    assert.deepEqual(filled(rows[b + 1]!).map((v) => v ?? ''), [...BUCKET_HEADS]);
    assert.deepEqual(rows.slice(b + 2, b + 4).map(near).sort(), [[CLIENT_A, 'Long term, at 12.5%', null, null, 187000, 15000, 125000, 47000, 5875], [CLIENT_A, 'Short term, at 20%', null, null, 6000, 0, 0, 6000, 1200]]);
    assert.equal(rows.at(-1)![0], REALISED_LABEL, 'the last line: indicative, and the date of the tax-rule table');
  });
});

describe('two investors, rates typed, an investor outside the review', async () => {
  const rows = table(readXlsx(await open({
    report: reportOf(taxYearBook().lots), flows: null,
    before: (s) => {
      const id = (label: string) => s.get().review!.clients.find((c) => c.label === label)!.id;
      const choice = { ...s.get().tax, slab: { [`client:${id(CLIENT_B)}`]: 30 } };
      const a = ratesOf(choice, { clientId: id(CLIENT_A), personKey: id(CLIENT_A), personSource: null, fy: 2026 }, true);
      s.dispatch({ type: 'tax-choice', choice: withRates(choice, { ...a, surcharge: 15 }, true) });
    },
  }).bytes()));
  test('without a transactions file the sales are listed, not checked', () => {
    // seven sales in 2026-27: three of A, three of B, one of an investor who is not of the review, last
    const sales = rows.slice(1, 8);
    assert.deepEqual(sales.map((r) => r[3]), Array(7).fill('Not checked'));
    assert.deepEqual(sales.map((r) => [r[5], r[8]]), Array(7).fill([null, null]), 'no figure of a file that is not there');
    assert.deepEqual([sales[6]![0], sales[6]![15]], [CLIENT_C, 'Not an investor of this review.']);
    assert.ok(rows.some((r) => String(r[0]).startsWith('To check these sales, load and accept the transactions (IRR) file')));
    assert.ok(!rows.some((r) => r[0] === SIDES_NOTE));
  });
  test('"Marginal relief is not applied" (D548): once, after the cess, where a surcharge is in a figure; not where none is', () => {
    const NONE = 'Marginal relief is not applied.', cess = 'Cess is 4% of the tax and the surcharge.', first = rows.map((r) => r[0]);
    assert.deepEqual([first.filter((t) => t === NONE).length, first[first.indexOf(cess) + 1]], [1, NONE]);
    const none = table(worked).map((r) => r[0]);
    assert.deepEqual([none.includes(cess), none.includes(NONE)], [true, false], 'no surcharge rate is typed');
  });
  test('each investor alone, the family under them, the outsider in no total', () => {
    const i = at(rows, 'Gains already realised in the year, in rupees: Tax year 2026-27, to 30 Sep 2026') + 3;
    assert.deepEqual(rows.slice(i, i + 4).map(near), [
      [CLIENT_A, 'Surcharge 15%', null, null, 6000, 0, 187000, -15000, 178000, 125000, 0, 7075, 1061.25, 325.45, 8461.7],
      [CLIENT_B, 'Slab rate 30%', null, 'Tax before surcharge', 10000, -1000, 30000, 0, 39000, 30000, 95000, 2700, null, 108, 2808],
      ['All, each worked out alone', null, null, `Tax before the surcharge of ${CLIENT_B}`, 16000, -1000, 217000, -15000, 217000, 155000, null, 9775, null, 433.45, 11269.7],
      [CLIENT_C, null, null, null, 0, 0, 170, 0, 170, 170, 124830, 0, 0, 0, 0, 'Not an investor of this review: in no total.'],
    ]);
  });
});

describe('the report in the workbook\u2019s own records', () => {
  const readMe = new Map(table(worked, 'Read Me and Controls').map((r) => [String(r[0]), r[1]]));
  test('Source Register, Read Me and Audit Log name the file; the sheet stands before the Audit Log', () => {
    const src = table(worked, 'Source Register').find((r) => r[0] === 'capital-gains')!;
    assert.deepEqual([src[1], src[5], src[6]], ['gains.xlsx', 'N', 'review']);
    assert.deepEqual([readMe.get('Capital gains report'), readMe.get('Capital gains report SHA-256')], ['gains.xlsx', src[4]]);
    assert.match(String(readMe.get('Tax and Transactions sheet')), /^The sales of Tax year 2026-27, to 30 Sep 2026 in the capital gains report, one row for each investor, scheme and date/);
    assert.ok(table(worked, 'Audit Log').some((r) => String(r[8]).startsWith('Capital-gains statement read: 4 lots')));
    const all = names(worked);
    assert.equal(all.indexOf(TAX_TRANSACTIONS_SHEET), all.indexOf('Audit Log') - 1);
  });
  test('no PAN-shaped text in any part, with a report that carried them; each answer about repeated rows is in the Audit Log', async () => {
    const statement = cgFixtures(xlsx).find((f) => f.id === 'cg-statement')!.bytes;
    const o = open({ report: statement, flows: workedBook().flows, before: (s) => s.dispatch({ type: 'cg-repeat', eventId: null, answer: 'once' }) });
    assert.ok(o.store.get().cg.loaded!.cg.pan.tokens + o.store.get().cg.loaded!.cg.pan.footerTokens > 0, 'the file had them');
    const wb = readXlsx(await o.bytes());
    const PAN = /(?<![A-Z0-9])[A-Z]{5}[0-9]{4}[A-Z](?![A-Z0-9])/i;
    const dec = new TextDecoder();
    for (const [part, bytes] of wb.zip.files) assert.ok(!PAN.test(dec.decode(bytes).replace(/[0-9a-f]{64}/g, '')), part);
    assert.equal(table(wb, 'Audit Log').filter((r) => String(r[8]).startsWith('The analyst answered a repeated-rows question')).length, 5);
    assert.ok(table(wb).length > 10);
  });
  test('rows that do not add up to the report\u2019s own totals: said under the net gain, and counted in the Audit Log (V-262)', async () => {
    const wb = readXlsx(await open({ report: cgFixtures(xlsx).find((f) => f.id === 'cg-statement-footer-mismatch')!.bytes }).bytes());
    const rows = table(wb);
    const i = rows.findIndex((r) => String(r[0]).startsWith('Gains already realised in the year, in rupees'));
    assert.match(String(rows[i + 2]![0]), /^The rows do not add up to the report\u2019s own totals \(row \d+\)\. .*a difference of Rs 100\.00\. .*The figures here are those of the rows\.$/);
    const read = (w: ReadWorkbook): string => String(table(w, 'Audit Log').find((r) => String(r[8]).startsWith('Capital-gains statement read'))![9]);
    assert.match(read(wb), /(^|; )totalsMismatches=1(;|$)/);
    assert.match(read(worked), /(^|; )totalsMismatches=0(;|$)/);
  });
  test('a surcharge rate that the law holds to 15% on part of the tax says so in the investor\u2019s note (V-262)', () => {
    const { store } = open({ report: reportOf(taxYearBook().lots), flows: null, before: (s) => {
      const a = s.get().review!.clients.find((c) => c.label === CLIENT_A)!.id;
      s.dispatch({ type: 'tax-choice', choice: withRates(s.get().tax, { ...ratesOf(s.get().tax, { clientId: a, personKey: a, personSource: null, fy: 2026 }, true), surcharge: 25 }, true) });
    } });
    const x = taxTransactionsOf(store.get(), null);
    assert.ok(x && !('leftOut' in x));
    assert.ok(JSON.stringify(taxTransactionsSheet(x).rows).includes('The surcharge rate is limited to 15% on the tax at 12.5% and 20%.'));
  });
  test('a loss left after set-off: the screen says that the harvest below takes it first; the sheet has no harvest and speaks of none (V-262, F17)', async () => {
    const o = open({ report: reportOf([taxYearBook().lots[3]!]), flows: workedBook().flows });
    const left = `Losses left after set-off: ${CLIENT_A}, \u20b915,000 long term. They can still be set off against gains later in the year`;
    assert.ok(capitalGainsOf(o.store.get(), null)!.realised.lines.includes(`${left}; the harvest below sets them off first.`));
    const first = table(readXlsx(await o.bytes())).map((r) => String(r[0]));
    assert.deepEqual([first.filter((t) => t === `${left}.`).length, first.filter((t) => t.includes('harvest'))], [1, []]);
  });
  test('a sale that waits for an answer and a merger give no cost and no gain, and say why', async () => {
    const rows = table(readXlsx(await open({ report: reportOf(everyResultBook().lots), flows: everyResultBook().flows }).bytes()));
    const open1 = rows.find((r) => r[3] === 'Waiting for your answer')!;
    assert.deepEqual([open1[11], open1[12]], [null, null]);
    assert.match(String(open1[15]), /say in section 1 how to count them/);
    const merger = rows.find((r) => String(r[15]).includes('no sale for tax'))!;
    assert.deepEqual([merger[11], merger[12]], [null, null]);
    assert.ok(rows.some((r) => r[0] === '1 of the 15 is a merger of schemes: units exchanged, counted here but no sale for tax.'), 'said once beside the count');
    assert.ok(rows.some((r) => r[0] === 'The gains of Tax year 2026-27, to 30 Sep 2026 wait for your answer in section 1: the report writes rows of a sale more than once.'));
    for (const r of rows) for (const v of r) if (typeof v === 'string') assert.doesNotMatch(v, /NaN|undefined|\bnull\b/, v);
  });
});

describe('scopes, no report, and a report changed while the file is made', () => {
  const given: Given = { report: reportOf(taxYearBook().lots), flows: workedBook().flows };
  const client = (label: string) => (s: Store): string => `client:${s.get().review!.clients.find((c) => c.label === label)!.id}`;
  test('one investor\u2019s workbook has that investor alone', async () => {
    const rows = table(readXlsx(await open({ ...given, scope: client(CLIENT_B) }).bytes()));
    const all = rows.map((r) => r[0]);
    assert.ok(all.includes(CLIENT_B) && !all.includes(CLIENT_A) && !all.includes(CLIENT_C));
  });
  test('an adviser\u2019s workbook leaves it out and says why', async () => {
    const wb = readXlsx(await open({ ...given, scope: (s) => `advisor:${s.get().review!.distributors[0]!.id}` }).bytes());
    assert.ok(!names(wb).includes(TAX_TRANSACTIONS_SHEET));
    assert.ok(table(wb, 'Read Me and Controls').some((r) => r[0] === 'Sheet left out' && r[1] === `${TAX_TRANSACTIONS_SHEET}: ${LEFT_OUT_ADVISER}.`));
  });
  test('no report: no sheet, no row, and the bytes of a workbook made before one was loaded and removed', async () => {
    const plain = await open({ flows: workedBook().flows }).bytes();
    const wb = readXlsx(plain);
    assert.ok(!names(wb).includes(TAX_TRANSACTIONS_SHEET));
    for (const s of ['Read Me and Controls', 'Source Register', 'Audit Log']) assert.doesNotMatch(JSON.stringify(table(wb, s)), /capital.gains/i, s);
    const back = await open({ ...given, before: (s) => s.dispatch({ type: 'cg-remove' }) }).bytes();
    assert.deepEqual(Buffer.from(back).equals(Buffer.from(plain)), true);
  });
  test('a workbook made for one year or report is never saved for another', () => {
    const { store } = open(given);
    const same = workbookSourceCheck(store.get());
    assert.equal(same(store.get()), true);
    store.dispatch({ type: 'cg-year', year: 2025 });
    assert.equal(same(store.get()), false, 'another year');
    store.dispatch({ type: 'cg-year', year: 2026 });
    assert.equal(same(store.get()), true, 'back');
    store.dispatch({ type: 'cg-remove' });
    assert.equal(same(store.get()), false, 'no report');
  });
});
