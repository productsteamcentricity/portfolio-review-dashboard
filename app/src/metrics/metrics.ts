// The one place that says what a figure printed on several slides, screens and pages IS (CR-0036, the owner's rule of
// 26 Dec 2026: "every metric is calculated once"). Each metric has one name, one basis in words and one function that reads it
// from the engine that owns it; nothing is computed here. A slide, a screen, a sheet or a sentence that states one of these
// figures states this value, at its own number of decimals; tests/parity/metric-consistency.test.ts reads the exported deck,
// the workbook and the screens back and fails when two of them differ.
// To add a metric: name it here with its basis and its reader, and add where it is printed to that test.
// Pure: the review's results are arguments.

import type { ScopeLookthrough } from '../model/lookthrough.ts';
import type { Review } from '../model/review.ts';
import type { Value } from '../model/value.ts';
import type { CostChoice, ErTable } from '../engine/cost.ts';
import { STATUS } from '../model/status.ts';
import { missing, present } from '../engine/value.ts';
import { bookCost } from '../engine/cost.ts';
import { comparedFunds, selectOverlap } from '../engine/overlap.ts';
import { FUND_HOUSE_CAP_PCT } from '../config/fund-house-cap.ts';

export type MetricId = 'fundHouseCap' | 'largestFundHouse' | 'portfolioCost' | 'stockPositions' | 'distinctCompanies' | 'fundPairs' | 'debtDuration' | 'debtYield' | 'equityShare';

export type MetricInputs = {
  review: Pick<Review, 'holdings' | 'assets'>;
  /** The family's look-through and overlap; null when there is none. */
  scope: ScopeLookthrough | null;
  cost: { choice: CostChoice; table: ErTable | null };
};

export type MetricDef = {
  id: MetricId;
  label: string;
  /** What is counted and over what, in one sentence. */
  basis: string;
  unit: 'pct' | 'bp' | 'count' | 'years';
  read: (inp: MetricInputs) => Value<number>;
};

const NO_SCOPE = 'the scope has no look-through';
const method = (of: string) => ({ sources: [], method: of });

export const METRICS: Readonly<Record<MetricId, MetricDef>> = {
  fundHouseCap: {
    id: 'fundHouseCap', label: 'Fund house cap', unit: 'pct',
    basis: 'the most one fund house may hold of the mutual fund book (config/thresholds.json)',
    read: () => present(FUND_HOUSE_CAP_PCT, 'pct', method('config/fund-house-cap.ts')),
  },
  largestFundHouse: {
    id: 'largestFundHouse', label: 'Largest fund house', unit: 'pct',
    basis: 'the largest fund house\'s share of the mutual fund book',
    read: ({ scope }) => scope?.amc.houses[0]?.pct ?? missing(STATUS.NOT_APPLICABLE, scope ? 'the scope holds no mutual fund' : NO_SCOPE),
  },
  portfolioCost: {
    id: 'portfolioCost', label: 'Portfolio cost', unit: 'bp',
    basis: 'each fund\'s expense ratio at the plan it is held in, weighted by market value over the holdings that have a ratio',
    read: ({ review, cost }) => {
      const c = bookCost(review.holdings, cost.choice, cost.table);
      return c.covCmv > 0 ? present(c.wtdSum * 1e4, 'bp', method('engine/cost.ts portfolioCost')) : missing(STATUS.NOT_AVAILABLE, 'no holding has an expense ratio');
    },
  },
  stockPositions: {
    id: 'stockPositions', label: 'Stock positions', unit: 'count',
    basis: 'the company lines of the equity looked through, counted holding by holding',
    read: ({ scope }) => scope?.equity.positions.total ?? missing(STATUS.NOT_AVAILABLE, NO_SCOPE),
  },
  distinctCompanies: {
    id: 'distinctCompanies', label: 'Different companies', unit: 'count',
    basis: 'the different companies among those stock positions',
    read: ({ scope }) => scope?.equity.positions.unique ?? missing(STATUS.NOT_AVAILABLE, NO_SCOPE),
  },
  fundPairs: {
    id: 'fundPairs', label: 'Fund pairs compared', unit: 'count',
    basis: 'the pairs of the funds with a company list, hybrid funds and PMS and AIF strategies left out',
    read: ({ scope }) => {
      const x = scope?.overlap;
      if (!x || x.unavailable !== null) return missing(STATUS.NOT_AVAILABLE, 'the scope has no fund overlap');
      return present(selectOverlap(x, { selected: comparedFunds(x), thresholdPct: 0 }).pairs.filter((p) => p.pct.kind === 'value').length, 'count', method('engine/overlap.ts comparedFunds'));
    },
  },
  debtDuration: {
    id: 'debtDuration', label: 'Modified duration', unit: 'years',
    basis: 'weighted by debt exposure over the debt funds and the debt part of hybrid funds',
    read: ({ scope }) => scope?.debt.modifiedDuration.value ?? missing(STATUS.NOT_AVAILABLE, NO_SCOPE),
  },
  debtYield: {
    id: 'debtYield', label: 'Yield to maturity', unit: 'pct',
    basis: 'weighted by debt exposure over the debt funds and the debt part of hybrid funds',
    read: ({ scope }) => scope?.debt.ytm.value ?? missing(STATUS.NOT_AVAILABLE, NO_SCOPE),
  },
  equityShare: {
    id: 'equityShare', label: 'Equity', unit: 'pct',
    basis: 'the market value of the Equity asset class over the book\'s; the equity inside hybrid funds is not in it (the IPS rows add it and say so)',
    read: ({ review }) => review.assets.assets.find((a) => a.asset === 'Equity')?.line.pct ?? missing(STATUS.NOT_APPLICABLE, 'the book holds no equity'),
  },
};

/** Every metric of a review, each read once. */
export function metricsOf(inp: MetricInputs): Record<MetricId, Value<number>> {
  return Object.fromEntries(Object.values(METRICS).map((m) => [m.id, m.read(inp)])) as Record<MetricId, Value<number>>;
}
