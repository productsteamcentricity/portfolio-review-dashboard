// covers: DA-12 E-43 U-35
// CR-0066: behind the table of Cost and Tax Impact: every sale with the units sold and the purchase lots those units are taken
// from, each investor's figures line by line, and the surcharge rate an analyst may enter for an investor (D469). On the
// synthetic books of tests/helpers/plan-tax-book.ts (the record CR-0063 works the first by hand). Invented names and figures.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import type { PlanChange } from '../../../app/src/engine/tax/plan-tax.ts';
import { PLAN_TAX, noPlanTax, planTaxNextStep, planTaxOfReview, type PlanTaxRow, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { PLAN_TAX_DETAIL, PLAN_TAX_MONEY, PLAN_TAX_WORDS, planTaxDetail, planTaxLines, planTaxPrinted, readSurcharge, withSurcharge, type PlanTaxMoney } from '../../../app/src/views/plan-tax-detail.ts';
import { displayRounded } from '../../../app/src/views/format.ts';
import { C39_NIL, c39Lines } from '../../../app/src/exports/pptx/components/C-39-plan-tax.ts';
import { DECK_EMPTY } from '../../../app/src/exports/pptx/deck-format.ts';
import { clientKeyOf, NO_TAX, type TaxChoice } from '../../../app/src/views/tax-vm.ts';
import { planTaxOfState } from '../../../app/src/ui/store.ts';
import { FUND_HEADER, toWorkbook } from '../../fixtures/make-irr-files.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { flow, hold, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { AMBER, CEDAR, FUND, KIND, KINDS_BOOK, KINDS_SALES, KNOWN, ONE, PLAN_TAX_BOOK, SALES, TWO, VALUE, VALUE_BOOK, familyOf, sell } from '../../helpers/plan-tax-book.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const day = (y: number, m: number, d: number): number => ymdToDay(y, m, d)!;
const near = (a: number | null | undefined, b: number, what: string): void => { assert.ok(a !== null && a !== undefined && Math.abs(a - b) < 0.01, `${what}: ${String(a)} is not ${b}`); };

/** The book in the store with its transactions file, and the plan's tax for the analyst's entries. */
function plan(book: TabBook = PLAN_TAX_BOOK, sales: ReadonlyArray<readonly [string, number]> = SALES) {
  const s = tabStore(book).get();
  const review = s.review!, irr = s.irr.loaded!.irr;
  const changes: PlanChange[] = review.holdings.map((h) => {
    const before = Math.round((h.cmv.kind === 'value' ? h.cmv.v : 0) * 1e9);
    const part = sales.find(([name]) => name === h.instrumentName)?.[1] ?? 0;
    return { holdingId: h.id, before, after: before - Math.round((before * part) / 10000) };
  });
  const run = (choice: TaxChoice = NO_TAX): On => {
    const vm = planTaxOfReview(review, irr, null as never, choice, changes);
    if (vm.kind !== 'tax') throw new Error(`no tax of the plan: ${vm.line}`);
    return vm;
  };
  const keyOf = (label: string): string => clientKeyOf(review.clients.find((c) => c.label === label)!.id);
  return { review, irr, changes, run, keyOf };
}

describe('one table for the slide, the screen and the sheet', () => {
  for (const [name, book, sales] of [['the first book', PLAN_TAX_BOOK, SALES], ['the second book', KINDS_BOOK, KINDS_SALES]] as const) {
    test(`${name}: the lines of the view-model in the slide's words are the slide's lines, cell for cell`, () => {
      const vm = plan(book, sales).run();
      assert.deepEqual(planTaxLines(vm, PLAN_TAX_WORDS).map((l) => l.cells), c39Lines(vm).map((l) => l.cells));
      assert.deepEqual(planTaxLines(vm, PLAN_TAX_WORDS).map((l) => [l.key, l.total]), vm.all.total ? [...vm.rows.map((r) => [r.key, false]), [vm.all.key, true]] : vm.rows.map((r) => [r.key, false]));
    });
  }
  test('the words for an amount not known, an amount of nothing and a tax of nothing are the deck\'s', () => {
    assert.deepEqual(PLAN_TAX_WORDS, { unknown: DECK_EMPTY.unknown, none: DECK_EMPTY.none, nil: C39_NIL });
  });
  test('the investors of the rows: the row\'s key, the key the entries go by, the name', () => {
    const { run, keyOf } = plan();
    assert.deepEqual(run().investors.map((x) => [x.key, x.clientKey, x.label]), [['c0', keyOf(ONE), ONE], ['c1', keyOf(TWO), TWO]]);
  });
});

describe('the tax is worked once for a plan, not at every draw of the screen', () => {
  test('the same plan asked again, in another object, is the result kept; a change of an amount or of an entry works it anew', () => {
    const { review, irr, changes, keyOf } = plan();
    const first = planTaxOfReview(review, irr, null as never, NO_TAX, changes);
    // the store hands the same review and file; the plan's changes may be a new array holding the same amounts
    assert.equal(planTaxOfReview(review, irr, null as never, NO_TAX, changes.map((c) => ({ ...c }))), first, 'one object: nothing was worked again');
    const less = changes.map((c, i) => (i === 0 ? { ...c, after: c.after + 100 } : c));
    assert.notEqual(planTaxOfReview(review, irr, null as never, NO_TAX, less), first, 'another amount');
    assert.notEqual(planTaxOfReview(review, irr, null as never, { ...NO_TAX, surcharge: { [keyOf(ONE)]: 15 } }, changes), first, 'another entry');
  });
  test('a plan is known by its units too (CR-0070): the same amounts in other units, the same units at another amount and a sale taken back are each worked anew', () => {
    const { review, irr, changes } = plan();
    const flexi = review.holdings.find((h) => h.instrumentName === FUND.flexi)!.id;
    const ask = (cs: readonly PlanChange[]): On => planTaxOfReview(review, irr, null as never, NO_TAX, cs) as On;
    const sold = (vm: On): Array<number | null> | null => { const s = vm.engine.sales.find((x) => x.holdingId === flexi); return s ? [s.units, s.value] : null; };
    const cells = (vm: On): string[][] => planTaxLines(vm, PLAN_TAX_WORDS).map((l) => l.cells);
    // the flexi cap fund: 3,20,000 units on file worth Rs 1.60 Cr; the plan sells Rs 1.20 Cr of it, which the plan gives as units left
    const withUnits = (after: number): PlanChange[] => changes.map((c) => (c.holdingId === flexi ? { ...c, units: { before: 320_000, after } } : c));
    const a = ask(withUnits(80_000));
    assert.deepEqual(sold(a), [240_000, 12_000_000]);
    assert.equal(ask(withUnits(80_000)), a, 'the same units and amounts, in new objects: the result kept');
    // the same amounts, other units
    const b = ask(withUnits(80_000.5));
    assert.notEqual(b, a);
    assert.deepEqual(sold(b), [239_999.5, 12_000_000]);
    // the same units at another amount (another value of a unit): Rs 2,40,000 more
    const c = ask(withUnits(80_000).map((x) => (x.holdingId === flexi ? { ...x, after: x.after - 24_000_000 } : x)));
    assert.notEqual(c, a);
    assert.deepEqual(sold(c), [240_000, 12_240_000]);
    // the sale taken back: the fund is in no sale and the figures move; made again: the figures of before
    const back = ask(withUnits(80_000).filter((x) => x.holdingId !== flexi));
    assert.equal(sold(back), null);
    assert.notDeepEqual(cells(back), cells(a));
    assert.deepEqual(cells(ask(withUnits(80_000))), cells(a));
  });
  test('another transactions file loaded under the same plan: the tax is that of the new purchases, never the one kept', () => {
    const store = tabStore(PLAN_TAX_BOOK);
    sell()(store);
    const gains = (vm: On): unknown[] => vm.rows.map((r) => [r.label, r.ltGains, r.stGains]);
    const before = planTaxOfState(store.get()) as On;
    assert.deepEqual(gains(before), [[ONE, KNOWN.one.ltGains, KNOWN.one.stGains], [TWO, KNOWN.two.ltGains, KNOWN.two.stGains]]);
    // the same purchases, but the 80,000 units of the flexi cap fund at Rs 40 are bought on 20 Nov 2025, not 2024: held under twelve
    // months on 30 Sep 2026. The plan takes 40,000 of them: their gain of 4,00,000 is now short term
    const flows = PLAN_TAX_BOOK.flows.map((r, i) => (i === 1 ? flow(ONE, FUND.flexi, [2025, 11, 20], 'Purchase', 40, -3200000) : r));
    store.dispatch({ type: 'irr-picked', fileName: 'other-dates.xlsx', bytes: toWorkbook(loadSheetJS(), [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...flows] }]) });
    store.dispatch({ type: 'irr-accept' });
    const after = planTaxOfState(store.get()) as On;
    assert.notEqual(after, before);
    assert.deepEqual(gains(after), [[ONE, KNOWN.one.ltGains - 400_000, KNOWN.one.stGains + 400_000], [TWO, KNOWN.two.ltGains, KNOWN.two.stGains]]);
  });
  test('two investors hold the same fund: the sale of the one is not read for the other, though the fund and the amount are the same', () => {
    const s = tabStore(familyOf(VALUE_BOOK, CEDAR, 2)).get(), review = s.review!, irr = s.irr.loaded!.irr;
    const whole = (investor: string): PlanChange[] => {
      const h = review.holdings.find((x) => x.instrumentName === VALUE.units && x.clientLabel === investor)!;
      return [{ holdingId: h.id, before: Math.round((h.cmv.kind === 'value' ? h.cmv.v : 0) * 1e9), after: 0 }];
    };
    const of = (investor: string): unknown[] => (planTaxOfReview(review, irr, null as never, NO_TAX, whole(investor)) as On).rows.map((r) => [r.label, Math.round((r.taxTotal ?? 0) * 100) / 100]);
    // by hand, either of them: 1,000 units bought at Rs 500, worth Rs 900: long-term gain 4,00,000, less 1,25,000, at 12.5% = 34,375; with cess 35,750
    assert.deepEqual([of('Sample Investor P01'), of('Sample Investor P02'), of('Sample Investor P01')],
      [[['Sample Investor P01', 35_750]], [['Sample Investor P02', 35_750]], [['Sample Investor P01', 35_750]]]);
  });
});

