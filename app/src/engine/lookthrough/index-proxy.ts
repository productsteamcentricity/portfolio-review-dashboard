// Index overlap and active share through index-fund proxies (parity row E-131; plan M5b; open question Q-30). Pure.
//
// The question. "Equity overlap with Nifty 500" (deck A, slide 5) is the sum, over companies, of the smaller of the book's
// equity weight and the index's weight. No index constituent is held in the repository, and none may be (index vendor
// values never enter it). Q-30's default: the constituents come from the Screener pack when it supplies them, else an
// INDEX FUND's holdings, which EQUITY_ANALYTICS already embeds, the proxy fund and its date named in the footnote. The
// pack's slot is NOT built here: the synthetic pack has the field empty and no real pack has been received.
//
// The proxy rule (a default awaiting the owner: Q-30 names no fund; the owner may instead give a named list):
//   1. candidates: the EQUITY_ANALYTICS records whose vendor name holds the index name as whole words (spaces inside
//      the name optional: "LargeMidcap" = "Large Mid Cap") AND the word "Index" or "ETF";
//   2. nothing after the index name but the plain fund words (index, fund, etf, plan and option words): a name that adds
//      a factor, a weighting or another size ("Nifty 50 Equal Weight", "Nifty 500 Momentum 50", "Nifty 500", for
//      "Nifty 50") is a different index, never a proxy for this one. Own reading of "contains", marked as such;
//   3. a record that names a Direct plan or a dividend / IDCW option is left out (Regular growth plan where a plan is
//      named; an ETF, which names none, stays);
//   4. of those, the one with the largest AUM in MF_PERF (the record under the same vendor name; none, or an AUM
//      not given, cannot rank); no candidate, or two with the same largest AUM = NO PROXY, "not available: no proxy
//      fund". Never the nearest index.
// The chosen fund, its AUM and the record's date are a RESULT (`IndexProxy`), printed in the footnote; the config file
// (config/index-proxies.json) holds only the index names and the rule's version.
//
// The figures. Both sides are each side's share of ITS OWN equity looked through (the look-through's basis: a company's
// exposure over the equity exposure, `weightPct` of the record being the share of the holding that is equity), NOT
// re-based to 100: a side that lists 96% of its equity has 96 to share. A fund held in the book equal to its proxy has
// active share 0. A company key missing on either side (a line that names no company, a cash line) is in no sum: it
// contributes 0 to the overlap and is counted in the coverage, never guessed. A proxy record older than the book's
// look-through date is used and its date printed (never silently). Overlap and active share are NOT rounded here; an
// overlap above 100 or below 0 (beyond float noise) is a bug and throws. Active share = 100 minus overlap.
// CR-0076 (D491): an arbitrage fund is in no overlap, so the scope's own overlap with an index is that of its equity without the
// arbitrage funds: their part, the line of cash of the equity analytics, is no part of the base (scopeWeights).

