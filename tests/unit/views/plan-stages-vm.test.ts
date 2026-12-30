// covers: E-119 DA-09 DA-11 BR-9.3 DA-12
// CR-0067 (D465, D470, D471): the view-model of What to Sell, and When (views/plan-stages-vm.ts) through the real store: the
// rows in hundredths of a lakh, adding up as printed down every column and across every row; the reasons for the timing; the words
// on the two ways, also where the stages cost more; what is assumed for the later year; the lines for Cost and Tax Impact; why
// there is no slide. The amounts are worked by hand on the synthetic books of tests/helpers/plan-stages-book.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf, type Store } from '../../../app/src/ui/store.ts';
import { PLAN_STAGES, stageYear, type PlanStagesVM, type StageRow } from '../../../app/src/views/plan-stages-vm.ts';
import { PLAN_TAX } from '../../../app/src/views/plan-tax-vm.ts';
import { withWhen } from '../../../app/src/views/worksheet-vm.ts';
import type { SaleWhen } from '../../../app/src/model/scenario.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { AS_ON, flow, hold, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import { COSTS_MORE, FUND, LONG_LOSS, ONE, SOLD, STAGES_BOOK, TWENTY, TWENTY_BOOK, TWO, sellWhole } from '../../helpers/plan-stages-book.ts';
import { KIND, KINDS_BOOK, KINDS_SALES, sell } from '../../helpers/plan-tax-book.ts';
import { nodeWiring } from '../../helpers/node-wiring.ts';
import { memoryPrefs } from '../../helpers/sample-review.ts';
import { createStore } from '../../../app/src/ui/store.ts';

type On = Extract<PlanStagesVM, { kind: 'stages' }>;
const planned = (book: TabBook, plan: (s: Store) => void): Store => { const s = tabStore(book); plan(s); return s; };
const stagesOf = (s: Store): PlanStagesVM => deckInputsOf(s.get(), 'compute')!.scenario!.planStages!;
const on = (vm: PlanStagesVM): On => { if (vm.kind !== 'stages') throw new Error(vm.reason); return vm; };
/** The view-model once "When to sell" is set on some funds as the screen sets it: on the plan's row, through the store. '' takes it off. */
function dated(s: Store, when: Readonly<Record<string, SaleWhen | ''>>): On {
  const name = new Map(s.get().review!.holdings.map((h) => [h.id as string, h.instrumentName]));
  for (const r of s.get().scenario.plan.rows) {
    const word = 'holdingIds' in r ? when[name.get(r.holdingIds[0] as string) ?? ''] : undefined, row = word === undefined ? null : withWhen(r, word);
    if (row) s.dispatch({ type: 'plan-row-change', id: r.id, row });
  }
  return on(stagesOf(s));
}
const said = (vm: On, id: string): string => { const p = vm.paragraphs.find((x) => x.id === id); return p ? `${p.lead} ${p.text}` : ''; };
/** A row as the slide holds it: name, by date [units, hundredths of a lakh], units, value, gain, tax. */
const seen = (r: StageRow): unknown[] => [r.name, ...r.at.map((x) => (x === null ? null : [x.units, x.value])), r.units, r.value, r.gain, [...r.tax]];
const total = (xs: ReadonlyArray<number | null>): number => xs.reduce<number>((a, x) => a + (x ?? 0), 0);
/** Every column adds up to its total through the investors, and every row across its dates. */
function addsUp(vm: On): void {
  const sales = vm.rows.filter((r) => r.kind === 'sale'), investors = vm.rows.filter((r) => r.kind === 'investor'), all = vm.rows.find((r) => r.kind === 'total');
  for (const r of vm.rows) assert.equal(total(r.at.map((x) => x?.value ?? null)), r.value, `${r.name}: across the dates`);
  for (const r of sales) if (r.units !== null) assert.ok(Math.abs(total(r.at.map((x) => x?.units ?? null)) - r.units) < 1e-6, `${r.name}: the units of the dates are the units sold`);
  const cols: Array<[string, (r: StageRow) => number | null]> = [
    ...vm.dates.map((d, k): [string, (r: StageRow) => number | null] => [d.key, (r) => r.at[k]?.value ?? null]), ['value', (r) => r.value], ['gain', (r) => r.gain],
    ...vm.years.map((y, k): [string, (r: StageRow) => number | null] => [`tax ${y.fy}`, (r) => (typeof r.tax[k] === 'number' ? r.tax[k] as number : null)]),
  ];
  const own = new Map(investors.map((g) => [g.key, [] as StageRow[]]));
  let at: string | null = null;
  for (const r of vm.rows) { if (r.kind === 'investor') at = r.key; else if (r.kind === 'sale' && at !== null) own.get(at)!.push(r); }
  for (const [what, of] of cols) {
    for (const g of investors) assert.equal(total(own.get(g.key)!.map(of)), of(g) ?? 0, `${g.name}: ${what}`);
    if (all) assert.equal(total(sales.map(of)), of(all) ?? 0, `total: ${what}`);
  }
}

