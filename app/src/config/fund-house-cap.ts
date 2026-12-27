// CR-0036 (item 1 of the owner's brief of 26 Dec 2026): the cap for one fund house, percent of the mutual-fund book. ONE value,
// the `amc_cap_pct` row of observations/thresholds.json; the fund-house tab and slide, the IPS table's Single AMC exposure
// row, the observations, the CIO pages and the AI Analyst all read it here. The current page holds the same value once
// (07_engine.js FUND_HOUSE_CAP_PCT); tests/parity/figure-rules.parity.test.ts compares the two.

import { roundTo } from '../insights/language/format.ts';
import table from '../observations/thresholds.json' with { type: 'json' };

const row = (table as { rows: Array<{ key: string; value: number }> }).rows.find((r) => r.key === 'amc_cap_pct');
if (!row || !(row.value > 0 && row.value <= 100)) throw new Error('observations/thresholds.json gives no fund-house cap (amc_cap_pct)');
export const FUND_HOUSE_CAP_PCT: number = row.value;

/** Above the cap by the rule every share is judged by (insights/exposure.ts aboveIpsMax, CR-0033): the share at four decimals of a
 * percentage point; on the cap is inside, only above it is a breach. */
export const aboveFundHouseCap = (pct: number, cap: number = FUND_HOUSE_CAP_PCT): boolean => roundTo(pct, 4) > cap;

/** The IPS table's band for the row, from the cap. */
export const fundHouseBand = (): string => `0-${FUND_HOUSE_CAP_PCT}%`;
/** What data/owner/model-portfolios.json writes for the row, so that the file holds no second value. */
export const FUND_HOUSE_CAP_TOKEN = 'fund-house cap';

/** A house's share beside the cap: two decimals, and four when it is above the cap and two would print it as the cap. */
export const houseShareText = (pct: number, cap: number = FUND_HOUSE_CAP_PCT): string =>
  `${pct.toFixed(aboveFundHouseCap(pct, cap) && Number(pct.toFixed(2)) <= cap ? 4 : 2)}%`;
