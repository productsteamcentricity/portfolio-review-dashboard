// Look-through, rating buckets, overlap and fund-house concentration (contract I-33; docs/DATA_DICTIONARY.md §5.7, §7;
// architecture §9; parity rows E-33 to E-40, E-115, E-116, E-134, E-23; Q-46, Q-47, Q-50, Q-57). Types only.
//
// Written by engine/lookthrough/*, engine/overlap.ts and engine/aggregate/amc.ts; read by section 4, its slides and its
// sheets, the observations, the IPS and the fund-of-funds provider (M12b, engine/lookthrough/fof.ts).
//
// Three rules hold for every type here:
//   - Holdings are named by their HoldingId, the id the returns and tax engines use. No label of a client, an account or
//     a distributor is copied here, except `ScopeBasis.label`, which I-45 carries for titles: a view looks it up in the
//     review.
//   - Every series declares one `dimension` and one `basis` and never mixes two (architecture §9 rule 8; PRD R-AN-9).
//     Percentages are percent numbers ('pct'), unrounded; money is Crore ('cr'), unrounded.
//   - A figure that cannot be computed is a MissingValue with its reason, never 0 (Q-49). A list that is cut short, or
//     that its source does not itemise in full, carries a line for the rest, so its lines sum to 100.
//
// Weights of one holding (WeightRow.pct, CompanyWeight.pct, weightPct) are plain numbers because they are inputs read from
// the reference data or an upload; a weight the source does not give has no row. The weights that can be worked out
// from others say so: a hybrid scheme's debt weight in `weightFrom`, and a hybrid record whose two stated weights add up to
// more than 100 in `sleeveSum` (the stated figures beside the ones used). Everything added up over holdings is a Value.
//
// Owner points. Q-46 (the buckets and the lines beside them), Q-47 (which series fold under 2%), Q-50 (net equity leaves
// out arbitrage schemes only) and Q-57 (advisor = the base file's distributor): the Moderator's default, pending the owner. An answer
// inside three buckets and two lines changes data/owner/rating-map.json or a constant; another number of buckets or lines
// changes this contract.
//
// The owner's rulings of 3 Dec 2026 (M4): a hybrid record whose stated equity and debt add up to more than 100 (KI-342,
// `sleeveSum`); a sovereign gold bond is a commodity, excluded by design (`commodity`); the 20% fund-house cap is tested on
// the family only (`AmcConcentration.capPct` null for a client's or an advisor's own book); a mutual-fund row of negative
// value is left out of the fund-house shares and listed (`AmcConcentration.excluded`).
//
// The owner's words of 30 Dec 2026 on arbitrage funds (CR-0076): "the gross equity + Cash should be counted as cash as part of
// equity analytics and rest as debt" (D490, `ScopeLookthrough.arbitrage`), and out of the overlap, "Leave them out" (D491).

import type { DayNumber, MissingValue, Value } from './value.ts';
import type { ClientId, DistributorId, HoldingId } from './ids.ts';
import type { ScopeBasis } from './scope.ts';

// ---------------------------------------------------------------------------------------------------------------
// One holding

/**
 * Where a holding's look-through comes from: exactly one per holding (architecture §9 rule 1). 'equity-vendor',
 * 'hybrid-vendor' and 'debt-vendor' are the monthly analytics files; 'soa-upload' and 'bonds-upload' the analyst's own
 * uploads, which beat the vendor data for the same scheme (rule 4); 'direct-equity' a listed share held directly;
 * 'fof' a fund of funds through its underlying funds and 'index-proxy' an index (both M12); 'none' no look-through.
 */
export type LookthroughProvider =
  | 'equity-vendor' | 'hybrid-vendor' | 'debt-vendor' | 'soa-upload' | 'bonds-upload' | 'direct-equity' | 'fof'
  | 'index-proxy' | 'none';

export type LookthroughSleeve = 'equity' | 'debt';

/** Why a holding adds nothing to a sleeve it belongs to (E-39). Every exclusion has exactly one. */
export type LookthroughExclusionCode =
  /** A fund of funds: no look-through until M12 (Q-28), never counted as a company or an issuer. */
  | 'fund-of-funds'
  /** A gold, silver or other commodity product, or a sovereign gold bond: excluded by design (the owner's ruling of 3 Dec
   * 2026 for a gold bond), never "not found". */
  | 'commodity'
  /** A listed share the reference data does not carry. */
  | 'stock-not-in-reference'
  /** A product class with no look-through source: SIF, or a class of the product-class rules (bonds, deposits, GIFT City
   * funds, unlisted shares and others); `detail` names the class. */
  | 'class-without-data'
  /** A PMS or an AIF outside equity: the analytics of these classes cover equity only. */
  | 'class-covers-equity-only'
  /** The class has look-through data, but none for this scheme. */
  | 'scheme-not-in-analytics'
  /** The scheme is in the analytics, without this sleeve (for example a hybrid scheme listed without equity). */
  | 'sleeve-not-in-analytics'
  /** The asset class is blank or unrecognised, and the scheme is in none or in more than one of the analytics blocks. */
  | 'asset-class-unknown'
  /** The market value is zero or negative, so the holding has no exposure to divide. */
  | 'value-not-positive'
  /** An arbitrage fund in the list of the funds outside the overlap (`OverlapResult.notCovered`) and nowhere else: left out by the
   * owner's word of 30 Dec 2026 (D491), never for want of data. */
  | 'arbitrage-fund';

/** A label of the source with its weight, a percent number. */
export type WeightRow = { label: string; pct: number };

