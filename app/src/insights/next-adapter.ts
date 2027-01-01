// The new dashboard's adapter (W-198; BUILD-PLAN section 1): one scope's Review holdings and engine results, copied into
// PortfolioFacts. Like the observation adapter (observations/adapter.ts) it COPIES: values, look-through company lists,
// the overlap matrix, the fund houses and the returns rows are the engines' own; nothing is summed except a fund's value
// over its holdings, and nothing is computed twice. What an engine does not give stays a MissingValue with its reason.
//
// Sources: the scope's holdings (ScopeBasis.holdingIds) and their look-through records (ReviewLookthrough.holdings); the
// overlap (OverlapResult); the fund houses (AmcConcentration.houses); the expense ratios (the Expense Ratio file, read as the
// cost engine reads it: engine/cost.ts erLookup, base ratios only, OD-9); the returns rows (PortfolioQuants funds, as the
// observation adapter's fundRowOut writes them); the reading inputs (the analyst's Screener pack, keyed by scheme).
// Rules the engines own and that are reused here: the passive word test (index-proxy.ts isPassiveName; a fund of funds is
// not known, W-71b), the plan word test (match/rekey.ts isDirectKey), the scheme name key (match/normalize.ts nameKey,
// which drops plan and option words).

import type { Holding } from '../model/holding.ts';
import type { HoldingLookthrough, ScopeLookthrough } from '../model/lookthrough.ts';
import type { PortfolioQuants } from '../model/returns.ts';
import { STATUS } from '../model/status.ts';
import type { MissingValue, Provenance, Unit, Value } from '../model/value.ts';
import { dayToIso } from '../engine/dates.ts';
import { erLookup, planRatios, type ErTable } from '../engine/cost.ts';
import { isFundOfFundsName, isPassiveName } from '../engine/lookthrough/index-proxy.ts';
import { isTrackerFundOfFunds } from '../engine/returns/own-index.ts';
import { exclusionReason } from '../engine/lookthrough/provider.ts';
import { isDirectKey } from '../engine/match/rekey.ts';
import { nameKey } from '../engine/match/normalize.ts';
import { fundRowOut } from '../observations/adapter.ts';
import type { CompanyLine, FundFact, HoldingFact, OverlapPairFact, PlanHeld, PortfolioFacts, ProductKind } from './facts.ts';
import { FACTS_SCHEMA } from './facts.ts';
// W-199 (part 2)
import type { LookthroughSeries } from '../model/lookthrough.ts';
import type { ScopeReturns } from '../model/returns.ts';
import { companyIdentity, type StockIndex } from '../engine/lookthrough/company.ts';
import { IPS_PROFILES, IPS_ROWS, inUnit, ipsActuals, ipsDeviation } from '../engine/ips.ts';
// W-241 (CR-0025): the limits and bands are the IPS section's own, the chosen profile with the analyst's values on top
import { NO_IPS_OVERRIDES, resolveIps, type IpsOverrides, type ResolvedIps } from '../engine/ips-profiles.ts';
import type { DetailFacts, ExposureFacts, ExposureLine, FundDetail, HoldingDetail, IpsCostFact, IpsFacts, IpsLimits, IpsRowFact, SleeveReturn, WeightLine } from './facts.ts';
// W-205 (D243.1): the IPS table's own computation for the scope
import { AIF_DEFAULT, GROUP_ORDER, PMS_DEFAULT, bookCost, type CostChoice, type CostScheme } from '../engine/cost.ts';
import { computeTotals } from '../engine/aggregate/totals.ts';
import { computeAssetAllocation, computeLiquidity } from '../engine/aggregate/allocation.ts';

const METHOD = 'insights next adapter: copied from';

/** The reading inputs of one scheme from the analyst's Screener pack (D-026: kept in the browser, never published). */
export type ReadingInput = { rank?: { rank: number; of: number }; alpha3y?: number; rolling3y?: number };

export type NextFactsInput = {
  scope: ScopeLookthrough;
  /** The review's holdings (Review.holdings); the scope's are taken by ScopeBasis.holdingIds. */
  holdings: readonly Holding[];
  /** ReviewLookthrough.holdings. */
  lookthrough: readonly HoldingLookthrough[];
  /** The review's as-on date, ISO. */
  asOf: string;
  erTable?: ErTable | null; erAsOf?: string; noErWhy?: string;
  quants?: PortfolioQuants; noQuantsWhy?: string;
  /** By scheme key (the holding's matcher key, Holding.instrument.vendorKey). */
  readings?: ReadonlyMap<string, ReadingInput>; readingsAsOf?: string; noReadingsWhy?: string;
};

const gap = (status: MissingValue['status'], reason: string): MissingValue => ({ kind: 'missing', status, reason });
function have<T>(v: T, unit: Unit, prov: Provenance): Value<T> {
  return { kind: 'value', v, unit, prov };
}

const PRODUCT_CLASSES: Readonly<Record<string, ProductKind>> = { MF: 'MF', ETF: 'ETF', SIF: 'SIF', PMS: 'PMS', AIF: 'AIF', EQUITY: 'EQUITY', BOND: 'BOND', OTHER: 'OTHER' };

