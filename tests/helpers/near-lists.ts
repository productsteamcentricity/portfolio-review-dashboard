// CR-0075: invented lists of schemes, and holdings of them, for the tests of the nearest names (tests/unit/match/near-names.test.ts and
// tests/unit/views/near-names-screen.test.ts). Two invented houses; the Direct list has one scheme only.

import { buildMatchContext, resolveHoldings, type MatchReport } from '../../app/src/engine/match/resolve-holdings.ts';
import { nearContext, nearNames, type NearName } from '../../app/src/engine/match/near-names.ts';
import type { Holding } from '../../app/src/model/holding.ts';

const block = (names: readonly string[]): Record<string, unknown> => Object.fromEntries(names.map((n) => [n, { r: {} }]));
export const LISTED = buildMatchContext({
  MF_PERF: block([
    'Sample Bluechip Fund-Reg(G)', 'Sample Midcap Fund-Reg(G)', 'Sample Large & Mid Cap Fund-Reg(G)', 'Sample Gold ETF', 'Sample Health Fund-Reg(G)', 'Sample Wealth Builder Fund-Reg(G)',
    'Sample Nifty 50 Index Fund-Reg(G)', 'Sample Nifty 100 Index Fund-Reg(G)', 'Sample Target Maturity Debt 2030 Fund-Reg(G)', 'Sample Target Maturity Debt 2032 Fund-Reg(G)',
    'Sample Capital Protection Series II Fund-Reg(G)', 'Sample Capital Protection Series III Fund-Reg(G)', 'Sample Business Cycle Fund-Reg(G)',
    'Zeta Balanced Advantage Fund-Reg(G)', 'Zeta Strategic Bond Fund-Reg(G)', 'Zeta Business Cycles Fund-Reg(G)', 'Zeta Nifty IT Index Fund-Reg(G)',
    'Zeta Silver Fund-Reg(G)', 'Zeta Solver Fund-Reg(G)', 'Zeta Salver Fund-Reg(G)', 'Zeta Slaver Fund-Reg(G)', 'Zeta Sliver Fund-Reg(G)',
    'Sample Focused Fund-Reg(G)', 'Quill Contra Fund-Reg(G)',
  ]),
  SIF_PERF: block(['Sample Hybrid Long-Short Fund-Reg(G)', 'Sample Equity Long-Short Fund-Reg(G)']),
  AIF_PERF: block(['Zeta Emerging Stars Fund', 'Zeta Emerging Leaders Fund']),
  PMS_PERF: block(['Zeta Capital - Rising Stars', 'Zeta Capital - Rising Stars II', 'Omega Captains', 'Omega Focussed Quil']),
  STOCK_RET: block(['zeta steel']), FUND_RANKS_CODES: {}, PRODUCT_CLASS_RULES: [{ class: 'BOND', keywords: ['deposit'], label: 'Fixed deposits' }],
  OWNER_FUND_ALIASES: null,
});
export const NEAR = nearContext(LISTED, { MF: ['Sample Bluechip Fund(G)-Direct Plan'], SIF: [] });

let n = 0;
export const held = (instrumentName: string, product = 'Mutual Fund', amcLabel = ''): Holding => ({ id: `ho_${++n}`, instrumentName, product, amcLabel } as unknown as Holding);
export const report = (hs: readonly Holding[]): MatchReport => resolveHoldings(hs, LISTED).report;
/** What the matcher says of one holding, and the question asked about its name (null: none). */
export function ask(name: string, product?: string, amc?: string): { taken: string | null; near: NearName | null } {
  const h = [held(name, product, amc)], r = report(h);
  return { taken: r.entries[0]!.ref?.vendorKey ?? null, near: nearNames(r, h, NEAR)[0] ?? null };
}
