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

/**
 * A second book, one investor, for what an estimate leaves out and has to say (V-256): a fund bought before 1 Feb 2018 (its actual
 * cost is kept, so its tax may be overstated), a fund with no cost on file, an ELSS with one lot still in its lock-in, a fund with
 * no purchase on file, a debt fund at the slab rate; a liquid fund kept. By hand, all sold whole: long-term gains 4,00,000 (the
 * 2017 lot: 9,00,000 less 5,00,000) and 5,000 (the free ELSS lot: 15,000 less 10,000); less 1,25,000 is 2,80,000 at 12.5% = 35,000;
 * no surcharge; cess 1,400; 36,400. The slab-rate gain of 20,000 is outside the figure.
 */
export const AMBER = 'Sample Investor Amber';
export const KIND = {
  old: 'Sample Kappa Large Cap Fund - Regular Plan - Growth',
  noCost: 'Sample Lambda Large Cap Fund - Regular Plan - Growth',
  elss: 'Sample Mu ELSS Tax Saver Fund - Regular Plan - Growth',
  noLots: 'Sample Nu Focused Fund - Regular Plan - Growth',
  bond: 'Sample Xi Corporate Bond Fund - Regular Plan - Growth',
  kept: 'Sample Omicron Liquid Fund - Regular Plan - Growth',
} as const;
export const KINDS_BOOK: TabBook = {
  book: [
    hold(AMBER, KIND.old, 'Large Cap Fund', 'Equity', MF, 1000, 500000, 900000),
    hold(AMBER, KIND.noCost, 'Large Cap Fund', 'Equity', MF, 1000, null as unknown as number, 800000),
    hold(AMBER, KIND.elss, 'ELSS', 'Equity', MF, 200, 20000, 30000),
    hold(AMBER, KIND.noLots, 'Focused Fund', 'Equity', MF, 100, 50000, 70000),
    hold(AMBER, KIND.bond, 'Corporate Bond Fund', 'Debt', MF, 1000, 100000, 120000),
    hold(AMBER, KIND.kept, 'Liquid Fund', 'Debt', MF, 100, 100000, 110000),
  ],
  flows: [
    flow(AMBER, KIND.old, [2017, 1, 5], 'Purchase', 500, -500000),
    flow(AMBER, KIND.noCost, [2022, 2, 1], 'Purchase', 300, -300000),
    flow(AMBER, KIND.elss, [2023, 1, 15], 'Purchase', 100, -10000),
    flow(AMBER, KIND.elss, [2024, 1, 15], 'Purchase', 100, -10000),
    flow(AMBER, KIND.bond, [2024, 8, 1], 'Purchase', 100, -100000),
    flow(AMBER, KIND.kept, [2025, 12, 1], 'Purchase', 1000, -100000),
  ],
};
export const KINDS_SALES: ReadonlyArray<readonly [name: string, part: number]> = [[KIND.old, 10000], [KIND.noCost, 10000], [KIND.elss, 10000], [KIND.noLots, 10000], [KIND.bond, 10000]];

/** A top-up of a holding kept, in rupees: with the whole of the sales placed, Portfolio Actions' footnote gains "Reconciled: ...". */
export function topUpRupees(name: string, rupees: number) {
  return (store: Store): void => {
    const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
    const e = vm.kind === 'review' ? vm.entries.find((x) => x.name === name) : undefined;
    if (!e) throw new Error(`${name} is not held`);
    store.dispatch({ type: 'plan-row-add', row: addRowInput(e, e.clients[0]!.client as string, 'Top-Up', { basis: 'amount', paise: rupees * 100 })! });
  };
}
/** What the sales of KINDS_SALES release, in rupees: the five holdings sold whole. */
export const KINDS_RELEASED = 1_920_000;

