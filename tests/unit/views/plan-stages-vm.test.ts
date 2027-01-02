// covers: E-119 DA-09 DA-11 BR-9.3 DA-12
// CR-0067 (D465, D470, D471): the view-model of What to Sell, and When (views/plan-stages-vm.ts) through the real store: the
// rows in hundredths of a lakh, adding up as printed down every column and across every row; the reasons for the timing; the words
// on the two ways, also where the stages cost more, where gains at the slab rate have no figure and where a part of the difference is
// surcharge alone (V-260); what is assumed for the later year; the lines for Cost and Tax Impact; why there is no slide. The amounts
// are worked by hand on the synthetic books of tests/helpers/plan-stages-book.ts.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckInputsOf, exportGateOf, type Store } from '../../../app/src/ui/store.ts';
import { PLAN_STAGES, planStagesVMOf, stageYear, stagesAlone, type PlanStagesVM, type StageRow } from '../../../app/src/views/plan-stages-vm.ts';
import { PLAN_TAX, planTaxVMOf } from '../../../app/src/views/plan-tax-vm.ts';
import { taxAsOnOf, taxInputsOf, taxOfReview } from '../../../app/src/views/tax-vm.ts';
import { planTax } from '../../../app/src/engine/tax/plan-tax.ts';
import { planStages } from '../../../app/src/engine/tax/plan-stages.ts';
import { withWhen } from '../../../app/src/views/worksheet-vm.ts';
import { deckPickerScreen, deckPlanOf } from '../../../app/src/views/deck-picker-vm.ts';
import type { SaleWhen } from '../../../app/src/model/scenario.ts';
import { bookBytes } from '../../fixtures/make-books.ts';
import { loadSheetJS } from '../../helpers/sheetjs.ts';
import { ymdToDay } from '../../../app/src/engine/dates.ts';
import { c39Printed } from '../../../app/src/exports/pptx/components/C-39-plan-tax.ts';
import { AS_ON, flow, hold, tabStore, type TabBook } from '../../helpers/tax-tab-book.ts';
import {
  BAND_ALONE, BAND_BOOK, BAND_TWO, COSTS_MORE, COSTS_MORE_BAND, ETF, ETF_BOOK, FUND, LOCKED_BOOK, LONG_LOSS, ONE, SLAB, SLAB_BOOK, SLAB_MIXED, SOLD, STAGES_BOOK, TWENTY, TWENTY_BOOK, TWO, bandSmall, sellWhole, withKept,
} from '../../helpers/plan-stages-book.ts';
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

/** The words of a slide, all of them. */
const wordsOf = (vm: On): string => [...vm.rows.map((r) => r.timing), ...vm.paragraphs.map((p) => `${p.lead} ${p.text}`), ...vm.foot, ...vm.dates.map((d) => d.label), ...vm.years.map((y) => y.label), ...vm.compare.map((l) => l.label)].join('\n');
/** No long dash, no engine word, no file name and no advice; an amount is never printed as nothing in a sentence. */
function plainWords(vm: On): void {
  const all = wordsOf(vm);
  assert.ok(!/[\u2013\u2014]/.test(all), all);
  assert.ok(!/\bIRR\b|base file|harvest|PARTIAL|section \d|recommend|should|better|save/i.test(all), all);
  assert.ok(!/\u20b90\.00 L|NaN|undefined|null/.test(all), all);
}
/** The value redeemed as Cost and Tax Impact prints it: the investors, then the total. */
function redeemedOnC39(s: Store): Array<number | null> {
  const tax = deckInputsOf(s.get(), 'compute')!.scenario!.planTax!;
  if (tax.kind !== 'tax') throw new Error(tax.reason);
  return c39Printed(tax).map((r) => r.at.redeemed);
}
/** What the words say of the surcharge part of the difference. */
const ALONE = 'only because each year\'s gains are read alone, with other income taken as nil.';
/** D548: after the words on the tax wherever a surcharge is in it. */
const RELIEF = ' Marginal relief is not applied.';

