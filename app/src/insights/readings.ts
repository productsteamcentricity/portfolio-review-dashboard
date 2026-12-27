// A reading per equity fund (CIO-D2, CIO-X1, page 2's reading table; FRAMEWORK D2 and the reference deck's "our reading").
// The rules are defaults awaiting the owner (INSIGHT_DEFAULTS readingTopRankFrac, readingReviewRankFrac):
//   - an index fund, an ETF or a fund of funds that holds them (CR-0044) holds a role: 'role', never judged on rank;
//   - with a rank in category from the analyst's pack: rank/of at or under 0.25 'earns-its-place' (the top quarter), above
//     0.75 'review' (the bottom quarter, D238), else 'average' (the rank is an input, never printable evidence: D-026, decision 8a);
//   - without a rank, on returns as PERF-06 reads them: lagging on two or more readings 'review'; ahead by 0.10 points or
//     more on both 3Y and 5Y, with a 3Y alpha above 0 where one is given, 'earns-its-place'; another comparable reading
//     'average';
//   - nothing to read: 'unscored', which is not weak (FRAMEWORK "could mislead").
// Tags beside the reading: 'too-small' (a sub-scale line, CIO-A4's rule) and 'duplicate' (in an overlap cluster at D-030's
// high band and not its largest fund).

import type { FundFact, PortfolioFacts } from './facts.ts';
import { D030, INSIGHT_DEFAULTS } from './defaults.ts';
import { perfReadings, printedGapHundredths, PERF_06_LAG_HUNDREDTHS } from '../observations/rules/perf-06.ts';
import { byValueThenKey, clustersOf, isEquityFund, linesOf, pairRows, subScale } from './shared.ts';

export type Reading = 'earns-its-place' | 'average' | 'review' | 'role' | 'unscored';
export type ReadingRow = { fund: string; reading: Reading; basis: 'rank' | 'returns' | 'role' | 'none'; tags: Array<'too-small' | 'duplicate'> };

export function readingOf(f: FundFact): Pick<ReadingRow, 'reading' | 'basis'> {
  const d = INSIGHT_DEFAULTS;
  if (f.passive === true) return { reading: 'role', basis: 'role' };
  const r = f.reading.rank;
  if (r.kind === 'value' && r.v.of > 0) {
    const frac = r.v.rank / r.v.of;
    return { reading: frac <= d.readingTopRankFrac ? 'earns-its-place' : frac > d.readingReviewRankFrac ? 'review' : 'average', basis: 'rank' };
  }
  if (f.perf.kind === 'value') {
    const row = f.perf.v;
    const { lagging } = perfReadings(row);
    if (lagging.length >= D030.persistenceTenors) return { reading: 'review', basis: 'returns' };
    const g3 = printedGapHundredths(row, '3Y');
    const g5 = printedGapHundredths(row, '5Y');
    const alphaOk = f.reading.alpha3y.kind === 'missing' || f.reading.alpha3y.v > 0;
    if (g3 !== null && g5 !== null && g3 <= -PERF_06_LAG_HUNDREDTHS && g5 <= -PERF_06_LAG_HUNDREDTHS && alphaOk) return { reading: 'earns-its-place', basis: 'returns' };
    if ((['1Y', '3Y', '5Y'] as const).some((t) => printedGapHundredths(row, t) !== null)) return { reading: 'average', basis: 'returns' };
  }
  return { reading: 'unscored', basis: 'none' };
}

/** Readings of the scope's equity funds, largest first. Null when the book's value is missing. */
export function readingsOf(facts: PortfolioFacts, bookCr: number): ReadingRow[] {
  const eq = facts.funds.filter(isEquityFund).sort(byValueThenKey);
  const small = new Set(subScale(linesOf(facts), bookCr).small.map((l) => l.key));
  const dup = new Set<string>();
  if (facts.overlap.kind === 'value') {
    const funds = new Map(facts.funds.map((f) => [f.key, f]));
    for (const c of clustersOf(pairRows(facts.overlap.v, funds), funds, D030.pairHighPct)) for (const f of c.slice(1)) dup.add(f.key);
  }
  return eq.map((f) => {
    const tags: ReadingRow['tags'] = [];
    if (small.has(f.key)) tags.push('too-small');
    if (dup.has(f.key)) tags.push('duplicate');
    return { fund: f.key, ...readingOf(f), tags };
  });
}