/** A company line of one holding. */
export type CompanyWeight = {
  /**
   * The company's identity: "isin:<ISIN>" when the stock reference gives its ISIN, else "name:<normalised name>"
   * (KI-041). An ISIN is only taken for the same company: an overseas parent ("... Inc") never takes the ISIN of its
   * Indian listed namesake, its key is "name:<normalised name> (overseas)".
   */
  key: string;
  /** The stock reference's name of the company when it has its ISIN, else the name as the source gives it. */
  label: string;
  /** Weight in the WHOLE holding, percent number (for a hybrid scheme too, KI-055). */
  pct: number;
  /** The market-cap class the source gives, or null. */
  marketCap: string | null;
};

/** The look-through of one holding, before any aggregation (docs/DATA_DICTIONARY.md §5.7). */
export type HoldingLookthrough = {
  holdingId: HoldingId;
  provider: LookthroughProvider;
  /** The record used, as its source names it (a scheme name or a stock key); null when there is none. */
  sourceKey: string | null;
  /** The data date of the source; missing when the source records none. */
  asOn: Value<DayNumber>;
  /**
   * The share of the holding's market value that its look-through explains, percent number (docs/DATA_DICTIONARY.md §5.7
   * `coverage`). 100 for a record of the analytics files, an upload or a listed share. Below 100 for a fund of funds
   * resolved in part (M12, AC-10): the rest is unresolved, reported, never spread over the sleeves. Missing, with the reason,
   * when `provider` is 'none'; never 100 by assumption. A hybrid record whose two stated sleeve weights add up to more than
   * 100 also reads 100; where `sleeveSum.rule` says the owner has not ruled the case, its two sleeves together can count more
   * than the value held (KI-342). Where the vendor's negative rows rule it ('vendor-rows'), gross equity, the debt and cash
   * sleeve, the short futures legs, the sold options and the other derivatives add up to 100.
   */
  resolvedPct: Value<number>;
  /** The sleeves the holding belongs to by its route, whether or not it has data for them; none for a commodity product. */
  expected: LookthroughSleeve[];
  equity: null | {
    /** The share of the holding's value that is equity exposure, percent number: 100 for a share; for an equity scheme the
     * sum of the source's market-cap mix, which is 100; for a hybrid scheme the source's equity weight. */
    weightPct: number;
    /** Shares of the equity sleeve: the market caps sum to 100, the sectors to 100 or to what the source classifies. */
    marketCap: WeightRow[];
    sectors: WeightRow[];
    /** Weights in the whole holding; lines that name no company (cash, "Others") are left out and stay not itemised. */
    companies: CompanyWeight[];
    /** The share of the equity sleeve that is hedged, percent number: it counts in gross and not in net equity. For a hybrid
     * record the vendor's rows rule and that has short legs in them, the short futures and the sold options together over
     * the gross equity (the owner's rulings of 3 Dec 2026, "Show gross and net" and "Net them like futures"; above 100 when
     * the legs are larger than the shares held). Otherwise 100 for an arbitrage scheme, 0
     * for any other (E-134, Q-50: the Moderator's default, pending the owner). */
    hedgedPct: number;
    /** Where `hedgedPct` came from: 'rows' the scheme's short futures legs and sold options, 'flag' the arbitrage test; absent for 0 by
     * default. */
    hedgedFrom?: 'rows' | 'flag';
  };
  /** CR-0040 (item 4): the issuer of a bond held directly that has no look-through record, read from its name; its whole value
   * counts in the issuer rows (DebtLookthrough.issuerBase). Absent for every other holding. */
  bondIssuer?: string;
  debt: null | {
    /** The share of the holding's value that is debt exposure, percent number. */
    weightPct: number;
    /** How the weight was obtained: 'whole' a debt scheme (100); 'source' the weight the source gives a hybrid scheme's debt;
     * 'complement' 100 less its equity weight, when the source gives no debt weight or the two add up to more than 105;
     * 'rows' the stated weight less the scheme's negative cash rows (`sleeveSum.rule` 'vendor-rows'; its mixes then have
     * the rows taken off their own lines). */
    weightFrom: 'whole' | 'source' | 'complement' | 'rows';
    /** Shares of the debt sleeve; sectors and ratings sum to 100, issuers to 100 or less (the source lists the top 30). */
    sectors: WeightRow[];
    ratings: WeightRow[];
    issuers: WeightRow[];
  };
  /** One entry for each expected sleeve the holding adds nothing to, and one for a commodity product (under 'equity',
   * where the live page lists it; a sovereign gold bond under the first sleeve of its route, as the live page). */
  exclusions: Array<{ sleeve: LookthroughSleeve; code: LookthroughExclusionCode; detail: string | null }>;
  /** The wrapper chain, outermost first (M12: the fund of funds, then its underlying fund); empty today. */
  via: string[];
  /** A hybrid record that has negative vendor rows, or whose stated weights do not add up to 100 as the rules below need:
   * what the source states and the rule applied; null for every other holding. */
  sleeveSum: SleeveSum | null;
};

/**
 * The rule applied to a hybrid record (KI-342; the owner's ruling of 3 Dec 2026, hybrid.ts). The first is the ruling; the
 * others are records it does not cover, left as the engine stored them before (the debt weight as stated up to a sum of
 * 105, else 100 less the equity weight) and marked, until the owner rules.
 *   - 'vendor-rows': the scheme's negative rows counted, the record adds up to 100 within 0.02: equity is the stated (gross)
 *     weight, the debt and cash sleeve the stated one plus the negative cash, the short futures and the sold options give
 *     the hedged share, and the other derivatives (interest-rate swaps, other) are a line of their own.
 *   - 'not-ruled-over-100': no negative rows, and the stated weights add up to more than 100.02.
 *   - 'not-ruled-not-100-after-rows': negative rows, and with them the record is still not 100 within 0.02.
 *   - 'not-ruled-debt-over-100': no equity weight and no negative rows, and the debt weight is above 100.02.
 */
