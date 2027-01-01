// covers: DA-12 E-43 U-35
// CR-0066: the workbook's sheet "Tax of the plan": the figures of the slide Cost and Tax Impact in rupees with the slide's own
// figure beside each, every sale with the units sold and the purchase lots those units are taken from, each investor's gains by
// tax class after the set-off, what is left out with its reason, and how the estimate is made. On the synthetic books of
// tests/helpers/plan-tax-book.ts (the record CR-0063 works the first by hand). Invented names and figures.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { dayToExcelSerial, ymdToDay } from '../../../app/src/engine/dates.ts';
import type { PlanChange } from '../../../app/src/engine/tax/plan-tax.ts';
import type { CellSpec } from '../../../app/src/exports/xlsx/spec.ts';
import { PLAN_TAX_SHEET, PLAN_TAX_SHEET_HEADS, PLAN_TAX_TABLES, planTaxSheet, planTaxSheetRows } from '../../../app/src/exports/xlsx/sheets/plan-tax.ts';
import { PLAN_TAX, noPlanTax, planTaxOfReview, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_MONEY, planTaxPrinted } from '../../../app/src/views/plan-tax-detail.ts';
import { NO_TAX } from '../../../app/src/views/tax-vm.ts';
import { tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { DUNE, FUND, KIND, KINDS_BOOK, KINDS_SALES, KNOWN, ONE, PLAN_TAX_BOOK, REST_BOOK, REST_FUND, SALES, STEP, STEP_BOOK, STEP_SALES, TWO } from '../../helpers/plan-tax-book.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const H = PLAN_TAX_SHEET_HEADS, T = PLAN_TAX_TABLES;
const at = (head: typeof H[number]): number => H.indexOf(head);
const v = (c: CellSpec | undefined): string | number | null => (c === null || c === undefined ? null : c.kind === 'fx' ? c.cached : c.v);
const fmt = (c: CellSpec | undefined): string | undefined => (c === null || c === undefined ? undefined : c.style?.fmt);
const near = (a: unknown, b: number, what: string): void => { assert.ok(typeof a === 'number' && Math.abs(a - b) < 0.006, `${what}: ${String(a)} is not ${b}`); };
const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;

function vmOf(book: TabBook = PLAN_TAX_BOOK, sales: ReadonlyArray<readonly [string, number]> = SALES, withFile = true): PlanTaxVM {
  const s = tabStore(book).get();
  const review = s.review!;
  const changes: PlanChange[] = review.holdings.map((h) => {
    const before = Math.round((h.cmv.kind === 'value' ? h.cmv.v : 0) * 1e9);
    const part = sales.find(([name]) => name === h.instrumentName)?.[1] ?? 0;
    return { holdingId: h.id, before, after: before - Math.round((before * part) / 10000) };
  });
  return planTaxOfReview(review, withFile ? s.irr.loaded!.irr : null, null as never, NO_TAX, changes);
}
const table = (rows: CellSpec[][], name: string): CellSpec[][] => rows.filter((r) => v(r[0]) === name);

describe('the sheet "Tax of the plan"', () => {
  const vm = vmOf() as On;
  const rows = planTaxSheetRows(vm);
  test('its name, its one row of headings, and the tables in order with a blank row between', () => {
    assert.equal(PLAN_TAX_SHEET, 'Tax of the plan');
    const sheet = planTaxSheet(vm);
    assert.deepEqual([sheet.name, sheet.columns.map((c) => c.header), sheet.freeze, sheet.filter], [PLAN_TAX_SHEET, [...H], { rows: 1, cols: 0 }, false]);
    assert.ok(sheet.rows.every((r) => r.length === 0 || r.length === H.length), 'every row is blank or as wide as the headings');
    const order = rows.map((r) => (r.length === 0 ? '' : v(r[0]) as string)).filter((x, i, xs) => x !== xs[i - 1]);
    assert.deepEqual(order, [T.investor, '', T.pools, '', T.sales, '', T.leftOut, '', T.note]);
  });
  test('by investor: each figure of the slide in rupees, and beside it the figure as the slide prints it', () => {
    const own = (label: string): Array<[unknown, unknown, unknown, unknown]> => table(rows, T.investor).filter((r) => v(r[at('Investor')]) === label).map((r) => [v(r[at('Line')]), v(r[at('Amount (₹)')]), v(r[at('On the slide (₹ Lakh)')]), v(r[at('Rate %')])]);
    const k = KNOWN.one, L = PLAN_TAX_DETAIL.investorLines;
    assert.deepEqual(own(ONE), [
      [L.redeemed, k.redeemed, 172, null], [L.ltGains, k.ltGains, 64, null], [L.stGains, k.stGains, 5, null], [L.lossUsed, k.lossUsed, 3, null], [L.lossUnused, 0, null, null],
      [L.exemptionUsed, k.exemption, 1.25, null], [L.slabGain, k.slab, 2, null], [L.tax, k.tax, 7.84, null], [L.surcharge, k.surcharge, null, 10], [L.cess, k.cess, null, 4],
      [L.extra, k.surcharge + k.cess, 1.13, null], [L.taxTotal, k.total, 8.97, null],
    ]);
    assert.deepEqual(own(PLAN_TAX.totalLabel).map((r) => [r[0], r[1], r[2]]).filter((r) => r[0] === L.tax || r[0] === L.taxTotal || r[0] === L.redeemed),
      [[L.redeemed, KNOWN.family.redeemed, 212.5], [L.tax, KNOWN.family.tax, 9.04], [L.taxTotal, KNOWN.family.total, 10.21]]);
    // the slide's figure is the printed one to the hundredth, whatever the investor
    const printed = planTaxPrinted(vm);
    for (const p of printed) for (const key of PLAN_TAX_MONEY) {
      const row = table(rows, T.investor).find((r) => v(r[at('Investor')]) === p.row.label && v(r[at('Line')]) === L[key])!;
      assert.equal(v(row[at('On the slide (₹ Lakh)')]), p.at[key] === null ? null : (p.at[key] as number) / 100, `${p.row.label} ${key}`);
    }
  });
  test('a sale: the units sold at the value of a unit, its long-term part, then the purchases the units are taken from', () => {
    const own = table(rows, T.sales).filter((r) => v(r[at('Fund')]) === FUND.flexi);
    assert.deepEqual(own.map((r) => v(r[at('Line')])), ['Sale', 'Sale: the long-term part', 'Purchase taken', 'Purchase taken']);
    const [sale, part, a, b] = own as [CellSpec[], CellSpec[], CellSpec[], CellSpec[]];
    assert.deepEqual([v(sale[at('Investor')]), v(sale[at('Units')]), v(sale[at('Value a unit (₹)')]), v(sale[at('Value (₹)')]), v(sale[at('Gain (₹)')]), v(sale[at('Note')])], [ONE, 240000, 50, 12000000, null, PLAN_TAX_DETAIL.onUnits]);
    assert.deepEqual([v(part[at('Units')]), v(part[at('Value (₹)')]), v(part[at('Gain (₹)')]), v(part[at('Term')]), v(part[at('Tax class')])], [240000, 12000000, 6400000, 'Long term', v(a[at('Tax class')])]);
    const lot = (r: CellSpec[]): unknown[] => ['Bought on', 'Units', 'Cost a unit (₹)', 'Value a unit (₹)', 'Cost (₹)', 'Value (₹)', 'Gain (₹)', 'Term'].map((h) => v(r[at(h as typeof H[number])]));
    assert.deepEqual(lot(a), [dayToExcelSerial(day(2021, 6, 15) as never), 200000, 20, 50, 4000000, 10000000, 6000000, 'Long term']);
    assert.deepEqual(lot(b), [dayToExcelSerial(day(2024, 11, 20) as never), 40000, 40, 50, 1600000, 2000000, 400000, 'Long term']);
    assert.ok(typeof v(a[at('Tax class')]) === 'string');
    assert.deepEqual([fmt(a[at('Bought on')]), fmt(a[at('Units')]), fmt(a[at('Cost (₹)')]), fmt(sale[at('Units')])], ['date', 'units', 'money', 'units']);
  });
  test('the purchases of a sale add up to its parts, and the parts that close at a gain to the investor\'s gains', () => {
    const sales = table(rows, T.sales);
    for (const [label, k] of [[ONE, KNOWN.one], [TWO, KNOWN.two]] as const) {
      const own = sales.filter((r) => v(r[at('Investor')]) === label);
      const sum = (line: string, col: typeof H[number], pick: (x: number) => number = (x) => x): number => own.filter((r) => v(r[at('Line')]) === line).reduce((s, r) => s + pick((v(r[at(col)]) as number | null) ?? 0), 0);
      near(sum('Sale', 'Value (₹)'), k.redeemed, `${label}: the sales are the value redeemed`);
      near(sum('Sale: the long-term part', 'Gain (₹)', (x) => Math.max(0, x)), k.ltGains, `${label}: long-term gains`);
      near(sum('Sale: the short-term part', 'Gain (₹)', (x) => Math.max(0, x)), k.stGains, `${label}: short-term gains`);
      near(sum('Purchase taken', 'Gain (₹)'), sum('Sale: the long-term part', 'Gain (₹)') + sum('Sale: the short-term part', 'Gain (₹)'), `${label}: the purchases add up to the parts`);
      // the parts that close at a loss are the investor's losses: those set off and those not
      const line = (name: string): number => v(table(rows, T.investor).find((r) => v(r[at('Investor')]) === label && v(r[at('Line')]) === name)![at('Amount (₹)')]) as number;
      const L = PLAN_TAX_DETAIL.investorLines;
      near(-(sum('Sale: the long-term part', 'Gain (₹)', (x) => Math.min(0, x)) + sum('Sale: the short-term part', 'Gain (₹)', (x) => Math.min(0, x))), line(L.lossUsed) + line(L.lossUnused), `${label}: losses`);
      // a sale that is in no figure has no purchase under it: the purchases are the units of the other sales
      const worked = own.filter((r) => v(r[at('Line')]) === 'Sale' && !String(v(r[at('Note')])).startsWith(PLAN_TAX_DETAIL.leftOut));
      near(sum('Purchase taken', 'Units'), worked.reduce((s, r) => s + (v(r[at('Units')]) as number), 0), `${label}: the units of the purchases are the units sold`);
    }
  });
  test('a sale that is in no figure: its value, the reason, and no purchase under it', () => {
    const own = table(rows, T.sales).filter((r) => v(r[at('Fund')]) === FUND.focused);
    assert.deepEqual(own.map((r) => [v(r[at('Line')]), v(r[at('Value (₹)')]), v(r[at('Note')])]), [['Sale', 700000, 'Not in the gains and the tax: the transactions on file do not account for the units held. The whole holding is sold.']]);
  });
  test('the gains by tax class: before losses, what the set-off leaves to tax, the rate; the slab rate in words', () => {
    const own = table(rows, T.pools).filter((r) => v(r[at('Investor')]) === ONE);
    near(own.filter((r) => v(r[at('Term')]) === 'Long term').reduce((s, r) => s + (v(r[at('Gain (₹)')]) as number), 0), KNOWN.one.ltGains, 'long-term gains');
    const slab = own.find((r) => v(r[at('Rate %')]) === null)!;
    assert.deepEqual([v(slab[at('Term')]), v(slab[at('Amount (₹)')]), v(slab[at('Note')])], ['Short term', KNOWN.one.slab, 'slab rate']);
    assert.ok(own.filter((r) => v(r[at('Rate %')]) !== null).every((r) => [12.5, 20].includes(v(r[at('Rate %')]) as number)));
  });
  test('what is left out, each thing once in the slide\'s own sentence; then how the estimate is made, paragraph by paragraph, and the footnote', () => {
    assert.deepEqual(table(rows, T.leftOut).map((r) => v(r[1])), vm.leftOut.map((x) => x.long));
    const notes = table(rows, T.note).map((r) => v(r[1]) as string);
    assert.deepEqual(notes.slice(0, vm.paragraphs.length + vm.foot.length), [...vm.paragraphs.map((p) => `${p.lead} ${p.text}`), ...vm.foot]);
    assert.match(notes.at(-1)!, /^The lines "By investor" give each figure of the slide Cost and Tax Impact in rupees/);
  });
});

describe('a part sale to the thousandth of a unit, by hand: the oldest purchase whole, then 1.820 units of the next, in two terms', () => {
  // Investor Two's mid cap fund: 50,000 units worth Rs 27,50,000, Rs 55 a unit; 40,000 bought at Rs 25 on 10 Feb 2022, 10,000 at Rs 50 on
  // 5 May 2026. The plan sells Rs 22,00,100.10 of it, which is 40,001.820 units. Oldest first: the 40,000 of 2022 (long term: cost
  // 10,00,000, value 22,00,000, gain 12,00,000), then 1.820 of 2026 (short term: cost 91.00, value 100.10, gain 9.10).
  // Beside it investor One sells 75% of the flexi cap fund (2,40,000 units: 2,00,000 of 2021 and 40,000 of 2024, gain 64,00,000).
  const s = tabStore(PLAN_TAX_BOOK).get(), review = s.review!;
  const held = (name: string) => review.holdings.find((h) => h.instrumentName === name)!;
  const vm = planTaxOfReview(review, s.irr.loaded!.irr, null as never, NO_TAX, [
    { holdingId: held(FUND.flexi).id, before: 1_600_000_000, after: 400_000_000 }, { holdingId: held(FUND.mid).id, before: 275_000_000, after: 275_000_000 - 220_010_010 },
  ]) as On;
  const rows = planTaxSheetRows(vm), sales = table(rows, T.sales);
  const cells = (r: CellSpec[], heads: ReadonlyArray<typeof H[number]>): unknown[] => heads.map((h) => v(r[at(h)]));
  const LOT = ['Bought on', 'Units', 'Cost a unit (₹)', 'Value a unit (₹)', 'Cost (₹)', 'Value (₹)', 'Gain (₹)', 'Term', 'Tax class'] as const;
  test('the sale with its units, its two parts, and its two purchases in the order they are taken', () => {
    const own = sales.filter((r) => v(r[at('Fund')]) === FUND.mid);
    assert.deepEqual(own.map((r) => v(r[at('Line')])), ['Sale', 'Sale: the long-term part', 'Sale: the short-term part', 'Purchase taken', 'Purchase taken']);
    const [sale, long, short, a, b] = own as [CellSpec[], CellSpec[], CellSpec[], CellSpec[], CellSpec[]];
    assert.deepEqual(cells(sale, ['Investor', 'Units', 'Value a unit (₹)', 'Value (₹)', 'Note']), [TWO, 40001.82, 55, 2200100.1, PLAN_TAX_DETAIL.onUnits]);
    assert.deepEqual(cells(long, ['Units', 'Value (₹)', 'Gain (₹)', 'Term', 'Tax class']), [40000, 2200000, 1200000, 'Long term', 'Equity Mutual Funds']);
    assert.deepEqual(cells(short, ['Units', 'Value (₹)', 'Gain (₹)', 'Term', 'Tax class']), [1.82, 100.1, 9.1, 'Short term', 'Equity Mutual Funds']);
    assert.deepEqual(cells(a, LOT), [dayToExcelSerial(day(2022, 2, 10) as never), 40000, 25, 55, 1000000, 2200000, 1200000, 'Long term', 'Equity Mutual Funds']);
    assert.deepEqual(cells(b, LOT), [dayToExcelSerial(day(2026, 5, 5) as never), 1.82, 50, 55, 91, 100.1, 9.1, 'Short term', 'Equity Mutual Funds']);
    // units to three decimals, money to the paisa, the day as a date: the house formats of the workbook
    assert.deepEqual([fmt(sale[at('Units')]), fmt(b[at('Units')]), fmt(b[at('Cost (₹)')]), fmt(b[at('Value (₹)')]), fmt(b[at('Gain (₹)')]), fmt(b[at('Bought on')])], ['units', 'units', 'money', 'money', 'money', 'date']);
  });
  test('the purchases add up to the sale, the sales to the investor, and the investors to the family', () => {
    const L = PLAN_TAX_DETAIL.investorLines;
    const line = (who: string, name: string): number => v(table(rows, T.investor).find((r) => v(r[at('Investor')]) === who && v(r[at('Line')]) === name)![at('Amount (₹)')]) as number;
    const sum = (rs: CellSpec[][], col: typeof H[number]): number => rs.reduce((a, r) => a + ((v(r[at(col)]) as number | null) ?? 0), 0);
    for (const [who, fund] of [[ONE, FUND.flexi], [TWO, FUND.mid]] as const) {
      const own = sales.filter((r) => v(r[at('Fund')]) === fund), of = (name: string): CellSpec[][] => own.filter((r) => v(r[at('Line')]) === name);
      const parts = [...of('Sale: the long-term part'), ...of('Sale: the short-term part')];
      // the purchases are the sale: its units and its value; and its parts: their gain
      near(sum(of('Purchase taken'), 'Units'), sum(of('Sale'), 'Units'), `${who}: units`);
      near(sum(of('Purchase taken'), 'Value (₹)'), sum(of('Sale'), 'Value (₹)'), `${who}: value`);
      near(sum(of('Purchase taken'), 'Gain (₹)'), sum(parts, 'Gain (₹)'), `${who}: gain`);
      for (const p of of('Purchase taken')) near(v(p[at('Gain (₹)')]), (v(p[at('Units')]) as number) * ((v(p[at('Value a unit (₹)')]) as number) - (v(p[at('Cost a unit (₹)')]) as number)), `${who}: a purchase is its units at the value of a unit less its own cost of a unit`);
      // the investor's one sale is his row
      near(line(who, L.redeemed), sum(of('Sale'), 'Value (₹)'), `${who}: value redeemed`);
      near(line(who, L.ltGains), sum(of('Sale: the long-term part'), 'Gain (₹)'), `${who}: long-term gains`);
      near(line(who, L.stGains), sum(of('Sale: the short-term part'), 'Gain (₹)'), `${who}: short-term gains`);
    }
    // by hand. One: (64,00,000 - 1,25,000) x 12.5% = 7,84,375; surcharge 10% (gains above Rs 50 lakh) 78,437.50; cess 4% 34,512.50.
    // Two: (12,00,000 - 1,25,000) x 12.5% = 1,34,375, + 9.10 x 20% = 1.82; no surcharge; cess 4% of 1,34,376.82 = 5,375.07.
    assert.deepEqual([L.redeemed, L.ltGains, L.stGains, L.exemptionUsed, L.tax, L.surcharge, L.cess, L.taxTotal].map((name) => line(ONE, name)), [12000000, 6400000, 0, 125000, 784375, 78437.5, 34512.5, 897325]);
    assert.deepEqual([L.redeemed, L.ltGains, L.stGains, L.exemptionUsed, L.tax, L.surcharge, L.cess, L.taxTotal].map((name) => line(TWO, name)), [2200100.1, 1200000, 9.1, 125000, 134376.82, 0, 5375.07, 139751.89]);
    // the family is the two added up, line by line
    for (const name of Object.values(L)) near(line(PLAN_TAX.totalLabel, name), line(ONE, name) + line(TWO, name), `the family: ${name}`);
  });
});

describe('D487, the fourth book: a share in whole units, and a holding the plan keeps in rupees for its large unit', () => {
  // tests/helpers/plan-tax-book.ts works the book by hand: a quarter of 40 shares worth Rs 6,250 each; three quarters of 8 units worth
  // Rs 2,50,000 each, of which 0.001 is worth Rs 250
  const vm = vmOf(STEP_BOOK, STEP_SALES) as On;
  const rows = planTaxSheetRows(vm), sales = table(rows, T.sales);
  const cells = (r: CellSpec[], heads: ReadonlyArray<typeof H[number]>): unknown[] => heads.map((h) => v(r[at(h)]));
  const LOT = ['Bought on', 'Units', 'Cost a unit (₹)', 'Value a unit (₹)', 'Cost (₹)', 'Value (₹)', 'Gain (₹)', 'Term', 'Tax class'] as const;
  const serial = (y: number, m: number, d: number): number => dayToExcelSerial(day(y, m, d) as never);
  test('the share: 10 whole shares at Rs 6,250, and the purchase they are taken from', () => {
    const own = sales.filter((r) => v(r[at('Fund')]) === STEP.share);
    assert.deepEqual(own.map((r) => v(r[at('Line')])), ['Sale', 'Sale: the long-term part', 'Purchase taken']);
    assert.deepEqual(cells(own[0]!, ['Investor', 'Units', 'Value a unit (₹)', 'Value (₹)', 'Note']), [DUNE, 10, 6250, 62500, PLAN_TAX_DETAIL.onUnits]);
    assert.deepEqual(cells(own[2]!, LOT), [serial(2023, 11, 20), 10, 1000, 6250, 10000, 62500, 52500, 'Long term', 'Listed Equity Shares']);
  });
  test('the large unit: worked on value under its own reason, no units in its rows; its two purchases, in two terms, add up to the sale', () => {
    const own = sales.filter((r) => v(r[at('Fund')]) === STEP.big);
    assert.deepEqual(own.map((r) => v(r[at('Line')])), ['Sale', 'Sale: the long-term part', 'Sale: the short-term part', 'Purchase taken', 'Purchase taken']);
    assert.deepEqual(cells(own[0]!, ['Units', 'Value a unit (₹)', 'Value (₹)', 'Note']), [null, null, 1500000, 'Worked on value: 0.001 unit is worth more than ₹100']);
    assert.deepEqual(own.slice(1, 3).map((r) => cells(r, ['Units', 'Value (₹)', 'Gain (₹)', 'Term'])), [[null, 1000000, 600000, 'Long term'], [null, 500000, 100000, 'Short term']]);
    assert.deepEqual(own.slice(3).map((r) => cells(r, LOT)), [
      [serial(2022, 2, 1), null, null, null, 400000, 1000000, 600000, 'Long term', 'Equity Mutual Funds'],
      [serial(2026, 5, 5), null, null, null, 400000, 500000, 100000, 'Short term', 'Equity Mutual Funds']]);
    near(own.slice(3).reduce((s, r) => s + (v(r[at('Value (₹)')]) as number), 0), v(own[0]![at('Value (₹)')]) as number, 'the purchases add up to the sale');
  });
  test('the note says the whole unit and the reason in the slide\'s own sentence', () => {
    const notes = table(rows, T.note).map((r) => v(r[1]) as string);
    assert.deepEqual(notes.slice(0, vm.paragraphs.length), vm.paragraphs.map((p) => `${p.lead} ${p.text}`));
    assert.ok(notes.some((x) => x.includes(`to the nearest 0.001 unit, or whole unit for what trades on an exchange, taken from the oldest units first, as if the whole plan were carried out on that day. 1 holding sold is worked on value: 0.001 unit is worth more than ₹100 (${STEP.big} (₹15.00 L)).`)));
  });
});

describe('the second book: a holding with no cost, units in lock-in, a purchase before 1 Feb 2018', () => {
  const vm = vmOf(KINDS_BOOK, KINDS_SALES) as On;
  const sales = table(planTaxSheetRows(vm), T.sales);
  const of = (name: string): CellSpec[][] => sales.filter((r) => v(r[at('Fund')]) === name);
  test('no cost on file: the purchase has no cost and no gain, never a gain of its whole value', () => {
    const lot = of(KIND.noCost).find((r) => v(r[at('Line')]) === 'Purchase taken')!;
    assert.deepEqual([v(lot[at('Cost a unit (₹)')]), v(lot[at('Cost (₹)')]), v(lot[at('Gain (₹)')]), v(lot[at('Value a unit (₹)')])], [null, null, null, 800]);
  });
  test('units in lock-in are listed and marked as in no figure; a purchase before 1 Feb 2018 is marked', () => {
    assert.deepEqual(of(KIND.elss).filter((r) => v(r[at('Line')]) === 'Purchase taken').map((r) => v(r[at('Term')])), ['Long term', 'In lock-in: in no figure']);
    assert.deepEqual(of(KIND.old).filter((r) => v(r[at('Line')]) === 'Purchase taken').map((r) => v(r[at('Note')])), [PLAN_TAX_DETAIL.old]);
  });
});

describe('where there is no figure', () => {
  test('the plan sells and the transactions file is not loaded: no sheet is made of it, and the cause is at hand for the Read Me', () => {
    const vm = vmOf(PLAN_TAX_BOOK, SALES, false);
    assert.deepEqual([vm.kind, vm.kind === 'none' ? vm.why : null], ['none', noPlanTax('file').why]);
    assert.equal(noPlanTax('file').why, 'the transactions file is not loaded');
    // each cause reads on after "Tax of the plan: " and is the one its sentence under Portfolio Actions gives
    for (const k of ['file', 'date', 'lots', 'rules', 'rulesMissing'] as const) assert.equal(noPlanTax(k).line, `Tax on the sales: not assessed, as ${noPlanTax(k).why}.`, k);
  });
});

describe('CR-0074: one purchase without a price, its units the rest of the units on file', () => {
  test('the sale has units on every line, says how they were worked out, and so does the note', () => {
    const rows = planTaxSheetRows(vmOf(REST_BOOK, [[REST_FUND, 10000]]) as On), own = table(rows, T.sales).filter((r) => v(r[at('Fund')]) === REST_FUND);
    assert.equal(v(own[0]![at('Note')]), `${PLAN_TAX_DETAIL.onUnitsRest}. ${PLAN_TAX_DETAIL.whole}`);
    // by hand (tests/helpers/plan-tax-book.ts): 10,000 units at 100 and 10,000 at 150, worth 160 a unit
    assert.deepEqual(own.filter((r) => v(r[at('Line')]) === 'Purchase taken').map((r) => ['Units', 'Cost a unit (\u20b9)', 'Gain (\u20b9)', 'Term'].map((h) => v(r[at(h as typeof H[number])]))), [[10000, 100, 600000, 'Long term'], [10000, 150, 100000, 'Short term']]);
    assert.ok(table(rows, T.note).some((r) => r.some((c) => /One purchase of 1 holding sold has no price on file, so its units are worked out as the rest of the units on file/.test(String(v(c))))));
  });
});
