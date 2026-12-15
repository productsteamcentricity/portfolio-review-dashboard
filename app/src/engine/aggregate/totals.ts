// Totals of the review and the figures of any group of holdings (architecture §8; parity row E-21; D-039).
//
// Rules, for the total and for every allocation line alike:
//   - only included holdings count (OD-8): an excluded holding keeps its invested value for the listing but never
//     enters a total;
//   - CMV is the sum of the market values;
//   - invested is the sum over the holdings that have an invested value (KI-007: a blank is never 0); gain is the CMV
//     of those same holdings minus that invested value (OD-18, the legacy same-holdings rule, 07_engine.js:1006-1007,
//     2072); both carry coverage, the share of the CMV those holdings hold, when it is below 1 (shown with "p");
//   - when no holding has an invested value, invested, gain and absolute return are missing, never 0;
//   - absolute return is gain / invested x 100 over the same holdings, NOT APPLICABLE when invested is 0;
//   - invested coverage is the CMV of the holdings with an invested value as a percent of the CMV, NOT APPLICABLE when
//     the CMV is 0.
// Money in Crore, unrounded. Pure functions.

import type { Holding } from '../../model/holding.ts';
import type { MissingStatus } from '../../model/status.ts';
import type { Provenance, Value } from '../../model/value.ts';
import type { Totals } from '../../model/review.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { moneyTotal, presentValues, sumPresent } from './sum.ts';

export const METHOD = {
  cmv: 'engine: sum of the market values of the included holdings (OD-8)',
  invested: 'engine: sum of the invested values of the included holdings that have one (KI-007)',
  gain: 'engine: CMV minus invested over the holdings with an invested value (OD-18)',
  absReturnPct: 'engine: gain divided by invested value, times 100, over the holdings with an invested value',
  investedCoveragePct: 'engine: market value of the holdings with an invested value, as a percent of the market value',
  pct: 'engine: market value as a percent of the total market value',
} as const;

export const isIncluded = (h: Holding): boolean => h.inclusion.status === 'included';

/** The source register ids of the holdings, each once, in order. */
export function sourcesOf(members: readonly Holding[]): string[] {
  const out: string[] = [];
  for (const h of members) if (!out.includes(h.sourceId)) out.push(h.sourceId);
  return out;
}

export type GroupFigures = {
  cmv: Value<number>;
  invested: Value<number>;
  gain: Value<number>;
  absReturnPct: Value<number>;
  investedCoveragePct: Value<number>;
  /** Members without an invested value, and those of them whose invested value is invalid source data. */
  withoutInvested: number;
  invalidInvested: number;
};

/** The status of a group's missing invested value: the members' own status when they all share one. */
function sharedStatus(values: readonly Value<number>[]): MissingStatus {
  let s: MissingStatus | null = null;
  for (const v of values) {
    if (v.kind !== 'missing') continue;
    if (s === null) s = v.status;
    else if (s !== v.status) return STATUS.NOT_AVAILABLE;
  }
  return s ?? STATUS.NOT_AVAILABLE;
}

/**
 * W-160 (D188 (1)): whether the invested coverage of a line with a market value above zero falls outside 0 to 100 (a
 * negative fund among the holdings with, or without, an invested value). Decided at the paisa (1e-9 Crore), so 0 and 100
 * themselves stay, and float noise on a fully covered line (100.00000000000001) is not "outside". The partial note
 * (views/notes.ts) refuses the same shares.
 */
function coverageOutside(withInvCr: number, lineCr: number): 'below' | 'above' | null {
  const a = Math.round(withInvCr * 1e9);
  const b = Math.round(lineCr * 1e9);
  return a < 0 ? 'below' : a > b ? 'above' : null;
}

/**
 * The figures of a group of included holdings (the total, a class, a product, a liquidity category), summed in the
 * members' order. `what` names the group in the reasons of missing values ("the review", "Equity").
 */
