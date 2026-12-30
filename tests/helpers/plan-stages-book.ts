// CR-0067: the synthetic book of the tests of a plan sold in stages (tests/unit/tax/plan-stages.test.ts and the slide's), and
// of the hand-worked case in docs/change-requests/CR-0067-plan-in-stages.md. Every name, unit, price, amount and date is
// invented; the figures are round so that each step can be followed by hand. As on 30 Sep 2026, two investors, every fund below
// sold whole except the liquid fund, which is kept:
//   One: a flexi cap fund in three lots: long term, long term by March, long term only in May 2027;
//        a small cap fund whose recent units stand at a small loss (they do not wait);
//        a corporate bond fund bought after 1 Apr 2023 (short term for good, at the slab rate);
//        a value fund at a loss as a whole (it goes now, though it would be long term by March).
//   Two: a mid cap fund in two lots, the second long term only in May 2027; a tax saver fund with one lot out of its lock-in
//        and one inside it; a focused fund with no purchase in the transactions file; the liquid fund.

import type { StageKey } from '../../app/src/engine/tax/plan-stages.ts';
import type { Store } from '../../app/src/ui/store.ts';
import { FUND_HEADER, toWorkbook } from '../fixtures/make-irr-files.ts';
import { sell } from './plan-tax-book.ts';
import { loadSheetJS } from './sheetjs.ts';
import { flow, hold, type TabBook } from './tax-tab-book.ts';

export const ONE = 'Sample Investor One';
export const TWO = 'Sample Investor Two';
const MF = 'Mutual Funds';
export const FUND = {
  flexi: 'Sample Kappa Flexi Cap Fund - Regular Plan - Growth',
  small: 'Sample Lambda Small Cap Fund - Regular Plan - Growth',
  bond: 'Sample Mu Corporate Bond Fund - Regular Plan - Growth',
  value: 'Sample Nu Value Fund - Regular Plan - Growth',
  mid: 'Sample Xi Mid Cap Fund - Regular Plan - Growth',
  elss: 'Sample Omicron Tax Saver Fund - Regular Plan - Growth',
  focused: 'Sample Pi Focused Fund - Regular Plan - Growth',
  liquid: 'Sample Rho Liquid Fund - Regular Plan - Growth',
} as const;

export const STAGES_BOOK: TabBook = {
  book: [
    // units, invested, market value
    hold(ONE, FUND.flexi, 'Flexi Cap Fund', 'Equity', MF, 270000, 7240000, 13500000),
    hold(ONE, FUND.small, 'Small Cap Fund', 'Equity', MF, 15000, 1305000, 1500000),
    hold(ONE, FUND.bond, 'Corporate Bond Fund', 'Debt', MF, 100000, 1000000, 1250000),
    hold(ONE, FUND.value, 'Value Fund', 'Equity', MF, 20000, 1000000, 900000),
    hold(TWO, FUND.mid, 'Mid Cap Fund', 'Equity', MF, 50000, 1500000, 2750000),
    hold(TWO, FUND.elss, 'ELSS', 'Equity', MF, 9000, 580000, 810000),
    hold(TWO, FUND.focused, 'Focused Fund', 'Equity', MF, 10000, 500000, 700000),
    hold(TWO, FUND.liquid, 'Liquid Fund', 'Debt', MF, 1000, 1000000, 1100000),
  ],
  flows: [
    flow(ONE, FUND.flexi, [2021, 6, 15], 'Purchase', 20, -4000000),
    flow(ONE, FUND.flexi, [2026, 3, 10], 'Purchase', 45, -1800000),
    flow(ONE, FUND.flexi, [2026, 5, 5], 'Purchase', 48, -1440000),
    flow(ONE, FUND.small, [2025, 2, 3], 'Purchase', 80, -800000),
    flow(ONE, FUND.small, [2026, 7, 20], 'Purchase', 101, -505000),
    flow(ONE, FUND.bond, [2024, 8, 1], 'Purchase', 10, -1000000),
    flow(ONE, FUND.value, [2026, 1, 12], 'Purchase', 50, -1000000),
    flow(TWO, FUND.mid, [2022, 2, 10], 'Purchase', 25, -1000000),
    flow(TWO, FUND.mid, [2026, 5, 5], 'Purchase', 50, -500000),
    flow(TWO, FUND.elss, [2022, 3, 14], 'Purchase', 60, -300000),
    flow(TWO, FUND.elss, [2025, 11, 20], 'Purchase', 70, -280000),
    flow(TWO, FUND.liquid, [2025, 12, 1], 'Purchase', 1000, -1000000),
  ],
};

/** The plan: each fund sold whole; the liquid fund is kept. */
export const SOLD: readonly string[] = Object.values(FUND).filter((f) => f !== FUND.liquid);

/** What each fund sells on each date, worked by hand: units, value, gain, tax with surcharge and cess (rupees). */
export const PARTS: Readonly<Record<string, ReadonlyArray<readonly [key: StageKey, units: number, value: number, gain: number | null]>>> = {
  [FUND.flexi]: [['now', 200000, 10000000, 6000000], ['march', 40000, 2000000, 200000], ['later', 30000, 1500000, 60000]],
  [FUND.small]: [['now', 15000, 1500000, 195000]],
  [FUND.bond]: [['now', 100000, 1250000, 250000]],
  [FUND.value]: [['now', 20000, 900000, -100000]],
  [FUND.mid]: [['now', 40000, 2200000, 1200000], ['later', 10000, 550000, 50000]],
  [FUND.elss]: [['now', 5000, 450000, 150000]],
  [FUND.focused]: [['now', 10000, 700000, null]],
};

