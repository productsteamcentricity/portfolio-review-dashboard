// covers: DA-12 E-43 E-154
// CR-0063 (D457): the tax of a rebalancing plan (engine/tax/plan-tax.ts): each sale takes its holding's oldest lots first, the
// engine's own set-off and Sec 198 exemption run per investor on the lots sold, and surcharge and cess follow by the rule table.
// Every figure is checked against the hand-worked answers of the synthetic book (tests/helpers/plan-tax-book.ts; the record
// docs/change-requests/CR-0063-deck-tax-impact.md works them step by step). Invented names, amounts and dates.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { planRulesOpen, planSaleSold, planTax, poolCategory, takeOldestFirst, takeOldestFirstByValue, type PlanChange, type PlanTax } from '../../../app/src/engine/tax/plan-tax.ts';
import { roundUnits, unitsOfAmount, valuePerUnit } from '../../../app/src/engine/plan-units.ts';
import { SURCHARGE_BANDS, TAX_RULES_V1, surchargeBandFor, surchargeCapFor } from '../../../app/src/engine/tax/rules.ts';
import { PLAN_TAX, noPlanTax, planMoney, planRate, planTaxActionsNote, planTaxOfReview, planTaxPlace, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { buildTaxVM, clientKeyOf, NO_TAX, TAX_GRANDFATHER_NOTE, type TaxChoice } from '../../../app/src/views/tax-vm.ts';
import type { LotDetail } from '../../../app/src/engine/tax/lots.ts';
import { flow, hold, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { FUND, KIND, KINDS_BOOK, KINDS_SALES, KNOWN, ONE, PLAN_TAX_BOOK, SALES, sell, TWO, VALUE, VALUE_BOOK, VALUE_SALES } from '../../helpers/plan-tax-book.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
const near = (a: number | null | undefined, b: number, what: string): void => { assert.ok(a !== null && a !== undefined && Math.abs(a - b) < 0.01, `${what}: ${String(a)} is not ${b}`); };
const valueOf = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? v.v as number : null);

/** The book in the store with its transactions file, and what a plan of `sales` does to each holding, in paise. */
function setup(book: TabBook = PLAN_TAX_BOOK, sales: ReadonlyArray<readonly [string, number]> = SALES) {
  const s = tabStore(book).get();
  const review = s.review!, irr = s.irr.loaded!.irr;
  const changes: PlanChange[] = review.holdings.map((h) => {
    const before = Math.round((h.cmv.kind === 'value' ? h.cmv.v : 0) * 1e9);
    const part = sales.find(([name]) => name === h.instrumentName)?.[1] ?? 0;
    return { holdingId: h.id, before, after: before - Math.round((before * part) / 10000) };
  });
  const run = (choice: TaxChoice = NO_TAX, withFile = true, valuationDay: number | null = null): PlanTaxVM => planTaxOfReview(review, withFile ? irr : null, valuationDay as never, choice, changes);
  const client = (t: PlanTax, label: string) => t.clients.find((c) => c.clientLabel === label)!;
  return { review, irr, changes, run, client };
}

describe('a sale takes a number of units, the oldest lots first (the owner, 30 Dec 2026: the tax is worked on the number of units)', () => {
  const lot = (d: number, units: number, value: number, cost: number | null, bucket: LotDetail['bucket'] = 'long'): LotDetail & { cls: string } => ({ day: d, units, bucket, value, cost, grandfathered: false, cls: 'Sample class' });
  // Rs 50 a unit: 200 units bought at Rs 20, 80 at Rs 40, 40 at Rs 45
  const lots = [lot(day(2026, 3, 10), 40, 2000, 1800, 'short'), lot(day(2021, 6, 15), 200, 10000, 4000), lot(day(2024, 11, 20), 80, 4000, 3200)];
  test('240 units: the oldest lot whole, then 40 units of the next; the newest is not touched', () => {
    const taken = takeOldestFirst(lots, 240, false);
    assert.deepEqual(taken.map((l) => [l.day, l.units, l.share, l.value, l.cost, l.gain, l.term]), [
      [day(2021, 6, 15), 200, 1, 10000, 4000, 6000, 'long'], [day(2024, 11, 20), 40, 0.5, 2000, 1600, 400, 'long'],
    ]);
  });
  test('the gain of a lot is the units taken times the value of a unit less the lot\'s own cost of a unit', () => {
    const [l] = takeOldestFirst([lot(day(2024, 11, 20), 80, 4000, 3200)], 12.345, false);
    near(l!.units, 12.345, 'units'); near(l!.value, 12.345 * 50, 'value: 617.25'); near(l!.cost, 12.345 * 40, 'cost: 493.80'); near(l!.gain, 12.345 * (50 - 40), 'gain: 123.45');
    assert.equal(l!.gain, l!.value - (l!.cost as number), 'value less cost, to the last digit');
  });
  test('a holding sold whole gives every unit of every lot, whatever number of units is passed', () => {
    assert.deepEqual(takeOldestFirst(lots, 319.999, true).map((l) => [l.units, l.share]), [[200, 1], [80, 1], [40, 1]]);
    assert.deepEqual(takeOldestFirst(lots, 320, false).map((l) => l.share), [1, 1, 1], 'and so does a sale of every unit');
    assert.deepEqual(takeOldestFirst(lots, 0, false), [], 'no unit sold, no lot');
  });
  test('a lot with no cost on file has no gain, never a gain of its whole value', () => {
    assert.deepEqual(takeOldestFirst([lot(day(2022, 1, 1), 10, 500, null)], 5, false).map((l) => [l.value, l.cost, l.gain]), [[250, null, null]]);
  });
  test('a holding kept in rupees (no units on file) is taken by value, as before: its "units" are rupees of cost', () => {
    const taken = takeOldestFirstByValue(lots, 12000, false);
    assert.deepEqual(taken.map((l) => [l.day, l.units, l.share, l.value, l.cost, l.gain, l.term]), [
      [day(2021, 6, 15), 200, 1, 10000, 4000, 6000, 'long'], [day(2024, 11, 20), 40, 0.5, 2000, 1600, 400, 'long'],
    ]);
    assert.deepEqual(takeOldestFirstByValue(lots, 15999.99, true).map((l) => l.share), [1, 1, 1]);
    assert.deepEqual(takeOldestFirstByValue([lot(day(2022, 1, 1), 10, 500, null)], 250, false).map((l) => [l.value, l.cost, l.gain]), [[250, null, null]]);
  });
});

describe('worked on units, every figure stays within the value of 0.001 unit a sale of the same sale worked on its amount', () => {
  const lot = (d: number, units: number, per: number, cost: number): LotDetail & { cls: string } => ({ day: d, units, bucket: 'long', value: units * per, cost, grandfathered: false, cls: 'Sample class' });
  // awkward on purpose: Rs 81.37 a unit; 246.678 units in three lots bought at about Rs 56.70, Rs 77.31 and Rs 90.25 a unit (the last at a loss)
  const PER = 81.37;
  const lots = [lot(day(2021, 6, 15), 123.457, PER, 7000), lot(day(2023, 2, 1), 78.9, PER, 6100), lot(day(2025, 8, 20), 44.321, PER, 4000)];
  const held = 246.678;
  const sum = (xs: readonly number[]): number => xs.reduce((a, x) => a + x, 0);
  test('the value sold within the value of half a thousandth of a unit; the gain within the value of a thousandth', () => {
    for (const rupees of [0.03, 100, 5000.55, 10045.67, 12345.67, 16000, 16467.9, 20000, 20071.5]) {
      const units = Math.min(held, roundUnits(rupees / PER));
      const byUnits = takeOldestFirst(lots, units, false), byValue = takeOldestFirstByValue(lots, rupees, false);
      const value = sum(byUnits.map((l) => l.value)), gain = sum(byUnits.map((l) => l.gain as number));
      near(sum(byUnits.map((l) => l.units)), units, `Rs ${rupees}: the units taken are the units sold`);
      near(value, units * PER, `Rs ${rupees}: the value sold is the units at the value of a unit`);
      assert.ok(Math.abs(value - rupees) <= 0.0005 * PER + 1e-9, `Rs ${rupees}: ${value} is within the value of half a thousandth of a unit`);
      assert.ok(Math.abs(gain - sum(byValue.map((l) => l.gain as number))) <= 0.001 * PER, `Rs ${rupees}: the gain ${gain} is within the value of a thousandth of a unit of the gain worked on the amount`);
    }
  });
  test('an amount that is a whole number of thousandths of a unit gives the same lots either way', () => {
    const rupees = 150.5 * PER; // 150.500 units: the first lot whole and 27.043 units of the second
    const byUnits = takeOldestFirst(lots, 150.5, false), byValue = takeOldestFirstByValue(lots, rupees, false);
    assert.deepEqual(byUnits.map((l) => l.day), byValue.map((l) => l.day));
    byUnits.forEach((l, i) => { near(l.units, byValue[i]!.units, 'units'); near(l.value, byValue[i]!.value, 'value'); near(l.gain, byValue[i]!.gain as number, 'gain'); });
    near(byUnits[1]!.units, 27.043, 'of the second lot');
  });
});

describe('the surcharge bands and the cap (rules.ts)', () => {
  test('nil up to Rs 50 lakh, then 10%, 15%, 25% and 37%, each above its own amount', () => {
    const at = (income: number): number | string => { const b = surchargeBandFor(2026, income); return b.status === 'ok' ? b.rate : b.status; };
    assert.deepEqual([0, 5_000_000, 5_000_000.5, 10_000_000, 10_000_001, 20_000_001, 50_000_001].map(at), [0, 0, 0.1, 0.1, 0.15, 0.25, 0.37]);
    assert.deepEqual(SURCHARGE_BANDS.map((y) => [y.fyFrom, y.fyTo]), [[2023, 2026]]);
  });
  test('a year without a row has no band: nothing is assumed', () => {
    assert.equal(surchargeBandFor(2027, 9_000_000).status, 'outside-table');
    assert.equal(surchargeBandFor(2022, 9_000_000).status, 'outside-table');
  });
  test('each gain pool has the surcharge category of its year, and the cap holds for it; a crypto gain has none', () => {
    const p = (term: 'LT' | 'ST', s198: boolean, rate: number | null = 0.125, noSetOff = false) => ({ term, s198, rate, noSetOff });
    assert.deepEqual([poolCategory(p('LT', true), 2026), poolCategory(p('LT', false), 2026), poolCategory(p('ST', false, 0.2), 2026)], ['s198', 's197', 's196']);
    assert.deepEqual([poolCategory(p('LT', true), 2025), poolCategory(p('LT', false), 2025), poolCategory(p('ST', false, 0.2), 2025)], ['s112a', 's112', 's111a']);
    assert.deepEqual([poolCategory(p('ST', false, null), 2026), poolCategory(p('ST', false, 0.3, true), 2026)], [null, null]);
    for (const k of ['s196', 's197', 's198'] as const) assert.deepEqual(surchargeCapFor(TAX_RULES_V1, 2026, k), { status: 'capped', cap: 0.15 });
  });
});

describe('the plan of the synthetic book, against the answers worked by hand', () => {
  const { run, client, review } = setup();
  const vm = run() as On;
  const t = vm.engine;
  test('one fund lot by lot: 75% of the flexi cap fund is its oldest lot whole and half of the next', () => {
    assert.equal(vm.kind, 'tax');
    const sale = t.sales.find((s) => s.name === FUND.flexi)!;
    assert.deepEqual([sale.whole, sale.leftOut, sale.inUnits], [false, null, true]);
    near(sale.value, 12_000_000, 'value sold');
    // in units: Rs 1.20 Cr at Rs 50 a unit is 2,40,000 units of the 3,20,000 held
    near(sale.units, 240_000, 'units sold'); near(sale.perUnit, 50, 'the value of a unit');
    const held = review.holdings.find((h) => h.instrumentName === FUND.flexi)!;
    assert.equal(sale.units, unitsOfAmount(held, 1_200_000_000), 'the module\'s units of the plan\'s amount');
    near(valuePerUnit(held), 5000, 'paise a unit');
    // the lots add up to the units on file, at one value a unit
    near(sale.lots.reduce((a, l) => a + l.units, 0), sale.units as number, 'the lots taken are the units sold');
    for (const l of sale.lots) near(l.value / l.units, 50, 'each lot at the value of a unit');
    assert.deepEqual(sale.lots.map((l) => [l.day, l.term, l.share]), [[day(2021, 6, 15), 'long', 1], [day(2024, 11, 20), 'long', 0.5]]);
    const want = [[200_000, 10_000_000, 4_000_000, 6_000_000], [40_000, 2_000_000, 1_600_000, 400_000]];
    sale.lots.forEach((l, i) => { near(l.units, want[i]![0]!, 'units'); near(l.value, want[i]![1]!, 'value'); near(l.cost, want[i]![2]!, 'cost'); near(l.gain, want[i]![3]!, 'gain'); });
    near(sale.lt.gain, 6_400_000, 'long-term gain'); near(sale.st.value, 0, 'no short-term unit is sold');
  });
  test('investor One: the set-off, the exemption, the slab-rate gain apart, the surcharge of the band the gains reach, the cess', () => {
    const c = client(t, ONE), k = KNOWN.one;
    near(c.redeemed, k.redeemed, 'redeemed'); near(c.ltGains, k.ltGains, 'long term'); near(c.stGains, k.stGains, 'short term'); near(c.lossUsed, k.lossUsed, 'loss set off');
    near(c.exemptionUsed, k.exemption, 'exemption'); near(c.slabGain, k.slab, 'slab-rate gain'); near(c.lossUnused, 0, 'no loss left');
    near(valueOf(c.tax), k.tax, 'tax'); near(valueOf(c.surcharge), k.surcharge, 'surcharge'); near(valueOf(c.cess), k.cess, 'cess'); near(valueOf(c.total), k.total, 'total');
    assert.deepEqual(c.step, { income: k.income, bandRate: k.rate, rate: k.rate, cap: 0.15, cessRate: 0.04, entered: null });
    near(c.leftOutValue, 0, 'nothing left out');
  });
  test('investor Two: a long-term loss against long-term gains only, no surcharge under the first band, one holding left out with its value', () => {
    const c = client(t, TWO), k = KNOWN.two;
    near(c.redeemed, k.redeemed, 'redeemed'); near(c.ltGains, k.ltGains, 'long term'); near(c.stGains, k.stGains, 'short term'); near(c.lossUsed, k.lossUsed, 'loss set off');
    near(c.exemptionUsed, k.exemption, 'exemption'); near(c.slabGain, k.slab, 'no slab-rate gain');
    near(valueOf(c.tax), k.tax, 'tax'); near(valueOf(c.surcharge), k.surcharge, 'surcharge'); near(valueOf(c.cess), k.cess, 'cess'); near(valueOf(c.total), k.total, 'total');
    assert.deepEqual([c.step!.income, c.step!.bandRate, c.step!.rate], [k.income, k.rate, k.rate]);
    near(c.leftOutValue, k.leftOut, 'left out');
    // with the kind of the gap: the transactions file holds no purchase of the fund
    assert.deepEqual(t.leftOut.map((s) => [s.name, s.leftOut, s.gap, s.value, s.lots.length]), [[FUND.focused, 'not-reconciled', 'noLots', 700_000, 0]]);
    assert.ok(c.total.kind === 'value' && c.total.coverage !== undefined && c.total.coverage < 1, 'the figure is marked as covering a part');
  });
  test('the family is the investors added up, never one set-off across them', () => {
    const k = KNOWN.family;
    near(t.family.redeemed, k.redeemed, 'redeemed'); near(valueOf(t.family.tax), k.tax, 'tax'); near(valueOf(t.family.surcharge), k.surcharge, 'surcharge');
    near(valueOf(t.family.cess), k.cess, 'cess'); near(valueOf(t.family.total), k.total, 'total');
    // pooled, the loss of Two would have met a gain of One: the sum of the two set-offs is not the set-off of the sum
    near(t.family.lossUsed, KNOWN.one.lossUsed + KNOWN.two.lossUsed, 'losses set off');
    assert.equal(t.clients.length, review.clients.length);
  });
  test('the view-model: a row an investor and the total, the sentence under Portfolio Actions, the figure for the Review Snapshot', () => {
    assert.deepEqual(vm.rows.map((r) => [r.label, r.total, r.taxTotal, r.tax, r.extra]), [[ONE, false, 897325, 784375, 112950], [TWO, false, 124150, 119375, 4775]]);
    assert.deepEqual([vm.all.label, vm.all.total, vm.all.taxTotal, vm.all.redeemed], [PLAN_TAX.totalLabel, true, 1021475, 21250000]);
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, on units, oldest first: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate. Exit load: not assessed.');
    assert.deepEqual(vm.headline, { taxTotal: 1021475, tax: 903750, text: 'Estimated tax on the sales, on units, oldest first: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate.', partial: true, nextStep: 'Tax on the sales, as estimated: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate.' });
    // what the estimate leaves out is said first
    assert.deepEqual(vm.paragraphs.map((p) => p.id), ['left-out', 'how', 'surcharge', 'slab', 'outside']);
    const said = vm.paragraphs.map((p) => p.text).join('\n');
    assert.equal(vm.way, PLAN_TAX.onUnits);
    assert.equal(vm.foot[0], 'Estimates at the values of 30 Sep 2026, worked on the number of units sold, oldest first, on purchase lots rebuilt from the transactions on file.');
    for (const part of ['Each sale is worked on the number of units sold: the amount of the plan at the value of one unit on 30 Sep 2026, to the nearest 0.001 unit, taken from the oldest units first, as if the whole plan were carried out on that day.', 'long term 12.5%, short term 20%', 'short term at the slab rate', 'above ₹1,25,000 a person a year', 'none of it is taken as used so far this year',
      'Surcharge is taken by the size of these gains alone, after losses and before the exemption (nil up to ₹50 lakh, 10% above ₹50 lakh, 15% above ₹1 crore', '10% for Sample Investor One, nil for Sample Investor Two', 'raise it to the 15% cap', 'Cess of 4%', 'Marginal relief is not applied',
      'Gains of ₹2.00 L are taxed at the investor\'s slab rate and are not included in the tax figure. A loss is set first against the gain taxed highest, with the slab rate taken as 30%.', 'Gains are shown before losses', `${FUND.focused} (${TWO}, ₹7.00 L)`, 'Exit load on the sales is not assessed', 'resident individual']) assert.ok(said.includes(part), part);
    assert.ok(!/IRR|base file|PARTIAL|NOT AVAILABLE|harvest/i.test(`${said}\n${vm.actionsNote}\n${vm.foot.join(' ')}`), 'a client\'s words: no file name and no engine word');
  });
});

describe('the entries and the inputs decide the figure, and nothing is assumed in their place', () => {
  test('the exemption already used this year is section 7\'s entry: less of it is applied, and the words say which amount', () => {
    const { run, client, review } = setup();
    const one = review.clients.find((c) => c.label === ONE)!;
    const vm = run({ slab: {}, used: { [clientKeyOf(one.id)]: 100_000 } }) as On;
    const c = client(vm.engine, ONE);
    near(c.exemptionUsed, 25_000, 'what is left of the exemption'); near(valueOf(c.tax), (6_400_000 - 25_000) * 0.125, 'tax');
    assert.match(vm.paragraphs.find((p) => p.id === 'how')!.text, /used already this year, as entered: Sample Investor One ₹1,00,000, Sample Investor Two ₹0\./);
  });
  test('the slab rate entered in section 7 orders the set-off: under the long-term rate, the short-term loss meets the long-term gain first', () => {
    const { run, client, review } = setup();
    const one = review.clients.find((c) => c.label === ONE)!;
    const vm = run({ slab: { [clientKeyOf(one.id)]: 10 }, used: {} }) as On, c = client(vm.engine, ONE);
    near(c.lossUsed, 300_000, 'the same loss is used'); near(c.slabGain, 500_000, 'the whole slab-rate gain is left');
    near(valueOf(c.tax), (6_400_000 - 300_000 - 125_000) * 0.125, 'tax');
    assert.equal(vm.paragraphs.find((p) => p.id === 'slab')!.text, 'Gains of ₹5.00 L are taxed at the investor\'s slab rate and are not included in the tax figure. A loss is set first against the gain taxed highest, with the slab rate taken as 10%, as entered.');
    // the row still follows: gains, less the losses set off, the exemption and the gains left at the slab rate, is what is taxed
    const r = vm.rows[0]!;
    near(r.ltGains! + r.stGains! - r.lossUsed! - r.exemptionUsed! - r.slabGain!, 6_400_000 - 300_000 - 125_000, 'the amount taxed at 12.5%');
  });
  test('gains above Rs 1 crore: the band says 37%, the cap on capital gains holds the surcharge at 15%', () => {
    const big: TabBook = {
      book: PLAN_TAX_BOOK.book.map((r) => (r.name === FUND.flexi ? { ...r, units: r.units! * 10, invested: r.invested * 10, mv: r.mv * 10 } : r)),
      flows: PLAN_TAX_BOOK.flows.map((f) => (f[2] === FUND.flexi ? f.map((x, i) => (i === f.length - 2 && typeof x === 'number' ? x * 10 : x)) : f)),
    };
    const { run, client } = setup(big);
    const vm = run() as On, c = client(vm.engine, ONE);
    const tax = (64_000_000 - 125_000) * 0.125;
    near(valueOf(c.tax), tax, 'tax'); assert.deepEqual([c.step!.bandRate, c.step!.rate], [0.37, 0.15]);
    near(valueOf(c.surcharge), tax * 0.15, 'surcharge at the cap'); near(valueOf(c.cess), tax * 1.15 * 0.04, 'cess'); near(valueOf(c.total), tax * 1.15 * 1.04, 'total');
    assert.match(vm.paragraphs.find((p) => p.id === 'surcharge')!.text, /here 15% for Sample Investor One, nil for Sample Investor Two\)/);
  });
  test('without the transactions file there is no figure: one line says what is missing, the picker what to load', () => {
    const vm = setup().run(NO_TAX, false);
    assert.deepEqual(vm, noPlanTax('file'));
    assert.equal(vm.kind === 'none' && vm.actionsNote, 'Tax on the sales: not assessed, as the transactions file is not loaded. Exit load: not assessed.');
    assert.match(vm.kind === 'none' ? vm.reason : '', /^Load the transactions file in section 1/);
  });
  test('a plan that sells nothing has no tax, and says so; a plan whose every sale is of a holding without lots is not assessed', () => {
    assert.deepEqual(setup(PLAN_TAX_BOOK, []).run(), noPlanTax('sale'));
    assert.equal(noPlanTax('sale').actionsNote, 'No holding is sold, so no tax or exit load arises.');
    assert.deepEqual(setup(PLAN_TAX_BOOK, [[FUND.focused, 10000]]).run(), noPlanTax('lots'));
  });
  test('one investor alone: his row is the whole of it, no total row', () => {
    const vm = setup(PLAN_TAX_BOOK, SALES.filter(([n]) => n === FUND.mid || n === FUND.value)).run() as On;
    assert.deepEqual([vm.rows.length, vm.all === vm.rows[0], vm.all.total, vm.all.label], [1, true, false, TWO]);
    near(vm.all.taxTotal, KNOWN.two.total, 'the same tax without the holding left out');
    assert.equal(vm.headline.partial, false);
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, on units, oldest first: ₹1.24 L with surcharge and cess. Exit load: not assessed.');
  });
  test('a loss no gain of the plan takes is carried, said in words, and gives no tax', () => {
    const vm = setup(PLAN_TAX_BOOK, [[FUND.value, 10000]]).run() as On;
    assert.deepEqual([vm.all.ltGains, vm.all.stGains, vm.all.lossUsed], [0, 0, 0], 'no gain, so no loss is set off'); near(vm.all.tax, 0, 'no tax'); near(vm.all.taxTotal, 0, 'no tax');
    assert.match(vm.paragraphs.at(-1)!.text, /Losses of ₹2\.00 L meet no gain of the plan; whether they can be carried forward is not assessed\.$/);
    // V-256: no empty list of rates, and "nil", never a zero amount
    const how = vm.paragraphs.find((p) => p.id === 'how')!.text;
    assert.ok(!/Rates:/.test(how) && how.includes('The sales realise no gain, so no tax arises on them.'), how);
    assert.ok(vm.paragraphs.every((p) => !/: \.|\(\)|:\s*$/.test(p.text)), 'no empty list in any sentence');
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, on units, oldest first: nil. Exit load: not assessed.');
  });
});

