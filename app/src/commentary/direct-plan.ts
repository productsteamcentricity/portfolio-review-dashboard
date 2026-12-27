// CR-0041 (KI-566): the fund-quality findings (PERF-06, PERF-07) read a fund held in the Direct plan at that plan, beside slides that
// print every fund's Regular figure (D293). In the deck and the workbook such a line says so, after the fund's name, where the name does
// not. The rules themselves are not changed: the current page's bundle is built from them.

import type { PortfolioQuants } from '../model/returns.ts';

/** The funds read at the Direct plan whose names do not say it. */
export function directNames(q: Pick<PortfolioQuants, 'funds'>): string[] {
  return [...new Set(q.funds.filter((f) => f.plan === 'direct' && !/direct plan/i.test(f.name)).map((f) => f.name))];
}

/** "Sample Fund 1Y: 5.00% against ..." as "Sample Fund (Direct plan) 1Y: ...", in every text of the page but an analyst's own. */
export function sayDirect<T>(x: T, names: readonly string[]): T {
  if (names.length === 0) return x;
  if (typeof x === 'string') return names.reduce<string>((t, n) => ['1Y', '3Y', '5Y'].reduce((s, y) => s.split(`${n} ${y}: `).join(`${n} (Direct plan) ${y}: `), t), x) as T;
  if (Array.isArray(x)) return x.map((y: unknown) => sayDirect(y, names)) as T;
  if (x === null || typeof x !== 'object' || x instanceof Map || x instanceof Set) return x;
  return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, k === 'edit' || k === 'fingerprint' ? v : sayDirect(v as unknown, names)])) as T;
}
