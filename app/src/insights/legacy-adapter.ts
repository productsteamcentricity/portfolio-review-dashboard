// The current dashboard's adapter (W-206, CR-0020 part B; BUILD-PLAN section 1): the model object index.html's engine
// returns for the chosen scope (07_engine.js computeReview: holdings, equityAnalytics, debtAnalytics, overlap, amc,
// performance, irr), with the reference tables and the IPS and cost figures the page's own screen computes, copied into the
// same PortfolioFacts the new dashboard's adapter (next-adapter.ts) fills. Like that adapter it COPIES: every figure is the
// current page's own (its look-through exposures, its overlap matrix, its fund-house rows, its performance sheet, its IPS
// table, its cost section); nothing is estimated. W-221 and W-235: the IPS table's four allocation rows are computed from
// the page's own holdings and sleeves by the shared rule both IPS tables use (engine/ips.ts, imported: allocationRows below). Where the current page has no input the new dashboard has (the analyst's
// Screener pack; a family-level asset-class node of the IRR tree; a high-grade bucket of credit), the fact is a named gap,
// never a default, and the test that needs it is "not evaluated".
//
// The shared rules are imported, never copied: the plan word test (match/rekey.ts isDirectKey), the scheme name key
// (match/normalize.ts nameKey), the passive and fund-of-funds word tests (lookthrough/index-proxy.ts), the company identity
// (lookthrough/company.ts companyIdentity and namesNoCompany), the Expense Ratio lookup (cost.ts erLookup), the benchmark
// map for a group with several benchmark rows (engine/returns/performance.ts ownBenchmarkName), the IPS band parser (ips.ts).
// Pure: no browser global, no clock; the same inputs give the same facts. The page reaches it only through ENGINE.insights
// (scripts/build-insights-legacy.mjs bundles it with the engine).

import { STATUS } from '../model/status.ts';
import type { DayNumber, MissingValue, Provenance, Unit, Value } from '../model/value.ts';
import { erLookup, heldPlanOf, planRatios, type ErTable } from '../engine/cost.ts';
import { isFundOfFundsName, isPassiveName } from '../engine/lookthrough/index-proxy.ts';
import { companyIdentity, joinPartlyPaid, namesNoCompany, partlyPaidOf, type StockIndex } from '../engine/lookthrough/company.ts';
import { bondIssuer } from '../engine/lookthrough/issuer-lines.ts';
import { cashLine, isSovereignGold } from '../engine/classify/line-words.ts';
import { parseRatingMap, ratingBuckets } from '../engine/lookthrough/ratings.ts';
import ratingMapFile from '../../../data/owner/rating-map.json' with { type: 'json' };
import { isHedgedScheme } from '../engine/lookthrough/hybrid.ts';
import { isDirectKey } from '../engine/match/rekey.ts';
import { nameKey } from '../engine/match/normalize.ts';
import { isTrackerFundOfFunds, ownIndexNotOnFile } from '../engine/returns/own-index.ts';
import { namesBenchmarkFor, ownBenchmarkName, type BucketKey } from '../engine/returns/performance.ts';
import { ARBITRAGE_CLASSES, allocationBasisOf, allocationShares, IPS_CLASSES, ipsDeviation, isArbitrageFund, parseIpsRange, type ArbitrageFund, type HybridSplit } from '../engine/ips.ts';
import { fnv1a64, idFactory, keyOf } from '../engine/ids.ts';
import { ymdToDay } from '../engine/dates.ts';
import { FUND_HOUSE_CAP_PCT } from '../config/fund-house-cap.ts';
import { mergedDateAndDays, mergedXirr, sumAll } from '../ingest/merge-folios.ts';
import { planOf as nextPlanOf } from './next-adapter.ts';
import type { PerfFundRow } from '../observations/rules/perf-06.ts';
import { FACTS_SCHEMA } from './facts.ts';
import type {
  CompanyLine, DetailFacts, ExposureFacts, ExposureLine, FundDetail, FundFact, HoldingDetail, HoldingFact, IpsCostFact, IpsFacts,
  IpsLimits, IpsRowFact, OverlapPairFact, PlanHeld, PortfolioFacts, ProductKind, SleeveReturn, WeightLine,
} from './facts.ts';

/* eslint-disable @typescript-eslint/no-explicit-any -- the current page's model is untyped JavaScript */
type Any = any;

const METHOD = 'insights legacy adapter: copied from the current page\'s';

/** The current page's IPS table for the scope (window.getIPSData(model) of 11_app_ui.js) and the profile chosen there. */
export type LegacyIps = {
  /** The profile index of the IPS tab's chooser (0 to 4). */
  profileIdx: number;
  profs: readonly string[];
  /** [section, sub-type, particulars, [bands by profile], key, unit]. */
  rows: ReadonlyArray<readonly [string | null, string | null, string, readonly string[], string, 'pct' | 'bps' | 'yrs']>;
  /** Each row's actual as the table computes it: a fraction (pct, bps) or years; null when the table prints "--". */
  actuals: Readonly<Record<string, number | null>>;
  /** W-247 (KI-544): the line the Single Scheme row reads (getIPSData snSchemeOf, CR-0024): the largest scheme, its holdings
   * added; absent from a page that gives none. */
  schemeLine?: { name: string; holdings: readonly unknown[] } | null;
};

/** The current page's cost section (window.__COST_DATA of 11_app_ui.js renderCost) and the analyst's ratios. */
export type LegacyCost = {
  schemes: ReadonlyArray<{ name: string; cmv: number; er: number | null; perfSrc: string; cat?: string; directEq?: boolean }>;
  /** The cost section's distributor filter; with one set, the scheme list is that distributor's only. */
  dist: string | null;
  /** The whole book's weighted cost (window.__PORT_COST_FULL), a fraction: the IPS "Portfolio Cost" row. */
  fullWtdSum: number | null;
  /** window.COST_OVERRIDES: the analyst's ratios by instrument name, fractions. */
  overrides?: Readonly<Record<string, number>>;
};

export type LegacyFactsInput = {
  /** computeReview's return for the scope (the family's model, or the client's: the page computes a client's model on that
   * client's rows, as its look-through scope switch does). */
  model: Any;
  /** W-235: the family's model when the scope is a client (null or absent at family scope). A client's funds are read in
   * the family's performance sheet, as the new dashboard reads them in the family's tables (engine/returns/quants.ts
   * portfolioQuants, perfCoversMore): the same rows and figures, and a group the family's sheet gives several benchmark
   * rows leaves a fund's benchmark not identified at either scope, never one scope read against another benchmark. */
  familyModel?: Any;
  /** 'family' or 'client:<the client's name as the base file gives it>'. */
  scopeKey: string;
  /** The review's as-on date, ISO. */
  asOf: string;
  ref: {
    EQUITY_ANALYTICS?: Readonly<Record<string, Any>>; HYBRID_ANALYTICS?: Readonly<Record<string, Any>>; DEBT_ANALYTICS?: Readonly<Record<string, Any>>;
    FUND_MGR?: Readonly<Record<string, Any>> | null; FUND_MGR_META?: { asOf?: string } | null;
    /** The dates the page's own tables are as of ("30 Nov 2026"): analytics (the holdings lists), performance (MF_PERF),
     *  direct (MF_PERF_DIRECT). A fact read off one of them carries that date, never the day of the run. */
    DATA_DATES?: Readonly<Record<string, string>> | null;
  };
  /** The company identity's stock index (lookthrough/company.ts buildStockIndex over STOCK_RET). */
  stocks: StockIndex;
  /** The engine's company-name key (07_engine.js normCo), the overlap matrix's own key; absent: the company identity. */
  normCo?: (s: string) => string;
  erTable?: ErTable | null; erAsOf?: string;
  ips?: LegacyIps | null;
  cost?: LegacyCost | null;
};

const gap = (status: MissingValue['status'], reason: string): MissingValue => ({ kind: 'missing', status, reason });
const have = <T>(v: T, unit: Unit, prov: Provenance): Value<T> => ({ kind: 'value', v, unit, prov });
const num = (x: unknown): number | null => (typeof x === 'number' && Number.isFinite(x) ? x : null);
const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const same = <T>(xs: readonly T[]): T | null => (xs.length > 0 && xs.every((x) => x === xs[0]) ? xs[0]! : null);
const FOF = /\bfofs?\b|fund of funds?/i;
const OVERSEAS = /\b(global|international|overseas|world|us|u\.s\.|nasdaq|s&p 500|emerging markets?|greater china|japan|europe)\b/i;
/** The overlap matrix's own cash rule (07_engine.js OV_CASH). */
const OV_CASH = /treps|tri.?party\s*repo|cblo|ccil|net\s*receivable|reverse\s*repo|liquid\s*bees|overnight/i;
const MON: Readonly<Record<string, string>> = { jan: '01', feb: '02', mar: '03', apr: '04', may: '05', jun: '06', jul: '07', aug: '08', sep: '09', oct: '10', nov: '11', dec: '12' };

