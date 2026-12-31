// covers: U-72 E-141 AC-18 D-036
// CR-0069 (W-297): section 7's view of the capital gains report: the financial year shown (app/src/views/cg-year.ts) and the
// block "Check of the year's sales" in words and cells (app/src/views/sales-check-vm.ts, ui/components/sales-check.tsx). The
// files and their expected results are worked by hand in tests/fixtures/make-cg-sales.ts; the texts here are written from
// those comments, never copied from the code under test.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { buildSalesCheckVM, clientOfScope, investorName, mergersLine, SALES_LOAD, SALES_NO_TYPES, SALES_ONLY, salesHeadline, salesInShort, type SaleRowVM, type SalesCheckVM } from '../../../app/src/views/sales-check-vm.ts';
import { cgYearOf } from '../../../app/src/views/cg-year.ts';
import { reportSales, type SaleOutcome } from '../../../app/src/engine/tax/sales-check.ts';
import type { Review } from '../../../app/src/model/review.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { loadSheetJS, REPO } from '../../helpers/sheetjs.ts';
import { loadTsx, render } from '../../helpers/render-tsx.ts';
import { AS_ON_DAY, CLIENT_IDS, parseLots } from '../../fixtures/make-cg-tax-lots.ts';
import { flow, irrImport } from '../../fixtures/make-realised-reconcile.ts';
import { CLIENT_A, CLIENT_B } from '../../fixtures/make-cg-statements.ts';
import { CLIENT_C, everyResultBook, lotMaker, SALE, unitsRuleBook, workedBook, type SalesBook } from '../../fixtures/make-cg-sales.ts';

const xlsx = loadSheetJS();
const A = CLIENT_IDS[CLIENT_A]!, B = CLIENT_IDS[CLIENT_B]!;
// the analyst calls client B "Client Beta" on the review
const review = { clients: [{ id: A, label: CLIENT_A }, { id: B, label: CLIENT_B }], labels: { clients: { [B]: 'Client Beta' } } } as unknown as Pick<Review, 'clients' | 'labels'>;
function vmOf(book: SalesBook, o: { irr?: boolean; scopeKey?: string; year?: number | null; flows?: SalesBook['flows'] } = {}): SalesCheckVM {
  const cg = parseLots(book.lots, {}, xlsx);
  return buildSalesCheckVM({
    cg, irr: o.irr === false ? null : irrImport(o.flows ?? book.flows, xlsx), review, year: cgYearOf(reportSales(cg), AS_ON_DAY, o.year ?? null), asOnDay: AS_ON_DAY, scopeKey: o.scopeKey ?? 'family',
  });
}
const checked = (vm: SalesCheckVM): Extract<SalesCheckVM, { kind: 'check' }> => { assert.equal(vm.kind, 'check'); return vm as Extract<SalesCheckVM, { kind: 'check' }>; };
const listed = (vm: SalesCheckVM): Extract<SalesCheckVM, { kind: 'list' }> => { assert.equal(vm.kind, 'list'); return vm as Extract<SalesCheckVM, { kind: 'list' }>; };
const rowOf = (vm: SalesCheckVM, scheme: string, investor = CLIENT_A): SaleRowVM => {
  const v = checked(vm);
  const hit = [...v.look, ...v.agreeing].filter((r) => r.scheme === scheme && r.investor === investor);
  assert.ok(hit.length >= 1, `${investor} ${scheme}`);
  return hit[0]!;
};
/** Every sentence of the block, without the cells (a dash alone in a cell is a missing figure). */
const sentences = (vm: SalesCheckVM): string[] => [vm.title, vm.period, vm.headline, ...vm.lines, ...(vm.year.note ? [vm.year.note] : []),
  ...(vm.kind === 'check' ? [vm.method, ...[...vm.look, ...vm.agreeing].flatMap((r) => [r.result, ...r.notes])] : vm.schemes.flatMap((g) => [...g.notes, ...g.list.flatMap((s) => s.notes)]))];