export type SleeveSumRule = 'vendor-rows' | 'not-ruled-over-100' | 'not-ruled-not-100-after-rows' | 'not-ruled-debt-over-100';

export type SleeveSum = {
  /** The weights the source states, percent numbers of the whole scheme (null when it gives none); `equity.weightPct` and
   * `debt.weightPct` are the ones used. */
  statedEquityPct: number | null;
  statedDebtPct: number | null;
  /** The scheme's negative rows by kind, percent numbers of the whole scheme (0 or below): the cash lines, the short futures
   * legs, the sold options (both net equity; kept apart so a screen can show each) and the other derivatives (not an equity
   * hedge); null when the scheme has no negative row (or its rows were not read). */
  cashPct: number | null;
  shortFuturesPct: number | null;
  shortOptionsPct: number | null;
  otherDerivativesPct: number | null;
  rule: SleeveSumRule;
};

// ---------------------------------------------------------------------------------------------------------------
// Series

export type LookthroughDimension =
  | 'market-cap' | 'equity-sector' | 'company' | 'debt-sector' | 'issuer' | 'credit-rating' | 'rating-group';

/** The denominator of a series' percentages. */
export type LookthroughBasis = 'equity-exposure' | 'debt-exposure';

/**
 * A line of a series:
 *   - 'component': one sector, company, issuer, rating and so on;
 *   - 'folded': components of the same dimension added together to shorten a list ("Other issuers under 2%");
 *   - 'not-itemised': exposure the source does not break down in this dimension (the cash of an equity scheme in the
 *     company list; the issuers after the source's top 30), or that is not of this dimension (the lines that are no issuer,
 *     CR-0040; the cash of arbitrage funds in the market caps and the sectors, CR-0076). It is signed: a source whose weights
 *     add up to more than 100 gives a negative rest. Never folded into another line, never ranked.
 */
export type LookthroughLineKind = 'component' | 'folded' | 'not-itemised';

export type LookthroughLine = {
  /**
   * Unique within its series. Market cap, sectors, issuers and ratings: the source's label; rating groups: the
   * RatingGroupId ("Rating label not in the map" for a label the map lacks); companies: `CompanyWeight.key`. The folded
   * line is "rest:folded", the line for what the source does not itemise "rest:not-itemised".
   */
  key: string;
  label: string;
  kind: LookthroughLineKind;
  /** Exposure, Crore. */
  cr: Value<number>;
  /** Share of the series' basis. */
  pct: Value<number>;
};

/** How `shown` was shortened from `lines`. A negative component (a hedge, a short position) is never folded under either
 * rule: it stays a line of its own, so that it never nets against small positive lines. */
export type FoldRule =
  /** Nothing folded. */
  | { kind: 'none' }
  /** The first `limit` components stay, the rest that are not negative are folded (equity sectors and companies). */
  | { kind: 'top'; limit: number }
  /** Components of 0 or more and strictly under `thresholdPct` of the basis are folded (the debt charts: issuers, sectors and
   * the rating detail; never the buckets, never equity; E-116; Q-47: the Moderator's default, pending the owner). */
  | { kind: 'under'; thresholdPct: number };

/**
 * One breakdown. `lines` is the full detail, largest component first (market cap and the rating groups in their fixed
 * order), the 'not-itemised' line last; `shown` is what a chart or a short table draws: the same lines with the fold
 * applied. Both sum to 100 of the basis. Both are empty when the basis has no exposure.
 */
export type LookthroughSeries = {
  dimension: LookthroughDimension;
  basis: LookthroughBasis;
  lines: LookthroughLine[];
  shown: LookthroughLine[];
  rule: FoldRule;
  /** What the fold took, for the note below the chart; null when it took nothing (no "Others" line, AC-08). */
  folded: null | { count: number; pct: Value<number>; keys: string[] };
};

/**
 * How much of a sleeve the look-through covers, over the scope's holdings that belong to the sleeve. A holding that added
 * exposure counts by `HoldingLookthrough.resolvedPct` of its value (the whole value today); one whose `resolvedPct` is
 * missing counts as not covered. A commodity product belongs to neither sleeve: it is listed in `exclusions` and left out of the coverage. A fund of funds
 * belongs to the sleeve of its asset class and counts as not covered.
 */
export type LookthroughCoverage = {
  /** What `share` is measured on: 'market-value', or 'holdings' (their number) when one that belongs has a negative value, so
   * that a market-value share would mean nothing. A text that says "% of the value" is right only for 'market-value'. */
  by: 'market-value' | 'holdings';
  /** 0 to 1 ('ratio'). By market value: `coveredCr` over `eligibleCr`. By number: `included` over `included` plus `excluded`.
   * Missing when no holding belongs to the sleeve. */
  share: Value<number>;
  /** Market value explained: the holdings that added exposure, each by its `resolvedPct`. */
  coveredCr: Value<number>;
  /** Market value of the holdings that belong to the sleeve by their route; a hybrid scheme counts whole in both. */
  eligibleCr: Value<number>;
  included: number;
  excluded: number;
};

