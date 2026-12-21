// Book B of the insight engine's known answers (tests/unit/insights/known-answers.test.ts, worked by hand there), restated
// for the language tests, and the X1 book of the same file. Synthetic funds and money.

import { allPairs, book, line, type FundSpec } from '../../../helpers/insight-facts.ts';
import type { PortfolioFacts } from '../../../../app/src/insights/facts.ts';

export const ALPHA: FundSpec = { key: 'Alpha Large Cap', cr: 6, cat: 'Large Cap', house: 'H1', companies: [['A', 40], ['B', 30], ['C', 30]], ter: [180, 80], rank: [2, 20],
  holdings: [{ cr: 4, plan: 'regular' }, { cr: 2, plan: 'direct' }], perf: { r1y: 10, bm1y: 12, r3y: 12, bm3y: 13.5, r5y: 14, bm5y: 13 } };
export const BETA: FundSpec = { key: 'Beta Large Cap', cr: 4, cat: 'Large Cap', house: 'H2', companies: [['A', 50], ['B', 50]], ter: [170, 70], rank: [15, 20],
  holdings: [{ cr: 3, plan: 'regular', dist: 'North' }, { cr: 1, plan: 'regular', dist: 'South' }], perf: { r1y: 15, bm1y: 12, r3y: 16, bm3y: 13.5 } };
export const GAMMA: FundSpec = { key: 'Gamma Large Cap', cr: 2, cat: 'Large Cap', house: 'H1', companies: [['A', 60], ['C', 40]], ter: [160, 60], perf: { r1y: 11.95, bm1y: 12, r3y: 13.45, bm3y: 13.5 } };
export const DELTA: FundSpec = { key: 'Delta Flexi Cap', cr: 2, cat: 'Flexi Cap', companies: [['A', 50], ['B', 50]], ter: [200, 100] };
export const OMEGA: FundSpec = { key: 'Omega Liquid', cr: 5, cls: 'Debt', cat: 'Liquid', companies: null, ter: [30, 20], perf: { r1y: 6.5, bm1y: 7.0, r3y: 6.8, bm3y: 7.1, r5y: 6.9, bm5y: 7.0 } };
export const EQ = [ALPHA, BETA, GAMMA, DELTA];

export const BOOK_B = (): PortfolioFacts => book([...EQ, OMEGA], { pairs: allPairs(EQ), extra: [line('Kappa Ltd', 1)] });

/** CIO-X1's book: the largest fund reads Persistent underperformer (rank 18 of 20), the small one Consistent outperformer. */
export const BOOK_X1 = (): PortfolioFacts => {
  const big: FundSpec = { key: 'Big Value Fund', cr: 8, companies: [['A', 90]], rank: [18, 20] };
  const small: FundSpec = { key: 'Small Value Fund', cr: 2, companies: [['B', 90]], rank: [1, 20] };
  return book([big, small]);
};

/** Two clusters, one of them an index fund with an active fund only (the same market, not two active fees). */
export const BOOK_INDEX = (): PortfolioFacts => {
  const specs: FundSpec[] = [
    { key: 'Active A', cr: 5, companies: [['P', 50], ['Q', 50]] }, { key: 'Index I', cr: 5, passive: true, companies: [['P', 50], ['Q', 50]] },
    { key: 'Active C', cr: 5, companies: [['X', 50], ['Y', 50]] }, { key: 'Active D', cr: 5, companies: [['X', 40], ['Y', 60]] },
  ];
  return book(specs, { pairs: allPairs(specs) });
};

/** Twenty-five lines of Rs 0.4 Cr: every line sub-scale (CIO-A4; review item 4: a line under the 5% ticket share). */
export const BOOK_SMALL = (): PortfolioFacts =>
  book(Array.from({ length: 25 }, (_, i): FundSpec => ({ key: `F${String(i).padStart(2, '0')}`, cr: 0.4, cat: `Cat ${i % 4}`, companies: [[`Own ${i}`, 90]] })));
