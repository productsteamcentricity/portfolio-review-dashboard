// The look-through of one holding: its route, its record and its sleeves (parity rows E-38, E-39; contract I-33
// HoldingLookthrough; architecture §9; DATA_DICTIONARY §5.7). Pure: the caller passes the reference blocks and the match
// context of the page.
//
// The route is the live page's (07_engine.js computeReview, "attach matches" and the analytics pass), in its order:
//   1. a listed share held directly: its own market cap and sector from STOCK_INFO;
//   2. a commodity product (the base file calls it Commodity, or MF_PERF files the fund under Gold or Silver), or a sovereign
//      gold bond by its product or name (the owner's ruling of 3 Dec 2026: "excluded by design"): outside the equity and debt
//      look-through;
//   3. any other fund of funds, by its name or category: no look-through (M12);
//   4. SIF and the classes of PRODUCT_CLASS_RULES: no data exists; except (W-188, D215) a bond, NCD or debenture held
//      directly (a bond class of the rules) whose name, once normalised, is an instrument of the analyst's bonds file
//      (BONDS_UPLOAD, client-uploads.ts): its debt look-through is that record, the whole value in debt;
//   5. an arbitrage category or the asset class Hybrid: HYBRID_ANALYTICS, else EQUITY_ANALYTICS; Debt: DEBT_ANALYTICS;
//      any other class: EQUITY_ANALYTICS. Before it (CR-0017, ownHybridRecord): a retirement or children's fund, and a scheme
//      the base file tags Debt that MF_PERF files as a hybrid, read their hybrid record.
// A record is only ever offered to a holding of its own product class (CLAUDE.md rule 4), and an uploaded record (the
// analyst's client statement, `uploaded: true`) is tried before the embedded ones.
//
// Differences from the live page, in the parity ledger or with a known answer in tests/unit/lookthrough/:
//   - a word in a name does not make a commodity. The live page dropped every name or category with gold, silver, bullion,
//     commodity or precious metal in it, so equity funds of commodity companies ("ICICI Pru Commodities Fund", "DSP World
//     Gold Mining ... FoF") were missing from every figure without a word. Here such a fund is looked through when its
//     record exists and is listed as not covered when it does not;
//   - the fund is the one the review already resolved (Holding.instrument): its analytics record is the record of the same
//     scheme (recordOfFund: one scheme's options and plans hold one portfolio). The live
//     page matched the name a second time against each analytics block, so the look-through and the returns of a row could
//     be two funds. Without such a record the holding's own name is tried against the records no MF_PERF scheme has, and
//     only an exact or an owner-pinned name counts;
//   - a blank or unrecognised asset class is not read as Equity (OD-7): the scheme's own record decides, when exactly one
//     block has the scheme.

import type { Holding } from '../../model/holding.ts';
import type { HoldingLookthrough, LookthroughExclusionCode, LookthroughProvider, LookthroughSleeve, WeightRow } from '../../model/lookthrough.ts';
import type { DayNumber, Value } from '../../model/value.ts';
import { STATUS } from '../../model/status.ts';
import { missing, present } from '../value.ts';
import { makeUniverse, resolveInstrument, type Universe, type UniverseName } from '../match/crosswalk.ts';
import { nameKey } from '../match/normalize.ts';
import { bondKey } from './bond-name.ts';
import { ownSchemeIndex, ownSchemeRecord, type OwnSchemeIndex } from '../match/own-scheme.ts';
import { lookThroughKey, rekeyBlock } from '../match/rekey.ts';
import { companyKey, isShareHolding, type MatchContext } from '../match/resolve-holdings.ts';
import { holdingClass, nonMfRule } from '../match/product-class.ts';
import { buildStockIndex, companyIdentity, isOverseasName, joinPartlyPaid, namesNoCompany, partlyPaidOf, type StockIndex } from './company.ts';
import { bondIssuer } from './issuer-lines.ts';
import { isSovereignGold, nameForMetal } from '../classify/line-words.ts';
import { cashLineOf, hedgedPctOfRows, hybridSleeves, isArbitrageCategory, isHedgedScheme, netIntoCash, readNegativeRows, reduceMix, type NegativeCashRow } from './hybrid.ts';
import { UPLOADED_RECORD_METHOD } from './client-uploads.ts'; // W-95: the method of an uploaded record's date, by its source