/** "16 Jan 2023" (the engine's purchase-date text) as an ISO day; null when it does not read. */
export function legacyDateIso(s: unknown): string | null {
  const m = /^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})$/.exec(String(s ?? '').trim());
  if (!m) return null;
  const mm = MON[m[2]!.toLowerCase()];
  return mm ? `${m[3]}-${mm}-${m[1]!.padStart(2, '0')}` : null;
}

/** The product of a holding, from the engine's own classes: a listed share, the PMS / AIF / SIF class, a non-MF product
 * class (PRODUCT_CLASS_RULES), else a mutual fund, an ETF when the base file's product says so (as the new matcher). */
export function legacyProduct(h: Any): Value<ProductKind> {
  const prov: Provenance = { sources: [], method: `${METHOD} product class (07_engine.js productClass, directEquity)` };
  if (h.directEquity) return have<ProductKind>('EQUITY', 'label', prov);
  const c = String(h.pcls ?? '');
  if (c === 'PMS' || c === 'AIF' || c === 'SIF') return have<ProductKind>(c, 'label', prov);
  if (h.heldShare) return have<ProductKind>('OTHER', 'label', prov);
  if (c !== '' && c !== 'MF') return have<ProductKind>(/bond|ncd|debenture/i.test(c) ? 'BOND' : 'OTHER', 'label', prov);
  if (/\betfs?\b|exchange traded/i.test(String(h.product ?? ''))) return have<ProductKind>('ETF', 'label', prov);
  return have<ProductKind>('MF', 'label', prov);
}

const FUND_PRODUCTS: ReadonlySet<ProductKind> = new Set(['MF', 'ETF', 'SIF', 'PMS', 'AIF']);

/** The plan held, from the instrument name: the new dashboard's own rule (next-adapter.ts planOf, a fund of funds named
 *  "... ETF FOF" has a plan), so the two pages can never part on it. */
function planOf(name: string, product: Value<ProductKind>): Value<PlanHeld> {
  return nextPlanOf({ instrumentName: name }, product);
}

type Rec = { kind: 'eq' | 'hy' | 'db'; key: string; r: Any };
/** The look-through record the engine matched to the holding (eqKey, hyKey, dbKey), the one its analytics read. */
function recordOf(h: Any, ref: LegacyFactsInput['ref']): Rec | null {
  if (h.eqKey && ref.EQUITY_ANALYTICS?.[h.eqKey]) return { kind: 'eq', key: h.eqKey, r: ref.EQUITY_ANALYTICS[h.eqKey] };
  if (h.hyKey && ref.HYBRID_ANALYTICS?.[h.hyKey]) return { kind: 'hy', key: h.hyKey, r: ref.HYBRID_ANALYTICS[h.hyKey] };
  if (h.dbKey && ref.DEBT_ANALYTICS?.[h.dbKey]) return { kind: 'db', key: h.dbKey, r: ref.DEBT_ANALYTICS[h.dbKey] };
  return null;
}
const lookedThrough = (h: Any): boolean => !FOF.test(`${h.name ?? ''} ${h.category ?? ''}`) && !h.ltCommodity;

/** The equity stock list of a record (EQUITY_ANALYTICS stocks, or a hybrid's equity sleeve; weights of the whole fund). */
const stockList = (rec: Rec | null): Any[] | null => (rec === null ? null : rec.kind === 'eq' ? rec.r.stocks ?? [] : rec.kind === 'hy' && rec.r.eq ? rec.r.eq.stocks ?? [] : null);

/** The debt share (%) of a hybrid record, as the engine reads it (07_engine.js hyDebtPct). */
function hyDebtPct(hy: Any): number {
  const d = hy.db, ew = hy.eq && hy.eq.weight != null ? hy.eq.weight : null;
  return d.weight != null && ew != null && d.weight + ew <= 105 ? d.weight : ew != null ? Math.max(0, 100 - ew) : d.weight != null ? d.weight : 100;
}

const rowsOf = (o: Any): WeightLine[] => Object.keys(o ?? {}).map((k) => ({ key: k, label: k, pct: Number(o[k]) || 0 })).filter((x) => x.pct !== 0);

/** Why the engine's look-through left a holding out, by its name, from the exclusion lists the Analytics tab prints. */
function exclusionsOf(model: Any): Map<string, string> {
  const out = new Map<string, string>();
  for (const x of [...(model.equityAnalytics?.excluded ?? []), ...(model.debtAnalytics?.excluded ?? [])]) if (!out.has(x.name)) out.set(x.name, String(x.reason));
  return out;
}

/** The key both readers merge duplicate folios on (07_engine.js parseBaseRows _mergeKey, ingest/base-file.ts): client,
 * instrument, product and distributor, as read (whitespace collapsed). */
const mergeKeyOf = (h: Any): string => [String(h.client ?? ''), String(h.name ?? ''), String(h.product ?? ''), String(h.distributor ?? '')].join('\u0000');

/**
 * W-239 (review V-211 finding A): rows of one client, instrument, product and distributor are ONE holding, as both readers
 * make them (the current page's parseBaseRows merges them before computeReview; the new dashboard's reader merges them
 * in ingest/base-file.ts). The page's model already holds one row per such key; should it ever hold two, they are merged
 * here by the new reader's own arithmetic (ingest/merge-folios.ts, imported, never copied): the market value summed, the
 * invested value summed only when every folio has one, one XIRR only when the folios agree on it (CR-0036), the earliest
 * purchase date and the holding days that count to one date. Every other field is the first row's, as both readers keep.
 * So no two rows share one holding id and no folio's returns stand for another's. Rows in their first row's order.
 */
export function mergeFolios(rows: readonly Any[]): Any[] {
  const groups = new Map<string, Any[]>();
  for (const h of rows) { const k = mergeKeyOf(h); const g = groups.get(k); if (g) g.push(h); else groups.set(k, [h]); }
  if (groups.size === rows.length) return [...rows];
  const prov: Provenance = { sources: [], method: `${METHOD} holding, its folios merged` };
  const val = (x: unknown, unit: Unit): Value<number> => (num(x) !== null ? have(x as number, unit, prov) : gap(STATUS.NOT_AVAILABLE, 'blank'));
  const out: Any[] = [];
  for (const g of groups.values()) {
    if (g.length === 1) { out.push(g[0]); continue; }
    const ms = g.map((h) => {
      const iso = legacyDateIso(h.purchaseDate);
      const day = iso ? ymdToDay(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), Number(iso.slice(8, 10))) : null;
      return { h, cmv: val(h.cmvCr, 'cr'), invested: val(h.invCr, 'cr'), xirr: val(h.xirrFrac, 'pct'), bmXirr: val(h.bmxirrFrac, 'pct'),
        purchaseDate: day !== null ? have<DayNumber>(day, 'date', prov) : gap(STATUS.NOT_AVAILABLE, 'blank') as Value<DayNumber>, holdingDays: val(h.days, 'count') };
    });
    const cmv = sumAll(ms, (m) => m.cmv, 'cr', 'market value', 'E-02', prov).value;
    const inv = sumAll(ms, (m) => m.invested, 'cr', 'invested value', 'KI-007', prov).value;
    const x = mergedXirr(ms, (m) => m.xirr, prov).value, b = mergedXirr(ms, (m) => m.bmXirr, prov).value;
    const dd = mergedDateAndDays(ms, prov);
    const pd = dd.purchaseDate.kind === 'value' ? ms.find((m) => m.purchaseDate.kind === 'value' && m.purchaseDate.v === (dd.purchaseDate as { v: number }).v)!.h.purchaseDate : g[0].purchaseDate;
    const v = (y: Value<number>): number | null => (y.kind === 'value' ? y.v : null);
    out.push({ ...g[0], cmvCr: v(cmv), invCr: v(inv), xirrFrac: v(x), bmxirrFrac: v(b), purchaseDate: pd, days: v(dd.holdingDays),
      folio: g.map((h) => h.folio).filter((f) => f).join('/') });
  }
  return out;
}