/** The product: the matcher's class; for a holding the matcher did not resolve, the base file's product label as a proxy. */
function productOf(h: Holding): Value<ProductKind> {
  const pc = h.instrument?.productClass;
  if (pc && h.instrument!.resolution.confidence !== 'unmatched') return have(PRODUCT_CLASSES[pc]!, 'label', { sources: [], method: `${METHOD} the matcher's product class` });
  const label = (h.productLabel ?? '').toLowerCase();
  const byLabel: ProductKind | null = /\bpms\b|portfolio management/.test(label) ? 'PMS' : /\baif\b|alternative/.test(label) ? 'AIF'
    : /mutual/.test(label) ? 'MF' : /direct equity|\bshares?\b|\bstocks?\b|\bequity\b/.test(label) ? 'EQUITY' : /bond|ncd|debenture/.test(label) ? 'BOND' : null;
  return byLabel !== null
    ? have(byLabel, 'label', { sources: [], method: 'insights next adapter: the base file\'s product label (the matcher did not resolve the holding)' })
    : gap(STATUS.NOT_AVAILABLE, 'the matcher did not resolve the holding and its product label names no product');
}

const FUND_PRODUCTS: ReadonlySet<ProductKind> = new Set(['MF', 'ETF', 'SIF', 'PMS', 'AIF']);

/** A fund of funds by its name: FoF, FOF, Fund of Fund(s). */
export const FUND_OF_FUNDS = /\bfofs?\b|fund\s+of\s+funds?\b/i;

/** The plan held, from the instrument name (a proxy: the base file has no plan column). */
export function planOf(h: Pick<Holding, 'instrumentName'>, product: Value<ProductKind>): Value<PlanHeld> {
  if (product.kind === 'missing' || (product.v !== 'MF' && product.v !== 'SIF')) return gap(STATUS.NOT_APPLICABLE, 'not a mutual fund: no plan');
  // W-205 round 3 (review V-195, open question 1): a fund of funds is a mutual fund with Regular and Direct plans whatever else
  // its name says ("Quantum Nifty 50 ETF FOF-Reg(G)"); only a real exchange-traded fund (ETF or BeES, no fund-of-funds word)
  // has one plan
  if (!FUND_OF_FUNDS.test(h.instrumentName) && /\betfs?\b|\bbees\b|exchange traded/i.test(h.instrumentName)) return gap(STATUS.NOT_APPLICABLE, 'an exchange-traded fund has one plan');
  const prov = { sources: [], method: 'insights next adapter: the plan word of the instrument name (match/rekey.ts isDirectKey)' };
  if (isDirectKey(h.instrumentName)) return have<PlanHeld>('direct', 'label', prov);
  if (/\bregular\b|-reg\(|\breg\b/i.test(h.instrumentName)) return have<PlanHeld>('regular', 'label', prov);
  return gap(STATUS.NOT_AVAILABLE, 'the instrument name does not state the plan');
}

const OVERSEAS = /\b(global|international|overseas|world|us|u\.s\.|nasdaq|s&p 500|emerging markets?|greater china|japan|europe)\b/i;

const isoOf = (v: Value<number>): string | undefined => (v.kind === 'value' ? dayToIso(v.v) : undefined);
const same = <T>(xs: readonly T[]): T | null => (xs.length > 0 && xs.every((x) => x === xs[0]) ? xs[0]! : null);

/** PortfolioFacts of one scope of the new dashboard. Pure: the same inputs give the same facts. */
export function nextFactsOf(input: NextFactsInput): PortfolioFacts {
  const { scope, asOf } = input;
  const inScope = new Set<string>(scope.basis.holdingIds);
  const holdings = input.holdings.filter((h) => inScope.has(h.id) && h.inclusion.status === 'included');
  const lt = new Map(input.lookthrough.map((x) => [x.holdingId as string, x]));
  const overlapFundOf = new Map<string, (typeof scope.overlap.funds)[number]>();
  for (const f of scope.overlap.funds) for (const id of f.holdingIds) overlapFundOf.set(id, f);
  const houseOf = new Map<string, string>();
  for (const a of scope.amc.houses) for (const id of a.holdingIds) houseOf.set(id, a.name);

  const fundKeyOf = (h: Holding, product: Value<ProductKind>): string | null => {
    const o = overlapFundOf.get(h.id);
    if (o) return o.sourceKey;
    const isFund = product.kind === 'value' ? FUND_PRODUCTS.has(product.v) : false;
    if (!isFund) return null;
    const rec = lt.get(h.id);
    if (rec && rec.sourceKey !== null && rec.provider !== 'none' && rec.provider !== 'direct-equity') return rec.sourceKey;
    return h.instrument?.vendorKey ?? `name:${h.instrumentName}`;
  };

  const hf: HoldingFact[] = holdings.map((h) => {
    const product = productOf(h);
    return {
      id: h.id, name: h.instrumentName, fundKey: fundKeyOf(h, product), schemeKey: nameKey(h.instrumentName) || h.instrumentName,
      assetClass: h.assetClass, product, plan: planOf(h, product), category: h.categoryLabel, fundHouse: houseOf.get(h.id) ?? h.amcLabel,
      distributor: h.distributorLabel, client: h.clientLabel, valueCr: h.cmv,
    };
  });

  const byFund = new Map<string, HoldingFact[]>();
  for (const h of hf) if (h.fundKey !== null) byFund.set(h.fundKey, [...(byFund.get(h.fundKey) ?? []), h]);
  const er = input.erTable ? erLookup(input.erTable) : null;
  const holdingById = new Map(holdings.map((h) => [h.id as string, h]));

  const funds: FundFact[] = [...byFund.entries()].map(([key, hs]) => {
    const first = holdingById.get(hs[0]!.id)!;
    const rec = lt.get(first.id);
    const o = overlapFundOf.get(first.id);
    const label = o?.label ?? first.instrumentName;
    const values = hs.map((h) => h.valueCr);
    const missingValue = values.find((v): v is MissingValue => v.kind === 'missing');
    const valueCr: Value<number> = missingValue
      ? gap(missingValue.status, `a holding of the fund has no value: ${missingValue.reason}`)
      : have(Math.round(values.reduce((t, v) => t + (v as { v: number }).v, 0) * 1e9) / 1e9, 'cr', { sources: [], method: `${METHOD} Holding.cmv, summed over the fund's holdings` });
    const category = same(hs.map((h) => (h.category ?? '').trim().toLowerCase().replace(/\s+/g, ' '))) !== null ? (hs[0]!.category?.trim() || null) : null;
    const product = hs[0]!.product;
    const passive = isTrackerFundOfFunds(category, label) || (isFundOfFundsName(label) || isFundOfFundsName(category) ? null : isPassiveName(category) || isPassiveName(label));
    const hybrid = o?.hybrid ?? (rec ? rec.expected.includes('equity') && rec.expected.includes('debt') : false);
    const satellite = hs.some((h) => h.assetClass === 'Commodity') || isFundOfFundsName(label) || OVERSEAS.test(label) || OVERSEAS.test(category ?? '')
      || (rec?.exclusions.some((x) => x.code === 'commodity' || x.code === 'fund-of-funds') ?? false);
    return {
      key, label, holdingIds: hs.map((h) => h.id), valueCr, product, assetClass: same(hs.map((h) => h.assetClass)), category,
      fundHouse: same(hs.map((h) => h.fundHouse)), passive, hybrid, satellite,
      companies: companiesOf(rec), ter: terOf(first, product, er, input), perf: perfOf(hs, input), reading: readingOf(first, input),
    };
  }).sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));

  return {
    schema: FACTS_SCHEMA, scopeKey: scope.basis.key, asOf, totalValueCr: scope.basis.cmv, holdings: hf, funds,
    overlap: overlapOf(scope), equityPositions: positionsOf(scope),
  };
}

