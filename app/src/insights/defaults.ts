// The figures the CIO tests compare against, in one place (W-198). Two kinds:
//   - D-030's approved thresholds (observations/thresholds.json), read from the table, never restated: they stay as
//     floors (the Moderator's decision 1a), and rupee and share materiality sit on top of them;
//   - FRAMEWORK's figures that no decision has approved yet: each is a DEFAULT AWAITING THE OWNER, listed in the W-198
//     report under "Owner questions". Changing one changes findings, so each change is a recorded decision.

import { OBSERVATION_THRESHOLDS } from '../observations/thresholds.ts';

const T = OBSERVATION_THRESHOLDS.values;

/** D-030 floors (approved, 22 Oct 2026). */
export const D030 = Object.freeze({
  /** A line under this share of the book is small (rule bank DIV-11's floor). */
  smallPositionPct: T.small_position_pct,
  /** An overlap pair at or above this is high: the band clusters are built at. */
  pairHighPct: T.overlap_pair_high_pct,
  pairVeryHighPct: T.overlap_pair_very_high_pct,
  /** Positions per distinct company that flag "many funds, few companies", and the headline level. */
  multiplicityFlag: T.multiplicity_flag,
  multiplicityHeadline: T.multiplicity_headline,
  /** Tenors a fund must lag on to be persistent. */
  persistenceTenors: T.persistence_tenors,
  /** A fund under this share of the book is too small for a performance finding. */
  materialityMinWeightPct: T.materiality_min_weight_pct,
});

/** Defaults awaiting the owner (FRAMEWORK figures, or the worker's where FRAMEWORK gives none). */
export const INSIGHT_DEFAULTS = Object.freeze({
  /** Evidence class: coverage of the affected value for high, and for moderate (below: data limited). FRAMEWORK. */
  classHighCoverage: 0.9,
  classModerateCoverage: 0.6,
  /** An input older than this many days before the review is stale (one quarter; D-030 stale_valuation_days). */
  staleDays: T.stale_valuation_days,
  /** CIO-A1 relevant when equity funds are at least this share of the book. FRAMEWORK. */
  a1EquityFundMinShare: 0.2,
  /** CIO-A2 relevant when a cluster holds at least this share of the value of the funds in the matrix. FRAMEWORK ("of equity funds"). */
  a2ClusterMinShareOfEquity: 0.1,
  /** CIO-A2: the bands of the pair counts on page 2. FRAMEWORK. */
  pairBandsPct: [30, 40, 50] as readonly number[],
  /** CIO-A3: a category stacks with this many funds, or with two or more funds each above this share of equity funds. FRAMEWORK. */
  a3MinFunds: 3,
  a3BigFundShareOfEquity: 0.1,
  /** CIO-A4: a line under this value (Crore) is sub-scale too (worker's default: the reference deck's "under Rs 1 Cr"
   * floor; makes the test depend on the size of the book, owner's section 8). */
  a4TicketFloorCr: 1,
  /** CIO-A4 relevant when the sub-scale lines together hold at least this share of the book. FRAMEWORK. */
  a4MinTotalShare: 0.03,
  /** Rupee test of a cost or return finding: below both of these it is supporting information only. FRAMEWORK. */
  rupeeFloorPerYear: 100_000,
  bookBpsFloor: 2,
  /** CIO-H1 relevant from this many rupees a year. FRAMEWORK. */
  h1MinRupeesPerYear: 100_000,
  /** Severity bands (worker's defaults): a cost or return finding is 'attention' from these, else 'watch'. */
  attentionRupeesPerYear: 1_000_000,
  attentionBookBps: 10,
  /** A risk or construction finding is 'attention' from this share of the book, else 'watch' (worker's default). */
  attentionShare: 0.25,
  /** CIO-D2 readings from the rank in category (D238, the Moderator's): rank/of at or under the first is "Consistent
   * outperformer" (top quarter), above the second "Persistent underperformer" (bottom quarter), between "In line with peers". */
  readingTopRankFrac: 0.25,
  readingReviewRankFrac: 0.75,
  /** select.ts: a child merges into the "same job" parent when at least this share of its value is in the parent's funds. */
  mergeOverlapShare: 0.5,
  /** pages.ts: rows on page 2's lists. */
  topPairs: 15,
  topCompanies: 15,
  /** Page 2 is mandatory from this many equity funds (FRAMEWORK d). */
  page2MinEquityFunds: 3,
});

/** W-199 (part 2): FRAMEWORK's figures for the part-2 tests, the Moderator's D236, and the worker's defaults where neither
 * gives one; each is a DEFAULT AWAITING THE OWNER unless marked D236. */