describe('the one line on top', () => {
  const counts = (o: Partial<Record<SaleOutcome, number>>): Record<SaleOutcome, number> =>
    ({ agrees: 0, 'units-differ': 0, 'amount-differs': 0, 'not-compared': 0, 'repeats-open': 0, 'report-only': 0, 'file-only': 0, ...o });
  test('62 of 64 sales agree; 2 are only in the report.', () => {
    assert.equal(salesHeadline(counts({ agrees: 62, 'report-only': 2 }), 'FY 2025-26'), '62 of 64 sales agree; 2 are only in the report.');
  });
  test('all, one, none; and the parts add up to the sales', () => {
    assert.equal(salesHeadline(counts({ agrees: 64 }), 'FY 2025-26'), 'All 64 sales agree.');
    assert.equal(salesHeadline(counts({ agrees: 1 }), 'FY 2025-26'), 'The one sale agrees.');
    assert.equal(salesHeadline(counts({}), 'FY 2025-26'), 'Neither file holds a sale in FY 2025-26.');
    assert.equal(salesHeadline(counts({ 'units-differ': 1 }), 'FY 2025-26'), 'The one sale differs in units.');
    assert.equal(salesHeadline(counts({ 'report-only': 1 }), 'FY 2025-26'), 'The one sale is only in the report.');
    assert.equal(checked(vmOf(everyResultBook())).headline,
      '6 of 15 sales agree; 1 differs in units, 1 differs in amount, 4 are only in the report, 2 are only in the transactions file and 1 waits for your answer on repeated rows.');
    assert.equal(checked(vmOf(workedBook())).headline, '1 of 4 sales agrees; 1 differs in units, 1 is only in the report and 1 is only in the transactions file.');
  });
  test('in a few words, for the link at the top of the section: how many do not agree; one not checked is neither (V-262, F15)', () => {
    const at = (o: Partial<Record<SaleOutcome, number>>): string | null => salesInShort(counts(o));
    assert.deepEqual([at({ agrees: 61, 'units-differ': 1, 'report-only': 2 }), at({ agrees: 63, 'file-only': 1 }), at({ agrees: 64 })], ['3 of 64 do not agree', '1 of 64 does not agree', 'all 64 agree']);
    assert.deepEqual([at({ agrees: 60, 'amount-differs': 2, 'not-compared': 1, 'repeats-open': 1 }), at({ agrees: 63, 'repeats-open': 1 })], ['2 of 64 do not agree, 2 are not checked', '1 of 64 is not checked']);
    assert.deepEqual([at({ agrees: 1 }), at({ 'file-only': 1 }), at({ 'repeats-open': 1 }), at({})], ['the one sale agrees', 'the one sale does not agree', 'the one sale is not checked', null]);
    // 15 sales: 6 agree, 1 waits for the answer on its repeated rows; of 4 one agrees; without a transactions file nothing is checked
    assert.deepEqual([vmOf(everyResultBook()).short, vmOf(workedBook()).short, vmOf(workedBook(), { irr: false }).short], ['8 of 15 do not agree, 1 is not checked', '3 of 4 do not agree', null]);
  });
});

