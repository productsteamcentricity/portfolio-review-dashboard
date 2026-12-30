// covers: U-72 E-141 AC-18 D-036
// CR-0069 (W-297): the check of the year's sales (app/src/engine/tax/sales-check.ts): each sale of the capital gains report
// against the sales of the transactions file. The expected results are worked by hand in the comments of the fixtures
// (tests/fixtures/make-cg-sales.ts), which are written as files and read back by the real readers.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkSales, compareSides, countOutcomes, gainOffOf, missedInReport, reportSales, roundingOf, salesPerScheme, salesTotal, SALE_OUTCOMES, shortInReport,
  type CheckedSale, type SaleCheck, type SaleCheckInput,
} from '../../../app/src/engine/tax/sales-check.ts';
import type { ClientId } from '../../../app/src/model/ids.ts';
import type { CgOptions } from '../../../app/src/ingest/capital-gains.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { AS_ON_DAY, CLIENT_IDS, parseLots, REVIEW, type KaLot } from '../../fixtures/make-cg-tax-lots.ts';
import { flow, irrImport } from '../../fixtures/make-realised-reconcile.ts';
import { CLIENT_A, CLIENT_B } from '../../fixtures/make-cg-statements.ts';
import { CLIENT_C, everyResultBook, lotMaker, SALE, unitsRuleBook, workedBook, type SalesBook } from '../../fixtures/make-cg-sales.ts';

const xlsx = loadSheetJS();
const A = CLIENT_IDS[CLIENT_A]!, B = CLIENT_IDS[CLIENT_B]!;
const reviewClients = new Set<ClientId>([A, B]);
const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
function check(book: SalesBook, o: Partial<Pick<SaleCheckInput, 'fy' | 'asOnDay' | 'client'>> & { answers?: CgOptions['repeatAnswers'] } = {}): SaleCheck {
  const { answers, ...rest } = o;
  return checkSales({ report: parseLots(book.lots, answers ? { repeatAnswers: answers } : {}, xlsx), irr: irrImport(book.flows, xlsx), fy: 2026, asOnDay: AS_ON_DAY, reviewClients, ...rest });
}
const one = (c: SaleCheck, investor: string, scheme: string, d?: number): CheckedSale => {
  const hit = c.rows.filter((r) => r.investor === investor && r.scheme === scheme && (d === undefined || r.day === d));
  assert.equal(hit.length, 1, `${investor} ${scheme}: ${hit.length} rows`);
  return hit[0]!;
};