describe('the plan of the synthetic book: two investors, three dates, two years', () => {
  const store = planned(STAGES_BOOK, sellWhole(SOLD)), vm = on(stagesOf(store));
  test('the dates and the years, each in its words', () => {
    assert.deepEqual(vm.dates.map((d) => d.label), ['Now, 30 Sep 2026', 'About 25 Mar 2027', 'From 6 May 2027']);
    assert.deepEqual(vm.years.map((y) => y.label), ['Tax 2026-27', 'Tax 2027-28, at today\'s rates']);
    assert.deepEqual([2026, 2099].map(stageYear), ['2026-27', '2099-00']);
  });
  test('each row against the answers worked by hand, in hundredths of a lakh; the plan\'s order under each investor', () => {
    // The tax of One in 2026-27, 8,97,325, over long-term gains of 62,00,000 and 2,00,000: 8.69 and 0.28; of Two, 1,59,250 over 12,00,000 and
    // 1,50,000: 1.42 and 0.18. As printed 8.97 and 1.59 miss the total 10.57 by a hundredth. The investors are rounded as on Cost and Tax
    // Impact (CR-0066, views/plan-tax-detail.ts planTaxColumn): the one nearer to rounding the other way takes it, One (8.97325 against
    // 1.5925), and under One the largest line. In 2027-28 One's 7,800 and Two's 6,500 print 0.08 and 0.07 beside a total of 0.14
    // (14,300): Two, at the half, gives the hundredth and reads 0.06 (before the two slides shared the rule, the largest line gave it
    // and One read 0.07, nearly a hundredth from his own figure).
    assert.deepEqual(vm.rows.map(seen), [
      [ONE, [null, 13650], [null, 2000], [null, 1500], null, 17150, 6605, [898, 8]],
      [FUND.flexi, [200000, 10000], [40000, 2000], [30000, 1500], 270000, 13500, 6260, [870, 8]],
      [FUND.small, [15000, 1500], null, null, 15000, 1500, 195, [28, 'none']],
      [FUND.bond, [100000, 1250], null, null, 100000, 1250, 250, ['slab', 'none']],
      [FUND.value, [20000, 900], null, null, 20000, 900, -100, ['nil', 'none']],
      [TWO, [null, 3350], null, [null, 550], null, 3900, 1400, [159, 6]],
      [FUND.mid, [40000, 2200], null, [10000, 550], 50000, 2750, 1250, [141, 6]],
      [FUND.elss, [5000, 450], null, null, 5000, 450, 150, [18, 'none']],
      [FUND.focused, [10000, 700], null, null, 10000, 700, null, ['unknown', 'none']],
      ['Total', [null, 17000], [null, 2000], [null, 2050], null, 21050, 8005, [1057, 14]],
    ]);
    addsUp(vm);
  });
  test('D529, for a deck that prints the two ways on Cost and Tax Impact without this slide: the dates and their basis in one paragraph, then the paragraph on the tax', () => {
    const [dates, tax, ...more] = stagesAlone(vm);
    assert.deepEqual(more, []);
    assert.deepEqual([dates!.id, dates!.lead], ['dates', 'In stages.']);
    const NAV = `${vm.oneUnit}: market value over units on 30 Sep 2026, used for every date; later amounts move with the market.`;
    const whole = (unit: boolean): string => [
      'The dates: now, 30 Sep 2026; about 25 Mar 2027; from 6 May 2027.',
      vm.paragraphs.find((p) => p.id === 'dates')!.text,
      ...(unit ? [NAV] : []),
      'About 25 Mar 2027: a few days before the financial year ends; confirm the dealing day.',
      '2027-28: its rules are not confirmed; this year\'s rates are used and no exemption is assumed for that year.',
    ].join(' ');
    // CR-0082 (V-274): the footnote's line that opens "NAV:" names a column Cost and Tax Impact does not have, so it is left out there;
    // a reader that shows the value of a unit (the block of section 6, the sheet) asks for it and has it in its place
    assert.equal(dates!.text, whole(false));
    assert.ok(!dates!.text.includes('NAV'), dates!.text);
    assert.equal(stagesAlone(vm, true)[0]!.text, whole(true));
    assert.deepEqual(stagesAlone(vm, true).slice(1), [tax]);
    assert.match(dates!.text, /Each unit is sold on the first of these dates on which it is long term, the oldest units first\./);
    // the lines of the footnote on the funds' shares of the tax and on the exit load stay with this slide
    assert.ok(!/shared over the funds|Exit load/.test(dates!.text), dates!.text);
    assert.deepEqual(tax, vm.paragraphs.find((p) => p.id === 'tax'));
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
  test('the words on the two ways: both taxes, the years, the difference and what waits for it, and the part of it that is surcharge alone', () => {
    // One's 7,500 of 2027-28 bears no surcharge there and 10% if everything is sold now: 7,500 x 10% x 1.04 = 780 of the 26,988
    assert.equal(said(vm, 'tax'), 'Tax, all now or on these dates. If everything is sold now, the estimated tax with surcharge and cess is \u20b910.98 L; sold on these dates it is \u20b910.71 L: \u20b910.57 L for 2026-27 and \u20b90.14 L for 2027-28. '
      + `That is \u20b90.27 L less, 0.67% of the \u20b940.50 L that stays invested until the later dates and moves with the market. \u20b9780 of the \u20b90.27 L is not certain: it is surcharge, lower on these dates ${ALONE}${RELIEF}`);
  });
  test('what is in neither total, how the dates are set, the basis', () => {
    // the bond fund's 2,50,000 less the losses of 1,05,000
    assert.equal(said(vm, 'left-out'), 'In neither total. 1 holding not assessed, units in lock-in and gains of \u20b91.45 L after losses, taxed at the investor\'s slab rate.');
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
      // CR-0082 (V-274): the gains at the slab rate are short-term gains, so their line stands under those as a part of them
      ['Long-term gains', 7550, 7860, 310], ['Short-term gains', 560, 250, -310], ['Of these, at the slab rate after losses, in no tax figure', 145, 145, 0],
      ['Tax 2026-27', 1098, 1057, -41], ['Tax 2027-28, at today\'s rates', 0, 14, 14],
      ['Tax with surcharge and cess', 1098, 1071, -27], ['Of the difference, surcharge alone', null, null, -1],
    ]);
    // CR-0082 (V-274): the sides that are an amount of exactly nothing, for the mark of nothing: what selling everything now sells and is
    // taxed in 2027-28, and the difference of the gains at the slab rate (1,45,000 both ways); no other line has one
    assert.deepEqual(vm.compare.flatMap((l) => (l.nothing ? [[l.id, [...l.nothing]]] : [])), [['value-2027', ['allNow']], ['slab', ['difference']], ['tax-2027', ['allNow']]]);
  });
  test('the reason of a row: the plan row that sells the holding is given with it', () => {
    const rows = store.get().scenario.plan.rows.map((r) => r.id as string);
    assert.deepEqual(vm.rows.filter((r) => r.kind === 'sale').map((r) => r.rowIds), rows.map((id) => [id]));
  });
  test('no long dash, no engine word, no file name and no advice in the words', () => plainWords(vm));
  test('an investor\'s value is the one Cost and Tax Impact prints, and so is the total', () => {
    // One 1,71,50,000; Two 39,00,000. D539: the 3,60,000 of Two's tax saver fund still in its lock-in cannot be sold, and is in neither
    // slide's value (before: Cost and Tax Impact had it among the value redeemed, 42.60 and 214.10 beside 39.00 and 210.50 here)
    assert.deepEqual(vm.rows.filter((r) => r.kind !== 'sale').map((r) => r.value), redeemedOnC39(store));
    assert.deepEqual(redeemedOnC39(store), [17150, 3900, 21050]);
  });
});