/** A holding that added exposure to a block; the list reconciles to the block (E-39). */
export type LookthroughContributor = {
  holdingId: HoldingId;
  provider: LookthroughProvider;
  /** As `HoldingLookthrough.sourceKey`; null when the record has no name of its own (never ''). */
  sourceKey: string | null;
  asOn: Value<DayNumber>;
  /** The exposure it added, Crore, and its share of the block's exposure. */
  cr: Value<number>;
  pct: Value<number>;
};

export type LookthroughExclusion = {
  holdingId: HoldingId;
  code: LookthroughExclusionCode;
  /** The reason in plain English, ready for a footnote; no client data. */
  reason: string;
  cmv: Value<number>;
};

/** The parts every look-through block has. */
export type LookthroughBlock = {
  /** The exposure every percentage of the block is a share of; missing when no holding of the scope has any. */
  exposure: Value<number>;
  coverage: LookthroughCoverage;
  /** Largest exposure first. */
  contributors: LookthroughContributor[];
  /** Largest market value first. */
  exclusions: LookthroughExclusion[];
};

// ---------------------------------------------------------------------------------------------------------------
// Equity

/** An amount of equity exposure and its share of the scope's whole market value (not of the equity exposure). */
export type EquityAmount = { cr: Value<number>; pctOfCmv: Value<number> };

/**
 * Effective equity (E-134; OD-30a, Q-50): the look-through equity of the scope as a share of its whole market value.
 * `gross` is the exposure every other equity figure uses: `gross.cr` equals `exposure` when that is present, and is 0 where
 * `exposure` is missing because no holding belongs to the sleeve; the cash part of arbitrage funds (CR-0076) is in `exposure` and in
 * none of the four figures here, so `exposure` is then gross plus `LookthroughAllocation.arbitrageCash`. `net` leaves out the
 * hedged equity of an arbitrage scheme that part does not cover (Q-50: the Moderator's default, pending the owner); gross = hedged + net. Equity of holdings without look-through data is in none of the three: the values then carry a
 * `coverage` below 1, and are missing when no holding that belongs to the sleeve is covered. A scope with no holding that
 * belongs to the sleeve has a real 0. An equity scheme counts whole, its cash included, as on the live page
 * (a house default): a rendering says so. The shares of the market value are missing when a holding of the scope has a negative value.
 */
export type EffectiveEquity = {
  gross: EquityAmount;
  hedged: EquityAmount & { holdingIds: HoldingId[] };
  /** An arbitrage scheme's net below 0 taken as 0 (the owner's ruling of 3 Dec 2026; engine/lookthrough/net.ts). */
  net: EquityAmount;
  /** Net before that floor: the true figure, kept beside it (W-23, additive). */
  netUnfloored: EquityAmount;
};

export type EquityLookthrough = LookthroughBlock & {
  /** Large Cap, Mid Cap, Small Cap, Others, in that order, then any other label of the source; a class the scope does not
   * hold has no line; never folded. CR-0076: the shares and the cash of the arbitrage funds are one line, "Cash & Equivalents"
   * (key "beside:cash"), after the classes and after the sectors. */
  marketCap: LookthroughSeries;
  sectors: LookthroughSeries;
  /** One line per company (KI-041), the line for the rest last. */
  companies: LookthroughSeries;
  /** The market-cap class of each company line, by the line's key (`CompanyWeight.key`); absent when the source gives none. */
  companyMarketCap: Record<string, string>;
  /**
   * E-35: `total` counts each company line of each contributing holding (the same company in two schemes counts twice);
   * `unique` each company once, the number of component lines of `companies`. `byName` of them have no ISIN in the
   * reference data and are told apart by name only. Missing when the scope has no company line.
   */
  positions: { total: Value<number>; unique: Value<number>; byName: Value<number> };
  effective: EffectiveEquity;
  /** W-38 (additive; rule bank §2 `lookthrough.equity.top10Pct`, CON-04): the ten largest COMPANY lines of `companies.lines`
   * together, as a share of the equity exposure (the base of every company line), or all of them when the scope lists fewer
   * than 10 (line 392, "the top N"). The 'not-itemised' line (cash and what the source does not list by company) stays in the
   * base and out of the figure. Carries the sleeve's coverage when it is below 1. */
  top10: EquityTopShare;
  /** W-38 (additive; CON-06): the two and the three largest SECTOR lines of `sectors.lines` together, as a share of the equity
   * exposure; the 'not-itemised' line ("Not classified by the source") stays in the base and out of the figure. With fewer
   * sectors than the name says, `n` says how many are added (two sectors give a top three of n = 2). */
  sectorTop2: EquityTopShare;
  sectorTop3: EquityTopShare;
};

/** W-42 (additive; review V-35): why a component line of an equity series is never one of the largest (engine/lookthrough/figures.ts
 * notRankedWhy, the one rule): 'catch-all' the source's catch-all sector line ("Others", "Miscellaneous"; the owner's ruling
 * of 4 Dec 2026, "Never rank it") or a company line that names no company; 'not-given' the line of shares whose sector the
 * source does not give; 'not-positive' a line of 0 or below. The last two are the owner's ruling of 4 Dec 2026 ("Yes, never rank those either"); only the company line that names no company is still a default awaiting the owner. */
export type NotRankedWhy = 'catch-all' | 'not-given' | 'not-positive';

/** W-42 (additive): a TopShare of the equity look-through with the component lines of its series left out of the ranking, in
 * the series' order (largest first), so a screen reads the rule's result and never applies the rule again. */
export type EquityTopShare = TopShare & { notRanked: Array<{ key: string; why: NotRankedWhy }> };

/**
 * W-38 (additive): the combined share of the largest `n` lines of one kind, for the observation rules. `n` is the figure's own
 * number (10, 3, 2) or fewer when the scope has fewer, and `keys` are the lines added, largest first: a figure over fewer lines
 * than its name never reads as more. Missing, with its reason, when the scope has no such line; then `n` is 0.
 */