describe('sale by sale: the units sold and the purchases they are taken from (the owner, 30 Dec 2026)', () => {
  const vm = plan().run();
  const d = planTaxDetail(vm);
  const sale = (name: string) => d.sales.find((s) => s.name === name)!;
  test('every sale of the plan, the first investor\'s first, each in the plan\'s order', () => {
    assert.deepEqual(d.sales.map((s) => [s.investor, s.name]), [[ONE, FUND.flexi], [ONE, FUND.small], [ONE, FUND.bond], [TWO, FUND.mid], [TWO, FUND.value], [TWO, FUND.focused]]);
  });
  test('75% of the flexi cap fund: Rs 1.20 Cr at Rs 50 a unit is 2,40,000 units: the oldest purchase whole and 40,000 units of the next', () => {
    const s = sale(FUND.flexi);
    assert.deepEqual([s.way, s.wayText, s.whole], ['units', PLAN_TAX_DETAIL.onUnits, false]);
    near(s.units, 240_000, 'units sold'); near(s.unitValue, 50, 'value a unit'); near(s.value, 12_000_000, 'the plan\'s amount');
    assert.deepEqual(s.lots.map((l) => [l.boughtOn, l.boughtOnText, l.term, l.termText, l.old]), [
      [day(2021, 6, 15), '15 Jun 2021', 'long', 'Long term', false], [day(2024, 11, 20), '20 Nov 2024', 'long', 'Long term', false]]);
    // units, cost a unit, value a unit, cost, value, gain
    const want = [[200_000, 20, 50, 4_000_000, 10_000_000, 6_000_000], [40_000, 40, 50, 1_600_000, 2_000_000, 400_000]];
    s.lots.forEach((l, i) => [l.units, l.unitCost, l.unitValue, l.cost, l.value, l.gain].forEach((v, j) => near(v, want[i]![j]!, `lot ${i + 1}, figure ${j + 1}`)));
    near(s.ltGain, 6_400_000, 'long-term gain'); near(s.stGain, 0, 'no short-term unit is sold'); near(s.gain, 6_400_000, 'the gain in the figures');
    assert.ok(s.lots.every((l) => typeof l.cls === 'string' && l.cls !== ''), 'each lot has its tax class');
  });
  test('each lot is its units at the value of a unit less its own cost of a unit; the lots of a sale are the units sold', () => {
    for (const s of d.sales.filter((x) => x.way === 'units')) {
      near(s.lots.reduce((a, l) => a + (l.units as number), 0), s.units as number, `${s.name}: the units of the lots`);
      for (const l of s.lots) {
        near(l.value, (l.units as number) * (l.unitValue as number), `${s.name}: value`);
        if (l.unitCost !== null) near(l.gain, (l.units as number) * ((l.unitValue as number) - l.unitCost), `${s.name}: gain`);
        near(l.unitValue, s.unitValue as number, `${s.name}: one value a unit for the holding`);
      }
    }
  });
  test('a holding whose purchases are not on file: in no figure, with the reason, and no lot', () => {
    const s = sale(FUND.focused);
    assert.deepEqual([s.way, s.wayText, s.lots.length, s.ltGain, s.stGain, s.gain], ['left-out', 'Not in the gains and the tax: the transactions on file do not account for the units held', 0, null, null, null]);
    near(s.value, 700_000, 'its value stays in the value redeemed');
  });
  test('the sales of an investor add up to his row: the value redeemed; the parts that close at a gain, his gains; those at a loss, his losses', () => {
    for (const [i, [label, k]] of ([[ONE, KNOWN.one], [TWO, KNOWN.two]] as const).entries()) {
      const own = d.sales.filter((s) => s.investor === label), parts = own.flatMap((s) => s.parts);
      near(own.reduce((a, s) => a + s.value, 0), k.redeemed, `${label}: redeemed`);
      // the slab-rate gain of the bond fund is a short-term gain too: the row's short-term gains hold it before the set-off
      const gain = (term: 'long' | 'short'): number => parts.filter((p) => p.term === term).reduce((a, p) => a + Math.max(0, p.gain ?? 0), 0);
      near(gain('long'), k.ltGains, `${label}: long-term gains`); near(gain('short'), k.stGains, `${label}: short-term gains`);
      const line = (id: string): number => d.investors[i]!.lines.find((l) => l.id === id)!.amount as number;
      near(-parts.reduce((a, p) => a + Math.min(0, p.gain ?? 0), 0), line('lossUsed') + line('lossUnused'), `${label}: losses, set off or not`);
    }
  });
  test('a part is the purchases of one term in one tax record: its units, its value and its gain are theirs added up', () => {
    for (const s of d.sales) {
      assert.equal(s.way === 'left-out', s.parts.length === 0, `${s.name}: a sale in no figure has no part`);
      for (const p of s.parts) {
        const lots = s.lots.filter((l) => l.term === p.term && l.cls === p.cls);
        near(p.value, lots.reduce((a, l) => a + l.value, 0), `${s.name}: value`); near(p.units, lots.reduce((a, l) => a + (l.units as number), 0), `${s.name}: units`);
        near(p.gain, lots.reduce((a, l) => a + (l.gain as number), 0), `${s.name}: gain`);
        assert.equal(p.termText, p.term === 'long' ? 'Long term' : 'Short term');
      }
    }
    assert.deepEqual(sale(FUND.flexi).parts.map((p) => [p.term, Math.round(p.units as number), Math.round(p.value), Math.round(p.gain as number)]), [['long', 240_000, 12_000_000, 6_400_000]]);
  });
  test('the detail is read once a view-model: the block asks at every draw', () => {
    assert.equal(planTaxDetail(vm), d);
  });
});

