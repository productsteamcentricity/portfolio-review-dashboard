// CR-0063: the synthetic book of the plan-tax tests (tests/unit/tax/plan-tax.test.ts, tests/exports/pptx/c39-plan-tax.test.ts)
// and of the hand-worked case in docs/change-requests/CR-0063-deck-tax-impact.md. Every name, amount, unit, price and date is
// invented; the figures are round so that each step can be followed by hand. Two investors, as on 30 Sep 2026:
//   One: a flexi cap fund in three lots (two long term, one short), 75% of it sold; a small cap fund at a short-term loss, sold whole;
//        a corporate bond fund bought after 1 Apr 2023 (slab rate), sold whole; a large cap fund kept.
//   Two: a mid cap fund in two lots (one long, one short), sold whole; a value fund at a long-term loss, sold whole; a focused
//        fund with no purchase in the transactions file (its lots cannot be read), sold whole; a liquid fund kept.

import type { Store } from '../../app/src/ui/store.ts';
import { addRowInput, worksheetVM } from '../../app/src/views/worksheet-vm.ts';
import { flow, hold, type TabBook } from './tax-tab-book.ts';

export const ONE = 'Sample Investor One';
export const TWO = 'Sample Investor Two';
const MF = 'Mutual Funds';
export const FUND = {
  flexi: 'Sample Alpha Flexi Cap Fund - Regular Plan - Growth',
  small: 'Sample Beta Small Cap Fund - Regular Plan - Growth',
  bond: 'Sample Gamma Corporate Bond Fund - Regular Plan - Growth',
  large: 'Sample Theta Large Cap Fund - Regular Plan - Growth',
  mid: 'Sample Delta Mid Cap Fund - Regular Plan - Growth',
  value: 'Sample Epsilon Value Fund - Regular Plan - Growth',
  focused: 'Sample Eta Focused Fund - Regular Plan - Growth',
  liquid: 'Sample Iota Liquid Fund - Regular Plan - Growth',
} as const;

export const PLAN_TAX_BOOK: TabBook = {
  book: [
    // units, invested, market value
    hold(ONE, FUND.flexi, 'Flexi Cap Fund', 'Equity', MF, 320000, 9000000, 16000000),
    hold(ONE, FUND.small, 'Small Cap Fund', 'Equity', MF, 30000, 3000000, 2700000),
    hold(ONE, FUND.bond, 'Corporate Bond Fund', 'Debt', MF, 200000, 2000000, 2500000),
    hold(ONE, FUND.large, 'Large Cap Fund', 'Equity', MF, 50000, 2500000, 4000000),
    hold(TWO, FUND.mid, 'Mid Cap Fund', 'Equity', MF, 50000, 1500000, 2750000),
    hold(TWO, FUND.value, 'Value Fund', 'Equity', MF, 20000, 800000, 600000),
    hold(TWO, FUND.focused, 'Focused Fund', 'Equity', MF, 10000, 500000, 700000),
    hold(TWO, FUND.liquid, 'Liquid Fund', 'Debt', MF, 1000, 1000000, 1100000),
  ],
  flows: [
    flow(ONE, FUND.flexi, [2021, 6, 15], 'Purchase', 20, -4000000),
    flow(ONE, FUND.flexi, [2024, 11, 20], 'Purchase', 40, -3200000),
    flow(ONE, FUND.flexi, [2026, 3, 10], 'Purchase', 45, -1800000),
    flow(ONE, FUND.small, [2026, 1, 12], 'Purchase', 100, -3000000),
    flow(ONE, FUND.bond, [2024, 8, 1], 'Purchase', 10, -2000000),
    flow(ONE, FUND.large, [2022, 4, 4], 'Purchase', 50, -2500000),
    flow(TWO, FUND.mid, [2022, 2, 10], 'Purchase', 25, -1000000),
    flow(TWO, FUND.mid, [2026, 5, 5], 'Purchase', 50, -500000),
    flow(TWO, FUND.value, [2023, 9, 1], 'Purchase', 40, -800000),
    flow(TWO, FUND.liquid, [2025, 12, 1], 'Purchase', 1000, -1000000),
  ],
};

/** The plan: each fund sold whole, or `part` of it (hundredths of a percent); the money is kept as cash. */
export const SALES: ReadonlyArray<readonly [name: string, part: number]> = [[FUND.flexi, 7500], [FUND.small, 10000], [FUND.bond, 10000], [FUND.mid, 10000], [FUND.value, 10000], [FUND.focused, 10000]];
export function sell(sales: ReadonlyArray<readonly [string, number]> = SALES) {
  return (store: Store): void => {
    const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
    if (vm.kind !== 'review') throw new Error('no review');
    for (const [name, part] of sales) {
      const e = vm.entries.find((x) => x.name === name);
      if (!e) throw new Error(`${name} is not held`);
      for (const c of e.clients) store.dispatch({ type: 'plan-row-add', row: part === 10000 ? addRowInput(e, c.client as string, 'Exit', null)! : addRowInput(e, c.client as string, 'Partial Rebalance', { basis: 'pct', bp: part })! });
    }
    store.dispatch({ type: 'plan-cash', on: true });
    store.dispatch({ type: 'review-mode', mode: 'RB' });
  };
}

/** The figures of the book and the plan above, worked by hand (rupees): the record CR-0063 shows each step. */
export const KNOWN = {
  one: { redeemed: 17200000, ltGains: 6400000, stGains: 500000, lossUsed: 300000, exemption: 125000, slab: 200000, tax: 784375, surcharge: 78437.5, cess: 34512.5, total: 897325, income: 6600000, rate: 0.1 },
  two: { redeemed: 4050000, ltGains: 1200000, stGains: 50000, lossUsed: 200000, exemption: 125000, slab: 0, tax: 119375, surcharge: 0, cess: 4775, total: 124150, income: 1050000, rate: 0, leftOut: 700000 },
  family: { redeemed: 21250000, tax: 903750, surcharge: 78437.5, cess: 39287.5, total: 1021475 },
} as const;
