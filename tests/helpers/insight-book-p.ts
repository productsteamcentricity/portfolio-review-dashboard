// Books P and Q of the insight engine's part-2 known answers (worked by hand in tests/unit/insights/part2-known-answers.test.ts),
// shared with the page-text tests (W-201). Synthetic names and money.

import { book, line, type FundSpec } from './insight-facts.ts';
import { BALANCED, withDetail } from './insight-detail.ts';

export const FA: FundSpec = { key: 'F_A', cr: 10, house: 'x', companies: [['HDFCB', 10], ['INFY', 8], ['RIL', 6]], ter: [150, 60], perf: { r1y: 10, bm1y: 12, r3y: 11, bm3y: 13 } };
export const FB: FundSpec = { key: 'F_B', cr: 8, house: 'x', companies: [['HDFCB', 8], ['TCS', 5]], ter: [120, 50], perf: { r1y: 13, bm1y: 12, r3y: 14, bm3y: 13 } };
export const FC: FundSpec = { key: 'F_C', cr: 6, cls: 'Hybrid', hybrid: true, house: 'y', companies: [['HDFCB', 5]], ter: [100, 40] };
export const FD: FundSpec = { key: 'F_D', cr: 10, cls: 'Debt', house: 'y', companies: null, ter: [50, 20] };
export const PMS: FundSpec = { key: 'PMS_P', cr: 6, product: 'PMS', companies: null };

export function bookP() {
  const f = book([FA, FB, FC, FD, PMS], { pairs: [], extra: [line('S_HDFCB', 5), line('S_TCS', 3), line('B_ACME', 2, 'BOND', 'Debt')] });
  return withDetail(f, {
    holdings: {
      'S_HDFCB': { company: ['HDFCB', 'Bank'], ret: { x: 9, bm: 12, inv: 4 } }, 'S_TCS': { company: ['TCS', 'IT'], ret: { x: 14, bm: 12, inv: 1 } },
      'B_ACME': { exp: { debt: 100, issuers: [['ACME', 100]] }, ret: { inv: 2 } },
      'F_A#1': { ret: { x: 10, bm: 12, inv: 9 } }, 'F_B#1': { ret: { x: 15, bm: 12, inv: 6 } }, 'F_C#1': { ret: { x: 11, bm: 10, inv: 5 } },
      'F_D#1': { ret: { x: 22, bm: 7, inv: 6, days: 900 } }, 'PMS_P#1': { ret: { x: 18, bm: 14, inv: 5 } },
    },
    funds: {
      F_A: { exp: { eq: 100 }, managers: ['M1'] }, F_B: { exp: { eq: 100 }, managers: ['M1'] },
      F_C: { exp: { eq: 60, debt: 40, issuers: [['HDFCB', 50], ['Government of India', 30], ['TREPS', 20]] } },
      F_D: { exp: { debt: 100, issuers: [['ACME', 40], ['HDFCB', 20], ['Government of India', 40]] } },
    },
    equity: { exposureCr: 32, coverage: 32 / 38, sectors: [['Bank', 12.8, 40], ['IT', 6.4, 20], ['Energy', 3.2, 10], ['Others', 9.6, 30]] },
    debt: { exposureCr: 14.4, coverage: 1, sectors: [['Bank', 5.2, 36.11], ['G-Sec', 4.72, 32.78], ['Finance', 4, 27.78]], highGrade: 80, ytm: 7.5 },
    notLookedThrough: [{ holdingId: 'PMS_P#1', cr: 6, reasons: ['no holdings statement'] }],
    fundHouses: { capPct: 20, bookCr: 34, houses: [['x', 18, 52.94, true], ['y', 16, 47.06, true]] },
    profile: BALANCED,
  });
}

export const QG: FundSpec = { key: 'Q_G', cr: 4, product: 'ETF', cls: 'Commodity', satellite: true, companies: null, ter: [50, null] };
export const QA: FundSpec = { key: 'Q_A', cr: 9, house: 'x', companies: [['C1', 4], ['C2', 3], ['C3', 3]], ter: [80, 30], perf: { r1y: 14, bm1y: 12, r3y: 15, bm3y: 13 } };
export const QB: FundSpec = { key: 'Q_B', cr: 9, companies: [['C4', 4], ['C5', 3]], ter: [80, 30], perf: { r1y: 13, bm1y: 12, r3y: 14, bm3y: 13 } };
export const QC: FundSpec = { key: 'Q_C', cr: 8, companies: [['C6', 4]], ter: [80, 30], perf: { r1y: 12, bm1y: 11 } };
export const QD: FundSpec = { key: 'Q_D', cr: 10, cls: 'Debt', companies: null, ter: [40, 15], perf: { r1y: 7.2, bm1y: 7 } };

export function bookQ() {
  return withDetail(book([QG, QA, QB, QC, QD], { pairs: [] }), {
    holdings: {
      'Q_G#1': { ret: { x: 18, bm: 6.5, inv: 2, days: 900, bench: 'CRISIL Liquid Fund Index' } }, 'Q_A#1': { ret: { x: 14, bm: 12, inv: 8.5, days: 900 } },
      'Q_B#1': { ret: { x: 13, bm: 12, inv: 8.5 } }, 'Q_C#1': { ret: { x: 12, bm: 11, inv: 7.6 } }, 'Q_D#1': { ret: { x: 7.2, bm: 7, inv: 9.6, days: 900 } },
    },
    funds: { Q_A: { exp: { eq: 100 } }, Q_B: { exp: { eq: 100 } }, Q_C: { exp: { eq: 100 } }, Q_D: { exp: { debt: 100, issuers: [['I1', 10], ['I2', 10], ['I3', 10], ['Government of India', 70]] } } },
    equity: { exposureCr: 26, coverage: 1, sectors: [['IT', 7.8, 30], ['Bank', 7.28, 28], ['Pharma', 5.72, 22], ['Auto', 5.2, 20]] },
    debt: { exposureCr: 10, coverage: 1, highGrade: 96, ytm: 7.4 },
    notLookedThrough: [{ holdingId: 'Q_G#1', cr: 4, reasons: ['commodity'] }],
    fundHouses: { capPct: 30, bookCr: 36, houses: [['w', 10, 27.78, false], ['x', 9, 25, false], ['y', 9, 25, false], ['z', 8, 22.22, false]] },
    profile: BALANCED,
  });
}

