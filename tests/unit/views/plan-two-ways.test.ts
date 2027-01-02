// covers: DA-12 AC-20 U-35
// CR-0082: the two ways of a plan's sales for the screen and the workbook (views/plan-two-ways.ts). (1) twoWaysLines is the one
// printing of the lines: the slide's cells are its cells, and it gives the figure behind each: none where there is no figure, 0
// for an amount of nothing; "NA" is never "Nil". (2) A family through the real store, on the synthetic book of the plan in stages
// (two investors, three dates, two years): the lines are the slide's; an investor's tax if sold now is the figure Cost and Tax
// Impact prints for him, and his tax of each year the figure What to Sell, and When prints, worked by hand there; the basis is that
// slide's own words. (3) Every sale by date with its purchases: the units of a date are those of its purchases, each with its term
// on that date. (4) A date the adviser has set is named, in the basis and beside the sale; a fund that two investors sell is named
// with its investor. (5) Nothing where no sale has a later date, and nothing without a figure. Invented books
// (tests/helpers/plan-stages-book.ts, and one of two investors with the same fund, below).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { formatDay } from '../../../app/src/engine/dates.ts';
import { deckInputsOf, planStagesOfState, planTaxOfState, type Store } from '../../../app/src/ui/store.ts';
import { C39_STAGES, c39StageLines } from '../../../app/src/exports/pptx/components/C-39-plan-tax.ts';
import { C32_SLAB } from '../../../app/src/exports/pptx/components/C-32-plan-stages.ts';
import { slideProse } from '../../../app/src/exports/pptx/prose.ts';
import { PLAN_TAX_WORDS, planTaxLines } from '../../../app/src/views/plan-tax-detail.ts';
import type { PlanTaxVM } from '../../../app/src/views/plan-tax-vm.ts';
import { stagesAlone, type PlanStagesVM, type StageCompareLine } from '../../../app/src/views/plan-stages-vm.ts';
import { PLAN_TWO_WAYS, planTwoWays, planTwoWaysSales, twoWaysLines } from '../../../app/src/views/plan-two-ways.ts';
import { withWhen } from '../../../app/src/views/worksheet-vm.ts';
import type { SaleWhen } from '../../../app/src/model/scenario.ts';
import { flow, hold, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { FUND, ONE, SOLD, STAGES_BOOK, TAX, TWO, sellWhole } from '../../helpers/plan-stages-book.ts';

type TaxOn = Extract<PlanTaxVM, { kind: 'tax' }>;
type StagesOn = Extract<PlanStagesVM, { kind: 'stages' }>;
const line = (id: string, label: string, allNow: number | null, staged: number | null, difference: number | null = allNow === null || staged === null ? null : staged - allNow): StageCompareLine => ({ id, label, allNow, staged, difference });
const planned = (book: TabBook, plan: (s: Store) => void): Store => { const s = tabStore(book); plan(s); return s; };
/** "When to sell" set on rows of the plan as the screen sets it: `pick` gives the word for a fund of an investor, or nothing. */
function setWhen(s: Store, pick: (fund: string, investor: string) => SaleWhen | undefined): void {
  const review = s.get().review!, held = new Map(review.holdings.map((h) => [h.id as string, h]));
  for (const r of s.get().scenario.plan.rows) {
    const h = 'holdingIds' in r ? held.get(r.holdingIds[0] as string) : undefined;
    const word = h ? pick(h.instrumentName, review.clients.find((c) => c.id === h.clientId)?.label ?? '') : undefined, row = word === undefined ? null : withWhen(r, word);
    if (row) s.dispatch({ type: 'plan-row-change', id: r.id, row });
  }
}
const read = (s: Store): { tax: TaxOn; stages: StagesOn } => {
  const tax = planTaxOfState(s.get()), stages = planStagesOfState(s.get());
  assert.ok(tax && tax.kind === 'tax' && stages && stages.kind === 'stages');
  return { tax, stages };
};
const lakh = (rupees: number): string => (Math.round(rupees / 1000) / 100).toFixed(2);
const whole = (v: number | null): number | null => (v === null ? null : Math.round(v * 1e4) / 1e4);

describe('the lines of the two ways: one printing for the slide, the screen and the sheet', () => {
  test('the cells, and the figure behind each: none where there is no figure, 0 for an amount of nothing; NA is never Nil', () => {
    const lines = [
      line('value-2026', 'Value sold in 2026-27', 4250, 3000), line('value-2027', 'Value sold in 2027-28', 0, 1250), line('short', 'Short-term gains', 225, 0),
      line('tax', 'Tax with surcharge and cess', 96, null), line('band', 'Of the difference, surcharge alone', null, null, -3),
    ];
    const got = twoWaysLines(lines, 2026);
    assert.deepEqual(got.map((l) => [l.key, l.total, l.cells, l.figures]), [
      ['value-2026', false, ['Value sold in 2026-27', '42.50', '30.00', '-12.50'], [42.5, 30, -12.5]],
      // what selling everything now sells in a later year: the mark of nothing, and the figure 0
      ['value-2027', false, ['Value sold in 2027-28', '-', '12.50', '12.50'], [0, 12.5, 12.5]],
      // a figure that comes to nothing in the unit and is not marked an exact nothing: 0.00
      ['short', false, ['Short-term gains', '2.25', '0.00', '-2.25'], [2.25, 0, -2.25]],
      // not known: "NA", and no figure; a side with no figure of its kind: empty
      ['tax', true, ['Tax with surcharge and cess', '0.96', 'NA', 'NA'], [0.96, null, null]],
      ['band', false, ['Of the difference, surcharge alone', '', '', '-0.03'], [null, null, -0.03]],
    ]);
    for (const l of got) assert.ok(!l.cells.includes(PLAN_TAX_WORDS.nil), l.cells.join(' | '));
    // the slide prints these cells, and its heads and its word for the slab rate are the screen's
    assert.deepEqual(c39StageLines(lines, 2026).map((l) => [l.key, l.kind === 'grandTotal', l.cells]), got.map((l) => [l.key, l.total, l.cells.map(slideProse)]));
    assert.deepEqual([...C39_STAGES.heads], [...PLAN_TWO_WAYS.heads]);
    assert.equal(PLAN_TWO_WAYS.slab, C32_SLAB);
  });
  test('V-274: an amount of exactly nothing has the mark the investors\' table gives it, "Nil" for a tax and "-" for any other amount; one that only rounds to nothing reads 0.00', () => {
    const exact = (l: StageCompareLine, ...nothing: Array<'allNow' | 'staged' | 'difference'>): StageCompareLine => ({ ...l, nothing });
    // one sale that waits whole for the next year: nothing is sold, and nothing taxed, in 2026-27 in stages
    const lines = [
      exact(line('value-2026', 'Value sold in 2026-27', 2000, 0), 'staged'), exact(line('value-2027', 'Value sold in 2027-28', 0, 2000), 'allNow'),
      exact(line('long', 'Long-term gains', 0, 400), 'allNow'), exact(line('short', 'Short-term gains', 400, 0), 'staged'),
      // gains of 300 rupees round to nothing in the unit and are no exact nothing
      line('slab', 'Of these, at the slab rate, in no tax figure', 0, 0),
      exact(line('tax-2026', 'Tax 2026-27', 83, 0), 'staged'), exact(line('tax-2027', 'Tax 2027-28, at today\'s rates', 0, 52), 'allNow'),
      line('tax', 'Tax with surcharge and cess', 83, 52),
    ];
    const got = twoWaysLines(lines, 2026);
    assert.deepEqual(got.map((l) => l.cells.slice(1)), [
      ['20.00', '-', '-20.00'], ['-', '20.00', '20.00'], ['-', '4.00', '4.00'], ['4.00', '-', '-4.00'], ['0.00', '0.00', '0.00'],
      // a year the stages sell nothing in: its tax there is nothing by its meaning, as the tax of 2027-28 if everything is sold now
      ['0.83', '-', '-0.83'], ['-', '0.52', '0.52'], ['0.83', '0.52', '-0.31'],
    ]);
    // the figure behind a mark of nothing is 0, never none
    assert.deepEqual(got.map((l) => l.figures).flat().filter((f) => f === null), []);
    // units are sold in the year and no tax arises: a tax of exactly nothing reads "Nil", each way and in the difference
    const nil = twoWaysLines([line('value-2026', 'Value sold in 2026-27', 2000, 900), exact(line('tax-2026', 'Tax 2026-27', 0, 0), 'allNow', 'staged', 'difference'), exact(line('tax', 'Tax with surcharge and cess', 0, 52), 'allNow')], 2026);
    assert.deepEqual(nil.slice(1).map((l) => [l.cells.slice(1), l.figures]), [[['Nil', 'Nil', 'Nil'], [0, 0, 0]], [['Nil', '0.52', '0.52'], [0, 0.52, 0.52]]]);
    // the slide prints these cells
    assert.deepEqual(c39StageLines(lines, 2026).map((l) => l.cells), got.map((l) => l.cells.map(slideProse)));
  });
});

describe('a family through the store: two investors, three dates, two years', () => {
  const store = planned(STAGES_BOOK, sellWhole(SOLD)), { tax, stages } = read(store), ways = planTwoWays(tax, stages)!;
  test('the screen reads the stages the files read; the lines are the slide\'s; the result is kept', () => {
    const filed = deckInputsOf(store.get(), 'compute')!.scenario!.planStages as StagesOn;
    assert.deepEqual([stages.compare, stages.rows, stages.paragraphs, stages.foot], [filed.compare, filed.rows, filed.paragraphs, filed.foot]);
    assert.deepEqual(ways.lines.map((l) => l.cells.map(slideProse)), c39StageLines(stages.compare, stages.engine.fy).map((l) => l.cells));
    assert.equal(planTwoWays(tax, stages), ways);
  });
  test('by investor: the tax if sold now as Cost and Tax Impact prints it, the tax of each year as What to Sell, and When prints it', () => {
    const printed = planTaxLines(tax, PLAN_TAX_WORDS), now = (label: string): string => printed.find((l) => l.cells[0] === label)!.cells.at(-1)!;
    assert.deepEqual(ways.investors!.heads, ['Investor', 'All now: Tax with surcharge and cess', 'In stages: Tax 2026-27', 'In stages: Tax 2027-28, at today\'s rates']);
    // for the sheet the same three figures are named as the lines of all investors are
    assert.deepEqual(ways.investors!.lines, ['Tax with surcharge and cess: all now', 'Tax 2026-27: in stages', 'Tax 2027-28, at today\'s rates: in stages']);
    // by hand (tests/helpers/plan-stages-book.ts): if sold now One 9,28,213 and Two 1,69,650 of 10,97,863; in stages One 8,97,325 and
    // 7,800, Two 1,59,250 and 6,500, which print 8.98 and 0.08, 1.59 and 0.06 beside 10.57 and 0.14 (tests/unit/views/plan-stages-vm.test.ts)
    assert.deepEqual([now(ONE), now(TWO)], [lakh(TAX.one.allNow), lakh(TAX.two.allNow)]);
    assert.deepEqual(ways.investors!.rows.map((r) => [r.key, r.total, r.cells]), [
      ['c0', false, [ONE, '9.28', '8.98', '0.08']], ['c1', false, [TWO, '1.70', '1.59', '0.06']], ['total', true, ['Total', '10.98', '10.57', '0.14']],
    ]);
    for (const r of ways.investors!.rows) assert.deepEqual(r.figures, r.cells.slice(1).map(Number));
    // the total's three figures are those of the lines of all investors
    const of = (key: string): string[] => ways.lines.find((l) => l.key === key)!.cells;
    assert.deepEqual(ways.investors!.rows.at(-1)!.cells.slice(1), [of('tax-2026')[1], of('tax-2026')[2], of('tax-2027')[2]]);
    assert.deepEqual(of('tax'), ['Tax with surcharge and cess', '10.98', '10.71', '-0.27']);
  });
  test('the basis: that slide\'s own words, the value of a unit among them, and no line of a date set while none is', () => {
    // D548: the slide's sentence on marginal relief is left out here, because the plan's own paragraph on the surcharge, in the same block and on the same sheet, says it
    const NONE = ' Marginal relief is not applied.', own = stagesAlone(stages, true);
    assert.deepEqual([own[1]!.text.endsWith(NONE), tax.paragraphs.filter((p) => p.text.includes(NONE)).length], [true, 1]);
    assert.deepEqual(ways.notes, [own[0]!, { ...own[1]!, text: own[1]!.text.slice(0, -NONE.length) }]);
    assert.deepEqual(ways.notes.map((p) => p.id), ['dates', 'tax']);
    // the three things the basis has to say: how the dates are set, the value of a unit used for every date, next year's rates as an assumption
    const said = ways.notes[0]!.text;
    assert.match(said, /Each unit is sold on the first of these dates on which it is long term, the oldest units first\./);
    assert.ok(said.includes('NAV: market value over units on 30 Sep 2026, used for every date; later amounts move with the market.'), said);
    assert.ok(said.includes('2027-28: its rules are not confirmed; this year\'s rates are used and no exemption is assumed for that year.'), said);
    // V-274: Cost and Tax Impact, which has no column of the value of a unit, leaves that line out of the same paragraph
    assert.ok(!stagesAlone(stages)[0]!.text.includes('NAV'));
  });
  test('every sale by date: the units of a date are those of the purchases sold on it, each with its term on that date', () => {
    const sales = planTwoWaysSales(tax, stages);
    // in the order of What to Sell, and When: each investor's sales under his name; each as that slide has it, and why it goes when it goes
    assert.deepEqual(sales.map((x) => [x.investor, x.name, x.units, whole(x.unitValue), Math.round(x.value), x.gain === null ? null : Math.round(x.gain), x.note]), [
      [ONE, FUND.flexi, 270000, 50, 13500000, 6260000, ''],
      [ONE, FUND.small, 15000, 100, 1500000, 195000, 'Its units at a loss do not wait'],
      [ONE, FUND.bond, 100000, 12.5, 1250000, 250000, 'Still short term on 31 Mar 2028'],
      [ONE, FUND.value, 20000, 45, 900000, -100000, 'At a loss, so it does not wait'],
      [TWO, FUND.mid, 50000, 55, 2750000, 1250000, ''],
      [TWO, FUND.elss, 5000, 90, 450000, 150000, '₹3.60 L more is in its lock-in'],
      [TWO, FUND.focused, 10000, 70, 700000, null, 'Purchases not on file, so no gain or tax'],
    ]);
    const of = (name: string) => sales.find((x) => x.name === name)!;
    // 2,00,000 units long term today, 40,000 long term by March, 30,000 long term only in May 2027: each purchase long term on its date
    assert.deepEqual(of(FUND.flexi).parts.map((p) => [p.sold, p.units, Math.round(p.value), Math.round(p.gain as number), p.note, p.lots.map((l) => [formatDay(l.boughtOn), l.units, l.termText])]), [
      ['Sold now, 30 Sep 2026', 200000, 10000000, 6000000, '', [['15 Jun 2021', 200000, 'Long term']]],
      ['Sold about 25 Mar 2027', 40000, 2000000, 200000, 'The units that waited for this date are long term from 11 Mar 2027', [['10 Mar 2026', 40000, 'Long term']]],
      ['Sold from 6 May 2027', 30000, 1500000, 60000, 'The units that waited for this date are long term from 6 May 2027', [['5 May 2026', 30000, 'Long term']]],
    ]);
    // the recent units of the small cap fund stand at a loss and do not wait: sold now, short term on that date
    assert.deepEqual(of(FUND.small).parts.map((p) => [p.sold, p.units, p.lots.map((l) => [formatDay(l.boughtOn), l.units, l.termText])]), [
      ['Sold now, 30 Sep 2026', 15000, [['3 Feb 2025', 10000, 'Long term'], ['20 Jul 2026', 5000, 'Short term']]],
    ]);
    for (const x of sales) for (const p of x.parts) {
      if (p.lots.length > 0) assert.equal(Math.round(p.lots.reduce((a, l) => a + (l.units as number), 0) * 1000), Math.round((p.units as number) * 1000), `${x.name}, ${p.sold}`);
      assert.ok(p.lots.every((l) => l.units !== null), `${x.name}: units on every purchase`);
    }
    // the tax of a year is what falls to the sales: they add up to the engine's tax of the year, to the rupee
    assert.deepEqual(of(FUND.flexi).taxes.map((t) => t.label), ['Tax 2026-27', 'Tax 2027-28, at today\'s rates']);
    for (const [i, y] of stages.engine.years.entries()) {
      const label = stages.years[i]!.label, fell = sales.flatMap((x) => x.taxes.filter((t) => t.label === label)).reduce((a, t) => a + (t.tax ?? 0), 0);
      assert.ok(Math.abs(fell - (y.total as number)) < 0.5, `${label}: ${fell} of ${y.total}`);
    }
    // gains at the slab rate have no tax figure, and the line says how much they are; a sale in no figure has no purchase and no tax
    assert.deepEqual(of(FUND.bond).taxes, [{ label: 'Tax 2026-27', tax: null, note: 'On the slide: Slab rate; Gains at the slab rate before losses, in no tax figure: ₹2,50,000.00' }]);
    assert.deepEqual([of(FUND.focused).parts.map((p) => [p.sold, p.units, p.gain, p.lots.length]), of(FUND.focused).taxes], [[['Sold now, 30 Sep 2026', 10000, null, 0]], []]);
  });
});

describe('a date set by the adviser, and no later date', () => {
  test('a sale set to now is named in the basis and beside the sale; the other sales keep their dates', () => {
    const store = planned(STAGES_BOOK, sellWhole(SOLD));
    setWhen(store, (fund) => (fund === FUND.mid ? 'now' : undefined));
    const { tax, stages } = read(store), ways = planTwoWays(tax, stages)!;
    assert.deepEqual(ways.notes.map((p) => p.id), ['dates', 'tax', 'set']);
    assert.deepEqual(ways.notes.at(-1), { id: 'set', lead: 'When to sell, as set in the plan.', text: `Now: ${FUND.mid}.` });
    assert.match(ways.notes[0]!.text, /Where the plan sets a date, that date stands/);
    const mid = planTwoWaysSales(tax, stages).find((x) => x.name === FUND.mid)!;
    assert.equal(mid.note, 'When to sell: Now; date set in the plan');
    // all of it now: the units bought in May 2026 are short term on that date
    assert.deepEqual(mid.parts.map((p) => [p.sold, p.units, p.lots.map((l) => [formatDay(l.boughtOn), l.units, l.termText])]), [
      ['Sold now, 30 Sep 2026', 50000, [['10 Feb 2022', 40000, 'Long term'], ['5 May 2026', 10000, 'Short term']]],
    ]);
  });
  test('a fund that two investors sell is named with the investor whose date is set', () => {
    // invented: each investor holds 3,000 units worth Rs 100 each, 2,000 bought at Rs 40 on 15 Jun 2021 and 1,000 at Rs 70 on 5 May 2026
    const SHARED = 'Sample Sigma Flexi Cap Fund - Regular Plan - Growth', KEPT = 'Sample Phi Liquid Fund - Regular Plan - Growth', MF = 'Mutual Funds';
    const book: TabBook = {
      book: [hold(ONE, SHARED, 'Flexi Cap Fund', 'Equity', MF, 3000, 150000, 300000), hold(TWO, SHARED, 'Flexi Cap Fund', 'Equity', MF, 3000, 150000, 300000), hold(ONE, KEPT, 'Liquid Fund', 'Debt', MF, 1000, 1000000, 1100000)],
      flows: [
        flow(ONE, SHARED, [2021, 6, 15], 'Purchase', 40, -80000), flow(ONE, SHARED, [2026, 5, 5], 'Purchase', 70, -70000),
        flow(TWO, SHARED, [2021, 6, 15], 'Purchase', 40, -80000), flow(TWO, SHARED, [2026, 5, 5], 'Purchase', 70, -70000),
        flow(ONE, KEPT, [2025, 12, 1], 'Purchase', 1000, -1000000),
      ],
    };
    const store = planned(book, sellWhole([SHARED]));
    setWhen(store, (_fund, investor) => (investor === ONE ? 'now' : undefined));
    const { tax, stages } = read(store), ways = planTwoWays(tax, stages)!;
    assert.equal(ways.notes.at(-1)!.text, `Now: ${SHARED} (${ONE}).`);
    // One sells his 3,000 units now, 1,000 of them short term; Two's 1,000 recent units wait until they are long term
    const sales = planTwoWaysSales(tax, stages);
    assert.deepEqual(sales.map((x) => [x.investor, x.note, x.parts.map((p) => [p.sold, p.units])]), [
      [ONE, 'When to sell: Now; date set in the plan', [['Sold now, 30 Sep 2026', 3000]]],
      [TWO, '', [['Sold now, 30 Sep 2026', 2000], ['Sold from 6 May 2027', 1000]]],
    ]);
    setWhen(store, (_fund, investor) => (investor === TWO ? 'later' : undefined));
    const next = read(store);
    assert.equal(planTwoWays(next.tax, next.stages)!.notes.at(-1)!.text, `Now: ${SHARED} (${ONE}). Next financial year: ${SHARED} (${TWO}).`);
  });
  test('every sale set to now: nothing of the two ways; and nothing without the plan\'s tax or its stages', () => {
    const store = planned(STAGES_BOOK, sellWhole(SOLD));
    setWhen(store, () => 'now');
    const { tax, stages } = read(store);
    assert.ok(stages.onlyTicked !== null, 'no sale has a later date');
    assert.equal(planTwoWays(tax, stages), null);
    const dated = read(planned(STAGES_BOOK, sellWhole(SOLD)));
    assert.equal(planTwoWays(null, dated.stages), null);
    assert.equal(planTwoWays(dated.tax, null), null);
    assert.equal(planTwoWays(dated.tax, { kind: 'none', reason: 'nothing to sell yet' }), null);
    assert.equal(planTwoWays({ kind: 'none', line: '', reason: '', why: '', actionsNote: '', sells: true }, dated.stages), null);
  });
});

describe('W-340: one word for one tax, by investor', () => {
  const ONLY_BOND: TabBook = {
    book: [...STAGES_BOOK.book.filter((h) => JSON.stringify(h).includes(ONE)), hold(TWO, FUND.mid, 'Corporate Bond Fund', 'Debt', 'Mutual Funds', 50000, 500000, 625000)],
    flows: [...STAGES_BOOK.flows.filter((f) => JSON.stringify(f).includes(ONE)), flow(TWO, FUND.mid, [2024, 8, 1], 'Purchase', 10, -500000)],
  };
  test('an investor with gains at the slab rate alone reads "Slab rate" if sold now too, and the slide\'s "NA" is not changed', () => {
    const { tax, stages } = read(planned(ONLY_BOND, sellWhole([FUND.flexi, FUND.mid]))), ways = planTwoWays(tax, stages)!;
    const two = ways.investors!.rows.find((r) => r.cells[0] === TWO)!;
    assert.equal(planTaxLines(tax, PLAN_TAX_WORDS).find((l) => l.cells[0] === TWO)!.cells.at(-1), 'NA');
    assert.deepEqual(two.cells.slice(1, 3), [PLAN_TWO_WAYS.slab, PLAN_TWO_WAYS.slab]);
    assert.equal(two.figures[0], null);
  });
  test('"NA" stays where a sale of the investor has no purchase on file', () => {
    const book: TabBook = { book: [...ONLY_BOND.book, hold(TWO, FUND.focused, 'Focused Fund', 'Equity', 'Mutual Funds', 10000, 500000, 700000)], flows: ONLY_BOND.flows };
    const { tax, stages } = read(planned(book, sellWhole([FUND.flexi, FUND.mid, FUND.focused]))), ways = planTwoWays(tax, stages)!;
    assert.equal(ways.investors!.rows.find((r) => r.cells[0] === TWO)!.cells[1], 'NA');
  });
});