describe('gains at the slab rate have no tax figure (V-260): the words compare the same gains, and never call that tax nil', () => {
  const at = (names: readonly string[], book: TabBook = SLAB_BOOK): On => { const vm = on(stagesOf(planned(book, sellWhole(names)))); addsUp(vm); plainWords(vm); return vm; };
  const taxes = (vm: On): unknown[] => vm.rows.map((r) => [...r.tax]);
  const lines = (vm: On): unknown[] => vm.compare.slice(4).map((l) => [l.id, l.allNow, l.staged, l.difference]);
  const NOW_SLAB = 'are taxed at the investor\'s slab rate, for which there is no figure here, so the two ways are not compared.', TAX_OF = 'the estimated tax with surcharge and cess is';
  test('a gold fund alone: no figure if sold now, and no comparison', () => {
    const vm = at([SLAB.gold]);
    assert.equal(said(vm, 'tax'), `Tax, all now or on this date. If everything is sold now, the gains, \u20b93.00 L, ${NOW_SLAB} Sold from 6 May 2027, they are long term, and ${TAX_OF} \u20b90.39 L.`);
    assert.deepEqual([vm.paragraphs.map((p) => p.id), taxes(vm), lines(vm)], [['tax', 'basis', 'dates'], [[39]], [['slab', 300, 0, -300], ['tax-2026', null, 0, null], ['tax-2027', 0, 39, 39], ['tax', null, 39, null]]]);
  });
  test('beside a taxed fund: the gold fund\'s gain and its tax on the dates stand apart, so the dates are not called dearer', () => {
    const vm = at([SLAB.mid, SLAB.gold]);
    // 1,50,150 against 1,46,250; the table's 1,85,250 has the gold fund's 39,000 in it. 5,50,000 and 9,00,000 wait
    assert.equal(said(vm, 'tax'), `Tax, all now or on these dates. Without \u20b93.00 L of gains that are taxed at the investor's slab rate if sold now, ${TAX_OF} \u20b91.50 L if everything is sold now and \u20b91.46 L if sold on these dates. `
      + 'That is \u20b90.04 L less; \u20b914.50 L stays invested until the later date and moves with the market. The \u20b93.00 L is in neither total, having no figure if sold now; sold on these dates it is long term, with \u20b90.39 L of the tax in the table.');
    // the years as printed: 1,39,750 and 45,500 are 1.40 and 0.46 (the half up) beside 1.85 for 1,85,250. CR-0082 (V-274), the rule of
    // the investors: the year at the half gives the hundredth, 1.40 and 0.45, and under it the mid cap fund's 6,500, at the half too
    // (before: the largest year gave it, 1.39 and 0.46)
    assert.deepEqual([taxes(vm), said(vm, 'left-out')], [[[140, 6], ['none', 39], [140, 45]], '']);
    assert.deepEqual(vm.compare.slice(4).map((l) => [l.label, l.allNow, l.staged, l.difference]), [
      ['Of these, at the slab rate, in no tax figure', 300, 0, -300], ['Tax 2026-27', 150, 140, -10], ['Tax 2027-28, at today\'s rates', 0, 45, 45],
      ['Of it on gains at the slab rate if sold now', null, 39, null], ['Tax on the other gains, with surcharge and cess', 150, 146, -4],
    ]);
  });
  test('beside a debt fund, at the slab rate on every date: its gain is named as in neither total, or as still at that rate', () => {
    const three = at([SLAB.mid, SLAB.gold, SLAB.bond]), two = at([SLAB.gold, SLAB.bond]);
    assert.ok(said(three, 'tax').startsWith('Tax, all now or on these dates. Without \u20b93.00 L of gains that are taxed at the investor\'s slab rate if sold now, '), said(three, 'tax'));
    assert.equal(said(three, 'left-out'), 'In neither total. Gains of \u20b92.00 L taxed at the investor\'s slab rate.');
    assert.equal(said(two, 'tax'), `Tax, all now or on these dates. If everything is sold now, the gains, \u20b95.00 L, ${NOW_SLAB} Sold on these dates, gains of \u20b92.00 L are still taxed at that rate; on the rest, long term by then, ${TAX_OF} \u20b90.39 L: no figure for 2026-27 and \u20b90.39 L for 2027-28.`);
    assert.deepEqual([taxes(two), said(two, 'left-out'), lines(two)], [[['none', 39], ['slab', 'none'], ['slab', 39]], '', [['slab', 500, 200, -300], ['tax-2026', null, null, null], ['tax-2027', 0, 39, 39], ['tax', null, 39, null]]]);
  });
  test('a debt fund alone, sold now: no figure, and nothing to compare', () => {
    const vm = at([SLAB.bond]);
    assert.equal(said(vm, 'tax'), 'Tax. Every gain, \u20b92.00 L, is taxed at the investor\'s slab rate, for which there is no figure here.');
    assert.deepEqual([taxes(vm), said(vm, 'left-out')], [[['slab']], '']);
  });
  test('a loss that takes a part of the gain now: the gains are given after losses', () => {
    const LOSS = ' A loss of \u20b91.00 L that finds no gain in 2026-27 is not carried into 2027-28 here; carried forward, it could lower that year\'s tax.';
    // the loss finds nothing of the gold fund on the dates, so its 39,000 is on the whole 3,00,000: the sentence names that amount
    assert.equal(said(at([SLAB.gold, SLAB.loss]), 'tax'), `Tax, all now or on these dates. If everything is sold now, the gains, \u20b92.00 L after losses, ${NOW_SLAB} Sold on these dates, they are long term, and ${TAX_OF} \u20b90.39 L, on \u20b93.00 L of gains: nil for 2026-27 and \u20b90.39 L for 2027-28.${LOSS}`);
    // in 2026-27 the loss takes the mid cap fund's gain; 26,000 of the gold fund's 39,000 is on the 2,00,000
    assert.equal(said(at([SLAB.mid, SLAB.gold, SLAB.loss]), 'tax'), `Tax, all now or on these dates. Without \u20b92.00 L of gains, after losses, that are taxed at the investor's slab rate if sold now, ${TAX_OF} \u20b91.50 L if everything is sold now and \u20b91.46 L if sold on these dates. `
      + 'That is \u20b90.04 L less; \u20b914.50 L stays invested until the later date and moves with the market. The \u20b92.00 L is in neither total, having no figure if sold now; sold on these dates it is long term, with \u20b90.26 L of the tax in the table.');
  });
  test('a loss that takes all of the gain: that tax is nil, in the words and in the table', () => {
    const wait = at([SLAB.gold, SLAB.deep]), now = at([SLAB.bond, SLAB.deep]);
    assert.ok(said(wait, 'tax').startsWith(`Tax, all now or on these dates. If everything is sold now, ${TAX_OF} nil; sold on these dates it is \u20b90.39 L: nil for 2026-27 and \u20b90.39 L for 2027-28. That is \u20b90.39 L more than selling everything now. A loss of \u20b94.00 L `), said(wait, 'tax'));
    assert.ok(said(now, 'tax').startsWith('Tax. The estimated tax with surcharge and cess is nil. Every unit above is sold now: '), said(now, 'tax'));
    assert.deepEqual([taxes(now), said(now, 'left-out')], [[['nil'], ['nil'], ['nil']], '']);
  });
  test('a nil beside gains at the slab rate says in the same sentence that it leaves them out, as Portfolio Actions says it', () => {
    // the mid cap fund: 4,000 units long term, a gain of 1,20,000, under the exemption of the year; a year later 1,20,000 x 12.5% and cess: 15,600
    const small: TabBook = withKept({
      book: [hold(TWO, SLAB.bond, 'Corporate Bond Fund', 'Debt', 'Mutual Funds', 50000, 500000, 700000), hold(TWO, SLAB.mid, 'Mid Cap Fund', 'Equity', 'Mutual Funds', 4000, 100000, 220000), hold(TWO, SLAB.gold, 'Gold', 'Commodity', 'Mutual Funds', 20000, 600000, 900000)],
      flows: [flow(TWO, SLAB.bond, [2024, 8, 1], 'Purchase', 10, -500000), flow(TWO, SLAB.mid, [2022, 2, 10], 'Purchase', 25, -100000), flow(TWO, SLAB.gold, [2025, 5, 5], 'Purchase', 30, -600000)],
    });
    const EX = 'nil, excluding gains at the slab rate', words = (names: readonly string[], when?: SaleWhen): string => {
      const s = planned(small, sellWhole(names)), vm = dated(s, when ? { [SLAB.mid]: when } : {}), tax = deckInputsOf(s.get(), 'compute')!.scenario!.planTax!;
      addsUp(vm); plainWords(vm);
      assert.ok(tax.kind === 'tax' && tax.headline.text.endsWith(`: ${EX}.`), 'the sentence of Portfolio Actions');
      return said(vm, 'tax');
    };
    const two = [SLAB.mid, SLAB.bond];
    assert.equal(words(two), `Tax. ${TAX_OF.charAt(0).toUpperCase()}${TAX_OF.slice(1)} ${EX}. Every unit above is sold now: it is long term already, or it would gain nothing by waiting.`);
    assert.equal(words(two, 'march'), `Tax, all now or on these dates. If everything is sold now, ${TAX_OF} ${EX}; sold on these dates it is nil as well. The dates change nothing in it.`);
    assert.equal(words(two, 'later'), `Tax, all now or on these dates. If everything is sold now, ${TAX_OF} ${EX}; sold on these dates it is \u20b90.16 L: no figure for 2026-27 and \u20b90.16 L for 2027-28. That is \u20b90.16 L more than selling everything now.`);
    assert.equal(words([...two, SLAB.gold]), `Tax, all now or on these dates. Without \u20b93.00 L of gains that are taxed at the investor's slab rate if sold now, ${TAX_OF} ${EX}, if everything is sold now and nil as well if sold on these dates. The dates change nothing in it. `
      + 'The \u20b93.00 L is in neither total, having no figure if sold now; sold on these dates it is long term, with \u20b90.39 L of the tax in the table.');
  });
  test('gains at the slab rate that differ for another reason: both taxes are given and not compared', () => {
    const vm = at([SLAB.gold, SLAB.deep], SLAB_MIXED);
    assert.equal(said(vm, 'tax'), `Tax, all now or on these dates. If everything is sold now, ${TAX_OF} nil; sold on these dates it is \u20b90.39 L: nil for 2026-27 and \u20b90.39 L for 2027-28. The two are not compared: gains taxed at the investor's slab rate are in neither, nil after losses if everything is sold now and \u20b91.00 L if sold on these dates.`
      + ' A loss of \u20b94.00 L that finds no gain in 2026-27 is not carried into 2027-28 here; carried forward, it could lower that year\'s tax.');
    assert.deepEqual([vm.rows[0]!.timing, lines(vm)], ['part of it still short term on 31 Mar 2028; part of its gain is at the slab rate, so not in its tax', [['slab', 0, 100, 100], ['tax-2026', 0, 0, 0], ['tax-2027', 0, 39, 39], ['tax', 0, 39, null]]]);
  });
});