export type Block = Readonly<Record<string, unknown>>;
export type LookthroughBlockName = 'EQUITY_ANALYTICS' | 'HYBRID_ANALYTICS' | 'DEBT_ANALYTICS' | 'STOCK_INFO';

/** The blocks the look-through reads; a missing block leaves its holdings without look-through. */
export type LookthroughSources = Record<LookthroughBlockName, Block | null> & {
  /** For the ISIN and the official name of a company. */
  STOCK_RET: Block | null;
  /** For the yield and the duration of debt schemes (E-33). */
  MF_PERF: Block | null;
  /** The vendor's negative rows of the hybrid schemes, by HYBRID_ANALYTICS key (data/refdata/vendor-rows/
   * HYBRID_NEGATIVE_ROWS.json; hybrid.ts). Absent or null: no scheme's rows were read, and every record is split as stored. */
  HYBRID_ROWS?: Block | null;
  /** W-188: the instruments of the analyst's bonds file (client-uploads.ts withClientUploads), by name; absent or null: none. */
  BONDS_UPLOAD?: Block | null;
  asOn: Partial<Record<LookthroughBlockName, Value<DayNumber>>>;
};

/** A fund of funds by its name or category (the live page's test, 07_engine.js). */
const FUND_OF_FUNDS = /\bfofs?\b|fund of funds?/i;
/** The live page's isCommodity on name and category (07_engine.js:1064-1069). */
const COMMODITY = /\b(gold|silver|bullion|commodit(?:y|ies)|precious\s*metals?)\b/i;
const P2P = 'P2P lending';
/** The `detail` of a gold bond's 'commodity' exclusion. */
export const GOLD_BOND_DETAIL = 'Sovereign gold bond';
/** W-29 (condition 4): the `detail` of an exclusion whose sentence must name what is missing. */
export const VALUE_MISSING_DETAIL = 'value missing';
export const NO_WEIGHTS_DETAIL = 'no weights';
/** A listed share whose market cap or sector the stock reference leaves blank: a line of its own. */
export const BLANK_MARKET_CAP = 'Market cap not given by the source';
export const BLANK_SECTOR = 'Sector not given by the source';
/** By its product or its name. No fund, scheme or stock name of the reference data reads as one. */
const isGoldBond = (h: Holding): boolean => isSovereignGold(h.product) || isSovereignGold(h.instrumentName);

const nameAndCategory = (h: Holding): string => `${h.instrumentName} ${h.categoryLabel ?? ''}`;
const isFundOfFunds = (h: Holding): boolean => FUND_OF_FUNDS.test(nameAndCategory(h));
/** The live page's test, kept for the yield and duration averages of E-33 only (parity); the look-through uses isBullion. */
export const isCommodityHolding = (h: Holding): boolean => h.assetClass === 'Commodity' || COMMODITY.test(`${nameForMetal(h.instrumentName, h.product)} ${h.categoryLabel ?? ''}`);
/** The MF_PERF sheets that hold the gold and silver ETFs and funds of funds, and nothing else. */
const BULLION_SHEETS: ReadonlySet<unknown> = new Set(['Gold', 'Silver']);
function isBullion(h: Holding, mfPerf: Block | null): boolean {
  if (h.assetClass === 'Commodity') return true;
  const key = h.instrument?.productClass === 'MF' ? h.instrument.vendorKey : undefined;
  return key !== undefined && mfPerf !== null && Object.hasOwn(mfPerf, key) && BULLION_SHEETS.has((mfPerf[key] as { sheet?: unknown } | null)?.sheet);
}

type AnalyticsBlock = 'EQUITY_ANALYTICS' | 'HYBRID_ANALYTICS' | 'DEBT_ANALYTICS';
type FundClass = 'MF' | 'PMS' | 'AIF';
const PROVIDER_OF: Readonly<Record<AnalyticsBlock, LookthroughProvider>> = {
  EQUITY_ANALYTICS: 'equity-vendor', HYBRID_ANALYTICS: 'hybrid-vendor', DEBT_ANALYTICS: 'debt-vendor',
};