export function groupFigures(members: readonly Holding[], what: string): GroupFigures {
  const prov = (method: string): Provenance => ({ sources: sourcesOf(members), method });
  // W-153: every money total below is decided at the paisa (moneyTotal): a total that is zero only through rounding of
  // its parts is exactly 0, so the zero rules (NOT APPLICABLE shares, coverage, return) apply to it as to a real zero.
  const cmvRaw = sumPresent(members.map((h) => h.cmv));
  const cmvSum = { ...cmvRaw, sum: moneyTotal(cmvRaw.sum, presentValues(members.map((h) => h.cmv))) };
  if (cmvSum.present === 0) {
    const none = missing(STATUS.NOT_AVAILABLE, `no included holding in ${what} has a market value`, prov(METHOD.cmv));
    return { cmv: none, invested: none, gain: none, absReturnPct: none, investedCoveragePct: none,
      withoutInvested: members.length, invalidInvested: sumPresent(members.map((h) => h.invested)).invalid };
  }
  const valued = members.filter((h) => h.cmv.kind === 'value');
  const withInv = valued.filter((h) => h.invested.kind === 'value');
  const invRaw = sumPresent(withInv.map((h) => h.invested));
  const invParts = presentValues(withInv.map((h) => h.invested));
  const inv = { ...invRaw, sum: moneyTotal(invRaw.sum, invParts) };
  const cmvWithInvParts = presentValues(withInv.map((h) => h.cmv));
  const cmvWithInv = moneyTotal(sumPresent(withInv.map((h) => h.cmv)).sum, cmvWithInvParts);
  const allInv = sumPresent(valued.map((h) => h.invested));
  const cmv = present(cmvSum.sum, 'cr', prov(METHOD.cmv));
  // W-160 (D186 (2)): a share of a market value below zero is not applicable, as at 0 (the partial note then counts
  // holdings); zero keeps its own reason.
  const outside = cmvSum.sum > 0 ? coverageOutside(cmvWithInv, cmvSum.sum) : null;
  const investedCoveragePct: Value<number> = cmvSum.sum === 0
    ? missing(STATUS.NOT_APPLICABLE, 'the market value is 0', prov(METHOD.investedCoveragePct))
    : cmvSum.sum < 0
      ? missing(STATUS.NOT_APPLICABLE, 'the market value is below zero', prov(METHOD.investedCoveragePct))
      : outside
        ? missing(STATUS.NOT_APPLICABLE, outside === 'below'
          ? 'the holdings with an invested value have a market value below zero, so their share is below 0'
          : 'the holdings with an invested value are worth more than the whole line, so their share is above 100',
        prov(METHOD.investedCoveragePct))
        : present(cmvWithInv / cmvSum.sum * 100, 'pct', prov(METHOD.investedCoveragePct));
  const counts = { withoutInvested: valued.length - withInv.length, invalidInvested: allInv.invalid };
  if (withInv.length === 0) {
    const status = sharedStatus(valued.map((h) => h.invested));
    const reason = `no included holding in ${what} has an invested value`;
    return {
      cmv,
      invested: missing(status, reason, prov(METHOD.invested)),
      gain: missing(status, `${reason}, so there is no gain (OD-18)`, prov(METHOD.gain)),
      absReturnPct: missing(status, `${reason}, so there is no absolute return`, prov(METHOD.absReturnPct)),
      investedCoveragePct,
      ...counts,
    };
  }
  // Coverage for the partial marker: the CMV share of the holdings with an invested value; by count when the market
  // values do not allow a share between 0 and 1 (a CMV of 0, or negative values).
  let coverage: number | undefined;
  if (withInv.length < valued.length) {
    const byValue = cmvWithInv / cmvSum.sum;
    coverage = cmvSum.sum > 0 && byValue >= 0 && byValue <= 1 ? byValue : withInv.length / valued.length;
  }
  const extra = coverage !== undefined && coverage < 1 ? { coverage } : undefined;
  const invested = present(inv.sum, 'cr', prov(METHOD.invested), extra);
  const g = moneyTotal(cmvWithInv - inv.sum, [...cmvWithInvParts, ...invParts.map((x) => -x)]);
  const gain = present(g, 'cr', prov(METHOD.gain), extra);
  const absReturnPct: Value<number> = inv.sum === 0
    ? missing(STATUS.NOT_APPLICABLE, 'the invested value is 0', prov(METHOD.absReturnPct))
    : present(g / inv.sum * 100, 'pct', prov(METHOD.absReturnPct), extra);
  return { cmv, invested, gain, absReturnPct, investedCoveragePct, ...counts };
}

/**
 * A line's share of the total market value, in percent, unrounded; NOT APPLICABLE when the total is 0 or below zero (a
 * share of a total below zero means nothing: W-144, the Moderator's decision D124 (3) / D128 (4) under the owner's
 * delegation of 10 Dec 2026), the total's own status when it is missing. A negative line of a total above zero keeps
 * its true share (below zero).
 */
export function pctOf(cmv: Value<number>, total: Value<number>): Value<number> {
  const prov = (p: Provenance | undefined): Provenance => ({ sources: p ? [...p.sources] : [], method: METHOD.pct });
  if (total.kind !== 'value') return missing(total.status, 'there is no total market value', prov(total.prov));
  if (total.v === 0) return missing(STATUS.NOT_APPLICABLE, 'the total market value is 0', prov(total.prov));
  if (total.v < 0) return missing(STATUS.NOT_APPLICABLE, 'the total market value is below zero', prov(total.prov));
  if (cmv.kind !== 'value') return missing(cmv.status, cmv.reason, prov(cmv.prov));
  return present(cmv.v / total.v * 100, 'pct', prov(cmv.prov));
}

/** The review's totals over the included holdings, with the counts the overview shows. */
export function computeTotals(holdings: readonly Holding[]): Totals {
  const inc = holdings.filter(isIncluded);
  const f = groupFigures(inc, 'the review');
  const clients = new Set<string>();
  const distributors = new Set<string>();
  let withoutClient = 0;
  let withoutDistributor = 0;
  for (const h of inc) {
    if (h.clientId === null) withoutClient++; else clients.add(h.clientId);
    if (h.distributorId === null) withoutDistributor++; else distributors.add(h.distributorId);
  }
  return {
    cmv: f.cmv,
    invested: f.invested,
    gain: f.gain,
    absReturnPct: f.absReturnPct,
    investedCoveragePct: f.investedCoveragePct,
    counts: {
      included: inc.length,
      excluded: holdings.length - inc.length,
      withoutInvested: f.withoutInvested,
      invalidInvested: f.invalidInvested,
      clients: clients.size,
      withoutClient,
      distributors: distributors.size,
      withoutDistributor,
    },
  };
}
