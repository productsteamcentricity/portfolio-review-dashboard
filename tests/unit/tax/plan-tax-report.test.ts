// covers: DA-12 E-150 E-155 U-72 Q-52
// CR-0069 (D497, D502): the capital gains report in the tax of a rebalancing plan (views/plan-tax-vm.ts): the exemption it has used and
// the losses it leaves this tax year are one input for the slide, the block, the sheet and the sales on their dates; without a report,
// and with one that holds nothing of this tax year, not a paisa and not a word moves. The book is tests/helpers/plan-tax-book.ts's.
//
// BY HAND, Sample Investor Two (the mid cap fund: long term 12,00,000 and short term 50,000 of gains; the value fund: a long-term loss of
// 2,00,000). Without a report: (12,00,000 - 2,00,000 - 1,25,000) x 12.5% = 1,09,375, + 50,000 x 20% = 10,000: 1,19,375; cess 4,775; 1,24,150.
//   a long-term gain of 1,00,000 realised in June: 25,000 of the exemption is left: 9,75,000 x 12.5% = 1,21,875 + 10,000 = 1,31,875; cess 5,275; 1,37,150
//   one of 2,00,000: none is left: 10,00,000 x 12.5% = 1,25,000 + 10,000 = 1,35,000; cess 5,400; 1,40,400
//   a long-term loss of 3,00,000 realised: 12,00,000 - 5,00,000 - 1,25,000 = 5,75,000 x 12.5% = 71,875 + 10,000 = 81,875; cess 3,275; 85,150
//   a short-term loss of 1,50,000: 50,000 of it to the short-term gain (20%), 1,00,000 to the long-term ones:
//     (12,00,000 - 2,00,000 - 1,00,000 - 1,25,000) = 7,75,000 x 12.5% = 96,875; cess 3,875; 1,00,750
// Sample Investor One is in no such report: 8,97,325 in every case.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { realisedLift, type PlanChange, type PlanTaxClient } from '../../../app/src/engine/tax/plan-tax.ts';
import { planTaxOfReview, realisedLiftOf, realisedOverCap, type PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { planTaxDetail } from '../../../app/src/views/plan-tax-detail.ts';
import { clientKeyOf, NO_TAX, type TaxChoice } from '../../../app/src/views/tax-vm.ts';
import { acceptedCg } from '../../../app/src/ui/cg-state.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { flow, hold, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { familyOf, FUND, KNOWN, ONE, PLAN_TAX_BOOK, SALES, TWO } from '../../helpers/plan-tax-book.ts';
import { statementBytes, toLotSpec, type KaLot } from '../../fixtures/make-cg-tax-lots.ts';
import { lotMaker, SALE } from '../../fixtures/make-cg-sales.ts';
import { accountWithPan } from '../../fixtures/make-cg-statements.ts';

type On = Extract<PlanTaxVM, { kind: 'tax' }>;
const xlsx = loadSheetJS();
const lot = lotMaker();
const EQUITY = { category: 'Flexi Cap Funds', client: TWO };
/** One sale of 1,000 units of 15 Jun 2026, bought 2 May 2024 (long term) or 2 Feb 2026 (short term), at a gain or a loss of `gain` rupees. */
const sold = (gain: number, o: Partial<KaLot> & { short?: boolean } = {}): KaLot => {
  const { short, ...rest } = o;
  return lot(SALE.FLEXI, [2026, 6, 15], 1000, short ? [2026, 2, 2] : [2024, 5, 2], 500, 500 + gain / 1000, { ...EQUITY, ...rest });
};

function planOf(sales: ReadonlyArray<readonly [string, number]> = SALES, book: TabBook = PLAN_TAX_BOOK) {
  const store = tabStore(book), s = store.get(), review = s.review!, irr = s.irr.loaded!.irr;
  const changes: PlanChange[] = review.holdings.map((h) => {
    const before = Math.round((h.cmv.kind === 'value' ? h.cmv.v : 0) * 1e9), part = sales.find(([name]) => name === h.instrumentName)?.[1] ?? 0;
    return { holdingId: h.id, before, after: before - Math.round((before * part) / 10000) };
  });
  const reportOf = (lots: readonly KaLot[]) => {
    store.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: statementBytes(lots.map(toLotSpec), xlsx) });
    store.dispatch({ type: 'cg-accept' });
    const cg = acceptedCg(store.get())?.cg ?? null;
    assert.ok(cg, JSON.stringify(store.get().cg.error));
    return cg;
  };
  const run = (lots: readonly KaLot[] | null, choice: TaxChoice = NO_TAX): On => {
    const vm = planTaxOfReview(review, irr, null, choice, changes, undefined, null, lots === null ? null : reportOf(lots));
    assert.equal(vm.kind, 'tax');
    return vm as On;
  };
  return { run, idOf: (label: string) => review.clients.find((c) => c.label === label)!.id };
}
const of = (vm: On, label: string): PlanTaxClient => vm.engine.clients.find((c) => c.clientLabel === label)!;
const v = (x: { kind: string; v?: number }): number | null => (x.kind === 'value' ? Math.round((x.v as number) * 100) / 100 : null);
const figures = (c: PlanTaxClient) => [c.lossUsed, c.exemptionUsed, v(c.tax), v(c.cess), v(c.total)];
const text = (vm: On, id: string): string => vm.paragraphs.find((p) => p.id === id)!.text;
const REPORT = 'from the capital gains report';
const LIFT = 'With the plan the gains already realised';
/** An investor's gains already realised: the amount, the rate of the band they reach alone, and what the plan adds to their own tax (to the paisa). */
const real = (vm: On, label: string): Array<number | null> | undefined => { const r = of(vm, label).step!.realised; return r && [r.gain, r.rate, r.lift === null ? null : Math.round(r.lift * 100) / 100]; };