describe('every result, worked by hand', () => {
  const c = check(everyResultBook());

  test('15 sales: 6 agree, 1 differs in units, 1 in amount, 4 only in the report, 2 only in the file, 1 waits', () => {
    assert.deepEqual(c.counts, { agrees: 6, 'units-differ': 1, 'amount-differs': 1, 'not-compared': 0, 'repeats-open': 1, 'report-only': 4, 'file-only': 2 });
    assert.equal(c.rows.length, 15);
    assert.deepEqual(countOutcomes(c.rows), c.counts);
    assert.deepEqual([...SALE_OUTCOMES].sort(), Object.keys(c.counts).sort());
    assert.equal(c.fyLabel, 'Tax year 2026-27');
    assert.equal(c.fileHasTypes, true);
  });
  test('the differences first, then the sales that agree; each by investor, scheme and date; an investor outside the review last', () => {
    assert.deepEqual(c.rows.map((r) => `${r.investor!.slice(-1)} ${r.scheme.split(' ')[1]} ${r.outcome}`), [
      'A Emerging file-only', 'A Large report-only', 'A Large file-only', 'A Midcap units-differ', 'A Tax repeats-open',
      'B Contra report-only', 'B Focused report-only', 'B Value amount-differs', 'C Value report-only',
      'A Bluechip agrees', 'A Dynamic agrees', 'A Flexi agrees', 'A Growth agrees', 'A Index agrees', 'A Index agrees',
    ]);
    assert.deepEqual(c.rows.filter((r) => !r.inReview).map((r) => r.investor), [CLIENT_C]);
  });
  test('two lots are one sale: 100 + 20 units at 132 are 120 units and Rs 15,840 in both files', () => {
    const r = one(c, CLIENT_A, SALE.BLUE);
    assert.equal(r.outcome, 'agrees'); assert.equal(r.basis, 'units'); assert.equal(r.close, false);
    assert.deepEqual([r.report?.rows, r.report?.units, r.report?.amount, r.file?.rows, r.file?.units, r.file?.amount], [2, 120, 15840, 1, 120, 15840]);
    assert.deepEqual([r.units?.difference, r.amount?.difference], [0, 0]);
    assert.equal(r.reportRows.length, 2); assert.equal(r.fileRows.length, 1);
  });
  test('a switch out is a sale; a scheme merger is checked and marked', () => {
    assert.equal(one(c, CLIENT_A, SALE.FLEXI).outcome, 'agrees');
    const m = one(c, CLIENT_A, SALE.OLD);
    assert.deepEqual([m.outcome, m.merger], ['agrees', true]);
  });
  test('two plans of one scheme sold on one day are two sales, each against its own plan', () => {
    const r = one(c, CLIENT_A, SALE.INDEX_R), d = one(c, CLIENT_A, SALE.INDEX_D);
    assert.deepEqual([r.outcome, r.fileScheme, r.file?.amount], ['agrees', SALE.INDEX_R, 400]);
    assert.deepEqual([d.outcome, d.fileScheme, d.file?.amount], ['agrees', SALE.INDEX_D, 504]);
  });
  test('units first: 60 against 50 units differ by 10, and the amount by Rs 1,500; a sixth is no exit load', () => {
    const r = one(c, CLIENT_A, SALE.MID);
    assert.deepEqual([r.outcome, r.basis, r.units?.difference, r.amount?.difference, r.amount?.agree, r.lower], ['units-differ', 'units', 10, 1500, false, null]);
  });
  test('units alike and the amount Rs 100 apart: the amount differs', () => {
    const r = one(c, CLIENT_B, SALE.VALUE);
    assert.deepEqual([r.outcome, r.units?.difference, r.units?.agree, r.amount?.difference], ['amount-differs', 0, true, 100]);
  });
  test('a product without units is checked on the amount, and says so', () => {
    const r = one(c, CLIENT_A, SALE.PMS);
    assert.deepEqual([r.outcome, r.basis, r.noUnits, r.units, r.amount?.difference], ['agrees', 'amount', 'both', null, 0]);
  });
  test('only in the report, each with its reason', () => {
    assert.equal(one(c, CLIENT_B, SALE.FOCUSED).why, 'no-sale-that-day-in-file');
    assert.equal(one(c, CLIENT_B, SALE.CONTRA).why, 'scheme-not-in-file');
    const other = one(c, CLIENT_C, SALE.VALUE);
    assert.deepEqual([other.why, other.inReview, other.file], ['investor-not-in-file', false, null]);
  });
  test('only in the transactions file: the scheme is not in the report', () => {
    const r = one(c, CLIENT_A, SALE.SMALL);
    assert.deepEqual([r.outcome, r.why, r.report, r.file?.units, r.file?.amount], ['file-only', 'scheme-not-in-report', null, 50, 1500]);
  });
  test('the same sale a day apart stays two results that point to each other', () => {
    const inReport = one(c, CLIENT_A, SALE.LARGE, day(2026, 8, 12)), inFile = one(c, CLIENT_A, SALE.LARGE, day(2026, 8, 13));
    assert.deepEqual([inReport.outcome, inReport.why, inReport.otherDay], ['report-only', 'no-sale-that-day-in-file', day(2026, 8, 13)]);
    assert.deepEqual([inFile.outcome, inFile.why, inFile.otherDay], ['file-only', 'no-sale-that-day-in-report', day(2026, 8, 12)]);
    assert.equal(one(c, CLIENT_B, SALE.FOCUSED).otherDay, null);
  });
  test('repeated rows not answered: the sale waits, and the count that agrees is pointed out', () => {
    const r = one(c, CLIENT_A, SALE.ELSS);
    assert.deepEqual([r.outcome, r.fits, r.report?.units, r.once?.units, r.file?.units, r.units], ['repeats-open', 'once', 200, 100, 100, null]);
  });
  test('answered, it is a sale like the others: once agrees, as stated differs by 100 units', () => {
    const once = check(everyResultBook(), { answers: { all: 'once' } });
    assert.deepEqual([one(once, CLIENT_A, SALE.ELSS).outcome, one(once, CLIENT_A, SALE.ELSS).repeatsLeftOut, once.counts['repeats-open']], ['agrees', 1, 0]);
    const all = check(everyResultBook(), { answers: { all: 'as-stated' } });
    assert.deepEqual([one(all, CLIENT_A, SALE.ELSS).outcome, one(all, CLIENT_A, SALE.ELSS).units?.difference], ['units-differ', 100]);
  });
  test('left out and counted: a later sale of each file, a transfer out, a row of 0, a row of an unknown type', () => {
    assert.deepEqual(c.leftOut, { laterInReport: 1, laterInFile: 1, transfersOut: 1, zeroAmount: 1, unknownType: 1 });
    assert.ok(!c.rows.some((r) => r.day > AS_ON_DAY));
  });
  test('one investor only: B has three sales, and the transactions file adds none', () => {
    const b = check(everyResultBook(), { client: B });
    assert.deepEqual(b.rows.map((r) => [r.investor, r.outcome]), [[CLIENT_B, 'report-only'], [CLIENT_B, 'report-only'], [CLIENT_B, 'amount-differs']]);
    assert.deepEqual(b.leftOut, { laterInReport: 0, laterInFile: 0, transfersOut: 0, zeroAmount: 0, unknownType: 0 });
    assert.deepEqual(check(everyResultBook(), { client: null }).rows, []);
  });
  test('another year holds none of these sales', () => {
    assert.deepEqual(check(everyResultBook(), { fy: 2025 }).rows, []);
  });
});