describe('the plan of the synthetic book: two investors, three dates, two years', () => {
  const store = planned(STAGES_BOOK, sellWhole(SOLD)), vm = on(stagesOf(store));
  test('the dates and the years, each in its words', () => {
    assert.deepEqual(vm.dates.map((d) => d.label), ['Now, 30 Sep 2026', 'About 25 Mar 2027', 'From 6 May 2027']);
    assert.deepEqual(vm.years.map((y) => y.label), ['Tax 2026-27', 'Tax 2027-28, at today\'s rates']);
    assert.deepEqual([2026, 2099].map(stageYear), ['2026-27', '2099-00']);
  });
  test('each row against the answers worked by hand, in hundredths of a lakh; the plan\'s order under each investor', () => {
    // The tax of One in 2026-27, 8,97,325, over long-term gains of 62,00,000 and 2,00,000: 8.69 and 0.28; of Two, 1,59,250 over 12,00,000 and
    // 1,50,000: 1.42 and 0.18. As printed 8.97 and 1.59 miss the total 10.57 by a hundredth, which stands on the largest line under it.
    assert.deepEqual(vm.rows.map(seen), [
      [ONE, [null, 13650], [null, 2000], [null, 1500], null, 17150, 6605, [898, 7]],
      [FUND.flexi, [200000, 10000], [40000, 2000], [30000, 1500], 270000, 13500, 6260, [870, 7]],
      [FUND.small, [15000, 1500], null, null, 15000, 1500, 195, [28, 'none']],
      [FUND.bond, [100000, 1250], null, null, 100000, 1250, 250, ['slab', 'none']],
      [FUND.value, [20000, 900], null, null, 20000, 900, -100, ['nil', 'none']],
      [TWO, [null, 3350], null, [null, 550], null, 3900, 1400, [159, 7]],
      [FUND.mid, [40000, 2200], null, [10000, 550], 50000, 2750, 1250, [141, 7]],
      [FUND.elss, [5000, 450], null, null, 5000, 450, 150, [18, 'none']],
      [FUND.focused, [10000, 700], null, null, 10000, 700, null, ['unknown', 'none']],
      ['Total', [null, 17000], [null, 2000], [null, 2050], null, 21050, 8005, [1057, 14]],
    ]);
    addsUp(vm);
  });
  test('the value of one unit, rupees, of a fund and never of several', () => {
    assert.deepEqual(vm.rows.map((r) => (r.nav === null ? null : Math.round(r.nav * 1e4) / 1e4)), [null, 50, 100, 12.5, 45, null, 55, 90, 70, null]);
  });
  test('why units go before they are long term, and what cannot be sold', () => {
    assert.deepEqual(vm.rows.map((r) => r.timing), [
      '', '', 'its units at a loss do not wait', 'still short term on 31 Mar 2028', 'at a loss, so it does not wait',
      '', '', '\u20b93.60 L more is in its lock-in', 'purchases not on file, so no gain or tax', '',
    ]);
  });
  test('the words on the two ways: both taxes, the years, the difference and what waits for it', () => {
    assert.equal(said(vm, 'tax'), 'Tax, all now or on these dates. If everything is sold now, the estimated tax with surcharge and cess is \u20b910.98 L; sold on these dates it is \u20b910.71 L: \u20b910.57 L for 2026-27 and \u20b90.14 L for 2027-28. '
      + 'That is \u20b90.27 L less, 0.67% of the \u20b940.50 L that stays invested until the later dates and moves with the market.');
  });
  test('what is not in the tax, how the dates are set, the basis', () => {
    assert.equal(said(vm, 'left-out'), 'Not in the tax. 1 holding not assessed, units in lock-in and gains at the slab rate.');
    assert.equal(said(vm, 'dates'), 'How the dates are set. Each unit is sold on the first of these dates on which it is long term, the oldest units first. Units at a loss, short term on every date, or not assessed, do not wait.');
    assert.deepEqual(vm.paragraphs.map((p) => p.id), ['tax', 'left-out', 'basis', 'dates']);
  });
  test('the footnote: the NAV and its date once, the dealing day, the year that is not confirmed, how the tax is shared, the exit load', () => {
    assert.deepEqual(vm.foot, [
      'NAV: market value over units on 30 Sep 2026, used for every date; later amounts move with the market.',
      'About 25 Mar 2027: a few days before the financial year ends; confirm the dealing day.',
      '2027-28: its rules are not confirmed; this year\'s rates are used and no exemption is assumed for that year.',
      'Tax: with surcharge and cess, shared over the funds by their taxed gain.',
      'Exit load: not assessed. Planning estimates, not tax advice.',
    ]);
  });
  test('the value of one unit is the NAV of funds; where a sale is no mutual fund, its NAV or price', () => {
    const share = 'Sample Upsilon Industries Limited';
    const mixed = on(stagesOf(planned({ book: [...STAGES_BOOK.book, hold(TWO, share, 'Direct Equity', 'Equity', 'Equity', 400, 300000, 500000, { amc: '' })], flows: STAGES_BOOK.flows }, sellWhole([FUND.mid, share]))));
    assert.deepEqual([vm.oneUnit, mixed.oneUnit], ['NAV', 'NAV or price']);
    assert.equal(mixed.foot[0], 'NAV or price: market value over units on 30 Sep 2026, used for every date; later amounts move with the market.');
  });
  test('the lines for Cost and Tax Impact: all now beside the stages, and the difference', () => {
    // gains before losses: long 75,50,000 all now, 78,60,000 in stages; short 5,60,000 (the bond fund's 2,50,000 among them) and 2,50,000
    assert.deepEqual(vm.compare.map((l) => [l.label, l.allNow, l.staged, l.difference]), [
      ['Value sold in 2026-27', 21050, 19000, -2050], ['Value sold in 2027-28', 0, 2050, 2050],
      ['Long-term gains', 7550, 7860, 310], ['Short-term gains', 560, 250, -310],
      ['Tax 2026-27', 1098, 1057, -41], ['Tax 2027-28, at today\'s rates', 0, 14, 14],
      ['Tax with surcharge and cess', 1098, 1071, -27],
    ]);
  });
  test('the reason of a row: the plan row that sells the holding is given with it', () => {
    const rows = store.get().scenario.plan.rows.map((r) => r.id as string);
    assert.deepEqual(vm.rows.filter((r) => r.kind === 'sale').map((r) => r.rowIds), rows.map((id) => [id]));
  });
  test('no long dash, no engine word, no file name and no advice in the words', () => {
    const all = [...vm.rows.map((r) => r.timing), ...vm.paragraphs.map((p) => `${p.lead} ${p.text}`), ...vm.foot, ...vm.dates.map((d) => d.label), ...vm.years.map((y) => y.label), ...vm.compare.map((l) => l.label)].join('\n');
    assert.ok(!/[\u2013\u2014]/.test(all));
    assert.ok(!/\bIRR\b|base file|harvest|PARTIAL|section \d|recommend|should|better|save/i.test(all), all);
  });
});

