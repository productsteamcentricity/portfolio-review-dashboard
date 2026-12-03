// The benchmark table (E-30, E-92): which index a category or class is compared with, as data
// (tables/category-benchmarks.json, copied from data/refdata/MF_CAT_BM.json and BENCHMARKS.json unchanged).
// Lookup is by exact key only. A category with no row has no documented benchmark: it gets none, with the reason
// (never a guessed index, never a first-match substring: KI-303).

import table from './tables/category-benchmarks.json' with { type: 'json' };

export type BenchmarkRow = { category: string; benchmark: string; source: string };
export type BenchmarkReading =
  | { benchmark: string; indexKey: string; source: string }
  | { benchmark: null; reason: string };

/** Category key: lower case, "&" as "and", every other run of non-letters and non-digits dropped, a trailing "fund(s)" dropped. */
export function categoryKey(label: unknown): string {
  return String(label ?? '').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/ funds?$/, '').replace(/ /g, '');
}

/** The legacy normBench key of an index name: lower case, the word "tri" and every other non-alphanumeric dropped. */
export function indexKey(name: unknown): string {
  return String(name ?? '').toLowerCase().replace(/\btri\b/g, '').replace(/[^a-z0-9]/g, '');
}

export const BENCHMARK_ROWS: readonly BenchmarkRow[] = table.rows;

/** The documented benchmark of a category or class label. */
export function benchmarkOf(label: unknown, rows: readonly BenchmarkRow[] = BENCHMARK_ROWS): BenchmarkReading {
  const k = categoryKey(label);
  if (k === '') return { benchmark: null, reason: 'no category given' };
  const hit = rows.filter((r) => categoryKey(r.category) === k);
  const first = hit[0];
  if (first === undefined) return { benchmark: null, reason: `no benchmark is documented for "${String(label).trim()}"` };
  const others = hit.filter((r) => indexKey(r.benchmark) !== indexKey(first.benchmark)).map((r) => r.benchmark);
  return others.length === 0
    ? { benchmark: first.benchmark, indexKey: indexKey(first.benchmark), source: first.source }
    : { benchmark: null, reason: `the reference tables name different indexes for "${String(label).trim()}": ${[first.benchmark, ...others].join('; ')}` };
}
