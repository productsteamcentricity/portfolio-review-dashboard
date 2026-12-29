// covers: DA-12 E-43 E-154
// CR-0063 (D457): the tax of a rebalancing plan (engine/tax/plan-tax.ts): each sale takes its holding's oldest lots first, the
// engine's own set-off and Sec 198 exemption run per investor on the lots sold, and surcharge and cess follow by the rule table.
// Every figure is checked against the hand-worked answers of the synthetic book (tests/helpers/plan-tax-book.ts; the record
// docs/change-requests/CR-0063-deck-tax-impact.md works them step by step). Invented names, amounts and dates.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { planTax, poolCategory, takeOldestFirst, type PlanChange, type PlanTax } from '../../../app/src/engine/tax/plan-tax.ts';
import { SURCHARGE_BANDS, TAX_RULES_V1, surchargeBandFor, surchargeCapFor } from '../../../app/src/engine/tax/rules.ts';
import { PLAN_TAX, noPlanTax, planMoney, planRate, planTaxOfReview, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { clientKeyOf, NO_TAX, type TaxChoice } from '../../../app/src/views/tax-vm.ts';
import type { LotDetail } from '../../../app/src/engine/tax/lots.ts';
import { tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { FUND, KNOWN, ONE, PLAN_TAX_BOOK, SALES, TWO } from '../../helpers/plan-tax-book.ts';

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
  const run = (choice: TaxChoice = NO_TAX, withFile = true): PlanTaxVM => planTaxOfReview(review, withFile ? irr : null, null, choice, changes);
  const client = (t: PlanTax, label: string) => t.clients.find((c) => c.clientLabel === label)!;
  return { review, irr, changes, run, client };
}

describe('a sale takes the oldest lots first', () => {
  const lot = (d: number, units: number, value: number, cost: number | null, bucket: LotDetail['bucket'] = 'long'): LotDetail & { cls: string } => ({ day: d, units, bucket, value, cost, grandfathered: false, cls: 'Sample class' });
  const lots = [lot(day(2026, 3, 10), 40, 2000, 1800, 'short'), lot(day(2021, 6, 15), 200, 10000, 4000), lot(day(2024, 11, 20), 80, 4000, 3200)];
  test('the oldest whole, then a part of the next, by value; the newest is not touched', () => {
    const taken = takeOldestFirst(lots, 12000, false);
    assert.deepEqual(taken.map((l) => [l.day, l.units, l.share, l.value, l.cost, l.gain, l.term]), [
      [day(2021, 6, 15), 200, 1, 10000, 4000, 6000, 'long'], [day(2024, 11, 20), 40, 0.5, 2000, 1600, 400, 'long'],
    ]);
  });
  test('a holding sold whole gives every lot whole, whatever the rounding of the amount', () => {
    assert.deepEqual(takeOldestFirst(lots, 15999.99, true).map((l) => l.share), [1, 1, 1]);
  });
  test('a lot with no cost on file has no gain, never a gain of its whole value', () => {
    assert.deepEqual(takeOldestFirst([lot(day(2022, 1, 1), 10, 500, null)], 250, false).map((l) => [l.value, l.cost, l.gain]), [[250, null, null]]);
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
    assert.deepEqual(c.step, { income: k.income, bandRate: k.rate, rate: k.rate, cap: 0.15, cessRate: 0.04 });
    near(c.leftOutValue, 0, 'nothing left out');
  });
  test('investor Two: a long-term loss against long-term gains only, no surcharge under the first band, one holding left out with its value', () => {
    const c = client(t, TWO), k = KNOWN.two;
    near(c.redeemed, k.redeemed, 'redeemed'); near(c.ltGains, k.ltGains, 'long term'); near(c.stGains, k.stGains, 'short term'); near(c.lossUsed, k.lossUsed, 'loss set off');
    near(c.exemptionUsed, k.exemption, 'exemption'); near(c.slabGain, k.slab, 'no slab-rate gain');
    near(valueOf(c.tax), k.tax, 'tax'); near(valueOf(c.surcharge), k.surcharge, 'surcharge'); near(valueOf(c.cess), k.cess, 'cess'); near(valueOf(c.total), k.total, 'total');
    assert.deepEqual([c.step!.income, c.step!.bandRate, c.step!.rate], [k.income, k.rate, k.rate]);
    near(c.leftOutValue, k.leftOut, 'left out');
    assert.deepEqual(t.leftOut.map((s) => [s.name, s.leftOut, s.value, s.lots.length]), [[FUND.focused, 'not-reconciled', 700_000, 0]]);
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
    assert.equal(vm.actionsNote, 'Estimated tax on the sales: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate. Exit load: not assessed.');
    assert.deepEqual(vm.headline, { taxTotal: 1021475, tax: 903750, text: 'Estimated tax on the sales: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate.', partial: true });
    assert.deepEqual(vm.paragraphs.map((p) => p.id), ['how', 'surcharge', 'slab', 'left-out', 'outside']);
    const said = vm.paragraphs.map((p) => p.text).join('\n');
    for (const part of ['at the values of 30 Sep 2026', 'long term 12.5%, short term 20%', 'short term at the slab rate', 'above ₹1,25,000 a person a year', 'none of it is taken as used so far this year',
      'nil up to ₹50 lakh, 10% above ₹50 lakh, 15% above ₹1 crore', '10% for Sample Investor One, nil for Sample Investor Two', 'raise it to the 15% cap', 'Cess of 4%', 'Marginal relief is not applied',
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
    assert.match(vm.paragraphs[0]!.text, /used already this year, as entered: Sample Investor One ₹1,00,000, Sample Investor Two ₹0\./);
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
    assert.equal(vm.actionsNote, 'Estimated tax on the sales: ₹1.24 L with surcharge and cess. Exit load: not assessed.');
  });
  test('a loss no gain of the plan takes is carried, said in words, and gives no tax', () => {
    const vm = setup(PLAN_TAX_BOOK, [[FUND.value, 10000]]).run() as On;
    assert.deepEqual([vm.all.ltGains, vm.all.stGains, vm.all.lossUsed], [0, 0, 0], 'no gain, so no loss is set off'); near(vm.all.tax, 0, 'no tax'); near(vm.all.taxTotal, 0, 'no tax');
    assert.match(vm.paragraphs.at(-1)!.text, /Losses of ₹2\.00 L that no gain of the plan takes can be carried forward\./);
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
  test('the words of an amount and of a rate', () => {
    assert.deepEqual([planMoney(897325), planMoney(17_200_000), planMoney(-200_000), planMoney(9_999_999)], ['₹8.97 L', '₹1.72 Cr', '-₹2.00 L', '₹1.00 Cr']);
    assert.deepEqual([planRate(0.125), planRate(0.2), planRate(0.1), planRate(0.04), planRate(0.15)], ['12.5%', '20%', '10%', '4%', '15%']);
  });
});