import config from '../../config/index-proxies.json' with { type: 'json' };
import type { EquityLookthrough } from '../../model/lookthrough.ts';
import type { DayNumber, MissingValue, Provenance, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { dayToIso } from '../dates.ts';
import { OBSERVATION_THRESHOLDS } from '../../observations/thresholds.ts';
import { companyIdentity, namesNoCompany, buildStockIndex, type StockIndex } from './company.ts';
import { arbitrageCashLine, blockOf, type Item } from './block.ts';
import { benchmarkOf, indexKey } from '../classify/benchmarks.ts';
import { isHedgedScheme } from './hybrid.ts';
import { readDirectEquity } from '../classify/direct-equity.ts';

type Block = Readonly<Record<string, unknown>>;

export const INDEX_PROXY_RULE_VERSION: number = config.ruleVersion;
export const INDEX_NAMES: readonly string[] = config.indexes;
/** Default awaiting the owner, said wherever a figure of this file is printed. */
export const NO_PROXY_REASON = 'not available: no proxy fund';

// ---- the proxy rule ------------------------------------------------------------------------------------------------

const words = (s: string): string => s.toLowerCase().replace(/([a-z])(\d)/g, '$1 $2').replace(/[^a-z0-9]+/g, ' ').trim();
/** The plain fund words that may follow the index name. */
// default awaiting the owner: this list of plain fund words ("BeES" is Nippon India's ETF brand word), and the plan filter below
const FUND_WORDS = new Set(['index', 'fund', 'etf', 'plan', 'option', 'reg', 'regular', 'g', 'growth', 'tri', 'idcw', 'payout', 'reinvestment', 'dividend', 'div', 'direct', 'bees']);
const FUND_OF_FUNDS = /(^| )(fofs?|fund of funds?)( |$)/;
// default awaiting the owner: the plan filter (Direct and dividend / IDCW / payout / bonus options are out)
const NOT_REGULAR_GROWTH = /\bdirect\b|\bidcw\b|\bdividend\b|\bdiv\b|\bpayout\b|\bbonus\b/i;

/** The vendor name holds `indexName` as whole words, nothing after it but fund words, and the whole word "Index" or "ETF"
 * anywhere in the name (W-58b: "Nippon India ETF Nifty 50 BeES" and "Index Fund-Nifty 50 Plan(G)" are candidates); a fund
 * of funds never is. Rule items 1 and 2; a default awaiting the owner. */
export function namesIndexOnly(vendorName: string, indexName: string): boolean {
  const w = words(vendorName);
  const n = ` ${w} `;
  if (FUND_OF_FUNDS.test(w) || !/(^| )(index|etf)( |$)/.test(w)) return false;
  const compact = words(indexName).replace(/ /g, '');
  // the index name's letters in order, a space allowed between any two, on a word boundary: "Large Mid Cap" = "LargeMidcap"
  const re = new RegExp(` ${[...compact].join(' ?')}(?= |$)`, 'g');
  for (const m of n.matchAll(re)) {
    const after = n.slice(m.index + m[0].length).trim();
    if ((after === '' ? [] : after.split(' ')).every((x) => FUND_WORDS.has(x))) return true;
  }
  return false;
}

/** Rule item 3: a Direct plan or a dividend / IDCW option is not the Regular growth plan. */
export const isRegularGrowthOrUnnamed = (vendorName: string): boolean => !NOT_REGULAR_GROWTH.test(vendorName);

export type ProxyCandidate = { key: string; aumCr: number | null };

export type ProxyChoice =
  | { kind: 'proxy'; index: string; fundKey: string; aumCr: number; candidates: number; ruleVersion: number }
  | { kind: 'none'; index: string; reason: string; candidates: number; ruleVersion: number };

/** Rule item 4: the candidate with the largest AUM; none or a tie for the largest = no proxy. */
export function chooseProxy(indexName: string, candidates: readonly ProxyCandidate[]): ProxyChoice {
  const base = { index: indexName, candidates: candidates.length, ruleVersion: INDEX_PROXY_RULE_VERSION };
  if (candidates.length === 0) return { kind: 'none', ...base, reason: `${NO_PROXY_REASON}: no index fund or ETF record of ${indexName} in the analytics` };
  // default awaiting the owner: the proxy is the candidate with the largest AUM (MF_PERF, the record's own vendor name)
  const ranked = candidates.filter((c): c is { key: string; aumCr: number } => c.aumCr !== null && Number.isFinite(c.aumCr));
  if (ranked.length === 0) return { kind: 'none', ...base, reason: `${NO_PROXY_REASON}: none of the ${candidates.length} record(s) of ${indexName} has an AUM to rank by` };
  const top = Math.max(...ranked.map((c) => c.aumCr));
  const tied = ranked.filter((c) => c.aumCr === top);
  if (tied.length > 1) return { kind: 'none', ...base, reason: `${NO_PROXY_REASON}: ${tied.length} records of ${indexName} tie for the largest AUM` };
  return { kind: 'proxy', ...base, fundKey: tied[0]!.key, aumCr: top };
}

/** The candidates for an index among an EQUITY_ANALYTICS block, with the AUM of the same vendor name in MF_PERF. */
export function candidatesFor(indexName: string, equity: Block | null, mfPerf: Block | null): ProxyCandidate[] {
  const out: ProxyCandidate[] = [];
  for (const key of Object.keys(equity ?? {})) {
    if (!namesIndexOnly(key, indexName) || !isRegularGrowthOrUnnamed(key)) continue;
    const aum = (mfPerf?.[key] as { aum?: unknown } | undefined)?.aum;
    out.push({ key, aumCr: typeof aum === 'number' && Number.isFinite(aum) ? aum : null });
  }
  return out;
}

// ---- the proxy's holdings --------------------------------------------------------------------------------------------

/** Company key to weight, percent of the record's own equity (the look-through's basis). */
export type CompanyWeights = ReadonlyMap<string, number>;

export type ProxyHoldings = {
  weights: CompanyWeights;
  /** Σ of the weights with a company key, percent of the proxy's own equity. */
  keyedPct: number;
  /** Share (0 to 1) of the record's own equity that has a company key (W-58b): what cash-like, unlisted and unmatched lines
   * leave out lowers it; they contribute 0 to the overlap. */
  keyedShare: number;
};

/** The company lines of an EQUITY_ANALYTICS record, as the look-through reads them (provider.ts `companies`): a line
 * naming no company (cash, "Others") has no key and is counted only in `keyedShare`. Weights over the record's own
 * equity: the market-cap mix is the record's equity weight, as in the provider. Lines of 0 or below are not held. */
export function proxyHoldingsOf(record: unknown, stocks: StockIndex): ProxyHoldings | null {
  const r = record as { mcap?: Record<string, unknown>; stocks?: unknown } | null;
  let equityPct = 0;
  for (const v of Object.values(r?.mcap ?? {})) if (typeof v === 'number' && Number.isFinite(v)) equityPct += v;
  if (!(equityPct > 0) || !Array.isArray(r?.stocks)) return null;
  const weights = new Map<string, number>();
  for (const s of r.stocks as unknown[]) {
    const [name, weight] = (Array.isArray(s) ? s : []) as unknown[];
    if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) continue;
    const label = String(name ?? '').trim();
    if (namesNoCompany(label)) continue;
    const w = (weight / equityPct) * 100;
    const key = companyIdentity(label, stocks).key;
    weights.set(key, (weights.get(key) ?? 0) + w);
  }
  if (weights.size === 0) return null;
  let keyedPct = 0;
  for (const w of weights.values()) keyedPct += w;
  return { weights, keyedPct, keyedShare: Math.min(1, keyedPct / 100) };
}