describe('what the estimate leaves out is one list, read by the slide and by the sentence under Portfolio Actions (V-256)', () => {
  const s = setup(KINDS_BOOK, KINDS_SALES);
  const vm = s.run() as On;
  test('the figure by hand, with every kind of thing left out beside it', () => {
    assert.equal(vm.kind, 'tax');
    near(vm.all.tax, 35_000, 'tax'); near(vm.all.taxTotal, 36_400, 'with cess'); near(vm.all.slabGain, 20_000, 'at the slab rate');
    assert.deepEqual(vm.leftOut.map((x) => [x.id, x.short]), [['holdings', '1 holding not assessed'], ['no-cost', '1 holding with no cost on file'], ['locked', 'units in lock-in'], ['slab', 'gains at the slab rate']]);
  });
  test('each thing left out is in the sentence under Portfolio Actions by its short name, and on the slide in its own sentence', () => {
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, on units, oldest first: ₹0.36 L with surcharge and cess, excluding 1 holding not assessed, 1 holding with no cost on file, units in lock-in and gains at the slab rate. Exit load: not assessed.');
    const slide = vm.paragraphs.map((p) => p.text).join('\n');
    for (const x of vm.leftOut) { assert.ok(vm.actionsNote.includes(x.short), x.short); assert.ok(vm.headline.text.includes(x.short), x.short); assert.ok(slide.includes(x.long), x.long); }
    assert.equal(vm.headline.partial, true);
    // the holding with no cost on file is named with its value, as every other holding left out
    assert.ok(slide.includes(`The cost of 1 holding sold, worth ₹8.00 L, is not on file, so its gain is not known and in no figure: ${KIND.noCost} (₹8.00 L).`));
    assert.ok(slide.includes('₹0.15 L of the sales is in units still inside their lock-in'));
    assert.ok(slide.includes(`${KIND.noLots} (₹0.70 L), as the transactions on file do not account for the units held`));
  });
  test('D539: units still inside a lock-in are no part of the value redeemed: it counts what can be sold, and they stand apart', () => {
    // the plan names 19,20,000 in five holdings; the tax saver fund's 100 units of 15 Jan 2024, 15,000, are still in their lock-in
    const t = vm.engine, c = t.clients[0]!;
    near(c.redeemed, 1_905_000, 'what can be sold'); near(c.locked, 15_000, 'in lock-in');
    near(t.family.redeemed, 1_905_000, 'the family'); near(t.family.locked, 15_000, 'the family, in lock-in');
    near(vm.all.redeemed, 1_905_000, 'the row of the slide');
    // of the value redeemed, outside the gains and the tax: the fund with no purchase on file alone (the units in lock-in are no part of it)
    near(c.leftOutValue, 70_000, 'left out of the gains');
    const elss = t.sales.find((x) => x.name === KIND.elss)!;
    assert.deepEqual([planSaleSold(elss), elss.value, elss.other.locked].map(Math.round), [15_000, 30_000, 15_000]);
    // a sale wholly in its lock-in sells nothing, whatever the rounding of the plan's amount leaves; a sale with nothing locked is its amount
    assert.equal(planSaleSold({ value: 360_000, other: { value: 360_000, locked: 359_999.999 } }), 0);
    assert.equal(planSaleSold({ value: 120_000, other: { value: 0, locked: 0 } }), 120_000);
    // the first book has no unit in a lock-in: its figures are as they were
    const first = (setup().run() as On).engine;
    assert.deepEqual([first.family.locked, Math.round(first.family.redeemed)], [0, KNOWN.family.redeemed]);
  });
  test('a book that leaves nothing out has an empty list and no "excluding"', () => {
    const whole = setup(PLAN_TAX_BOOK, SALES.filter(([n]) => n === FUND.mid || n === FUND.value)).run() as On;
    assert.deepEqual(whole.leftOut, []);
    assert.ok(!whole.actionsNote.includes('excluding') && !whole.paragraphs.some((p) => p.id === 'left-out'));
  });
  test('lots bought before 1 Feb 2018: their number and value, and that the tax on them may be overstated, in the tax tab\'s own words', () => {
    const p = vm.paragraphs.find((x) => x.id === 'grandfather')!;
    assert.equal(p.text, `The sales take 1 lot bought before 1 Feb 2018, worth ₹9.00 L. ${TAX_GRANDFATHER_NOTE}`);
    assert.match(TAX_GRANDFATHER_NOTE, /the 31 Jan 2018 grandfathered cost is not applied, so long-term gains and tax on those lots may be overstated\.$/);
    // one text: the tax tab of the same book says the same sentence
    const tab = buildTaxVM(s.review, s.irr, null, NO_TAX, 'family');
    assert.ok(tab.kind === 'tax' && JSON.stringify(tab).includes(TAX_GRANDFATHER_NOTE), 'the tax tab');
    assert.ok(!(setup().run() as On).paragraphs.some((x) => x.id === 'grandfather'), 'no such lot sold, no such paragraph');
  });
});

