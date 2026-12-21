// The neutral facts model of the shared insight engine (W-198; BUILD-PLAN section 1, FRAMEWORK section 0): what the CIO
// tests read, and nothing else. Types only, plus two shape helpers.
//
// Neutral: no field here exists in one dashboard only. Each dashboard has its own adapter that fills this shape (the new
// dashboard: insights/next-adapter.ts; the current page: a later legacy adapter). A fact an adapter cannot give is a
// MissingValue with its status and reason (model/value.ts), so the test that needs it is "not evaluated", never fed a
// figure made up here. Every present figure carries its provenance (source register ids or a named table, the method and
// the as-on date as an ISO day), unrounded.
//
// Units: money in Crore ('cr'); a share of a fund or of the book as a percent number ('pct', 12.5 = 12.5%); an expense
// ratio in basis points a year ('bp', 75 = 0.75%); returns as percent numbers.

import type { MissingValue, PresentValue, Value } from '../model/value.ts';
import type { PerfFundRow } from '../observations/rules/perf-06.ts';

/** The schema tag: a change of shape gets a new one, so a stored result is never read against another shape. */
export const FACTS_SCHEMA = 'insights-facts@1' as const;

/** The product of a holding, as the matcher classed it (model/ids.ts ProductClass). */
export type ProductKind = 'MF' | 'ETF' | 'SIF' | 'PMS' | 'AIF' | 'EQUITY' | 'BOND' | 'OTHER';

/** The plan a mutual-fund holding is held in. */
export type PlanHeld = 'regular' | 'direct';

/** One holding line of the scope (a base-file holding after folios merged). */
export type HoldingFact = {
  id: string;
  /** The instrument name as the base file gives it. */
  name: string;
  /** The fund this holding belongs to (FundFact.key); null for a line that is no fund (a share, a bond, a deposit). */
  fundKey: string | null;
  /** The scheme without plan and option: two holdings with the same key are one scheme (CIO-A5, CIO-A7). */
  schemeKey: string;
  /** Equity, Debt, Hybrid, Commodity, REITs/InvITs; null when the base file does not say. */
  assetClass: string | null;
  product: Value<ProductKind>;
  /** The plan held; NOT APPLICABLE for a line that is no mutual fund; NOT AVAILABLE when the name does not say. */
  plan: Value<PlanHeld>;
  category: string | null;
  fundHouse: string | null;
  distributor: string | null;
  client: string | null;
  valueCr: Value<number>;
};

/** One company line of a fund: its weight in the WHOLE fund, percent number, as the source reports it. */
export type CompanyLine = { key: string; label: string; pct: number };

/** The inputs of a fund's reading (CIO-D2). Inputs only: a rank is never printable evidence (D-026, decision 8a). */
export type ReadingFacts = {
  /** Rank in category from the analyst's Screener pack, with the number of funds ranked. */
  rank: Value<{ rank: number; of: number }>;
  /** 3Y alpha, percent number. */
  alpha3y: Value<number>;
  /** Average rolling 3Y return, percent number. */
  rolling3y: Value<number>;
};

/** One fund: a portfolio record held by one or more holdings of the scope (any plan, client or distributor). */
export type FundFact = {
  key: string;
  label: string;
  holdingIds: string[];
  /** The sum of its holdings' values; missing when one of them has none. */
  valueCr: Value<number>;
  product: Value<ProductKind>;
  assetClass: string | null;
  category: string | null;
  fundHouse: string | null;
  /** An index fund or ETF (true), an active fund (false), not known (null). */
  passive: boolean | null;
  /** Held in both sleeves (a hybrid): its company weights are a share of the whole fund, equity and debt together. */
  hybrid: boolean;
  /** Gold, silver or another commodity, an overseas fund or a fund of funds: a satellite by role, not clutter. */
  satellite: boolean;
  /** The company list with weights; missing with the look-through's reason when the fund has none. */
  companies: Value<CompanyLine[]>;
  /** Base expense ratio of each plan, basis points a year (the Expense Ratio file); never another plan's figure. */
  ter: { regular: Value<number>; direct: Value<number> };
  /** 1Y, 3Y and 5Y returns of the fund and of its benchmark, as the returns engine gives them (PERF-06's row). */
  perf: Value<PerfFundRow>;
  reading: ReadingFacts;
};