describe('the plan\u2019s tax with the capital gains report, by hand', () => {
  test('a long-term gain below the exemption: what is left of it is applied; the investor who is not in the report is as before', () => {
    const vm = planOf().run([sold(100000)]);
    assert.deepEqual(figures(of(vm, TWO)), [200000, 25000, 131875, 5275, 137150]);
    assert.equal(v(of(vm, ONE).total), KNOWN.one.total);
    assert.equal(vm.reportNote, 'The capital gains report counts here for Tax year 2026-27, to 30 Sep 2026, for each investor: the exemption already used; the size of the gains, for the surcharge.');
    assert.ok(text(vm, 'how').includes(`used already in Tax year 2026-27, ${REPORT}: ${TWO} \u20b91,00,000; taken as unused for ${ONE}, as no amount was entered.`), text(vm, 'how'));
    assert.ok(vm.actionsAlone[1]!.includes(`the yearly exemption less the amount used, ${REPORT}`), vm.actionsAlone[1]);
    assert.ok(text(vm, 'outside').includes('Of the gains already realised this tax year only the exemption used, the losses left and, for the surcharge, their size are counted: the tax on them is not in this figure, and all the gains and losses of the year set off together could be taxed less. Losses brought forward are not counted, and every investor'), text(vm, 'outside'));
  });
  test('above the exemption: none is left', () => {
    assert.deepEqual(figures(of(planOf().run([sold(200000)]), TWO)), [200000, 0, 135000, 5400, 140400]);
  });
  test('a long-term loss is set against the plan\u2019s long-term gains, before the exemption', () => {
    const vm = planOf().run([sold(-300000)]);
    assert.deepEqual(figures(of(vm, TWO)), [500000, 125000, 81875, 3275, 85150]);
    assert.ok(text(vm, 'how').includes(`Losses already realised this year and left after set-off, ${REPORT}: ${TWO}, \u20b93,00,000 long term. They are set off against the gains of the plan too.`), text(vm, 'how'));
    assert.ok(vm.actionsAlone[1]!.includes(`losses already realised this year set off too, ${REPORT}`));
    const lines = planTaxDetail(vm).investors.find((x) => x.label === TWO)!.lines;
    assert.deepEqual(lines.filter((l) => l.id === 'lossUsed' || l.id === 'realisedUsed' || l.id === 'exemptionUsed').map((l) => [l.label, l.amount, l.note]),
      [['Losses set off', 500000, ''], ['Of these, losses already realised this year', 300000, REPORT], ['Exemption applied', 125000, `none used already in Tax year 2026-27, ${REPORT}`]]);
  });
  test('a short-term loss goes to the gain taxed highest first, then to the long-term ones', () => {
    assert.deepEqual(figures(of(planOf().run([sold(-150000, { short: true })]), TWO)), [350000, 125000, 96875, 3875, 100750]);
  });
  test('the report\u2019s own set-off stands first: the figure can be above the tax of the year taken as one, never below it', () => {
    // Realised: a short-term loss and a long-term gain of 50,000 each; the loss takes the gain, so nothing is left of either and none of the exemption is used:
    // 1,19,375, as without a report. The year as one: the loss meets the plan's short-term gain (20%) and the long-term gains are 12,50,000 - 2,00,000 - 1,25,000 =
    // 9,25,000 x 12.5% = 1,15,625: 3,750 less. Said on the slide, in no figure.
    const vm = planOf().run([sold(50000), sold(-50000, { short: true })]);
    assert.deepEqual(figures(of(vm, TWO)).slice(0, 3), [200000, 125000, 119375]);
    assert.ok(text(vm, 'outside').includes('all the gains and losses of the year set off together could be taxed less'));
  });
  test('more loss than gain: the rest is said and is in no figure', () => {
    // 15,00,000 realised and 2,00,000 of the plan meet 12,00,000 of long-term gains: those already realised are counted first, 3,00,000 of
    // them and the plan's 2,00,000 find no gain
    const vm = planOf().run([sold(-1500000, { buyNav: 2000, sellNav: 500 })]), c = of(vm, TWO);
    assert.deepEqual(figures(c), [1200000, 0, 10000, 400, 10400]);
    assert.ok(text(vm, 'how').includes(`No gain here for ${TWO}, \u20b93,00,000 long term: it can be carried forward for up to eight tax years, when the return is filed by the due date, and is in no figure here.`), text(vm, 'how'));
    assert.ok(text(vm, 'outside').includes('Losses of \u20b92.00 L meet no gain of the plan; what is left of them at the end of the year can be carried forward for up to eight tax years, when the return is filed by the due date.'), text(vm, 'outside'));
  });
  test('the surcharge band counts the gains already realised this year, of the investor who has them alone', () => {
    // Two, by hand: the plan's gains after losses 10,00,000 + 50,000 = 10,50,000: alone in no band. Realised 60,00,000 (long term, the exemption all used): 70,50,000,
    // above 50 lakh: 10%. Tax 10,00,000 x 12.5% + 10,000 = 1,35,000; surcharge 13,500; cess 4% of 1,48,500 = 5,940; 1,54,440.
    const at = (gain: number) => planOf().run([sold(gain)]);
    const sixty = at(6000000), two = of(sixty, TWO);
    assert.deepEqual([v(two.tax), v(two.surcharge), v(two.cess), v(two.total)], [135000, 13500, 5940, 154440]);
    assert.deepEqual(two.step, { income: 7050000, bandRate: 0.1, rate: 0.1, cap: 0.15, cessRate: 0.04, entered: null, realised: { gain: 6000000, rate: 0.1, lift: 0 } });
    // One is in no line of the report: his own 66,00,000 alone, as without it
    assert.deepEqual([v(of(sixty, ONE).total), of(sixty, ONE).step!.realised], [KNOWN.one.total, undefined]);
    const scale = '(nil up to \u20b950 lakh, 10% above \u20b950 lakh, 15% above \u20b91 crore; here 10%)';
    assert.equal(text(sixty, 'surcharge'), `Surcharge is taken by the size of these gains and, for ${TWO}, of those already realised this year, as in the capital gains report, after losses and before the exemption ${scale}; other income, not known here, can raise it to the 15% cap on capital gains. Cess of 4% is added on tax and surcharge. Marginal relief is not applied.`);
    // the next band: 95,00,000 + 10,50,000 = 1,05,50,000, above 1 crore: 15% = 20,250; cess 4% of 1,55,250 = 6,210; 1,61,460
    assert.deepEqual([v(of(at(9500000), TWO).surcharge), v(of(at(9500000), TWO).total)], [20250, 161460]);
    // the edge: "above" 50 lakh. 39,50,000 + 10,50,000 is 50,00,000: nil. A hundred rupees more: 10%, though neither part reaches it alone
    assert.deepEqual([v(of(at(3950000), TWO).surcharge), v(of(at(3950000), TWO).total)], [0, 140400]);
    assert.deepEqual([v(of(at(3950100), TWO).surcharge), v(of(at(3950100), TWO).total)], [13500, 154440]);
    assert.ok(!text(sixty, 'surcharge').includes('reach a higher surcharge band'), 'the gains already realised were in that band before the plan');
  });
  test('the plan takes the gains already realised to a higher band: what that adds to THEIR tax is said with its amount, and is in no figure', () => {
    // 39,50,100 alone reach no band, with the plan's 10,50,000 the 10% one: their own tax (39,50,100 - 1,25,000) x 12.5% = 4,78,137.50, x 10%, with cess 49,726.30
    const p = planOf(), over = p.run([sold(3950100)]);
    assert.deepEqual([real(over, TWO), v(of(over, TWO).total)], [[3950100, 0, 49726.3], 154440]);
    assert.ok(text(over, 'surcharge').includes(`${LIFT} by ${TWO} reach a higher surcharge band too: about \u20b90.50 L more tax on them, not in this figure. Cess of 4%`), text(over, 'surcharge'));
    // from the 10% band to the 15% one: (95,00,000 - 1,25,000) x 12.5% = 11,71,875, x 5%, with cess 60,937.50
    assert.deepEqual(real(p.run([sold(9500000)]), TWO), [9500000, 0.1, 60937.5]);
    // 1,95,00,000 are at the 15% cap already: the band above 2 crore adds nothing to a gain the cap covers
    const capped = p.run([sold(19500000)]);
    assert.deepEqual(real(capped, TWO), [19500000, 0.15, 0]);
    // both investors: One has 39,00,000, with the 66,00,000 of his plan 1,05,00,000: (39,00,000 - 1,25,000) x 12.5% x 15% x 1.04 = 73,612.50
    const both = p.run([sold(3900000, { client: ONE, accountName: accountWithPan(ONE, 7) }), sold(3950100)]); // each under an own PAN: the fixture gives one PAN to every name it does not know
    assert.deepEqual([real(both, ONE), real(both, TWO)], [[3900000, 0, 73612.5], [3950100, 0, 49726.3]]);
    assert.ok(text(both, 'surcharge').includes(`${LIFT} reach a higher surcharge band too: about \u20b90.74 L more tax on them for ${ONE} and about \u20b90.50 L for ${TWO}, not in this figure.`), text(both, 'surcharge'));
    // a rate entered for the investor is the rate of both: the plan raises nothing
    const typed = p.run([sold(3950100)], { ...NO_TAX, surcharge: { [clientKeyOf(p.idOf(TWO))]: 10 } });
    assert.equal(of(typed, TWO).step!.realised!.lift, 0);
    for (const vm of [capped, typed, p.run([sold(2000000)])]) assert.ok(!text(vm, 'surcharge').includes('reach a higher surcharge band'));
  });
  test('a longer family: each name once, and one amount for all', () => {
    // four investors, each with the holdings of Two and 39,50,100 realised: 49,726.30 each, 1,98,905.20 in all
    const family = familyOf({ book: PLAN_TAX_BOOK.book.filter((r) => r.client === TWO), flows: PLAN_TAX_BOOK.flows.filter((r) => r.includes(TWO)) }, TWO, 4);
    const names = [1, 2, 3, 4].map((n) => `Sample Investor P0${n}`);
    const vm = planOf(SALES, family).run(names.map((client, i) => sold(3950100, { client, accountName: accountWithPan(client, 11 + i) })));
    assert.deepEqual(names.map((n) => real(vm, n)), names.map(() => [3950100, 0, 49726.3]));
    assert.ok(text(vm, 'surcharge').includes(`${LIFT} by ${names.slice(0, 3).join(', ')} and ${names[3]} reach a higher surcharge band too: about \u20b91.99 L more tax on them in all, not in this figure.`), text(vm, 'surcharge'));
  });
  test('without the amount where the tax on them is not known whole: a slab rate not entered; with it once it is', () => {
    // 45,00,000 of a debt fund at the slab rate, with the plan 55,50,000: the 10% band. At 30%: 13,50,000 of tax, x 10%, with cess 1,40,400
    const p = planOf(), bond = [lot(SALE.BOND, [2026, 7, 8], 1000, [2025, 6, 2], 500, 5000, { client: TWO, asset: 'Debt', category: 'Corporate Bond Funds' })];
    const open = p.run(bond);
    assert.deepEqual(real(open, TWO), [4500000, 0, null]);
    assert.ok(text(open, 'surcharge').includes(`${LIFT} by ${TWO} reach a higher surcharge band too: the surcharge this adds to their tax is not in this figure. Cess of 4%`), text(open, 'surcharge'));
    const typed = p.run(bond, { ...NO_TAX, slab: { [clientKeyOf(p.idOf(TWO))]: 30 } });
    assert.deepEqual(real(typed, TWO), [4500000, 0, 140400]);
    assert.ok(text(typed, 'surcharge').includes('about \u20b91.40 L more tax on them, not in this figure.'), text(typed, 'surcharge'));
  });
  test('past 2 crore: a gain of the plan that the cap holds moves no slab-rate gain to the band above it (D549, V-284)', () => {
    // 1,95,00,000 realised with a debt fund; the plan's 10,50,000 are equity alone. The bands above 15% are read without the capped gains: 1,95,00,000 before and after. The figures
    // are as they were: the exemption is whole, as nothing long term is realised: (8,75,000 x 12.5% + 10,000) x 1.15 x 1.04 = 1,42,772.50
    const p = planOf(), key = clientKeyOf(p.idOf(TWO)), bond = [lot(SALE.BOND, [2026, 7, 8], 1000, [2025, 6, 2], 500, 20000, { client: TWO, asset: 'Debt', category: 'Corporate Bond Funds' })];
    for (const choice of [NO_TAX, { ...NO_TAX, slab: { [key]: 30 } }]) {
      const vm = p.run(bond, choice);
      assert.deepEqual([real(vm, TWO), of(vm, TWO).step!.bandRate, of(vm, TWO).step!.rate, v(of(vm, TWO).total), of(vm, TWO).overCap], [[19500000, 0.15, null], 0.25, 0.15, 142772.5, undefined]);
      assert.ok(!text(vm, 'surcharge').includes('above the 15% cap'), text(vm, 'surcharge'));
    }
  });
  test('the step from band to band, by hand: never half a figure', () => {
    const at = (tax: { capped: number; open: number } | null, alone: number, both: number): number | null => { const x = realisedLift(tax, alone, both, 0.15, 0.04); return x === null ? null : Math.round(x * 100) / 100; };
    // 1,00,000 of tax held to the cap and 50,000 that is not; cess 4%
    assert.deepEqual([at({ capped: 100000, open: 0 }, 0, 0.1), at({ capped: 100000, open: 50000 }, 0.1, 0.15), at({ capped: 100000, open: 0 }, 0.1, 0.25)], [10400, 7800, 5200]);
    // above the cap the tax regime decides the surcharge of a gain no cap holds; a tax not known is no figure; no higher band is nothing, whatever is known
    assert.deepEqual([at({ capped: 100000, open: 50000 }, 0.1, 0.25), at(null, 0, 0.1), at(null, 0.1, 0.1), at({ capped: 100000, open: 0 }, 0.25, 0.37)], [null, null, 0, 0]);
  });
  test('the band: the report\u2019s gains after their own set-off; a rate entered stands over it', () => {
    // 60,00,000 long term less a long-term loss of 25,00,000 = 35,00,000, with the plan 45,50,000: no band
    const less = planOf().run([sold(6000000), sold(-2500000)]);
    assert.deepEqual([real(less, TWO), v(of(less, TWO).surcharge)], [[3500000, 0, 0], 0]);
    // a short-term loss meets a long-term gain too: the same 35,00,000
    assert.deepEqual(real(planOf().run([sold(6000000), sold(-2500000, { short: true })]), TWO), [3500000, 0, 0]);
    // a long-term loss meets no short-term gain: 60,00,000 stays, and the loss goes to the plan's long-term gains
    const kept = planOf().run([sold(6000000, { short: true }), sold(-300000)]);
    assert.deepEqual([real(kept, TWO), of(kept, TWO).step!.income], [[6000000, 0.1, 0], 6750000]);
    const { run, idOf } = planOf();
    const typed = of(run([sold(6000000)], { ...NO_TAX, surcharge: { [clientKeyOf(idOf(TWO))]: 0 } }), TWO);
    assert.deepEqual([v(typed.surcharge), v(typed.total)], [0, 140400]);
  });
  test('two names under one PAN: neither the exemption nor the loss is taken for either, and both are said', () => {
    const vm = planOf().run([sold(-100000, { accountName: accountWithPan(TWO, 5) }), sold(-200000, { client: ONE, accountName: accountWithPan(ONE, 5) })]);
    // no exemption: Two (12,00,000 - 2,00,000) x 12.5% + 10,000; One 64,00,000 x 12.5%
    assert.deepEqual(figures(of(vm, TWO)).slice(0, 3), [200000, 0, 135000]);
    assert.equal(v(of(vm, ONE).tax), 800000);
    assert.ok(text(vm, 'how').endsWith(`Losses already realised this year that no figure here counts, ${REPORT}: ${ONE} and ${TWO}, \u20b93,00,000 long term: the report counts two names as one person, by their PAN, and the tax is worked out for each name.`), text(vm, 'how'));
    assert.ok(text(vm, 'outside').includes('Gains already booked this tax year and losses brought forward are not counted'));
    assert.equal(vm.reportNote, 'The capital gains report has sales of Tax year 2026-27, to 30 Sep 2026, but cannot say the exemption these investors have used: none is applied for them.');
  });
  test('one name under two PANs: whose loss, whose gain and whose exemption it is cannot be said, so none is taken for the name', () => {
    const pans = (a: number, b: number): On => planOf().run([sold(a, { accountName: accountWithPan(TWO, 5) }), sold(b, { accountName: accountWithPan(TWO, 6) })]);
    const lost = pans(-100000, -200000);
    // no exemption, and the plan's own loss alone: (12,00,000 - 2,00,000) x 12.5% + 10,000
    assert.deepEqual(figures(of(lost, TWO)).slice(0, 3), [200000, 0, 135000]);
    assert.ok(text(lost, 'how').endsWith(`Losses already realised this year that no figure here counts, ${REPORT}: ${TWO}, \u20b93,00,000 long term: the report has this name under more than one PAN, so it cannot be said whose loss it is.`), text(lost, 'how'));
    assert.deepEqual([real(pans(6000000, 6000000), TWO), v(of(pans(6000000, 6000000), TWO).surcharge)], [undefined, 0]);
  });
  test('an exemption typed for the investor stands over the report\u2019s', () => {
    const p = planOf(), vm = p.run([sold(100000)], { ...NO_TAX, used: { [clientKeyOf(p.idOf(TWO))]: 50000 } });
    // 75,000 left: 9,25,000 x 12.5% = 1,15,625 + 10,000
    assert.deepEqual(figures(of(vm, TWO)).slice(0, 3), [200000, 75000, 125625]);
    assert.ok(!text(vm, 'how').includes(REPORT));
  });
  test('a loss of the plan that finds no gain could meet a gain already realised: said, in no figure', () => {
    // One sells the small cap fund alone: a short-term loss of 3,00,000. Realised: 2,00,000 long term, of which 75,000 is still taxed
    const vm = planOf([[FUND.small, 10000]]).run([sold(200000, { client: ONE })]);
    assert.ok(text(vm, 'outside').endsWith(`Losses of the plan that find no gain here could be set against gains already realised this year, ${REPORT}: the gains still taxed would fall by up to \u20b975,000 for ${ONE}. The tax this would save is in no figure here.`), text(vm, 'outside'));
  });
});