describe('a holding kept in rupees is worked on value, and the readers say which of the two reasons holds (V-256, the delta)', () => {
  // the third synthetic book (tests/helpers/plan-tax-book.ts VALUE_BOOK, worked by hand there): one fund with no units in the portfolio
  // file, one with its units on file and a switch-in without a price, one on units
  const NU = VALUE.noUnits, SW = VALUE.switched, EQ = VALUE.units, S = VALUE_SALES, D = '30 Sep 2026';
  const UNITS = `Each sale is worked on the number of units sold: the amount of the plan at the value of one unit on ${D}, to the nearest 0.001 unit, taken from the oldest units first, as if the whole plan were carried out on that day.`;
  const BY_VALUE = `The amount of the plan is taken from the oldest purchases first, at the values of ${D}, as if the whole plan were carried out on that day.`;
  const A = `1 holding sold is worked on value: no units on file (${NU} (₹3.00 L)).`;
  const B = `1 holding sold is worked on value: a purchase without a price in the transactions file (a switch-in, as a rule) (${SW} (₹7.50 L)).`;
  // both: ONE sentence names the holdings worked on value, each reason with its own
  const AB = `2 holdings sold are worked on value: no units on file (${NU} (₹3.00 L)); a purchase without a price in the transactions file (a switch-in, as a rule) (${SW} (₹7.50 L)).`;
  const SPLIT = 'For a holding worked on value the split of the gain between long and short term is approximate.';
  const BASIS = 'other income taken as nil for the surcharge; the yearly exemption taken as unused; not tax advice.';
  const how = (vm: On): string => vm.paragraphs.find((p) => p.id === 'how')!.text;
  const said = (vm: On): string[] => [vm.foot.join(' '), vm.actionsNote, ...vm.actionsAlone, ...vm.paragraphs.map((p) => p.text)];
  const of = (...sales: ReadonlyArray<readonly [string, number]>): On => setup(VALUE_BOOK, sales).run() as On;

  test('the words: two reasons, the short clause of the footnote, the caveat on the split', () => {
    assert.deepEqual([PLAN_TAX.onValue, PLAN_TAX.onValueNoPrice, PLAN_TAX.onUnitsShort, PLAN_TAX.onValueSplit],
      ['worked on value: no units on file', 'worked on value: a purchase without a price in the transactions file (a switch-in, as a rule)', 'on units, oldest first', SPLIT]);
  });
  test('the engine tells the two apart: no units on file gives a sale with no units; a switch-in keeps its units and is still worked on value', () => {
    const t = of(S.noUnits, S.switched, S.units).engine;
    const nu = t.sales.find((s) => s.name === NU)!, sw = t.sales.find((s) => s.name === SW)!, eq = t.sales.find((s) => s.name === EQ)!;
    assert.deepEqual([nu.inUnits, nu.units, nu.perUnit, nu.leftOut], [false, null, null, null]);
    assert.deepEqual([sw.inUnits, sw.units, sw.perUnit, sw.leftOut], [false, 2500, 300, null]);
    assert.deepEqual([eq.inUnits, eq.units, eq.perUnit], [true, 1000, 900]);
    assert.deepEqual([nu.valueWhy, sw.valueWhy, eq.valueWhy], ['no-units', 'no-price', null], 'each sale carries its reason');
    const lots = (x: typeof nu) => x.lots.map((l) => [l.term, Math.round(l.value), Math.round(l.cost as number), Math.round(l.gain as number)]);
    // Rs 3,00,000 of the first: its first purchase whole (long term), then a third of the second (short term)
    assert.deepEqual(lots(nu), [['long', 150000, 100000, 50000], ['short', 150000, 100000, 50000]]);
    near(nu.lots[1]!.share, 1 / 3, 'a third of the second purchase');
    // half of the switch-in: Rs 7,50,000 on Rs 5,00,000 of cost, long term
    assert.deepEqual(lots(sw), [['long', 750000, 500000, 250000]]);
  });
  test('both reasons beside a holding on units: each is said of its own holding, on the slide and, in short, without it', () => {
    const vm = of(S.noUnits, S.switched, S.units);
    // long term 50,000 + 2,50,000 + 4,00,000 less 1,25,000 at 12.5% = 71,875; short term 50,000 at 20% = 10,000; cess 4% of 81,875
    near(vm.all.tax, 81_875, 'tax'); near(vm.all.taxTotal, 85_150, 'with cess');
    assert.ok(how(vm).startsWith(`${UNITS} ${AB} ${SPLIT} Rates: `), how(vm));
    assert.equal(how(vm).match(/worked on value:/g)!.length, 1, 'one sentence for the holdings worked on value');
    // the slide ticked: its foot, and the sentence under Portfolio Actions with the shorter clause
    assert.equal(vm.way, PLAN_TAX.onUnits);
    assert.equal(vm.foot[0], `Estimates at the values of ${D}, worked on the number of units sold, oldest first, on purchase lots rebuilt from the transactions on file.`);
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, on units, oldest first: ₹0.85 L with surcharge and cess. Exit load: not assessed.');
    // the slide left out: the short basis counts the holdings worked on value
    assert.deepEqual(vm.actionsAlone, ['Estimated tax on the sales, on units, oldest first: ₹0.85 L with surcharge and cess.', `Basis: 2 holdings worked on value; ${BASIS}`, 'Exit load: not assessed.']);
  });
  test('one reason beside a holding on units: no units on file', () => {
    const vm = of(S.noUnits, S.units);
    // long term 50,000 + 4,00,000 less 1,25,000 at 12.5% = 40,625; short term 50,000 at 20% = 10,000; cess 4% of 50,625
    near(vm.all.tax, 50_625, 'tax'); near(vm.all.taxTotal, 52_650, 'with cess');
    assert.ok(how(vm).startsWith(`${UNITS} ${A} ${SPLIT} Rates: `), how(vm));
    assert.equal(vm.actionsAlone[1], `Basis: 1 holding worked on value; ${BASIS}`);
    assert.ok(!said(vm).some((x) => /without a price|switch-in/.test(x)), 'the other reason is not given');
  });
  test('one reason beside a holding on units: a purchase without a price; "no units on file" is said nowhere', () => {
    const vm = of(S.switched, S.units);
    // long term 2,50,000 + 4,00,000 less 1,25,000 at 12.5% = 65,625; cess 2,625
    near(vm.all.tax, 65_625, 'tax'); near(vm.all.taxTotal, 68_250, 'with cess');
    assert.ok(how(vm).startsWith(`${UNITS} ${B} ${SPLIT} Rates: `), how(vm));
    assert.equal(vm.actionsAlone[1], `Basis: 1 holding worked on value; ${BASIS}`);
    assert.ok(!said(vm).some((x) => /no units on file/.test(x)), 'its units are on file');
  });
  test('alone, no units on file: the foot, the first sentence and the sentence under Portfolio Actions say "on value" with that reason, never "on units"', () => {
    const vm = of(S.noUnits);
    near(vm.all.tax, 10_000, 'the long-term gain is under the exemption; short term 50,000 at 20%'); near(vm.all.taxTotal, 10_400, 'with cess');
    assert.equal(vm.way, 'worked on value, oldest purchase first (no units on file)');
    assert.equal(vm.foot[0], `Estimates at the values of ${D}, worked on value, oldest purchase first (no units on file), on purchase lots rebuilt from the transactions on file.`);
    assert.ok(how(vm).startsWith(`Each sale is worked on value: no units on file. ${BY_VALUE} ${SPLIT} Rates: `), how(vm));
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, worked on value, oldest purchase first (no units on file): ₹0.10 L with surcharge and cess. Exit load: not assessed.');
    // the slide left out: the sentence itself says "on value", so the basis counts nothing
    assert.deepEqual(vm.actionsAlone, ['Estimated tax on the sales, worked on value, oldest purchase first (no units on file): ₹0.10 L with surcharge and cess.', `Basis: ${BASIS}`, 'Exit load: not assessed.']);
    assert.ok(!said(vm).some((x) => /number of units|on units|without a price/.test(x)), 'no word of units where none is on file, and not the other reason');
  });
  test('alone, a purchase without a price: the true reason on the slide, and "no units on file" nowhere', () => {
    const vm = of(S.switched);
    // long term 2,50,000 less 1,25,000 at 12.5% = 15,625; cess 625
    near(vm.all.tax, 15_625, 'tax'); near(vm.all.taxTotal, 16_250, 'with cess');
    assert.equal(vm.way, 'worked on value, oldest purchase first');
    assert.equal(vm.foot[0], `Estimates at the values of ${D}, worked on value, oldest purchase first, on purchase lots rebuilt from the transactions on file.`);
    assert.ok(how(vm).startsWith(`Each sale is worked on value: a purchase without a price in the transactions file (a switch-in, as a rule). ${BY_VALUE} ${SPLIT} Rates: `), how(vm));
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, worked on value, oldest purchase first: ₹0.16 L with surcharge and cess. Exit load: not assessed.');
    assert.deepEqual(vm.actionsAlone, ['Estimated tax on the sales, worked on value, oldest purchase first: ₹0.16 L with surcharge and cess.', `Basis: ${BASIS}`, 'Exit load: not assessed.']);
    assert.ok(!said(vm).some((x) => /no units on file|number of units|on units/.test(x)), 'the fund has its units on file');
  });
  test('both reasons and no holding on units: each named with its own, then how a sale on value is taken', () => {
    const vm = of(S.noUnits, S.switched);
    // long term 50,000 + 2,50,000 less 1,25,000 at 12.5% = 21,875; short term 10,000; cess 4% of 31,875
    near(vm.all.tax, 31_875, 'tax'); near(vm.all.taxTotal, 33_150, 'with cess');
    assert.ok(how(vm).startsWith(`${AB} ${BY_VALUE} ${SPLIT} Rates: `), how(vm));
    assert.equal(vm.way, 'worked on value, oldest purchase first');
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, worked on value, oldest purchase first: ₹0.33 L with surcharge and cess. Exit load: not assessed.');
    assert.equal(vm.actionsAlone[1], `Basis: ${BASIS}`);
  });
  test('a plan on units alone says nothing of value', () => {
    const vm = of(S.units);
    assert.ok(!said(vm).some((x) => /on value|approximate/.test(x)));
    assert.ok(how(vm).startsWith(`${UNITS} Rates: `), how(vm));
  });
});