type Pools = {
  /** Uploaded records by class. */
  uploaded: Partial<Record<FundClass, Universe>>;
  /** Embedded PMS and AIF records, matched by name. */
  byClass: Partial<Record<FundClass, Universe>>;
  /** MF_PERF key to the record of the same scheme. */
  joined: ReadonlyMap<string, string>;
  /** Every embedded mutual-fund record's key, by normalised name. */
  byName: ReadonlyMap<string, readonly string[]>;
  /** Embedded mutual-fund records of schemes MF_PERF does not have. */
  unlisted: Universe;
  memo: Map<string, string | null>;
  /** CR-0046 (KI-585): the page's rule for a name without a record by the rules above; read for debt funds only. */
  own: OwnSchemeIndex;
};

export type LookthroughContext = {
  sources: LookthroughSources;
  match: MatchContext;
  stocks: StockIndex;
  pools: Readonly<Record<AnalyticsBlock, Pools>>;
  /** W-188: the bonds file's instrument keys by normalised name; empty without the file. */
  bonds: ReadonlyMap<string, readonly string[]>;
};

const isUploaded = (e: unknown): boolean => (e as { uploaded?: unknown } | null)?.uploaded === true;

function poolsOf(name: AnalyticsBlock, block: Block | null, match: MatchContext): Pools {
  const b = block ?? {};
  const part = (uploaded: boolean): Block => Object.fromEntries(Object.entries(b).filter(([, e]) => isUploaded(e) === uploaded));
  const up = part(true);
  const embedded = part(false);
  const uni = (src: Block, cls: FundClass): Universe => makeUniverse(name as UniverseName, src, cls, cls === 'PMS' ? 'pms' : 'instrument', 'MF');
  const uploaded: Pools['uploaded'] = {};
  const byClass: Pools['byClass'] = {};
  for (const cls of ['MF', 'PMS', 'AIF'] as const) {
    const u = uni(up, cls);
    if (u.keys.length > 0) uploaded[cls] = u;
    const e = uni(embedded, cls);
    if (cls !== 'MF' && e.keys.length > 0) byClass[cls] = e;
  }
  const mf = uni(embedded, 'MF');
  const joined = new Map<string, string>();
  const perf = match.universes.MF;
  if (perf) for (const [k, r] of rekeyBlock(mf.keys, perf.keys, match.options.ownerAliases).byUniverseKey) joined.set(k, r.blockKey);
  const taken = new Set(joined.values());
  const rest: Block = Object.fromEntries(mf.keys.filter((k) => !taken.has(k)).map((k) => [k, embedded[k]]));
  const byName = new Map<string, string[]>();
  for (const k of mf.keys) {
    const n = nameKey(k);
    const list = byName.get(n);
    if (list) list.push(k); else byName.set(n, [k]);
  }
  return { uploaded, byClass, joined, byName, unlisted: uni(rest, 'MF'), memo: new Map(),
    own: ownSchemeIndex(mf.keys, perf?.keys ?? [], (k) => recordOfFund(k, { joined, byName })) };
}

/** Built once for a set of blocks and a match context. */
export function buildLookthroughContext(sources: LookthroughSources, match: MatchContext): LookthroughContext {
  return {
    sources, match, stocks: buildStockIndex(sources.STOCK_RET),
    pools: {
      EQUITY_ANALYTICS: poolsOf('EQUITY_ANALYTICS', sources.EQUITY_ANALYTICS, match),
      HYBRID_ANALYTICS: poolsOf('HYBRID_ANALYTICS', sources.HYBRID_ANALYTICS, match),
      DEBT_ANALYTICS: poolsOf('DEBT_ANALYTICS', sources.DEBT_ANALYTICS, match),
    },
    bonds: bondsByName(sources.BONDS_UPLOAD ?? null),
  };
}

/** W-188: the bonds file's keys by their one name (bondKey; a name that normalises to nothing is left out). */
function bondsByName(block: Block | null): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const k of Object.keys(block ?? {})) {
    const n = bondKey(k);
    if (n === '') continue;
    const list = out.get(n);
    if (list) list.push(k); else out.set(n, [k]);
  }
  return out;
}

/** W-188 (D215): the bonds file's record of a directly held bond: the one instrument whose name (bondKey) is the holding's;
 * none, or two of one name (withClientUploads keeps neither, so this is a guard), gives null. */
export function bondRecordOf(h: Holding, ctx: Pick<LookthroughContext, 'bonds'>): string | null {
  const n = bondKey(h.instrumentName);
  const list = n === '' ? undefined : ctx.bonds.get(n);
  return list !== undefined && list.length === 1 ? list[0]! : null;
}

