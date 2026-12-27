// The index a scheme follows, from its name (CIO-D6, W-208 and W-217; moved here by CR-0036, item 4: one benchmark map). An index
// fund or ETF is read against its OWN index wherever a return is set against a benchmark: the performance tables' gaps, Portfolio
// Quants, the SWOT, the rebalancing rationale, the CIO pages. Its index is named by the scheme's name against the index returns
// table (BENCH_RET), and only a total return series counts. Where the series is not on file there is no figure and no sentence;
// never the category's benchmark in its place. The live page carries the same rule (07_engine.js ownIndexOf). Pure: no globals.

import { isFundOfFundsName, isPassiveName } from '../lookthrough/index-proxy.ts';

// ---- funds of funds that hold index funds or ETFs (CR-0044) -----------------------------------------------------------
//
// The owner's ruling of 27 Dec 2026 ("Leave them out too"): such a fund of funds is treated like an index fund. No vendor file
// says what a fund of funds holds, so the scheme's own name decides:
//   1. a fund of funds (the word rule, on the name or the category) whose NAME says Passive, Index, ETF, Exchange Traded or
//      BeES, or names an index a scheme can only track (Nifty, Sensex, BSE, Nasdaq, Bharat 22, Bharat Bond, G-Sec), or gold or
//      silver (such a fund holds the metal's ETF);
//   2. a gold or silver fund without those words ("SBI Gold Fund", "Nippon India Gold Savings Fund"): it holds the gold ETF;
//   3. never one whose name says Active or Omni (it holds active funds, or a mix a manager chooses), nor, on the word gold or
//      silver alone, a mining or world fund (it holds shares).
// The category's words never make a fund of funds one of these: a label such as "ETFs, FOFs" names every kind. The live page
// carries the same rule (07_engine.js holdsTrackers).
const PASSIVE_HOLDER = /(^| )(passive|index|etfs?|exchange traded|bees)( |$)/;
const NAMES_INDEX = /(^| )(nifty|sensex|bse|nasdaq|bharat 22|bharat bond|g sec|gsec)( |$)/;
const METAL = /(^| )(gold|silver)( |$)/;
const METAL_FUND = /(^| )(gold|silver)( savings)? fund( |$)/;
const NOT_METAL = /(^| )(mining|world|global|overseas)( |$)/;
const PICKS_FUNDS = /(^| )(active|omni)( |$)/;
export function isTrackerFundOfFunds(category: string | null, name: string): boolean {
  const n = name.toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ').trim();
  if (PICKS_FUNDS.test(n)) return false;
  const metal = !NOT_METAL.test(n);
  if (isFundOfFundsName(name) || isFundOfFundsName(category)) return PASSIVE_HOLDER.test(n) || NAMES_INDEX.test(n) || (metal && METAL.test(n));
  return metal && METAL_FUND.test(n);
}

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
 * (Index, ETF, Exchange Traded, BeES); or a fund of funds that holds such funds (isTrackerFundOfFunds); any other fund of funds is
 * none. The vendor files carry no such flag. The one rule: the owner's rulings of 26 Dec 2026 (KI-569) and 27 Dec 2026 (CR-0044)
 * leave these schemes out of the averages of active funds, and none is judged against those. */
export const isIndexFund = (category: string | null, name: string, sheet?: unknown): boolean =>
  isTrackerFundOfFunds(category, name) || !isFundOfFundsName(category) && !isFundOfFundsName(name) && (sheet === 'Index' || isPassiveName(category) || isPassiveName(name) || /\bbees\b/i.test(name));

/** Why an index fund or ETF is set against no benchmark. */
export const OWN_INDEX_NOT_ON_FILE = 'benchmark not identified: an index fund or ETF is read against its own index, and no total return series of it is on file';
/** CR-0044: the words for a fund of funds that holds index funds or ETFs. */
export const HOLDS_TRACKERS = 'a fund of funds that holds index funds or ETFs';
export const HOLD_TRACKERS = 'funds of funds that hold index funds or ETFs';
/** CR-0044: `n` funds left out of a count, `fofs` of them funds of funds that hold index funds or ETFs, in one phrase. */
export const trackersNamed = (n: number, fofs: number): string =>
  `${n} ${fofs === 0 ? (n === 1 ? 'index fund or ETF' : 'index funds or ETFs') : fofs === n ? (n === 1 ? HOLDS_TRACKERS.slice(2) : HOLD_TRACKERS) : 'index funds, ETFs or funds of funds that hold them'}`;
/** CR-0044: the funds a sentence does not count: " other than ...". */
export const otherThanTrackers = (n: number, fofs: number): string =>
  (n === 0 ? '' : ` other than ${fofs === 0 ? 'index funds and ETFs' : fofs === n ? HOLD_TRACKERS : 'index funds, ETFs and funds of funds that hold them'}`);
/** Why a tracker is set against no benchmark, in the words of its kind. */
export const ownIndexNotOnFile = (category: string | null, name: string): string =>
  (isTrackerFundOfFunds(category, name) ? OWN_INDEX_NOT_ON_FILE.replace('an index fund or ETF', HOLDS_TRACKERS) : OWN_INDEX_NOT_ON_FILE);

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