describe('one date, one year', () => {
  test('units that are all sold now: one date, no other date is named, and the words say that waiting gains nothing', () => {
    const vm = on(stagesOf(planned(STAGES_BOOK, sellWhole([FUND.bond, FUND.elss]))));
    assert.deepEqual([vm.dates.map((d) => d.label), vm.years.map((y) => y.label)], [['Now, 30 Sep 2026'], ['Tax 2026-27']]);
    assert.deepEqual(vm.paragraphs.map((p) => p.id), ['tax', 'left-out', 'basis']);
    // Two alone is taxed: 1,50,000 less 1,25,000 x 12.5% and cess = 3,250
    assert.equal(said(vm, 'tax'), 'Tax. The estimated tax with surcharge and cess is \u20b90.03 L. Every unit above is sold now: it is long term already, or it would gain nothing by waiting.');
    assert.ok(!vm.foot.some((f) => /later amounts|dealing day|not confirmed/.test(f)), vm.foot.join(' '));
    addsUp(vm);
  });
  test('one investor: his sales and a total, no line with his name', () => {
    const vm = on(stagesOf(planned(STAGES_BOOK, sellWhole([FUND.mid, FUND.elss]))));
    assert.deepEqual(vm.rows.map((r) => r.kind), ['sale', 'sale', 'total']);
    addsUp(vm);
  });
  test('one date, and it is a later one: the words name it', () => {
    // 40,000 units of 5 May 2026 with a gain of 4,00,000: now 20% and cess, 83,200; from 6 May 2027 12.5% and cess, 52,000
    const vm = on(stagesOf(planned(COSTS_MORE, sellWhole([FUND.flexi]))));
    assert.deepEqual([vm.dates.map((d) => d.label), vm.years.map((y) => y.label), vm.rows.length], [['From 6 May 2027'], ['Tax 2027-28, at today\'s rates'], 1]);
    assert.equal(said(vm, 'tax'), 'Tax, all now or on this date. If everything is sold now, the estimated tax with surcharge and cess is \u20b90.83 L; sold from 6 May 2027 it is \u20b90.52 L. '
      + 'That is \u20b90.31 L less, 1.55% of the \u20b920.00 L that stays invested until the later date and moves with the market.');
    assert.equal(said(vm, 'dates'), 'How the dates are set. Each unit is sold once it is long term, the oldest units first. Units at a loss, or short term even then, do not wait.');
    assert.deepEqual(vm.compare.map((l) => [l.label, l.allNow, l.staged]), [
      ['Value sold in 2026-27', 2000, 0], ['Value sold in 2027-28', 0, 2000], ['Long-term gains', 0, 400], ['Short-term gains', 400, 0],
      ['Tax 2026-27', 83, 0], ['Tax 2027-28, at today\'s rates', 0, 52], ['Tax with surcharge and cess', 83, 52],
    ]);
  });
  test('one sale: no total', () => assert.deepEqual(on(stagesOf(planned(STAGES_BOOK, sellWhole([FUND.mid])))).rows.map((r) => r.kind), ['sale']));
});