/** One record of the analytics blocks; `bonds` (W-188): read from BONDS_UPLOAD, a debt record of the bonds file. */
export type Found = { block: AnalyticsBlock; key: string; uploaded: boolean; bonds?: true };

/**
 * The record of a resolved fund: its own (rekeyBlock), else its scheme's other option (lookThroughKey), else its other
 * plan's when exactly one record has the scheme's normalised name ("...-Direct Plan" for a Regular holding): the options
 * and plans of a scheme are different prices of one portfolio.
 */
export function recordOfFund(fundKey: string, p: Pick<Pools, 'joined' | 'byName'>): string | null {
  const own = p.joined.get(fundKey);
  if (own !== undefined) return own;
  const name = nameKey(fundKey);
  const same = name === '' ? [] : p.byName.get(name) ?? [];
  return lookThroughKey(fundKey, same) ?? (same.length === 1 ? same[0]! : null);
}

/** The holding's record in one block, of its own class; null when there is none. */
function recordIn(block: AnalyticsBlock, h: Holding, cls: FundClass, ctx: LookthroughContext): Found | null {
  const p = ctx.pools[block];
  const q = { name: h.instrumentName, amc: h.amcLabel ?? '', ...(h.isin === undefined ? {} : { isin: h.isin }) };
  const up = p.uploaded[cls];
  if (up) {
    const k = resolveInstrument(q, up, ctx.match.crosswalk, ctx.match.options).vendorKey;
    if (k !== undefined) return { block, key: k, uploaded: true };
  }
  if (cls !== 'MF') {
    const u = p.byClass[cls];
    const k = u ? resolveInstrument(q, u, ctx.match.crosswalk, ctx.match.options).vendorKey : undefined;
    return k === undefined ? null : { block, key: k, uploaded: false };
  }
  const fund = h.instrument?.vendorKey;
  if (fund !== undefined) {
    let k = p.memo.get(fund);
    if (k === undefined) p.memo.set(fund, (k = recordOfFund(fund, p)));
    if (k !== null) return { block, key: k, uploaded: false };
  }
  const r = resolveInstrument(q, p.unlisted, ctx.match.crosswalk, ctx.match.options);
  return r.vendorKey !== undefined && (r.resolution.confidence === 'exact' || r.resolution.confidence === 'pinned')
    ? { block, key: r.vendorKey, uploaded: false } : null;
}

/** CR-0046 (KI-585): a debt fund whose name has no record by recordIn reads the one the current page reads (own-scheme.ts), so the
 * two dashboards look through the same debt. Its own record, an uploaded one and every other class stay recordIn's. */
function debtRecordOf(h: Holding, cls: FundClass, ctx: LookthroughContext): Found | null {
  const found = recordIn('DEBT_ANALYTICS', h, cls, ctx);
  if (found !== null || cls !== 'MF') return found;
  const key = ownSchemeRecord(h.instrumentName, h.amcLabel ?? '', ctx.pools.DEBT_ANALYTICS.own);
  return key === null ? null : { block: 'DEBT_ANALYTICS', key, uploaded: false };
}

type Weights = Readonly<Record<string, unknown>>;
const oneSpace = (s: string): string => s.replace(/\s+/g, ' ').trim();
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
/** A label-to-weight object as rows; a weight that is not a number is left out (it stays not itemised). */
function rows(w: unknown): WeightRow[] {
  const out: WeightRow[] = [];
  for (const [label, v] of Object.entries((w ?? {}) as Weights)) {
    const pct = num(v);
    if (pct !== null) out.push({ label: oneSpace(label), pct });
  }
  return out;
}
const sumPct = (r: readonly WeightRow[]): number => r.reduce((s, x) => s + x.pct, 0);

type EquitySleeve = NonNullable<HoldingLookthrough['equity']>;
type DebtSleeve = NonNullable<HoldingLookthrough['debt']>;

function companies(list: unknown, stocks: StockIndex): EquitySleeve['companies'] {
  const out: EquitySleeve['companies'] = [];
  const partly: EquitySleeve['companies'] = [];
  if (!Array.isArray(list)) return out;
  for (const s of list as unknown[]) {
    const [name, weight, mcap] = (Array.isArray(s) ? s : []) as unknown[];
    const label = String(name ?? '').trim();
    const pct = num(weight);
    if (pct === null || namesNoCompany(label)) continue;
    const id = companyIdentity(label, stocks);
    const isPartly = partlyPaidOf(label) !== null; // its own market cap is the line's, not the company's
    out.push({ key: id.key, label: id.label, pct, marketCap: !isPartly && typeof mcap === 'string' && mcap !== '' ? mcap : null });
    if (isPartly) partly.push(out.at(-1)!);
  }
  return joinPartlyPaid(out, partly); // CR-0040 (item 6): one stock
}

