// covers: DA-12 E-43
// CR-0066: what the notes of the plan's tax say of the holdings they name (views/plan-tax-vm.ts), the same words on the slide, the
// screen and the sheet: a fund sold by several investors is named ONCE with their number; a holding left out is given its true
// cause; a sale on units whose amount comes to no unit sells nothing, and its investor's gains and tax are nil and known; what
// trades on an exchange is sold in whole units, and a holding the plan keeps in rupees for its large unit is worked on value under
// its own reason (D487). On the invented books of tests/helpers/plan-tax-book.ts and on sales written out by hand. Invented names
// and figures.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { PlanChange, PlanLeftOutKind, PlanSale, PlanTax } from '../../../app/src/engine/tax/plan-tax.ts';
import type { UnreconciledKind } from '../../../app/src/engine/tax/lots.ts';
import { PLAN_GAP_WHY, PLAN_LEFT_OUT_WHY, PLAN_TAX, planLeftOutWhy, planTaxLeftOut, planTaxOfReview, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_WORDS, planTaxDetail, planTaxLines } from '../../../app/src/views/plan-tax-detail.ts';
import { NO_TAX } from '../../../app/src/views/tax-vm.ts';
import { planTaxOfState } from '../../../app/src/ui/store.ts';
import { IN_RUPEES } from '../../../app/src/engine/scenario.ts';
import { flow, hold, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { AMBER, DUNE, FUND, KIND, KINDS_VALUE_BOOK, KINDS_VALUE_SALES, ONE, PLAN_TAX_BOOK, SALES, STEP, STEP_BOOK, STEP_KNOWN, STEP_SALES, TWO, VALUE, VALUE_BOOK, VALUE_SALES, familyOf, sell } from '../../helpers/plan-tax-book.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;

/** The book in the store with its transactions file; `changes`: what a plan of `sales` does to each holding, in paise. */
function book(b: TabBook, sales: ReadonlyArray<readonly [string, number]> = []) {
  const s = tabStore(b).get();
  const review = s.review!, irr = s.irr.loaded!.irr;
  const paise = (name: string): number => { const h = review.holdings.find((x) => x.instrumentName === name)!; return Math.round((h.cmv.kind === 'value' ? h.cmv.v : 0) * 1e9); };
  const idOf = (name: string) => review.holdings.find((x) => x.instrumentName === name)!.id;
  const changes: PlanChange[] = review.holdings.map((h) => {
    const before = Math.round((h.cmv.kind === 'value' ? h.cmv.v : 0) * 1e9);
    const part = sales.find(([name]) => name === h.instrumentName)?.[1] ?? 0;
    return { holdingId: h.id, before, after: before - Math.round((before * part) / 10000) };
  });
  const tax = (plan: readonly PlanChange[] = changes): On => {
    const vm = planTaxOfReview(review, irr, null as never, NO_TAX, plan);
    if (vm.kind !== 'tax') throw new Error(`no tax of the plan: ${vm.line}`);
    return vm;
  };
  return { review, paise, idOf, tax };
}
const text = (vm: On, id: string): string => vm.paragraphs.find((p) => p.id === id)!.text;

// Sales written out by hand, for the words alone: a holding left out, with its fund, its investor and its amount in rupees.
const C1 = 'c1', C2 = 'c2';
const LABEL: Record<string, string> = { [C1]: 'Sample Investor One', [C2]: 'Sample Investor Two' };
const labelOf = (id: unknown): string => LABEL[String(id)] ?? '(unnamed)';
const out = (name: string, client: string, value: number, gap: UnreconciledKind | null = 'short', leftOut: PlanLeftOutKind = 'not-reconciled'): PlanSale => ({
  holdingId: `${name}/${client}/${value}` as never, name, clientId: client as never, value, whole: true, inUnits: false, units: null, perUnit: null, leftOut, gap, valueWhy: null, unitStep: null,
  lots: [], lt: { value: 0, gain: null }, st: { value: 0, gain: null }, other: { value: 0, locked: 0 },
});
/** The least of a plan's tax that the sentence reads: its sales, and how many investors sell. */
const taxOf = (sales: PlanSale[], investors: number): PlanTax => ({ sales, leftOut: sales, clients: Array.from({ length: investors }, () => ({})), family: { slabGain: 0 }, worked: 0 } as unknown as PlanTax);
const said = (sales: PlanSale[], investors: number): string => planTaxLeftOut(taxOf(sales, investors), labelOf).find((x) => x.id === 'holdings')!.long;
const GENERAL = 'the transactions on file do not account for the units held';

describe('a fund is named once: with its investor, or with the number of its investors where several sell it', () => {
  test('one investor in the plan: the fund and its amount, the largest first', () => {
    assert.equal(said([out('Sample Fund B', C1, 200_000), out('Sample Fund A', C1, 300_000)], 1),
      `2 holdings sold, worth ₹5.00 L, are outside the gains and the tax: Sample Fund A (₹3.00 L), Sample Fund B (₹2.00 L), as ${GENERAL}.`);
  });
  test('a family: a fund of one investor with his name; a fund two investors sell, once, with "2 investors" and the two amounts added', () => {
    // A: 3,00,000 and 2,00,000 with the two investors; B: two holdings of investor One, 1,00,000 and 50,000; C: 40,000 with investor Two
    assert.equal(said([out('Sample Fund A', C1, 300_000), out('Sample Fund A', C2, 200_000), out('Sample Fund B', C1, 100_000), out('Sample Fund B', C1, 50_000), out('Sample Fund C', C2, 40_000)], 2),
      `5 holdings sold, worth ₹6.90 L, are outside the gains and the tax: Sample Fund A (2 investors, ₹5.00 L), Sample Fund B (Sample Investor One, 2 holdings, ₹1.50 L), Sample Fund C (Sample Investor Two, ₹0.40 L), as ${GENERAL}.`);
    // more holdings than investors: both are counted
    assert.equal(said([out('Sample Fund A', C1, 100_000), out('Sample Fund A', C1, 100_000), out('Sample Fund A', C2, 100_000)], 2),
      `3 holdings sold, worth ₹3.00 L, are outside the gains and the tax: Sample Fund A (2 investors, 3 holdings, ₹3.00 L), as ${GENERAL}.`);
  });
  test('at most four funds are named; of the others the holdings are counted', () => {
    const six = [6, 5, 4, 3, 2, 1].map((n) => out(`Sample Fund F${n}`, C1, n * 100_000));
    assert.equal(said(six, 1), `6 holdings sold, worth ₹21.00 L, are outside the gains and the tax: Sample Fund F6 (₹6.00 L), Sample Fund F5 (₹5.00 L), Sample Fund F4 (₹4.00 L), Sample Fund F3 (₹3.00 L) and 2 more, as ${GENERAL}.`);
    // the fifth fund held by both investors: its two holdings and the sixth fund's one are the three not named
    assert.ok(said([...six, out('Sample Fund F2', C2, 50_000)], 2).includes('Sample Fund F3 (Sample Investor One, ₹3.00 L) and 3 more, as '));
  });
  test('a family of three alike, through the store: each fund once, in the note of what is left out and in the sentence on value', () => {
    const vm = book(familyOf(KINDS_VALUE_BOOK, AMBER, 3), KINDS_VALUE_SALES).tax();
    // by hand, three times one investor: the fund with no purchase on file 70,000; the fund with no cost 8,00,000; the lot in lock-in 15,000
    assert.equal(text(vm, 'left-out'), `3 holdings sold, worth ₹2.10 L, are outside the gains and the tax: ${KIND.noLots} (3 investors, ₹2.10 L), as ${GENERAL}. `
      + `The cost of 3 holdings sold, worth ₹24.00 L, is not on file, so their gains are not known and in no figure: ${KIND.noCost} (3 investors, ₹24.00 L). `
      + '₹0.45 L of the sales is in units still inside their lock-in, which cannot be sold yet and are in no figure.');
    // half of 6,00,000 and half of 15,00,000, three times
    assert.ok(text(vm, 'how').includes(` 6 holdings sold are worked on value: no units on file (${VALUE.noUnits} (3 investors, ₹9.00 L)); a purchase without a price in the transactions file (a switch-in, as a rule) (${VALUE.switched} (3 investors, ₹22.50 L)). `), text(vm, 'how'));
    assert.ok(!vm.paragraphs.some((p) => /Sample Investor P0\d,/.test(p.text)), 'no fund is named once an investor');
  });
  test('the first book, a family in which each fund is sold by one investor: his name, as before', () => {
    assert.equal(text(book(PLAN_TAX_BOOK, SALES).tax(), 'left-out'), `1 holding sold, worth ₹7.00 L, is outside the gains and the tax: ${FUND.focused} (${TWO}, ₹7.00 L), as ${GENERAL}.`);
  });
});

describe('a holding left out is given its true cause (V-256): a gap in the units of the portfolio file is not a gap in the transactions', () => {
  test('the words: a folio without units in the portfolio file; an amount invested that does not agree; else the transactions do not account for the units', () => {
    assert.deepEqual(PLAN_GAP_WHY, { unitsGap: 'the portfolio file leaves the units of a folio blank', value: 'the transactions on file do not account for the amount invested' });
    assert.equal(PLAN_LEFT_OUT_WHY['not-reconciled'], GENERAL);
    assert.deepEqual((['unitsGap', 'value', 'short', 'excess', 'noLots', 'noPxSell', null] as const).map((gap) => planLeftOutWhy({ leftOut: 'not-reconciled', gap })),
      [PLAN_GAP_WHY.unitsGap, PLAN_GAP_WHY.value, GENERAL, GENERAL, GENERAL, GENERAL, GENERAL]);
    assert.equal(planLeftOutWhy({ leftOut: 'per-security', gap: null }), PLAN_LEFT_OUT_WHY['per-security']);
  });
  test('each cause with its own holdings, in one sentence; two kinds of gap with one cause are one group', () => {
    assert.equal(said([out('Sample Fund A', C1, 300_000, 'unitsGap'), out('Sample Fund B', C1, 200_000, 'short'), out('Sample Fund C', C1, 100_000, 'value'), out('Sample Fund D', C1, 50_000, 'excess')], 1),
      '4 holdings sold, worth ₹6.50 L, are outside the gains and the tax: Sample Fund A (₹3.00 L), as the portfolio file leaves the units of a folio blank; '
      + `Sample Fund B (₹2.00 L), Sample Fund D (₹0.50 L), as ${GENERAL}; Sample Fund C (₹1.00 L), as the transactions on file do not account for the amount invested.`);
  });
  test('the engine hands the kind of the gap on, and the sale says the same cause on the screen and in the sheet', () => {
    const vm = book(PLAN_TAX_BOOK, SALES).tax();
    assert.deepEqual(vm.engine.leftOut.map((s) => [s.name, s.leftOut, s.gap]), [[FUND.focused, 'not-reconciled', 'noLots']]);
    assert.equal(planTaxDetail(vm).sales.find((s) => s.name === FUND.focused)!.wayText, `${PLAN_TAX_DETAIL.leftOut}: ${GENERAL}`);
  });
});

describe('each sale on value says its own reason, on the screen and in the sheet as on the slide', () => {
  test('no units on file; a purchase without a price; a sale on units', () => {
    const d = planTaxDetail(book(VALUE_BOOK, [VALUE_SALES.noUnits, VALUE_SALES.switched, VALUE_SALES.units]).tax());
    assert.deepEqual(d.sales.map((s) => [s.name, s.way, s.wayText]), [
      [VALUE.noUnits, 'value', 'Worked on value: no units on file'],
      [VALUE.switched, 'value', 'Worked on value: a purchase without a price in the transactions file (a switch-in, as a rule)'],
      [VALUE.units, 'units', 'Worked on units'],
    ]);
  });
});

describe('a sale on units whose amount comes to no unit (V-256): nothing is sold, and that is known, never "not assessed"', () => {
  // the mid cap fund of investor Two: 50,000 units worth Rs 27,50,000, Rs 55 a unit. Two paise are 0.0004 unit: to the nearest 0.001, none.
  const tiny = (b: ReturnType<typeof book>): PlanChange => ({ holdingId: b.idOf(FUND.mid), before: b.paise(FUND.mid), after: b.paise(FUND.mid) - 2 });
  const NOTE = (who: string): string => `The amount of 1 sale, ₹0.00 L, comes to no unit of the holding, so nothing is sold of it and no gain arises: ${FUND.mid} (${who}₹0.00 L).`;
  test('as the plan\'s only sale: the investor by his name, gains of nothing, tax nil; the note says why; no sentence says "not assessed" of the tax', () => {
    const b = book(PLAN_TAX_BOOK), vm = b.tax([tiny(b)]);
    assert.deepEqual(planTaxLines(vm, PLAN_TAX_WORDS).map((l) => l.cells), [[TWO, '0.00', '-', '-', '-', '-', '-', 'Nil', 'Nil', 'Nil']]);
    assert.deepEqual(vm.paragraphs.map((p) => p.id), ['left-out', 'how', 'outside']);
    assert.equal(text(vm, 'left-out'), NOTE(''));
    assert.ok(text(vm, 'how').includes('The sales realise no gain, so no tax arises on them.'));
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, on units, oldest first: nil, excluding 1 sale that comes to no unit. Exit load: not assessed.');
    assert.deepEqual([vm.headline.taxTotal, vm.headline.tax, vm.headline.partial], [0, 0, true]);
    const all = [vm.actionsNote, ...vm.actionsAlone, ...vm.foot, ...vm.paragraphs.map((p) => p.text)];
    assert.ok(!all.some((x) => /Tax on the sales: not assessed|not known/.test(x)), 'a nil that is known is not "not assessed"');
    // the engine: the investor has his name, no record sold and no set-off; his figures are nil, not unknown
    const c = vm.engine.clients[0]!, value = (v: typeof c.tax): number | null => (v.kind === 'value' ? v.v : null);
    assert.deepEqual([c.clientLabel, c.setOff, c.step, c.ltGains, c.stGains, c.lossUsed, c.lossUnused, c.exemptionUsed, c.slabGain], [TWO, null, null, 0, 0, 0, 0, 0, 0]);
    assert.deepEqual([c.tax, c.surcharge, c.cess, c.total, vm.engine.family.tax, vm.engine.family.total].map(value), [0, 0, 0, 0, 0, 0]);
    assert.ok(Math.abs(c.redeemed - 0.02) < 1e-9 && Math.abs(c.leftOutValue - 0.02) < 1e-9, 'its two paise stand in the value redeemed, and outside the gains');
    const [s] = planTaxDetail(vm).sales;
    assert.deepEqual([s!.units, s!.lots.length, s!.way, s!.wayText], [0, 0, 'units', PLAN_TAX_DETAIL.noUnit]);
  });
  test('as an investor\'s only sale beside a real sale of another: his row is nil, and the total is the other\'s', () => {
    const b = book(PLAN_TAX_BOOK);
    // investor One sells 75% of the flexi cap fund (the first book by hand: long-term gain 64,00,000, tax 7,84,375, with surcharge and cess 8,97,325)
    const flexi: PlanChange = { holdingId: b.idOf(FUND.flexi), before: b.paise(FUND.flexi), after: b.paise(FUND.flexi) / 4 };
    const vm = b.tax([tiny(b), flexi]);
    assert.deepEqual(planTaxLines(vm, PLAN_TAX_WORDS).map((l) => l.cells), [
      [ONE, '120.00', '64.00', '-', '-', '1.25', '-', '7.84', '1.13', '8.97'],
      [TWO, '0.00', '-', '-', '-', '-', '-', 'Nil', 'Nil', 'Nil'],
      ['Total', '120.00', '64.00', '-', '-', '1.25', '-', '7.84', '1.13', '8.97'],
    ]);
    assert.equal(text(vm, 'left-out'), NOTE(`${TWO}, `));
    assert.equal(vm.actionsNote, 'Estimated tax on the sales, on units, oldest first: ₹8.97 L with surcharge and cess, excluding 1 sale that comes to no unit. Exit load: not assessed.');
    assert.ok(text(vm, 'surcharge').includes('here 10%)'), 'the surcharge is said of the investor who has a tax');
  });
});

describe('D487: what trades on an exchange is sold in whole units; a holding the plan keeps in rupees for its large unit is worked on value, under its own reason', () => {
  const ON_UNITS = (whole: boolean): string => `Each sale is worked on the number of units sold: the amount of the plan at the value of one unit on 30 Sep 2026, to the nearest 0.001 unit${whole ? ', or whole unit for what trades on an exchange' : ''}, taken from the oldest units first, as if the whole plan were carried out on that day.`;
  const BY_VALUE = 'The amount of the plan is taken from the oldest purchases first, at the values of 30 Sep 2026, as if the whole plan were carried out on that day.';
  const LARGE = '0.001 unit is worth more than ₹100';
  const paisa = (x: number | null): number | null => (x === null ? null : Math.round(x * 100) / 100);
  test('the words of the reason and of the whole unit', () => {
    assert.equal(PLAN_TAX.valueWhy['large-unit'], LARGE);
    // the plan says of such a holding why it is worked in rupees (engine/scenario.ts): the same reason, word for word
    assert.equal(IN_RUPEES['large-unit'], `${LARGE}: worked in rupees`);
    assert.equal(PLAN_TAX.wholeUnit, ', or whole unit for what trades on an exchange');
  });
  test('the fourth book through the store: the plan\'s own units, the purchases taken and the tax, by hand', () => {
    const store = tabStore(STEP_BOOK);
    sell(STEP_SALES)(store);
    // the plan: 10 whole shares, 50 whole units of the exchange-traded fund, rupees for the large unit, every unit of the fund
    const plan = store.get().afterPlan!.outcome.changes.filter((c) => c.after < c.before);
    assert.deepEqual(plan.map((c) => (c.units ? c.units.before - c.units.after : null)), [10, 50, null, 1000]);
    const vm = planTaxOfState(store.get()) as On;
    assert.equal(vm.kind, 'tax');
    // the tax takes the plan's units as they are: nothing is worked out a second time
    assert.deepEqual(vm.engine.sales.map((x) => x.units), plan.map((c) => (c.units ? c.units.before - c.units.after : null)));
    assert.deepEqual(vm.engine.sales.map((x) => Math.round(x.value * 100)), plan.map((c) => c.before - c.after), 'and its money, to the paisa');
    assert.deepEqual(vm.engine.sales.map((x) => [x.name, x.inUnits, x.units, x.unitStep, x.valueWhy, x.leftOut]), [
      [STEP.share, true, 10, 1, null, null], [STEP.etf, true, 50, 1, null, null], [STEP.big, false, null, null, 'large-unit', null], [STEP.fund, true, 1000, 0.001, null, null]]);
    // each purchase taken: value, cost, gain, term (tests/helpers/plan-tax-book.ts works them by hand)
    assert.deepEqual(vm.engine.sales.map((x) => x.lots.map((l) => [paisa(l.value), paisa(l.cost), paisa(l.gain), l.term])), [
      [[62_500, 10_000, 52_500, 'long']], [[37_500, 25_000, 12_500, 'long']],
      [[1_000_000, 400_000, 600_000, 'long'], [500_000, 400_000, 100_000, 'short']], [[900_000, 520_000, 380_000, 'long']]]);
    const c = vm.engine.clients[0]!, of = (v: typeof c.tax): number | null => (v.kind === 'value' ? paisa(v.v) : null), k = STEP_KNOWN;
    assert.deepEqual([c.clientLabel, paisa(c.redeemed), paisa(c.ltGains), paisa(c.stGains), paisa(c.lossUsed), paisa(c.exemptionUsed), of(c.tax), of(c.surcharge), of(c.cess), of(c.total)],
      [DUNE, k.redeemed, k.ltGains, k.stGains, 0, k.exemption, k.tax, k.surcharge, k.cess, k.total]);
    assert.deepEqual(planTaxLines(vm, PLAN_TAX_WORDS).map((l) => l.cells), [[DUNE, '25.00', '10.45', '1.00', '-', '1.25', '-', '1.35', '0.05', '1.40']]);
    // the words: the whole unit in the sentence on units; the large unit named once with its own reason, and its units are on file
    assert.ok(text(vm, 'how').startsWith(`${ON_UNITS(true)} 1 holding sold is worked on value: ${LARGE} (${STEP.big} (₹15.00 L)). Rates: `), text(vm, 'how'));
    const all = [vm.actionsNote, ...vm.actionsAlone, ...vm.foot, ...vm.paragraphs.map((p) => p.text)];
    assert.ok(!all.some((x) => /no units on file|approximate/.test(x)), 'its units are on file, and each purchase is taken at its own gain');
    assert.equal(vm.foot[0], 'Estimates at the values of 30 Sep 2026, worked on the number of units sold, oldest first, on purchase lots rebuilt from the transactions on file.');
    // the screen and the sheet: the sale's own line says the same reason; no units are printed for it or for its purchases
    const d = planTaxDetail(vm);
    assert.deepEqual(d.sales.map((x) => [x.name, x.way, x.wayText, x.units, x.unitValue]), [
      [STEP.share, 'units', 'Worked on units', 10, 6250], [STEP.etf, 'units', 'Worked on units', 50, 750],
      [STEP.big, 'value', `Worked on value: ${LARGE}`, null, null], [STEP.fund, 'units', 'Worked on units', 1000, 900]]);
    assert.deepEqual(d.sales[2]!.lots.map((l) => [l.boughtOnText, l.units, l.unitCost, l.unitValue, paisa(l.cost), paisa(l.value), paisa(l.gain), l.termText]), [
      ['1 Feb 2022', null, null, null, 400_000, 1_000_000, 600_000, 'Long term'], ['5 May 2026', null, null, null, 400_000, 500_000, 100_000, 'Short term']]);
    assert.deepEqual(d.sales[0]!.lots.map((l) => [l.boughtOnText, l.units, l.unitCost, l.unitValue, paisa(l.cost), paisa(l.value), paisa(l.gain), l.termText]), [['20 Nov 2023', 10, 1000, 6250, 10_000, 62_500, 52_500, 'Long term']]);
  });
  test('a plan that sells nothing that trades on an exchange keeps the words of before; the large unit alone says its reason once, and "approximate" nowhere', () => {
    const fund = book(STEP_BOOK, [[STEP.fund, 10000]]).tax();
    assert.ok(text(fund, 'how').startsWith(`${ON_UNITS(false)} Rates: `), text(fund, 'how'));
    // by hand: long term 6,00,000 less 1,25,000 at 12.5% = 59,375; short term 1,00,000 at 20% = 20,000; cess 3,175; 82,550
    const big = book(STEP_BOOK, [[STEP.big, 7500]]).tax();
    assert.ok(text(big, 'how').startsWith(`Each sale is worked on value: ${LARGE}. ${BY_VALUE} Rates: `), text(big, 'how'));
    assert.equal(big.foot[0], 'Estimates at the values of 30 Sep 2026, worked on value, oldest purchase first, on purchase lots rebuilt from the transactions on file.');
    assert.equal(big.actionsNote, 'Estimated tax on the sales, worked on value, oldest purchase first: ₹0.83 L with surcharge and cess. Exit load: not assessed.');
    assert.deepEqual([big.headline.tax, big.headline.taxTotal].map(paisa), [79_375, 82_550]);
    assert.ok(![big.actionsNote, ...big.actionsAlone, ...big.foot, ...big.paragraphs.map((p) => p.text)].some((x) => /no units on file|approximate|number of units|on units/.test(x)));
  });
  test('beside a holding with no units on file: one sentence, each reason with its own holding; "approximate" is said of the purchases not known in units', () => {
    const both: TabBook = {
      book: [...STEP_BOOK.book, hold(DUNE, VALUE.noUnits, 'Large Cap Fund', 'Equity', 'Mutual Funds', null, 400000, 600000)],
      flows: [...STEP_BOOK.flows, flow(DUNE, VALUE.noUnits, [2020, 7, 1], 'Purchase', null, -100000), flow(DUNE, VALUE.noUnits, [2026, 6, 1], 'Purchase', null, -300000)],
    };
    const vm = book(both, [[STEP.big, 7500], [VALUE.noUnits, 5000]]).tax();
    assert.deepEqual(vm.engine.sales.map((x) => [x.name, x.valueWhy]), [[STEP.big, 'large-unit'], [VALUE.noUnits, 'no-units']]);
    assert.ok(text(vm, 'how').startsWith(`2 holdings sold are worked on value: no units on file (${VALUE.noUnits} (₹3.00 L)); ${LARGE} (${STEP.big} (₹15.00 L)). ${BY_VALUE} ${PLAN_TAX.onValueSplitSome} Rates: `), text(vm, 'how'));
    assert.equal(PLAN_TAX.onValueSplitSome, 'Where the units of each purchase are not known the split of the gain between long and short term is approximate.');
    // the foot says "no units on file" only where that is the reason of every sale
    assert.equal(vm.foot[0], 'Estimates at the values of 30 Sep 2026, worked on value, oldest purchase first, on purchase lots rebuilt from the transactions on file.');
  });
  test('an amount of a share or of an exchange-traded fund comes to the nearest whole unit; under half a share nothing is sold, and that is said; the plan\'s own units come first', () => {
    const b = book(STEP_BOOK);
    const of = (name: string, rupees: number): PlanChange => ({ holdingId: b.idOf(name), before: b.paise(name), after: b.paise(name) - rupees * 100 });
    // Rs 83,325 at Rs 6,250 a share is 13.332 shares: 13, gain 13 x 5,250. Rs 50,000 at Rs 750 a unit is 66.67 units: 67, gain 67 x 250
    const vm = b.tax([of(STEP.share, 83_325), of(STEP.etf, 50_000)]);
    assert.deepEqual(vm.engine.sales.map((x) => [x.units, x.unitStep, x.lots.map((l) => [l.units, paisa(l.value), paisa(l.gain)])]), [[13, 1, [[13, 81_250, 68_250]]], [67, 1, [[67, 50_250, 16_750]]]]);
    // Rs 3,000 is 0.48 of a share: none
    const none = b.tax([of(STEP.share, 3_000)]);
    assert.deepEqual([none.engine.sales[0]!.units, none.engine.sales[0]!.lots.length, none.engine.sales[0]!.unitStep], [0, 0, 1]);
    assert.equal(text(none, 'left-out'), `The amount of 1 sale, ₹0.03 L, comes to no unit of the holding, so nothing is sold of it and no gain arises: ${STEP.share} (₹0.03 L).`);
    assert.deepEqual(planTaxLines(none, PLAN_TAX_WORDS).map((l) => l.cells), [[DUNE, '0.03', '-', '-', '-', '-', '-', 'Nil', 'Nil', 'Nil']]);
    // the plan gives 12 shares for the same amount: 12 are sold
    const own = b.tax([{ ...of(STEP.share, 83_325), units: { before: 40, after: 28 } }]);
    assert.deepEqual([own.engine.sales[0]!.units, own.engine.sales[0]!.lots.map((l) => [l.units, paisa(l.gain)])], [12, [[12, 63_000]]]);
  });
});