describe('each investor line by line, and beside it what the slide prints', () => {
  const vm = plan().run();
  const d = planTaxDetail(vm);
  const amounts = (who: typeof d.investors[number]): Record<string, number | null> => Object.fromEntries(who.lines.map((l) => [l.id, l.amount]));
  test('investor One: the answers worked by hand, in rupees', () => {
    const a = amounts(d.investors[0]!), k = KNOWN.one;
    assert.deepEqual([d.investors[0]!.label, d.investors[0]!.total, d.investors[0]!.clientKey !== null], [ONE, false, true]);
    near(a.redeemed, k.redeemed, 'redeemed'); near(a.ltGains, k.ltGains, 'long term'); near(a.stGains, k.stGains, 'short term'); near(a.lossUsed, k.lossUsed, 'losses set off'); near(a.lossUnused, 0, 'no loss left');
    near(a.exemptionUsed, k.exemption, 'exemption'); near(a.slabGain, k.slab, 'at the slab rate'); near(a.tax, k.tax, 'tax'); near(a.surcharge, k.surcharge, 'surcharge'); near(a.cess, k.cess, 'cess');
    near(a.extra, k.surcharge + k.cess, 'surcharge and cess'); near(a.taxTotal, k.total, 'total');
    const line = (id: string) => d.investors[0]!.lines.find((l) => l.id === id)!;
    assert.deepEqual([line('surcharge').rate, line('surcharge').note, line('cess').rate], [0.1, 'by the size of these gains alone, other income taken as nil', 0.04]);
  });
  test('the total: the investors added up, with no rate of its own', () => {
    const t = d.investors.at(-1)!, a = amounts(t), k = KNOWN.family;
    assert.deepEqual([t.label, t.total, t.clientKey, t.pools.length], [PLAN_TAX.totalLabel, true, null, 0]);
    near(a.redeemed, k.redeemed, 'redeemed'); near(a.tax, k.tax, 'tax'); near(a.surcharge, k.surcharge, 'surcharge'); near(a.cess, k.cess, 'cess'); near(a.taxTotal, k.total, 'total');
    assert.ok(t.lines.every((l) => l.rate === null));
  });
  test('beside each line the slide\'s own figure, in ₹ Lakh: the same number the table prints', () => {
    const printed = planTaxPrinted(vm);
    for (const who of d.investors) {
      const at = printed.find((x) => x.row.key === who.key)!.at;
      for (const k of PLAN_TAX_MONEY) assert.equal(who.lines.find((l) => l.id === k)!.printed, at[k] === null ? null : (at[k] as number) / 100, `${who.label} ${k}`);
      for (const id of ['lossUnused', 'surcharge', 'cess']) assert.equal(who.lines.find((l) => l.id === id)!.printed, null, `${id} has no column on the slide`);
    }
    // by hand: the taxes 7,84,375 and 1,19,375 round to 7.84 and 1.19, a hundredth under their total 9.04. One row takes it, the one
    // that then stands nearest to its own figures: Two (1.20, and 0.04 of surcharge and cess where its own 4,775 rounds to 0.05), not One
    // (7.85, and 1.12 where its own 1,12,950 rounds to 1.13). The lines say what the slide says
    assert.deepEqual(d.investors.map((who) => ['tax', 'extra', 'taxTotal'].map((id) => who.lines.find((l) => l.id === id)!.printed)), [[7.84, 1.13, 8.97], [1.2, 0.04, 1.24], [9.04, 1.17, 10.21]]);
  });
  test('the gains by tax class: before losses, and what the set-off leaves to tax, with the rate', () => {
    const one = d.investors[0]!;
    near(one.pools.filter((p) => p.term === 'Long term').reduce((a, p) => a + p.gains, 0), KNOWN.one.ltGains, 'long-term gains');
    near(one.pools.filter((p) => p.term === 'Short term').reduce((a, p) => a + p.gains, 0), KNOWN.one.stGains, 'short-term gains');
    const slab = one.pools.find((p) => p.rate === null)!;
    assert.deepEqual([slab.rateText, slab.term], ['slab rate', 'Short term']);
    near(slab.left, KNOWN.one.slab, 'what is left at the slab rate');
    assert.ok(one.pools.filter((p) => p.rate !== null).every((p) => /^\d+(\.\d+)?%$/.test(p.rateText)));
  });
});

