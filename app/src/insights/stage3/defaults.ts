// The figures the stage-3 calculations compare against (W-215). Each is a DEFAULT AWAITING THE OWNER unless it is marked as
// read from an earlier table (FRAMEWORK's own figure, or a decision already recorded for stage 1 or 2, read from there and
// never restated). Changing one changes findings, so each change is a recorded decision. Listed in the W-215 report.

import { PAGE1_DEFAULTS, PART2_DEFAULTS } from '../defaults.ts';

export const STAGE3_DEFAULTS = Object.freeze({
  // ------------------------------------------------------------------ economic look-through (page 3, CIO-B7)
  /** A company is a hidden concentration from this share of the WHOLE portfolio (D238's funds-only floor of CIO-B1, read
   * from PAGE1_DEFAULTS so the two tests never disagree on when a company reached through funds matters). */
  b7CompanyMinShare: PAGE1_DEFAULTS.b1CompanyFundsOnlyShare,
  /** A sector is a hidden concentration from this share of the equity looked through, percent (CIO-B3's FRAMEWORK figure,
   * read from PART2_DEFAULTS). */
  b7SectorMinPctOfEquity: PART2_DEFAULTS.b3SectorMaxPctOfEquity,
  /** "Arrives mostly through managed products": at least this share (0 to 1) of the company's or sector's equity rupees
   * comes through funds, PMS or AIF rather than shares held directly (worker's default). */
  b7ManagedMinShare: 2 / 3,
  /** Rows of the company table (the rest are summed in one line, never dropped). */
  b7TopCompanies: 25,

  // ------------------------------------------------------------------ liquidity (page 12, CIO-E3)
  /** CIO-E3: relevant when the money with no stated exit, or locked beyond `e3LockedYears` years, is at least this share of
   * the portfolio (FRAMEWORK's "locked share at least 20%"). */
  e3LockedMinShare: 0.2,
  /** CIO-E3: a lock or a maturity this many years or more after the review counts as locked (worker's default, N). */
  e3LockedYears: 3,
  /** ELSS: the statutory lock-in from each purchase, years (the scheme rules; not a judgement). */
  elssLockYears: 3,
  /** Retirement and children's schemes: the lock-in from each purchase, years, or until the age the scheme names, whichever
   * is earlier (SEBI's rule for solution-oriented schemes; not a judgement). The age is not on file, so the five years are
   * the latest end (W-225). */
  solutionLockYears: 5,
});

/** The input each stage-1, 2 or 3 "could mislead" code says was lacking, in words: the label of a gap on the data and
 * methodology page. W-225 (V-206 item 7): this is a list of LABELS, not an allow-list: every code a finding carries is a gap
 * unless READING_CODES names it, and a code with no label here is listed under its own code with a neutral label. */
export const GAP_INPUTS: Readonly<Record<string, string>> = Object.freeze({
  // stage 1 and part 2 guards
  'not-looked-through': 'a company list or holdings statement for the line',
  'no-fee-on-file': 'the fee of the line',
  'unscored-not-weak': 'a rank in category for the fund',
  'return-data-to-confirm': 'plausible return figures for the line',
  'hybrid-no-split': 'the equity and debt split of the hybrid fund',
  'manager-not-lead': 'a lead-manager field in the fund-manager data',
  // stage 2 caveats
  'duration-not-on-file': 'the modified duration of the fund',
  'underlying-fee-not-on-file': 'the expense ratios of the schemes a fund of funds holds',
  'direct-bonds-no-duration': 'the duration of the bonds held directly',
  'top-ups-unseen': 'the dates of later purchases (the file gives the first)',
  'slab-rate-not-on-file': 'the client\'s slab rate',
  'lots-not-split': 'the lot dates of the holding',
  'index-not-identified': 'the index an index fund follows',
  'index-return-not-on-file': 'the index return for the period',
  'commitment-not-drawn': 'the AIF commitment and the amount drawn',
  'name-ambiguous': 'a maturity date for the bond',
  // stage 3
  'liquidity-not-placed': 'the redemption or maturity terms of the holding',
  'exit-load-not-on-file': 'the exit-load terms of the fund',
  'lock-in-lots-unseen': 'the dates of each purchase (each is locked in on its own)',
  'lock-in-age-unseen': 'the age at which the lock-in of a retirement or children\'s scheme ends',
  'pms-exit-load-not-on-file': 'the exit-load terms of the PMS',
  // W-225: codes V-206 found left out
  'index-not-read': 'a reading of the passive fund (its index is not read for alpha)',
  'call-date-not-maturity': 'the maturity date of the callable bond',
  'cat3-open-ended': 'the terms of the Category III AIF (open- or closed-ended)',
  'purchase-first-row': 'the dates of later purchases (the file gives the first row)',
  'rank-date': 'the date of the rank in category',
  'maturity-from-name': 'a maturity date on file (it is read from the name)',
  'vintage-from-purchase': 'the AIF\'s own vintage date (it is read from the purchase)',
  // W-229 (V-206 recheck at 2943c7f1, W6): the code of CIO-D6 that lacked words
  'peers-too-few': 'the returns of enough other funds on the same index',
});