describe('the worked case, cell by cell', () => {
  const vm = checked(vmOf(workedBook()));
  test('what agrees stands apart from what needs a look', () => {
    assert.deepEqual([vm.look.length, vm.agreeing.map((r) => r.scheme)], [3, [SALE.BLUE]]);
    assert.equal(vm.period, 'Tax year 2026-27, to 30 Sep 2026');
    assert.deepEqual(vm.lines, [SALES_ONLY]);
    assert.match(SALES_ONLY, /purchases are not checked by it/);
  });
  test('Bluechip agrees: units to three decimals, the amount in rupees and paise', () => {
    const r = rowOf(vm, SALE.BLUE);
    assert.deepEqual([r.day, r.units, r.amount, r.result, r.notes, r.outside, r.fileScheme], ['15 May 2026', { report: '1,200.000', file: '1,200.000', difference: '0.000' },
      { report: '3,12,000.00', file: '3,12,000.00', difference: '0.00' }, 'Agrees', [], false, null]);
  });
  test('Midcap: the units first, then the amount', () => {
    const r = rowOf(vm, SALE.MID);
    assert.deepEqual([r.units, r.amount, r.result, r.notes], [{ report: '300.000', file: '200.000', difference: '100.000' },
      { report: '36,000.00', file: '24,000.00', difference: '12,000.00' }, 'Units differ by 100.000', ['The amount differs by \u20b912,000.00.']]);
  });
  test('Contra is only in the report, Focused only in the file; the other side and the difference are a dash', () => {
    const c = rowOf(vm, SALE.CONTRA), f = rowOf(vm, SALE.FOCUSED);
    assert.deepEqual([c.units, c.amount, c.result, c.notes], [{ report: '500.000', file: '\u2014', difference: '\u2014' }, { report: '30,000.00', file: '\u2014', difference: '\u2014' },
      'Only in the report', ['The transactions file holds the scheme, but no sale of it on this date.']]);
    assert.deepEqual([f.units, f.amount, f.result, f.notes], [{ report: '\u2014', file: '100.000', difference: '\u2014' }, { report: '\u2014', file: '3,000.00', difference: '\u2014' },
      'Only in the transactions file', ['The report holds no sale of this scheme by the investor.']]);
  });
});

describe('the units rule in words: one sale of each kind', () => {
  const vm = checked(vmOf(unitsRuleBook()));
  test('2 of 4 agree; a rounding needs no word, a small charge says its size', () => {
    assert.equal(vm.headline, '2 of 4 sales agree; 2 differ in units.');
    assert.deepEqual([rowOf(vm, SALE.BLUE).result, rowOf(vm, SALE.BLUE).units.difference, rowOf(vm, SALE.BLUE).notes], ['Agrees', '-1.354', []]);
    const r = rowOf(vm, SALE.FLEXI);
    assert.deepEqual([r.result, r.units.difference, r.amount.difference, r.notes], ['Agrees', '0.012', '3.12',
      ['The files are \u20b93.12 apart, within 0.01%: the size of a small charge, such as securities transaction tax.']]);
  });
  test('an exit load is a hint on a difference; a real difference has none', () => {
    assert.deepEqual([rowOf(vm, SALE.MID).result, rowOf(vm, SALE.MID).notes], ['Units differ by 5.000',
      ['The amount differs by \u20b9302.50.', 'A hint: the amount in the transactions file is lower by 1.00%, the size of an exit load.']]);
    assert.deepEqual([rowOf(vm, SALE.VALUE).result, rowOf(vm, SALE.VALUE).notes], ['Units differ by 100.000', ['The amount differs by \u20b912,000.00.']]);
  });
  test('how the check is made says the rule, and that the file states no units', () => {
    assert.match(vm.method, /Units are compared first, then the amount/);
    assert.match(vm.method, /The transactions file states no units: they are its amount divided by its price/);
    assert.match(vm.method, /0\.001 for each row of the report/);
    assert.match(vm.method, /0\.01%, or \u20b91 when that is more/);
  });
});