describe('the second book: what is in no figure is shown as such', () => {
  const vm = plan(KINDS_BOOK, KINDS_SALES).run();
  const d = planTaxDetail(vm);
  const sale = (name: string) => d.sales.find((s) => s.name === name)!;
  test('one investor: his lines and no total', () => {
    assert.deepEqual(d.investors.map((x) => [x.label, x.total]), [[AMBER, false]]);
  });
  test('a purchase before 1 Feb 2018 is marked; a holding with no cost has no cost a unit and no gain', () => {
    assert.deepEqual(sale(KIND.old).lots.map((l) => l.old), [true]);
    const s = sale(KIND.noCost);
    assert.deepEqual(s.lots.map((l) => [l.unitCost, l.cost, l.gain]), [[null, null, null]]);
    assert.deepEqual([s.ltGain, s.gain], [null, null]);
    near(s.lots[0]!.unitValue, 800, 'the value of a unit is known');
  });
  test('units in lock-in: their lot says so, and their value is outside the figures', () => {
    const s = sale(KIND.elss);
    assert.deepEqual(s.lots.map((l) => [l.term, l.termText]), [['long', 'Long term'], ['locked', 'In lock-in: in no figure']]);
    near(s.outside, 15_000, 'the value in lock-in'); near(s.ltGain, 5_000, 'the free lot');
    assert.deepEqual(s.parts.map((p) => [p.term, Math.round(p.gain as number)]), [['long', 5_000]], 'the units in lock-in are in no part');
  });
  test('D539: a sale is what can be sold: the units still in a lock-in are no part of it, of the value redeemed or of a column of the slide', () => {
    // the tax saver fund: 200 units worth Rs 150 each, the plan names all of them; the 100 bought on 15 Jan 2024 cannot be sold yet
    const s = sale(KIND.elss);
    near(s.units, 100, 'the units sold'); near(s.value, 15_000, 'what is sold'); near(s.unitValue, 150, 'the value of a unit');
    assert.equal(s.whole, false, 'not the whole holding: half of it stays');
    near(s.locked!.units, 100, 'the units in lock-in'); near(s.locked!.value, 15_000, 'their value');
    near(s.parts.reduce((a, p) => a + (p.units as number), 0), s.units as number, 'the parts of the sale are the units sold');
    // the investor: 19,20,000 named by the plan, 19,05,000 sold; the 15,000 on a line of its own, straight under the value redeemed
    const lines = d.investors[0]!.lines;
    assert.deepEqual(lines.slice(0, 2).map((l) => [l.id, l.label, l.printed]), [['redeemed', PLAN_TAX_DETAIL.investorLines.redeemed, 19.05], ['locked', 'In lock-in: not sold, in no figure', null]]);
    near(lines[0]!.amount, 1_905_000, 'the value redeemed'); near(lines[1]!.amount, 15_000, 'in lock-in');
    near(d.sales.reduce((a, x) => a + x.value, 0), 1_905_000, 'the sales add up to the value redeemed');
    // a sale with nothing in a lock-in is as it was, and so are an investor's lines
    assert.deepEqual([sale(KIND.old).locked, sale(KIND.old).whole, sale(KIND.noLots).locked], [null, true, null]);
    const first = planTaxDetail(plan().run());
    assert.ok(first.sales.every((x) => x.locked === null) && !first.investors.some((x) => x.lines.some((l) => l.id === 'locked')), 'no such line where no unit is in a lock-in');
  });
  test('one purchase with no cost on file: the part has its value and no gain', () => {
    assert.deepEqual(sale(KIND.noCost).parts.map((p) => [p.term, p.value, p.gain]), [['long', 800_000, null]]);
  });
});

