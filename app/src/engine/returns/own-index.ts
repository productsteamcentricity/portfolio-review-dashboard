// The index a scheme follows, from its name (CIO-D6, W-208 and W-217; moved here by CR-0036, item 4: one benchmark map). An index
// fund or ETF is read against its OWN index wherever a return is set against a benchmark: the performance tables' gaps, Portfolio
// Quants, the SWOT, the rebalancing rationale, the CIO pages. Its index is named by the scheme's name against the index returns
// table (BENCH_RET), and only a total return series counts. Where the series is not on file there is no figure and no sentence;
// never the category's benchmark in its place. The live page carries the same rule (07_engine.js ownIndexOf). Pure: no globals.

import { isFundOfFundsName, isPassiveName } from '../lookthrough/index-proxy.ts';

/** A line of the index returns table: its key, its name, and whether it is a total return series. */
export type IndexName = { key: string; name: string; totalReturn: boolean };
type Book = Readonly<Record<string, { name?: string } | undefined>>;

/** Words of a name, lower case, letters and digits apart ("Midcap150" -> "midcap 150"), "&" as "and". */
export function nameWords(s: string): string[] {
  return s.toLowerCase().replace(/&/g, ' and ').replace(/([a-z])(\d)/g, '$1 $2').replace(/(\d)([a-z])/g, '$1 $2').split(/[^a-z0-9]+/).filter((w) => w !== '');
}
const INDEX_WORDS_DROPPED = new Set(['tri', 'index']);
const indexWords = (name: string): string[] => nameWords(name).filter((w) => !INDEX_WORDS_DROPPED.has(w));
const containsRun = (hay: readonly string[], run: readonly string[]): boolean => {
  if (run.length === 0 || run.length > hay.length) return false;
  for (let i = 0; i + run.length <= hay.length; i++) if (run.every((w, j) => hay[i + j] === w)) return true;
  return false;
};

/** W-217 (V-198 finding 7): the factor and strategy words of the table, derived from its own index names, never a list
 * of ours: each word (not a number) an index name adds to a broader index name of the same table ("Nifty200 Value 30" adds
 * "value" to "NIFTY 200"; "Nifty100 Low Volatility 30" adds "low" and "volatility"; "Nifty Financial Services Ex-Bank" adds
 * "ex" and "bank"). */
const FACTOR_CACHE = new WeakMap<readonly IndexName[], Set<string>>();
export function factorWordsOf(indexes: readonly IndexName[]): Set<string> {
  const hit = FACTOR_CACHE.get(indexes);
  if (hit) return hit;
  const ws = indexes.map((x) => indexWords(x.name));
  const out = new Set<string>();
  for (const a of ws) for (const b of ws) {
    if (b.length === 0 || b.length >= a.length) continue;
    const at = runAt(a, b);
    if (at < 0) continue;
    for (const w of [...a.slice(0, at), ...a.slice(at + b.length)]) if (!/^\d+$/.test(w)) out.add(w);
  }
  FACTOR_CACHE.set(indexes, out);
  return out;
}
const runAt = (hay: readonly string[], run: readonly string[]): number => {
  for (let i = 0; i + run.length <= hay.length; i++) if (run.every((w, j) => hay[i + j] === w)) return i;
  return -1;
};

/** The index a scheme follows, from its name, or why none is identified. W-217: a scheme whose name, after its index's
 * words, carries a factor or strategy word of the table that its matched index lacks ("Nifty Midcap150 Value 50" against
 * "Nifty Midcap 150") follows an index the table does not hold: a named gap, never the parent index. */
export function indexOfScheme<T extends IndexName>(name: string, indexes: readonly T[]): { index: T } | { why: 'index-not-identified' | 'index-ambiguous' | 'index-factor-not-in-table' } {
  const hay = nameWords(name);
  const hits = indexes.map((x) => ({ x, w: indexWords(x.name) })).filter((h) => containsRun(hay, h.w));
  if (hits.length === 0) return { why: 'index-not-identified' };
  const longest = Math.max(...hits.map((h) => h.w.length));
  const top = hits.filter((h) => h.w.length === longest);
  const distinct = [...new Map(top.map((h) => [h.w.join(' '), h])).values()];
  if (distinct.length > 1) return { why: 'index-ambiguous' };
  const run = distinct[0]!.w;
  const factors = factorWordsOf(indexes);
  if (hay.slice(runAt(hay, run) + run.length).some((w) => factors.has(w) && !run.includes(w))) return { why: 'index-factor-not-in-table' };
  // the same index listed twice (a total return line and a price line): the total return line
  const tri = top.find((h) => h.x.totalReturn) ?? top[0]!;
  return { index: tri.x };
}

/** An index fund or ETF: the returns table files it on its "Index" sheet, or the passive word rule on the category or the name
 * (Index, ETF, Exchange Traded, BeES); a fund of funds is none. The vendor files carry no such flag. The one rule: the owner's
 * ruling of 26 Dec 2026 (KI-569) leaves these schemes out of the averages of active funds, and none is judged against those. */
export const isIndexFund = (category: string | null, name: string, sheet?: unknown): boolean =>
  !isFundOfFundsName(category) && !isFundOfFundsName(name) && (sheet === 'Index' || isPassiveName(category) || isPassiveName(name) || /\bbees\b/i.test(name));

/** Why an index fund or ETF is set against no benchmark. */
export const OWN_INDEX_NOT_ON_FILE = 'benchmark not identified: an index fund or ETF is read against its own index, and no total return series of it is on file';

export const isTotalReturn = (name: string): boolean => /\btri\b|total return/i.test(name);

const LINES = new WeakMap<object, readonly IndexName[]>();
/** The key in BENCH_RET of the total return series of a scheme's own index, or null: not identified, or a price index only. */
export function ownIndexKey(schemeName: string, benchRet: Book): string | null {
  let lines = LINES.get(benchRet);
  if (!lines) {
    lines = Object.entries(benchRet).flatMap(([key, x]) => (typeof x?.name === 'string' ? [{ key, name: x.name, totalReturn: isTotalReturn(x.name) }] : []))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));
    LINES.set(benchRet, lines);
  }
  const id = indexOfScheme(schemeName, lines);
  return 'index' in id && id.index.totalReturn ? id.index.key : null;
}