/** W-225 (V-206 item 7): the codes that are a note on how a figure was read, not a lacking input: listed on the data and
 * methodology page as readings, never as gaps (the worker's list, for the owner to overturn). Every other code is a gap. */
export const READING_CODES: Readonly<Record<string, string>> = Object.freeze({
  'alpha-is-approximate': 'the alpha is read from the fund\'s own figures', 'alpha-not-category-relative': 'the alpha is absolute, not against the category',
  'benchmark-choice': 'the benchmark the fund names is the one compared', 'category-as-written': 'the category as the base file writes it',
  'contribution-not-attribution': 'a contribution, not an attribution', 'distributions-in-xirr': 'distributions are inside the XIRR',
  'etf-read-on-nav': 'an ETF read on its NAV', 'exemption-not-applied': 'the yearly exemption is not applied',
  'gold-bond-excluded': 'gold bonds are left out of the maturity table', 'hedged-net': 'arbitrage legs counted net of their hedge',
  'hybrid-equity-pair': 'a hybrid and an equity fund compared', 'hybrid-excluded': 'hybrids left out of the count',
  'index-active-pair': 'an index and an active fund compared', 'index-inflates': 'index funds raise the overlap',
  'joint-holders': 'more than one holder', 'liquid-at-top': 'a liquid fund is the largest line', 'name-rule': 'a rule on the name',
  'not-diversified': 'a fund that is not diversified is left out', 'own-layer-in-h2': 'the fund\'s own layer is in the cost',
  'parallel-shift': 'a parallel shift of rates', 'perpetual-no-maturity': 'a perpetual bond has no maturity',
  'plan-from-name': 'the plan is read from the scheme name', 'rating-map-default': 'the rating map in force is the default',
  'return-checked-by-d5': 'the return is checked by CIO-D5', 'satellite-not-clutter': 'satellites are not counted as clutter',
  'sector-label-match': 'the sector matched by its label', 'smart-beta-own-index': 'a smart-beta fund against its own index',
  'sovereign-excluded': 'government paper counts toward the single-issuer limit; it is read apart from the companies', 'unrated-not-junk': 'unrated paper is not read as junk',
  'window-three-years': 'a three-year window', 'young-fund-masked': 'a fund younger than the window is not read',
  // W-229 (V-206 recheck at 2943c7f1, W6): CIO-D6's readings against the other funds of the same index (nothing is lacking)
  'peers-trail-alike': 'the fund trails its index as the other funds on that index do', 'peers-beyond-one-period': 'the fund trails beyond the other funds on one period only',
});

/** The label of a gap code: its words. W-229 (W6): a code with no words gets a plain label, never the code itself (a test
 * checks that every guard and caveat code of finding.ts has words here or in READING_CODES). */
export const gapInputOf = (code: string): string => GAP_INPUTS[code] ?? 'an input one of the analyses lacks (not yet described in words)';