/**
 * D549 by hand (V-284, M1): the 25% and 37% bands are read on income WITHOUT the gains the 15% cap holds. One investor, no other income; each fund sold whole has a gain of
 * 1,00,00,000: the equity one long term (12.5%, capped), the debt one at the slab rate (no cap). The slab-rate gains, realised + the plan's:
 *   A1  equity 1,50,00,000 and debt 5,00,000 realised, equity sold:  5,00,000 both ways: no
 *   A2  debt 1,95,00,000, equity sold:                              1,95,00,000 both ways: no
 *   A3  debt 1,95,00,000, debt sold:                                1,95,00,000 -> 2,95,00,000: yes, 25%
 *   A3b the same, both sold:                                        yes, 25%
 *   A4  debt 4,50,00,000, equity sold:                              4,50,00,000, in the 25% band with or without the plan: no
 * The tax: A1 the exemption is used: 1,00,00,000 x 12.5% x 1.15 x 1.04 = 14,95,000; A2, A3b, A4: (1,00,00,000 - 1,25,000) x 12.5% x 1.15 x 1.04 = 14,76,312.50; A3: no figure.
 */
describe('gains at the slab rate past 2 crore (D549)', () => {
  const SOLO = 'Sample Investor Solo', MF = 'Mutual Funds', EQ = 'Sample Alpha Flexi Cap Fund - Regular Plan - Growth', DB = 'Sample Gamma Corporate Bond Fund - Regular Plan - Growth';
  const own = (c: string): TabBook => ({ book: [hold(c, EQ, 'Flexi Cap Fund', 'Equity', MF, 100000, 10000000, 20000000), hold(c, DB, 'Corporate Bond Fund', 'Debt', MF, 100000, 10000000, 20000000)],
    flows: [flow(c, EQ, [2022, 6, 15], 'Purchase', 100, -10000000), flow(c, DB, [2024, 6, 14], 'Purchase', 100, -10000000)] });
  const debt = (g: number, client = SOLO, o: Partial<KaLot> = {}): KaLot => lot(SALE.BOND, [2026, 7, 8], 1000, [2025, 6, 2], 100000, 100000 + g / 1000, { client, asset: 'Debt', category: 'Corporate Bond Funds', ...o });
  const equity = (g: number, short = false): KaLot => sold(g, { client: SOLO, buyNav: 100000, sellNav: 100000 + g / 1000, short });
  const run = (lots: readonly KaLot[], sells: readonly string[], choice: (key: string) => TaxChoice = () => NO_TAX): On => { const p = planOf(sells.map((n) => [n, 10000] as const), own(SOLO)); return p.run(lots, choice(clientKeyOf(p.idOf(SOLO)))); };
  const SAYS = 'The plan can take the gains already realised at the slab rate to a surcharge band above the 15% cap on capital gains: what this adds to their tax is';
  const words = (vm: On): string => vm.paragraphs.find((p) => p.id === 'surcharge')?.text ?? '';
  const seen = (vm: On): unknown[] => [words(vm).includes('above the 15% cap'), of(vm, SOLO).overCap ?? null, v(of(vm, SOLO).total)];
  test('the five cases of the review, by hand', () => {
    assert.deepEqual(seen(run([equity(15000000), debt(500000)], [EQ])), [false, null, 1495000], 'A1');
    assert.deepEqual(seen(run([debt(19500000)], [EQ])), [false, null, 1476312.5], 'A2');
    assert.deepEqual(seen(run([debt(19500000)], [DB])), [true, 0.25, null], 'A3');
    assert.deepEqual(seen(run([debt(19500000)], [EQ, DB])), [true, 0.25, 1476312.5], 'A3b');
    assert.deepEqual(seen(run([debt(45000000)], [EQ])), [false, null, 1476312.5], 'A4');
  });
  test('in words: before the cess where the plan has a tax; in a paragraph of its own where it sells slab-rate funds only', () => {
    assert.ok(words(run([debt(19500000)], [EQ, DB])).endsWith(` cap on capital gains. ${SAYS} not in this figure. Cess of 4% is added on tax and surcharge. Marginal relief is not applied.`));
    const only = run([debt(19500000)], [DB]).paragraphs.find((p) => p.id === 'surcharge')!;
    assert.deepEqual([only.lead, only.text], ['Surcharge.', `${SAYS} in no figure here. Marginal relief is not applied.`]);
    assert.equal(run([debt(5000000)], [DB]).paragraphs.some((p) => p.id === 'surcharge'), false, 'no paragraph where nothing moves');
  });
  test('the edges: above 2 crore, not at it; from 25% to 37%; the slab rate entered or not', () => {
    assert.deepEqual([seen(run([debt(10000000)], [DB])).slice(0, 2), seen(run([debt(10000100)], [DB])).slice(0, 2)], [[false, null], [true, 0.25]]);
    assert.deepEqual([seen(run([debt(45000000)], [DB])).slice(0, 2), seen(run([debt(20000100)], [DB])).slice(0, 2)], [[true, 0.37], [false, null]]);
    assert.deepEqual(seen(run([debt(19500000)], [DB], (k) => ({ ...NO_TAX, slab: { [k]: 30 } }))).slice(0, 2), [true, 0.25]);
  });
  test('nothing is said where nothing is added: no slab-rate gain realised, a slab rate of nil, a surcharge rate entered', () => {
    for (const [name, vm] of Object.entries({
      capped: run([equity(19500000)], [DB]), nil: run([debt(19500000)], [DB], (k) => ({ ...NO_TAX, slab: { [k]: 0 } })),
      typed: run([debt(19500000)], [DB], (k) => ({ ...NO_TAX, surcharge: { [k]: 25 } })), typedBoth: run([debt(19500000)], [EQ, DB], (k) => ({ ...NO_TAX, surcharge: { [k]: 25 } })),
    })) assert.deepEqual(seen(vm).slice(0, 2), [false, null], name);
  });
  test('after set-off, and only where the amount is known whole', () => {
    // 1,05,00,000 less a short-term loss of 10,00,000, set at 30% against the slab-rate gains first: 95,00,000 + 1,00,00,000 = 1,95,00,000: no. Without the loss 2,05,00,000: yes
    const at30 = (k: string): TaxChoice => ({ ...NO_TAX, slab: { [k]: 30 } });
    assert.deepEqual([seen(run([debt(10500000), equity(-1000000, true)], [DB], at30))[0], seen(run([debt(10500000)], [DB], at30))[0]], [false, true]);
    // the slab rate not entered: the loss can meet no other gain, so the same amounts are known
    assert.deepEqual([seen(run([debt(10500000), equity(-1000000, true)], [DB]))[0], seen(run([debt(19500000), equity(-1000000, true)], [DB]))[0]], [false, true]);
    // beside a long-term gain of 20,00,000 it can meet either, by the rate that is not known: nothing is guessed. With 30% entered it meets the slab-rate gains: 1,85,00,000 + 1,00,00,000
    const three = [debt(19500000), equity(2000000), equity(-1000000, true)];
    assert.deepEqual([seen(run(three, [DB]))[0], seen(run(three, [DB], at30))[0]], [false, true]);
  });
  test('a family: the investor whose every sale is at the slab rate is named beside the other one\u2019s tax', () => {
    const OTHER = 'Sample Investor Duo', a = own(SOLO), b = own(OTHER);
    const book: TabBook = { book: [a.book[1]!, b.book[0]!], flows: [a.flows[1]!, b.flows[0]!] };
    const vm = planOf([[EQ, 10000], [DB, 10000]], book).run([debt(19500000)]);
    assert.ok(words(vm).includes(` The plan can take the gains already realised at the slab rate by ${SOLO} to a surcharge band above the 15% cap on capital gains: what this adds to their tax is not in this figure. Cess of 4%`), words(vm));
  });
  test('said once: where the sentence on a higher band stands already, this one does not', () => {
    const c = (rate: number) => ({ overCap: 0.25, step: { income: 0, bandRate: 0.25, rate: 0.15, cap: 0.15, cessRate: 0.04, entered: null, realised: { gain: 1, rate, lift: null } } });
    assert.deepEqual([realisedOverCap(c(0.1)), realisedLiftOf(c(0.1)), realisedOverCap(c(0.15)), realisedLiftOf(c(0.15))], [false, null, true, undefined]);
  });
});