describe('D469 where a gain is outside the cap on the surcharge (a crypto gain): it bears the rate as entered', () => {
  // One invented investor: a large cap fund bought 10 Jan 2024 for 1,00,000 and worth 2,60,000 (long term: 1,60,000, less the yearly
  // exemption 1,25,000, at 12.5% = 4,375) and a crypto holding bought for 50,000 and worth 1,50,000 (1,00,000 at 30% = 30,000, no
  // set-off, no cap on its surcharge). Tax before surcharge 34,375.
  const WHO = 'Sample Client A', BLUE = 'Sample Bluechip Fund - Regular Plan - Growth', COIN = 'Sample Crypto Basket';
  const OPEN_BOOK: TabBook = {
    book: [hold(WHO, BLUE, 'Large Cap Fund', 'Equity', 'Mutual Funds', 1000, 100000, 260000), hold(WHO, COIN, 'Crypto', 'Equity', 'Crypto', 10, 50000, 150000, { amc: '' })],
    flows: [flow(WHO, BLUE, [2024, 1, 10], 'Purchase', 100, -100000), flow(WHO, COIN, [2025, 6, 1], 'Purchase', 5000, -50000)],
  };
  const { run, keyOf } = plan(OPEN_BOOK, [[BLUE, 10000], [COIN, 10000]]);
  const num = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? v.v as number : null);
  test('nothing entered: gains of 2,60,000 reach no band: tax 34,375, no surcharge, cess 1,375', () => {
    const c = run().engine.clients[0]!;
    near(num(c.tax), 34_375, 'tax'); near(num(c.surcharge), 0, 'surcharge'); near(num(c.cess), 1_375, 'cess'); near(num(c.total), 35_750, 'total');
    assert.deepEqual([c.step!.entered, c.step!.rate, c.step!.income], [null, 0, 260_000]);
  });
  test('10% entered, under the cap: every gain at 10%: 3,437.50', () => {
    const c = run({ ...NO_TAX, surcharge: { [keyOf(WHO)]: 10 } }).engine.clients[0]!;
    near(num(c.surcharge), 3_437.5, 'surcharge'); near(num(c.total), (34_375 + 3_437.5) * 1.04, 'total');
  });
  test('25% entered, above the cap: 15% on the tax of the fund (656.25) and 25% on the tax of the crypto gain (7,500.00): 8,156.25', () => {
    const vm = run({ ...NO_TAX, surcharge: { [keyOf(WHO)]: 25 } }), c = vm.engine.clients[0]!;
    near(num(c.tax), 34_375, 'the tax before surcharge does not move');
    near(num(c.surcharge), 8_156.25, 'surcharge'); near(num(c.cess), 1_701.25, 'cess: 4% of 42,531.25'); near(num(c.total), 44_232.5, 'total');
    assert.deepEqual([c.step!.entered, c.step!.rate, c.step!.cap], [0.25, 0.15, 0.15]);
    assert.equal(vm.paragraphs.find((p) => p.id === 'surcharge')!.text,
      'Surcharge is taken at the rate entered, at most the 15% cap on capital gains: 15%. A gain the cap does not cover bears the rate as entered. Cess of 4% is added on tax and surcharge. Marginal relief is not applied.');
  });
});