describe('no tax figure on the dates either (V-260): every gain there is at the slab rate, and the other year holds a loss alone', () => {
  const at = (names: readonly string[], when: Readonly<Record<string, SaleWhen>>, book: TabBook = SLAB_BOOK): On => { const vm = dated(planned(book, sellWhole(names)), when); addsUp(vm); plainWords(vm); return vm; };
  const lines = (vm: On): unknown[] => vm.compare.slice(4).map((l) => [l.id, l.allNow, l.staged, l.difference]);
  const TAX_OF = 'the estimated tax with surcharge and cess', HEAD = 'Tax, all now or on these dates. If everything is sold now, ';
  const APART = (now: string, then: string): string => `The two are not compared: gains taxed at the investor's slab rate are in neither, ${now} if everything is sold now and ${then}.`;
  const LOSS = ' A loss of \u20b91.00 L that finds no gain in 2026-27 is not carried into 2027-28 here; carried forward, it could lower that year\'s tax.';
  test('one year nil, the other without a figure: the words say both, the lines give no tax in all, and the loss is named', () => {
    const vm = at([SLAB.bond, SLAB.loss], { [SLAB.bond]: 'later' });
    assert.equal(said(vm, 'tax'), `${HEAD}no gain has a tax figure; sold on these dates ${TAX_OF} is nil for 2026-27 and has no figure for 2027-28. ${APART('\u20b91.00 L after losses', '\u20b92.00 L if sold on these dates')}${LOSS}`);
    assert.deepEqual([vm.rows.map((r) => [...r.tax]), lines(vm)], [[['none', 'slab'], ['nil', 'none'], ['nil', 'slab']], [['slab', 100, 200, 100], ['tax-2026', null, 0, null], ['tax-2027', 0, null, null], ['tax', null, null, null]]]);
  });
  test('beside an investor whose tax is nil: that nil is not the family\'s', () => {
    const two: TabBook = { book: [...SLAB_BOOK.book, hold(ONE, FUND.value, 'Value Fund', 'Equity', 'Mutual Funds', 20000, 1000000, 900000)], flows: [...SLAB_BOOK.flows, flow(ONE, FUND.value, [2026, 1, 12], 'Purchase', 50, -1000000)] };
    const vm = at([SLAB.bond, SLAB.loss, FUND.value], { [SLAB.bond]: 'later' }, two);
    assert.equal(said(vm, 'tax'), `${HEAD}${TAX_OF} is nil, excluding gains at the slab rate; sold on these dates it is nil for 2026-27 and has no figure for 2027-28. ${APART('\u20b91.00 L after losses', '\u20b92.00 L if sold on these dates')}${LOSS}`);
    assert.deepEqual(lines(vm).slice(-1), [['tax', 0, null, null]]);
  });
  test('the whole plan a year later: the loss is long term by then and takes nothing', () => {
    const vm = at([SLAB.bond, SLAB.deep], { [SLAB.bond]: 'later', [SLAB.deep]: 'later' });
    assert.equal(said(vm, 'tax'), `Tax, all now or on this date. If everything is sold now, ${TAX_OF} is nil; sold from 1 Apr 2027 it has no figure. ${APART('nil after losses', '\u20b92.00 L if sold from 1 Apr 2027')}`);
    assert.deepEqual(lines(vm).slice(-1), [['tax', 0, null, null]]);
  });
  test('a long-term loss takes no gain at the slab rate: every gain is at that rate both ways', () => {
    const long: TabBook = { book: SLAB_BOOK.book, flows: [flow(TWO, SLAB.loss, [2022, 1, 5], 'Purchase', 50, -1000000), ...SLAB_BOOK.flows.filter((f) => !f.includes(SLAB.loss))] };
    assert.equal(said(at([SLAB.bond, SLAB.loss], { [SLAB.bond]: 'later' }, long), 'tax'), 'Tax, all now or on these dates. Every gain, \u20b92.00 L, is taxed at the investor\'s slab rate, for which there is no figure here, so the two ways are not compared.');
  });
});

