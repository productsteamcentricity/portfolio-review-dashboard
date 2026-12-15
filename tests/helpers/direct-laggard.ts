// A Regular and Direct pair of a large-cap scheme of the committed reference data, chosen BY PROPERTY so the tests that
// need it do not break when the monthly refresh moves the figures: the first Large Cap Regular scheme of EQUITY_ANALYTICS
// (sorted) with a Direct twin whose Direct plan is behind NIFTY 100 - TRI on 1Y only and whose Regular plan is behind on
// 1Y and on at least one more of 3Y and 5Y. "Behind" as PERF-06 prints it: the gap of the two-decimal figures is 0.10 pp
// or more (app/src/observations/rules/perf-06.ts). Worked from the data files here, not from the engine. October 2026 gave
// Aditya Birla SL Large Cap Fund (TF.MF_NAME); in November 2026 its Direct plan is no longer behind.

import { readFileSync } from 'node:fs';
import { directTwin } from '../../app/src/engine/match/rekey.ts';

type Perf = Record<string, { r?: Record<string, number | null> }>;
const read = <T>(f: string): T => JSON.parse(readFileSync(new URL(`../../data/refdata/${f}.json`, import.meta.url), 'utf8')) as T;

export type Laggard = { regular: string; direct: string; bench: string; r: Record<string, number | null>; d: Record<string, number | null>; b: Record<string, number | null> };

const hundredths = (x: number): number => Math.round(Number(x.toFixed(2)) * 100);
const behind = (f: number | null | undefined, b: number | null | undefined): boolean =>
  typeof f === 'number' && typeof b === 'number' && hundredths(b) - hundredths(f) >= 10;

export function directLaggard(): Laggard {
  const eq = read<Record<string, { pcls?: string }>>('EQUITY_ANALYTICS');
  const reg = read<Perf>('MF_PERF');
  const dir = read<Perf>('MF_PERF_DIRECT');
  const bench = Object.values(read<Record<string, { name: string; r: Record<string, number | null> }>>('BENCH_RET')).find((x) => x.name === 'NIFTY 100 - TRI');
  if (!bench) throw new Error('directLaggard: no NIFTY 100 - TRI in BENCH_RET');
  const b = bench.r;
  const lags = (r: Record<string, number | null>): string[] => ['1Y', '3Y', '5Y'].filter((t) => behind(r[t], b[t]));
  for (const k of Object.keys(eq).sort()) {
    if (eq[k]!.pcls !== undefined || !/Large Cap Fund-Reg\(G\)/.test(k) || !reg[k]?.r) continue;
    const d = directTwin(k, Object.keys(dir));
    if (!d || !dir[d]?.r) continue;
    const rl = lags(reg[k]!.r!), dl = lags(dir[d]!.r!);
    if (dl.join() === '1Y' && rl.includes('1Y') && rl.length >= 2) return { regular: k, direct: d, bench: bench.name, r: reg[k]!.r!, d: dir[d]!.r!, b };
  }
  throw new Error('directLaggard: no large-cap scheme in the reference data has the property (Direct behind on 1Y only, Regular on 1Y and more)');
}

/** PERF-06's evidence line for a fund behind its benchmark on a tenor, from the figures: "<fund> 1Y: a% against B b%, g pp behind". */
export function behindLine(name: string, tenor: string, f: number, bName: string, b: number): string {
  return `${name} ${tenor}: ${f.toFixed(2)}% against ${bName} ${b.toFixed(2)}%, ${((hundredths(b) - hundredths(f)) / 100).toFixed(2)} pp behind`;
}
