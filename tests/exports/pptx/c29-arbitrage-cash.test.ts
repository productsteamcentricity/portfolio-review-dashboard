// covers: CR-0076 E-68
// CR-0076 (the fifth point of its financial review): the impact of a plan (slide C-29 and the same tables of section 6) names whose cash the
// line "Cash & Equivalents" of the equity is, and the companies' rest line says that this cash is in it, only where an arbitrage fund is held
// before or after the plan. By hand on the invented book of tests/helpers/arbitrage-world.ts: of 5.9 Crore of equity 1.3 is the cash of Theta
// Arbitrage; without it the shares are 4.6. A book without such a fund keeps every word.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { REST_COMPANIES, REST_COMPANIES_ARBITRAGE, REST_COMPANIES_ARBITRAGE_SHORT } from '../../../app/src/engine/lookthrough/equity.ts';
import { c29Lead, c29Renderer } from '../../../app/src/exports/pptx/components/C-27-rebalancing.ts';
import { cambria } from '../../../app/src/exports/pptx/measure.ts';
import { debtVM, equityVM } from '../../../app/src/views/lookthrough.ts';
import { impactVM, type ImpactVM } from '../../../app/src/views/rebalancing-after.ts';
import { arbRow, arbRun, BOOK, DELTA, HOTEL, PAPA, QUEBEC, THETA } from '../../helpers/arbitrage-world.ts';
import type { BookRow } from '../../fixtures/make-books.ts';
import type { Slide } from '../../helpers/slide-inventory.ts';
import { assertContentArea, assertLint, deckOf, MARKER } from './sheet-deck.ts';

const SAYS = 'Cash & Equivalents: the shares and cash of arbitrage funds, counted as cash.';
/** The same shares with the money of the arbitrage fund in the bond fund. */
const SOLD = [arbRow(PAPA, 3), arbRow(QUEBEC, 1), arbRow(HOTEL, 1), arbRow(DELTA, 5)];
const impactOf = (now: readonly BookRow[], then: readonly BookRow[]): ImpactVM => {
  const side = (book: readonly BookRow[]) => {
    const r = arbRun(book), names = new Map(r.review.holdings.map((h) => [h.id as string, h.instrumentName] as const));
    const o = { unit: 'crore' as const, holdingLabel: (id: string): string => names.get(id) ?? '?' };
    return { family: r.family, vms: { equity: equityVM(r.family, o), debt: debtVM(r.family, o) } };
  };
  const [a, b] = [side(now), side(then)];
  return impactVM(a.vms, b.vms, '', { cur: a.family, post: b.family });
};
const rows = (vm: ImpactVM, id: string): string[] => vm.equity!.find((t) => t.id === id)!.rows.map((r) => `${r.label} | ${r.cur} | ${r.post} | ${r.change}`);
const draw = async (vm: ImpactVM): Promise<Slide[]> => {
  const { inv } = await deckOf((pptx) => c29Renderer(vm, cambria)(pptx, { id: 'C-29' } as never, { logo: null, previewMarker: MARKER }));
  inv.slides.forEach((s) => { assertContentArea(s); assertLint(s); });
  return inv.slides;
};
const foot = (s: Slide): string => s.shapes.find((x) => x.name === 'chrome footnote')!.text;
const names = (s: Slide): string[][] => s.tables.map((t) => t.rows.slice(1).map((r) => r.cells[0]!.text));