/**
 * The tax with surcharge and cess, worked by hand (the record CR-0067 shows each step). The later year is at the rates of
 * 2026-27 without an exemption, its surcharge band read on its own gains.
 *   One, all now: long 62,00,000; short 2,60,000; the bond fund's 2,50,000 at the slab rate, less the losses of 1,05,000.
 *        (62,00,000 - 1,25,000) x 12.5% + 2,60,000 x 20% = 8,11,375; surcharge 10% (gains of 66,05,000); cess 4%.
 *   One, in stages: 2026-27 long 64,00,000: (64,00,000 - 1,25,000) x 12.5% = 7,84,375, surcharge 10%, cess 4%;
 *        2027-28 long 60,000 x 12.5% = 7,500, cess 4%.
 *   Two, all now: long 13,50,000, short 50,000: (13,50,000 - 1,25,000) x 12.5% + 50,000 x 20% = 1,63,125, cess 4%.
 *   Two, in stages: 2026-27 1,53,125, cess 4%; 2027-28 50,000 x 12.5% = 6,250, cess 4%.
 */
export const TAX = {
  one: { allNow: 928213, thisYear: 897325, later: 7800, staged: 905125, less: 23088 },
  two: { allNow: 169650, thisYear: 159250, later: 6500, staged: 165750, less: 3900 },
  family: { allNow: 1097863, staged: 1070875, less: 26988 },
} as const;

/** The transactions of a book as the analyst loads them, and its funds sold whole (`part` in hundredths of a percent sells less). */
export const transactions = (b: TabBook) => (store: Store): void => {
  store.dispatch({ type: 'irr-picked', fileName: 'plan-stages-transactions.xlsx', bytes: toWorkbook(loadSheetJS(), [{ name: 'Tax Xirr', rows: [FUND_HEADER, ...b.flows] }]) });
  store.dispatch({ type: 'irr-accept' });
};
export const sellWhole = (names: readonly string[]): ((store: Store) => void) => sell(names.map((n) => [n, 10000] as const));

/** Twenty sales of two investors, ten each: every fund in three lots, one long term, one long term by March, one long term only in May 2027. A liquid fund of each is kept. */
const KINDS = [['Flexi Cap Fund', 'Flexi Cap'], ['Small Cap Fund', 'Small Cap'], ['Mid Cap Fund', 'Mid Cap'], ['Large Cap Fund', 'Large Cap'], ['Value Fund', 'Value']] as const;
const HOUSES = ['Alpha', 'Beta', 'Gamma', 'Delta'] as const;
export const TWENTY: readonly string[] = HOUSES.flatMap((h) => KINDS.map(([, k]) => `Sample ${h} ${k} Fund - Regular Plan - Growth`));
export const TWENTY_BOOK: TabBook = (() => {
  const at = TWENTY.map((name, i) => ({ name, who: i < 10 ? ONE : TWO, cat: KINDS[i % 5]![0], lot: 1234.567 + 137.003 * i, price: 61.25 + 3.4 * i }));
  return {
    book: [...at.map((x) => hold(x.who, x.name, x.cat, 'Equity', MF, 3 * x.lot, x.lot * (30 + 45 + 50), 3 * x.lot * x.price)), ...[ONE, TWO].map((who) => hold(who, FUND.liquid, 'Liquid Fund', 'Debt', MF, 1000, 1000000, 1100000))],
    flows: [...at.flatMap((x) => ([[[2022, 1, 5], 30], [[2026, 2, 2], 45], [[2026, 5, 5], 50]] as const).map(([d, p]) => flow(x.who, x.name, [d[0], d[1], d[2]], 'Purchase', p, -x.lot * p))), ...[ONE, TWO].map((who) => flow(who, FUND.liquid, [2025, 12, 1], 'Purchase', 1000, -1000000))],
  };
})();

/**
 * A plan whose stages cost MORE: one investor sells a fund at a short-term loss of 5,00,000 and a fund with a gain of 4,00,000 whose units are
 * long term only in May 2027. All now the loss takes the gain, short term too: no tax. In stages the loss finds no gain in 2026-27, and the
 * gain is taxed in 2027-28: 4,00,000 x 12.5% = 50,000, cess 4%: 52,000. (A long-term loss would take no short-term gain: LONG_LOSS.)
 */
export const COSTS_MORE: TabBook = {
  book: [
    hold(ONE, FUND.value, 'Value Fund', 'Equity', MF, 20000, 2000000, 1500000),
    hold(ONE, FUND.flexi, 'Flexi Cap Fund', 'Equity', MF, 40000, 1600000, 2000000),
    hold(ONE, FUND.liquid, 'Liquid Fund', 'Debt', MF, 1000, 1000000, 1100000),
  ],
  flows: [
    flow(ONE, FUND.value, [2026, 1, 12], 'Purchase', 100, -2000000),
    flow(ONE, FUND.flexi, [2026, 5, 5], 'Purchase', 40, -1600000),
    flow(ONE, FUND.liquid, [2025, 12, 1], 'Purchase', 1000, -1000000),
  ],
};
/** The same with the loss long term: it takes no short-term gain, so all now 4,00,000 x 20% and cess, 83,200; in stages 52,000. */
export const LONG_LOSS: TabBook = { book: COSTS_MORE.book, flows: [flow(ONE, FUND.value, [2022, 1, 5], 'Purchase', 100, -2000000), ...COSTS_MORE.flows.slice(1)] };