/** A pair of the overlap matrix: the common weight of two funds (sum of the smaller weights), percent number. */
export type OverlapPairFact = { a: string; b: string; pct: number; commonCompanies: number };

export type PortfolioFacts = {
  schema: typeof FACTS_SCHEMA;
  /** The scope the facts are of ('family', 'client:...', 'advisor:...'). */
  scopeKey: string;
  /** The review's as-on date, ISO. */
  asOf: string;
  /** The scope's included market value: the denominator of every share of the book. */
  totalValueCr: Value<number>;
  holdings: HoldingFact[];
  funds: FundFact[];
  /** Every pair once; missing with the engine's reason when there is no matrix. */
  overlap: Value<OverlapPairFact[]>;
  /** The look-through's company positions of the scope (each company line of each holding) and distinct companies. */
  equityPositions: Value<{ total: number; unique: number }>;
  /** W-199 (part 2): the facts the part-2 tests read; absent when the adapter gives none (those tests: not evaluated). */
  detail?: DetailFacts;
};

export const isPresentValue = <T>(v: Value<T>): v is PresentValue<T> => v.kind === 'value';
export const valueOr = <T>(v: Value<T>, fallback: T): T => (v.kind === 'value' ? v.v : fallback);
export const asMissing = (v: Value<unknown>): MissingValue | null => (v.kind === 'missing' ? v : null);

// ---------------------------------------------------------------------------------------------------------------------
// W-199 (part 2): the look-through beyond the company lists, each holding's own returns, the fund houses and managers, the
// review's sleeve returns and the IPS profile's limits. Copied by the adapter from the engines; each fact a Value as above.

/** A line of a breakdown: its key, its label and its share of the breakdown's base, percent number. */
export type WeightLine = { key: string; label: string; pct: number };
/** The same with its exposure, Crore. */
export type ExposureLine = WeightLine & { cr: number };

/** One holding's (or one fund's) own look-through record, beyond its company list. */
export type ExposureFacts = {
  /** Shares of the whole value: the equity sleeve and the debt sleeve; `hedgedPct` the share of the equity sleeve hedged. */
  sleeves: Value<{ equityPct: number; debtPct: number; hedgedPct: number }>;
  /** Shares of the equity sleeve. */
  sectors: Value<WeightLine[]>;
  marketCap: Value<WeightLine[]>;
  /** Shares of the debt sleeve; an issuer's key is the company identity of its label (engine/lookthrough/company.ts). */
  issuers: Value<WeightLine[]>;
  debtSectors: Value<WeightLine[]>;
  ratings: Value<WeightLine[]>;
};

/** A holding's own return figures as the base file gives them (or the IRR file, W-186), with their dates. */
export type ReturnFacts = {
  xirr: Value<number>;
  bmXirr: Value<number>;
  investedCr: Value<number>;
  /** ISO day of the (first) purchase, and the average holding days. */
  purchaseDate: Value<string>;
  holdingDays: Value<number>;
  /** The benchmark's name: the IRR file's instrument node, else the fund's own benchmark in the returns data. */
  benchmarkName: Value<string>;
};

export type HoldingDetail = {
  /** A share held directly: the company as the look-through identifies it; NOT APPLICABLE for any other line. */
  company: Value<{ key: string; label: string; sector: string | null; marketCap: string | null }>;
  exposure: ExposureFacts;
  returns: ReturnFacts;
};

export type FundDetail = {
  exposure: ExposureFacts;
  /** The managers the fund-manager history marks current, sorted; the data marks no lead manager. */
  managers: Value<string[]>;
};

/** The IPS profile's limits (engine/ips.ts IPS_ROWS), upper bounds: basis points a year, or percent numbers. */
export type IpsLimits = {
  profile: string; costCeilingBp: number; singleIssuerDebtPct: number; singleSectorEquityPct: number;
  singleStockPct: number; singleSchemePct: number; singleAmcPct: number;
};