export type TopShare = {
  n: number;
  keys: string[];
  pct: Value<number>;
};

// ---------------------------------------------------------------------------------------------------------------
// Debt

/** The three credit buckets, in order (E-115; Q-46: the Moderator's default, pending the owner). The ids are names only: what each
 * bucket holds, and its label, are data/owner/rating-map.json. */
export type RatingBucketId = 'high-grade' | 'unrated' | 'lower-grade';
/** The lines beside the buckets, never inside them: exposure that is not credit (Q-46:
 * the Moderator's default, pending the owner). */
export type NonCreditId = 'derivatives' | 'non-credit';
/** The legacy seven-group detail (E-37), kept for the table and the workbook. */
export type RatingGroupId = 'SOV' | 'AAA/A1+' | 'AA+' | 'AA & Below' | 'Others' | 'UNRATED' | 'Cash & Equivalents';

/** One label of data/owner/rating-map.json: exactly one place for each label. */
export type RatingMapping = {
  place: RatingBucketId | NonCreditId;
  group: RatingGroupId;
  /** True for a defaulted instrument (the grade D), flagged inside its bucket. */
  inDefault: boolean;
};

export type RatingBucketLine = {
  id: RatingBucketId | NonCreditId;
  /** The rating map's label of the line. */
  label: string;
  cr: Value<number>;
  /** Share of the debt exposure: the buckets, the lines beside them, `unmapped` and `notRated` sum to 100. */
  pct: Value<number>;
  /** Share of the credit exposure (the three buckets sum to 100), for a chart of the buckets alone; missing (not
   * applicable) on a line beside the buckets. */
  pctOfCredit: Value<number>;
  /** The source's rating labels in the line, largest first. */
  ratings: string[];
};

export type RatingBuckets = {
  /** The exposure of the three buckets together. */
  creditExposure: Value<number>;
  /** Always three, in order; a bucket the scope does not hold is a real zero when the block has exposure. */
  buckets: RatingBucketLine[];
  /** Always two, in order: derivatives and hedges, then non-credit holdings. */
  beside: RatingBucketLine[];
  /** Labels the rating map does not carry: shown apart, never placed by guess. Null when every label is mapped. */
  unmapped: null | { ratings: string[]; cr: Value<number>; pct: Value<number> };
  /** Debt exposure the source gives no rating line for (an incomplete upload); null when the ratings add up. Not the
   * bucket "Unrated", which is paper the source says is unrated. */
  notRated: null | { cr: Value<number>; pct: Value<number> };
  /** The defaulted exposure, already inside its bucket; `pct` is its share of the debt exposure. */
  inDefault: { cr: Value<number>; pct: Value<number>; places: RatingBucketLine['id'][] };
  /** The rating map used; `approved` is null while the map is a default and not the owner's ruling. */
  map: { version: string; approved: string | null };
};

/** A weighted average over the scope's pure debt mutual funds (at market value) and hybrid mutual funds (at their debt share) (E-33; CR-0017). */
export type DebtAverage = {
  value: Value<number>;
  /** The pure debt mutual funds with the figure, and those without it. */
  included: number;
  excluded: number;
  /** CR-0017: the hybrid mutual funds with the figure (weighted at their debt share), and those without it. */
  hybridIncluded: number;
  hybridExcluded: number;
  /** W-33 (review V-26 F1): the debt exposure the weights rest on (the funds with the figure), Crore; missing without one. */
  base: Value<number>;
  /** W-33: the funds with the figure that the debt look-through leaves out (a fund can carry a yield without debt analytics),
   * their market value, and the share of `base` that is looked through (ratio, 1 when none is left out). */
  outside: { holdingIds: HoldingId[]; cr: Value<number>; lookedThrough: Value<number> };
};

export type DebtLookthrough = LookthroughBlock & {
  buckets: RatingBuckets;
  /** The seven groups, in rank order; a group the scope does not hold has no line; never folded. */
  ratingGroups: LookthroughSeries;
  /** Every credit rating label as the source gives it; the labels the house map places outside the credit ratings (derivatives,
   * fund units, gold and silver, REITs, deposits) are one line beside them, "Others" (CR-0040, item 1). */
  ratings: LookthroughSeries;
  sectors: LookthroughSeries;
  /** Shares of `issuerBase`: the issuers, one line for what is no issuer (its detail in `notIssuers`), and what the source does
   * not list. */
  issuers: LookthroughSeries;
  /** CR-0040 (item 5): the lines of the issuer lists that are no issuer (engine/lookthrough/issuer-lines.ts), shares of `issuerBase`. */
  notIssuers: LookthroughSeries;
  /** CR-0040 (item 4): what the issuer shares are of: the debt looked through and the bonds held directly without a record. */
  issuerBase: { exposure: Value<number>; directBonds: { holdingIds: HoldingId[]; cr: Value<number> } };
  /** Yield to maturity, 'pct', and modified duration, 'years'. */
  ytm: DebtAverage;
  modifiedDuration: DebtAverage;
  /**
   * KI-039 (A14, additive; no view reads it yet; Q-80 c default: one issuer table, with the top-30 truncation reported as
   * coverage). Per debt holding, the share of its scheme's debt that the source's issuer list (at most 30 issuers) covers,
   * 'pct': the issuers' shares over the scheme's total as its record states it (the rating mix, given over every paper, cash
   * included); missing, with the reason, when the record states no total or zero, or when the issuers add to more than it.
   * `pct` is the value-weighted figure over the holdings that have one, by debt exposure, with `coverage` (the share of the
   * debt exposure those holdings carry) when some have none; missing when none has one.
   */
  issuerCoverage: {
    pct: Value<number>;
    /** One per debt holding of the block, in review order. */
    schemes: Array<{ holdingId: HoldingId; sourceKey: string | null; pct: Value<number> }>;
    /** The holdings whose scheme has no figure, in review order. */
    without: HoldingId[];
  };
  /**
   * CR-0027 round 3 (additive): per debt holding of the block, in review order, its debt exposure and the part of it in the
   * "Cash & Equivalents" rating group, crore (the rating map's group, as `ratingGroups` reads it). The IPS cash row weighs
   * each holding's cash share by the debt the IPS Debt row counts for it (engine/ips.ts).
   */
  cashByHolding: Array<{ holdingId: HoldingId; exposureCr: number; cashCr: number }>;
};