/**
 * A third book, one invented investor, for the holdings a plan's tax works on VALUE, and why (as on 30 Sep 2026):
 *   noUnits: no units in the portfolio file; purchases of Rs 1,00,000 on 1 Jul 2020 and Rs 3,00,000 on 1 Jun 2026, no price; worth
 *            Rs 6,00,000, so each rupee of cost is worth Rs 1.50. Half sold: the first purchase whole (long term, gain 50,000), then
 *            a third of the second (short term, gain 50,000);
 *   switched: 5,000 units in the portfolio file; switched in on 1 Mar 2024 from two schemes, Rs 6,00,000 and Rs 4,00,000, no price
 *            on either (so the units of each cannot be told apart, CR-0074); worth Rs 15,00,000 (Rs 300 a
 *            unit). Half sold: 2,500 units, Rs 7,50,000 on Rs 5,00,000 of cost, long term, gain 2,50,000;
 *   units:   1,000 units bought at Rs 500 on 1 Feb 2022, worth Rs 900 a unit. Sold whole: long term, gain 4,00,000.
 * Tax by hand (long term at 12.5% above the yearly Rs 1,25,000, short term at 20%, no surcharge, cess 4%):
 *   all three: (7,00,000 - 1,25,000) x 12.5% = 71,875, + 10,000 = 81,875; with cess 85,150;
 *   noUnits alone: 10,000; 10,400.   switched alone: (2,50,000 - 1,25,000) x 12.5% = 15,625; 16,250.
 *   noUnits and switched: (3,00,000 - 1,25,000) x 12.5% = 21,875, + 10,000 = 31,875; 33,150.
 *   noUnits and units: 40,625 + 10,000 = 50,625; 52,650.   switched and units: (6,50,000 - 1,25,000) x 12.5% = 65,625; 68,250.
 */
export const CEDAR = 'Sample Investor Cedar';
export const VALUE = {
  noUnits: 'Sample Sigma Large Cap Fund - Regular Plan - Growth',
  switched: 'Sample Tau Mid Cap Fund - Regular Plan - Growth',
  units: 'Sample Upsilon Flexi Cap Fund - Regular Plan - Growth',
} as const;
export const VALUE_BOOK: TabBook = {
  book: [
    hold(CEDAR, VALUE.noUnits, 'Large Cap Fund', 'Equity', MF, null, 400000, 600000),
    hold(CEDAR, VALUE.switched, 'Mid Cap Fund', 'Equity', MF, 5000, 1000000, 1500000),
    hold(CEDAR, VALUE.units, 'Flexi Cap Fund', 'Equity', MF, 1000, 500000, 900000),
  ],
  flows: [
    flow(CEDAR, VALUE.noUnits, [2020, 7, 1], 'Purchase', null, -100000), flow(CEDAR, VALUE.noUnits, [2026, 6, 1], 'Purchase', null, -300000),
    flow(CEDAR, VALUE.switched, [2024, 3, 1], 'Switch In', null, -600000), flow(CEDAR, VALUE.switched, [2024, 3, 1], 'Switch In', null, -400000),
    flow(CEDAR, VALUE.units, [2022, 2, 1], 'Purchase', 500, -500000),
  ],
};
/** The second book with the two holdings on value of the third, held by its one investor: the most a footnote has to say (four things
 * left out, a lot bought before 1 Feb 2018, holdings worked on value). Long-term gains 4,05,000 + 50,000 + 2,50,000, short-term 50,000. */
export const KINDS_VALUE_BOOK: TabBook = {
  book: [...KINDS_BOOK.book, hold(AMBER, VALUE.noUnits, 'Large Cap Fund', 'Equity', MF, null, 400000, 600000), hold(AMBER, VALUE.switched, 'Mid Cap Fund', 'Equity', MF, 5000, 1000000, 1500000)],
  flows: [...KINDS_BOOK.flows, flow(AMBER, VALUE.noUnits, [2020, 7, 1], 'Purchase', null, -100000), flow(AMBER, VALUE.noUnits, [2026, 6, 1], 'Purchase', null, -300000), flow(AMBER, VALUE.switched, [2024, 3, 1], 'Switch In', null, -600000), flow(AMBER, VALUE.switched, [2024, 3, 1], 'Switch In', null, -400000)],
};
export const KINDS_VALUE_SALES: ReadonlyArray<readonly [name: string, part: number]> = [...KINDS_SALES, [VALUE.noUnits, 5000], [VALUE.switched, 5000]];
/** A book of one investor, held alike by `n` invented investors (Sample Investor P01, P02, ...): a family, for the room of a slide. */
export function familyOf(b: TabBook, one: string, n: number): TabBook {
  const names = Array.from({ length: n }, (_x, i) => `Sample Investor P${String(i + 1).padStart(2, '0')}`);
  return { book: names.flatMap((nm) => b.book.map((r) => ({ ...r, client: nm }))), flows: names.flatMap((nm) => b.flows.map((r) => r.map((c) => (c === one ? nm : c)))) };
}
/** The sales of the third book: half of the two holdings on value, the holding on units whole. */
export const VALUE_SALES = { noUnits: [VALUE.noUnits, 5000], switched: [VALUE.switched, 5000], units: [VALUE.units, 10000] } as const satisfies Record<string, readonly [string, number]>;