describe('stages that cost more than selling everything now', () => {
  const plan = (b: TabBook): On => on(stagesOf(planned(b, sellWhole([FUND.value, FUND.flexi]))));
  const LOSS = ' A loss of \u20b95.00 L that finds no gain in 2026-27 is not carried into 2027-28 here; carried forward, it could lower that year\'s tax.';
  test('the words say so, and why: the loss of this year finds no gain in it', () => {
    const vm = plan(COSTS_MORE);
    assert.equal(said(vm, 'tax'), 'Tax, all now or on these dates. If everything is sold now, the estimated tax with surcharge and cess is nil; sold on these dates it is \u20b90.52 L: nil for 2026-27 and \u20b90.52 L for 2027-28. '
      + `That is \u20b90.52 L more than selling everything now.${LOSS}`);
    assert.deepEqual(vm.compare.at(-1), { id: 'tax', label: 'Tax with surcharge and cess', allNow: 0, staged: 52, difference: 52 });
  });
  test('a long-term loss takes no short-term gain: all now 83,200, in stages 52,000, and the loss is named all the same', () => {
    const vm = plan(LONG_LOSS);
    assert.equal(said(vm, 'tax'), 'Tax, all now or on these dates. If everything is sold now, the estimated tax with surcharge and cess is \u20b90.83 L; sold on these dates it is \u20b90.52 L: nil for 2026-27 and \u20b90.52 L for 2027-28. '
      + `That is \u20b90.31 L less, 1.55% of the \u20b920.00 L that stays invested until the later date and moves with the market.${LOSS}`);
  });
});