describe('the units rule: one sale of each kind (the Moderator’s decision of 30 Dec 2026)', () => {
  const c = check(unitsRuleBook());
  test('two of the four agree', () => {
    assert.deepEqual([c.counts.agrees, c.counts['units-differ'], c.rows.length], [2, 2, 4]);
  });
  test('rounding: the price of 25.12 is good for 1.99 units in 10,001; 1.354 apart agrees', () => {
    const r = one(c, CLIENT_A, SALE.BLUE);
    assert.deepEqual([r.outcome, r.close, r.units?.difference, r.amount?.difference], ['agrees', false, -1.354, 0]);
    // 0.001 for the row, 0.005 / 25.12 for the paisa and 10,001.3535 x 0.005 / 25.12 for the price
    assert.ok(Math.abs(r.units!.tolerance - (0.001 + 0.000199 + 1.990715)) < 1e-5, String(r.units!.tolerance));
  });
  test('a small charge: Rs 3.12 and 0.012 units are within 0.01%: it agrees and says how', () => {
    const r = one(c, CLIENT_A, SALE.FLEXI);
    assert.deepEqual([r.outcome, r.close, r.units?.difference, r.units?.agree, r.amount?.difference, r.lower], ['agrees', true, 0.012, false, 3.12, null]);
  });
  test('an exit load: 5 units and Rs 302.50 differ; lower by 1.00% in the file is a hint', () => {
    const r = one(c, CLIENT_A, SALE.MID);
    assert.deepEqual([r.outcome, r.close, r.units?.difference, r.amount?.difference, r.lower?.side], ['units-differ', false, 5, 302.5, 'file']);
    assert.ok(Math.abs(r.lower!.pct - 1) < 1e-9);
  });
  test('a real difference: 100 units and Rs 12,000, no hint', () => {
    const r = one(c, CLIENT_A, SALE.VALUE);
    assert.deepEqual([r.outcome, r.units?.difference, r.amount?.difference, r.lower], ['units-differ', 100, 12000, null]);
  });
  test('where both files state units, 0.001 a row stands alone', () => {
    const stated = (units: number, rows = 1) => ({ rows, units, amount: 1000 });
    assert.equal(compareSides(stated(100.001), stated(100)).outcome, 'agrees');
    assert.equal(compareSides(stated(100.002), stated(100)).outcome, 'units-differ');
    assert.equal(compareSides(stated(100.002, 2), stated(100)).outcome, 'agrees', 'two rows, 0.002');
    // the same two figures, one of them worked out from an amount and a price: within 0.01%
    assert.deepEqual((({ outcome, close }) => [outcome, close])(compareSides(stated(100.002), { ...stated(100), rounding: 0 })), ['agrees', true]);
  });
  test('0.01% is the edge for units worked out, and the amounts must agree as well', () => {
    const file = { rows: 1, units: 10000, amount: 1000000, rounding: 0 };
    const at = (units: number, amount = 1000000) => compareSides({ rows: 1, units, amount }, file);
    assert.equal(at(10001).outcome, 'agrees', '1 unit of 10,001 is 0.01%');
    assert.equal(at(10001.01).outcome, 'units-differ');
    assert.deepEqual([at(10000.5, 1000200).outcome, at(10000.5, 1000200).lower?.side], ['units-differ', 'file'], 'Rs 200 is more than Rs 100');
    // the units Rs 1 buys, when that is more: 0.1 units at Rs 10 against 0.01% of 50 units
    const small = { rows: 1, units: 50, amount: 500, rounding: 0 };
    assert.equal(compareSides({ rows: 1, units: 50.1, amount: 501 }, small).outcome, 'agrees');
    assert.equal(compareSides({ rows: 1, units: 50.11, amount: 501 }, small).outcome, 'units-differ');
  });
  test('an exit load is pointed out up to 3%, in either file', () => {
    const file = (amount: number) => ({ rows: 1, units: amount / 10, amount, rounding: 0 });
    const report = { rows: 1, units: 1000, amount: 10000 };
    assert.deepEqual(compareSides(report, file(9700)).lower, { side: 'file', pct: 3 });
    assert.equal(compareSides(report, file(9699)).lower, null);
    assert.equal(compareSides({ ...report, units: 990, amount: 9900 }, file(10000)).lower?.side, 'report');
  });
  test('the rounding of a price counts the decimals it states, two at the least', () => {
    const near = (a: number, b: number): void => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
    near(roundingOf(10000, 100), (0.005 + 100 * 0.005) / 100);
    near(roundingOf(10000, 100.5), (0.005 + (10000 / 100.5) * 0.005) / 100.5);
    near(roundingOf(10000, 25.1234), (0.005 + (10000 / 25.1234) * 0.00005) / 25.1234);
    near(roundingOf(-10000, 100), roundingOf(10000, 100));
  });
});