export const PART2_DEFAULTS = Object.freeze({
  /** CIO-B1: a company relevant from this share of the book (FRAMEWORK) when reached through at least this many lines
   * (worker's: "through several wrappers"). */
  b1CompanyMinShare: 0.02,
  b1MinLines: 2,
  /** CIO-B3: the top sector relevant from this share of listed equity (FRAMEWORK; the IPS single-sector row reads 35% too).
   * FRAMEWORK's other route, 1.3 times a broad index's weight, needs an index proxy no fact gives: not used. */
  b3SectorMaxPctOfEquity: 35,
  /** CIO-B4: a manager relevant when running at least this share of the equity funds' value (FRAMEWORK), across at least
   * this many funds (worker's: one fund is no concentration across funds). */
  b4ManagerMinShare: 0.15,
  b4ManagerMinFunds: 2,
  /** CIO-B5: the largest line at least this share of the book, or the five largest at least this (FRAMEWORK). */
  b5TopLinePct: 10,
  b5Top5Pct: 30,
  /** CIO-C2: relevant when at least this share of the direct book is in companies the funds own (FRAMEWORK). */
  c2MinShareOfDirect: 0.5,
  /** CIO-C3: a line of at least this share of the book (FRAMEWORK), behind its benchmark by at least this (PERF-06's
   * printed-gap floor, 0.10 points). */
  c3MinLinePct: 10,
  c3MinGapBp: 10,
  /** CIO-D4: the largest gain at least this share of the book's gain (FRAMEWORK). */
  d4TopGainShare: 0.4,
  /** CIO-D5 (worker's): a debt holding's XIRR implausible this far above the higher of its benchmark XIRR and the debt funds'
   * YTM; an annualised figure under this many days whose gap to its benchmark is at least this. */
  d5DebtExcessBp: 400,
  d5ShortDays: 365,
  d5ShortGapBp: 1000,
  /** CIO-E1: effective equity above labelled by at least this share of the book (FRAMEWORK). */
  e1MinGapShare: 0.05,
  /** CIO-F1: an issuer relevant from this share of all debt when no IPS profile is given (FRAMEWORK; the profile's single
   * issuer row is used when it is). */
  f1IssuerMinPctOfDebt: 15,
  /** Positives (worker's): laggards under this share of fund money (the ticket's example); debt of high quality when the
   * high-grade bucket holds at least this share of the credit exposure. */
  positiveLaggardMaxShare: 0.05,
  positiveHighGradeMinPct: 90,
  /** Page 1 (FRAMEWORK b.7): up to five "what is right", six "needs attention", two of one family; the overall view rests
   * on up to three ranked facts. */
  page1Positives: 5,
  page1Attention: 6,
  page1PerFamily: 2,
  page1OverallFacts: 3,
  /** D255 (the Moderator's decision, W-205 round 5; replaces W-201's "25 bp and above its ratio"): a cash, index or
   * exchange-traded fund lags on a tenor only when it trails its benchmark by more than its own expense ratio PLUS this. */
  d1CostMarginBp: 25,
});

/** W-201: the Moderator's decisions D237 for page 1 and its text. Each is a DEFAULT THE OWNER CAN OVERTURN (marked D237). */
export const PAGE1_DEFAULTS = Object.freeze({
  /** D237.1: the order of "needs attention" on page 1, by family group; within a group by materiality. A cost finding that
   * needs attention always keeps a place (at most one merged cost item). */
  attentionGroups: [
    ['concentration', 'direct-equity', 'debt', 'allocation'], ['same-job'], ['performance', 'quality'], ['cost'], ['data'],
  ] as ReadonlyArray<readonly string[]>,
  costKeepsPlace: true,
  /** D237.2: CIO-B4's manager branch is supporting only until the data carries a lead-manager field. */
  b4ManagerSupportingOnly: true,
  /** D237.3: at most this many company exposures (CIO-B1, alone or merged) reach page 1. */
  page1Companies: 2,
  /** D237.4: an observation on page 1 holds at most this many sentences and about this many words (the lint's hard limit
   * is page1HardWords). */
  page1Sentences: 4,
  page1Words: 75,
  page1HardWords: 80,
  /** D237.5: counts of things under ten are written as words everywhere; one rupee unit per sentence. */
  countsInWords: true,
  /** The overall view: at most this many sentences. */
  overallSentences: 2,
  /** D238 (the Moderator's): CIO-B1 counts a company from this share of the book when it is reached through funds only;
   * PART2_DEFAULTS.b1CompanyMinShare (2%) applies when a direct share or a debt route is one of its lines. */
  b1CompanyFundsOnlyShare: 0.05,
  /** W-201 round 2 (D238 refined): the direct or debt route opens the 2% floor only at 0.5% of the book or more. */
  b1RouteMinShare: 0.005,
  /** D240 (the Moderator's, W-201 round 2): within "needs attention" a breach of a stated limit of the profile comes first,
   * then the larger rupee effect a year where both are priced; fund costs count as a breach (and may enter the overall
   * view) only this many basis points or more above the ceiling. */
  costBreachBp: 25,
  /** W-201 round 2 (the Moderator's 3): CIO-D2 needs attention only when the Persistent underperformers hold at least
   * this share of the equity fund money, or more than the Consistent outperformers. */
  d2PoorMinShare: 0.1,
  /** W-201 (review item 6): CIO-B5's five largest lines of any kind count only from this share of the book (diversified
   * funds); the 30% rule (PART2_DEFAULTS.b5Top5Pct) reads single-issuer lines only. The review's figure. */
  b5Top5AllLinesPct: 50,
  /** W-201 (review item 12): CIO-A4's Rs 1 Cr ticket floor applies only to a line under this share of the book (percent). */
  a4TicketMaxPct: 5,
  /** W-201 (review item 12): CIO-D4 needs the book's gain to be at least this share of the invested value, and the line's
   * gain at least this many Crore (Rs 10 lakh); it is 'watch' unless its benchmark does not fit or CIO-D5 flags it. */
  d4MinBookGainShare: 0.05,
  d4MinLineGainCr: 0.1,
});