describe('D469: the surcharge rate an analyst enters for an investor takes the place of the band', () => {
  const { run, keyOf } = plan();
  const step = (vm: On, label: string) => vm.engine.clients.find((c) => c.clientLabel === label)!;
  const num = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? v.v as number : null);
  test('nothing entered: as before, the band the plan\'s own gains reach (10% for One, nil for Two)', () => {
    const vm = run();
    assert.deepEqual([step(vm, ONE).step!.entered, step(vm, ONE).step!.rate, step(vm, TWO).step!.entered, step(vm, TWO).step!.rate], [null, 0.1, null, 0]);
    near(num(step(vm, ONE).total), KNOWN.one.total, 'One'); near(num(step(vm, TWO).total), KNOWN.two.total, 'Two');
  });
  test('15% entered for One: 7,84,375 x 15% = 1,17,656.25; cess 4% of 9,02,031.25 = 36,081.25; 9,38,112.50', () => {
    const vm = run({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 15 } }), c = step(vm, ONE);
    near(num(c.tax), 784_375, 'the tax before surcharge does not move'); near(num(c.surcharge), 117_656.25, 'surcharge'); near(num(c.cess), 36_081.25, 'cess'); near(num(c.total), 938_112.5, 'total');
    assert.deepEqual([c.step!.entered, c.step!.rate, c.step!.bandRate], [0.15, 0.15, 0.1]);
    near(num(step(vm, TWO).total), KNOWN.two.total, 'the other investor is not touched');
    near(num(vm.engine.family.total), 938_112.5 + KNOWN.two.total, 'the family is the two added up');
    assert.equal(vm.rows[0]!.taxTotal, 938_112.5);
  });
  test('a rate under the band is used as entered: nil for One, and 10% for Two whose gains reach no band', () => {
    const vm = run({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 0, [keyOf(TWO)]: 10 } });
    near(num(step(vm, ONE).surcharge), 0, 'One: no surcharge'); near(num(step(vm, ONE).total), 784_375 * 1.04, 'One: tax and cess');
    near(num(step(vm, TWO).surcharge), 11_937.5, 'Two: 10% of 1,19,375'); near(num(step(vm, TWO).total), (119_375 + 11_937.5) * 1.04, 'Two: 1,36,565');
  });
  test('a rate above the cap on capital gains is held to the cap: 37% entered gives the figures of 15%', () => {
    const vm = run({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 37 } }), c = step(vm, ONE);
    assert.deepEqual([c.step!.entered, c.step!.rate, c.step!.cap], [0.37, 0.15, 0.15]);
    near(num(c.total), 938_112.5, 'as at 15%');
    assert.match(vm.paragraphs.find((p) => p.id === 'surcharge')!.text, new RegExp(`^Surcharge is taken at the rate entered, at most the 15% cap on capital gains, for ${ONE} \\(15%\\)\\. For ${TWO} it is taken by the size`));
    assert.equal(planTaxDetail(vm).investors[0]!.lines.find((l) => l.id === 'surcharge')!.note, '37% entered, held to the 15% cap on capital gains');
  });
  test('the words say which of the two was used, per investor where they differ', () => {
    const scale = 'by the size of these gains alone, after losses and before the exemption (nil up to ₹50 lakh, 10% above ₹50 lakh, 15% above ₹1 crore; here';
    const tail = 'Cess of 4% is added on tax and surcharge. Marginal relief is not applied.';
    const said = (c: TaxChoice): string => run(c).paragraphs.find((p) => p.id === 'surcharge')!.text;
    assert.equal(said(NO_TAX), `Surcharge is taken ${scale} 10% for ${ONE}, nil for ${TWO}); other income, not known here, can raise it to the 15% cap on capital gains. ${tail}`);
    assert.equal(said({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 15 } }), `Surcharge is taken at the rate entered for ${ONE} (15%). For ${TWO} it is taken ${scale} nil); other income, not known here, can raise it to the 15% cap on capital gains. ${tail}`);
    assert.equal(said({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 15, [keyOf(TWO)]: 15 } }), `Surcharge is taken at the rate entered for each investor: 15%. ${tail}`);
    assert.equal(said({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 15, [keyOf(TWO)]: 0 } }), `Surcharge is taken at the rate entered for each investor: 15% for ${ONE}, nil for ${TWO}. ${tail}`);
  });
  test('the basis under Portfolio Actions says it too', () => {
    const basis = (c: TaxChoice): string => run(c).actionsAlone[1]!;
    assert.match(basis(NO_TAX), /^Basis: other income taken as nil for the surcharge; /);
    assert.match(basis({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 15, [keyOf(TWO)]: 15 } }), /^Basis: surcharge at the rate entered; /);
    assert.match(basis({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 15 } }), new RegExp(`^Basis: surcharge at the rate entered for ${ONE}, other income taken as nil for the others; `));
  });
  test('an entry outside 0 to 100 is no entry, and section 7\'s own figures never read the rate', () => {
    const vm = run({ ...NO_TAX, surcharge: { [keyOf(ONE)]: 250 } });
    assert.deepEqual([step(vm, ONE).step!.entered, step(vm, ONE).step!.rate], [null, 0.1]);
  });
  test('the typed text: a number from 0 to 100, a trailing % dropped; a blank or anything else clears the entry', () => {
    assert.deepEqual(['15', ' 15 % ', '12.5%', '0', '100', '.5'].map(readSurcharge), [15, 15, 12.5, 0, 100, 0.5]);
    assert.deepEqual(['', '  ', 'abc', '-5', '101', '15%%', '1e2'].map(readSurcharge), [null, null, null, null, null, null, null]);
  });
  test('setting and clearing an entry: with none left the choices are as before any was entered', () => {
    const a = withSurcharge(NO_TAX, 'client:x', 15);
    assert.deepEqual(a, { slab: {}, used: {}, surcharge: { 'client:x': 15 } });
    assert.deepEqual(withSurcharge(a, 'client:y', 10).surcharge, { 'client:x': 15, 'client:y': 10 });
    assert.deepEqual(withSurcharge(withSurcharge(a, 'client:y', 10), 'client:x', null).surcharge, { 'client:y': 10 });
    const back = withSurcharge(a, 'client:x', null);
    assert.deepEqual(back, { slab: {}, used: {} });
    assert.ok(!('surcharge' in back), 'no empty entry is left behind');
  });
  test('the line for the Review Snapshot names the figure and what it leaves out, in a deck that prints the figure with its basis only', () => {
    const vm = run(), line = 'Tax on the sales, as estimated: ₹10.21 L with surcharge and cess, excluding 1 holding not assessed and gains at the slab rate.';
    assert.equal(vm.headline.nextStep, line);
    assert.deepEqual([planTaxNextStep(vm, 'slide'), planTaxNextStep(vm, 'actions'), planTaxNextStep(vm, 'hidden'), planTaxNextStep(vm, null)], [line, line, null, null]);
    assert.deepEqual([planTaxNextStep(noPlanTax('file'), 'slide'), planTaxNextStep(null, 'slide'), planTaxNextStep(undefined, 'actions')], [null, null, null]);
  });
});