describe('a side that states no amount, or no units (V-262)', () => {
  const file = { rows: 1, units: 100, amount: 15000, rounding: 0 }, noPrice = { rows: 1, units: null, amount: 15000 };
  test('units that agree are enough where the report states no amount', () => {
    const c = compareSides({ rows: 1, units: 100, amount: null }, file);
    assert.deepEqual([c.outcome, c.basis, c.noAmount, c.noUnits, c.amount], ['agrees', 'units', 'report', null, null]);
    assert.equal(compareSides({ rows: 1, units: 99, amount: null }, file).outcome, 'units-differ');
  });
  test('nothing is compared only where the two have nothing in common', () => {
    const c = compareSides({ rows: 1, units: 100, amount: null }, noPrice);
    assert.deepEqual([c.outcome, c.basis, c.noUnits, c.noAmount], ['not-compared', null, 'file', 'report']);
    assert.equal(compareSides({ rows: 1, units: null, amount: null }, file).outcome, 'not-compared');
    assert.equal(compareSides({ rows: 1, units: null, amount: 15000 }, noPrice).outcome, 'agrees');
  });
});

describe('the investors whose sales the report does not hold whole (V-262)', () => {
  const lot = lotMaker();
  // the report: A sold 1,000 units on 15 Jun 2026 at 150
  const report = [lot(SALE.FLEXI, [2026, 6, 15], 1000, [2024, 5, 2], 50, 150)];
  const out = (day: readonly [number, number, number], rupees: number, scheme: string = SALE.FLEXI, client = CLIENT_A) => flow(client, scheme, day, 'Redemption', 150, rupees);
  const short = (...flows: SalesBook['flows']): ClientId[] => [...shortInReport(check({ lots: report, flows }))];
  test('the same scheme sold again; more units on the day; its Direct plan beside the Regular; an investor the report leaves out', () => {
    assert.deepEqual(short(out([2026, 6, 15], 150000), out([2026, 8, 20], 75000)), [A]);
    assert.deepEqual(short(out([2026, 6, 15], 225000)), [A]);
    assert.deepEqual(short(out([2026, 6, 15], 150000, SALE.FLEXI.replace('Regular', 'Direct'))), [A]);
    // B is not in the report, so known by the transactions file's own id (in the app the review's: tests/unit/ui/section7-report.test.ts)
    assert.deepEqual(short(out([2026, 6, 15], 150000), out([2026, 6, 15], 15000, SALE.FLEXI, CLIENT_B)).map((c) => c === A), [false]);
  });
  test('what the report misses of each sale: the sale, some of its units, or perhaps nothing, under another date', () => {
    const missed = (...flows: SalesBook['flows']): unknown[] => check({ lots: report, flows }).rows.map(missedInReport).filter((k) => k !== null);
    assert.deepEqual(missed(out([2026, 6, 15], 150000), out([2026, 8, 20], 75000)), ['sale']);
    assert.deepEqual(missed(out([2026, 6, 15], 225000)), ['units']);
    assert.deepEqual(missed(out([2026, 6, 16], 150000)), ['other-date']);
    assert.deepEqual([missed(out([2026, 6, 15], 150000)), missed(out([2026, 6, 15], 75000))], [[], []], 'whole, and more units in the report');
  });
  test('not where all agree, the report has the more units, or the sale is perhaps the same one under another date', () => {
    assert.deepEqual(short(out([2026, 6, 15], 150000)), []);
    assert.deepEqual(short(out([2026, 6, 15], 75000)), []);
    assert.deepEqual(short(out([2026, 6, 16], 150000)), []);
    assert.deepEqual(short(flow(CLIENT_A, SALE.FLEXI, [2026, 8, 20], null, 150, 75000)), [], 'the file does not say which rows are sales');
  });
});