// ---- the proxy of one index, as a result ------------------------------------------------------------------------------

/** What the page's blocks give. `asOn` is the EQUITY_ANALYTICS block's own date (a Value: it can be missing). */
export type ProxySources = { EQUITY_ANALYTICS: Block | null; MF_PERF: Block | null; STOCK_RET: Block | null; asOn?: Value<DayNumber> };

export type IndexProxy = {
  index: string;
  choice: ProxyChoice;
  /** The chosen fund's holdings; null with no proxy, or when its record names no company. */
  holdings: ProxyHoldings | null;
  /** The record's own as-on date (the analytics block's); missing when the data records none. Never replaced by another. */
  asOn: Value<DayNumber>;
  /** One line for the footnote: the fund and the date, or why none; ends with the default's note. */
  footnote: string;
};

const noDate = (): MissingValue => missing(STATUS.NOT_AVAILABLE, 'the embedded data records no as-on date for the analytics block');

/** The proxy of one index. `none` is a result with its reason; nothing here guesses a nearest index. */
export function proxyOf(indexName: string, s: ProxySources): IndexProxy {
  const choice = chooseProxy(indexName, candidatesFor(indexName, s.EQUITY_ANALYTICS, s.MF_PERF));
  const asOn = s.asOn ?? noDate();
  if (choice.kind === 'none') return { index: indexName, choice, holdings: null, asOn, footnote: `${indexName}: ${choice.reason}` };
  const holdings = proxyHoldingsOf(s.EQUITY_ANALYTICS![choice.fundKey], buildStockIndex(s.STOCK_RET));
  const dated = asOn.kind === 'value' ? `holdings as on ${dayToIso(asOn.v)}` : 'no as-on date in the data';
  return {
    index: indexName, choice, holdings, asOn,
    footnote: `${indexName}: proxied by ${choice.fundKey} (largest AUM of ${choice.candidates} candidate(s) under rule v${choice.ruleVersion}), ${dated}`
      + (holdings === null ? '; its record names no company, so no figure' : ''),
  };
}

/** The proxy of every index of the config, in the config's order. */
export function proxiesOf(s: ProxySources, indexes: readonly string[] = INDEX_NAMES): IndexProxy[] {
  return indexes.map((i) => proxyOf(i, s));
}

// ---- the figures --------------------------------------------------------------------------------------------------------

export type IndexComparison = {
  /** Σ over company keys of min(book weight, proxy weight), percent. Not rounded. */
  overlap: Value<number>;
  /** 100 minus overlap. Not rounded. */
  activeShare: Value<number>;
  /** Companies on both sides with a positive weight. */
  commonCompanies: number;
  /** The share (0 to 1) of each side's equity looked through that could not be compared because it has no company key
   * (cash-like, unlisted and unmatched lines): a screen can print "x% of the fund's equity could not be compared". Null
   * where the figure is not available before the sides are known. */
  unkeyed: { book: number | null; proxy: number | null };
};

const EPS = 1e-9;
/** The most the source's own listing may push a proxy list over 100, percentage points. The vendor lists a little more
 * than 100% of some index funds (KI-350: the live page shows 100.14; one proxy on the October 2026 data lists 100.04).
 * A proxy list adding to over 100 by no more than this is scaled down to add to exactly 100 (scaledProxyWeights), and the
 * method says so: the owner's ruling of 7 Dec 2026, "Scale the list to 100". A proxy listing more is "not available"
 * (compareToProxy), never a throw. Default awaiting the owner: this width of 1 point. */
export const LISTING_OVER_100_PP = 1;

/** The proxy's weights as used by the figures. A list adding to over 100 (up to 100 + LISTING_OVER_100_PP, which
 * compareToProxy has already checked) is scaled down so it adds to 100: each weight w becomes w x 100 / keyedPct, not
 * rounded (the owner's ruling of 7 Dec 2026). A list adding to 100 or less is used as read, never scaled up (a default
 * awaiting the owner: its shortfall counts as active share). `scaledFrom` is the list's own total when it was scaled. */
export function scaledProxyWeights(holdings: ProxyHoldings): { weights: CompanyWeights; scaledFrom: number | null } {
  if (!(holdings.keyedPct > 100 + EPS)) return { weights: holdings.weights, scaledFrom: null };
  const weights = new Map<string, number>();
  for (const [k, w] of holdings.weights) weights.set(k, (w * 100) / holdings.keyedPct);
  return { weights, scaledFrom: holdings.keyedPct };
}

/** Σ min over the keys both sides hold, 0 to 100; throws only on a broken weight or a sum the proxy check of compareToProxy
 * has already excluded (an internal assertion, never vendor data). A sum within float noise above 100 (EPS) is 100, with
 * no cap said; a sum over 100 + EPS up to 100 + LISTING_OVER_100_PP is capped at 100 with `cappedFrom` (reached only by a
 * direct caller: compareToProxy scales a proxy list over 100 first, so its Σ min cannot exceed 100 beyond float noise). */