function companiesOf(rec: HoldingLookthrough | undefined): Value<CompanyLine[]> {
  if (!rec) return gap(STATUS.NOT_AVAILABLE, 'the holding has no look-through record');
  if (rec.provider === 'direct-equity') return gap(STATUS.NOT_APPLICABLE, 'a share held directly: no company list');
  const lines = (rec.equity?.companies ?? []).filter((c) => c.pct > 0).map((c) => ({ key: c.key, label: c.label, pct: c.pct }));
  if (lines.length === 0) {
    const e = rec.exclusions.find((x) => x.sleeve === 'equity');
    return gap(STATUS.NOT_AVAILABLE, e ? exclusionReason(e.code, e.sleeve, e.detail) : 'the look-through names no company for this fund');
  }
  const prov: Provenance = { sources: rec.resolvedPct.prov?.sources ?? [], method: `${METHOD} HoldingLookthrough.equity.companies (${rec.provider})` };
  const iso = isoOf(rec.asOn);
  if (iso) prov.asOf = iso;
  return have(lines, 'pct', prov);
}

function terOf(h: Holding, product: Value<ProductKind>, er: ReturnType<typeof erLookup> | null, input: NextFactsInput): FundFact['ter'] {
  if (product.kind === 'missing' || !(product.v === 'MF' || product.v === 'SIF' || product.v === 'ETF')) {
    const m = gap(STATUS.NOT_APPLICABLE, 'no expense ratio file for this product (PMS and AIF fee terms are an input not yet supplied)');
    return { regular: m, direct: m };
  }
  if (er === null) {
    const m = gap(STATUS.NOT_AVAILABLE, input.noErWhy ?? 'the caller passed no Expense Ratio file to the adapter');
    return { regular: m, direct: m };
  }
  const key = h.instrument?.vendorKey;
  const row = planRatios(er.rowFor(h.instrumentName, key), key);
  const prov: Provenance = { sources: ['MF_ER_TABLE'], method: `${METHOD} the Expense Ratio file (engine/cost.ts erLookup), base ratio in basis points` };
  if (input.erAsOf) prov.asOf = input.erAsOf;
  const one = (x: number | null | undefined, plan: string): Value<number> => (typeof x === 'number' && Number.isFinite(x)
    ? have(Math.round(x * 1e4 * 1e6) / 1e6, 'bp', prov)
    : gap(STATUS.NOT_AVAILABLE, `the Expense Ratio file gives no ${plan} base ratio for this scheme`));
  return { regular: one(row.r, 'Regular'), direct: one(row.d, 'Direct') };
}