/**
 * CR-0074 (D482), one invented investor: one purchase without a price, whose units are the rest of the units on file. As on 30 Sep 2026:
 *   10 Jan 2024: a purchase of Rs 10,00,000 at Rs 100: 10,000 units. 1 Mar 2026: a switch-in of Rs 15,00,000, no price.
 *   On file: 20,000 units, invested Rs 25,00,000, worth Rs 32,00,000 (Rs 160 a unit).
 *   The switch-in: 20,000 + 0 sold - 10,000 = 10,000 units, so Rs 150 a unit: between 100 / 1.25 = 80 and 160 x 1.25 = 200; the cost of the lots,
 *   10,00,000 + 15,00,000, is the invested value.
 *   Long term (10 Jan 2024, over 12 months): 10,000 x 160 = 16,00,000 less 10,00,000 = 6,00,000. Short term (1 Mar 2026): 16,00,000 less
 *   15,00,000 = 1,00,000. On value, as before CR-0074: Rs 1.28 to each rupee of cost: long 12,80,000 (gain 2,80,000), short 19,20,000 (4,20,000).
 * Tax, sold whole: (6,00,000 - 1,25,000) x 12.5% = 59,375, + 1,00,000 x 20% = 20,000: 79,375; with cess 82,550 (on value it was 1,03,375; 1,07,510).
 * Half sold, 10,000 units: the whole first purchase, all long term: 59,375; with cess 61,750 (on value: 19,375 + 70,000 x 20% = 33,375; 34,710).
 */
export const FIR = 'Sample Investor Fir';
export const REST_FUND = 'Sample Omega Mid Cap Fund - Regular Plan - Growth';
export const REST_BOOK: TabBook = {
  book: [hold(FIR, REST_FUND, 'Mid Cap Fund', 'Equity', MF, 20000, 2500000, 3200000)],
  flows: [flow(FIR, REST_FUND, [2024, 1, 10], 'Purchase', 100, -1000000), flow(FIR, REST_FUND, [2026, 3, 1], 'Switch In', null, -1500000)],
};

/** The plan: each fund sold whole, or `part` of it (hundredths of a percent); the money is kept as cash. */
export const SALES: ReadonlyArray<readonly [name: string, part: number]> = [[FUND.flexi, 7500], [FUND.small, 10000], [FUND.bond, 10000], [FUND.mid, 10000], [FUND.value, 10000], [FUND.focused, 10000]];
export function sell(sales: ReadonlyArray<readonly [string, number]> = SALES, cash = true) {
  return (store: Store): void => {
    const vm = worksheetVM(store.get(), { status: store.scenarioStatus(), list: store.fundList() });
    if (vm.kind !== 'review') throw new Error('no review');
    for (const [name, part] of sales) {
      const e = vm.entries.find((x) => x.name === name);
      if (!e) throw new Error(`${name} is not held`);
      for (const c of e.clients) store.dispatch({ type: 'plan-row-add', row: part === 10000 ? addRowInput(e, c.client as string, 'Exit', null)! : addRowInput(e, c.client as string, 'Partial Rebalance', { basis: 'pct', bp: part })! });
    }
    store.dispatch({ type: 'plan-cash', on: cash }); // off: the footnote of Portfolio Actions gains the line on the amount not yet allocated
    store.dispatch({ type: 'review-mode', mode: 'RB' });
  };
}