/** PortfolioFacts of one scope of the current page, with the part-2 detail. Pure. */
export function legacyFactsOf(input: LegacyFactsInput): PortfolioFacts {
  const { model, ref, stocks } = input;
  const rows: Any[] = mergeFolios((model.holdings ?? []).filter((h: Any) => num(h.cmvCr) !== null));
  const excl = exclusionsOf(model);
  // W-235 (CP-06): a holding is named by the id the new dashboard's reader gives the same holding (ingest/base-file.ts: the
  // hash of its client, instrument, product and distributor, the keys both readers merge duplicate rows on), so a list of
  // holdings that an item gives in id order runs in the same order on both dashboards
  const holdingId = idFactory<'holding'>('h');
  const ids = new Map<Any, string>(rows.map((h) => [h, holdingId(keyOf(['in', mergeKeyOf(h)]))]));
  const er = input.erTable ? erLookup(input.erTable) : null;

  const fundKeyOf = (h: Any, product: Value<ProductKind>): string | null => {
    if (product.kind === 'missing' || !FUND_PRODUCTS.has(product.v)) return null;
    // W-221: a holding the look-through does not read (a fund of funds, a commodity fund) is keyed by its own returns
    // record, never by the look-through record the page's matcher found for it (which no figure of it reads)
    return (lookedThrough(h) ? h.eqKey || h.hyKey || h.dbKey : null) || h.perfKey || `name:${h.name}`;
  };
  const hf: HoldingFact[] = rows.map((h) => {
    const product = legacyProduct(h);
    return {
      id: ids.get(h)!, name: String(h.name), fundKey: fundKeyOf(h, product), schemeKey: nameKey(h.name) || String(h.name),
      assetClass: h.asset ? String(h.asset) : null, product, plan: planOf(String(h.name), product), category: h.category ? String(h.category) : null,
      fundHouse: h.amcDisplay ? String(h.amcDisplay) : h.amc ? String(h.amc) : null, distributor: h.distributor ? String(h.distributor) : null,
      client: h.client ? String(h.client) : null,
      valueCr: have(Number(h.cmvCr), 'cr', { sources: [], method: `${METHOD} holding (cmvCr)` }),
    };
  });
  const rowOf = new Map(hf.map((x, i) => [x.id, rows[i]]));
  const byFund = new Map<string, HoldingFact[]>();
  for (const h of hf) if (h.fundKey !== null) byFund.set(h.fundKey, [...(byFund.get(h.fundKey) ?? []), h]);
  const dd = dataDatesOf(ref);
  const perf = perfIndex(input.familyModel && input.scopeKey !== 'family' ? input.familyModel : model, dd);

  const funds: FundFact[] = [...byFund.entries()].map(([key, hs]) => {
    const first = rowOf.get(hs[0]!.id)!;
    const rec = recordOf(first, ref);
    const label = String(first.name);
    const category = same(hs.map((h) => (h.category ?? '').trim().toLowerCase().replace(/\s+/g, ' '))) !== null ? (hs[0]!.category?.trim() || null) : null;
    const value = Math.round(hs.reduce((t, h) => t + (h.valueCr as { v: number }).v, 0) * 1e9) / 1e9;
    return {
      key, label, holdingIds: hs.map((h) => h.id), valueCr: have(value, 'cr', { sources: [], method: `${METHOD} holdings (cmvCr), summed over the fund's holdings` }),
      product: hs[0]!.product, assetClass: same(hs.map((h) => h.assetClass)), category, fundHouse: same(hs.map((h) => h.fundHouse)),
      passive: isTrackerFundOfFunds(category, label) || (isFundOfFundsName(label) || isFundOfFundsName(category) ? null : isPassiveName(category) || isPassiveName(label)),
      // W-221: the new dashboard's rule (lookthrough/provider.ts, a holding routed to both sleeves): the page's own routing
      // (07_engine.js anAsset "hybrid": a Hybrid tag, an arbitrage category, a Debt-tagged hybrid scheme), with or without a
      // record, unless it is a commodity fund or its record has a debt part only
      hybrid: (rec?.kind === 'hy' && !!rec.r.eq && !!rec.r.db)
        || (first.anAsset === 'hybrid' && !first.ltCommodity && !first.directEquity && !(rec?.kind === 'hy' && !rec.r.eq && !!rec.r.db)),
      satellite: hs.some((h) => h.assetClass === 'Commodity') || !!first.ltCommodity || !!first.commodity || isFundOfFundsName(label) || OVERSEAS.test(label) || OVERSEAS.test(category ?? ''),
      companies: companiesOf(first, rec, stocks, excl, dd),
      ter: terOf(first, hs[0]!.product, er, input),
      perf: perfOfFund(hs.map((h) => rowOf.get(h.id)), perf),
      reading: { rank: NO_PACK, alpha3y: NO_PACK, rolling3y: NO_PACK },
    };
  }).sort((a, b) => byText(a.key, b.key));

  const facts: PortfolioFacts = {
    schema: FACTS_SCHEMA, scopeKey: engineScopeKey(input.scopeKey), asOf: input.asOf,
    totalValueCr: have(Number(model.totalCMV) || 0, 'cr', { sources: [], method: `${METHOD} totalCMV` }),
    holdings: hf, funds, overlap: overlapOf(model, rows, ref, input.normCo, stocks, dd), equityPositions: positionsOf(model),
  };
  return { ...facts, detail: detailOf(input, facts, rows, rowOf, excl) };
}

/** The engine's scope key: a client is keyed by the id the new dashboard gives the same label (engine/ids.ts: "cl_" and
 * FNV-1a of the whitespace-collapsed label), so a finding's id, and the phrasing its stable hash picks, are the same on
 * both dashboards. */
export function engineScopeKey(scopeKey: string): string {
  if (!scopeKey.startsWith('client:')) return scopeKey;
  return `client:cl_${fnv1a64(scopeKey.slice('client:'.length).replace(/\s+/g, ' ').trim()).slice(0, 12)}`;
}

/** The data dates of the page's tables, ISO; absent when the page gives none (the fact then carries no date). */
type DataDates = { lt?: string; perf?: string; direct?: string };
function dataDatesOf(ref: LegacyFactsInput['ref']): DataDates {
  const D = ref.DATA_DATES ?? {}, out: DataDates = {};
  const iso = (x: unknown): string | undefined => (typeof x === 'string' && x ? legacyDateIso(x) ?? undefined : undefined);
  const lt = iso(D.analytics), pf = iso(D.performance), dr = iso(D.direct);
  if (lt) out.lt = lt; if (pf) out.perf = pf; if (dr) out.direct = dr;
  return out;
}
const dated = (prov: Provenance, asOf: string | undefined): Provenance => (asOf ? { ...prov, asOf } : prov);

const NO_PACK: MissingValue = gap(STATUS.NOT_AVAILABLE, 'the current dashboard takes no Screener pack (the reading inputs are an upload of the new dashboard)');

function companiesOf(h: Any, rec: Rec | null, stocks: StockIndex, excl: Map<string, string>, dd: DataDates): Value<CompanyLine[]> {
  if (h.directEquity) return gap(STATUS.NOT_APPLICABLE, 'a share held directly: no company list');
  const list = lookedThrough(h) ? stockList(rec) : null;
  const lines: CompanyLine[] = [];
  const partly: CompanyLine[] = [];
  for (const s of list ?? []) {
    const label = String((Array.isArray(s) ? s[0] : '') ?? '').trim();
    const pct = num(Array.isArray(s) ? s[1] : null);
    if (pct === null || !(pct > 0) || namesNoCompany(label)) continue;
    const id = companyIdentity(label, stocks);
    lines.push({ key: id.key, label: id.label, pct });
    if (partlyPaidOf(label) !== null) partly.push(lines.at(-1)!);
  }
  joinPartlyPaid(lines, partly); // CR-0040 (item 6)
  if (lines.length === 0) return gap(STATUS.NOT_AVAILABLE, excl.get(h.name) ?? 'the look-through names no company for this fund');
  return have(lines, 'pct', dated({ sources: [rec!.kind === 'eq' ? 'EQUITY_ANALYTICS' : 'HYBRID_ANALYTICS'], method: `${METHOD} look-through record ${rec!.key}` }, dd.lt));
}

function terOf(h: Any, product: Value<ProductKind>, er: ReturnType<typeof erLookup> | null, input: LegacyFactsInput): FundFact['ter'] {
  if (product.kind === 'missing' || !(product.v === 'MF' || product.v === 'SIF' || product.v === 'ETF')) {
    const m = gap(STATUS.NOT_APPLICABLE, 'no expense ratio file for this product (PMS and AIF fee terms are an input not yet supplied)');
    return { regular: m, direct: m };
  }
  if (er === null) { const m = gap(STATUS.NOT_AVAILABLE, 'the page carries no Expense Ratio file'); return { regular: m, direct: m }; }
  const key = h.perfKey ? String(h.perfKey) : null;
  const row = planRatios(er.rowFor(String(h.name), key), key);
  const prov: Provenance = { sources: ['MF_ER_TABLE'], method: 'insights legacy adapter: the Expense Ratio file (engine/cost.ts erLookup), base ratio in basis points' };
  if (input.erAsOf) prov.asOf = input.erAsOf;
  const one = (x: number | null | undefined, plan: string): Value<number> => (typeof x === 'number' && Number.isFinite(x)
    ? have(Math.round(x * 1e4 * 1e6) / 1e6, 'bp', prov) : gap(STATUS.NOT_AVAILABLE, `the Expense Ratio file gives no ${plan} base ratio for this scheme`));
  return { regular: one(row.r, 'Regular'), direct: one(row.d, 'Direct') };
}