describe('one sale under two names of a scheme: a fund or its house renamed (V-262, F16)', () => {
  const lot = lotMaker();
  const NEW = 'Specimen Allocator Fund - Regular Plan - Growth', THIRD = 'Exemplar Compass Fund - Regular Plan - Growth';
  // the report: A sold 1,000 units on 15 Jun 2026 at 150, Rs 1,50,000
  const own = lot(SALE.FLEXI, [2026, 6, 15], 1000, [2024, 5, 2], 50, 150);
  const out = (scheme: string, o: { day?: readonly [number, number, number]; price?: number | null; rupees?: number; client?: string } = {}) =>
    flow(o.client ?? CLIENT_A, scheme, o.day ?? [2026, 6, 15], 'Redemption', o.price === undefined ? 150 : o.price, o.rupees ?? 150000);
  /** Each row's result with the name it points to; the investors the report is short of; what it misses of each sale; the schemes it holds under another name. */
  const seen = (flows: SalesBook['flows'], lots: KaLot[] = [own]) => {
    const c = check({ lots, flows });
    return { rows: c.rows.map((r) => [r.scheme, r.outcome, r.otherName]), short: [...shortInReport(c)], missed: c.rows.map(missedInReport).filter((k) => k !== null), renamed: c.renamed.map((x) => x.scheme) };
  };
  test('the same investor, day, units and amount: the two results stay two and name each other, and the report is not short of the sale', () => {
    assert.deepEqual(seen([out(NEW)]), { rows: [[SALE.FLEXI, 'report-only', NEW], [NEW, 'file-only', SALE.FLEXI]], short: [], missed: ['other-name'], renamed: [NEW] });
  });
  test('a second sale under the new name that the report leaves out: the first is pointed to, and the scheme does not count as held', () => {
    assert.deepEqual(seen([out(NEW), out(NEW, { day: [2026, 8, 20], rupees: 75000 })]),
      { rows: [[SALE.FLEXI, 'report-only', NEW], [NEW, 'file-only', SALE.FLEXI], [NEW, 'file-only', null]], short: [A], missed: ['other-name', 'sale'], renamed: [] });
  });
  test('nothing is pointed to where anything of it differs, where a file gives no units, or for another plan of the name', () => {
    for (const [what, o, name] of [
      ['1,010 units', { rupees: 151500 }, NEW], ['a day later', { day: [2026, 6, 16] }, NEW], ['the same amount for 2,000 units', { price: 75 }, NEW], ['no price, so no units', { price: null }, NEW],
      ['the Direct plan', {}, NEW.replace('Regular', 'Direct')],
    ] as const) assert.deepEqual(seen([out(name, o)]), { rows: [[SALE.FLEXI, 'report-only', null], [name, 'file-only', null]], short: [A], missed: ['sale'], renamed: [] }, what);
    assert.deepEqual(seen([out(NEW, { client: CLIENT_B })]).rows, [[SALE.FLEXI, 'report-only', null], [NEW, 'file-only', null]], 'another investor');
  });
  test('two that fit are no answer, on either side', () => {
    assert.deepEqual(seen([out(NEW), out(THIRD)]), { rows: [[THIRD, 'file-only', null], [SALE.FLEXI, 'report-only', null], [NEW, 'file-only', null]], short: [A], missed: ['sale', 'sale'], renamed: [] });
    const both = seen([out(NEW)], [own, lot(THIRD, [2026, 6, 15], 1000, [2024, 5, 2], 50, 150)]);
    assert.deepEqual(both, { rows: [[THIRD, 'report-only', null], [SALE.FLEXI, 'report-only', null], [NEW, 'file-only', null]], short: [A], missed: ['sale'], renamed: [] });
  });
  test('a sale found under another date is not looked for under another name', () => {
    const c = seen([out(SALE.FLEXI, { day: [2026, 6, 16] }), out(NEW)]);
    assert.deepEqual([c.rows.map((r) => r[2]), c.short, c.missed], [[null, null, null], [A], ['other-date', 'sale']]);
  });
});