function perfOf(hs: readonly HoldingFact[], input: NextFactsInput): FundFact['perf'] {
  const q = input.quants;
  if (!q) return gap(STATUS.NOT_AVAILABLE, input.noQuantsWhy ?? 'the caller passed no returns results (engine/returns) to the adapter');
  const ids = new Set(hs.map((h) => h.id));
  const hits = q.funds.filter((f) => f.holdingIds.some((id) => ids.has(id)));
  if (hits.length === 0) return gap(STATUS.NOT_AVAILABLE, 'the returns engine has no row for this fund');
  // two plans of one record are two rows: the one holding the larger value is read (the plan of most of the money)
  const v = (f: (typeof hits)[number]): number => (f.valueCr.kind === 'value' ? f.valueCr.v : 0);
  const best = [...hits].sort((a, b) => v(b) - v(a) || (a.key < b.key ? -1 : 1))[0]!;
  const prov: Provenance = { sources: ['MF_PERF', 'BENCH_RET'], method: `${METHOD} PortfolioQuants.funds (observations/adapter.ts fundRowOut)` };
  const iso = best.asOn.kind === 'value' ? dayToIso(best.asOn.v) : undefined;
  if (iso) prov.asOf = iso;
  return have(fundRowOut(best), 'pct', prov);
}

function readingOf(h: Holding, input: NextFactsInput): FundFact['reading'] {
  const why = input.readings ? 'the analyst\'s pack has no figure for this scheme' : input.noReadingsWhy ?? 'the analyst\'s Screener pack is not loaded';
  const r = input.readings?.get(h.instrument?.vendorKey ?? '');
  const prov: Provenance = { sources: ['screener-pack'], method: `${METHOD} the analyst's Screener pack (an input of the reading only, D-026)` };
  if (input.readingsAsOf) prov.asOf = input.readingsAsOf;
  const num = (x: number | undefined, unit: 'pct'): Value<number> => (typeof x === 'number' && Number.isFinite(x) ? have(x, unit, prov) : gap(STATUS.NOT_AVAILABLE, why));
  return {
    rank: r?.rank && r.rank.of > 0 ? have(r.rank, 'count', prov) : gap(STATUS.NOT_AVAILABLE, why),
    alpha3y: num(r?.alpha3y, 'pct'), rolling3y: num(r?.rolling3y, 'pct'),
  };
}

function overlapOf(scope: ScopeLookthrough): Value<OverlapPairFact[]> {
  const o = scope.overlap;
  if (o.unavailable !== null) return o.unavailable;
  const bad = o.pairs.find((p) => p.pct.kind === 'missing');
  if (bad && bad.pct.kind === 'missing') return gap(bad.pct.status, `OverlapResult.pairs, a pair's figure: ${bad.pct.reason}`);
  const key = (i: number): string => o.funds[i]!.sourceKey;
  const pairs = o.pairs.map((p) => ({ a: key(p.a), b: key(p.b), pct: (p.pct as { v: number }).v, commonCompanies: p.commonCompanies }));
  const sources = [...new Set(o.pairs.flatMap((p) => p.pct.prov?.sources ?? []))];
  const iso = [...new Set(o.funds.map((f) => isoOf(f.asOn)).filter((x): x is string => x !== undefined))].sort()[0];
  return have(pairs, 'pct', { sources, method: `${METHOD} OverlapResult.pairs (engine/overlap.ts)`, ...(iso ? { asOf: iso } : {}) });
}

function positionsOf(scope: ScopeLookthrough): Value<{ total: number; unique: number }> {
  const p = scope.equity.positions;
  if (p.total.kind === 'missing') return p.total;
  if (p.unique.kind === 'missing') return p.unique;
  return have({ total: p.total.v, unique: p.unique.v }, 'count', { sources: [], method: `${METHOD} EquityLookthrough.positions` });
}

// ---------------------------------------------------------------------------------------------------------------------
// W-199 (part 2): the detail facts, copied the same way. Each holding's own look-through record (sleeves, sectors, market
// caps, debt issuers, sectors and ratings), a direct share's company, its own returns (Holding.xirr, bmXirr, invested,
// dates), the benchmark's name (the IRR file's instrument node, else the fund's returns row); the scope's equity and debt
// blocks, the not-looked-through holdings and the fund houses (ScopeLookthrough); the managers the fund-manager history
// marks current (FUND_MGR, keyed as the AI Analyst reads it, by the matcher's key); the IRR file's asset-class nodes; the
// IPS profile's limits (engine/ips-profiles.ts resolveIps, as the IPS section reads them: W-241). A debt issuer's key is the company identity of its name
// (engine/lookthrough/company.ts companyIdentity with the stock index), so a share and the same company's paper meet.