describe('D460: the figure is never printed without its basis', () => {
  const vm = setup(KINDS_BOOK, KINDS_SALES).run() as On;
  test('the basis in short, for a deck without the slide', () => {
    assert.deepEqual(vm.actionsAlone, [vm.headline.text, 'Basis: other income taken as nil for the surcharge; the yearly exemption taken as unused; tax on units bought before 1 Feb 2018 may be overstated; not tax advice.', 'Exit load: not assessed.']);
    assert.equal((setup().run() as On).actionsAlone[1], 'Basis: other income taken as nil for the surcharge; the yearly exemption taken as unused; not tax advice.');
    const { run, review } = setup(), one = review.clients.find((c) => c.label === ONE)!;
    assert.match((run({ slab: {}, used: { [clientKeyOf(one.id)]: 100_000 } }) as On).actionsAlone[1]!, /the yearly exemption less the amount entered as used;/);
  });
  test('where it is printed: on the slide; without the slide under Portfolio Actions with its basis; with no room for the basis, nowhere', () => {
    const yes = (): boolean => true, no = (): boolean => false;
    assert.deepEqual([planTaxPlace(vm, { slide: true, actions: true }, no), planTaxPlace(vm, { slide: false, actions: true }, yes), planTaxPlace(vm, { slide: false, actions: true }, no), planTaxPlace(vm, { slide: false, actions: false }, yes)], ['slide', 'actions', 'hidden', null]);
    assert.deepEqual([planTaxPlace(noPlanTax('file'), { slide: false, actions: true }, yes), planTaxPlace(undefined, { slide: true, actions: true }, yes)], [null, null]);
    assert.equal(planTaxActionsNote(vm, 'slide'), vm.actionsNote);
    assert.equal(planTaxActionsNote(vm, 'actions'), vm.actionsAlone);
    assert.equal(planTaxActionsNote(vm, 'hidden'), 'Tax on the sales: not shown here. Exit load: not assessed.');
    assert.ok(!/\d/.test(String(planTaxActionsNote(vm, 'hidden'))), 'no figure where its basis has no room');
    assert.equal(planTaxActionsNote(noPlanTax('file'), null), noPlanTax('file').actionsNote);
    assert.match(PLAN_TAX.hiddenNotice, /Tick Cost and Tax Impact/);
  });
});