describe('an arbitrage fund before or after the plan', () => {
  test('sold whole: the cash is before the plan alone, last in its tables, and the line says whose it is', () => {
    const vm = impactOf(BOOK, SOLD);
    assert.deepEqual(rows(vm, 'rb-impact-mcap'), ['Large Cap | 57.63 | 73.91 | +16.29', 'Mid Cap | 15.25 | 19.57 | +4.31', 'Small Cap | 5.08 | 6.52 | +1.44', 'Cash & Equivalents | 22.03 | 0.00 | -22.03']);
    assert.deepEqual(rows(vm, 'rb-impact-sectors'), ['Bank | 45.76 | 58.70 | +12.93', 'IT | 22.03 | 28.26 | +6.23', 'Auto | 10.17 | 13.04 | +2.87', 'Cash & Equivalents | 22.03 | 0.00 | -22.03']);
    // of the companies 4.32 of 5.9 and of 4.6: the rest is 1.58 (26.78%), with the 1.3 of cash in it, and 0.28 (6.09%): one line, by its name with that cash
    assert.deepEqual(rows(vm, 'rb-impact-stocks').at(-1), `${REST_COMPANIES_ARBITRAGE} | 26.78 | 6.09 | -20.69`);
    assert.ok(!rows(vm, 'rb-impact-stocks').some((r) => r.startsWith(REST_COMPANIES)));
    assert.equal(vm.cash, SAYS);
  });
  test('bought new: the cash is after the plan alone', () => {
    const vm = impactOf(SOLD, BOOK);
    assert.equal(rows(vm, 'rb-impact-mcap').at(-1), 'Cash & Equivalents | 0.00 | 22.03 | +22.03');
    assert.equal(rows(vm, 'rb-impact-stocks').at(-1), `${REST_COMPANIES_ARBITRAGE} | 6.09 | 26.78 | +20.69`);
    assert.equal(vm.cash, SAYS);
  });
  test('held before and after, and the largest line by far after it: it stays last', () => {
    // 9 of Theta: 5.85 of cash beside the 4.6 of shares, 55.98% of 10.45
    const vm = impactOf(BOOK, [arbRow(PAPA, 3), arbRow(QUEBEC, 1), arbRow(HOTEL, 1), arbRow(THETA, 9)]);
    assert.equal(vm.debt?.length, 3);
    assert.equal(rows(vm, 'rb-impact-sectors').at(-1), 'Cash & Equivalents | 22.03 | 55.98 | +33.95');
    assert.equal(rows(vm, 'rb-impact-sectors')[0], 'Bank | 45.76 | 25.84 | -19.93');
    assert.equal(vm.cash, SAYS);
  });
  test('no shares but those of the arbitrage fund, before and after: there is no equity to compare; with shares on one side there is', () => {
    const alone = [arbRow(DELTA, 3), arbRow(THETA, 2)], vm = impactOf(alone, [arbRow(DELTA, 1), arbRow(THETA, 4)]);
    assert.deepEqual([vm.equity, vm.debt?.length, 'cash' in vm], [null, 3, false]);
    const bought = impactOf(alone, [arbRow(DELTA, 1), arbRow(THETA, 2), arbRow(QUEBEC, 2)]);
    assert.deepEqual(rows(bought, 'rb-impact-mcap'), ['Large Cap | 0.00 | 60.61 | +60.61', 'Cash & Equivalents | 100.00 | 39.39 | -60.61']);
    assert.equal(bought.cash, SAYS);
  });
  test('held on neither side: no line, no sentence, and the rest line keeps its name', () => {
    const vm = impactOf(SOLD, [arbRow(PAPA, 2), arbRow(QUEBEC, 2), arbRow(HOTEL, 1), arbRow(DELTA, 5)]);
    assert.ok(!('cash' in vm) && !/arbitrage|Cash & Equivalents/i.test(JSON.stringify(vm.equity)));
    assert.ok(vm.equity!.every((t) => t.rows.every((r) => !('beside' in r))));
    assert.equal(rows(vm, 'rb-impact-stocks').filter((r) => r.startsWith(REST_COMPANIES)).length, 1);
    assert.deepEqual(c29Lead('Equity', []), ['Shares are of the equity part of the portfolio, now and after the plan.', 'A change reflects a shift in mix, not in value.']);
  });
});

describe('slide C-29', () => {
  test('the footnote of the equity says it, whole, in its two lines; the rest line has its short name; the debt slide says nothing of it', async () => {
    const [equity, debt, ...more] = await draw(impactOf(BOOK, SOLD));
    assert.equal(more.length, 0);
    assert.ok(foot(equity!).startsWith(`Shares are of the equity part of the portfolio, now and after the plan. ${SAYS} `), foot(equity!));
    assert.ok(foot(equity!).includes('A change reflects a shift in mix, not in value.'), 'nothing is cut');
    assert.ok(names(equity!).filter((t) => t.at(-1) === 'Cash & Equivalents').length === 2, JSON.stringify(names(equity!)));
    assert.equal(names(equity!).at(-1)!.at(-1), REST_COMPANIES_ARBITRAGE_SHORT);
    assert.ok(!foot(debt!).includes('arbitrage'), foot(debt!));
  });
  test('without such a fund the slide says none of it', async () => {
    const slides = await draw(impactOf(SOLD, [arbRow(PAPA, 2), arbRow(QUEBEC, 2), arbRow(HOTEL, 1), arbRow(DELTA, 5)]));
    assert.ok(slides.length === 2 && !/arbitrage/i.test(JSON.stringify(slides.map((s) => [foot(s), names(s)]))));
    assert.equal(names(slides[0]!).at(-1)!.at(-1), REST_COMPANIES);
  });
});