export type NextDetailInput = NextFactsInput & {
  /** The look-through context's stock index (LookthroughContext.stocks); without it issuers are keyed by name only. */
  stocks?: StockIndex;
  /** FUND_MGR as embedded, and its as-on date. */
  fundManagers?: Readonly<Record<string, unknown>> | null; fundManagersAsOf?: string; noManagersWhy?: string;
  /** The scope's returns from the IRR file (engine/returns/scope.ts computeScopeReturns). */
  scopeReturns?: ScopeReturns | null; noScopeReturnsWhy?: string;
  /** CR-0087: the holdings that have their transactions in common with another (engine/returns/sleeve-xirr.ts sharedFlowHoldings). */
  sharedReturns?: ReadonlySet<string>;
  /** The IPS profile chosen (index of IPS_PROFILES); absent: no profile. */
  ipsProfile?: number | null; noProfileWhy?: string;
  /** W-241 (CR-0025): the analyst's own values over the profile, as section 2 and slide C-12 read them; absent: none. */
  ipsOverrides?: IpsOverrides;
  /** W-205: the cost section's choice (plan, the analyst's ratios); absent: Regular, none. The IPS cost row reads it. */
  costChoice?: CostChoice;
};

const NO_STOCKS: StockIndex = new Map();
const D_METHOD = 'insights next adapter (part 2): copied from';

function weightLines(rows: ReadonlyArray<{ label: string; pct: number }>, keyOf: (label: string) => string = (l) => l): WeightLine[] {
  return rows.map((r) => ({ key: keyOf(r.label), label: r.label, pct: r.pct }));
}

function exposureFrom(rec: HoldingLookthrough | undefined, stocks: StockIndex): ExposureFacts {
  const why = !rec ? 'the holding has no look-through record'
    : rec.exclusions.length > 0 ? exclusionReason(rec.exclusions[0]!.code, rec.exclusions[0]!.sleeve, rec.exclusions[0]!.detail) : 'the look-through gives no sleeve for this holding';
  // CR-0040 (item 4): a bond held directly with no record: its issuer is in its name, its rating and sector are not known
  if (rec && rec.bondIssuer !== undefined) {
    const m = gap(STATUS.NOT_AVAILABLE, why);
    const p: Provenance = { sources: [], method: `${D_METHOD} HoldingLookthrough.bondIssuer (the issuer in the bond's name)` };
    return { sleeves: have({ equityPct: 0, debtPct: 100, hedgedPct: 0 }, 'pct', p), sectors: m, marketCap: m, debtSectors: m, ratings: m,
      issuers: have([{ key: companyIdentity(rec.bondIssuer, stocks).key, label: rec.bondIssuer, pct: 100 }], 'pct', p) };
  }
  if (!rec || (rec.equity === null && rec.debt === null)) {
    const m = gap(STATUS.NOT_AVAILABLE, why);
    return { sleeves: m, sectors: m, marketCap: m, issuers: m, debtSectors: m, ratings: m };
  }
  const prov: Provenance = { sources: rec.resolvedPct.kind === 'value' ? rec.resolvedPct.prov.sources : [], method: `${D_METHOD} HoldingLookthrough (${rec.provider})` };
  const iso = isoOf(rec.asOn);
  if (iso) prov.asOf = iso;
  const noEq = gap(STATUS.NOT_AVAILABLE, rec.exclusions.find((x) => x.sleeve === 'equity') ? why : 'the holding has no equity sleeve');
  const noDebt = gap(STATUS.NOT_AVAILABLE, rec.exclusions.find((x) => x.sleeve === 'debt') ? why : 'the holding has no debt sleeve');
  const e = rec.equity;
  const d = rec.debt;
  return {
    sleeves: have({ equityPct: e?.weightPct ?? 0, debtPct: d?.weightPct ?? 0, hedgedPct: e?.hedgedPct ?? 0 }, 'pct', prov),
    sectors: e ? have(weightLines(e.sectors), 'pct', prov) : noEq,
    marketCap: e ? have(weightLines(e.marketCap), 'pct', prov) : noEq,
    issuers: d && d.issuers.length > 0 ? have(weightLines(d.issuers, (l) => companyIdentity(l, stocks).key), 'pct', prov) : d ? gap(STATUS.NOT_AVAILABLE, 'the debt record lists no issuer') : noDebt,
    debtSectors: d ? have(weightLines(d.sectors), 'pct', prov) : noDebt,
    ratings: d ? have(weightLines(d.ratings), 'pct', prov) : noDebt,
  };
}

const series = (s: LookthroughSeries): ExposureLine[] => s.lines.filter((l) => l.kind === 'component' && l.cr.kind === 'value' && l.pct.kind === 'value')
  .map((l) => ({ key: l.key, label: l.label, cr: (l.cr as { v: number }).v, pct: (l.pct as { v: number }).v }));

const byPct = (xs: ExposureLine[]): ExposureLine[] => xs.sort((a, b) => b.pct - a.pct);

function managersOf(h: Holding, input: NextDetailInput): Value<string[]> {
  if (!input.fundManagers) return gap(STATUS.NOT_AVAILABLE, input.noManagersWhy ?? 'the caller passed no fund-manager history');
  const g = input.fundManagers[h.instrument?.vendorKey ?? ''] as { stints?: Array<{ cur?: boolean; m?: string }> } | undefined;
  const names = [...new Set((g?.stints ?? []).filter((s) => s.cur === true && typeof s.m === 'string' && s.m.trim() !== '').map((s) => s.m!.trim()))].sort();
  if (names.length === 0) return gap(STATUS.NOT_AVAILABLE, g ? 'the history marks no current manager for this scheme' : 'the fund-manager history has no record for this scheme');
  return have(names, 'label', { sources: ['FUND_MGR'], method: `${D_METHOD} FUND_MGR, the stints marked current`, ...(input.fundManagersAsOf ? { asOf: input.fundManagersAsOf } : {}) });
}