describe('the part of the difference that is surcharge alone (V-260), in rupees, and not certain', () => {
  const at = (book: TabBook, names: readonly string[], when: Readonly<Record<string, SaleWhen>> = {}): string => { const vm = dated(planned(book, sellWhole(names)), when); addsUp(vm); plainWords(vm); return said(vm, 'tax'); };
  test('a part of it', () => {
    assert.equal(at(BAND_BOOK, [FUND.flexi]), 'Tax, all now or on these dates. If everything is sold now, the estimated tax with surcharge and cess is \u20b99.40 L; sold on these dates it is \u20b96.99 L: \u20b94.39 L for 2026-27 and \u20b92.60 L for 2027-28. '
      + `That is \u20b92.41 L less, 4.39% of the \u20b955.00 L that stays invested until the later date and moves with the market. \u20b90.70 L of the \u20b92.41 L is not certain: it is surcharge, lower on these dates ${ALONE}${RELIEF}`);
  });
  test('all of it', () => {
    assert.ok(at(BAND_ALONE, [FUND.flexi, FUND.mid], { [FUND.mid]: 'later' }).endsWith(`That is \u20b90.76 L less, 1.27% of the \u20b960.00 L that stays invested until the later date and moves with the market. All of it is uncertain: it is surcharge, lower on these dates ${ALONE}${RELIEF}`));
  });
  test('dates that cost more, a part of it surcharge: what they would cost at the one rate', () => {
    assert.ok(at(COSTS_MORE_BAND, [FUND.value, FUND.flexi]).includes(`That is \u20b97.54 L more than selling everything now. At the surcharge rate of selling everything now, these dates would cost \u20b96.76 L more: the rate differs ${ALONE} A loss of \u20b955.00 L `));
  });
  test('a part under a hundredth of a lakh: named beside a small difference, not beside one a hundred times as large', () => {
    assert.ok(at(bandSmall(false), [FUND.flexi]).endsWith(`That is \u20b90.03 L less, 0.40% of the \u20b96.00 L that stays invested until the later date and moves with the market. \u20b9312 of the \u20b90.03 L is not certain: it is surcharge, lower on these dates ${ALONE}${RELIEF}`));
    assert.ok(at(bandSmall(true), [FUND.flexi]).endsWith('That is \u20b90.37 L less, 1.41% of the \u20b926.00 L that stays invested until the later dates and moves with the market.' + RELIEF));
  });
  test('dates that cost more by the same figure as printed at either rate: it is said once', () => {
    // One: 52,000 more on the dates. Two: 60,00,000 long term now, 45,000 in May 2027: 8,50,421 now; 8,40,125 and 5,850 on the dates, 585 of the 4,446 less surcharge alone. Together 47,554 more, 48,139 at one rate.
    const both: TabBook = {
      book: [...COSTS_MORE.book, hold(TWO, FUND.mid, 'Mid Cap Fund', 'Equity', 'Mutual Funds', 222500, 5080000, 11125000)],
      flows: [...COSTS_MORE.flows, flow(TWO, FUND.mid, [2021, 6, 15], 'Purchase', 20, -4000000), flow(TWO, FUND.mid, [2026, 5, 5], 'Purchase', 48, -1080000)],
    };
    assert.ok(at(both, [FUND.value, FUND.flexi, FUND.mid]).includes('That is \u20b90.48 L more than selling everything now. A loss of \u20b95.00 L '));
  });
});