/** An equity record: its market-cap mix adds up to the share of the value that is equity exposure (100). */
function equityRecord(e: Weights, stocks: StockIndex): EquitySleeve | null {
  const marketCap = rows(e.mcap);
  const weightPct = sumPct(marketCap);
  if (!(weightPct > 0)) return null;
  const share = (r: WeightRow[]): WeightRow[] => r.map((x) => ({ label: x.label, pct: (x.pct / weightPct) * 100 }));
  return { weightPct, marketCap: share(marketCap), sectors: share(rows(e.sector)), companies: companies(e.stocks, stocks), hedgedPct: 0 };
}

/** A hybrid record, with the scheme's negative rows when they were read (`rowsEntry` undefined: not read). `hedgedFromRows`
 * says the rows rule the record and list short legs (short futures or sold options), so its hedged share is theirs and the
 * arbitrage flag is not used. A scheme whose rows list no legs keeps the flag (28 arbitrage schemes in October 2026: the vendor lists no legs). */
function hybridRecord(e: { eq?: Weights; db?: Weights }, stocks: StockIndex, rowsEntry: unknown): {
  equity: EquitySleeve | null; debt: DebtSleeve | null; sleeveSum: HoldingLookthrough['sleeveSum']; hedgedFromRows: boolean;
} {
  const ew = e.eq ? num(e.eq.weight) : null;
  const dwStated = e.db ? num(e.db.weight) : null;
  const nr = rowsEntry === undefined ? null : readNegativeRows(rowsEntry);
  const split = hybridSleeves(ew, dwStated, nr);
  const ruled = split.sleeveSum?.rule === 'vendor-rows';
  const equity: EquitySleeve | null = e.eq && split.equityPct !== null && split.equityPct > 0
    ? { weightPct: split.equityPct, marketCap: rows(e.eq.mcap), sectors: rows(e.eq.sector), companies: companies(e.eq.stocks, stocks), hedgedPct: 0 }
    : null;
  const legs = ruled && (split.shortFuturesPct ?? 0) + (split.shortOptionsPct ?? 0) < 0;
  if (equity && legs) {
    equity.hedgedPct = hedgedPctOfRows(equity.weightPct, split.shortFuturesPct ?? 0, split.shortOptionsPct ?? 0);
    equity.hedgedFrom = 'rows';
  }
  const dw = e.db ? split.debt : null;
  let debt: DebtSleeve | null = null;
  if (e.db && dw && dw.weightPct > 0) {
    const mix = { sectors: rows(e.db.sector), ratings: rows(e.db.rating), issuers: rows(e.db.issuer) };
    if (dw.weightFrom === 'rows' && nr !== null && nr.cash.length > 0 && dwStated !== null) {
      const cash = nr.cash;
      /* the rows taken off their own lines, then any negative line netted into the cash line (the owner's ruling of 3 Dec 2026) */
      const cut = (m: WeightRow[], line: (r: NegativeCashRow) => string | null): WeightRow[] =>
        netIntoCash(reduceMix(m, dwStated, dw.weightPct, cash, line), cashLineOf(cash, line)).mix;
      debt = { ...dw, sectors: cut(mix.sectors, (r) => r.sector), ratings: cut(mix.ratings, (r) => r.rating), issuers: cut(mix.issuers, (r) => r.issuer) };
    } else debt = { ...dw, ...mix };
  }
  return { equity, debt, sleeveSum: split.sleeveSum, hedgedFromRows: legs && equity !== null };
}

/** A record of the analytics files, an upload or the stock reference describes the whole holding. */
const RESOLVED = (source: string): Value<number> => present(100, 'pct', { sources: [source], method: 'the record describes the whole holding' });
const noDate = (why: string): Value<DayNumber> => missing(STATUS.NOT_AVAILABLE, why);