export function minSum(book: CompanyWeights, proxy: CompanyWeights): { sum: number; common: number; cappedFrom: number | null } {
  let sum = 0;
  let common = 0;
  for (const [k, w] of book) {
    const p = proxy.get(k);
    if (p === undefined || !(w > 0) || !(p > 0)) continue;
    sum += Math.min(w, p);
    common++;
  }
  if (!Number.isFinite(sum) || sum < -EPS || sum > 100 + LISTING_OVER_100_PP) throw new RangeError(`an index overlap of ${sum} is outside 0 to 100: a bug in the weights, not a figure`);
  if (sum > 100 + EPS) return { sum: 100, common, cappedFrom: sum };
  return { sum: Math.min(100, Math.max(0, sum)), common, cappedFrom: null };
}

const unavailable = (status: MissingValue['status'], reason: string, prov?: Provenance, unkeyed: IndexComparison['unkeyed'] = { book: null, proxy: null }): IndexComparison => {
  const m = missing(status, reason, prov);
  return { overlap: m, activeShare: m, commonCompanies: 0, unkeyed };
};

/**
 * The overlap and active share of one set of book weights against a proxy. `bookCoverage` is the book side's look-through
 * coverage (0 to 1, the share of its market value with company data) and `what` names the book side in the method ("the
 * scope", a fund, a sleeve). Coverage of the figure (W-58b) is the keyed share of each side's equity looked through: the
 * book's is `bookCoverage` times the share of its equity with a company key (its weights over 100), the proxy's is its
 * record's keyed share; the lower of the two. What has no key adds 0 to the overlap and so counts as active share, which
 * the coverage says (a default awaiting the owner: the other option is to re-base each side to what it lists). Below
 * `coverage_silent` (D-030) the figure is not available. A proxy older than `bookAsOn` is used, with its date in the method.
 */
export function compareToProxy(
  book: CompanyWeights, bookCoverage: number, proxy: IndexProxy, what: string,
  opts: { coverageSilent?: number; bookAsOn?: DayNumber } = {},
): IndexComparison {
  const silent = opts.coverageSilent ?? OBSERVATION_THRESHOLDS.values.coverage_silent;
  if (proxy.choice.kind === 'none') return unavailable(STATUS.NOT_AVAILABLE, proxy.choice.reason);
  if (proxy.holdings === null) return unavailable(STATUS.NOT_AVAILABLE, `${proxy.index}: the proxy fund ${proxy.choice.fundKey} has no company list`);
  if (book.size === 0) return unavailable(STATUS.NOT_AVAILABLE, `${what} lists no company, so there is nothing to compare with ${proxy.index}`);
  // a proxy record listing more than 100 + the listing width is vendor data we cannot use: not available, never a throw
  if (proxy.holdings.keyedPct > 100 + LISTING_OVER_100_PP) {
    return unavailable(STATUS.INVALID_SOURCE, `${proxy.index}: the proxy fund ${proxy.choice.fundKey}'s holdings add up to more than 100% (${proxy.holdings.keyedPct.toFixed(2)}% of its equity), so the record cannot be used`);
  }
  let bookListed = 0;
  for (const w of book.values()) bookListed += w;
  const bookKeyed = Math.min(1, bookListed / 100);
  const unkeyed = { book: 1 - bookKeyed, proxy: 1 - proxy.holdings.keyedShare };
  // default awaiting the owner: coverage = the lower of the two sides' keyed shares, the book's times its look-through coverage
  const coverage = Math.min(1, bookCoverage * bookKeyed, proxy.holdings.keyedShare);
  const prov: Provenance = {
    sources: ['EQUITY_ANALYTICS', 'MF_PERF'],
    method: `engine/lookthrough/index-proxy.ts: ${what} against ${proxy.index} through ${proxy.choice.fundKey}; sum over companies of the smaller of the two weights, each a share of its own equity looked through, not re-based; `
      + `a company key missing on a side adds 0 and is counted in the coverage (${coverage.toFixed(4)}; ${(unkeyed.book * 100).toFixed(2)}% of the book side's equity and ${(unkeyed.proxy * 100).toFixed(2)}% of the proxy's could not be compared); ${proxy.footnote}`
      + (proxy.asOn.kind === 'value' && opts.bookAsOn !== undefined && proxy.asOn.v < opts.bookAsOn ? `; the proxy record is older than the look-through date by ${opts.bookAsOn - proxy.asOn.v} day(s) and is used as it is` : ''),
    ...(proxy.asOn.kind === 'value' ? { vintage: dayToIso(proxy.asOn.v) } : {}),
  };
  if (coverage < silent) return unavailable(STATUS.PARTIAL, `coverage ${coverage.toFixed(4)} is below coverage_silent ${silent}: ${what} against ${proxy.index} (${(unkeyed.book * 100).toFixed(2)}% of its equity and ${(unkeyed.proxy * 100).toFixed(2)}% of the proxy's could not be compared)`, prov, unkeyed);
  // the owner's ruling of 7 Dec 2026: a proxy list adding to over 100, up to the 1-point width, is scaled down to add to 100
  const { weights: proxyWeights, scaledFrom } = scaledProxyWeights(proxy.holdings);
  const { sum, common } = minSum(book, proxyWeights);
  if (scaledFrom !== null) prov.method += `; the proxy list adds to ${scaledFrom.toFixed(4)}% (a listing over 100), so its weights are scaled down to add to 100`;
  const extra = coverage < 1 ? { coverage } : undefined;
  return {
    overlap: present(sum, 'pct', prov, extra),
    activeShare: present(100 - sum, 'pct', prov, extra),
    commonCompanies: common,
    unkeyed,
  };
}