/** W-241: the profile's name as the CIO sentences write it ("the {profile} profile's ceiling"): the bare name, or, once the
 * analyst has changed a value of it for the family, the name with "(adjusted by the analyst)", so a sentence never gives the
 * analyst's own band as the house profile's (section 2 and slide C-12 say "<name> profile, adjusted by the analyst"). */
export const ipsProfileWord = (r: ResolvedIps): string => (r.adjusted ? `${r.name} (adjusted by the analyst)` : r.name);

function profileFrom(input: NextDetailInput): Value<IpsLimits> {
  const i = input.ipsProfile;
  if (i === undefined || i === null || !(i >= 0 && i < IPS_PROFILES.length)) return gap(STATUS.NOT_AVAILABLE, input.noProfileWhy ?? 'no IPS profile is chosen for this review');
  const res = resolveIps(i, input.ipsOverrides ?? NO_IPS_OVERRIDES);
  const max = (k: string): number | null => { const r = IPS_ROWS.find((x) => x[4] === k); return r ? res.limits[r[4]].max : null; };
  const v = { cost: max('portCost'), issuer: max('snIssuer'), sector: max('snSector'), stock: max('snStock'), scheme: max('snScheme'), amc: max('snAMC') };
  if (Object.values(v).some((x) => x === null)) return gap(STATUS.INVALID_SOURCE, 'a limit of the IPS profile table does not read as a number');
  return have<IpsLimits>({ profile: ipsProfileWord(res), costCeilingBp: v.cost!, singleIssuerDebtPct: v.issuer!, singleSectorEquityPct: v.sector!, singleStockPct: v.stock!, singleSchemePct: v.scheme!, singleAmcPct: v.amc! },
    'label', { sources: ['IPS_ROWS'], method: `${D_METHOD} engine/ips-profiles.ts resolveIps, the ${IPS_PROFILES[i]} profile's upper bounds with the analyst's values (a proxy for the client's own plan)` });
}

function benchmarkOf(h: Holding, fund: FundFact | undefined, input: NextDetailInput): Value<string> {
  const node = input.scopeReturns?.tree.find((n) => n.level === 'instrument' && n.holdingIds.includes(h.id));
  if (node && node.benchmarkName) return have(node.benchmarkName, 'label', { sources: ['IRR'], method: `${D_METHOD} the IRR file's instrument node (benchmark flows' index name)` });
  if (fund && fund.perf.kind === 'value' && fund.perf.v.bench) return have(fund.perf.v.bench, 'label', { sources: fund.perf.prov.sources, method: `${D_METHOD} the fund's returns row (its own benchmark)` });
  return gap(STATUS.NOT_AVAILABLE, 'neither the IRR file nor the returns data names a benchmark for this holding');
}

function sleeveReturnsOf(input: NextDetailInput): Value<SleeveReturn[]> {
  const r = input.scopeReturns;
  if (!r) return gap(STATUS.NOT_AVAILABLE, input.noScopeReturnsWhy ?? 'no IRR file: no sleeve XIRR (holdings\' returns are never averaged into one)');
  const day = (d: number | null): string | null => (d === null ? null : dayToIso(d as never));
  // W-218: each asset node is one client's (portfolio > client > asset): it carries its client and the client node's label
  const clientLabel = new Map(r.tree.filter((n) => n.level === 'client' && n.clientId !== null).map((n) => [String(n.clientId), n.label]));
  const rows = r.tree.filter((n) => n.level === 'asset').map((n) => ({
    sleeve: n.label, xirr: n.fund.xirr.kind === 'value' ? n.fund.xirr.v : null, bmXirr: n.bench.xirr.kind === 'value' ? n.bench.xirr.v : null,
    benchmarkName: n.benchmarkName, firstDay: day(n.fund.firstDay), lastDay: day(n.fund.lastDay), holdingIds: [...n.holdingIds].map(String).sort(),
    clientId: n.clientId === null ? null : String(n.clientId), client: n.clientId === null ? null : clientLabel.get(String(n.clientId)) ?? null,
  }));
  return have(rows, 'pct', { sources: ['IRR'], method: `${D_METHOD} ScopeReturns.tree, the asset-class nodes` });
}

/** W-205 (D243.1): the IPS table's rows for the scope, computed by the table's own engine (engine/ips.ts ipsActuals) on the
 * scope's holdings and look-through, the cost row on the plan the cost section has chosen (engine/cost.ts portfolioCost, every
 * distributor, the analyst's ratios). For the family scope these are the figures section 2 prints. */