describe('the worked case of the record', () => {
  test('one agrees, one differs in units, one is only in the report, one only in the file', () => {
    const c = check(workedBook());
    assert.deepEqual([c.counts.agrees, c.counts['units-differ'], c.counts['report-only'], c.counts['file-only'], c.rows.length], [1, 1, 1, 1, 4]);
    const blue = one(c, CLIENT_A, SALE.BLUE), mid = one(c, CLIENT_A, SALE.MID), contra = one(c, CLIENT_A, SALE.CONTRA), focused = one(c, CLIENT_A, SALE.FOCUSED);
    assert.deepEqual([blue.report?.units, blue.file?.units, blue.report?.amount, blue.report?.cost, blue.report?.gain], [1200, 1200, 312000, 125000, 187000]);
    assert.deepEqual([mid.units?.difference, mid.amount?.difference, mid.report?.gain], [100, 12000, 6000]);
    assert.deepEqual([contra.why, contra.report?.gain], ['no-sale-that-day-in-file', -15000]);
    assert.deepEqual([focused.why, focused.file?.units, focused.file?.amount], ['scheme-not-in-report', 100, 3000]);
  });
});

describe('the join of schemes and investors', () => {
  const lot = lotMaker();
  const sold = (scheme: string, o: Partial<KaLot> = {}): KaLot => lot(scheme, [2026, 6, 1], 10, [2024, 6, 3], 50, 60, o);
  const redeemed = (scheme: string, client = CLIENT_A) => flow(client, scheme, [2026, 6, 1], 'Redemption', 60, 600);

  test('another plan is never taken for the scheme: a Direct plan sold is not the Regular plan of the file', () => {
    const c = check({ lots: [sold(SALE.INDEX_D)], flows: [redeemed(SALE.INDEX_R)] });
    assert.deepEqual(c.rows.map((r) => [r.outcome, r.why]).sort(), [['file-only', 'scheme-not-in-report'], ['report-only', 'scheme-not-in-file']]);
  });
  test('two schemes never share an instrument of the file: the nearer name has it, the other is not in the file', () => {
    const c = check({ lots: [sold('Sample Equity Growth Fund - Regular Plan'), sold('Sample Equity Growth Opportunities Fund - Regular Plan')], flows: [redeemed('Sample Equity Growth Opportunities Fund - Regular Plan')] });
    assert.deepEqual(c.rows.map((r) => [r.scheme, r.outcome]).sort(), [
      ['Sample Equity Growth Fund - Regular Plan', 'report-only'], ['Sample Equity Growth Opportunities Fund - Regular Plan', 'agrees'],
    ]);
  });
  test('two spellings of one scheme on one day are one sale', () => {
    const c = check({ lots: [sold(SALE.FLEXI), sold('SAMPLE FLEXI CAP FUND - REGULAR PLAN (GROWTH)')], flows: [flow(CLIENT_A, SALE.FLEXI, [2026, 6, 1], 'Redemption', 60, 1200)] });
    assert.deepEqual(c.rows.map((r) => [r.outcome, r.report?.rows, r.report?.units]), [['agrees', 2, 20]]);
  });
  test('the scheme is known from another year of the file: the reason is the day, not the scheme', () => {
    const c = check({ lots: [sold(SALE.FLEXI)], flows: [flow(CLIENT_A, SALE.FLEXI, [2024, 6, 3], 'Purchase', 50, -500), flow(CLIENT_A, SALE.FLEXI, [2026, 7, 1], 'Purchase', 61, -610)] });
    assert.deepEqual(c.rows.map((r) => [r.outcome, r.why]), [['report-only', 'no-sale-that-day-in-file']]);
  });
  test('a sale after the last day of the transactions file says so', () => {
    const c = check({ lots: [sold(SALE.FLEXI)], flows: [flow(CLIENT_A, SALE.FLEXI, [2024, 6, 3], 'Purchase', 50, -500)] });
    assert.deepEqual(c.rows.map((r) => r.why), ['after-the-file']);
  });
  test('an investor of the review under the file’s own spelling is one investor, by the review’s id', () => {
    // The review and the report write "Sample Client A"; the transactions file "SAMPLE  CLIENT A".
    const c = check({ lots: [sold(SALE.FLEXI)], flows: [redeemed(SALE.FLEXI, 'SAMPLE  CLIENT A')] });
    assert.deepEqual(c.rows.map((r) => [r.outcome, r.clientId, r.inReview]), [['agrees', A, true]]);
    assert.equal(check({ lots: [sold(SALE.FLEXI)], flows: [redeemed(SALE.FLEXI, 'SAMPLE  CLIENT A')] }, { client: A }).rows.length, 1);
  });
  test('a file without transaction types cannot be checked', () => {
    const c = check({ lots: [sold(SALE.FLEXI)], flows: [flow(CLIENT_A, SALE.FLEXI, [2026, 6, 1], null, 60, 600)] });
    assert.deepEqual([c.fileHasTypes, c.leftOut.unknownType], [false, 1]);
  });
  test('two sales of a day in the file, the scheme sold in two folios, are one sale', () => {
    const c = check({ lots: [sold(SALE.FLEXI), sold(SALE.FLEXI)], flows: [redeemed(SALE.FLEXI), redeemed(SALE.FLEXI)] });
    assert.deepEqual(c.rows.map((r) => [r.outcome, r.report?.rows, r.file?.rows, r.file?.units]), [['agrees', 2, 2, 20]]);
  });
});

