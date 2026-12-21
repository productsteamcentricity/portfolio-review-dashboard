// Small pickers the clause sets' views share. They read a finding's rows and guards; none computes a figure.

import type { Guard, InsightFinding } from '../../finding.ts';
import { fundName, tenorWord, joinList } from '../format.ts';

/** A fund's prose name from the finding's own rows (a key the rows do not carry is printed as its short form). */
export function labelOf(f: InsightFinding, key: string): string {
  const r = f.rows.funds.find((x) => x.key === key);
  return fundName(r?.label ?? key);
}

export const guardOf = (f: InsightFinding, code: Guard['code']): Guard | undefined => f.guards.find((g) => g.code === code);

/** The names a finding's rows carry, in prose form: funds, holdings, distributors. */
export function rowNames(f: InsightFinding): string[] {
  return [
    ...f.rows.funds.flatMap((r) => [fundName(r.label), r.label, r.category ?? '']),
    ...f.rows.holdings.flatMap((h) => [fundName(h.name), h.name, h.distributor ?? '']),
    ...f.rows.companies.map((c) => c.label),
  ].filter((x) => x.trim() !== '');
}

/** Tenors as words: ['1Y', '3Y'] -> "one and three years". */
export const tenorsText = (ts: readonly string[]): string => `${joinList(ts.map(tenorWord))} year${ts.length === 1 && ts[0] === '1Y' ? '' : 's'}`;

/** Positive numbers only: a zero amount is not printed (its sentence or segment drops). */
export const positive = (x: number | null | undefined): number | null => (typeof x === 'number' && x > 0 ? x : null);

/** D237.6: what a group of funds is called: a PMS or AIF is a strategy, never a fund. */
export function vehicleNoun(f: InsightFinding, one = false): string {
  const ps = f.rows.funds.map((r) => r.product);
  const strat = ps.filter((p) => p === 'PMS' || p === 'AIF').length;
  if (one) return strat === 0 ? 'fund' : strat === ps.length ? 'strategy' : 'fund or strategy';
  return strat === 0 ? 'funds' : strat === ps.length ? 'strategies' : 'funds and strategies';
}