describe('a year the rule table does not hold has no tax of a plan at all', () => {
  test('the table holds 2026-27 and the years before it back to 2023-24; 2027-28 is to be confirmed', () => {
    assert.deepEqual([2022, 2023, 2025, 2026, 2027, 2028].map((fy) => planRulesOpen(fy)), ['outside-table', null, null, null, 'to-be-confirmed', 'to-be-confirmed']);
  });
  test('valued 30 Apr 2027: no figure, no rate of one table beside "NA" of the other; one line says why', () => {
    const vm = setup().run(NO_TAX, true, day(2027, 4, 30));
    assert.deepEqual(vm, noPlanTax('rules'));
    assert.equal(vm.kind === 'none' && vm.actionsNote, 'Tax on the sales: not assessed, as the tax rules for the year of the valuation date are not confirmed yet. Exit load: not assessed.');
    assert.equal(planTaxPlace(vm, { slide: true, actions: true }, () => true), null);
    // a day earlier in the same file's terms, 31 Mar 2027, is the tax year 2026-27 and has its figure
    assert.equal(setup().run(NO_TAX, true, day(2027, 3, 31)).kind, 'tax');
  });
});

describe('the engine on records given by hand', () => {
  test('a holding the plan does not sell from gives no sale; an added holding is no sale', () => {
    const { review, irr } = setup();
    assert.ok(irr);
    const h = review.holdings[0]!;
    const t = planTax({ positions: [], unreconciled: [], unmapped: [] }, review.holdings, [{ holdingId: h.id, before: 100, after: 100 }, { holdingId: h.id, before: 0, after: 500 }], { asOn: day(2026, 9, 30) });
    assert.deepEqual([t.sales.length, t.clients.length, t.worked, t.family.tax.kind], [0, 0, 0, 'missing']);
  });
  test('CR-0070: the units of a sale are the plan\'s own, to the thousandth, and every unit on file for the whole; a change without them is its amount at the value of a unit', () => {
    const { review, irr, changes } = setup(PLAN_TAX_BOOK, [[FUND.flexi, 7500], [FUND.small, 10000]]);
    const id = (name: string): string => review.holdings.find((h) => h.instrumentName === name)!.id;
    const sold = (units: Record<string, { before: number; after: number } | null>): (number | null)[] => {
      const vm = planTaxOfReview(review, irr, null, NO_TAX, changes.map((c) => (c.holdingId in units ? { ...c, units: units[c.holdingId]! } : c))) as On;
      return [FUND.flexi, FUND.small].map((name) => vm.engine.sales.find((s) => s.name === name)!.units);
    };
    assert.deepEqual(sold({}), [240_000, 30_000]);
    assert.deepEqual(sold({ [id(FUND.flexi)]: { before: 320_000, after: 80_000.123 }, [id(FUND.small)]: { before: 30_000.4321, after: 0 } }), [239_999.877, 30_000.4321]);
    assert.deepEqual(sold({ [id(FUND.flexi)]: null }), [240_000, 30_000]);
    // from the worksheet to the tax: the plan of the book, sold through the store
    const store = tabStore(PLAN_TAX_BOOK);
    sell()(store);
    const plan = store.get().afterPlan!.outcome.changes.filter((c) => c.after < c.before);
    const tax = planTaxOfReview(store.get().review, irr, null, NO_TAX, plan) as On;
    assert.equal(plan.length, SALES.length);
    assert.deepEqual(tax.engine.sales.map((s) => s.units), plan.map((c) => c.units!.before - c.units!.after));
  });
  test('the words of an amount and of a rate', () => {
    assert.deepEqual([planMoney(897325), planMoney(17_200_000), planMoney(-200_000), planMoney(9_999_999)], ['₹8.97 L', '₹1.72 Cr', '-₹2.00 L', '₹1.00 Cr']);
    assert.deepEqual([planRate(0.125), planRate(0.2), planRate(0.1), planRate(0.04), planRate(0.15)], ['12.5%', '20%', '10%', '4%', '15%']);
  });
});
