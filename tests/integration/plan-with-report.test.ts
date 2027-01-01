// covers: DA-09 DA-12 E-150 U-72 KI-001
// CR-0069 (D497, D502): the capital gains report reaches every reader of the plan's tax through the real store: the slide Cost and Tax
// Impact, the block of section 6 and the sheet (one view-model), and the same sales on their dates (What to Sell, and When); loaded
// after the plan is made, replaced or removed, each follows. The book is tests/helpers/plan-stages-book.ts's, every fund sold whole.
//
// BY HAND, Sample Investor Two (long term 13,50,000 and short term 50,000 if all is sold now; on the dates 13,50,000 long term this tax
// year and 50,000 long term in the next one, at 12.5% without an exemption):
//   no report:                       all now 1,69,650; on the dates 1,59,250 + 6,500 = 1,65,750
//   a long-term gain of 1,00,000 realised in June: 25,000 of the exemption is left this year: all now (13,25,000 x 12.5% + 10,000) x 1.04 = 1,82,650;
//                                    on the dates 13,25,000 x 12.5% x 1.04 = 1,72,250 + 6,500 = 1,78,750
//   a long-term loss of 2,00,000:    all now ((13,50,000 - 2,00,000 - 1,25,000) x 12.5% + 10,000) x 1.04 = 1,43,650;
//                                    on the dates 10,25,000 x 12.5% x 1.04 = 1,33,250 + 6,500 = 1,39,750
//   a long-term loss of 20,00,000:   all now 10,000 x 1.04 = 10,400; on the dates nil + 6,500: what is left of the loss, 6,50,000, stays in this year
//   a long-term gain of 60,00,000:   no exemption is left, and the band is read with it (D508): all now (13,50,000 x 12.5% + 10,000) = 1,78,750, surcharge
//                                    10% (74,00,000), cess 4%: 2,04,490; on the dates 1,68,750, 10% (73,50,000) and cess: 1,93,050, and in the next year, by
//                                    its own gains alone, 6,500: 4,940 less, of which 6,250 x 10% x 1.04 = 650 is surcharge alone

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf, planStagesOfState, planTaxOfState, type Store } from '../../app/src/ui/store.ts';
import { planTaxSheetRows } from '../../app/src/exports/xlsx/sheets/plan-tax.ts';
import { planTwoWays, planTwoWaysSales } from '../../app/src/views/plan-two-ways.ts';
import { planTaxDetail } from '../../app/src/views/plan-tax-detail.ts';
import { capitalGainsOf } from '../../app/src/ui/cg-views.ts';
import { surchargeBelowOf, withSurcharge } from '../../app/src/views/plan-tax-detail.ts';
import { clientKeyOf, withRates } from '../../app/src/views/tax-vm.ts';
import { withWhen } from '../../app/src/views/worksheet-vm.ts';
import { loadSheetJS } from '../helpers/sheetjs.ts';
import { flow, hold, tabStore } from '../helpers/tax-tab-book.ts';
import { COSTS_MORE, FUND, ONE, sellWhole, SLAB, SLAB_BOOK, SOLD, STAGES_BOOK, TAX, TWO } from '../helpers/plan-stages-book.ts';
import { statementBytes, toLotSpec, type KaLot } from '../fixtures/make-cg-tax-lots.ts';
import { lotMaker, SALE } from '../fixtures/make-cg-sales.ts';

const xlsx = loadSheetJS();
const lot = lotMaker();
const sold = (gain: number, o: Partial<KaLot> = {}): KaLot => lot(SALE.FLEXI, [2026, 6, 15], 1000, [2024, 5, 2], 5000, 5000 + gain / 1000, { category: 'Flexi Cap Funds', client: TWO, ...o });
const load = (s: Store, lots: readonly KaLot[]): void => {
  s.dispatch({ type: 'cg-picked', fileName: 'report.xlsx', bytes: statementBytes(lots.map(toLotSpec), xlsx) });
  s.dispatch({ type: 'cg-accept' });
  assert.equal(s.get().cg.error, null);
};
const rupee = (v: { kind: string; v?: number }): number | null => (v.kind === 'value' ? Math.round(v.v as number) : null);
/** An investor's tax with surcharge and cess: all sold now, by the slide, by the block, and on the dates by tax year. */
function seen(s: Store, label: string) {
  const deck = deckInputsOf(s.get(), 'compute')!.scenario!, block = planTaxOfState(s.get()), stages = deck.planStages!;
  assert.ok(deck.planTax?.kind === 'tax' && block === deck.planTax && stages.kind === 'stages', 'one view-model for the slide and the block');
  const own = (cs: ReadonlyArray<{ clientLabel: string | null; total: { kind: string; v?: number } }>): number | null => { const c = cs.find((x) => x.clientLabel === label); return c ? rupee(c.total) : null; };
  assert.equal(own(deck.planTax.engine.clients), own(stages.engine.allNow.clients), 'all now is the same figure on both slides');
  return { now: own(deck.planTax.engine.clients), years: stages.engine.years.map((y) => own(y.tax.clients)), deck, stages };
}
const text = (x: { paragraphs: ReadonlyArray<{ id: string; text: string }> }, id: string): string => x.paragraphs.find((p) => p.id === id)?.text ?? '';