// ---------------------------------------------------------------------------------------------------------------
// Overlap

/**
 * A fund of the overlap matrix: one per portfolio record, whatever the number of holdings, clients or distributors that
 * hold it. The selection chips (U-26) read the fund's holdings, as a union: asset class `Holding.assetClass`, product
 * `Holding.product`, category `Holding.categoryLabel`, client and distributor the two lists below.
 */
export type OverlapFund = {
  /** The index in `OverlapResult.funds`, which the pairs name. */
  index: number;
  /** The portfolio record, as its source names it: the fund's identity across the scopes of one review. */
  sourceKey: string;
  /** The fund's label: its first holding's instrument name, as the review shows it (W-23, additive: the view reads it here). */
  label: string;
  provider: LookthroughProvider;
  asOn: Value<DayNumber>;
  /** In review order; the first one's instrument name is the fund's label. */
  holdingIds: HoldingId[];
  /** Each distinct value among the fund's holdings, in review order; a holding without one adds none. */
  clientIds: ClientId[];
  distributorIds: DistributorId[];
  /** The market value of `holdingIds`, Crore. */
  cmv: Value<number>;
  /** Distinct companies in the portfolio, and the weight they add up to, percent number: no sum of common weights can exceed
   * it (a pair from 99.5 on reads 100, which can be above it). */
  companies: number;
  listedPct: Value<number>;
  /** W-71 (DIV-03's "fund weights"): `cmv` as a percent of the SCOPE's total market value (ScopeBasis.cmv), rounded to two
   * decimals; missing, naming the fund, when either is missing, zero, negative or not finite (never 0). The base is a default
   * awaiting the owner (engine/overlap.ts FUND_WEIGHT_BASE_DEFAULT). */
  weightPct: Value<number>;
  /** W-85 (KI-402, additive): true when a holding of the fund is routed to both sleeves (`HoldingLookthrough.expected` holds
   * 'equity' and 'debt'): asset class 'Hybrid', an arbitrage category, or a blank class whose scheme is found only in
   * HYBRID_ANALYTICS. It follows the holding's route, not the block the record was found in (a hybrid found through the
   * EQUITY_ANALYTICS fallback is still hybrid). Every fund of the matrix has a known route (a blank class matching no or
   * several blocks is excluded, a fund of funds is excluded, a fund with no record has no company list), so no unknown is
   * read as false here. Read by the overlap's list of the hybrid funds (views/overlap.ts hybridFundsNote). */
  hybrid: boolean;
  /** CR-0036: a PMS or AIF strategy, which the count of fund pairs leaves out (engine/overlap.ts comparedFunds). */
  strategy?: true;
};

/**
 * Two funds and the weight they have in common: the sum over common companies of the smaller of the two weights, each as
 * its source reports it in the whole fund, never re-based to the listed part or to the equity sleeve. The companies behind a
 * pair are not carried: neither the live page nor the M4 scope shows them.
 */
export type OverlapPair = {
  /** Fund indexes, a < b. The matrix is symmetric and its diagonal is 100 by definition, so neither is repeated. */
  a: number;
  b: number;
  /** The common weight, rounded to two decimals; 99.5 and above reads 100 (E-40). 0 is a real figure: none in common.
   * A fund enters the matrix only with a company list, so every pair has a figure; were one missing, it would be at or above
   * no threshold. */
  pct: Value<number>;
  commonCompanies: number;
};

/** The overlap of one scope (E-40). */
export type OverlapResult = {
  funds: OverlapFund[];
  /** Every pair once, by a then b. Empty with fewer than two funds. */
  pairs: OverlapPair[];
  /** Why there is no pair to show; null when there is one. */
  unavailable: MissingValue | null;
  /** The funds the scope holds without a company list, in review order, each with its reason: not in the matrix, and never
   * shown as 0% overlap. One entry per holding. CR-0076 (D491): the arbitrage funds too, code 'arbitrage-fund', left out by rule
   * and not for want of a list (engine/overlap.ts withoutCompanyList gives the list without them). */
  notCovered: LookthroughExclusion[];
};

/**
 * What the analyst has chosen to see, computed by the engine so that the screen, the slide and the picture cannot
 * differ: the funds picked and the "pairs at or above" threshold.
 */
export type OverlapSelection = {
  /** Fund indexes, in the order of `funds`. */
  selected: number[];
  thresholdPct: number;
  /** The pairs among the selected funds at or above the threshold, largest first. */
  pairs: OverlapPair[];
  /** The number of pairs among the selected funds, whatever their overlap. */
  pairsAmongSelected: number;
};

// ---------------------------------------------------------------------------------------------------------------
// Fund houses