/** The look-through of one included holding. */
export function lookthroughOf(h: Holding, ctx: LookthroughContext): HoldingLookthrough {
  const out: HoldingLookthrough = {
    holdingId: h.id, provider: 'none', sourceKey: null, asOn: noDate('the holding has no look-through record'),
    resolvedPct: missing(STATUS.NOT_AVAILABLE, 'the holding has no look-through record'),
    expected: [], equity: null, debt: null, exclusions: [], via: [], sleeveSum: null,
  };
  const exclude = (code: LookthroughExclusionCode, detail: string | null = null): HoldingLookthrough => {
    for (const sleeve of out.expected) out.exclusions.push({ sleeve, code, detail });
    return out;
  };
  const rule = nonMfRule(h.product, ctx.match.rules, h.instrumentName);
  const stock = isShareHolding(h, ctx.match.rules) && !rule;
  const arbitrage = isArbitrageCategory(h.categoryLabel);
  const route: LookthroughSleeve[] = stock ? ['equity']
    : arbitrage || h.assetClass === 'Hybrid' ? ['equity', 'debt']
      : h.assetClass === 'Debt' || rule?.label === P2P ? ['debt'] : ['equity'];
  out.expected = route;
  const cmv = h.cmv.kind === 'value' ? h.cmv.v : 0;
  const gold = isGoldBond(h);
  if (gold || (!stock && isBullion(h, ctx.sources.MF_PERF))) {
    out.expected = [];
    out.exclusions.push({ sleeve: gold ? route[0]! : 'equity', code: 'commodity', detail: gold ? GOLD_BOND_DETAIL : null });
    return out;
  }
  if (!stock && isFundOfFunds(h)) return exclude('fund-of-funds');
  /* W-29 (condition 4): a value that is not given is said so, never "zero or negative" */
  if (!(cmv > 0)) return exclude('value-not-positive', h.cmv.kind === 'value' ? null : VALUE_MISSING_DETAIL);

  if (stock) {
    /* "Cummins Inc" reads like "Cummins India Ltd." once normalised: only an ISIN may tie an overseas name to a company the
       stock reference lists in India. An overseas share without such a namesake ("Microsoft Corp") has its own record. */
    const byName = !(isOverseasName(h.instrumentName) && ctx.stocks.has(companyKey(h.instrumentName)));
    const ref = byName || h.instrument?.resolution.method === 'isin' ? h.instrument?.vendorKey : undefined;
    const info = ctx.sources.STOCK_INFO ?? {};
    const own = byName ? companyKey(h.instrumentName) : '';
    const key = ref !== undefined && Object.hasOwn(info, ref) ? ref : Object.hasOwn(info, own) && own !== '' ? own : null;
    if (key === null) return exclude('stock-not-in-reference');
    const r = info[key] as unknown[];
    /* W-29 (condition 4): a blank label is a line of its own, never merged with the source's own "Others" */
    const text = (x: unknown, blank: string): string => (typeof x === 'string' && x.trim() !== '' ? oneSpace(x) : blank);
    const listed = ctx.stocks.get(key);
    const partly = partlyPaidOf(h.instrumentName) !== null; // CR-0040 (item 6)
    const id = listed && !partly ? { key: `isin:${listed.isin}`, label: listed.name } : companyIdentity(h.instrumentName, ctx.stocks);
    out.provider = 'direct-equity';
    out.resolvedPct = RESOLVED('STOCK_INFO');
    out.sourceKey = key;
    out.asOn = ctx.sources.asOn.STOCK_INFO ?? noDate('the stock reference records no date');
    out.equity = {
      weightPct: 100, marketCap: [{ label: text(r[0], BLANK_MARKET_CAP), pct: 100 }], sectors: [{ label: text(r[1], BLANK_SECTOR), pct: 100 }],
      companies: [{ key: id.key, label: id.label, pct: 100, marketCap: partly ? null : text(r[0], BLANK_MARKET_CAP) }], hedgedPct: 0,
    };
    return out;
  }

  const cls = holdingClass(h.product, ctx.match.rules, h.instrumentName);
  if (cls.kind === 'other') {
    /* W-188 (D215): a bond held directly, named in the bonds file: its debt look-through, the whole value in debt */
    const bond = cls.productClass === 'BOND' ? bondRecordOf(h, ctx) : null;
    /* CR-0040 (item 4): without a record its rating and sector are not known, but its name gives its issuer */
    if (bond === null && cls.productClass === 'BOND') out.bondIssuer = bondIssuer(h.instrumentName);
    if (bond === null) return exclude('class-without-data', cls.label);
    out.expected = ['debt'];
    return readRecord(h, out, { block: 'DEBT_ANALYTICS', key: bond, uploaded: true, bonds: true }, ctx);
  }
  const c = cls.productClass;
  if (c === 'SIF') return exclude('class-without-data', 'SIF');

  let found: Found | null = c === 'MF' ? ownHybridRecord(h, ctx) : null;
  if (found) out.expected = ['equity', 'debt'];
  else if (arbitrage || h.assetClass === 'Hybrid') found = recordIn('HYBRID_ANALYTICS', h, c, ctx) ?? recordIn('EQUITY_ANALYTICS', h, c, ctx);
  else if (h.assetClass === 'Debt') found = debtRecordOf(h, c, ctx);
  else if (h.assetClass !== null) found = recordIn('EQUITY_ANALYTICS', h, c, ctx);
  else {
    const all = (['EQUITY_ANALYTICS', 'HYBRID_ANALYTICS', 'DEBT_ANALYTICS'] as const).map((b) => recordIn(b, h, c, ctx)).filter((x) => x !== null);
    if (all.length !== 1) return exclude('asset-class-unknown');
    found = all[0]!;
    out.expected = found.block === 'HYBRID_ANALYTICS' ? ['equity', 'debt'] : found.block === 'DEBT_ANALYTICS' ? ['debt'] : ['equity'];
  }
  if (!found) return exclude(c !== 'MF' && h.assetClass === 'Debt' ? 'class-covers-equity-only' : 'scheme-not-in-analytics', c === 'MF' ? null : c);
  return readRecord(h, out, found, ctx);
}