describe('a surcharge rate entered for an investor (D469, D512): one rate both ways, so no part of the difference is uncertain', () => {
  /** The words where rates are entered (percent, by investor): the entry reaches the tax as personYear.surchargePct, in the plan's tax and in its stages alike. */
  function atRates(book: TabBook, names: readonly string[], rates: Readonly<Record<string, number>>, when: Readonly<Record<string, SaleWhen>> = {}): On {
    const s = planned(book, sellWhole(names));
    dated(s, when);
    const st = s.get(), review = st.review!, irr = st.irr.loaded!.irr!, { after, plan } = deckInputsOf(st, 'compute')!.scenario!, changes = after!.outcome.changes;
    const asOn = taxAsOnOf(review, st.upload.loaded!.base.latestValuationDate?.day ?? null, irr.asOn.kind === 'value' ? irr.asOn.v : null)!.day, own = taxInputsOf(st.tax, review, asOn);
    const inputs = { exemptionUsed: own.exemptionUsed, personYear: own.personYear.map((p) => ({ ...p, surchargePct: rates[review.holdings.find((h) => h.clientId === p.clientId)?.clientLabel ?? ''] ?? null })) };
    const word = new Map(changes.flatMap((c) => plan.rows.flatMap((r) => (c.rowIds.includes(r.id) && 'when' in r && r.when ? [[c.holdingId, r.when] as const] : []))));
    const lots = taxOfReview(review, irr, asOn, st.tax).holdings.lots, tax = planTaxVMOf(planTax(lots, review.holdings, changes, { asOn, inputs }), review, st.tax);
    if (tax.kind !== 'tax') throw new Error(tax.reason);
    const vm = on(planStagesVMOf(planStages(lots, review.holdings, changes, { asOn, inputs, when: word }), tax, review, new Map(), new Map()));
    addsUp(vm); plainWords(vm);
    return vm;
  }
  const lines = (vm: On): string[] => vm.compare.map((l) => l.id);
  test('15% both ways: the words name the rate, nothing is called uncertain, and no line is surcharge alone', () => {
    const vm = atRates(BAND_BOOK, [FUND.flexi], { [ONE]: 15 });
    assert.equal(said(vm, 'tax'), 'Tax, all now or on these dates. If everything is sold now, the estimated tax with surcharge at the rate entered and cess is \u20b99.83 L; sold on these dates it is \u20b98.04 L: \u20b95.05 L for 2026-27 and \u20b92.99 L for 2027-28. '
      + 'That is \u20b91.79 L less, 3.26% of the \u20b955.00 L that stays invested until the later date and moves with the market.' + RELIEF);
    assert.ok(!lines(vm).includes('band'));
    assert.deepEqual(vm.compare.at(-1), { id: 'tax', label: 'Tax with surcharge and cess', allNow: 983, staged: 804, difference: -179 });
    const none = atRates(BAND_BOOK, [FUND.flexi], {});
    assert.deepEqual([said(none, 'tax'), lines(none).at(-1)], [said(on(stagesOf(planned(BAND_BOOK, sellWhole([FUND.flexi])))), 'tax'), 'band'], 'without an entry the words are those of the slide');
  });
  test('a long-term fund that waits a year: at one rate the date changes nothing', () => {
    assert.ok(said(atRates(BAND_ALONE, [FUND.flexi, FUND.mid], { [ONE]: 15 }, { [FUND.mid]: 'later' }), 'tax').endsWith('is \u20b98.78 L; sold on these dates it is \u20b98.78 L: \u20b94.30 L for 2026-27 and \u20b94.48 L for 2027-28. The dates change nothing in it.' + RELIEF));
  });
  test('a rate above the law\'s cap: the words say that it is held to it', () => {
    assert.ok(said(atRates(BAND_BOOK, [FUND.flexi], { [ONE]: 25 }), 'tax').includes('the estimated tax with surcharge at the rate entered, at most the 15% cap on capital gains, and cess is \u20b99.83 L; sold on these dates it is \u20b98.04 L'));
  });
  test('two investors, one with a rate: whose it is, and whose part is not certain', () => {
    const vm = atRates(BAND_TWO, [FUND.flexi, FUND.mid], { [ONE]: 15 });
    assert.equal(said(vm, 'tax'), `Tax, all now or on these dates. If everything is sold now, the estimated tax with surcharge (for ${ONE} at the rate entered) and cess is \u20b919.23 L; sold on these dates it is \u20b915.02 L: \u20b99.43 L for 2026-27 and \u20b95.59 L for 2027-28. `
      + `That is \u20b94.21 L less, 3.83% of the \u20b9110.00 L that stays invested until the later date and moves with the market. \u20b90.70 L of the \u20b94.21 L is not certain: it is surcharge of ${TWO}, lower on these dates ${ALONE}${RELIEF}`);
    assert.deepEqual(vm.compare.at(-1), { id: 'band', label: 'Of the difference, surcharge alone', allNow: null, staged: null, difference: -70 });
  });
  test('two investors with a rate each: nothing is uncertain', () => {
    const vm = atRates(BAND_TWO, [FUND.flexi, FUND.mid], { [ONE]: 15, [TWO]: 10 });
    assert.ok(said(vm, 'tax').includes('the estimated tax with surcharge at the rate entered for each investor and cess is') && said(vm, 'tax').endsWith('until the later date and moves with the market.' + RELIEF));
    assert.ok(!lines(vm).includes('band'));
  });
  test('dates that cost more, one investor with a rate: whose rate differs', () => {
    // One: 1,04,000 now, 8,58,000 on the dates, 78,000 of it surcharge alone; Two at 15%: 9,82,962.50 and 8,03,562.50. Together 5,74,600 more, 4,96,600 at one rate
    const book: TabBook = { book: [...COSTS_MORE_BAND.book, ...BAND_TWO.book.slice(-1)], flows: [...COSTS_MORE_BAND.flows, ...BAND_TWO.flows.slice(-2)] };
    assert.ok(said(atRates(book, [FUND.value, FUND.flexi, FUND.mid], { [TWO]: 15 }), 'tax').includes(`That is \u20b95.75 L more than selling everything now. At the surcharge rate of selling everything now, these dates would cost \u20b94.97 L more: the rate of ${ONE} differs ${ALONE}`));
  });
  test('a family of four: more than two are counted, not named', () => {
    const four = [ONE, TWO, 'Sample Investor Three', 'Sample Investor Four'];
    const book: TabBook = withKept({
      book: four.map((c) => hold(c, FUND.mid, 'Mid Cap Fund', 'Equity', 'Mutual Funds', 200000, 5500000, 11000000)),
      flows: four.flatMap((c) => [flow(c, FUND.mid, [2021, 6, 15], 'Purchase', 20, -2000000), flow(c, FUND.mid, [2026, 5, 5], 'Purchase', 35, -3500000)]),
    });
    const at = (rates: Readonly<Record<string, number>>): string => said(atRates(book, [FUND.mid], rates), 'tax');
    const three = at(Object.fromEntries(four.slice(0, 3).map((c) => [c, 15]))), lone = at({ [ONE]: 15 });
    assert.ok(three.includes('surcharge (for 3 of the 4 investors at the rate entered) and cess') && three.includes('it is surcharge of Sample Investor Four, lower'), three);
    assert.ok(lone.includes(`surcharge (for ${ONE} at the rate entered) and cess`) && lone.includes('it is surcharge of the investors with no rate entered, lower'), lone);
  });
});

describe('small amounts and rounding', () => {
  test('a tax or a difference under a hundredth of a lakh is given in whole rupees, never as nothing', () => {
    // 1,000 units with a gain of 10,000: 2,080 now, 1,300 on the date; 200 units with 2,000: 416 and 260
    const at = (part: number): string => { const vm = on(stagesOf(planned(COSTS_MORE, sell([[FUND.flexi, part]])))); plainWords(vm); return said(vm, 'tax'); };
    assert.ok(at(250).endsWith('cess is \u20b90.02 L; sold from 6 May 2027 it is \u20b90.01 L. That is \u20b9780 less, 1.56% of the \u20b90.50 L that stays invested until the later date and moves with the market.'), at(250));
    assert.ok(at(50).endsWith('cess is \u20b9416; sold from 6 May 2027 it is \u20b9260. That is \u20b9156 less, 1.56% of the \u20b90.10 L that stays invested until the later date and moves with the market.'), at(50));
  });
  test('CR-0082 (V-274): the years of a tax add up as printed by the rule of the investors: the year nearest to rounding the other way takes the hundredth, not the largest year', () => {
    // invented: 24,200 units bought at Rs 20 on 15 Jun 2021 and 7,300 at Rs 35 on 5 May 2026, worth Rs 45 each. In stages the long-term
    // gains are 6,05,000 in 2026-27: (6,05,000 - 1,25,000) x 12.5% and cess, 62,400; and 73,000 in 2027-28: x 12.5% and cess, 9,490.
    // Together 71,890, which prints 0.72; 0.62 and 0.09 miss it by a hundredth. 9,490 is nearer to 0.10 than 62,400 is to 0.63, so
    // the later year takes it (before: the largest year took it, 0.63 and 0.09). Sold now: 60,000 and 73,000 x 20%, with cess 77,584
    const book = withKept({ book: [hold(ONE, FUND.flexi, 'Flexi Cap Fund', 'Equity', 'Mutual Funds', 31500, 739500, 1417500)], flows: [flow(ONE, FUND.flexi, [2021, 6, 15], 'Purchase', 20, -484000), flow(ONE, FUND.flexi, [2026, 5, 5], 'Purchase', 35, -255500)] });
    const vm = on(stagesOf(planned(book, sellWhole([FUND.flexi]))));
    addsUp(vm); plainWords(vm);
    const paisa = (v: number | null): number | null => (v === null ? null : Math.round(v * 100) / 100);
    assert.deepEqual([vm.engine.years.map((y) => paisa(y.total)), paisa(vm.engine.family.staged), paisa(vm.engine.family.allNow)], [[62400, 9490], 71890, 77584]);
    assert.deepEqual([...vm.rows[0]!.tax], [62, 10]);
    assert.deepEqual(vm.compare.filter((l) => l.id.startsWith('tax')).map((l) => [l.id, l.allNow, l.staged, l.difference]), [['tax-2026', 78, 62, -16], ['tax-2027', 0, 10, 10], ['tax', 78, 72, -6]]);
    assert.ok(said(vm, 'tax').includes('sold on these dates it is ₹0.72 L: ₹0.62 L for 2026-27 and ₹0.10 L for 2027-28.'), said(vm, 'tax'));
  });
  test('twenty sales: no line stands more than a hundredth from its own rounding, and an investor\'s value is the one Cost and Tax Impact prints', () => {
    const store = planned(TWENTY_BOOK, sellWhole(TWENTY)), vm = on(stagesOf(store)), sales = vm.rows.filter((r) => r.kind === 'sale');
    const near = (printed: number | null | undefined, exact: number | null | undefined, what: string): void => { if (typeof printed === 'number' && typeof exact === 'number') assert.ok(Math.abs(printed - exact / 1000) <= 1.5 + 1e-6, `${what}: ${printed} for ${exact / 1000}`); };
    assert.equal(sales.length, 20);
    for (const r of sales) {
      const x = vm.engine.sales.find((s) => s.holdingId === r.key)!;
      vm.dates.forEach((d, k) => near(r.at[k]?.value, x.parts.find((p) => p.key === d.key)?.value, `${r.name} ${d.key}`));
      near(r.value, x.value, `${r.name} all dates`); near(r.gain, x.gain, `${r.name} gain`);
      vm.years.forEach((y, k) => near(typeof r.tax[k] === 'number' ? r.tax[k] as number : null, x.taxes.find((t) => t.fy === y.fy)?.tax, `${r.name} tax ${y.fy}`));
    }
    assert.deepEqual(vm.rows.filter((r) => r.kind !== 'sale').map((r) => r.value), redeemedOnC39(store));
  });
});