describe('every other result in words', () => {
  const vm = checked(vmOf(everyResultBook()));
  test('units alike, the amount apart; a product without units; a merger', () => {
    assert.deepEqual([rowOf(vm, SALE.VALUE, 'Client Beta').result, rowOf(vm, SALE.VALUE, 'Client Beta').notes], ['Units agree; the amount differs by \u20b9100.00', []]);
    assert.deepEqual([rowOf(vm, SALE.PMS).units.report, rowOf(vm, SALE.PMS).notes], ['\u2014', ['Checked on the amount: neither file gives its units.']]);
    assert.deepEqual(rowOf(vm, SALE.OLD).notes, ['The report writes it as a merger of schemes: units exchanged, no sale for tax.']);
  });
  test('the merger is one of the 15 and no sale for tax: said once, beside the count (V-262)', () => {
    assert.equal(vm.lines[0], '1 of the 15 is a merger of schemes: units exchanged, counted here but no sale for tax.');
    assert.equal(vm.lines.filter((l) => l.includes('merger')).length, 1);
    assert.deepEqual([mergersLine(0, 4), mergersLine(1, 1), mergersLine(2, 9)],
      [null, 'The one sale is a merger of schemes: units exchanged, no sale for tax.', '2 of the 9 are mergers of schemes: units exchanged, counted here but no sale for tax.']);
  });
  test('the same sale a day apart is pointed out on both rows', () => {
    const large = vm.look.filter((r) => r.scheme === SALE.LARGE);
    assert.deepEqual(large.map((r) => [r.day, r.result]), [['12 Aug 2026', 'Only in the report'], ['13 Aug 2026', 'Only in the transactions file']]);
    assert.ok(large[0]!.notes.includes('The transactions file has a sale of the same units and amount on 13 Aug 2026: perhaps this one under another date.'));
    assert.ok(large[1]!.notes.includes('The report has a sale of the same units and amount on 12 Aug 2026: perhaps this one under another date.'));
  });
  test('the same sale under two names of the scheme is pointed out on both rows, by name; a PAN in a name is not printed (V-262, F16)', () => {
    const renamed = 'Specimen Allocator Fund - Regular Plan - Growth', token = ['ABCPE', '1234', 'F'].join('');
    const at = (name: string): Extract<SalesCheckVM, { kind: 'check' }> =>
      checked(vmOf({ lots: [lotMaker()(SALE.FLEXI, [2026, 6, 1], 100, [2024, 6, 3], 100, 150)], flows: [flow(CLIENT_A, name, [2026, 6, 1], 'Redemption', 150, 15000)] }));
    const v = at(renamed);
    assert.equal(v.headline, '0 of 2 sales agree; 1 is only in the report and 1 is only in the transactions file.');
    assert.deepEqual(rowOf(v, SALE.FLEXI).notes, ['The transactions file does not hold this scheme for the investor.',
      `The transactions file has a sale of the same units and amount on this date, named ${renamed}: perhaps this one under another name.`]);
    assert.deepEqual(rowOf(v, renamed).notes, ['The report holds no sale of this scheme by the investor.',
      `The report has a sale of the same units and amount on this date, named ${SALE.FLEXI}: perhaps this one under another name.`]);
    const held = JSON.stringify(at(`${renamed} ${token}`));
    assert.deepEqual([held.includes(token), held.includes(`named ${renamed} [PAN removed]: perhaps this one under another name.`)], [false, true]);
  });
  test('repeated rows wait for the answer, with what each count would give', () => {
    assert.deepEqual([rowOf(vm, SALE.ELSS).result, rowOf(vm, SALE.ELSS).notes], ['Waiting for your answer', [
      'The report writes rows of this sale more than once: say in section 1 how to count them.', 'Each repeated row counted once: 100.000 units, \u20b99,850.00.',
      'Each repeated row counted once, it agrees with the transactions file.', '2 rows of the report, added up.']]);
  });
  test('the review\u2019s own name for its investor; an investor outside the review is marked and counted', () => {
    assert.deepEqual([rowOf(vm, SALE.VALUE, CLIENT_C).outside, rowOf(vm, SALE.VALUE, 'Client Beta').outside], [true, false]);
    assert.ok(vm.lines.includes('1 investor is not of this review; the name is marked.'));
    assert.equal(investorName(review, { clientId: null, investor: null, inReview: false }), 'No investor named');
  });
  test('what was left out is said', () => {
    assert.ok(vm.lines.includes('Sales after 30 Sep 2026, the date of this review, are left out: 1 in the report and 1 in the transactions file.'));
    assert.ok(vm.lines.includes('Left out of the transactions file: 1 transfer out (units moved, none sold), 1 sale row of \u20b90 and 1 row of a type the app does not know.'));
  });
  test('one investor of the review: B has 3 sales, none of them agrees', () => {
    assert.equal(checked(vmOf(everyResultBook(), { scopeKey: `client:${B}` })).headline, '0 of 3 sales agree; 1 differs in amount and 2 are only in the report.');
    assert.deepEqual([clientOfScope('family'), clientOfScope('unnamed'), clientOfScope(`client:${B}`)], [undefined, null, B]);
  });
  test('a gain that the report\u2019s own units and prices do not give is said, and stands first though the sale agrees', () => {
    const book = workedBook();
    const lots = book.lots.map((l, i) => (i === 0 ? { ...l, over: { realised: 161000, ltcg: 161000 } } : l));
    const v = checked(vmOf({ ...book, lots }));
    assert.equal(v.headline, '1 of 4 sales agrees; 1 differs in units, 1 is only in the report and 1 is only in the transactions file.');
    const r = v.look.find((x) => x.scheme === SALE.BLUE)!;
    assert.equal(r.result, 'Agrees');
    assert.deepEqual(r.notes, ['Row 2 of the report: its units times the sale price less the cost price give a gain of \u20b91,60,000.00; the report states a gain of \u20b91,61,000.00.']);
    assert.ok(v.lines.some((l) => l.startsWith('In 1 sale that agrees the report states a gain that its own units and prices do not give')));
  });
});