/**
 * A fourth book, one invented investor, for the steps a holding is sold in (D487), as on 30 Sep 2026:
 *   share: 40 shares bought at Rs 1,000 on 20 Nov 2023, worth Rs 6,250 each. It trades on an exchange: whole shares. A quarter sold:
 *          10 shares, Rs 62,500 on Rs 10,000 of cost, long term, gain 52,500;
 *   etf:   200 units of an exchange-traded fund bought at Rs 500 on 1 Feb 2024, worth Rs 750 each: whole units. A quarter sold: 50
 *          units, Rs 37,500 on Rs 25,000, long term, gain 12,500;
 *   big:   8 units, 4 bought at Rs 1,00,000 on 1 Feb 2022 and 4 at Rs 2,00,000 on 5 May 2026, worth Rs 2,50,000 each: 0.001 unit is
 *          worth Rs 250, more than Rs 100, so the plan keeps the holding in rupees and its tax is worked on value. Three quarters
 *          sold, Rs 15,00,000: the first purchase whole (Rs 10,00,000 on Rs 4,00,000, long term, gain 6,00,000), then half of the
 *          second (Rs 5,00,000 on Rs 4,00,000, short term, gain 1,00,000);
 *   fund:  1,000 units bought at Rs 520 on 1 Feb 2022, worth Rs 900 each: sold to 0.001 unit. Sold whole: long term, gain 3,80,000.
 * Tax by hand: long term 52,500 + 12,500 + 6,00,000 + 3,80,000 = 10,45,000, less 1,25,000 = 9,20,000 at 12.5% = 1,15,000; short term
 * 1,00,000 at 20% = 20,000; tax 1,35,000; gains of 11,45,000 are under Rs 50 lakh, so no surcharge; cess 4% = 5,400; 1,40,400.
 * Redeemed 62,500 + 37,500 + 15,00,000 + 9,00,000 = 25,00,000. The large unit alone: (6,00,000 - 1,25,000) at 12.5% = 59,375, and
 * 20,000: 79,375; cess 3,175; 82,550.
 */
export const DUNE = 'Sample Investor Dune';
export const STEP = {
  share: 'Sample Industries Limited',
  etf: 'Sample Phi Equity ETF',
  big: 'Sample Chi Flexi Cap Fund - Regular Plan - Growth',
  fund: 'Sample Psi Mid Cap Fund - Regular Plan - Growth',
} as const;
export const STEP_BOOK: TabBook = {
  book: [
    hold(DUNE, STEP.share, 'Direct Equity', 'Equity', 'Equity', 40, 40000, 250000, { amc: '' }),
    hold(DUNE, STEP.etf, 'Index Fund', 'Equity', 'ETF', 200, 100000, 150000),
    hold(DUNE, STEP.big, 'Flexi Cap Fund', 'Equity', MF, 8, 1200000, 2000000),
    hold(DUNE, STEP.fund, 'Mid Cap Fund', 'Equity', MF, 1000, 520000, 900000),
  ],
  flows: [
    flow(DUNE, STEP.share, [2023, 11, 20], 'Buy', 1000, -40000),
    flow(DUNE, STEP.etf, [2024, 2, 1], 'Purchase', 500, -100000),
    flow(DUNE, STEP.big, [2022, 2, 1], 'Purchase', 100000, -400000), flow(DUNE, STEP.big, [2026, 5, 5], 'Purchase', 200000, -800000),
    flow(DUNE, STEP.fund, [2022, 2, 1], 'Purchase', 520, -520000),
  ],
};
/** The plan of the fourth book: a quarter of the share and of the exchange-traded fund, three quarters of the large unit, the fund whole. */
export const STEP_SALES: ReadonlyArray<readonly [name: string, part: number]> = [[STEP.share, 2500], [STEP.etf, 2500], [STEP.big, 7500], [STEP.fund, 10000]];
export const STEP_KNOWN = { redeemed: 2500000, ltGains: 1045000, stGains: 100000, exemption: 125000, tax: 135000, surcharge: 0, cess: 5400, total: 140400 } as const;