describe('a next year with rules of its own', () => {
  test('the foot says so, and that its yearly exemption is taken as unused', () => {
    // as on 30 Sep 2025: 1,00,000 units of 5 May 2025 at 40, worth 50; from 6 May 2026 (10,00,000 - 1,25,000) x 12.5% and cess
    const book = withKept({ book: [hold(ONE, FUND.flexi, 'Flexi Cap Fund', 'Equity', 'Mutual Funds', 100000, 4000000, 5000000)], flows: [flow(ONE, FUND.flexi, [2025, 5, 5], 'Purchase', 40, -4000000)] });
    const s = tabStore(book);
    s.dispatch({ type: 'as-on', day: ymdToDay(2025, 9, 30)! });
    sellWhole([FUND.flexi])(s);
    const vm = on(stagesOf(s));
    assert.deepEqual([vm.dates.map((d) => d.label), vm.years.map((y) => y.label), vm.rows[0]!.tax], [['From 6 May 2026'], ['Tax 2026-27'], [114]]);
    assert.deepEqual(vm.foot.filter((f) => f.startsWith('2026-27')), ['2026-27: by its own rules, with that year\'s exemption taken as unused.']);
  });
});

describe('what trades on an exchange goes in whole units (D487)', () => {
  test('an exchange-traded fund, matched by the store: 100 units now, 60 in March, 41 in May 2027', () => {
    const vm = on(stagesOf(planned(ETF_BOOK, sellWhole([ETF])))), r = vm.rows[0]!;
    assert.deepEqual([vm.dates.map((d) => d.label), r.at.map((x) => x!.units), r.units], [['Now, 30 Sep 2026', 'About 25 Mar 2027', 'From 6 May 2027'], [100, 60, 41], 201]);
    addsUp(vm);
  });
  test('units on file too large to sell a part of one: worked on value, and the row says so', () => {
    const name = 'Sample Zeta Flexi Cap Fund - Regular Plan - Growth';
    const book = withKept({ book: [hold(ONE, name, 'Flexi Cap Fund', 'Equity', 'Mutual Funds', 2, 500000, 900000)], flows: [flow(ONE, name, [2022, 1, 5], 'Purchase', 250000, -500000)] });
    const r = on(stagesOf(planned(book, sellWhole([name])))).rows[0]!;
    assert.deepEqual([r.units, r.nav, r.timing], [null, null, 'no divisible units on file, so worked on value']);
  });
});

describe('a sale wholly in its lock-in beside others', () => {
  test('its row has nothing on any date, no value and no gain, and says why', () => {
    const vm = on(stagesOf(planned(LOCKED_BOOK, sellWhole([FUND.mid, FUND.elss])))), r = vm.rows.find((x) => x.name === FUND.elss)!;
    assert.deepEqual([r.at, r.value, r.gain, [...r.tax], r.timing], [[null, null], 0, null, ['none', 'none'], 'in its lock-in, so not sold yet']);
    addsUp(vm);
  });
});