describe('a blank Sell Amount in the report (V-262)', () => {
  const lots = [lotMaker()(SALE.FLEXI, [2026, 6, 1], 100, [2024, 6, 3], 100, 150, { over: { sell: null } })];
  const sold = (price: number | null): SaleRowVM => rowOf(vmOf({ lots, flows: [flow(CLIENT_A, SALE.FLEXI, [2026, 6, 1], 'Redemption', price, 15000)] }), SALE.FLEXI);
  test('the units agree: it agrees, and says that it was checked on them', () => {
    const r = sold(150);
    assert.deepEqual([r.units.report, r.units.file, r.units.difference, r.amount.report, r.amount.file], ['100.000', '100.000', '0.000', '\u2014', '15,000.00']);
    assert.deepEqual([r.result, r.notes], ['Agrees', ['Checked on the units: the report states no amount for it.']]);
  });
  test('no price in the file either: nothing to compare, and it says which side gives what', () => {
    const r = sold(null);
    assert.deepEqual([r.result, r.notes], ['Not compared', ['Nothing to compare: the report gives the units only, the transactions file the amount only.']]);
  });
});

describe('without a transactions file: the report\u2019s own list', () => {
  const vm = listed(vmOf(workedBook(), { irr: false }));
  test('the sales of the year, what to load, and totals per scheme', () => {
    // 3,12,000 + 36,000 + 30,000 = 3,78,000; cost 1,25,000 + 30,000 + 45,000 = 2,00,000; gain 1,87,000 + 6,000 - 15,000 = 1,78,000
    assert.equal(vm.headline, 'The report holds 3 sales in Tax year 2026-27, to 30 Sep 2026, for \u20b93,78,000.00.');
    assert.equal(vm.load, true);
    assert.match(SALES_LOAD, /load and accept the transactions \(IRR\) file in section 1/);
    assert.deepEqual(vm.total, { sales: '3', amount: '3,78,000.00', cost: '2,00,000.00', gain: '1,78,000.00', loss: false });
    assert.deepEqual(vm.schemes.map((g) => [g.scheme, g.sales, g.units, g.amount, g.cost, g.gain, g.loss]), [
      [SALE.BLUE, '1', '1,200.000', '3,12,000.00', '1,25,000.00', '1,87,000.00', false],
      [SALE.CONTRA, '1', '500.000', '30,000.00', '45,000.00', '-15,000.00', true],
      [SALE.MID, '1', '300.000', '36,000.00', '30,000.00', '6,000.00', false],
    ]);
    assert.deepEqual(vm.schemes[0]!.list.map((s) => [s.day, s.units, s.gain]), [['15 May 2026', '1,200.000', '1,87,000.00']]);
  });
  test('a merger is in no total; open repeats give no total; an investor outside the review is not in the sum', () => {
    const v = listed(vmOf(everyResultBook(), { irr: false }));
    const of = (scheme: string, investor = CLIENT_A) => v.schemes.find((g) => g.scheme === scheme && g.investor === investor)!;
    assert.deepEqual([of(SALE.OLD).sales, of(SALE.OLD).amount, of(SALE.OLD).notes, of(SALE.OLD).list[0]!.gain], ['0', '\u2014', ['1 merger of schemes, no sale for tax: not in these figures.'], '\u2014']);
    assert.deepEqual([of(SALE.ELSS).amount, of(SALE.ELSS).notes], ['\u2014', ['1 sale has rows written more than once: the totals wait for your answer in section 1.']]);
    assert.equal(of(SALE.VALUE, CLIENT_C).outside, true);
    assert.equal(v.schemes.at(-1)!.investor, CLIENT_C, 'last');
    assert.equal(v.total!.amount, '\u2014', 'a sum with an open question is not known');
    assert.ok(v.lines.includes('1 sale after 30 Sep 2026, the date of this review, is left out.'));
  });
  test('a transactions file that does not say what its rows are gives the list, and says why', () => {
    const v = listed(vmOf(workedBook(), { flows: [flow(CLIENT_A, SALE.BLUE, [2026, 5, 15], null, 260, 312000)] }));
    assert.deepEqual([v.load, v.lines[0]], [false, SALES_NO_TYPES]);
  });
});