function ipsFrom(input: NextDetailInput, profile: Value<IpsLimits>): Value<IpsFacts> {
  const i = input.ipsProfile;
  if (profile.kind === 'missing' || i === undefined || i === null) return profile.kind === 'missing' ? profile : gap(STATUS.NOT_AVAILABLE, 'no IPS profile is chosen for this review');
  const inScope = new Set<string>(input.scope.basis.holdingIds);
  const held = input.holdings.filter((h) => inScope.has(h.id));
  const totals = computeTotals(held);
  const cost = bookCost(held, input.costChoice, input.erTable ?? null);
  const actuals = ipsActuals({
    holdings: held, totals, assets: computeAssetAllocation(held, totals), liquidity: computeLiquidity(held, totals), family: input.scope,
    lookthroughs: new Map(input.lookthrough.map((x) => [x.holdingId, x])), cost,
  });
  // W-247 (KI-544): the Single Scheme row reads the largest scheme in scope, its plans, options, folios and holders added
  // (engine/ips.ts ipsSchemeLines, CR-0024): the page names that line (its largest holding's name), never the largest row
  const sl = actuals.snScheme.v !== null ? actuals.snScheme.line ?? null : null;
  const res = resolveIps(i, input.ipsOverrides ?? NO_IPS_OVERRIDES);
  const rows: IpsRowFact[] = IPS_ROWS.map((r) => {
    const lim = res.limits[r[4]];
    const band = lim.band;
    const b = { min: lim.min, max: lim.max };
    const a = actuals[r[4]];
    const dev = a.v === null ? null : ipsDeviation(a.v, band, r[5]);
    return { key: r[4], particulars: r[2], band, min: b.min, max: b.max, unit: r[5], actual: a.v === null ? null : inUnit(a.v, r[5]), why: a.why, breach: dev !== null && dev !== 0, deviation: dev,
      ...(r[4] === 'snScheme' ? { subject: sl ? sl.name : null, subjectHoldings: sl ? sl.holdings.length : null } : {}) };
  });
  const bp = (xs: readonly CostScheme[]): number => xs.reduce((t, s) => t + (s.contrib ?? 0), 0) * 1e4;
  const cr = (xs: readonly CostScheme[]): number => xs.reduce((t, s) => t + s.cmv, 0);
  const disclosed = cost.schemes.filter((s) => s.source === 'er-file' || s.source === 'analyst');
  const assumed = (['PMS', 'AIF'] as const).map((g) => {
    const xs = cost.schemes.filter((s) => s.source === (g === 'PMS' ? 'pms-default' : 'aif-default'));
    return { group: g, cr: cr(xs), feeBp: (g === 'PMS' ? PMS_DEFAULT : AIF_DEFAULT) * 1e4, bp: bp(xs) };
  }).filter((x) => x.cr > 0);
  // D246 N1: a scheme with no ratio on file whose holdings are PMS or AIF by their product is money the row counts nowhere
  const productOf = new Map(held.map((h) => [h.instrumentName, h.product] as const));
  const outGroup = (sc: CostScheme): 'PMS' | 'AIF' | null => {
    const pr = productOf.get(sc.name) ?? '';
    return /\bpms\b|portfolio management/i.test(pr) ? 'PMS' : /\baif\b|alternative/i.test(pr) ? 'AIF' : null;
  };
  const blanks = cost.schemes.filter((s) => s.er == null);
  const notCounted = (['PMS', 'AIF'] as const).map((g) => ({ group: g, cr: cr(blanks.filter((s) => outGroup(s) === g)) })).filter((x) => x.cr > 0);
  const GROUP_WORD: Record<string, string> = { MF: 'mutual funds', SIF: 'SIFs', PMS: 'PMS', AIF: 'AIF', Other: 'other holdings' };
  const disclosedGroups = [...new Set(disclosed.filter((s) => s.cmv > 0).map((s) => s.group))].sort((a, b) => GROUP_ORDER.indexOf(a) - GROUP_ORDER.indexOf(b)).map((g) => GROUP_WORD[g]!);
  const costFact: IpsCostFact | null = cost.covCmv > 0 ? {
    disclosedGroups, nilFundCr: cr(blanks.filter((s) => outGroup(s) === null)), notCounted,
    bookCr: cost.totalCmv, pricedCr: cost.covCmv, bp: cost.fullWtdSum * 1e4, disclosed: { bp: bp(disclosed), cr: cr(disclosed) }, assumed,
    noFeeCr: cr(cost.schemes.filter((s) => s.source === 'sgb' || s.source === 'no-fee')), blankCr: cr(cost.schemes.filter((s) => s.er == null)),
  } : null;
  return have<IpsFacts>({ profile: ipsProfileWord(res), rows, cost: costFact }, 'label', { sources: ['IPS_ROWS', 'MF_ER_TABLE'], method: `${D_METHOD} engine/ips.ts ipsActuals on the scope (the IPS table's own computation)` });
}