/** What the index overlap reads of a scope's equity block; `marketCap` says whether arbitrage funds are in it as cash. */
export type ScopeEquity = Pick<EquityLookthrough, 'companies' | 'coverage'> & Partial<Pick<EquityLookthrough, 'marketCap'>>;

/** The book's weights of one scope: each company line of the equity look-through (a share of the equity exposure; CR-0076: of that
 * exposure without the arbitrage funds' shares and cash, which are in no overlap). */
export function scopeWeights(equity: Pick<ScopeEquity, 'companies' | 'marketCap'>): CompanyWeights {
  const cash = arbitrageCashLine(equity)?.pct;
  const rest = cash?.kind === 'value' ? 100 - cash.v : 100;
  const out = new Map<string, number>();
  for (const l of equity.companies.lines) {
    if (l.kind !== 'component' || l.pct.kind !== 'value' || !(l.pct.v > 0)) continue;
    out.set(l.key, (out.get(l.key) ?? 0) + (rest < 100 && rest > 0 ? (l.pct.v * 100) / rest : l.pct.v));
  }
  return out;
}

/** `indexOverlap(scopeEquity, proxy)`: the scope's equity against a proxy; coverage is the look-through's own times the keyed share of its equity (compareToProxy). */
export function indexOverlap(scopeEquity: ScopeEquity, proxy: IndexProxy, opts: { coverageSilent?: number; bookAsOn?: DayNumber } = {}): IndexComparison {
  const share = scopeEquity.coverage.share;
  if (share.kind === 'missing') return unavailable(share.status, `the look-through coverage is not known: ${share.reason}`);
  return compareToProxy(scopeWeights(scopeEquity), share.v, proxy, 'the scope\'s equity look-through', opts);
}

// ---- per fund and per category sleeve ------------------------------------------------------------------------------

export type ActiveShareRow = {
  /** 'fund': the engine's `provider|sourceKey` of the record; 'sleeve': the category label. */
  key: string;
  label: string;
  kind: 'fund' | 'sleeve';
  /** Number of funds pooled (1 for a fund). */
  funds: number;
  /** W-60: the category label as written on the fund's holdings (null when they give none or different ones); a sleeve's own label. */
  category: string | null;
  /** W-60b: every holding of the fund (of each fund of the sleeve) is an equity scheme (equityScheme below). */
  equityScheme: boolean;
  comparison: IndexComparison;
};

/** W-60b (Gate B V-57 B1), a default awaiting the owner: an EQUITY scheme for the active-share rules is a holding whose asset class is
 * Equity, that is not hedged (hybrid.ts isHedgedScheme: arbitrage by category, name or record) and whose category does not read as a
 * hybrid, fund-of-funds, international or long-short (SIF) category. Hybrid, arbitrage, debt, commodity and fund-of-funds schemes are
 * never judged: their equity weights are shares of a part of the fund (or hedged), not of its portfolio. */
const NON_EQUITY_CATEGORY = /hybrid|fund of funds|\bfofs?\b|long[ -]?short|\bsif\b|international|global|overseas/i;
export function isEquityScheme(x: Item): boolean {
  return x.h.assetClass === 'Equity' && !isHedgedScheme(x.h.categoryLabel, x.h.instrumentName, x.lt.sourceKey ?? '')
    && !NON_EQUITY_CATEGORY.test(x.h.categoryLabel ?? '');
}

function poolWeights(members: readonly Item[]): { weights: Map<string, number>; coverage: number } | null {
  let total = 0;
  const amount = new Map<string, number>();
  let covered = 0;
  let eligible = 0;
  for (const x of members) {
    if (!(x.cmv > 0)) continue;
    eligible += x.cmv;
    const s = x.lt.equity;
    if (!s || x.lt.provider === 'direct-equity' || s.companies.length === 0) continue;
    covered += x.cmv;
    total += (s.weightPct / 100) * x.cmv;
    for (const c of s.companies) if (c.pct > 0) amount.set(c.key, (amount.get(c.key) ?? 0) + (c.pct / 100) * x.cmv);
  }
  if (!(total > 0) || !(eligible > 0)) return null;
  const weights = new Map<string, number>();
  for (const [k, a] of amount) weights.set(k, (a / total) * 100);
  return { weights, coverage: covered / eligible };
}

/**
 * Active share of each fund and of each category sleeve of a scope against one proxy. `items` are the scope's included
 * holdings (engine/lookthrough itemsOf). A fund is one record whatever the number of holdings (as the overlap matrix);
 * a sleeve pools the funds that share a category label, weighted by market value, a share of the pooled equity exposure.
 * Direct shares are no fund and no part of a sleeve. A fund without a company list gives no row (never 0).
 */