export type AmcLine = {
  /** The canonical house key (engine/match/amc.ts amcKey). */
  key: string;
  name: string;
  holdingIds: HoldingId[];
  cr: Value<number>;
  /** Share of the scope's mutual-fund book. */
  pct: Value<number>;
  /** Strictly above the cap; null when the scope has no cap test (`AmcConcentration.capPct` null). */
  breach: boolean | null;
};

/**
 * Fund-house concentration (E-23; OD-1, OD-33, OD-34): the share of the mutual-fund book per house. A PMS, AIF, SIF or
 * share of the same group is outside the book and outside the cap. Holdings with no house given count in the book and in
 * no house. A mutual-fund row of negative value is in no share: it is listed in `excluded` (the owner's ruling of 3 Dec 2026),
 * so every share lies between 0 and 100.
 */
export type AmcConcentration = {
  /** The mutual-fund book, Crore: the denominator. Missing when the scope holds no mutual fund. */
  book: Value<number>;
  bookHoldings: number;
  /** The cap, percent number. Null for a client's or an advisor's own book: the cap is tested on the family only (OD-1; the
   * owner's ruling of 3 Dec 2026), so such a scope has the shares and no breach, no cap test and no `capSafe`. */
  capPct: number | null;
  /** Largest first. With `notGiven` they sum to 100. */
  houses: AmcLine[];
  notGiven: null | {
    holdingIds: HoldingId[];
    cr: Value<number>;
    pct: Value<number>;
    /** True when no house could exceed the cap even if it held every one of these holdings; null without a cap test. */
    capSafe: boolean | null;
  };
  /** The sum of the unrounded shares of `houses` and `notGiven` (100 up to floating error), for a total row; missing when the
   * book has no positive value (W-23, additive). */
  pctTotal: Value<number>;
  /** The keys of the houses above the cap, largest first; null without a cap test (never an empty list for "not tested"). */
  breaches: string[] | null;
  /** Mutual-fund rows of negative value, left out of the book and of every share, each with its reason (code
   * 'value-not-positive'), in review order. */
  excluded: LookthroughExclusion[];
  /** The scope's included holdings outside the mutual-fund book. */
  outsideBook: { holdings: number; cmv: Value<number> };
  /** W-38 (additive; rule bank §2 `amc.top2Pct`, CON-02): the two largest HOUSES of `houses` together, as a share of the
   * mutual-fund book. The funds with no house given are in the book and in no house (OD-34), so they are in the base and never
   * one of the two. One house gives n = 1; missing when the book has no positive value or names no house. */
  top2: TopShare;
};

// ---------------------------------------------------------------------------------------------------------------
// The review

/**
 * How a scope's hybrid records whose two sleeve weights add up to more than 100 (`SleeveSum.rule` not 'vendor-rows') are
 * treated where equity and debt are added (KI-342): 'withheld' the shares of the market value are missing with their reason,
 * 'flagged' they are given with the holdings named. With the owner, NOT decided; 'withheld' until the owner answers.
 */
export type SleeveExcessTreatment = 'withheld' | 'flagged';

/**
 * The scope's market value split by look-through (the owner's ruling of 3 Dec 2026, "Show gross and net": the family's equity
 * allocation uses NET equity, gross is shown beside it). Each amount is Crore and a share of the scope's market value
 * (`EquityAmount`). The five lines `netEquity`, `debt`, `otherDerivatives`, `notLookedThrough` and `excess` add up to `total`,
 * the scope's market value, holding by holding: a hybrid record the vendor's rows rule has net equity + debt and cash + other
 * derivatives = 100. Gross equity is never added to debt: `grossEquity`, `shortFutures` and `soldOptions` stand beside the
 * total (gross + short futures + sold options - `flagHedged` = `netEquityUnfloored`; that + `arbitrageFloor` = `netEquity`).
 * `flagHedged` and `arbitrageFloor` are details inside the lines, not lines (W-23: the owner's rulings of 3 Dec 2026). Lines may
 * be negative.
 *
 * CR-0076 (D490): an arbitrage fund has no net equity, also where its shares are more than its short futures; its whole value is
 * on the line `debt`: its debt part, which the debt block counts, and its shares and cash, `arbitrageCash`. Nothing of it is in the
 * other lines, in `flagHedged`, in `arbitrageFloor` or in the figures beside the total. These two then concern only an arbitrage fund
 * whose record does not allow the split (`ArbitrageParts.notSplit`), which counts by the rulings of 3 and 4 Dec 2026.
 */