// ---------------------------------------------------------------------------------------------------------------------
// Returns: the performance sheet (computeReview performance, its Regular and Direct lists). A fund's benchmark is its
// group's single benchmark row; with several, the row the benchmark table names for the fund's category; else none.

type PerfHit = { row: Any; benches: Any[]; asOn: string | null; bucket: BucketKey };
type PerfIndex = { regular: Map<string, PerfHit>; direct: Map<string, PerfHit> };
/** The sheet's mutual-fund buckets (BUCKET_DEFS): the funds the new dashboard's Portfolio Quants reads. */
const MF_BUCKET = /^(Equity|Debt|Hybrid|Commodity) MF\b/;
function perfIndex(model: Any, dd: DataDates): PerfIndex {
  // a group's own date when its heading gives one, else the date of the table it is read from
  const one = (list: Any[] | undefined, tableAsOf: string | undefined): Map<string, PerfHit> => {
    const out = new Map<string, PerfHit>();
    for (const b of list ?? []) {
      if (!MF_BUCKET.test(String(b.key ?? ''))) continue;
      const own = /as on (.+?)\)?$/i.exec(String(b.key ?? ''))?.[1] ?? null;
      const asOn = own ? legacyDateIso(own) ?? tableAsOf ?? null : tableAsOf ?? null;
      const bucket = String(b.key).replace(/\s*\(as on .*$/i, '') as BucketKey;
      let group: PerfHit[] = [];
      for (const r of b.rows ?? []) {
        if (r.type === 'sub') { group = []; continue; }
        if (r.type === 'bench') { for (const g of group) g.benches.push(r); continue; }
        // unmatched rows (no key) by `name:<the instrument name>`
        const k = r.type === 'fund' ? (r.key ? String(r.key) : `name:${String(r.name)}`) : null;
        if (k !== null && !out.has(k)) { const hit = { row: r, benches: [], asOn, bucket }; group.push(hit); out.set(k, hit); }
      }
    }
    return out;
  };
  const p = model.performance ?? {};
  return { regular: one(p.regularList ?? p.buckets, dd.perf), direct: one(p.hasDirect ? p.directList : [], dd.direct) };
}
const normBench = (s: unknown): string => String(s ?? '').toLowerCase().replace(/\btri\b/g, '').replace(/[^a-z0-9]/g, '');

function perfOfFund(hs: Any[], ix: PerfIndex): FundFact['perf'] {
  // two plans of one record are two rows: the one holding the larger value is read (the plan of most of the money)
  // the mutual-fund book only (07_engine.js mfBook): a PMS, AIF or SIF is no fund of Portfolio Quants
  const cands = hs.filter((h) => h.mfBook && (h.perfSrc === 'MF' || !h.perfKey)).map((h) => {
    const direct = isDirectKey(String(h.name)) && h.perfKeyDirect ? ix.direct.get(String(h.perfKeyDirect)) : undefined;
    return { h, hit: direct ?? ix.regular.get(h.perfKey ? String(h.perfKey) : `name:${String(h.name)}`) };
  }).filter((x) => x.hit !== undefined);
  if (cands.length === 0) return gap(STATUS.NOT_AVAILABLE, hs.some((h) => h.mfBook) ? 'the performance sheet has no row for this fund' : 'the returns engine has no row for this fund: it is not in the mutual-fund book');
  const best = [...cands].sort((a, b) => (Number(b.h.cmvCr) || 0) - (Number(a.h.cmvCr) || 0) || byText(String(a.h.name), String(b.h.name)))[0]!;
  const r = best.hit!.row, cat = best.h.category ? String(best.h.category) : null;
  let bench: Any = null, benchWhy: string | undefined;
  const bs = best.hit!.benches;
  // W-235 (CP-02): a fund is read against a benchmark only where the new dashboard's performance table names one for its
  // category (engine/returns/performance.ts namesBenchmarkFor, imported); the current sheet's category fallback row
  // (07_engine.js resolveBench) is no benchmark of the fund's own, so the reading is not made, and the reason is named
  // CR-0036 (item 4): an index fund or ETF is read against its own index's row (07_engine.js ownIndexOf), or against none
  if (r.indexFund) { bench = r.ownBench ?? null; if (!bench) benchWhy = ownIndexNotOnFile(cat, String(best.h.name)); }
  else if (!namesBenchmarkFor(best.hit!.bucket, cat ?? 'Other')) benchWhy = 'benchmark not identified: the performance table names no benchmark row for the group';
  else if (bs.length === 1) bench = bs[0];
  else if (bs.length === 0) benchWhy = 'benchmark not identified: the performance sheet names no benchmark row for the group';
  else {
    const own = cat === null ? null : ownBenchmarkName(best.hit!.bucket, cat, String(best.h.name)); // CR-0036: the one map
    bench = own !== null ? bs.find((b) => normBench(b.label) === normBench(own)) ?? null : null;
    if (!bench) benchWhy = 'benchmark not identified: the group has several benchmark rows and none is the one the benchmark table names for the fund\'s category';
  }
  const row: PerfFundRow = { key: r.key ? String(r.key) : `name:${String(best.h.name)}`, name: String(best.h.name), category: cat, bench: bench ? String(bench.label) : null };
  if (benchWhy) row.benchWhy = benchWhy;
  for (const [t, f, b] of [['1Y', 'r1y', 'bm1y'], ['3Y', 'r3y', 'bm3y'], ['5Y', 'r5y', 'bm5y']] as const) {
    const fv = num(r.r?.[t]); if (fv !== null) row[f] = fv;
    const bv = bench ? num(bench.r?.[t]) : null; if (bv !== null) row[b] = bv;
  }
  const prov: Provenance = { sources: ['MF_PERF', 'BENCH_RET'], method: `${METHOD} performance sheet (computeReview performance)` };
  if (best.hit!.asOn) prov.asOf = best.hit!.asOn;
  return have(row, 'pct', prov);
}

// ---------------------------------------------------------------------------------------------------------------------

/** The overlap matrix of the page (computeReview overlap: Σ min of the funds' reported weights, two decimals), each pair once;
 * the common companies counted on the matrix's own company key. */
function overlapOf(model: Any, rows: Any[], ref: LegacyFactsInput['ref'], normCo: ((s: string) => string) | undefined, stocks: StockIndex, dd: DataDates): Value<OverlapPairFact[]> {
  const o = model.overlap;
  if (!o || !o.eligible) return gap(STATUS.NOT_AVAILABLE, 'the overlap matrix needs two or more funds with a company list');
  const keyOfLabel = new Map<string, { key: string; h: Any }>();
  for (const h of rows) {
    if (!lookedThrough(h)) continue;
    const k = h.eqKey || (h.hyKey && ref.HYBRID_ANALYTICS?.[h.hyKey]?.eq ? h.hyKey : null);
    if (k && !keyOfLabel.has(String(h.name))) keyOfLabel.set(String(h.name), { key: String(k), h });
  }
  const funds = (o.funds as string[]).map((label) => keyOfLabel.get(label) ?? null);
  if (funds.some((f) => f === null)) return gap(STATUS.INVALID_SOURCE, 'a fund of the overlap matrix is not a holding of the scope');
  const keyCo = normCo ?? ((s: string): string => companyIdentity(s, stocks).key);
  const wmap = funds.map((f) => {
    const m = new Set<string>();
    for (const s of stockList(recordOf(f!.h, ref)) ?? []) {
      const sn = String(s[0] ?? ''); const k = keyCo(sn);
      if (!k || cashLine(sn, OV_CASH) || !((+s[1] || 0) > 0)) continue;
      m.add(k);
    }
    return m;
  });
  const pairs: OverlapPairFact[] = [];
  for (let i = 0; i < funds.length; i++) for (let j = i + 1; j < funds.length; j++) {
    let common = 0;
    for (const k of wmap[i]!) if (wmap[j]!.has(k)) common++;
    pairs.push({ a: funds[i]!.key, b: funds[j]!.key, pct: Number(o.matrix[i][j]), commonCompanies: common });
  }
  return have(pairs, 'pct', dated({ sources: ['EQUITY_ANALYTICS', 'HYBRID_ANALYTICS'], method: `${METHOD} overlap matrix (computeReview overlap)` }, dd.lt));
}