export function activeShareRows(items: readonly Item[], proxy: IndexProxy, opts: { coverageSilent?: number; bookAsOn?: DayNumber } = {}): ActiveShareRow[] {
  const members = blockOf(items, 'equity').members.filter((x) => x.lt.provider !== 'direct-equity' && x.lt.sourceKey !== null && x.lt.equity !== null && x.lt.equity.companies.length > 0);
  const byFund = new Map<string, Item[]>();
  for (const x of members) {
    const k = `${x.lt.provider}|${x.lt.sourceKey}`;
    byFund.set(k, [...(byFund.get(k) ?? []), x]);
  }
  const rows: ActiveShareRow[] = [];
  for (const [key, xs] of byFund) {
    const p = poolWeights(xs);
    // default awaiting the owner: a fund's own look-through coverage is 1 (it has a company list); its unkeyed part lowers the coverage in compareToProxy
    const cats = new Set(xs.map((x) => x.h.categoryLabel ?? ''));
    const category = cats.size === 1 && !cats.has('') ? xs[0]!.h.categoryLabel : null;
    if (p) rows.push({ key, label: xs[0]!.h.instrumentName, kind: 'fund', funds: 1, category, equityScheme: xs.every(isEquityScheme), comparison: compareToProxy(p.weights, 1, proxy, `fund ${xs[0]!.h.instrumentName}`, opts) });
  }
  const bySleeve = new Map<string, Item[]>();
  for (const x of members) {
    const k = x.h.categoryLabel ?? '';
    if (k === '') continue;
    bySleeve.set(k, [...(bySleeve.get(k) ?? []), x]);
  }
  for (const [label, xs] of bySleeve) {
    // default awaiting the owner: a sleeve pools its funds by market value (the same basis as the scope's series)
    const p = poolWeights(xs);
    const funds = new Set(xs.map((x) => `${x.lt.provider}|${x.lt.sourceKey}`)).size;
    // coverage of the sleeve: the market value of its funds with a company list over that of all its equity funds
    const all = items.filter((x) => x.cmv > 0 && x.h.categoryLabel === label && x.lt.provider !== 'direct-equity' && x.lt.expected.includes('equity'));
    const allCr = all.reduce((t, x) => t + x.cmv, 0);
    const coverage = allCr > 0 ? Math.min(1, xs.filter((x) => x.cmv > 0).reduce((t, x) => t + x.cmv, 0) / allCr) : 0;
    if (p) rows.push({ key: label, label, kind: 'sleeve', funds, category: label, equityScheme: xs.every(isEquityScheme), comparison: compareToProxy(p.weights, coverage, proxy, `the ${label} sleeve`, opts) });
  }
  return rows;
}

// ---- one scope's results, for the observations' adapter ---------------------------------------------------------------

/** The results of one scope against every index. `scope` is the look-through scope's key (`ScopeBasis.key`): the adapter
 * refuses results of another scope, so a family figure never reaches a client's or an adviser's view. */
export type IndexResults = {
  scope: string;
  byIndex: ReadonlyArray<{ proxy: IndexProxy; overlap: IndexComparison; rows: ActiveShareRow[] }>;
  /** W-60c H2: every fund HELD in the scope that the active-share rules consider (not a direct share; asset class Equity or an
   * expected equity sleeve), with or without a company list, so a fund without look-through is named, never dropped. Absent on a
   * result built by hand (read as none). */
  held?: readonly HeldFund[];
};

/** W-60c: one fund held in the scope, as the active-share rules count it. `key` is the engine's `provider|sourceKey` when the
 * holding has a record (the key of its ActiveShareRow), else `name:<instrument name>`. */
export type HeldFund = { key: string; label: string; category: string | null; equityScheme: boolean; hasCompanies: boolean; why: string | null };

/** W-60c H2: the funds held in a scope (the items of one scope) that the active-share rules consider. A direct share is never one
 * (provider 'direct-equity', or classify/direct-equity.ts readDirectEquity); a holding counts when its asset class is Equity or it
 * expects an equity sleeve. Grouped by record (or by name without one); `why` says why a fund has no company list. */
export function heldFundsOf(items: readonly Item[]): HeldFund[] {
  const by = new Map<string, Item[]>();
  for (const x of items) {
    if (!(x.cmv > 0) || x.lt.provider === 'direct-equity' || readDirectEquity(x.h.product, x.h.isin ?? null).directEquity) continue;
    if (x.h.assetClass !== 'Equity' && !x.lt.expected.includes('equity')) continue;
    const key = x.lt.sourceKey !== null ? `${x.lt.provider}|${x.lt.sourceKey}` : `name:${x.h.instrumentName}`;
    by.set(key, [...(by.get(key) ?? []), x]);
  }
  return [...by].map(([key, xs]) => {
    const cats = new Set(xs.map((x) => x.h.categoryLabel ?? ''));
    const hasCompanies = xs.some((x) => x.lt.equity !== null && x.lt.equity.companies.length > 0);
    const why = hasCompanies ? null : xs[0]!.lt.sourceKey === null ? 'no look-through record for this fund' : 'its look-through record lists no company';
    return { key, label: xs[0]!.h.instrumentName, category: cats.size === 1 && !cats.has('') ? xs[0]!.h.categoryLabel : null, equityScheme: xs.every(isEquityScheme), hasCompanies, why };
  });
}

