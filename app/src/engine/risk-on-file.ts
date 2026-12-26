// CR-0036 (round 2): a risk record that cannot be the fund's is read as not on file, in every category: it is in no peer
// average or median, and the fund's own risk figures have no figure. The current page has the same rule (07_engine.js
// riskOnFile); tests/parity/figure-rules.parity.test.ts compares the two.
//
// The rule, from the data (30 Nov 2026 file, 1,088 records). Against its category's median, a record is left out when its
// standard deviation is more than 2.9 times it AND its alpha more than 40 points below it. The two figures pick the same 23
// records, all of ETFs, and nothing lies between them and the rest: 3.20 times and 54.15 points below are the nearest left
// out, 2.55 times and 24.93 points below the furthest kept; each cut is the middle of its gap. A unit split the NAV series
// does not adjust for gives exactly this: one fall of 80 to 90 per cent.
// The rolling return is a longer window, so a split older than the three years of the ratios leaves only it wrong: it alone is
// not on file when it is more than 18 points below its category's median (24.4 is the nearest left out, 11.1 the furthest
// kept). tests/unit/engine/risk-on-file.test.ts fails when a monthly file puts a record inside a gap.
// Pure.

import type { MfRiskTable, RiskRecord } from './mf-analysis.ts';
import { isIndexFund } from './returns/own-index.ts';

export const RISK_RULE = { sdTimes: 2.9, alphaBelow: 40, r3yBelow: 0.18 } as const;

const num = (x: unknown): number | null => (x === null || x === undefined || x === '' || Number.isNaN(Number(x)) ? null : Number(x));
const median = (xs: number[]): number | null => {
  if (!xs.length) return null;
  const s = xs.slice().sort((a, b) => a - b), h = s.length >> 1;
  return s.length % 2 ? s[h]! : (s[h - 1]! + s[h]!) / 2;
};
export const riskCategory = (r: RiskRecord): string => (r.cat ?? '').trim() || 'Other';

export type RiskMedians = Record<string, { sd: number | null; alpha: number | null; r3y: number | null }>;
export function riskMedians(table: MfRiskTable): RiskMedians {
  const by: Record<string, { sd: number[]; alpha: number[]; r3y: number[] }> = {};
  for (const k of Object.keys(table)) {
    const r = table[k] as RiskRecord, b = (by[riskCategory(r)] ??= { sd: [], alpha: [], r3y: [] });
    for (const f of ['sd', 'alpha', 'r3y'] as const) { const v = num(r[f]); if (v !== null) b[f].push(v); }
  }
  return Object.fromEntries(Object.entries(by).map(([c, b]) => [c, { sd: median(b.sd), alpha: median(b.alpha), r3y: median(b.r3y) }]));
}

const done = new WeakMap<object, MfRiskTable>();
/** The table without what is not on file: a new table, the given one unchanged. */
export function riskOnFile(table: MfRiskTable): MfRiskTable {
  const kept = done.get(table);
  if (kept) return kept;
  const med = riskMedians(table);
  const out: Record<string, RiskRecord> = {};
  for (const k of Object.keys(table)) {
    const r = table[k] as RiskRecord, m = med[riskCategory(r)]!;
    const sd = num(r.sd), al = num(r.alpha), roll = num(r.r3y);
    if (sd !== null && al !== null && m.sd !== null && m.alpha !== null && sd > RISK_RULE.sdTimes * m.sd && al < m.alpha - RISK_RULE.alphaBelow) continue;
    out[k] = roll !== null && m.r3y !== null && roll < m.r3y - RISK_RULE.r3yBelow ? { ...r, r3y: null } : r;
  }
  done.set(table, out);
  done.set(out, out);
  return out;
}

/** CR-0036 (the owner's ruling of 26 Dec 2026, KI-569): the records every category average and median is made of: on file, and of an
 * active fund. Index funds and ETFs are left out. `sheets` is the returns table (MF_PERF), whose sheet names an index fund. */
export function activePeers(table: MfRiskTable, sheets: unknown): MfRiskTable {
  const by = sheets as Readonly<Record<string, { sheet?: unknown } | undefined>> | null | undefined;
  return Object.fromEntries(Object.entries(riskOnFile(table)).filter(([k]) => !isIndexFund(null, k, by?.[k]?.sheet)));
}