function positionsOf(model: Any): Value<{ total: number; unique: number }> {
  const e = model.equityAnalytics;
  if (!e || !e.hasData) return gap(STATUS.NOT_AVAILABLE, 'the equity look-through matched no holding');
  return have({ total: Number(e.totalStockCount) || 0, unique: Number(e.uniqueStockCount) || 0 }, 'count', { sources: [], method: `${METHOD} equity look-through (totalStockCount, uniqueStockCount)` });
}

// ---------------------------------------------------------------------------------------------------------------------
// Part 2: the detail facts.

/** The hedged share of a fund's equity sleeve (percent): the new dashboard's flag rule (lookthrough/hybrid.ts isHedgedScheme:
 * an arbitrage scheme by its category, its name or its record's name, 100% hedged). The page carries no vendor rows of short
 * legs, which the new dashboard reads first where a scheme has them; the flag is its rule for a record without them. */
const hedgedOf = (h: Any, rec: Rec): number => (isHedgedScheme(h.category ? String(h.category) : null, String(h.name ?? ''), rec.key) ? 100 : 0);

function exposureFrom(h: Any, rec: Rec | null, stocks: StockIndex, excl: Map<string, string>, dd: DataDates): ExposureFacts {
  const why = excl.get(h.name) ?? 'the look-through gives no sleeve for this holding';
  // a fund's holdings list is as of the analytics date; a share held directly (STOCK_INFO) carries no date, as on the new dashboard
  const prov: Provenance = dated({ sources: rec ? [rec.kind === 'eq' ? 'EQUITY_ANALYTICS' : rec.kind === 'hy' ? 'HYBRID_ANALYTICS' : 'DEBT_ANALYTICS'] : ['STOCK_INFO'], method: `${METHOD} look-through record` }, h.directEquity ? undefined : dd.lt);
  const noEq = gap(STATUS.NOT_AVAILABLE, 'the holding has no equity sleeve');
  const noDebt = gap(STATUS.NOT_AVAILABLE, 'the holding has no debt sleeve');
  if (h.directEquity && h.stockInfo) {
    const mc = String(h.stockInfo[0] || 'Others'), sec = String(h.stockInfo[1] || 'Others');
    return { sleeves: have({ equityPct: 100, debtPct: 0, hedgedPct: 0 }, 'pct', prov), sectors: have([{ key: sec, label: sec, pct: 100 }], 'pct', prov),
      marketCap: have([{ key: mc, label: mc, pct: 100 }], 'pct', prov), issuers: noDebt, debtSectors: noDebt, ratings: noDebt };
  }
  // CR-0040 (item 4): a bond held directly with no record: its issuer is in its name, its rating and sector are not known
  const product = legacyProduct(h);
  if (!rec && h.ltCommodity !== true && !isSovereignGold(h.name) && !isSovereignGold(h.product) && product.kind === 'value' && product.v === 'BOND') {
    const issuer = bondIssuer(String(h.name)), m = gap(STATUS.NOT_AVAILABLE, why);
    const p: Provenance = { sources: [], method: `${METHOD} the issuer in the bond's name` };
    return { sleeves: have({ equityPct: 0, debtPct: 100, hedgedPct: 0 }, 'pct', p), sectors: m, marketCap: m, debtSectors: m, ratings: m,
      issuers: have([{ key: companyIdentity(issuer, stocks).key, label: issuer, pct: 100 }], 'pct', p) };
  }
  if (!rec || !lookedThrough(h)) { const m = gap(STATUS.NOT_AVAILABLE, why); return { sleeves: m, sectors: m, marketCap: m, issuers: m, debtSectors: m, ratings: m }; }
  const issuerLines = (o: Any): Value<WeightLine[]> => {
    const xs = rowsOf(o).map((x) => ({ ...x, key: companyIdentity(x.label, stocks).key }));
    return xs.length > 0 ? have(xs, 'pct', prov) : gap(STATUS.NOT_AVAILABLE, 'the debt record lists no issuer');
  };
  if (rec.kind === 'eq') {
    const mc = rowsOf(rec.r.mcap); const w = Math.round(mc.reduce((t, x) => t + x.pct, 0) * 1e9) / 1e9;
    if (!(w > 0)) { const m = gap(STATUS.NOT_AVAILABLE, why); return { sleeves: m, sectors: m, marketCap: m, issuers: m, debtSectors: m, ratings: m }; }
    const share = (xs: WeightLine[]): WeightLine[] => xs.map((x) => ({ ...x, pct: (x.pct / w) * 100 }));
    return { sleeves: have({ equityPct: w, debtPct: 0, hedgedPct: hedgedOf(h, rec) }, 'pct', prov), sectors: have(share(rowsOf(rec.r.sector)), 'pct', prov), marketCap: have(share(mc), 'pct', prov),
      issuers: noDebt, debtSectors: noDebt, ratings: noDebt };
  }
  if (rec.kind === 'hy') {
    const e = rec.r.eq, d = rec.r.db;
    const ew = e ? Number(e.weight) || 0 : 0, dw = d ? hyDebtPct(rec.r) : 0;
    return {
      sleeves: have({ equityPct: ew, debtPct: dw, hedgedPct: e && ew > 0 ? hedgedOf(h, rec) : 0 }, 'pct', prov),
      sectors: e ? have(rowsOf(e.sector), 'pct', prov) : noEq, marketCap: e ? have(rowsOf(e.mcap), 'pct', prov) : noEq,
      issuers: d ? issuerLines(d.issuer) : noDebt, debtSectors: d ? have(rowsOf(d.sector), 'pct', prov) : noDebt, ratings: d ? have(rowsOf(d.rating), 'pct', prov) : noDebt,
    };
  }
  return { sleeves: have({ equityPct: 0, debtPct: 100, hedgedPct: 0 }, 'pct', prov), sectors: noEq, marketCap: noEq,
    issuers: issuerLines(rec.r.issuer), debtSectors: have(rowsOf(rec.r.sector), 'pct', prov), ratings: have(rowsOf(rec.r.rating), 'pct', prov) };
}

/** The IRR tree's nodes of the scope: for a client, its own subtree (level 1 = the client); for the family, the whole tree. */
function irrNodes(model: Any, scopeKey: string): { client: string | null; nodes: Any[] } {
  const tree: Any[] = Array.isArray(model.irr) ? model.irr : [];
  const client = scopeKey.startsWith('client:') ? scopeKey.slice('client:'.length) : null;
  if (client === null) return { client, nodes: tree };
  const at = tree.findIndex((n) => n.level === 1 && String(n.label).trim().toUpperCase() === client.trim().toUpperCase());
  if (at < 0) return { client, nodes: [] };
  const out: Any[] = [];
  for (let i = at + 1; i < tree.length && tree[i].level > 1; i++) out.push(tree[i]);
  return { client, nodes: out };
}

