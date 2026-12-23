// The engine's entry with parts 1 and 2 together (W-199): every CIO test, the selection with the company and sleeve merges,
// page 1 and the basis page as data, page 2 as part 1 builds it. index.ts (part 1's entry) is left as it was. Pure, no
// clock: the same facts give the same output, byte for byte.

import type { PortfolioFacts } from './facts.ts';
import type { TestResult } from './finding.ts';
import { runTests } from './finding.ts';
import { ALL_CIO_TESTS } from './tests/index.ts';
import { STAGE2_TESTS } from './tests/stage2.ts';
import { selectAll, type Selection } from './select.ts';
import { basisPageData, page1Data, page2Data, type BasisPageData, type Page1Data, type Page2Data } from './pages.ts';

export const INSIGHTS_ALL_VERSION = 'insights-part2@1';

export type InsightRunAll = {
  version: typeof INSIGHTS_ALL_VERSION; scopeKey: string; asOf: string; results: TestResult[]; selection: Selection;
  page1: Page1Data | null; page2: Page2Data | null; basis: BasisPageData;
};

export function runAllInsights(facts: PortfolioFacts): InsightRunAll {
  const results = runTests(ALL_CIO_TESTS, facts);
  const selection = selectAll(results);
  return {
    version: INSIGHTS_ALL_VERSION, scopeKey: facts.scopeKey, asOf: facts.asOf, results, selection,
    page1: page1Data(facts, results), page2: page2Data(facts, selection), basis: basisPageData(results),
  };
}

// W-208 (stage 2): the stage-2 tests on their own, over facts that carry the stage-2 facts (insights/stage2-adapter.ts).
// Not part of runAllInsights: nothing here reaches the selection or a page.
export function runStage2Insights(facts: PortfolioFacts): TestResult[] {
  return runTests(STAGE2_TESTS, facts);
}