/** PortfolioFacts with the part-2 detail. Pure: the same inputs give the same facts. */
export function nextFactsWithDetail(input: NextDetailInput): PortfolioFacts {
  const facts = nextFactsOf(input);
  const stocks = input.stocks ?? NO_STOCKS;
  const lt = new Map(input.lookthrough.map((x) => [x.holdingId as string, x]));
  const byId = new Map(input.holdings.map((h) => [h.id as string, h]));
  const fundOf = new Map(facts.funds.map((f) => [f.key, f]));
  const holdings: Record<string, HoldingDetail> = {};
  for (const hf of facts.holdings) {
    const h = byId.get(hf.id)!;
    const rec = lt.get(hf.id);
    const prov: Provenance = { sources: [], method: `${D_METHOD} the base file's holding (Holding)` };
    const c = rec?.provider === 'direct-equity' ? rec.equity?.companies[0] : undefined;
    holdings[hf.id] = {
      company: c ? have({ key: c.key, label: c.label, sector: rec!.equity!.sectors[0]?.label ?? null, marketCap: c.marketCap }, 'label', { sources: ['STOCK_INFO'], method: `${D_METHOD} the look-through of a share held directly`, ...(isoOf(rec!.asOn) ? { asOf: isoOf(rec!.asOn)! } : {}) })
        : hf.product.kind === 'value' && hf.product.v === 'EQUITY' ? gap(STATUS.NOT_AVAILABLE, rec && rec.exclusions[0] ? exclusionReason(rec.exclusions[0].code, rec.exclusions[0].sleeve, rec.exclusions[0].detail) : 'the share has no look-through record')
          : gap(STATUS.NOT_APPLICABLE, 'not a share held directly'),
      exposure: exposureFrom(rec, stocks),
      returns: {
        xirr: h.xirr, bmXirr: h.bmXirr, investedCr: h.invested,
        purchaseDate: h.purchaseDate.kind === 'value' ? have(dayToIso(h.purchaseDate.v), 'date', prov) : h.purchaseDate,
        holdingDays: h.holdingDays, benchmarkName: benchmarkOf(h, hf.fundKey !== null ? fundOf.get(hf.fundKey) : undefined, input),
        ...(input.sharedReturns?.has(hf.id) ? { shared: true as const } : {}),
      },
    };
  }
  const funds: Record<string, FundDetail> = {};
  for (const f of facts.funds) {
    const first = byId.get(f.holdingIds[0]!)!;
    funds[f.key] = { exposure: exposureFrom(lt.get(f.holdingIds[0]!), stocks), managers: managersOf(first, input) };
  }
  const s = input.scope;
  const lprov = (block: { exposure: Value<number> }, what: string): Provenance => ({ sources: block.exposure.kind === 'value' ? block.exposure.prov.sources : [], method: `${D_METHOD} ScopeLookthrough.${what}` });
  const share = (v: Value<number>): number => (v.kind === 'value' ? v.v : 0);
  const equity: DetailFacts['equity'] = s.equity.exposure.kind === 'missing' ? s.equity.exposure
    : have({ exposureCr: s.equity.exposure.v, coverage: share(s.equity.coverage.share), sectors: series(s.equity.sectors), marketCap: series(s.equity.marketCap), companies: series(s.equity.companies) }, 'cr', lprov(s.equity, 'equity'));
  const hg = s.debt.buckets.buckets.find((b) => b.id === 'high-grade');
  const debt: DetailFacts['debt'] = s.debt.exposure.kind === 'missing' ? s.debt.exposure
    : have({
      exposureCr: s.debt.exposure.v, coverage: share(s.debt.coverage.share), sectors: series(s.debt.sectors), issuers: byPct([...series(s.debt.issuers), ...series(s.debt.notIssuers)]),
      ...(share(s.debt.issuerBase.directBonds.cr) > 0 ? { directBondsCr: share(s.debt.issuerBase.directBonds.cr) } : {}),
      highGradePctOfCredit: hg && hg.pctOfCredit.kind === 'value' ? hg.pctOfCredit.v : null,
      ytmPct: s.debt.ytm.value.kind === 'value' ? s.debt.ytm.value.v : null, durationYrs: s.debt.modifiedDuration.value.kind === 'value' ? s.debt.modifiedDuration.value.v : null,
    }, 'cr', lprov(s.debt, 'debt'));
  const left = s.allocation.notLookedThroughBy.leftOut.holdings;
  const notLookedThrough: DetailFacts['notLookedThrough'] = have(left.map((x) => ({ holdingId: x.holdingId as string, cr: x.cr.kind === 'value' ? x.cr.v : null, reasons: [...new Set(x.exclusions.map((e) => e.reason))] })),
    'cr', { sources: [], method: `${D_METHOD} LookthroughAllocation.notLookedThroughBy.leftOut` });
  const a = s.amc;
  const fundHouses: DetailFacts['fundHouses'] = a.book.kind === 'missing' ? a.book
    : have({ capPct: a.capPct, bookCr: a.book.v, notGivenCr: a.notGiven && a.notGiven.cr.kind === 'value' ? a.notGiven.cr.v : 0,
      houses: a.houses.map((x) => ({ key: x.key, name: x.name, cr: share(x.cr), pct: share(x.pct), breach: x.breach })) }, 'pct', { sources: [], method: `${D_METHOD} AmcConcentration` });
  const profile = profileFrom(input);
  return { ...facts, detail: { holdings, funds, equity, debt, notLookedThrough, fundHouses, sleeveReturns: sleeveReturnsOf(input), profile, ips: ipsFrom(input, profile) } };
}