describe('the report’s own list', () => {
  test('totals per investor and scheme; a merger is counted apart and in no figure', () => {
    const report = parseLots(everyResultBook().lots, {}, xlsx);
    const by = new Map(salesPerScheme(reportSales(report)).map((g) => [`${g.investor} ${g.scheme}`, g]));
    const blue = by.get(`${CLIENT_A} ${SALE.BLUE}`)!;
    // 15 May: 15,840 less 10,000 and 2,500; 20 Oct: 5 units at 140 less 100: 700 less 500
    assert.deepEqual([blue.sales, blue.units, blue.amount, blue.cost, blue.gain, blue.mergers], [2, 125, 16540, 13000, 3540, 0]);
    const old = by.get(`${CLIENT_A} ${SALE.OLD}`)!;
    assert.deepEqual([old.sales, old.mergers, old.units, old.amount, old.gain, old.list.length], [0, 1, null, null, null, 1]);
    const elss = by.get(`${CLIENT_A} ${SALE.ELSS}`)!;
    assert.deepEqual([elss.sales, elss.open, elss.amount], [1, 1, null], 'no total while the question is open');
    const pms = by.get(`${CLIENT_A} ${SALE.PMS}`)!;
    assert.deepEqual([pms.units, pms.amount, pms.gain], [null, 500000, 100000], 'units not stated stay not known');
  });
  test('the total of no sale is not known, not 0', () => {
    assert.deepEqual(salesTotal([]), { sales: 0, units: null, amount: null, cost: null, gain: null, open: 0, mergers: 0 });
  });
  test('a gain that the units and prices do not give is named with its row; a rounding is not', () => {
    // 100 units, 100 to 132: 3,200. The first row states 3,300; the second 3,200.90 (within Rs 1.32, 0.01% of the amount).
    const lot = lotMaker();
    const report = parseLots([
      lot(SALE.BLUE, [2026, 5, 15], 100, [2024, 1, 10], 100, 132, { over: { realised: 3300, ltcg: 3300 } }),
      lot(SALE.FLEXI, [2026, 5, 15], 100, [2024, 1, 10], 100, 132, { over: { realised: 3200.9, ltcg: 3200.9 } }),
    ], {}, xlsx);
    assert.deepEqual(gainOffOf(report.lots), [{ row: report.lots[0]!.at.row, worked: 3200, stated: 3300 }]);
  });
  test('the review’s investors come from the reader', () => {
    assert.deepEqual(REVIEW.clients.map((x) => x.id), [A, B]);
  });
});
