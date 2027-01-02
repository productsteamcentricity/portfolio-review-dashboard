// covers: E-42 E-43 E-154
// CR-0074 (D482; the owner, 30 Dec 2026: "Tax calculation and rebalancing should always be done on number of units"): the units of
// the one purchase without a price are the rest of the units on file (engine/tax/units-rest.ts), and every reader takes the same lots.
// Invented names, amounts and dates.
//
// THE BOOK WORKED BY HAND (tests/helpers/plan-tax-book.ts REST_BOOK), as on 30 Sep 2026, an equity fund (long term after 12 months):
//   10 Jan 2024  purchase   Rs 10,00,000 at Rs 100          10,000 units
//   1 Mar 2026   switch-in  Rs 15,00,000, no price          the rest: 20,000 on file + 0 sold - 10,000 = 10,000 units, Rs 150 a unit
//   on file      20,000 units, invested Rs 25,00,000, worth Rs 32,00,000: Rs 160 a unit
//   price        150 is between 100 / 1.25 = 80 and 160 x 1.25 = 200;  cost 10,00,000 + 15,00,000 = 25,00,000, as invested
//   long term    bought 10 Jan 2024, held since 10 Jan 2025 for more than 12 months: 10,000 x 160 = 16,00,000, gain 6,00,000
//   short term   bought 1 Mar 2026, 12 months only on 1 Mar 2027:                    10,000 x 160 = 16,00,000, gain 1,00,000
//   tax, whole   (6,00,000 - 1,25,000) x 12.5% = 59,375;  1,00,000 x 20% = 20,000;  79,375;  with 4% cess 82,550
//   tax, half    10,000 units are the whole first purchase: 59,375;  with cess 61,750
// On value, as before CR-0074: every rupee of cost worth Rs 1.28: long 12,80,000 (gain 2,80,000), short 19,20,000 (gain 4,20,000);
// whole 19,375 + 84,000 = 1,03,375, with cess 1,07,510; half 19,375 + 14,000 = 33,375, with cess 34,710.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { DayNumber } from '../../../app/src/model/value.ts';
import type { TaxPositionRecord } from '../../../app/src/engine/tax/lots.ts';
import { planTaxOfReview, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { planTaxDetail } from '../../../app/src/views/plan-tax-detail.ts';
import { buildTaxVM, NO_TAX, taxOfReview, type TaxVM } from '../../../app/src/views/tax-vm.ts';
import { taxLotsOf } from '../../../app/src/ui/store.ts';
import { capitalGainsOf } from '../../../app/src/ui/cg-views.ts';
import { dateCell, fundRow } from '../../fixtures/make-irr-files.ts';
import { lotMaker, SALE } from '../../fixtures/make-cg-sales.ts';
import { statementBytes, toLotSpec } from '../../fixtures/make-cg-tax-lots.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { AS_ON, flow, hold, TAB_BOOK, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { FIR, KINDS_BOOK, PLAN_TAX_BOOK, REST_BOOK, REST_FUND, VALUE_BOOK } from '../../helpers/plan-tax-book.ts';
import { STAGES_BOOK } from '../../helpers/plan-stages-book.ts';

const day = (y: number, m: number, d: number): DayNumber => ymdToDay(y, m, d)!;
const near = (a: number | null | undefined, b: number, what: string): void => { assert.ok(a !== null && a !== undefined && Math.abs(a - b) < 0.01, `${what}: ${String(a)} is not ${b}`); };
const MF = 'Mutual Funds', F = REST_FUND;
type Row = ReturnType<typeof flow>;
type Ymd = [number, number, number];
const buy = (d: Ymd, px: number | null, amt: number, type = 'Purchase'): Row => flow(FIR, F, d, type, px, -amt);
const sale = (d: Ymd, px: number | null, amt: number, type = 'Redemption'): Row => flow(FIR, F, d, type, px, amt);
const fund = (units: number | null, invested: number, mv: number): TabBook['book'][number] => hold(FIR, F, 'Mid Cap Fund', 'Equity', MF, units, invested, mv);

function lotsOf(b: TabBook) {
  const s = tabStore(b).get();
  return taxOfReview(s.review!, s.irr.loaded!.irr, AS_ON, NO_TAX).holdings.lots;
}
const records = (b: TabBook): TaxPositionRecord[] => { const l = lotsOf(b); return [...l.positions, ...l.unreconciled, ...l.unmapped]; };
const only = (b: TabBook): TaxPositionRecord => { const r = records(b); assert.equal(r.length, 1); return r[0]!; };
const lots = (r: TaxPositionRecord): Array<[number, number, string]> => r.lotDetail.map((l) => [l.day, Math.round(l.units * 1e6) / 1e6, l.bucket]);
/** The first purchase of the book by hand in a tenth of its size (1,000 units at 100), and the switch-in of 1,50,000. */
const FIRST = buy([2024, 1, 10], 100, 100000), IN = buy([2026, 3, 1], null, 150000, 'Switch In');
const stays = (b: TabBook, why: TaxPositionRecord['restWhy'], what: string): TaxPositionRecord => {
  const r = only(b);
  assert.deepEqual([r.ledger, r.unitsRest, r.restWhy], ['rupees', undefined, why], what);
  return r;
};

describe('the book worked by hand', () => {
  test('two lots in units, each at its own price, and its own term', () => {
    const r = only(REST_BOOK);
    assert.deepEqual([r.status, r.ledger, r.pxGap, r.viaSwitchIn, r.baseUnits, r.fifoUnits], ['ok', 'units', false, false, 20000, 20000]);
    assert.deepEqual([r.unitsRest?.day, r.unitsRest?.units, r.unitsRest?.price], [day(2026, 3, 1), 10000, 150]);
    assert.deepEqual(lots(r), [[day(2024, 1, 10), 10000, 'long'], [day(2026, 3, 1), 10000, 'short']]);
    near(r.lt.cmv, 1600000, 'long value'); near(r.lt.gain, 600000, 'long gain');
    near(r.st.cmv, 1600000, 'short value'); near(r.st.gain, 100000, 'short gain');
  });
  const plan = (part: number): Extract<PlanTaxVM, { kind: 'tax' }> => {
    const s = tabStore(REST_BOOK).get(), review = s.review!;
    const changes = review.holdings.map((h) => ({ holdingId: h.id, before: 320000000, after: 320000000 * (1 - part) }));
    const vm = planTaxOfReview(review, s.irr.loaded!.irr, null, NO_TAX, changes);
    assert.ok(vm.kind === 'tax');
    return vm;
  };
  test('the tax of a plan: all sold 82,550, half sold 61,750, on units, and said', () => {
    for (const [part, lt, st, tax] of [[1, 600000, 100000, 82550], [0.5, 600000, 0, 61750]] as const) {
      const vm = plan(part), [x] = vm.engine.sales, t = vm.engine.clients[0]!.total;
      assert.deepEqual([x!.inUnits, x!.unitsRest, x!.valueWhy, x!.units], [true, true, null, 20000 * part]);
      near(x!.lt.gain, lt, 'long'); near(x!.st.value === 0 ? 0 : x!.st.gain, st, 'short');
      near(t.kind === 'value' ? t.v : null, tax, 'tax with cess');
      const how = vm.paragraphs.find((p) => p.id === 'how')!.text;
      assert.ok(how.includes(` One purchase of 1 holding sold has no price on file, so its units are worked out as the rest of the units on file, taking the transactions file as complete: ${F} (`), how);
      assert.ok(!how.includes('worked on value') && !how.includes('approximate'), how);
      assert.equal(planTaxDetail(vm).sales[0]!.wayText, 'Worked on units; one purchase has no price on file: its units are worked out as the rest of the units on file, taking the transactions file as complete');
    }
  });
  const tab = (b: TabBook): Extract<TaxVM, { kind: 'tax' }> => { const s = tabStore(b).get(), vm = buildTaxVM(s.review!, s.irr.loaded!.irr, null, NO_TAX, 'family'); assert.ok(vm.kind === 'tax'); return vm; };
  test('the tax tab and the slide of its holdings say it once; the unit columns are filled', () => {
    const vm = tab(REST_BOOK);
    assert.deepEqual(vm.notes.filter((n) => /rest of the units on file/.test(n)), [`One purchase of 1 holding carries no price in the IRR sheet (${F}), so its units were worked out as the rest of the units on file: the units in the base file, plus all units sold, less the units of the other purchases. This takes the IRR sheet as complete: units it does not show, such as a bonus, would be counted in this purchase.`]);
    assert.ok(vm.deck.detailFoot.includes('One purchase of 1 holding has no price on file: its units are worked out as the rest of the units on file, taking the transactions file as complete.'));
    assert.equal(vm.deck.viaNoPrice, '');
    assert.ok(vm.holdings[0]!.units !== '\u2014' && vm.holdings[0]!.lotRows.every((l) => l.units !== '\u2014'));
  });
  test('two holdings: one sentence, each named once', () => {
    const G = 'Sample Rho Flexi Cap Fund - Regular Plan - Growth', again = REST_BOOK.flows.map((r) => r.map((c) => (c === F ? G : c)));
    const vm = tab({ book: [...REST_BOOK.book, { ...REST_BOOK.book[0]!, name: G }], flows: [...REST_BOOK.flows, ...again] });
    assert.ok(vm.notes.some((n) => n.startsWith(`One purchase of each of 2 holdings carries no price in the IRR sheet (${F}; ${G}), so its units`)), vm.notes.join('\n'));
  });
  test('W-340: one purchase shared by two distributors of a fund is said to be one', () => {
    const b = REST_BOOK.book[0]!, half = { ...b, units: b.units! / 2, invested: b.invested / 2, mv: b.mv / 2 };
    const vm = tab({ book: [half, { ...half, dist: 'Sample Distributor 2' }], flows: REST_BOOK.flows });
    assert.ok(vm.notes.some((n) => n.startsWith(`One purchase shared by 2 holdings carries no price in the IRR sheet (${F}), so its units`)), vm.notes.join('\n'));
    assert.ok(vm.deck.detailFoot.includes('One purchase shared by 2 holdings has no price on file: '));
  });
  test('W-340: two purchases held as three holdings are counted as purchases', () => {
    const G = 'Sample Rho Flexi Cap Fund - Regular Plan - Growth', b = REST_BOOK.book[0]!, half = { ...b, units: b.units! / 2, invested: b.invested / 2, mv: b.mv / 2 };
    const again = REST_BOOK.flows.map((r) => r.map((c) => (c === F ? G : c)));
    const vm = tab({ book: [half, { ...half, dist: 'Sample Distributor 2' }, { ...b, name: G }], flows: [...REST_BOOK.flows, ...again] });
    assert.ok(vm.notes.some((n) => n.startsWith(`2 purchases, held as 3 holdings, carry no price in the IRR sheet (${F}; ${G}), so their units`) && n.endsWith('counted in these purchases.')), vm.notes.join('\n'));
    assert.ok(vm.deck.detailFoot.includes('2 purchases, held as 3 holdings, have no price on file: their units'));
  });
  test('where the units cannot be told apart the screen says why the holding stays on value', () => {
    const two = tab({ book: REST_BOOK.book, flows: [flow(FIR, F, [2024, 1, 10], 'Switch In', null, -1000000), REST_BOOK.flows[1]!] });
    assert.ok(two.notes.some((n) => n.includes('could not be worked out as the rest of the units on file (more than one purchase, or a sale, has no price, so the units of each cannot be told apart). 1 holding acquired by switching in is therefore matched on invested value')), two.notes.join('\n'));
    const gap = tab({ book: [fund(4000, 250000, 400000)], flows: [FIRST, IN] });
    assert.ok(gap.notes.some((n) => n.includes('(the IRR sheet may not show every purchase, bonus or split of the holding)')), gap.notes.join('\n'));
  });
});

describe('the units of the purchase: units on file, plus the units sold, less the other purchases', () => {
  test('a sale before the switch-in and one after it, first in, first out', () => {
    // 1,000 u at 100; 200 u sold at 130 on 1 Jun 2025 (26,000); the switch-in; 100 u sold at 155 on 1 Jul 2026 (15,500). On file
    // 1,700 u: 1,700 + 300 - 1,000 = 1,000 u at 150. Open: 700 u of the first purchase (cost 70,000) and the 1,000 u (1,50,000).
    const r = only({ book: [fund(1700, 220000, 272000)], flows: [FIRST, sale([2025, 6, 1], 130, 26000), IN, sale([2026, 7, 1], 155, 15500)] });
    near(r.unitsRest?.units, 1000, 'units');
    assert.deepEqual(lots(r), [[day(2024, 1, 10), 700, 'long'], [day(2026, 3, 1), 1000, 'short']]);
    near(r.lt.gain, 700 * 160 - 70000, 'long 42,000'); near(r.st.gain, 10000, 'short');
  });
  test('the switch-in is the older purchase: the sale takes its units first', () => {
    // switch-in 1 Mar 2023 of 1,00,000, 1,000 u at 120 (1,20,000) on 1 Feb 2026, 400 u sold at 150 (60,000). On file 1,600 u:
    // 1,600 + 400 - 1,000 = 1,000 u at 100. Open: 600 u of the switch-in (60,000) and 1,000 u (1,20,000) = 1,80,000.
    const r = only({ book: [fund(1600, 180000, 256000)], flows: [buy([2023, 3, 1], null, 100000, 'Switch In'), buy([2026, 2, 1], 120, 120000), sale([2026, 5, 1], 150, 60000)] });
    assert.deepEqual(lots(r), [[day(2023, 3, 1), 600, 'long'], [day(2026, 2, 1), 1000, 'short']]);
    near(r.lt.gain, 36000, 'long'); near(r.st.gain, 40000, 'short');
  });
  test('the only purchase: every unit on file is its own, whatever the price has done since', () => {
    // 1,000 u for 50,000 on 1 Mar 2019, worth 300 a unit today: nothing to compare the price with, and the cost agrees.
    const r = only({ book: [fund(1000, 50000, 300000)], flows: [buy([2019, 3, 1], null, 50000, 'Switch In')] });
    assert.deepEqual([r.ledger, r.unitsRest?.price, r.lots], ['units', 50, 1]);
    near(r.lt.gain, 250000, 'gain, as on value');
  });
  test('stamp duty: the amount over the units is the cost of a unit, a little above the NAV', () => {
    // 1,50,000 with duty of 7.50 (0.005%) at a NAV of 150: 999.95 u, so 150.0075 a unit; on file 1,999.95 u.
    const r = only({ book: [fund(1999.95, 250000, 319992)], flows: [FIRST, IN] });
    near(r.unitsRest?.units, 999.95, 'units'); near(r.unitsRest?.price, 150.0075, 'price');
    near(r.st.gain, 999.95 * 160 - 150000, 'the duty stays in the cost');
  });
  test('bought before 1 Feb 2018: kept on its actual cost and counted, as any other lot', () => {
    const r = only({ book: [fund(2000, 210000, 320000)], flows: [buy([2017, 12, 1], null, 100000, 'Switch In'), buy([2018, 6, 1], 110, 110000)] });
    assert.deepEqual([r.ledger, r.gfLots, r.lotDetail.map((l) => l.grandfathered)], ['units', 1, [true, false]]);
    near(r.lotDetail[0]!.cost, 100000, 'actual cost');
  });
  test('a debt fund bought on both sides of 1 Apr 2023: each part has its own units', () => {
    // 1,000 u at 10 on 1 Mar 2022 and a switch-in of 12,000 on 1 May 2024: 1,000 u at 12; worth 14 a unit.
    const B = 'Sample Xi Corporate Bond Fund - Regular Plan - Growth';
    const rs = records({ book: [hold(FIR, B, 'Corporate Bond Fund', 'Debt', MF, 2000, 22000, 28000)], flows: [flow(FIR, B, [2022, 3, 1], 'Purchase', 10, -10000), flow(FIR, B, [2024, 5, 1], 'Switch In', null, -12000)] });
    assert.deepEqual(rs.map((r) => [r.splitPart, r.baseUnits, r.unitsRest?.units]).sort(), [['from-2023', 1000, 1000], ['pre-2023', 1000, 1000]]);
  });
  test('the price of the other scheme of the switch is never read', () => {
    // part of another fund is switched out the same day at 50 a unit; this fund's purchase is still 1,50,000 / 1,000 u = 150
    const O = 'Sample Rho Flexi Cap Fund - Regular Plan - Growth';
    const rs = records({ book: [fund(2000, 250000, 320000), hold(FIR, O, 'Flexi Cap Fund', 'Equity', MF, 1000, 40000, 50000)],
      flows: [FIRST, flow(FIR, O, [2022, 1, 5], 'Purchase', 40, -160000), flow(FIR, O, [2026, 3, 1], 'Switch Out', 50, 150000), IN] });
    assert.equal(rs.find((r) => r.instrumentName === F)!.unitsRest?.price, 150);
  });
  const row = (folio: string, d: Ymd, type: string, px: number | null, amt: number) => fundRow(FIR, F, folio, 'Equity', dateCell(...d), type, null, px, -amt, null);
  test('folios that tell two holdings apart: each has its own rest', () => {
    const rs = records({ book: [hold(FIR, F, 'Mid Cap Fund', 'Equity', MF, 2000, 250000, 320000, { folio: 'F1', dist: 'Sample Distributor 1' }), hold(FIR, F, 'Mid Cap Fund', 'Equity', MF, 500, 50000, 80000, { folio: 'F2', dist: 'Sample Distributor 2' })],
      flows: [row('F1', [2024, 1, 10], 'Purchase', 100, 100000), row('F1', [2026, 3, 1], 'Switch In', null, 150000), row('F2', [2024, 1, 10], 'Purchase', 100, 50000)] });
    assert.deepEqual(rs.map((r) => [r.ledger, r.apportioned, r.unitsRest?.units]), [['units', false, 1000], ['units', false, undefined]]);
  });
  test('two distributors and no folio: one rest for the fund, shared by units (OD-15)', () => {
    // 1,500 and 500 units on file: 2,000 - 1,000 = 1,000 u at 150; each holding has 3/4 and 1/4 of both lots
    const of = (dist: string, u: number) => hold(FIR, F, 'Mid Cap Fund', 'Equity', MF, u, u * 125, u * 160, { dist });
    const rs = records({ book: [of('Sample Distributor 1', 1500), of('Sample Distributor 2', 500)], flows: [FIRST, IN] });
    assert.deepEqual(rs.map((r) => [r.ledger, r.apportioned, r.unitsRest?.units, lots(r).map((l) => l[1])]), [['units', true, 1000, [750, 750]], ['units', true, 1000, [250, 250]]]);
  });
});

describe('where the units cannot be known the value ledger stays', () => {
  test('two purchases without a price; a sale without a price', () => {
    stays({ book: [fund(2000, 250000, 320000)], flows: [buy([2024, 1, 10], null, 100000), IN] }, 'several', 'two');
    assert.equal(only({ book: [fund(1800, 230000, 288000)], flows: [FIRST, sale([2025, 6, 1], null, 20000), IN] }).unitsRest, undefined);
  });
  test('units bought before the file begins are never given to the switch-in', () => {
    // 1,000 u at 90 in 2021 are not in the file: the rest would be 2,000 u at 75; the price is too low, and 90,000 of the cost is missing
    assert.equal(only({ book: [fund(3000, 340000, 480000)], flows: [FIRST, IN] }).unitsRest, undefined);
    // 100 u at 90: the rest, 1,100 u at 136, would pass on its price; the cost, 9,000 short of 2,59,000 (3.5%), does not
    assert.equal(only({ book: [fund(2100, 259000, 336000)], flows: [FIRST, IN] }).unitsRest, undefined);
    // the missing units were sold since (1,000 u at 130): the sale reaches the purchases on file, and the cost no longer agrees
    assert.equal(only({ book: [fund(2000, 250000, 320000)], flows: [FIRST, sale([2025, 6, 1], 130, 130000), IN] }).unitsRest, undefined);
    // a sale of more units than were held then
    assert.equal(only({ book: [fund(2000, 250000, 320000)], flows: [sale([2023, 6, 1], 100, 10000), FIRST, IN] }).unitsRest, undefined);
  });
  test('a bonus or a split that is not in the file: the price is out of reason', () => {
    // one for one: 4,000 units on file, the rest 3,000 u at 50, below 100 / 1.25
    assert.equal(only({ book: [fund(4000, 250000, 320000)], flows: [FIRST, IN] }).restWhy, 'price');
  });
  test('a fund held for long: the price is compared with the rows nearest in date, not with the lowest of all years', () => {
    // 10,000 u at 50 in 2016, one for one in 2019 that is not in the file, 10,000 u switched in at 250 in 2026, worth 260 now: 30,000 u on
    // file, the rest 20,000 u at 125. That is above 50 / 1.25 and the cost agrees, but half a year before a unit is worth 260.
    const long: Ymd = [2016, 3, 1], r = only({ book: [fund(30000, 3000000, 7800000)], flows: [buy(long, 50, 500000), buy([2026, 3, 1], null, 2500000, 'Switch In')] });
    assert.deepEqual([r.ledger, r.unitsRest, r.restWhy], ['rupees', undefined, 'price']);
    // the same fund with no bonus: 20,000 u on file, the rest 10,000 u at 250
    const ok = only({ book: [fund(20000, 3000000, 5200000)], flows: [buy(long, 50, 500000), buy([2026, 3, 1], null, 2500000, 'Switch In')] });
    near(ok.unitsRest?.price, 250, 'price'); near(ok.lt.gain, 2100000, 'long'); near(ok.st.gain, 100000, 'short');
    // the switch-in is the old purchase, 10,000 u at 50, and the only other price is 250: below 250 / 1.25, so it stays on value as before.
    // It is a complete book refused, on purpose: without the floor many more incomplete ones pass (CR-0074).
    assert.equal(only({ book: [fund(20000, 3000000, 5200000)], flows: [buy(long, null, 500000, 'Switch In'), buy([2026, 3, 1], 250, 2500000)] }).restWhy, 'price');
  });
  test('a row of a type that is not known, such as a dividend reinvestment; a bonus row in the file', () => {
    stays({ book: [fund(2010, 250000, 321600)], flows: [FIRST, IN, buy([2026, 4, 1], 150, 1500, 'Dividend Reinvest')] }, 'incomplete', 'reinvestment');
    assert.deepEqual([only({ book: [fund(2100, 250000, 336000)], flows: [FIRST, IN, buy([2026, 4, 1], 150, 15000, 'Bonus')] })].map((r) => [r.unreconciledKind, r.unitsRest]), [['bonusRow', undefined]]);
  });
  test('fewer units on file than the other purchases', () => {
    assert.equal(only({ book: [fund(900, 250000, 144000)], flows: [FIRST, IN] }).restWhy, 'price');
  });
  test('a share: a bonus or a split is common and often not in the file', () => {
    const X = 'Sample Industries Ltd';
    const r = only({ book: [hold(FIR, X, 'Direct Equity', 'Equity', 'Equity', 200, 25000, 32000, { amc: '' })], flows: [flow(FIR, X, [2024, 1, 10], 'Buy', 100, -10000), flow(FIR, X, [2026, 3, 1], 'Buy', null, -15000)] });
    assert.deepEqual([r.ledger, r.restWhy], ['rupees', 'share']);
  });
  test('no units on file: on value as before, with no reason of this rule', () => {
    assert.deepEqual([only({ book: [fund(null, 250000, 320000)], flows: [FIRST, IN] })].map((r) => [r.ledger, r.pxGap, r.restWhy]), [['rupees', false, undefined]]);
  });
});

describe('what the rule does not touch', () => {
  test('books without such a purchase: no record has the rule or its reason', () => {
    for (const b of [TAB_BOOK, PLAN_TAX_BOOK, KINDS_BOOK, STAGES_BOOK]) for (const r of records(b)) assert.ok(r.unitsRest === undefined && (b === TAB_BOOK || r.restWhy === undefined), r.instrumentName);
    assert.ok(records(VALUE_BOOK).every((r) => r.unitsRest === undefined), 'two switch-ins without a price');
  });
  test('the capital gains report beside it (CR-0069): the lots are the same with and without it', () => {
    const s = tabStore(REST_BOOK), key = (): string => JSON.stringify(taxLotsOf(s.get()));
    const before = key();
    const lot = lotMaker();
    s.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: statementBytes([lot(SALE.FLEXI, [2026, 6, 15], 1000, [2024, 5, 2], 5000, 5100, { category: 'Flexi Cap Funds', client: FIR })].map(toLotSpec), loadSheetJS()) });
    s.dispatch({ type: 'cg-accept' });
    assert.equal(s.get().cg.error, null);
    assert.ok(capitalGainsOf(s.get()));
    assert.equal(key(), before);
  });
});