/** CR-0017: a retirement or children's fund, and the words that tell one of its plans from another. */
const SOLUTION = /retire|child|bhavishya/i;
export function planWords(s: string): string {
  const t = ` ${s.toLowerCase().replace(/savings plan/g, 'savingsplan').replace(/[^a-z0-9]+/g, ' ')} `
    .replace(/ (\d0)s /g, ' $1 ').replace(/ cons /g, ' conservative ').replace(/ mod /g, ' moderate ').replace(/ prog /g, ' progressive ');
  const words = t.split(' ').filter((w) => /^(equity|debt|hybrid|pure|aggressive|conservative|moderate|progressive|dynamic|income|wealth|investment|savingsplan|plus|\d0)$/.test(w));
  return [...new Set(words)].sort().join(' ');
}

/**
 * CR-0017, the look-through only (the asset allocation keeps the base file's tag): a mutual fund read from its hybrid record
 * whatever its tag. A retirement or children's fund, when the plan words of its name and of the record's agree; and (D199) a
 * scheme the base file tags Debt that MF_PERF files as a hybrid, so that the debt averages, ratings, issuers and exposure
 * cover the same funds. Null: the usual route.
 */
function ownHybridRecord(h: Holding, ctx: LookthroughContext): Found | null {
  const sol = SOLUTION.test(h.instrumentName);
  const fund = h.instrument?.vendorKey;
  const perf = ctx.sources.MF_PERF;
  const hybridFund = fund !== undefined && perf !== null && Object.hasOwn(perf, fund) && (perf[fund] as { type?: unknown } | null)?.type === 'hybrid';
  if (!sol && !(h.assetClass === 'Debt' && hybridFund)) return null;
  const r = recordIn('HYBRID_ANALYTICS', h, 'MF', ctx);
  if (!r) return null;
  return !sol || (SOLUTION.test(r.key) && planWords(h.instrumentName) === planWords(r.key)) ? r : null;
}