describe('the capital gains report in every figure of the plan\u2019s tax', () => {
  const s = tabStore(STAGES_BOOK);
  sellWhole(SOLD)(s);
  test('without it: the figures of the two records', () => {
    const { now, years } = seen(s, TWO);
    assert.deepEqual([now, years], [TAX.two.allNow, [TAX.two.thisYear, TAX.two.later]]);
  });
  test('the exemption the report has used, now and on this year\u2019s dates; the next year starts whole', () => {
    load(s, [sold(100000)]);
    const { now, years, deck, stages } = seen(s, TWO);
    assert.deepEqual([now, years], [182650, [172250, 6500]]);
    assert.deepEqual([seen(s, ONE).now, seen(s, ONE).years], [TAX.one.allNow, [TAX.one.thisYear, TAX.one.later]], 'the investor who is not in it');
    assert.ok(deck.planTax?.kind === 'tax' && text(deck.planTax, 'how').includes('from the capital gains report'));
    assert.ok(stages.kind === 'stages' && text(stages, 'basis').includes('the yearly exemption less the amount used, from the capital gains report'), stages.kind === 'stages' ? text(stages, 'basis') : '');
  });
  test('a loss already realised: this year alone, both ways', () => {
    load(s, [sold(-200000)]);
    const { now, years } = seen(s, TWO);
    assert.deepEqual([now, years], [143650, [133250, 6500]]);
  });
  test('more loss than this year\u2019s gains: the next year\u2019s tax starts without it, and that is said', () => {
    load(s, [sold(-2000000)]);
    const { now, years, stages } = seen(s, TWO);
    assert.deepEqual([now, years], [10400, [0, 6500]]);
    assert.ok(stages.kind === 'stages' && /A loss of \u20b96\.50 L that finds no gain in 2026-27 is not carried into 2027-28 here/.test(text(stages, 'tax')), stages.kind === 'stages' ? text(stages, 'tax') : '');
  });
  test('gains already realised lift the surcharge band of this year alone, both ways (D508)', () => {
    load(s, [sold(6000000)]);
    const { now, years, deck, stages } = seen(s, TWO);
    assert.deepEqual([now, years], [204490, [193050, 6500]]);
    assert.deepEqual([seen(s, ONE).now, seen(s, ONE).years], [TAX.one.allNow, [TAX.one.thisYear, TAX.one.later]], 'the investor who is not in it');
    assert.ok(stages.kind === 'stages' && deck.planTax?.kind === 'tax');
    const two = stages.engine.clients.find((c) => c.clientLabel === TWO)!;
    assert.deepEqual([Math.round(two.less!), Math.round(two.band!)], [4940, 650]);
    assert.ok(text(stages, 'tax').includes('only because each year is read on its own gains, this year with those already realised, and other income is taken as nil.'), text(stages, 'tax'));
    assert.match(text(deck.planTax, 'surcharge'), /by the size of these gains and, for Sample Investor Two, of those already realised this year, as in the capital gains report, after losses and before the exemption/);
    // a rate entered below that band is said so, with what the band counts; without the report the plan's own gains reach none (D519)
    const key = clientKeyOf(s.get().review!.clients.find((c) => c.label === TWO)!.id);
    s.dispatch({ type: 'tax-choice', choice: withSurcharge(s.get().tax, key, 5) });
    assert.deepEqual(surchargeBelowOf(planTaxOfState(s.get())), { [key]: 'Below the 10% that the gains of this plan and those already realised this year reach: the tax may be higher.' });
    s.dispatch({ type: 'cg-remove' });
    assert.deepEqual(surchargeBelowOf(planTaxOfState(s.get())), {});
    s.dispatch({ type: 'tax-choice', choice: withSurcharge(s.get().tax, key, null) });
  });
  test('the two ways of section 6 and of the sheet read the same report: 60,00,000 already realised, by hand on the units (CR-0082, W-322)', () => {
    // Two, from the units. Now: 40,000 mid cap units x (55 - 25) = 12,00,000 and 5,000 tax saver units x (90 - 60) = 1,50,000 long term, 10,000 mid cap units x (55 - 50) = 50,000 short term;
    // on the dates the 13,50,000 this tax year, the 50,000 in the next. Tax 2,04,490; 1,93,050 and 6,500 (the head of this file). One: 9,28,213; 8,97,325 and 7,800 (TAX).
    // Together 11,32,703: 11.33, of which 9.28 and 2.05 (9.28213 and 2.0449: Two is nearer to rounding up). This year 10,90,375 and next 14,300, 11,04,675 in all: 11.05 = 10.91 + 0.14,
    // of which 8.98 + 1.93 and 0.08 + 0.06. The difference 28,028: 0.28. Surcharge alone: One's 7,500 and Two's 6,250 x 10% x 1.04 = 780 + 650 = 1,430: 0.01
    load(s, [sold(6000000)]);
    const tax = planTaxOfState(s.get()), stages = planStagesOfState(s.get()), two = planTwoWays(tax, stages)!;
    assert.ok(tax?.kind === 'tax' && stages?.kind === 'stages');
    assert.deepEqual(two.investors!.rows.map((r) => r.cells), [[ONE, '9.28', '8.98', '0.08'], [TWO, '2.05', '1.93', '0.06'], ['Total', '11.33', '10.91', '0.14']]);
    assert.deepEqual(two.lines.slice(-4).map((l) => l.cells), [['Tax 2026-27', '11.33', '10.91', '-0.42'], ['Tax 2027-28, at today\'s rates', '-', '0.14', '0.14'], ['Tax with surcharge and cess', '11.33', '11.05', '-0.28'], ['Of the difference, surcharge alone', '', '', '-0.01']]);
    // behind them, sale by sale: Two's units on each date, and his tax of each year shared over them
    const own = planTwoWaysSales(tax, stages).filter((x) => x.investor === TWO), of = (fy: string): number => Math.round(own.flatMap((x) => x.taxes).filter((t) => t.label.startsWith(`Tax ${fy}`)).reduce((a, t) => a + (t.tax ?? 0), 0));
    assert.deepEqual(own.find((x) => x.name === FUND.mid)!.parts.map((p) => [p.units, p.gain]), [[40000, 1200000], [10000, 50000]]);
    assert.deepEqual([of('2026-27'), of('2027-28')], [193050, 6500]);
    // D548: once in the block and once on the sheet, though the paragraph of the other slide follows
    const NONE = 'Marginal relief is not applied.', times = (x: unknown): number => JSON.stringify(x).split(NONE).length - 1;
    assert.deepEqual([times([tax.paragraphs, two.notes]), times(planTaxSheetRows(tax, stages)), times(two.notes)], [1, 1, 0]);
  });
  test('among an investor\u2019s lines the units in a lock-in and the losses of the report stand side by side', () => {
    load(s, [sold(-200000)]);
    const tax = planTaxOfState(s.get());
    assert.ok(tax?.kind === 'tax');
    // 42,60,000 in the plan, of which 4,000 tax saver units x 90 are locked: 39,00,000 sold
    const lines = planTaxDetail(tax).investors.find((x) => x.label === TWO)!.lines, at = (id: string) => lines.find((l) => l.id === id)?.amount;
    assert.deepEqual([at('redeemed'), at('locked'), at('lossUsed'), at('realisedUsed')], [3900000, 360000, 200000, 200000]);
    assert.deepEqual(lines.slice(0, 6).map((l) => l.id), ['redeemed', 'locked', 'ltGains', 'stGains', 'lossUsed', 'realisedUsed']);
  });
  test('what a higher band adds to the tax on the gains already realised: beside the two ways only where they differ in it, with its amount', () => {
    // 36,20,000 realised, alone in no band. With everything sold now (14,00,000) 50,20,000: 10%; on this year's dates (13,50,000) 49,70,000: none. Their own tax
    // (36,20,000 - 1,25,000) x 12.5% = 4,36,875, x 10%, with cess 45,435. The plan: now 1,78,750 x 1.1 x 1.04 = 2,04,490; on the dates 1,68,750 x 1.04 = 1,75,500, and 6,500
    load(s, [sold(3620000)]);
    const apart = seen(s, TWO);
    assert.deepEqual([apart.now, apart.years], [204490, [175500, 6500]]);
    assert.ok(apart.stages.kind === 'stages' && apart.deck.planTax?.kind === 'tax');
    const lift = 'The gains already realised this year reach a higher surcharge band too, which is in no figure here: about \u20b90.45 L more tax on them if everything is sold now, none if sold on these dates.';
    assert.ok(text(apart.stages, 'tax').includes(lift), text(apart.stages, 'tax'));
    assert.ok(text(apart.deck.planTax, 'surcharge').includes('reach a higher surcharge band too: about \u20b90.45 L more tax on them, not in this figure.'), text(apart.deck.planTax, 'surcharge'));
    // 38,00,000: 52,00,000 and 51,50,000, the 10% band both ways: nothing to weigh between them, and Cost and Tax Impact says it
    load(s, [sold(3800000)]);
    const same = seen(s, TWO);
    assert.ok(same.stages.kind === 'stages' && same.deck.planTax?.kind === 'tax');
    assert.ok(!text(same.stages, 'tax').includes('reach a higher surcharge band'), text(same.stages, 'tax'));
    assert.ok(text(same.deck.planTax, 'surcharge').includes('reach a higher surcharge band too: about \u20b90.48 L more tax on them, not in this figure.'), text(same.deck.planTax, 'surcharge'));
  });
  test('"Marginal relief is not applied" stands with every surcharge and every higher band (D548)', () => {
    const NONE = 'Marginal relief is not applied.', words = (): string => { const { stages } = seen(s, TWO); return stages.kind === 'stages' ? text(stages, 'tax') : ''; };
    load(s, [sold(3620000)]);
    assert.ok(words().endsWith(`none if sold on these dates. ${NONE}`) && words().split(NONE).length === 2, words());
  });
  test('gains at the slab rate past 2 crore: said where the plan\u2019s own slab-rate gains move them on one of the two ways, never for a gain the cap holds (D549, V-284)', () => {
    const debt = (g: number) => lot(SALE.BOND, [2026, 7, 8], 1000, [2025, 6, 2], 100000, 100000 + g / 1000, { client: TWO, asset: 'Debt', category: 'Corporate Bond Funds' });
    const CAN = ' The gains already realised this year at the slab rate can reach a surcharge band above the 15% cap on capital gains', NONE = 'Marginal relief is not applied.';
    const words = (x: Store): string => { const { stages } = seen(x, TWO); return stages.kind === 'stages' ? text(stages, 'tax') : ''; };
    // 1,86,20,000 realised at the slab rate; the plan's gains are equity alone (14,00,000 now, 13,50,000 on this year's dates): 2,00,20,000 and 1,99,70,000 in all, but
    // 1,86,20,000 without the capped gains, both ways
    load(s, [debt(18620000)]);
    assert.ok(words(s) !== '' && !words(s).includes('surcharge band'), words(s));
    // a gold fund, 3,00,000 at the slab rate now and long term from May 2027; 1,98,00,000 realised: 2,01,00,000 now, the 25% band; on the dates 1,98,00,000, as alone
    const gold = tabStore(SLAB_BOOK);
    sellWhole([SLAB.gold])(gold); load(gold, [debt(19800000)]);
    assert.ok(words(gold).endsWith(`${CAN} if everything is sold now, and not if sold from 6 May 2027: what this adds to their tax is in no figure here. ${NONE}`), words(gold));
    // a debt fund, 2,00,000 at the slab rate on every date, set for the next tax year: 2,00,50,000 now, 1,98,50,000 this year on the dates
    const bond = tabStore(SLAB_BOOK);
    sellWhole([SLAB.bond])(bond); load(bond, [debt(19850000)]);
    assert.ok(!words(bond).includes('surcharge band'), 'sold now, there is one way: Cost and Tax Impact says it');
    const row = bond.get().scenario.plan.rows[0]!;
    bond.dispatch({ type: 'plan-row-change', id: row.id, row: withWhen(row, 'later')! });
    assert.ok(words(bond).endsWith(`, so the two ways are not compared.${CAN} if everything is sold now, and not if sold from 1 Apr 2027: what this adds to their tax is in no figure here. ${NONE}`), words(bond));
  });
  test('a higher band below the cap is the same one both ways though all the gains together pass 2 crore on one of them', () => {
    // 95,00,000 realised at the slab rate, alone in the 10% band. The plan: an equity fund, 60,00,000 long term now and 60,00,000 long term in May 2027. All the gains: 2,15,00,000 now and
    // 1,55,00,000 on this year's dates; without the capped ones 95,00,000 both ways, so the surcharge on them is 15% both ways: nothing to weigh
    const NAME = FUND.mid, book = { book: [hold(TWO, NAME, 'Mid Cap Fund', 'Equity', 'Mutual Funds', 200000, 8000000, 20000000), SLAB_BOOK.book[1]!],
      flows: [flow(TWO, NAME, [2022, 2, 10], 'Purchase', 40, -4000000), flow(TWO, NAME, [2026, 5, 5], 'Purchase', 40, -4000000), SLAB_BOOK.flows[1]!] };
    const own = tabStore(book);
    sellWhole([NAME])(own); load(own, [lot(SALE.BOND, [2026, 7, 8], 1000, [2025, 6, 2], 500, 10000, { client: TWO, asset: 'Debt', category: 'Corporate Bond Funds' })]);
    const { stages, deck } = seen(own, TWO);
    assert.ok(stages.kind === 'stages' && deck.planTax?.kind === 'tax');
    assert.ok(!text(stages, 'tax').includes('The gains already realised this year'), text(stages, 'tax'));
    assert.ok(text(deck.planTax, 'surcharge').includes('With the plan the gains already realised reach a higher surcharge band too: the surcharge this adds to their tax is not in this figure.'), text(deck.planTax, 'surcharge'));
  });
  test('one entry for an investor\u2019s surcharge rate: typed beside the realised gains it is the plan\u2019s too, and the other way round', () => {
    load(s, [sold(200000)]);
    const key = clientKeyOf(s.get().review!.clients.find((c) => c.label === TWO)!.id);
    const row = () => capitalGainsOf(s.get(), null)!.realised.rows.find((r) => r.investor === TWO)!;
    const step = () => { const t = planTaxOfState(s.get()); return t?.kind === 'tax' ? t.engine.clients.find((c) => c.clientLabel === TWO)!.step : null; };
    assert.deepEqual([row().surchargeRate, step()!.entered], [{ value: null, note: 'not typed' }, null]);
    s.dispatch({ type: 'tax-choice', choice: withRates(s.get().tax, { ...row().rates, surcharge: 10 }, true) });
    assert.deepEqual([s.get().tax.surcharge, row().surchargeRate!.value, step()!.entered], [{ [key]: 10 }, 10, 0.1]);
    s.dispatch({ type: 'tax-choice', choice: withSurcharge(s.get().tax, key, 15) });
    assert.deepEqual([row().surchargeRate!.value, step()!.entered], [15, 0.15]);
    s.dispatch({ type: 'tax-choice', choice: withRates(s.get().tax, { ...row().rates, surcharge: null }, true) });
    assert.deepEqual(['surcharge' in s.get().tax, row().surchargeRate!.value, step()!.entered], [false, null, null]);
  });
  test('a loss of the plan that could meet a gain already realised: on its dates it finds no gain of the plan, not no gain of the year', () => {
    // One sells a fund at a short-term loss of 5,00,000 now and one whose gain of 4,00,000 waits for May 2027. Realised in June: 2,00,000 long term, 75,000 of it taxed
    const own = tabStore(COSTS_MORE);
    sellWhole([FUND.value, FUND.flexi])(own);
    const words = (): string => { const { stages } = seen(own, ONE); return stages.kind === 'stages' ? text(stages, 'tax') : ''; };
    assert.ok(words().includes('A loss of \u20b95.00 L that finds no gain in 2026-27 is not carried into 2027-28 here'), words());
    load(own, [sold(200000, { client: ONE })]);
    assert.ok(words().includes('A loss of \u20b95.00 L that finds no gain of the plan in 2026-27 is not carried into 2027-28 here'), words());
  });
  test('the report removed: as before it was loaded', () => {
    s.dispatch({ type: 'cg-remove' });
    const { now, years, deck, stages } = seen(s, TWO);
    assert.deepEqual([now, years], [TAX.two.allNow, [TAX.two.thisYear, TAX.two.later]]);
    assert.ok(!JSON.stringify([deck.planTax, stages]).includes('capital gains report'));
  });
});