function detailOf(input: LegacyFactsInput, facts: PortfolioFacts, rows: Any[], rowOf: Map<string, Any>, excl: Map<string, string>): DetailFacts {
  const { model, ref, stocks } = input;
  const { nodes } = irrNodes(model, input.scopeKey);
  const benchOfName = new Map<string, string>();
  for (const n of nodes) if (n.level === 4 && n.benchName && !benchOfName.has(String(n.label))) benchOfName.set(String(n.label), String(n.benchName));
  // with an IRR file the page reads a holding's XIRR off the IRR tree (its client's instrument node), as the new
  // dashboard reads it off the IRR file (W-186); without one, the base file's
  const irrOf = new Map<string, Any>();
  let cl = '';
  for (const n of Array.isArray(model.irr) ? model.irr : []) {
    if (n.level === 1) cl = String(n.label).trim().toUpperCase();
    else if (n.level === 4 && !irrOf.has(`${cl}|${n.label}`)) irrOf.set(`${cl}|${n.label}`, n);
  }
  const fundOf = new Map(facts.funds.map((f) => [f.key, f]));
  const holdings: Record<string, HoldingDetail> = {};
  for (const hf of facts.holdings) {
    const h = rowOf.get(hf.id);
    const rec = recordOf(h, ref);
    const prov: Provenance = { sources: [], method: `${METHOD} holding` };
    const fund = hf.fundKey !== null ? fundOf.get(hf.fundKey) : undefined;
    const bn = benchOfName.get(String(h.name));
    const node = irrOf.get(`${String(h.client ?? '').trim().toUpperCase()}|${String(h.name)}`);
    const xirr = node ? num(node.fund) : num(h.xirrFrac), bm = node ? num(node.bench) : num(h.bmxirrFrac), pd = legacyDateIso(h.purchaseDate), days = num(h.days);
    holdings[hf.id] = {
      company: h.directEquity
        ? (h.stockInfo ? (() => { const id = companyIdentity(String(h.name), stocks); return have({ key: id.key, label: id.label, sector: h.stockInfo[1] ? String(h.stockInfo[1]) : null, marketCap: h.stockInfo[0] ? String(h.stockInfo[0]) : null }, 'label', { sources: ['STOCK_INFO'], method: `${METHOD} listed share (stockInfo)` }); })()
          : gap(STATUS.NOT_AVAILABLE, excl.get(h.name) ?? 'Listed stock not found in the reference data'))
        : gap(STATUS.NOT_APPLICABLE, 'not a share held directly'),
      exposure: exposureFrom(h, rec, stocks, excl, dataDatesOf(ref)),
      returns: {
        xirr: xirr !== null ? have(xirr * 100, 'pct', prov) : gap(STATUS.NOT_AVAILABLE, 'the base file gives no XIRR for this holding'),
        bmXirr: bm !== null ? have(bm * 100, 'pct', prov) : gap(STATUS.NOT_AVAILABLE, 'the base file gives no benchmark XIRR for this holding'),
        investedCr: num(h.invCr) !== null ? have(Number(h.invCr), 'cr', prov) : gap(STATUS.NOT_AVAILABLE, 'the base file gives no invested value for this holding'),
        purchaseDate: pd ? have(pd, 'date', prov) : gap(STATUS.NOT_AVAILABLE, 'the base file gives no purchase date for this holding'),
        holdingDays: days !== null ? have(days, 'count', prov) : gap(STATUS.NOT_AVAILABLE, 'the base file gives no holding days for this holding'),
        benchmarkName: bn ? have(bn, 'label', { sources: ['IRR'], method: `${METHOD} IRR tree (the instrument's benchmark)` })
          : fund && fund.perf.kind === 'value' && fund.perf.v.bench ? have(fund.perf.v.bench, 'label', { sources: fund.perf.prov.sources, method: `${METHOD} performance sheet (the fund's group benchmark)` })
            : gap(STATUS.NOT_AVAILABLE, 'neither the IRR file nor the performance sheet names a benchmark for this holding'),
      },
    };
  }
  const funds: Record<string, FundDetail> = {};
  const mgrAsOf = ref.FUND_MGR_META?.asOf;
  for (const f of facts.funds) {
    const h = rowOf.get(f.holdingIds[0]!);
    funds[f.key] = { exposure: exposureFrom(h, recordOf(h, ref), stocks, excl, dataDatesOf(ref)), managers: managersOf(h, ref, mgrAsOf) };
  }
  const profile = profileOf(input.ips);
  return {
    holdings, funds, equity: equityOf(model, stocks), debt: debtOf(model, stocks), notLookedThrough: notLookedOf(model, rows, facts),
    fundHouses: housesOf(model), sleeveReturns: sleevesOf(model, input.scopeKey, rows, facts), profile, ips: ipsOf(input, profile, rows),
  };
}

function managersOf(h: Any, ref: LegacyFactsInput['ref'], asOf: string | undefined): Value<string[]> {
  if (!ref.FUND_MGR) return gap(STATUS.NOT_AVAILABLE, 'the page carries no fund-manager history');
  const g = ref.FUND_MGR[String(h.perfKey ?? '')] as { stints?: Array<{ cur?: boolean; m?: string }> } | undefined;
  const names = [...new Set((g?.stints ?? []).filter((s) => s.cur === true && typeof s.m === 'string' && s.m.trim() !== '').map((s) => s.m!.trim()))].sort();
  if (names.length === 0) return gap(STATUS.NOT_AVAILABLE, g ? 'the history marks no current manager for this scheme' : 'the fund-manager history has no record for this scheme');
  return have(names, 'label', { sources: ['FUND_MGR'], method: `${METHOD} FUND_MGR, the stints marked current`, ...(asOf ? { asOf } : {}) });
}

/** A sleeve's coverage: the value its look-through read over the value routed to it (the Analytics tab's two lists). */
function coverageOf(block: Any): number {
  const fed = (block.funds ?? []).reduce((t: number, f: Any) => t + (Number(f.cmv) || 0), 0);
  // CR-0040 (item 2): gold and silver belong to neither sleeve, so they are in neither base
  const out = (block.excluded ?? []).reduce((t: number, f: Any) => t + (f.commodity === true ? 0 : Number(f.cmv) || 0), 0);
  return fed + out > 0 ? fed / (fed + out) : 0;
}
const linesOf = (all: Any, exp: number, keyOf: (label: string) => string = (l) => l): ExposureLine[] => {
  const seen = new Map<string, number>();
  return Object.keys(all ?? {}).map((label) => ({ label, pct: Number(all[label]) || 0 })).filter((x) => x.pct > 0)
    .sort((a, b) => b.pct - a.pct || byText(a.label, b.label))
    .map((x) => { const k0 = keyOf(x.label); const n = seen.get(k0) ?? 0; seen.set(k0, n + 1); return { key: n === 0 ? k0 : `${k0}#${n}`, label: x.label, pct: x.pct, cr: (x.pct / 100) * exp }; });
};

function equityOf(model: Any, stocks: StockIndex): DetailFacts['equity'] {
  const e = model.equityAnalytics;
  if (!e || !e.hasData) return gap(STATUS.NOT_AVAILABLE, 'the equity look-through matched no holding');
  const exp = Number(e.exposureCr) || 0;
  return have({
    exposureCr: exp, coverage: coverageOf(e), sectors: linesOf(e.allPct?.sectors, exp),
    marketCap: (e.mcap ?? []).map((m: Any) => ({ key: String(m.k), label: String(m.k), pct: Number(m.pct) || 0, cr: ((Number(m.pct) || 0) / 100) * exp })),
    companies: linesOf(e.allPct?.stocks, exp, (l) => companyIdentity(l, stocks).key),
  }, 'cr', { sources: ['EQUITY_ANALYTICS', 'HYBRID_ANALYTICS', 'STOCK_INFO'], method: `${METHOD} equity look-through (equityAnalytics)` });
}

/** CR-0040 (item 3): the high-grade share of the credit exposure, as the new dashboard reads it (engine/lookthrough/ratings.ts, the
 * house rating map): the page's rating labels, each a share of the debt exposure, through the same buckets. Null without the labels. */
const RATING_MAP = parseRatingMap(ratingMapFile);
function highGradeOf(d: Any, exp: number): number | null {
  const all = d.allPct?.ratings;
  if (!all || typeof all !== 'object' || !(exp > 0)) return null;
  const amounts = Object.keys(all).map((k) => ({ key: k, label: k, cr: ((Number(all[k]) || 0) / 100) * exp }));
  if (amounts.length === 0) return null;
  const v = ratingBuckets(amounts, exp, RATING_MAP, { sources: ['DEBT_ANALYTICS', 'HYBRID_ANALYTICS'], method: `${METHOD} rating buckets` }).buckets.find((b) => b.id === 'high-grade')!.pctOfCredit;
  return v.kind === 'value' ? v.v : null;
}

function debtOf(model: Any, stocks: StockIndex): DetailFacts['debt'] {
  const d = model.debtAnalytics;
  if (!d || !d.hasData) return gap(STATUS.NOT_AVAILABLE, 'the debt look-through matched no holding');
  const exp = Number(d.exposureCr) || 0;
  const directCr = Number(d.directBonds?.cr) || 0; // CR-0040 (item 4)
  return have({
    exposureCr: exp, coverage: coverageOf(d), sectors: linesOf(d.allPct?.sectors, exp), issuers: linesOf({ ...d.allPct?.issuers, ...d.allPct?.notIssuers }, exp + directCr, (l) => companyIdentity(l, stocks).key),
    ...(directCr > 0 ? { directBondsCr: directCr } : {}),
    highGradePctOfCredit: highGradeOf(d, exp), ytmPct: num(d.avgYTM), durationYrs: num(d.avgModDur),
  }, 'cr', { sources: ['DEBT_ANALYTICS', 'HYBRID_ANALYTICS'], method: `${METHOD} debt look-through (debtAnalytics)` });
}