describe('one date, one year', () => {
  test('units that are all sold now: one date, no other date is named, and the words say that waiting gains nothing', () => {
    const vm = on(stagesOf(planned(STAGES_BOOK, sellWhole([FUND.bond, FUND.elss]))));
    assert.deepEqual([vm.dates.map((d) => d.label), vm.years.map((y) => y.label)], [['Now, 30 Sep 2026'], ['Tax 2026-27']]);
    assert.deepEqual(vm.paragraphs.map((p) => p.id), ['tax', 'left-out', 'basis']);
    // Two alone is taxed: 1,50,000 less 1,25,000 x 12.5% and cess = 3,250
    assert.equal(said(vm, 'tax'), 'Tax. The estimated tax with surcharge and cess is \u20b90.03 L. Every unit above is sold now: it is long term already, or it would gain nothing by waiting.');
    assert.equal(said(vm, 'left-out'), 'Not in the tax. Units in lock-in and gains of \u20b92.50 L taxed at the investor\'s slab rate.');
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
      + 'That is \u20b90.31 L less, 1.56% of the \u20b920.00 L that stays invested until the later date and moves with the market.');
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
    // CR-0082 (V-274): the tax of selling everything now is exactly nothing, and the line says so: the slide marks it "Nil", not 0.00
    assert.deepEqual(vm.compare.at(-1), { id: 'tax', label: 'Tax with surcharge and cess', allNow: 0, staged: 52, difference: 52, nothing: ['allNow'] });
  });
  test('a long-term loss takes no short-term gain: all now 83,200, in stages 52,000, and the loss is named all the same', () => {
    const vm = plan(LONG_LOSS);
    assert.equal(said(vm, 'tax'), 'Tax, all now or on these dates. If everything is sold now, the estimated tax with surcharge and cess is \u20b90.83 L; sold on these dates it is \u20b90.52 L: nil for 2026-27 and \u20b90.52 L for 2027-28. '
      + `That is \u20b90.31 L less, 1.56% of the \u20b920.00 L that stays invested until the later date and moves with the market.${LOSS}`);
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
  const BAND = ` \u20b9780 of the \u20b90.23 L is not certain: it is surcharge, lower on these dates ${ALONE}${RELIEF}`;
  test('"As soon as long term", the choice of every new row: each unit on the first date on which it is; also once another choice is taken off', () => {
    const s = plan(), want = [
      [['Now, 30 Sep 2026', 200000], ['About 25 Mar 2027', 40000], ['From 6 May 2027', 30000]], [869, 8],
      `Tax, all now or on these dates. ${NOW} ${TWO_YEARS} 0.66% of the \u20b935.00 L that stays invested until the later dates and moves with the market.${BAND}`, '',
    ];
    assert.deepEqual([read(on(stagesOf(s))), word(s)], [want, undefined]);
    dated(s, { [F]: 'march' });
    assert.deepEqual([read(dated(s, { [F]: '' })), word(s)], [want, undefined]);
  });
  test('"Now": every unit on the review\'s date, the short-term units too', () => {
    const s = plan(), vm = dated(s, { [F]: 'now' });
    assert.deepEqual([read(vm), word(s)], [[[['Now, 30 Sep 2026', 270000]], [900],
      'Tax. The estimated tax with surcharge and cess is \u20b99.00 L. Every unit above is sold now: it is long term already, it would gain nothing by waiting, or the plan sets it so.' + RELIEF, 'date set in the plan'], 'now']);
  });
  test('"In March, once long term": nothing before it; units still short term then wait, and the row and the note on the dates say so', () => {
    const s = plan(), vm = dated(s, { [F]: 'march' });
    assert.deepEqual([read(vm), word(s)], [[[['About 25 Mar 2027', 240000], ['From 6 May 2027', 30000]], [869, 8],
      `Tax, all now or on these dates. ${NOW} ${TWO_YEARS} 0.17% of the \u20b9135.00 L that stays invested until the later dates and moves with the market.${BAND}`, 'set for March in the plan; units still short term then wait'], 'march']);
    assert.ok(said(vm, 'dates').endsWith(' Where the plan sets a date, that date stands; of a sale set for March, units still short term then wait.'), said(vm, 'dates'));
  });
  test('"Next financial year": every unit on the first day on which all are long term, at this year\'s rates and with no exemption', () => {
    // 62,60,000 x 12.5% = 7,82,500, surcharge 10%, cess 4%: 8,95,180; the difference of 4,433 is 0.03% of 1,35,00,000
    const s = plan(), vm = dated(s, { [F]: 'later' });
    assert.deepEqual([read(vm), word(s)], [[[['From 6 May 2027', 270000]], [895],
      `Tax, all now or on this date. ${NOW} from 6 May 2027 it is \u20b98.95 L. That is \u20b90.05 L less, 0.03% of the \u20b9135.00 L that stays invested until the later date and moves with the market.${RELIEF}`, 'date set in the plan'], 'later']);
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
    assert.ok(said(vm, 'tax').endsWith('Every unit above is sold now: it is long term already, it would gain nothing by waiting, or the plan sets it so.' + RELIEF));
    assert.equal(vm.rows.find((r) => r.name === FUND.flexi)!.timing, 'date set in the plan');
  });
  test('on one sale: its date stands, the others keep theirs, and the text says so', () => {
    const vm = dated(planned(STAGES_BOOK, sellWhole(SOLD)), { [FUND.value]: 'march' }), r = vm.rows.find((x) => x.name === FUND.value)!;
    assert.deepEqual([r.at.map((x) => x?.units ?? null), r.timing], [[null, 20000, null], 'date set in the plan']);
    assert.ok(said(vm, 'dates').endsWith('Where the plan sets a date, that date stands.'));
    addsUp(vm);
  });
});

describe('no sale with a later date (KI-590, D508): the tax is on Cost and Tax Impact, so a deck holds this slide only when it is ticked', () => {
  /** The picker as the screen shows it: the slide's own line, and the slides of each download. */
  const picker = (s: Store) => {
    const st = s.get(), vm = deckPickerScreen(deckPlanOf(deckInputsOf(st, 'compute')!), { overview: st.vm!, picks: st.deckPicks, gate: exportGateOf(st) });
    const row = vm.sections.flatMap((x) => x.rows).find((r) => r.id === 'C-32')!, ids = (id: string): string[] => vm.downloads.find((d) => d.id === id)!.selection.ids;
    return { line: [row.state, row.checked, row.note], held: ['full', 'section:rebalancing', 'picked'].map((id) => ids(id).includes('C-32')), full: ids('full') };
  };
  const ALL = [true, true, true], NONE = [false, false, false];
  test('every sale set to "Now": not in the default deck, in the picker with the reason, and in every download once it is ticked', () => {
    const s = planned(STAGES_BOOK, sellWhole([FUND.flexi, FUND.mid])), before = picker(s);
    assert.deepEqual([before.line, before.held], [['selectable', true, null], ALL], 'with later dates the deck holds it, and its line needs no reason');
    dated(s, { [FUND.flexi]: 'now' });
    assert.deepEqual([picker(s).line, picker(s).held], [['selectable', true, null], ALL], 'one sale still has a later date');
    dated(s, { [FUND.mid]: 'now' });
    const NOW = 'Every sale is set to now: the tax is on Cost and Tax Impact.', now = picker(s);
    assert.deepEqual([now.line, now.held], [['selectable', false, NOW], NONE]);
    assert.deepEqual(now.full, before.full.filter((id) => id !== 'C-32'), 'no other slide comes or goes');
    s.dispatch({ type: 'deck-pick', id: 'C-32', on: true });
    assert.deepEqual([picker(s).line, picker(s).held, picker(s).full], [['selectable', true, NOW], ALL, before.full]);
  });
  test('a date taken off again: the deck holds it as before', () => {
    const s = planned(STAGES_BOOK, sellWhole([FUND.flexi]));
    dated(s, { [FUND.flexi]: 'now' });
    assert.deepEqual(picker(s).held, NONE);
    dated(s, { [FUND.flexi]: '' });
    assert.deepEqual([picker(s).line, picker(s).held], [['selectable', true, null], ALL]);
  });
  test('no date set and no unit that gains by waiting: the same, and the reason does not say that the plan sets it', () => {
    // the tax saver fund has units in their lock-in, which are not sold at all: the words speak of the sales' dates
    const s = planned(STAGES_BOOK, sellWhole([FUND.bond, FUND.elss]));
    assert.deepEqual([picker(s).line, picker(s).held], [['selectable', false, 'No sale has a later date: the tax is on Cost and Tax Impact.'], NONE]);
  });
  test('one date that is a later one: the deck holds it', () => {
    assert.deepEqual(picker(planned(COSTS_MORE, sellWhole([FUND.flexi]))).held, ALL);
  });
  test('the reasons name the slide by its own title', () => {
    for (const t of Object.values(PLAN_STAGES.atOnce)) assert.ok(t.endsWith(`: the tax is on ${PLAN_TAX.title}.`), t);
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