export type LookthroughAllocation = {
  /** Equity less the short futures, the sold options and the equity the arbitrage flag hedges; an arbitrage scheme's net below 0
   * is taken as 0 (the owner's ruling of 3 Dec 2026). Below 0 only for a scheme that is not arbitrage (`netBelowZero`). */
  netEquity: EquityAmount;
  /** The same before the floor of arbitrage schemes: the true figure, beside the line (W-23, additive). */
  netEquityUnfloored: EquityAmount;
  /** What the floor added to net equity (0 or above), taken off the same schemes' debt and cash: inside `netEquity` and `debt`
   * (W-23, additive). The floor is the owner's ruling; taking the amount off debt and cash is a default awaiting the owner. */
  arbitrageFloor: EquityAmount & { holdingIds: HoldingId[] };
  /** The equity of a scheme hedged by the arbitrage flag (E-134; no legs listed). Shown "As debt and cash" (the owner's ruling of
   * 3 Dec 2026): inside `debt`, not a line; the amount is kept so a note can state it. */
  flagHedged: EquityAmount & { holdingIds: HoldingId[] };
  /** The debt and cash sleeve (net of negative cash for a record the rows rule), plus `flagHedged`, less `arbitrageFloor`, plus
   * `arbitrageCash`. */
  debt: EquityAmount;
  /** CR-0076: the shares and the cash of the arbitrage funds together, inside `debt`; absent when the scope has no such fund split. */
  arbitrageCash?: EquityAmount & { holdingIds: HoldingId[] };
  /** Interest-rate swaps and other negative derivatives of records the rows rule: not an equity hedge, in neither sleeve. */
  otherDerivatives: EquityAmount;
  /** Value in no sleeve: excluded holdings (by design or for want of data, a negative value included) and the part of a
   * holding its look-through does not explain. */
  notLookedThrough: EquityAmount;
  /** W-29b (review B1, additive): `notLookedThrough` holding by holding, so a screen lists every holding behind the line.
   * `leftOut`: each holding with an exclusion in either sleeve (a holding the base file files under debt, as a gold bond,
   * included), largest amount first, with its part of the line (its whole value when no sleeve looks it through; the part a
   * missing sleeve leaves out otherwise; its own missing value when the value is not given) and its exclusions, one per
   * code and reason. `unexplained`: the rest of the line, the part of looked-through records their weights do not explain
   * (weights that do not add up to 100). `leftOut.cr` + `unexplained.cr` = `notLookedThrough.cr`. */
  notLookedThroughBy: {
    leftOut: EquityAmount & { holdings: AllocationLeftOut[] };
    unexplained: EquityAmount & { holdingIds: HoldingId[] };
  };
  /** Below 0 or 0: what the records of `holdingIds` count above their value (two stated weights over 100, not ruled). */
  excess: EquityAmount & { holdingIds: HoldingId[]; treatment: SleeveExcessTreatment };
  /** The scope's market value: the sum of the five lines above. */
  total: EquityAmount;
  /** Beside the total, never added to debt: gross equity (= `EquityLookthrough.effective.gross`), and the short futures and
   * sold options of records the rows rule (0 or below). */
  grossEquity: EquityAmount;
  shortFutures: EquityAmount;
  soldOptions: EquityAmount;
  /** The one definition of "net below zero" (engine/lookthrough/net.ts), for the allocation and the equity screen alike: the
   * holdings whose net equity is below 0 after the floor of arbitrage schemes (a scheme that is not arbitrage whose legs are
   * larger than its shares); kept, not clamped. */
  netBelowZero: HoldingId[];
};

/** A holding behind the "Not looked through" line (W-29b, review B1): its part of the line and why it is left out. */
export type AllocationLeftOut = EquityAmount & {
  holdingId: HoldingId;
  /** The holding's exclusions in both sleeves, one per code and reason, in sleeve order (equity, then debt). */
  exclusions: LookthroughExclusion[];
};

/**
 * The arbitrage funds of a scope (CR-0076, D490; engine/lookthrough/arbitrage.ts): each is two parts that add up to 100, its shares
 * and its cash (net of what stands against its short futures), which the equity block counts as cash, and the rest, its debt
 * papers and its units of debt funds, which the debt block counts. `HoldingLookthrough` keeps the fund as held.
 */
export type ArbitrageParts = {
  /** The funds split, in review order; percent numbers of the holding. `debt`: the debt part as the debt block reads it, its mixes
   * without the cash, as shares of the part; null where the fund has none. */
  funds: Array<{ holdingId: HoldingId; cashPct: number; debtPct: number; debt: HoldingLookthrough['debt'] }>;
  /** The arbitrage funds whose record does not allow it, counted as before the rule, each with why (no guess is made). */
  notSplit: Array<{ holdingId: HoldingId; reason: string }>;
  /** The two blocks with every fund as held, for the one reader the rule does not move: the IPS cash row (the owner's rulings of 22 Dec
   * 2026; D494; engine/ips-arbitrage.ts). Null when no fund is split: `equity` and `debt` are the same then. */
  asHeld: null | { equity: EquityLookthrough; debt: DebtLookthrough };
  /** The equity block on the shares alone (D527, D528, D530): without the cash of these funds, so each share is the one of `equity` / (100
   * less that cash). What judges a market cap, a sector or a company reads it, through engine/lookthrough/block.ts sharesOf; the tables
   * print `equity`. Null when `equity` has no such cash. Its exposure is missing, with the reason, when nothing else is held. */
  sharesAlone: EquityLookthrough | null;
};

/** Everything of one scope, computed on that scope's holdings and re-based to it (I-45, Q-57). */
export type ScopeLookthrough = {
  basis: ScopeBasis;
  equity: EquityLookthrough;
  debt: DebtLookthrough;
  overlap: OverlapResult;
  amc: AmcConcentration;
  allocation: LookthroughAllocation;
  /** CR-0076: absent when the scope has no arbitrage fund with a look-through record. */
  arbitrage?: ArbitrageParts;
};

/** Included holdings that no scope of a kind covers: shown on their own line, never spread (Q-57). */
export type UnassignedHoldings = { holdingIds: HoldingId[]; cmv: Value<number> };

/**
 * The look-through of a review, for `Review.lookthrough` (I-41). Scopes in the order of the returns engine: the family,
 * each client in review order, each distributor of the base file. The client scopes and `unassigned.client` together
 * are the family; so are the advisor scopes and `unassigned.advisor`.
 */
export type ReviewLookthrough = {
  scopes: ScopeLookthrough[];
  unassigned: { client: UnassignedHoldings; advisor: UnassignedHoldings };
  /** One per included holding, in review order: what each figure above is built from. */
  holdings: HoldingLookthrough[];
};