/** The scope's overlap with each proxied index, and the active share of each fund and sleeve of the scope. `equity` and
 * `items` must be of the one scope `scopeKey` (the caller's look-through result and the items it was built from). */
export function indexResultsOf(
  scopeKey: string, equity: ScopeEquity, items: readonly Item[], proxies: readonly IndexProxy[],
  opts: { coverageSilent?: number; bookAsOn?: DayNumber } = {},
): IndexResults {
  return {
    scope: scopeKey,
    byIndex: proxies.map((proxy) => ({ proxy, overlap: indexOverlap(equity, proxy, opts), rows: proxy.holdings === null ? [] : activeShareRows(items, proxy, opts) })),
    held: heldFundsOf(items),
  };
}

// ---- each fund and each sleeve against its CATEGORY's index (W-60: DIV-08 and DIV-09) ----------------------------------
//
// The category's index is the index of the category's DOCUMENTED benchmark (engine/classify/benchmarks.ts, the E-92 table copied
// from the reference data), when that index is one of INDEX_NAMES: "Large Cap Fund" -> "Nifty 100 - TRI" -> Nifty 100. A category
// with no documented benchmark, with two different ones (Multi Cap: Nifty 500 and Nifty 500 Multicap 50:25:25), or whose benchmark
// is not a proxied index gives no index, with the reason; never the nearest index. A selection, no figure: each comparison is the
// one activeShareRows made against that index's proxy, as it is. Using the documented benchmark as "the category index" of the
// rule bank (DIV-08) is a default awaiting the owner.
// Passive (DIV-08 "active funds only"): a fund whose category label or own name holds the whole word "Index", "ETF" or "ETFs" or the
// words "Exchange Traded" (W-71b; a default awaiting the owner: the data carries no passive flag; the Screener pack's is_passive is
// not read here); a sleeve whose label does. The index-proxy choice (namesIndexOnly) keeps its own name rule and is not changed.

/** Default awaiting the owner: the word test for a passive fund or sleeve (see above). */
export const PASSIVE_NOTE = 'a fund is passive when its category or its name holds the word Index, ETF or ETFs, or the words Exchange Traded';
const PASSIVE_WORDS = /(^| )(index|etfs?|exchange traded)( |$)/;
export const isPassiveName = (s: string | null): boolean => s !== null && PASSIVE_WORDS.test(words(s));
/** W-71b: a name or category that says "Fund of Fund(s)" or "FoF(s)" (the proxy rule's own FUND_OF_FUNDS words). */
export const isFundOfFundsName = (s: string | null): boolean => s !== null && FUND_OF_FUNDS.test(words(s));

/** The proxied index of a category, or why there is none. */
export function categoryIndexOf(category: string | null, indexes: readonly string[] = INDEX_NAMES): { index: string } | { why: string } {
  if (category === null || category.trim() === '') return { why: 'its category is not given (or its holdings give different ones), so its category index is not known' };
  const b = benchmarkOf(category);
  if (b.benchmark === null) return { why: `no category index: ${b.reason}` };
  const hit = indexes.find((i) => indexKey(i) === b.indexKey);
  return hit === undefined ? { why: `no category index: the documented benchmark of "${category.trim()}", ${b.benchmark}, is not one of the proxied indexes` } : { index: hit };
}

/** W-60b: the reason of a fund or sleeve that is not judged because it has no equity index of its own (B1). */
export const NOT_EQUITY_WITH_INDEX = 'not an equity scheme with an index of its own';
/** W-60c H2: the reason of a fund whose category cannot be read (never dropped). */
export const CATEGORY_NOT_KNOWN = 'category not known';

export type CategoryIndexRow = {
  key: string;
  label: string;
  kind: 'fund' | 'sleeve';
  funds: number;
  category: string | null;
  passive: boolean;
  equityScheme: boolean;
  /** The category's proxied index; null with `why`. */
  index: string | null;
  /** The proxy fund and its record's date; null when the index has none. */
  proxy: { fund: string; asOn: string | null } | null;
  /** The comparison against the category's index (its figure, or the engine's reason for none); null with `why`. */
  comparison: IndexComparison | null;
  why?: string;
  /** A sleeve's funds against the same index (each fund's own comparison); `membersWhy` when not every fund of it has a row. */
  members?: ReadonlyArray<{ key: string; label: string; comparison: IndexComparison }>;
  membersWhy?: string;
};

/** Each fund and each sleeve of ONE scope's results (indexResultsOf) against its category's index. Funds and sleeves are those
 * of any index with a proxy (every proxy sees the same funds); none when no index has one. */