/** An asset-class node of the IRR file's tree: XIRR and benchmark XIRR over its flows, with their first and last days. */
export type SleeveReturn = {
  sleeve: string; xirr: number | null; bmXirr: number | null; benchmarkName: string | null;
  firstDay: string | null; lastDay: string | null; holdingIds: string[];
  /** W-218: the client whose node it is (the IRR tree runs portfolio > client > asset) and that client's label as the page
   * shows it; absent on a hand-built sleeve. */
  clientId?: string | null; client?: string | null;
};

export type DetailFacts = {
  /** By HoldingFact.id. */
  holdings: Readonly<Record<string, HoldingDetail>>;
  /** By FundFact.key: the record of the fund's first holding. */
  funds: Readonly<Record<string, FundDetail>>;
  /** The scope's equity look-through: exposure, coverage (0 to 1), sectors, market caps and (W-205) companies as shares of
   * the exposure: the base the IPS single-stock and single-sector rows read. */
  equity: Value<{ exposureCr: number; coverage: number; sectors: ExposureLine[]; marketCap: ExposureLine[]; companies?: ExposureLine[] }>;
  /** The scope's debt look-through: sectors and issuers as shares of the debt exposure; the high-grade bucket's share of the
   * credit exposure; the weighted YTM (percent) and modified duration (years) of the debt funds. */
  debt: Value<{
    exposureCr: number; coverage: number; sectors: ExposureLine[]; issuers: ExposureLine[];
    highGradePctOfCredit: number | null; ytmPct: number | null; durationYrs: number | null;
  }>;
  /** Value no sleeve looks through, holding by holding, with the engine's reasons (allocation notLookedThroughBy). */
  notLookedThrough: Value<Array<{ holdingId: string; cr: number | null; reasons: string[] }>>;
  /** Fund-house shares of the mutual-fund book (engine AmcConcentration), the house cap the engine tests. */
  fundHouses: Value<{ capPct: number | null; bookCr: number; notGivenCr: number; houses: Array<{ key: string; name: string; cr: number; pct: number; breach: boolean | null }> }>;
  sleeveReturns: Value<SleeveReturn[]>;
  profile: Value<IpsLimits>;
  /** W-205 (D243.1): the IPS table's own rows for this scope (engine/ips.ts ipsActuals, the dashboard's section 2), so a
   * figure the CIO pages share with that table is the same number on the same base; absent when the adapter gives none. */
  ips?: Value<IpsFacts>;
};

/** One IPS row as the IPS table reads it: its band, its actual in the band's unit (percent number, bps or years), and
 * whether it is outside the band (engine/ips.ts ipsDeviation: judged on the value as printed). */
export type IpsRowFact = {
  key: string; particulars: string; band: string; min: number; max: number; unit: 'pct' | 'bps' | 'yrs';
  actual: number | null; why: string | null; breach: boolean; deviation: number | null;
  /** W-205 round 2: the holding the row reads, where the row is one holding's (Single Scheme: the largest holding row). */
  subject?: string | null;
};
/** The IPS "Portfolio Cost" row's figure split by where each part comes from (engine/cost.ts portfolioCost, the plan the
 * cost section has chosen): fees disclosed in the Expense Ratio file (or entered by the analyst), and the fee the cost
 * section assumes for PMS and AIF (1.5% and 2.5%); basis points of the scope's whole book, as the row prints them. */
export type IpsCostFact = {
  plan: 'regular' | 'direct'; bookCr: number; bp: number;
  disclosed: { bp: number; cr: number };
  assumed: Array<{ group: 'PMS' | 'AIF'; cr: number; feeBp: number; bp: number }>;
  /** Shares, bonds and gold bonds at no fund fee; funds without a ratio (counted at nothing in the row). */
  noFeeCr: number; blankCr: number;
  /** W-205 round 2 (D246 N1): what the disclosed part is made of (the cost groups with a ratio on file: MF, SIF, ...); the
   * funds with no ratio on file, counted at nil in the row; PMS and AIF money the row counts nowhere (not resolved as PMS or
   * AIF, so neither disclosed nor assumed). */
  disclosedGroups?: string[]; nilFundCr?: number; notCounted?: Array<{ group: 'PMS' | 'AIF'; cr: number }>;
};
export type IpsFacts = { profile: string; rows: IpsRowFact[]; cost: IpsCostFact | null };