describe('the year shown', () => {
  const sales = [{ fy: 2026, fyLabel: '', day: ymdToDay(2026, 5, 1)! }, { fy: 2025, fyLabel: '', day: ymdToDay(2025, 6, 1)! }, { fy: 2023, fyLabel: '', day: ymdToDay(2023, 6, 1)! }];
  test('the review\u2019s own year first, the others to pick, newest first', () => {
    const y = cgYearOf(sales, AS_ON_DAY, null);
    assert.deepEqual([y.fy, y.own, y.period, y.note], [2026, true, 'Tax year 2026-27, to 30 Sep 2026', null]);
    assert.deepEqual(y.options.map((o) => o.label), ['Tax year 2026-27', 'FY 2025-26', 'FY 2023-24']);
    assert.deepEqual([cgYearOf(sales, AS_ON_DAY, 2023).fy, cgYearOf(sales, AS_ON_DAY, 2023).period, cgYearOf(sales, AS_ON_DAY, 2023).note], [2023, 'FY 2023-24', null]);
  });
  test('no sale in the review\u2019s year: the last year the report covers, and a line says so; the own year can still be picked', () => {
    const y = cgYearOf(sales.slice(1), AS_ON_DAY, null);
    assert.deepEqual([y.fy, y.own, y.note], [2025, false, 'The report holds no sale in Tax year 2026-27, the year of this review: FY 2025-26, the last year it covers, is shown.']);
    assert.deepEqual([cgYearOf(sales.slice(1), AS_ON_DAY, 2026).fy, cgYearOf(sales.slice(1), AS_ON_DAY, 2026).note], [2026, null]);
  });
  test('a year that starts after the review\u2019s date is no choice; a year picked for another report falls back', () => {
    const on = ymdToDay(2026, 3, 31)!;
    assert.deepEqual([cgYearOf(sales, on, null).fy, cgYearOf(sales, on, null).period, cgYearOf(sales, on, null).options.map((o) => o.fy)], [2025, 'FY 2025-26', [2025, 2023]]);
    assert.equal(cgYearOf(sales, on, 2026).fy, 2025);
    assert.deepEqual([cgYearOf([], AS_ON_DAY, null).fy, cgYearOf([], AS_ON_DAY, null).note], [2026, null]);
  });
});