/** W-208 (stage 2): FRAMEWORK's figures for the stage-2 tests and the worker's defaults where FRAMEWORK gives none. Each is
 * a DEFAULT AWAITING THE OWNER ("FRAMEWORK" marks the framework's own figure); listed in the W-208 report. */
export const STAGE2_DEFAULTS = Object.freeze({
  /** CIO-D3: an active equity fund is read from this share of the book, percent (FRAMEWORK). */
  d3MinFundPct: 2,
  /** CIO-D3: 3Y alpha against the category's average at least this (percent) is ahead, at most minus this behind; between,
   * level. W-208 round 2: 1.0 (V-195: a three-year alpha's error is wider than half a point; was 0.5). */
  d3AlphaBandPct: 1.0,
  /** CIO-D3 (worker's): downside capture at or under this (percent) "falls clearly less"; at or above 100 "falls as much". */
  d3LowCapturePct: 95,
  /** CIO-D3 (worker's): the positive needs the "earned" funds to hold at least this share of the funds read. */
  d3PositiveMinShare: 0.5,
  /** CIO-F2: relevant when the debt look-through is at least this share of the book (FRAMEWORK). */
  f2MinDebtShare: 0.1,
  /** CIO-F2 (worker's): the source's "AA & Below" group at least this share of the debt exposure, percent. */
  f2LowGradeMinPctOfDebt: 10,
  /** CIO-F3: one maturity year at least this share of the bonds dated by name, percent (FRAMEWORK). */
  f3YearMinPctOfBonds: 30,
  /** CIO-G1: relevant from this many PMS and AIF lines (FRAMEWORK) holding at least this share of the book (FRAMEWORK d). */
  g1MinLines: 4,
  g1MinShare: 0.05,
  /** CIO-G1 (worker's): the SEBI minimum ticket, Crore: a line now worth less is under its own product's floor. */
  g1PmsTicketCr: 0.5,
  g1AifTicketCr: 1,
  /** CIO-G3: an AIF line held at least this many years (FRAMEWORK). */
  g3MinYears: 3,
  /** CIO-D6 (W-208 round 5): an index fund or ETF trails its index when the gap is beyond its own expense ratio plus this
   * margin (D255's rule for stage 1's cost-tracked funds), on more than one period; a holding of at least this share of
   * the book, percent (the worker's default, awaiting the owner). */
  d6CostMarginBp: 25,
  d6MinFundPct: 1,
  /** CIO-D6 (W-217, the Moderator's decision D259, awaiting the owner): an index fund or ETF needs attention only when its
   * gap beyond its own fee exceeds the median gap beyond fee of the other funds that track the same index (same plan kind,
   * same dates) by more than this margin, basis points, on both periods, with at least d6MinPeers peers on each. */
  d6PeerMarginBp: 25,
  d6MinPeers: 3,
  /** CIO-H3: a fund of funds from this share of the book, percent (FRAMEWORK). */
  h3MinFundPct: 1,
  /** CIO-X2: recent money from this share of the invested value (FRAMEWORK), within this many days of the review. */
  x2RecentMinShare: 0.3,
  x2RecentDays: 365,
  // W-208 round 2 (D252)
  /** CIO-X4: the highest slab rate before surcharge and cess (both regimes, tax year 2026-27): the upper figure prices every
   * gain without a flat rate at it, with the year's highest surcharge and cess from engine/tax/rules.ts. */
  x4TopSlabRate: 0.3,
  /** CIO-X4, a ONE-OFF cost: material from both this many rupees and this share of the value sold; attention from both
   * of the second pair (worker's defaults). */
  x4MinRupees: 100_000, x4MinShareOfValue: 0.01,
  x4AttentionRupees: 1_000_000, x4AttentionShareOfValue: 0.03,
  /** CIO-D3 (V-195 item 3): the positive needs the funds read to cover at least this share of the eligible money. */
  d3PositiveMinCoverage: 0.9,
  /** CIO-I2 (V-195): the breach is "attention" only from this many years beyond the band (and the loss on the excess at
   * least the attention floor in rupees or basis points of the book); below it, watch. */
  i2BreachFloorYears: 0.25,
  /** CIO-F2 (V-195 item 12): a default leads ("attention") only from D-030's 1% of the book or this many rupees. */
  f2DefaultAttentionRupees: 1_000_000,
});