/** Fills a holding's look-through from one record. Exported for the parity test, which gives it the live page's record. */
export function readRecord(h: Holding, base: HoldingLookthrough, found: Found, ctx: LookthroughContext): HoldingLookthrough {
  const out: HoldingLookthrough = { ...base, exclusions: [] };
  const e = ((found.bonds ? ctx.sources.BONDS_UPLOAD : ctx.sources[found.block]) as Block)[found.key] as Weights;
  out.sourceKey = found.key;
  // W-190 (D221 item 5): a fund's debt record replaced by the vendor Debt Analytics file of the bonds slot is an upload
  const file = !found.uploaded && e.uploadedFile === true;
  out.provider = !found.uploaded && !file ? PROVIDER_OF[found.block] : found.block === 'DEBT_ANALYTICS' ? 'bonds-upload' : 'soa-upload';
  out.resolvedPct = RESOLVED(found.uploaded || file ? 'uploaded statement' : found.block);
  const uploadedOn = num(e.asOnDay);
  out.asOn = file ? noDate('the uploaded Debt Analytics file states no date') : found.uploaded
    ? uploadedOn === null ? noDate('the uploaded statement records no date') : { kind: 'value', v: uploadedOn, unit: 'date', prov: { sources: [], method: UPLOADED_RECORD_METHOD[e.asOnFrom === 'valuation' || e.asOnFrom === 'as-on' ? e.asOnFrom : 'typed'] } } // W-95: the source of the date
    : ctx.sources.asOn[found.block] ?? noDate('the embedded data records no as-on date for this block');
  let hedgedByRows = false;
  if (found.block === 'EQUITY_ANALYTICS') out.equity = equityRecord(e, ctx.stocks);
  else if (found.block === 'DEBT_ANALYTICS') out.debt = { weightPct: 100, weightFrom: 'whole', sectors: rows(e.sector), ratings: rows(e.rating), issuers: rows(e.issuer) };
  else {
    const rowsBlock = found.uploaded ? null : ctx.sources.HYBRID_ROWS ?? null;
    const hy = hybridRecord(e as { eq?: Weights; db?: Weights }, ctx.stocks, rowsBlock !== null && Object.hasOwn(rowsBlock, found.key) ? rowsBlock[found.key] : undefined);
    out.equity = hy.equity;
    out.debt = hy.debt;
    out.sleeveSum = hy.sleeveSum;
    hedgedByRows = hy.hedgedFromRows;
    /* CR-0017: a plan whose record has a debt part only (a retirement fund's debt plan) is not missing from the equity analysis */
    if (!e.eq && e.db) out.expected = out.expected.filter((s) => s !== 'equity');
  }
  /* E-134's flag is the fallback for a record without short legs in its rows (the owner's ruling of 3 Dec 2026). */
  if (out.equity && !hedgedByRows && isHedgedScheme(h.categoryLabel, h.instrumentName, found.key)) {
    out.equity.hedgedPct = 100;
    out.equity.hedgedFrom = 'flag';
  }
  /* W-29 (condition 4): a record that gives neither sleeve a weight is said so, not "lists no ... holdings" */
  const noWeights = out.equity === null && out.debt === null ? NO_WEIGHTS_DETAIL : null;
  for (const sleeve of out.expected) if (!out[sleeve]) out.exclusions.push({ sleeve, code: 'sleeve-not-in-analytics', detail: noWeights });
  return out;
}

/** The reason of an exclusion in plain English, for a footnote (E-39). */
export function exclusionReason(code: LookthroughExclusionCode, sleeve: LookthroughSleeve, detail: string | null): string {
  switch (code) {
    case 'fund-of-funds': return 'Fund of funds: its underlying funds are not looked through';
    case 'commodity': return detail === GOLD_BOND_DETAIL ? 'Sovereign gold bond: a commodity, excluded by design' : 'Commodity: outside the equity and debt look-through by design';
    case 'stock-not-in-reference': return 'Listed stock not found in the reference data';
    case 'class-without-data': return detail === 'SIF' ? 'No look-through data is read for a SIF' : `Not a mutual fund${detail ? ` (${detail})` : ''}: no look-through data`;
    case 'class-covers-equity-only': return `No ${detail ?? 'PMS or AIF'} look-through data (${detail ?? 'PMS and AIF'} analytics cover equity only)`;
    case 'scheme-not-in-analytics': return `The ${detail ? `${detail} ` : ''}scheme is not in the analytics file of its asset class`;
    case 'sleeve-not-in-analytics': return detail === NO_WEIGHTS_DETAIL ? 'The analytics record of this scheme gives no equity or debt weight' : `The analytics of this scheme list no ${sleeve} holdings`;
    case 'asset-class-unknown': return 'The base file gives no asset class and the scheme is not in one analytics file only';
    case 'value-not-positive': return detail === VALUE_MISSING_DETAIL ? 'The market value is not given' : 'The market value is zero or negative';
    case 'arbitrage-fund': return 'Arbitrage fund: left out of the overlap by rule';
  }
}