describe('the block, drawn', async () => {
  const mod = await loadTsx(path.join(REPO, 'app', 'src', 'ui', 'components', 'sales-check.tsx'));
  const SalesCheck = mod['SalesCheck'] as (p: unknown) => unknown;
  type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- vnodes of the rendered tree
  function elements(node: unknown, out: Any[] = []): Any[] {
    if (node === null || node === undefined || typeof node !== 'object') return out;
    if (Array.isArray(node)) { node.forEach((n) => elements(n, out)); return out; }
    const v = node as Any;
    if (typeof v.type === 'function') return elements(v.type(v.props), out);
    out.push(v);
    elements(v.props?.children, out);
    return out;
  }
  const draw = (vm: SalesCheckVM, o: Record<string, unknown> = {}): unknown => SalesCheck({ vm, onYear: () => undefined, open: {}, toggle: () => undefined, ...o });
  test('the answer first, then the differences, then a fold with the sales that agree; tables can be scrolled by keyboard', () => {
    const tree = draw(vmOf(workedBook()));
    const { text, byId } = render(tree);
    assert.equal(byId.get('cg-sales-line'), '1 of 4 sales agrees; 1 differs in units, 1 is only in the report and 1 is only in the transactions file.');
    assert.ok(text.indexOf('Units differ by 100.000') < text.indexOf('The sale that agrees'));
    const scroll = elements(tree).filter((e) => e.props?.class === 'table-scroll');
    assert.deepEqual(scroll.map((e) => [e.props.tabIndex, e.props.role, e.props['aria-label']]), [[0, 'region', 'Sales that need a look'], [0, 'region', 'Sales that agree']]);
    assert.deepEqual(elements(tree).filter((e) => e.type === 'details').map((e) => Boolean(e.props.open)), [false, false]);
  });
  test('the years are buttons that say which is on; a press gives the year; one year needs no choice', () => {
    const lots = [...workedBook().lots, { ...workedBook().lots[0]!, sell: [2025, 5, 15] as const }];
    const got: number[] = [];
    const tree = draw(vmOf({ lots, flows: workedBook().flows }), { onYear: (y: number) => got.push(y) });
    const chips = elements(tree).filter((e) => e.type === 'button');
    assert.deepEqual(chips.map((b) => [render(b).text, b.props['aria-pressed']]), [['Tax year 2026-27', 'true'], ['FY 2025-26', 'false']]);
    chips[1]!.props.onClick();
    assert.deepEqual(got, [2025]);
    assert.equal(elements(draw(vmOf(workedBook()))).filter((e) => e.type === 'button').length, 0);
  });
  test('the list: a scheme opens its sales in one click; the link goes to section 1', () => {
    const vm = listed(vmOf(workedBook(), { irr: false }));
    const pressed: string[] = [];
    const tree = draw(vm, { toggle: (k: string) => pressed.push(k) });
    assert.deepEqual(elements(tree).filter((e) => e.type === 'a').map((a) => a.props.href), ['#uploads']);
    const b = elements(tree).filter((e) => e.type === 'button');
    assert.deepEqual([b.length, b[0]!.props['aria-expanded']], [3, 'false']);
    b[0]!.props.onClick();
    const open = render(draw(vm, { open: { [pressed[0]!]: true } }));
    assert.match(open.text, /15 May 2026/);
    assert.match(open.text, /All sales of the review.s investors/);
  });
  test('no sentence holds an en or em dash, or an internal code', () => {
    for (const vm of [vmOf(everyResultBook()), vmOf(everyResultBook(), { irr: false }), vmOf(unitsRuleBook()), vmOf(workedBook())]) {
      for (const t of sentences(vm)) assert.doesNotMatch(t, /[\u2013\u2014]|\b(?:Q|PD|KI|OD|CR|D)-\d+/, t);
      assert.doesNotMatch(render(draw(vm)).text, /\b(?:Q|PD|KI|OD|CR|D)-\d+|undefined|NaN/);
    }
  });
});