/** The figures of the first book and its plan (SALES), worked by hand (rupees): the record CR-0063 shows each step. */
export const KNOWN = {
  one: { redeemed: 17200000, ltGains: 6400000, stGains: 500000, lossUsed: 300000, exemption: 125000, slab: 200000, tax: 784375, surcharge: 78437.5, cess: 34512.5, total: 897325, income: 6600000, rate: 0.1 },
  two: { redeemed: 4050000, ltGains: 1200000, stGains: 50000, lossUsed: 200000, exemption: 125000, slab: 0, tax: 119375, surcharge: 0, cess: 4775, total: 124150, income: 1050000, rate: 0, leftOut: 700000 },
  family: { redeemed: 21250000, tax: 903750, surcharge: 78437.5, cess: 39287.5, total: 1021475 },
} as const;

/**
 * A fifth book, one invented investor, for the tax group joined (CR-0066, CR-0067, CR-0070), as on 30 Sep 2026:
 *   etf: 3,000 units of an exchange-traded fund worth Rs 1,000 each (Rs 30,00,000), bought 1,000 at a time: at Rs 400 on 15 Jun
 *        2021 (long term now), at Rs 700 on 10 Mar 2026 (long term by March 2027) and at Rs 900 on 5 May 2026 (long term from 6
 *        May 2027). The plan sells it whole and buys the share with the money.
 *   share: 40 shares bought at Rs 1,000 on 20 Nov 2023, worth Rs 7,000 each. Rs 30,00,000 buys 428 of them, Rs 29,96,000; Rs
 *        4,000 buys no whole share and stays as cash (D510). A purchase is no sale: it is in no tax.
 * Sold all now: long term 1,000 x (1,000 - 400) = 6,00,000; short term 1,000 x 300 + 1,000 x 100 = 4,00,000.
 *   Tax (6,00,000 - 1,25,000) x 12.5% + 4,00,000 x 20% = 59,375 + 80,000 = 1,39,375; surcharge nil (gains of Rs 10,00,000); cess
 *   4% = 5,575; with both 1,44,950. With a surcharge rate of 15% entered: 20,906.25; cess 4% of 1,60,281.25 = 6,411.25; 1,66,692.50.
 * In stages: 1,000 units now and 1,000 in March 2027, long term 6,00,000 + 3,00,000 in 2026-27: (9,00,000 - 1,25,000) x 12.5% =
 *   96,875; cess 3,875; 1,00,750. The last 1,000 from 6 May 2027, long term 1,00,000 in 2027-28, at this year's rates and with no
 *   exemption: 12,500; cess 500; 13,000. In all 1,13,750: Rs 31,200 less than now. With 15% entered: 1,15,862.50 and 14,950, in
 *   all 1,30,812.50: Rs 35,880 less.
 */
export const ELM = 'Sample Investor Elm';
export const JOIN = { etf: 'Sample Tau Equity ETF', share: 'Sample Upsilon Industries Limited' } as const;
export const JOIN_BOOK: TabBook = {
  book: [
    hold(ELM, JOIN.etf, 'Index Fund', 'Equity', 'ETF', 3000, 2000000, 3000000),
    hold(ELM, JOIN.share, 'Direct Equity', 'Equity', 'Equity', 40, 40000, 280000, { amc: '' }),
  ],
  flows: [
    flow(ELM, JOIN.etf, [2021, 6, 15], 'Purchase', 400, -400000), flow(ELM, JOIN.etf, [2026, 3, 10], 'Purchase', 700, -700000), flow(ELM, JOIN.etf, [2026, 5, 5], 'Purchase', 900, -900000),
    flow(ELM, JOIN.share, [2023, 11, 20], 'Buy', 1000, -40000),
  ],
};
/** The answers worked by hand above, in rupees: with nothing entered, and with a surcharge rate of 15% entered. */
export const JOIN_KNOWN = {
  redeemed: 3000000, ltGains: 600000, stGains: 400000, exemption: 125000, tax: 139375,
  none: { total: 144950, thisYear: 100750, later: 13000, staged: 113750 },
  at15: { total: 166692.5, thisYear: 115862.5, later: 14950, staged: 130812.5 },
  /** The share bought: 428 of them, and the money that buys no whole share. */
  bought: { shares: 428, value: 2996000, unspent: 4000 },
} as const;