describe('"When to sell", each of its four choices set on the plan through the store', () => {
  // One sells the flexi cap fund whole, 2,70,000 units at 50: 2,00,000 long term now (gain 60,00,000), 40,000 from 11 March 2027 (2,00,000),
  // 30,000 from 6 May 2027 (60,000). All now: (60,00,000 - 1,25,000) x 12.5% + 2,60,000 x 20% = 7,86,375; surcharge 10%, cess 4%: 8,99,613.
  const plan = (): Store => planned(STAGES_BOOK, sellWhole([FUND.flexi])), F = FUND.flexi;
  /** The units on each date, the tax by year, the words on the tax, and those of the row. */
  const read = (vm: On): unknown[] => [vm.dates.map((d, i) => [d.label, vm.rows[0]!.at[i]!.units]), [...vm.rows[0]!.tax], said(vm, 'tax'), vm.rows[0]!.timing];
  const word = (s: Store): unknown => (s.get().scenario.plan.rows[0] as { when?: unknown }).when;
  const NOW = 'If everything is sold now, the estimated tax with surcharge and cess is \u20b99.00 L; sold';
  // 2026-27: (62,00,000 - 1,25,000) x 12.5% = 7,59,375, with surcharge and cess 8,68,725; 2027-28: 60,000 x 12.5% and cess = 7,800; together 8,76,525
  const TWO_YEARS = 'on these dates it is \u20b98.77 L: \u20b98.69 L for 2026-27 and \u20b90.08 L for 2027-28. That is \u20b90.23 L less,';
  test('"As soon as long term", the choice of every new row: each unit on the first date on which it is; also once another choice is taken off', () => {
    const s = plan(), want = [
      [['Now, 30 Sep 2026', 200000], ['About 25 Mar 2027', 40000], ['From 6 May 2027', 30000]], [869, 8],
      `Tax, all now or on these dates. ${NOW} ${TWO_YEARS} 0.66% of the \u20b935.00 L that stays invested until the later dates and moves with the market.`, '',
    ];
    assert.deepEqual([read(on(stagesOf(s))), word(s)], [want, undefined]);
    dated(s, { [F]: 'march' });
    assert.deepEqual([read(dated(s, { [F]: '' })), word(s)], [want, undefined]);
  });
  test('"Now": every unit on the review\'s date, the short-term units too', () => {
    const s = plan(), vm = dated(s, { [F]: 'now' });
    assert.deepEqual([read(vm), word(s)], [[[['Now, 30 Sep 2026', 270000]], [900],
      'Tax. The estimated tax with surcharge and cess is \u20b99.00 L. Every unit above is sold now: it is long term already, it would gain nothing by waiting, or the plan sets it so.', 'date set in the plan'], 'now']);
  });
  test('"In March, once long term": nothing before it; units still short term then wait, and the row and the note on the dates say so', () => {
    const s = plan(), vm = dated(s, { [F]: 'march' });
    assert.deepEqual([read(vm), word(s)], [[[['About 25 Mar 2027', 240000], ['From 6 May 2027', 30000]], [869, 8],
      `Tax, all now or on these dates. ${NOW} ${TWO_YEARS} 0.17% of the \u20b9135.00 L that stays invested until the later dates and moves with the market.`, 'set for March in the plan; units still short term then wait'], 'march']);
    assert.ok(said(vm, 'dates').endsWith(' Where the plan sets a date, that date stands; of a sale set for March, units still short term then wait.'), said(vm, 'dates'));
  });
  test('"Next financial year": every unit on the first day on which all are long term, at this year\'s rates and with no exemption', () => {
    // 62,60,000 x 12.5% = 7,82,500, surcharge 10%, cess 4%: 8,95,180
    const s = plan(), vm = dated(s, { [F]: 'later' });
    assert.deepEqual([read(vm), word(s)], [[[['From 6 May 2027', 270000]], [895],
      `Tax, all now or on this date. ${NOW} from 6 May 2027 it is \u20b98.95 L. That is \u20b90.05 L less, 0.04% of the \u20b9135.00 L that stays invested until the later date and moves with the market.`, 'date set in the plan'], 'later']);
    assert.ok(said(vm, 'dates').endsWith(' Where the plan sets a date, that date stands.'), said(vm, 'dates'));
  });
  test('a sale of part of a holding has the choice too: the units are the plan\'s, 2,02,500 of 2,70,000', () => {
    const vm = dated(planned(STAGES_BOOK, sell([[F, 7500]])), { [F]: 'later' });
    assert.deepEqual([vm.dates.map((d) => d.label), vm.rows[0]!.at.map((x) => x!.units), vm.rows[0]!.units], [['From 1 Apr 2027'], [202500], 202500]);
  });
  test('a fund with no unit long term by March, set for March: all of it waits, and the row says why', () => {
    const vm = dated(planned(COSTS_MORE, sellWhole([F])), { [F]: 'march' });
    assert.deepEqual([vm.dates.map((d) => d.label), vm.rows[0]!.timing], [['From 6 May 2027'], 'set for March in the plan; units still short term then wait']);
  });
});