function notLookedOf(model: Any, rows: Any[], facts: PortfolioFacts): DetailFacts['notLookedThrough'] {
  const idsOf = new Map<string, string[]>();
  rows.forEach((h, i) => idsOf.set(String(h.name), [...(idsOf.get(String(h.name)) ?? []), facts.holdings[i]!.id]));
  const out = new Map<string, { holdingId: string; cr: number | null; reasons: string[] }>();
  for (const x of [...(model.equityAnalytics?.excluded ?? []), ...(model.debtAnalytics?.excluded ?? [])]) {
    for (const id of idsOf.get(String(x.name)) ?? []) {
      const h = facts.holdings.find((y) => y.id === id)!;
      const cur = out.get(id) ?? { holdingId: id, cr: h.valueCr.kind === 'value' ? h.valueCr.v : null, reasons: [] };
      if (!cur.reasons.includes(String(x.reason))) cur.reasons.push(String(x.reason));
      out.set(id, cur);
    }
  }
  return have([...out.values()].sort((a, b) => byText(a.holdingId, b.holdingId)), 'cr', { sources: [], method: `${METHOD} look-through exclusions (equityAnalytics.excluded, debtAnalytics.excluded)` });
}

/** The AMC tab's rows: shares of the mutual-fund book, the per-AMC cap the tab tests (KI-004; the page's own value, CR-0036). */
function housesOf(model: Any): DetailFacts['fundHouses'] {
  const a = model.amc;
  if (!a || !(Number(a.mfTotal) > 0)) return gap(STATUS.NOT_AVAILABLE, 'the scope holds no mutual fund');
  const ng = a.notGiven && a.notGiven.count ? Number(a.notGiven.cmv ?? a.notGiven.cr ?? 0) || 0 : 0;
  return have({
    capPct: num(a.capPct) ?? FUND_HOUSE_CAP_PCT, bookCr: Number(a.mfTotal), notGivenCr: ng,
    houses: (a.rows ?? []).map((r: Any) => ({ key: String(r.key ?? r.amc), name: String(r.amc), cr: Number(r.cmv) || 0, pct: Number(r.pct) || 0, breach: typeof r.breach === 'boolean' ? r.breach : null })),
  }, 'pct', { sources: [], method: `${METHOD} AMC tab (computeReview amc)` });
}

function sleevesOf(model: Any, scopeKey: string, rows: Any[], facts: PortfolioFacts): DetailFacts['sleeveReturns'] {
  if (!Array.isArray(model.irr) || model.irr.length === 0) return gap(STATUS.NOT_AVAILABLE, 'no IRR file: no sleeve XIRR (holdings\' returns are never averaged into one)');
  const { client, nodes } = irrNodes(model, scopeKey);
  if (client !== null && nodes.length === 0) return gap(STATUS.NOT_AVAILABLE, 'the transactions (IRR) file has no line for this client');
  // W-221 (with W-218's rule): each asset-class node is one client's (the tree runs client, asset class, product,
  // instrument), so the family scope reads every client's nodes, each with its client, as the new dashboard does; a client
  // is keyed by the new dashboard's id for its label (engineScopeKey) and named as the base file names it
  const tree: Any[] = model.irr;
  const subtrees: Array<{ label: string; nodes: Any[] }> = [];
  if (client !== null) subtrees.push({ label: client, nodes });
  else for (let i = 0; i < tree.length; i++) {
    if (tree[i].level !== 1) continue;
    const sub: Any[] = [];
    for (let j = i + 1; j < tree.length && tree[j].level > 1; j++) sub.push(tree[j]);
    subtrees.push({ label: String(tree[i].label), nodes: sub });
  }
  const up = (x: unknown): string => String(x ?? '').trim().toUpperCase();
  const out: SleeveReturn[] = [];
  for (const st of subtrees) {
    const own = rows.find((h) => up(h.client) === up(st.label));
    const label = own ? String(own.client).trim() : st.label.trim();
    const clientId = engineScopeKey(`client:${label}`).slice('client:'.length);
    for (let i = 0; i < st.nodes.length; i++) {
      const n = st.nodes[i];
      if (n.level !== 2) continue;
      const names = new Set<string>();
      for (let j = i + 1; j < st.nodes.length && st.nodes[j].level > 2; j++) if (st.nodes[j].level === 4) names.add(String(st.nodes[j].label));
      const ids = facts.holdings.filter((h, k) => names.has(String(rows[k].name)) && (client !== null || up(rows[k].client) === up(st.label))).map((h) => h.id).sort();
      out.push({ sleeve: String(n.label), xirr: num(n.fund) !== null ? n.fund * 100 : null, bmXirr: num(n.bench) !== null ? n.bench * 100 : null,
        benchmarkName: n.benchName ? String(n.benchName) : null, firstDay: null, lastDay: null, holdingIds: ids, clientId, client: label });
    }
  }
  return have(out, 'pct', { sources: ['IRR'], method: `${METHOD} IRR tree, each client's asset-class nodes` });
}

// ---------------------------------------------------------------------------------------------------------------------
// The IPS table and the cost row, as the page's IPS tab and cost section compute them.

function profileOf(ips: LegacyIps | null | undefined): Value<IpsLimits> {
  if (!ips) return gap(STATUS.NOT_AVAILABLE, 'no IPS profile is chosen for this review');
  const i = ips.profileIdx;
  if (!(i >= 0 && i < ips.profs.length)) return gap(STATUS.NOT_AVAILABLE, 'no IPS profile is chosen for this review');
  const max = (k: string): number | null => { const r = ips.rows.find((x) => x[4] === k); const b = r ? parseIpsRange(r[3][i]!) : null; return b ? b.max : null; };
  const v = { cost: max('portCost'), issuer: max('snIssuer'), sector: max('snSector'), stock: max('snStock'), scheme: max('snScheme'), amc: max('snAMC') };
  if (Object.values(v).some((x) => x === null)) return gap(STATUS.INVALID_SOURCE, 'a limit of the IPS profile table does not read as a number');
  return have<IpsLimits>({ profile: ips.profs[i]!, costCeilingBp: v.cost!, singleIssuerDebtPct: v.issuer!, singleSectorEquityPct: v.sector!, singleStockPct: v.stock!, singleSchemePct: v.scheme!, singleAmcPct: v.amc! },
    'label', { sources: ['IPS_ROWS'], method: `${METHOD} IPS tab (getIPSData), the ${ips.profs[i]} profile's upper bounds (a proxy for the client's own plan)` });
}

const inUnitOf = (v: number, unit: 'pct' | 'bps' | 'yrs'): number => (unit === 'yrs' ? v : unit === 'bps' ? v * 1e4 : v * 100);

/** The IPS table's four allocation rows (Equity, Debt, REITs and InvITs, Commodities: the rows CIO-E2 reads), by the ONE
 * rule both dashboards' IPS tables use (CR-0027, the owner's accepted correction OD-13 and the Moderator's ruling D268),
 * imported from the shared code (engine/ips.ts allocationBasisOf and allocationShares), never copied (W-235, the review's
 * follow-up): each class's market value, plus each Hybrid holding's equity sleeve and its debt sleeve (at most what its
 * equity sleeve leaves); a Hybrid holding with no split on file, and a holding in no class the rows read, on no row (the
 * IPS table states both amounts under it). The sleeves are the ones this page's own IPS tab reads (CR-0027: what the
 * holding added to the look-through's equity and debt exposure, equityAnalytics.sleeveCr and debtAnalytics.sleeveCr by
 * the holding's position in the model's rows), so the CIO pages and the IPS tab of the same scope print the same rows.
 * A class is the holding's asset class as the page reads it (07_engine.js assetLabel); the book is the model's totalCMV.
 * CR-0027 round 4 (the owner's rulings of 22 Dec 2026): an arbitrage fund (engine/ips.ts isArbitrageFund, on the page's own
 * category and name) counts on the Debt row; this page's data states no fund's hedge (the vendor's short legs are read by
 * the new dashboard only, KI-541), so each counts whole, as this page's IPS tab counts it.
 * A fraction of the book each; with no book, no row (a named gap). */
export const ALLOCATION_KEYS: readonly string[] = ['effEq', 'effDebt', 'reit', 'commodity'];
export function allocationRows(model: Any): { actuals: Record<string, number>; why: null } | { actuals: null; why: string } {
  const total = num(model.totalCMV);
  if (total === null || !(total > 0)) return { actuals: null, why: 'the book has no market value' };
  const all: Any[] = Array.isArray(model.holdings) ? model.holdings : [];
  const eqSl: Any[] = (model.equityAnalytics && model.equityAnalytics.sleeveCr) || [], dbSl: Any[] = (model.debtAnalytics && model.debtAnalytics.sleeveCr) || [];
  const cls: Record<string, number> = { Equity: 0, Debt: 0, Hybrid: 0, 'REITs/InvITs': 0, Commodity: 0 };
  const splits: HybridSplit[] = [];
  const arbitrage: ArbitrageFund[] = [];
  all.forEach((h, i) => {
    const v = num(h.cmvCr) ?? 0, a = String(h.asset ?? '');
    if (IPS_CLASSES.has(a)) cls[a]! += v;
    if (ARBITRAGE_CLASSES.has(a) && isArbitrageFund(h.category ? String(h.category) : null, String(h.name ?? ''))) {
      arbitrage.push({ cls: a as ArbitrageFund['cls'], cmv: v, unhedgedEquityPct: null });
      return;
    }
    if (a !== 'Hybrid') return;
    const he = num(eqSl[i]) ?? 0, hd = num(dbSl[i]) ?? 0;
    // a sleeve is the share of the holding's value the look-through read for it; none on file: null
    splits.push({ cmv: v, equityPct: he > 0 && v > 0 ? (he / v) * 100 : null, debtPct: hd > 0 && v > 0 ? (hd / v) * 100 : null });
  });
  const sh = allocationShares(allocationBasisOf({ eqCMV: cls.Equity!, debtCMV: cls.Debt!, reitCMV: cls['REITs/InvITs']!, commodityCMV: cls.Commodity! }, splits, arbitrage), total);
  return { actuals: { effEq: sh.effEq, effDebt: sh.effDebt, reit: sh.reit, commodity: sh.commodity }, why: null };
}