describe('the table adds up as printed, and no investor reads more than a hundredth from his own figure (the miss is spread, one hundredth a row)', () => {
  // rows written out by hand, in rupees; the table prints ₹ Lakh to two decimals, so the figures below are hundredths of a ₹ Lakh
  const row = (key: string, o: Partial<PlanTaxRow>): PlanTaxRow => ({ key, label: key, total: false, redeemed: 0, ltGains: 0, stGains: 0, lossUsed: 0, exemptionUsed: 0, slabGain: 0, tax: 0, extra: 0, taxTotal: 0, noRate: false, ...o });
  const taxed = (key: string, tax: number, extra: number): PlanTaxRow => row(key, { tax, extra, taxTotal: tax + extra });
  /** The total as the engine gives it: the rows added up; an investor whose every gain is at the slab rate adds no tax. */
  const totalOf = (rows: readonly PlanTaxRow[], o: Partial<PlanTaxRow> = {}): PlanTaxRow => {
    const sum = (k: PlanTaxMoney): number => rows.filter((r) => !(r.noRate && (k === 'tax' || k === 'extra' || k === 'taxTotal'))).reduce((a, r) => a + (r[k] as number), 0);
    return { ...row('total', Object.fromEntries(PLAN_TAX_MONEY.map((k) => [k, sum(k)]))), label: 'Total', total: true, ...o };
  };
  const taxes = (rows: PlanTaxRow[]) => planTaxPrinted({ rows, all: totalOf(rows) }).map((p) => [p.at.tax, p.at.extra, p.at.taxTotal]);
  const redeemed = (amounts: number[], all?: Partial<PlanTaxRow>) => { const rows = amounts.map((v, i) => row(`c${i}`, { redeemed: v })); return planTaxPrinted({ rows, all: totalOf(rows, all) }).map((p) => p.at.redeemed); };
  const alike = (n: number): PlanTaxRow[] => Array.from({ length: n }, (_x, i) => taxed(`c${i}`, 82_500, 3_300));

  test('eight investors alike (tax 82,500, with cess 85,800 each): four read 0.82 and four 0.83, never one of them 0.79', () => {
    // 82,500 is 0.825, which rounds to 0.83; eight of them are 6,60,000, 6.60: the rows are four hundredths over. 85,800 rounds to 0.86;
    // eight are 6,86,400, 6.86: two over. Alike rows are served from the first: two give a hundredth in both columns (their surcharge
    // and cess stay 0.03, as 3,300 rounds), two in the tax alone (0.04), four in neither.
    assert.deepEqual(taxes(alike(8)), [[82, 3, 85], [82, 3, 85], [82, 4, 86], [82, 4, 86], [83, 3, 86], [83, 3, 86], [83, 3, 86], [83, 3, 86], [660, 26, 686]]);
  });
  test('sixteen alike: eight hundredths of the tax and three of the tax with cess, each on a row of its own', () => {
    // 13,20,000 is 13.20 against sixteen times 0.83 (13.28); 13,72,800 is 13.73 against sixteen times 0.86 (13.76)
    assert.deepEqual(taxes(alike(16)), [...Array.from({ length: 3 }, () => [82, 3, 85]), ...Array.from({ length: 5 }, () => [82, 4, 86]), ...Array.from({ length: 8 }, () => [83, 3, 86]), [1320, 53, 1373]]);
  });
  test('two investors unlike (the first book): the hundredth goes to the row that then stands nearest to its own figures', () => {
    // One 7,84,375 + 1,12,950 = 8,97,325; Two 1,19,375 + 4,775 = 1,24,150; the family 9,03,750 (9.04) and 10,21,475 (10.21).
    // The taxes round to 7.84 and 1.19: 9.03. Given to Two: 1.20 (0.00625 from 1.19375) and 0.04 of surcharge and cess (0.00775 from
    // 0.04775). Given to One: 7.85 (0.00625) and 1.12 (0.0095 from 1.1295). Two stands nearer.
    assert.deepEqual(taxes([taxed('one', 784_375, 112_950), taxed('two', 119_375, 4_775)]), [[784, 113, 897], [120, 4, 124], [904, 117, 1021]]);
  });
  test('a column of its own: the rows nearest to rounding the other way take the hundredths, of rows alike the first', () => {
    // 10,400 20,400 30,450 5,310 round to 0.10 0.20 0.30 0.05 (0.65); their total 66,560 to 0.67: two hundredths short. 30,450 is
    // nearest to 0.31; 10,400 and 20,400 are equally near to the next hundredth, so the first of them; 5,310 is furthest
    assert.deepEqual(redeemed([10_400, 20_400, 30_450, 5_310]), [11, 20, 31, 5, 67]);
    // three alike: 33,400 each is 0.33, the total 1,00,200 is 1.00
    assert.deepEqual(redeemed([33_400, 33_400, 33_400]), [34, 33, 33, 100]);
  });
  test('a hundredth too many is given up by one row; an investor with nothing keeps nothing, and no amount crosses nothing', () => {
    // 600 each is 0.01 (three of them 0.03), the total 1,800 is 0.02
    assert.deepEqual(redeemed([600, 600, 600, 0]), [0, 1, 1, 0, 2]);
  });
  test('a miss larger than rounding explains (half a hundredth a row) is left to be seen: nothing is moved', () => {
    assert.deepEqual(redeemed([10_000, 10_000], { redeemed: 25_000 }), [10, 10, 25]);
  });
  test('an investor whose every gain is at the slab rate has no tax figure, adds none, and takes no hundredth', () => {
    const rows = [...alike(2), row('slab', { tax: null, extra: null, taxTotal: null, noRate: true })];
    // 1,65,000 is 1.65 against 0.83 twice; 1,71,600 is 1.72, as 0.86 twice
    assert.deepEqual(taxes(rows), [[82, 4, 86], [83, 3, 86], [null, null, null], [165, 7, 172]]);
  });
  test('whatever the family (3,000 drawn at random, alike and unlike, with investors of no tax): every column adds up, every figure within a hundredth of its own', () => {
    let seed = 20261230;
    const next = (): number => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const own = (v: number): number => Math.round(displayRounded(v / 1e5) * 100);
    let moved = 0;
    for (let c = 0; c < 3000; c++) {
      const n = 2 + Math.floor(next() * 23), kind = c % 4, scale = kind === 2 ? 3000 : kind === 3 ? 60_000_000 : 900_000;
      const rows: PlanTaxRow[] = [];
      for (let i = 0; i < n; i++) {
        // kind 0: mostly copies of an earlier investor (a family of alike investors); a tax of nothing now and then
        if (i > 0 && next() < (kind === 0 ? 0.9 : 0.15)) { rows.push({ ...rows[Math.floor(next() * i)]!, key: `c${i}` }); continue; }
        const tax = next() < 0.08 ? 0 : Math.round(next() * scale), rate = [0, 0, 0.1, 0.15, 0.07][Math.floor(next() * 5)]!;
        const amount = (): number => (next() < 0.1 ? 0 : Math.round(next() * scale * 8));
        rows.push({ ...taxed(`c${i}`, tax, Math.round(tax * rate + (tax + tax * rate) * 0.04)), redeemed: amount(), ltGains: amount(), stGains: amount(), lossUsed: amount(), exemptionUsed: Math.round(next() * 125_000), slabGain: amount() });
      }
      const all = totalOf(rows), out = planTaxPrinted({ rows, all }), total = out.at(-1)!, lines = out.slice(0, -1);
      for (const k of PLAN_TAX_MONEY) {
        assert.equal(lines.reduce((a, p) => a + (p.at[k] as number), 0), total.at[k], `family ${c}: ${k} adds up as printed`);
        if (k !== 'extra') assert.equal(total.at[k], own(all[k] as number), `family ${c}: the total of ${k} keeps its own figure`);
        for (const p of lines) {
          const at = p.at[k] as number, v = p.row[k] as number;
          assert.ok(Math.abs(at - own(v)) <= 1, `family ${c}: ${k} of ${p.row.key} reads ${at} where its own figure is ${own(v)}`);
          assert.ok(at * v >= 0 && (v !== 0 || at === 0), `family ${c}: ${k} of ${p.row.key}: ${v} never prints as ${at}`);
          if (at !== own(v)) moved++;
        }
      }
      for (const p of out) assert.equal((p.at.tax as number) + (p.at.extra as number), p.at.taxTotal, `family ${c}: ${p.row.key} adds across`);
      assert.deepEqual(planTaxPrinted({ rows, all }), out, 'the same again');
    }
    assert.ok(moved > 3000, `the draw exercises the rule: ${moved} figures moved`);
  });
});