describe('the adviser\'s date among other sales', () => {
  test('on every sale "now": one date, both ways the same, and the words say that the plan sets it', () => {
    const vm = dated(planned(STAGES_BOOK, sellWhole(SOLD)), Object.fromEntries(SOLD.map((f) => [f, 'now' as const])));
    assert.deepEqual(vm.dates.map((d) => d.key), ['now']);
    assert.ok(said(vm, 'tax').endsWith('Every unit above is sold now: it is long term already, it would gain nothing by waiting, or the plan sets it so.'));
    assert.equal(vm.rows.find((r) => r.name === FUND.flexi)!.timing, 'date set in the plan');
  });
  test('on one sale: its date stands, the others keep theirs, and the text says so', () => {
    const vm = dated(planned(STAGES_BOOK, sellWhole(SOLD)), { [FUND.value]: 'march' }), r = vm.rows.find((x) => x.name === FUND.value)!;
    assert.deepEqual([r.at.map((x) => x?.units ?? null), r.timing], [[null, 20000, null], 'date set in the plan']);
    assert.ok(said(vm, 'dates').endsWith('Where the plan sets a date, that date stands.'));
    addsUp(vm);
  });
});

describe('twenty sales', () => {
  test('every column and row adds up as printed, units to three decimals', () => {
    const vm = on(stagesOf(planned(TWENTY_BOOK, sellWhole(TWENTY))));
    assert.equal(vm.rows.filter((r) => r.kind === 'sale').length, 20);
    addsUp(vm);
    for (const r of vm.rows) for (const x of r.at) if (x?.units != null) assert.ok(Math.abs(x.units * 1000 - Math.round(x.units * 1000)) < 1e-6, `${r.name}: ${x.units}`);
  });
});