export function categoryIndexRows(r: IndexResults, indexes: readonly string[] = INDEX_NAMES): CategoryIndexRow[] {
  const seen = new Map<string, ActiveShareRow>();
  for (const e of r.byIndex) for (const row of e.rows) if (!seen.has(`${row.kind}|${row.key}`)) seen.set(`${row.kind}|${row.key}`, row);
  // W-60c H2: every fund HELD in the scope (r.held) is a row, with or without a company list; a hand-built result without `held`
  // gives the funds of its rows only
  const held = r.held ?? [];
  const heldIn = (category: string): HeldFund[] => held.filter((f) => f.category === category);
  const named = (fs: readonly HeldFund[]): string => fs.map((f) => `${f.label} (${f.why ?? 'the engine gives no comparison for this fund'})`).join(', ');
  const out: CategoryIndexRow[] = [];
  const withIndex = (base: Omit<CategoryIndexRow, 'index' | 'proxy' | 'comparison'>, rowKey: string, kind: 'fund' | 'sleeve'): CategoryIndexRow => {
    // W-60b B1: only an equity scheme whose category has a documented index of its own is compared (a default awaiting the owner)
    if (!base.equityScheme) return { ...base, index: null, proxy: null, comparison: null, why: `${NOT_EQUITY_WITH_INDEX} (its asset class or category is not that of an unhedged equity scheme)` };
    // W-60c H2: a fund whose category cannot be read is listed as "category not known", never dropped
    if (base.category === null || base.category.trim() === '') return { ...base, index: null, proxy: null, comparison: null, why: `${CATEGORY_NOT_KNOWN}: its holdings give no category, or different ones` };
    const ci = categoryIndexOf(base.category, indexes);
    if ('why' in ci) return { ...base, index: null, proxy: null, comparison: null, why: `${NOT_EQUITY_WITH_INDEX} (${ci.why})` };
    const e = r.byIndex.find((x) => x.proxy.index === ci.index);
    if (e === undefined) return { ...base, index: ci.index, proxy: null, comparison: null, why: `${ci.index}: no result for this index` };
    const c = e.proxy.choice;
    if (c.kind === 'none') return { ...base, index: ci.index, proxy: null, comparison: null, why: c.reason };
    const proxy = { fund: c.fundKey, asOn: e.proxy.asOn.kind === 'value' ? dayToIso(e.proxy.asOn.v) : null };
    const mine = e.rows.find((x) => x.kind === kind && x.key === rowKey);
    const noProxyList = e.proxy.holdings === null ? `${ci.index}: the proxy fund ${c.fundKey} has no company list` : null;
    if (mine === undefined) {
      if (noProxyList !== null) return { ...base, index: ci.index, proxy, comparison: null, why: noProxyList };
      if (kind === 'fund') return { ...base, index: ci.index, proxy, comparison: null, why: held.find((f) => f.key === rowKey)?.why ?? 'the engine gives no comparison for this fund' };
      // W-60c B3 (b): a sleeve none of whose funds has a figure of its own
      return { ...base, index: ci.index, proxy, comparison: null, why: `0 of the ${base.funds} funds held in the sleeve have a figure of their own: ${named(heldIn(base.label))}` };
    }
    const res: CategoryIndexRow = { ...base, index: ci.index, proxy, comparison: mine.comparison };
    if (kind === 'sleeve') {
      const members = e.rows.filter((x) => x.kind === 'fund' && x.category === base.label).map((x) => ({ key: x.key, label: x.label, comparison: x.comparison }));
      res.members = members;
      // W-60c B3 (b, c): a fund of the category held without a figure of its own (no look-through record, no company) makes the sleeve
      // not judged; the reason gives both counts and names each such fund with its reason
      const missing = heldIn(base.label).filter((f) => !members.some((m) => m.key === f.key));
      if (missing.length > 0) res.membersWhy = `${members.length} of the ${base.funds} funds held in the sleeve have a figure of their own; without one: ${named(missing)}`;
      else if (members.length !== base.funds) res.membersWhy = `${members.length} of the ${base.funds} funds held in the sleeve have a figure of their own; the others give different category labels across their holdings`;
    }
    return res;
  };
  for (const row of seen.values()) {
    const passive = row.kind === 'fund' ? isPassiveName(row.category) || isPassiveName(row.label) : isPassiveName(row.category);
    // W-60c B3 (c): a sleeve counts every fund HELD in its category in the scope, not only those with a company list
    const inCat = row.kind === 'sleeve' ? heldIn(row.label) : [];
    const funds = row.kind === 'sleeve' ? Math.max(row.funds, inCat.length) : row.funds;
    const equityScheme = row.kind === 'sleeve' ? row.equityScheme && inCat.every((f) => f.equityScheme) : row.equityScheme;
    out.push(withIndex({ key: row.key, label: row.label, kind: row.kind, funds, category: row.category, passive, equityScheme }, row.key, row.kind));
  }
  // W-60c H2: a fund held with no row (no look-through record, a record listing no company, no proxy list) is a row with its reason
  for (const f of held.filter((x) => !seen.has(`fund|${x.key}`))) {
    out.push(withIndex({ key: f.key, label: f.label, kind: 'fund', funds: 1, category: f.category, passive: isPassiveName(f.category) || isPassiveName(f.label), equityScheme: f.equityScheme }, f.key, 'fund'));
  }
  // W-60c B3 (b): a category of two or more held funds none of which has a company list is a sleeve too, named as not compared
  for (const cat of new Set(held.map((f) => f.category).filter((c): c is string => c !== null && c.trim() !== ''))) {
    const inCat = heldIn(cat);
    if (inCat.length < 2 || seen.has(`sleeve|${cat}`)) continue;
    out.push(withIndex({ key: cat, label: cat, kind: 'sleeve', funds: inCat.length, category: cat, passive: isPassiveName(cat), equityScheme: inCat.every((f) => f.equityScheme) }, cat, 'sleeve'));
  }
  return out;
}