function ipsOf(input: LegacyFactsInput, profile: Value<IpsLimits>, rows: Any[]): Value<IpsFacts> {
  const ips = input.ips;
  if (profile.kind === 'missing' || !ips) return profile.kind === 'missing' ? profile : gap(STATUS.NOT_AVAILABLE, 'no IPS profile is chosen for this review');
  const i = ips.profileIdx;
  const cost = costOf(input, rows);
  // W-247 (KI-544): the Single Scheme row's line as the IPS tab reads it (the largest scheme, its holdings added), never the largest row
  const sl = ips.schemeLine && typeof ips.schemeLine.name === 'string' ? ips.schemeLine : null;
  const alloc = allocationRows(input.model);
  const out: IpsRowFact[] = ips.rows.map((r) => {
    const band = r[3][i]!, unit = r[5], key = r[4];
    const b = parseIpsRange(band);
    if (ALLOCATION_KEYS.includes(key) && unit === 'pct') {
      const a = alloc.actuals ? alloc.actuals[key]! : null;
      const dev = a === null ? null : ipsDeviation(a, band, unit);
      return { key, particulars: r[2], band, min: b?.min ?? 0, max: b?.max ?? 0, unit, actual: a === null ? null : inUnitOf(a, unit), why: alloc.why,
        breach: dev !== null && dev !== 0, deviation: dev };
    }
    // the IPS tab reads the family's cost (window.__PORT_COST_FULL) whatever model it is given: a client's row is that
    // client's cost, from the cost section's own ratios on the client's holdings; without them the row is not read
    const raw = key === 'portCost' && input.scopeKey !== 'family' ? (cost ? cost.bp / 1e4 : null) : ips.actuals[key];
    const actual = raw === null || raw === undefined || !Number.isFinite(raw) ? null : inUnitOf(raw, unit);
    // the IPS tab's rule (getDeviation), one rule of both dashboards (engine/ips.ts ipsDeviation): the cost row on the cost at four
    // decimals of a basis point (W-251, D273), a share row on the share at four decimals of a percentage point (KI-550, D274,
    // D280); the years row inside its band on the value as computed, beyond it the signed distance
    const dev = actual === null || !b ? null : unit !== 'yrs' ? ipsDeviation(raw as number, band, unit)
      : actual >= b.min && actual <= b.max ? 0 : actual < b.min ? actual - b.min : actual - b.max;
    return { key, particulars: r[2], band, min: b?.min ?? 0, max: b?.max ?? 0, unit, actual, why: actual === null ? 'the IPS tab prints "--" for this row' : null,
      breach: dev !== null && dev !== 0, deviation: dev, ...(key === 'snScheme' ? { subject: sl ? sl.name : null, subjectHoldings: sl ? sl.holdings.length : null } : {}) };
  });
  return have<IpsFacts>({ profile: ips.profs[i]!, rows: out, cost }, 'label',
    { sources: ['IPS_ROWS', 'MF_ER_TABLE'], method: `${METHOD} IPS tab (getIPSData) on the scope` });
}

/**
 * The cost row of the scope from the cost section's own schemes and ratios (window.__COST_DATA), split by where each ratio
 * comes from: the Expense Ratio file or the analyst (disclosed), the cost section's PMS 1.5% and AIF 2.5% (assumed), shares,
 * bonds and gold bonds at no fee, funds with no ratio (nil). Null when the section prices a fund at a ratio of neither kind
 * (a monitor's all-in ratio or a SEBI category estimate, OD-9): such a figure is never presented as disclosed, so the CIO
 * page then reads the disclosed ratios only (CIO-H2).
 */
function costOf(input: LegacyFactsInput, rows: Any[]): IpsCostFact | null {
  const c = input.cost;
  if (!c || c.dist) return null;
  const er = input.erTable ? erLookup(input.erTable) : null;
  const byName = new Map(c.schemes.map((s) => [s.name, s]));
  const cmvOf = new Map<string, number>();
  const prodOf = new Map<string, string>();
  for (const h of rows) { cmvOf.set(String(h.name), (cmvOf.get(String(h.name)) ?? 0) + (Number(h.cmvCr) || 0)); prodOf.set(String(h.name), String(h.product ?? '')); }
  const book = [...cmvOf.values()].reduce((t, x) => t + x, 0);
  if (!(book > 0)) return null;
  let disclosedBp = 0, disclosedCr = 0, noFeeCr = 0, nilCr = 0;
  const assumed = { PMS: { cr: 0, bp: 0 }, AIF: { cr: 0, bp: 0 } };
  const groups = new Set<string>();
  const notCounted = { PMS: 0, AIF: 0 };
  let total = 0;
  /* CR-0036: the contributions are shares of the value that has a ratio, as the cost section's (engine/cost.ts) */
  const pricedCr = [...cmvOf].reduce((t, [name, cr]) => t + (byName.get(name)?.er == null ? 0 : cr), 0);
  for (const [name, cr] of cmvOf) {
    const s = byName.get(name);
    if (!s) return null;
    const wt = pricedCr > 0 ? cr / pricedCr : 0;
    if (s.er === null || s.er === undefined) {
      const pr = prodOf.get(name) ?? '';
      if (/\bpms\b|portfolio management/i.test(pr)) notCounted.PMS += cr; else if (/\baif\b|alternative/i.test(pr)) notCounted.AIF += cr; else nilCr += cr;
      continue;
    }
    total += s.er * wt;
    if (s.er === 0) { noFeeCr += cr; continue; }
    const analyst = c.overrides && Object.prototype.hasOwnProperty.call(c.overrides, name);
    if (analyst) { disclosedBp += s.er * wt * 1e4; disclosedCr += cr; groups.add(s.perfSrc); continue; }
    if (s.perfSrc === 'PMS' && s.er === 0.015) { assumed.PMS.cr += cr; assumed.PMS.bp += s.er * wt * 1e4; continue; }
    if ((s.perfSrc === 'AIF' || s.perfSrc === 'Other') && s.er === 0.025) { assumed.AIF.cr += cr; assumed.AIF.bp += s.er * wt * 1e4; continue; }
    const key = rows.find((h) => String(h.name) === name)?.perfKey;
    const file = planRatios(er ? er.rowFor(name, key ? String(key) : null) : null, key ? String(key) : null)[heldPlanOf(name) === 'direct' ? 'd' : 'r']; // the section's own lookup
    if (typeof file === 'number' && Math.abs(file - s.er) < 1e-12) { disclosedBp += s.er * wt * 1e4; disclosedCr += cr; groups.add(s.perfSrc); continue; }
    return null;
  }
  const GROUP_WORD: Record<string, string> = { MF: 'mutual funds', SIF: 'SIFs', PMS: 'PMS', AIF: 'AIF', Other: 'other holdings' };
  const ORDER = ['MF', 'SIF', 'PMS', 'AIF', 'Other'];
  const full = input.scopeKey === 'family' && typeof c.fullWtdSum === 'number' ? c.fullWtdSum : total;
  return {
    bookCr: book, pricedCr, bp: full * 1e4, disclosed: { bp: disclosedBp, cr: disclosedCr },
    assumed: (['PMS', 'AIF'] as const).map((g) => ({ group: g, cr: assumed[g].cr, feeBp: g === 'PMS' ? 150 : 250, bp: assumed[g].bp })).filter((x) => x.cr > 0),
    noFeeCr, blankCr: nilCr + notCounted.PMS + notCounted.AIF,
    disclosedGroups: [...groups].sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).map((g) => GROUP_WORD[g] ?? g), nilFundCr: nilCr,
    notCounted: (['PMS', 'AIF'] as const).map((g) => ({ group: g, cr: notCounted[g] })).filter((x) => x.cr > 0),
  };
}