describe('sales with no gain on file', () => {
  test('no cost, or no purchases: each row says why it has no gain, and the text does not call its units long term', () => {
    const vm = on(stagesOf(planned(KINDS_BOOK, sell(KINDS_SALES)))), of = (name: string): StageRow => vm.rows.find((r) => r.name === name)!;
    assert.deepEqual([KIND.noCost, KIND.noLots].map((n) => [of(n).gain, [...of(n).tax], of(n).timing]), [
      [null, ['unknown'], 'no cost on file, so no gain or tax'], [null, ['unknown'], 'purchases not on file, so no gain or tax'],
    ]);
    assert.ok(vm.rows.filter((r) => r.kind === 'sale').every((r) => r.gain !== null || r.timing !== ''), 'no gain without a reason');
    assert.equal(said(vm, 'tax'), 'Tax. The estimated tax with surcharge and cess is \u20b90.36 L. Every unit above is sold now: it is long term already, it would gain nothing by waiting, or it is not assessed.');
    addsUp(vm);
  });
});

describe('a holding whose lots are not in units', () => {
  test('a purchase without a price: the plan\'s units and the NAV stand, the dates share them by value, and the row says so', () => {
    // 10,00,000 of the 15,00,000 invested is long term now: two thirds of the 50,000 units at 55
    const bare: TabBook = { book: STAGES_BOOK.book, flows: [...STAGES_BOOK.flows.filter((f) => !f.includes(FUND.mid)), flow(TWO, FUND.mid, [2022, 2, 10], 'Purchase', null, -1000000), flow(TWO, FUND.mid, [2026, 5, 5], 'Purchase', null, -500000)] };
    const vm = on(stagesOf(planned(bare, sellWhole([FUND.mid])))), r = vm.rows[0]!;
    assert.deepEqual([r.units, r.nav, r.at.map((x) => [x!.units, x!.value]), r.timing], [50000, 55, [[33333.333, 1833], [16666.667, 917]], 'a purchase has no price on file, so worked on value']);
    addsUp(vm);
  });
  test('no units on file: worked on value, and says so', () => {
    const none: TabBook = { book: STAGES_BOOK.book.map((r) => (r.name === FUND.mid ? { ...r, units: null } : r)), flows: STAGES_BOOK.flows };
    const r = on(stagesOf(planned(none, sellWhole([FUND.mid])))).rows[0]!;
    assert.deepEqual([r.units, r.nav, r.at.map((x) => x?.units ?? null)], [null, null, [null, null]]);
    assert.ok(r.timing.endsWith('no units on file, so worked on value'), r.timing);
  });
});

describe('why there is no slide', () => {
  const store = (irr: boolean): Store => {
    if (irr) return tabStore(STAGES_BOOK);
    const s = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [] });
    s.dispatch({ type: 'file-picked', fileName: 'tab-book.xlsx', bytes: bookBytes(loadSheetJS(), STAGES_BOOK.book) });
    s.dispatch({ type: 'accept' });
    s.dispatch({ type: 'as-on', day: AS_ON });
    return s;
  };
  test('without the transactions file: the plan-tax slide\'s own reason', () => {
    const s = store(false);
    sellWhole([FUND.mid])(s);
    assert.deepEqual(stagesOf(s), { kind: 'none', reason: PLAN_TAX.none.file.reason });
  });
  test('where every unit the plan sells is inside its lock-in', () => {
    // the tax saver fund bought in November 2025 alone: three years of lock-in
    const book: TabBook = { book: STAGES_BOOK.book.map((r) => (r.name === FUND.elss ? { ...r, units: 4000, invested: 280000, mv: 360000 } : r)), flows: STAGES_BOOK.flows.filter((f) => !(f.includes(FUND.elss) && f.includes(60))) };
    const s = planned(book, sell([[FUND.elss, 10000]]));
    assert.deepEqual(stagesOf(s), { kind: 'none', reason: PLAN_STAGES.locked });
  });
});