describe('where the report says nothing of this tax year', () => {
  const same = (lots: readonly KaLot[] | null): void => {
    const plain = planOf().run(null);
    const { reportNote, ...rest } = planOf().run(lots);
    assert.deepEqual(JSON.parse(JSON.stringify(rest)), JSON.parse(JSON.stringify(plain)));
    assert.equal(reportNote, lots === null ? undefined : 'The capital gains report holds no sale of these investors in Tax year 2026-27 to 30 Sep 2026, the tax year of this plan: it changes nothing here.');
    assert.ok(!JSON.stringify(plain).includes('capital gains report'));
  };
  test('no report: byte for byte as before', () => {
    same(null);
    const c = of(planOf().run(null), TWO);
    assert.deepEqual([v(c.tax), v(c.cess), v(c.total)], [KNOWN.two.tax, KNOWN.two.cess, KNOWN.two.total]);
  });
  test('sales of the last tax year alone count for that year: two tax years are never mixed', () => same([sold(500000, { sell: [2026, 1, 15] }), sold(-300000, { sell: [2025, 12, 15] })]));
  test('a sale after the date of the review is in no figure', () => same([sold(500000, { sell: [2026, 10, 15] }), sold(-300000, { sell: [2027, 1, 15] })]));
  test('a report of people who are not of this review', () => same([sold(500000, { client: 'Sample Client Z' })]));
});
