// CIO-D6 (new, W-208 round 5): how an index fund or ETF tracks its index. An index fund is not read on alpha or against its
// category's benchmark: it is read on the index it follows. For each index fund and ETF of the scope (a passive fund by the
// passive word rule, or an exchange-traded fund by its name; never a fund of funds, never a cash fund):
//   - its index is identified from the scheme's name against the index returns table the dashboard already carries
//     (BENCH_RET, the table the performance section reads): the index whose name, word for word, appears in the scheme's
//     name, the longest such name winning (so "Nifty Midcap 150 Quality 50" is not read as "Nifty Midcap 150"). Two
//     different indexes of the same length, or none: not identified, a named gap, never a guess;
//   - an index the table holds only as a price index (no "TRI" in its name) gives no total return: a named gap;
//   - the tracking difference of each period (one year, three years) is the fund's return minus the index's total return,
//     in basis points, read only where both are on file and of the same date (the fund's returns table and the index
//     returns table): a period is never mixed with another, and a date mismatch is a named gap;
//   - it is set against the fund's own expense ratio (the plan of most of the money, as CIO-D1 reads it).
// A finding when a fund of at least d6MinFundPct of the book trails its index by more than its own expense ratio plus
// d6CostMarginBp (D255's rule for stage 1's cost-tracked funds) on MORE THAN ONE period (both of the two). Silent
// otherwise. An ETF is read on its NAV (caveat); a smart-beta index fund is read against its own factor index, not the broad
// market (caveat). The rupees a year are each fund's value x its three-year gap beyond its own expense ratio.
// W-217 (the Moderator's decision D259, awaiting the owner): one metric is not a conclusion. Each fund is also read against
// the OTHER funds of the fund returns tables that track the same index (same plan kind: Regular, Direct or ETF; the same
// periods and the same date; each beyond its own expense ratio): the peer count and the peers' median gap beyond fee. The
// finding needs attention only when it is material by the rupee test AND a fund's gap beyond its fee exceeds the peers' median
// by more than d6PeerMarginBp on both periods, with at least d6MinPeers peers on each. With fewer peers: at most "watch",
// moderate evidence, the missing peers a named gap. A fund that trails with its peers: "For information", the cost of
// tracking that index, never a fund that gives back more than its fee explains.

import type { CioTest, Stage2Caveat } from '../finding.ts';
import { evidenceClassOf } from '../finding.ts';
import type { FundFact, IndexPeerLine, IndexReturnLine, PortfolioFacts } from '../facts.ts';
import { STAGE2_DEFAULTS } from '../defaults.ts';
import { draft } from '../draft.ts';
import { absent, asOfOf, bookOf, byValueThenKey, clean, derived, fundCr, fundRow, missingFact, RUPEES_PER_CR, rupeeTest, val } from '../shared.ts';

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
const FACTOR_CACHE = new WeakMap<readonly IndexReturnLine[], Set<string>>();
export function factorWordsOf(indexes: readonly IndexReturnLine[]): Set<string> {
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
export function indexOfScheme(name: string, indexes: readonly IndexReturnLine[]): { index: IndexReturnLine } | { why: 'index-not-identified' | 'index-ambiguous' | 'index-factor-not-in-table' } {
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

const CASH = /liquid|overnight|money\s*market|arbitrage/i;
const FOF = /\bfofs?\b|fund\s+of\s+funds?\b/i;
const ETF = /\betfs?\b|\bbees\b|exchange traded/i;
/** A fund D6 reads: an index fund or an exchange-traded fund; not a fund of funds, not a cash fund. */
export const d6Reads = (f: FundFact): boolean => {
  const fund = f.product.kind === 'value' && (f.product.v === 'MF' || f.product.v === 'ETF');
  if (!fund || FOF.test(f.label) || FOF.test(f.category ?? '') || CASH.test(f.label) || CASH.test(f.category ?? '')) return false;
  // W-217: gold, silver and debt index funds are not equity index funds: they are not read on the equity quality page
  if (f.assetClass !== null && f.assetClass !== 'Equity') return false;
  return f.passive === true || (f.product.kind === 'value' && f.product.v === 'ETF') || ETF.test(f.label);
};
export const isEtf = (f: FundFact): boolean => (f.product.kind === 'value' && f.product.v === 'ETF') || ETF.test(f.label);
const SMART_BETA = /\b(momentum|quality|value|alpha|low|volatility|equal|weight|dividend|enhanced|growth|shariah|esg)\b/;
export const isSmartBeta = (indexName: string): boolean => SMART_BETA.test(nameWords(indexName).join(' '));

/** The fund's own expense ratio, basis points: the plan of most of the money (CIO-D1's reading); null when not on file. */
export function ownTerBp(f: FundFact, facts: PortfolioFacts): number | null {
  const hs = facts.holdings.filter((h) => h.fundKey === f.key && val(h.valueCr) !== null);
  const planCr = (p: 'regular' | 'direct'): number => hs.filter((h) => h.plan.kind === 'value' && h.plan.v === p).reduce((t, h) => t + val(h.valueCr)!, 0);
  const t = planCr('direct') > planCr('regular') ? f.ter.direct : f.ter.regular;
  return t.kind === 'value' ? t.v : null;
}

export type D6Tenor = '1Y' | '3Y';
export type D6Gap = 'index-not-identified' | 'index-ambiguous' | 'index-factor-not-in-table' | 'index-return-not-on-file' | 'index-price-only' | 'fund-return-not-on-file' | 'dates-differ' | 'no-expense-ratio';
/** W-217: where a fund stands against the other funds of its index: beyond them, with them, or too few of them to say.
 * W-222 (V-201 finding A): beyond them on one period only is its own state: neither beyond them (that needs both periods)
 * nor with them (it is not, on that period). */
export type D6PeerStatus = 'beyond-peers' | 'with-peers' | 'beyond-one-period' | 'too-few-peers';
export type D6PlanKind = 'regular' | 'direct' | 'etf';
export type D6Row = {
  fund: string; valueCr: number; etf: boolean; index: string | null; smartBeta: boolean; terBp: number | null;
  /** W-217: the plan kind the fund is read on (the plan of most of the money; an ETF its own kind). */
  plan: D6PlanKind;
  /** W-217: the fund's gap beyond its own fee (positive: behind by more than the fee), basis points, by period; null not read. */
  beyondFeeBp: Record<D6Tenor, number | null>;
  /** W-217: the other funds of the same index, plan kind and date with the period read: their count and median gap beyond fee. */
  peers: Record<D6Tenor, { n: number; medianBp: number | null }>;
  peerStatus: D6PeerStatus;
  /** Tracking difference (fund minus index), basis points, by period; a period not read carries its reason. */
  td: Record<D6Tenor, { bp: number } | { why: D6Gap }>;
  /** Periods on which the fund trails by more than its own ratio plus the margin. */
  trails: D6Tenor[];
  fundAsOf: string | null; indexAsOf: string | null;
};
export type D6Figures = {
  rows: D6Row[]; findingFunds: string[]; trailingCr: number; rupeesPerYear: number; marginBp: number; minFundPct: number;
  /** W-217: the peer margin and the fewest peers a reading needs; the funds beyond their peers and their rupees a year. */
  peerMarginBp: number; minPeers: number; beyondPeers: string[]; beyondRupeesPerYear: number;
  readCr: number; scopeCr: number; caveats: Stage2Caveat[];
  /** W-222: the funds not read are named in this finding (the first of the test's findings), never in two. */
  notReadHere: boolean;
};

const median = (xs: readonly number[]): number | null => {
  if (xs.length === 0) return null;
  const v = [...xs].sort((x, y) => x - y);
  const m = Math.floor(v.length / 2);
  return clean(v.length % 2 === 1 ? v[m]! : (v[m - 1]! + v[m]!) / 2);
};
/** W-217: a peer line's plan kind: the Direct table's lines are Direct plans; on the Regular table an ETF is its own kind. */
const peerPlan = (l: IndexPeerLine): D6PlanKind => (l.table === 'direct' ? 'direct' : ETF.test(l.name) ? 'etf' : 'regular');
/** The plan kind a fund is read on: an ETF is its own; else the plan of most of the money (as its own ratio is read). */
function planKind(f: FundFact, facts: PortfolioFacts): D6PlanKind {
  if (isEtf(f)) return 'etf';
  const hs = facts.holdings.filter((h) => h.fundKey === f.key && val(h.valueCr) !== null);
  const planCr = (p: 'regular' | 'direct'): number => hs.filter((h) => h.plan.kind === 'value' && h.plan.v === p).reduce((t, h) => t + val(h.valueCr)!, 0);
  return planCr('direct') > planCr('regular') ? 'direct' : 'regular';
}

/** Every index fund and ETF of the facts with its reading (the evidence table reads the same rows). */
export function d6Rows(facts: PortfolioFacts): D6Row[] | null {
  const ix = facts.stage2?.indexReturns;
  if (!ix || ix.kind === 'missing') return null;
  const d = STAGE2_DEFAULTS;
  // W-217: each peer line's index, once (the same identification as a held fund's)
  const peerLines = (ix.v.peers ?? []).map((l) => { const id = indexOfScheme(l.name, ix.v.indexes); return { l, plan: peerPlan(l), index: 'index' in id ? id.index.key : null }; }).filter((x) => x.index !== null);
  return facts.funds.filter(d6Reads).sort(byValueThenKey).map((f): D6Row => {
    const id = indexOfScheme(f.label, ix.v.indexes);
    const index = 'index' in id ? id.index : null;
    const terBp = ownTerBp(f, facts);
    const fundAsOf = f.perf.kind === 'value' ? asOfOf(f.perf, facts.asOf) : null;
    const plan = planKind(f, facts);
    const own = new Set(f.perf.kind === 'value' ? [f.perf.v.key, f.perf.v.scheme ?? f.perf.v.key] : []);
    const td = {} as D6Row['td'];
    const beyondFeeBp = {} as D6Row['beyondFeeBp'];
    const peers = {} as D6Row['peers'];
    for (const [t, rk, ik] of [['1Y', 'r1y', 'r1y'], ['3Y', 'r3y', 'r3y']] as const) {
      const fr = f.perf.kind === 'value' ? f.perf.v[rk] : undefined;
      peers[t] = { n: 0, medianBp: null }; beyondFeeBp[t] = null;
      if (!index) { td[t] = { why: (id as { why: D6Gap }).why }; continue; }
      if (!index.totalReturn) { td[t] = { why: 'index-price-only' }; continue; }
      const ir = index[ik];
      if (typeof fr !== 'number') { td[t] = { why: 'fund-return-not-on-file' }; continue; }
      if (ir === null) { td[t] = { why: 'index-return-not-on-file' }; continue; }
      if (fundAsOf !== ix.v.asOf) { td[t] = { why: 'dates-differ' }; continue; }
      td[t] = { bp: clean((fr - ir) * 100) };
      if (terBp !== null) beyondFeeBp[t] = clean(-(fr - ir) * 100 - terBp);
      // the peers: the other funds of the same index and plan kind, at the index table's date, with the period and a ratio
      const gaps = peerLines.filter((p) => p.index === index.key && p.plan === plan && !own.has(p.l.key) && p.l.asOf === ix.v.asOf && typeof p.l[rk] === 'number' && p.l.terBp !== null)
        .map((p) => clean(-((p.l[rk] as number) - ir) * 100 - p.l.terBp!));
      peers[t] = { n: gaps.length, medianBp: median(gaps) };
    }
    const trails = (['1Y', '3Y'] as const).filter((t) => { const x = td[t]; return terBp !== null && 'bp' in x && -x.bp > terBp + d.d6CostMarginBp; });
    const enough = (['1Y', '3Y'] as const).every((t) => peers[t].n >= d.d6MinPeers && beyondFeeBp[t] !== null);
    const off = enough ? (['1Y', '3Y'] as const).filter((t) => beyondFeeBp[t]! - peers[t].medianBp! > d.d6PeerMarginBp).length : 0;
    // W-222: with its peers only when within the peer margin on BOTH periods
    const peerStatus: D6PeerStatus = !enough ? 'too-few-peers' : off === 2 ? 'beyond-peers' : off === 1 ? 'beyond-one-period' : 'with-peers';
    return { fund: f.key, valueCr: fundCr(f), etf: isEtf(f), index: index?.name ?? null, smartBeta: index ? isSmartBeta(index.name) : false, terBp, plan, beyondFeeBp, peers, peerStatus, td, trails, fundAsOf, indexAsOf: ix.v.asOf };
  });
}

export const CIO_D6: CioTest = {
  id: 'CIO-D6', version: 1, section: 'return', family: 'quality',
  evaluate(facts) {
    const book = bookOf(facts);
    if ('missing' in book) return { kind: 'missing', missing: [book.missing] };
    const s2 = facts.stage2;
    if (!s2) return { kind: 'missing', missing: [absent('stage2', 'the adapter gives no stage-2 facts')] };
    if (!s2.indexReturns) return { kind: 'missing', missing: [absent('stage2.indexReturns', 'the adapter gives no index returns table')] };
    if (s2.indexReturns.kind === 'missing') return { kind: 'missing', missing: [missingFact('stage2.indexReturns', s2.indexReturns)] };
    const rows = d6Rows(facts)!;
    if (rows.length === 0) return { kind: 'silent', reason: 'the scope holds no index fund or ETF' };
    const d = STAGE2_DEFAULTS;
    const big = (r: D6Row): boolean => (r.valueCr / book.cr) * 100 >= d.d6MinFundPct;
    const read = rows.filter((r) => 'bp' in r.td['1Y'] || 'bp' in r.td['3Y']);
    const trailing = rows.filter((r) => r.trails.length > 1 && big(r));
    if (trailing.length === 0) return { kind: 'silent', reason: read.length === 0 ? 'no index fund or ETF has a period read against its index' : 'no index fund or ETF of size trails its index by more than its own expense ratio plus the margin on both periods' };
    // W-222 (V-201 finding B): one finding per kind of reading, so that a finding never names, counts or blames a fund for
    // another fund's gap: the funds beyond their peers on both periods (the only ones that can need attention, material by
    // the rupee test on their own money); each fund beyond its peers on one period only (its own figures); the funds that
    // trail with their peers; the funds with too few peers. The lines' rupees and money add up to the trailing funds'.
    const notId = rows.filter((r) => r.index === null);
    const noRet = rows.filter((r) => r.index !== null && !('bp' in r.td['1Y']) && !('bp' in r.td['3Y']));
    const by = (st: D6PeerStatus): D6Row[] => trailing.filter((r) => r.peerStatus === st);
    const groups: D6Row[][] = [by('beyond-peers'), ...by('beyond-one-period').map((r) => [r]), by('with-peers'), by('too-few-peers')].filter((g) => g.length > 0);
    const STATUS_CAVEAT = { 'too-few-peers': 'peers-too-few', 'with-peers': 'peers-trail-alike', 'beyond-one-period': 'peers-beyond-one-period' } as const;
    const gap3 = (r: D6Row): number => { const x = r.td['3Y']; return 'bp' in x ? Math.max(0, -x.bp - (r.terBp ?? 0)) : 0; };
    const rupeesOf = (xs: D6Row[]): number => clean(xs.reduce((t, r) => t + (r.valueCr * RUPEES_PER_CR * gap3(r)) / 1e4, 0));
    const readCr = clean(read.reduce((t, r) => t + r.valueCr, 0));
    const scopeCr = clean(rows.reduce((t, r) => t + r.valueCr, 0));
    const coverage = scopeCr > 0 ? readCr / scopeCr : 0;
    const byKey = new Map(facts.funds.map((f) => [f.key, f]));
    return { kind: 'findings', findings: groups.map((g, i) => {
      const status = g[0]!.peerStatus;
      const caveats: Stage2Caveat[] = [];
      const etf = g.filter((r) => r.etf);
      if (etf.length > 0) caveats.push({ code: 'etf-read-on-nav', subjects: etf.map((r) => r.fund), effect: 'noted' });
      const sb = g.filter((r) => r.smartBeta);
      if (sb.length > 0) caveats.push({ code: 'smart-beta-own-index', subjects: sb.map((r) => r.fund), effect: 'noted' });
      // the funds not read are named once, in the first line
      if (i === 0 && notId.length > 0) caveats.push({ code: 'index-not-identified', subjects: notId.map((r) => r.fund), effect: 'excluded' });
      if (i === 0 && noRet.length > 0) caveats.push({ code: 'index-return-not-on-file', subjects: noRet.map((r) => r.fund), effect: 'excluded' });
      if (status !== 'beyond-peers') caveats.push({ code: STATUS_CAVEAT[status], subjects: g.map((r) => r.fund), effect: 'downgraded' });
      const beyond = status === 'beyond-peers' ? g : [];
      const rupees = rupeesOf(g);
      const cr = clean(g.reduce((t, r) => t + r.valueCr, 0));
      const figures: D6Figures = { rows, findingFunds: g.map((r) => r.fund), trailingCr: cr, rupeesPerYear: rupees, marginBp: d.d6CostMarginBp, minFundPct: d.d6MinFundPct,
        peerMarginBp: d.d6PeerMarginBp, minPeers: d.d6MinPeers, beyondPeers: beyond.map((r) => r.fund), beyondRupeesPerYear: rupeesOf(beyond), readCr, scopeCr, caveats, notReadHere: i === 0 };
      const cls = evidenceClassOf({ coverage: 1, asOfs: s2.indexReturns!.kind === 'value' && s2.indexReturns!.v.asOf ? [s2.indexReturns!.v.asOf] : [], reviewAsOf: facts.asOf,
        proxies: status === 'too-few-peers' ? [`fewer than ${d.d6MinPeers} other funds of the same index on file`] : [] });
      // material by the rupee test on the money of the funds beyond their peers named in this line only; else "watch"
      const t = rupeeTest(rupees, book.cr);
      const material = status === 'beyond-peers' && t.material;
      return draft({
        subjects: g.map((r) => r.fund), valueCr: cr, bookCr: book.cr, severity: material ? t.severity : 'watch', material, cls, coverage, figures,
        evidence: [derived(facts, 'd6.trailingCr', cr, 'cr'), derived(facts, 'd6.rupeesPerYear', rupees, 'inr'),
          ...g.flatMap((r) => (['1Y', '3Y'] as const).map((p) => derived(facts, `d6.${r.fund}.td${p}`, (r.td[p] as { bp: number }).bp, 'bp'))),
          ...g.map((r) => derived(facts, `d6.${r.fund}.terBp`, r.terBp!, 'bp')),
          ...g.flatMap((r) => (['1Y', '3Y'] as const).flatMap((p) => [derived(facts, `d6.${r.fund}.peers${p}`, r.peers[p].n, 'count'),
            ...(r.peers[p].medianBp === null ? [] : [derived(facts, `d6.${r.fund}.peerMedian${p}`, r.peers[p].medianBp!, 'bp')])]))],
        rows: { funds: g.map((r) => fundRow(byKey.get(r.fund)!, book.cr)) },
      });
    }) };
  },
};
