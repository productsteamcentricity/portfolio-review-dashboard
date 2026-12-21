// The entry of stage 3 (W-215): the two stage-3 tests (CIO-B7 hidden concentration, CIO-E3 locked money) and the data of
// pages 3, 12, 14 and 15. Apart from run-all.ts: nothing here reaches the stage-1 selection, page 1, page 2 or the stage-2
// pages; it reads their results. Pure, no clock: the same facts give the same output, byte for byte.

import type { PortfolioFacts } from '../facts.ts';
import type { CioTest, TestResult } from '../finding.ts';
import { runTests } from '../finding.ts';
import { runAllInsights, runStage2Insights } from '../run-all.ts';
import { CIO_B7, lookThrough, type LookThroughData } from './lookthrough.ts';
import { cioE3, liquidityOf, reconcileLiquidity, type LiquidityData, type LiquidityInput, type LiquidityReconcile } from './liquidity.ts';
import { methodologyOf, type MethodologyRecord } from './methodology.ts';
import { prioritiesOf, type Priorities } from './priorities.ts';

export const STAGE3_VERSION = 'insights-stage3@1';

export type Stage3Input = {
  liquidity?: LiquidityInput;
  /** The dashboard's own liquidity section (its lines with their holdings and value), to reconcile the buckets with. */
  liquiditySection?: ReadonlyArray<{ label: string; holdingIds: readonly string[]; cr: number }>;
};

export const stage3Tests = (input: Stage3Input = {}): readonly CioTest[] => [CIO_B7, cioE3(input.liquidity)];

export type Stage3Run = {
  version: typeof STAGE3_VERSION; scopeKey: string; asOf: string;
  /** The stage-3 tests' results. */
  results: TestResult[];
  /** Page 3, page 12 (with the reconciliation to the liquidity section when it is given), page 15, page 14. */
  lookThrough: LookThroughData | { missing: string[] };
  liquidity: (LiquidityData & { reconcile: LiquidityReconcile | null }) | { missing: string[] };
  methodology: MethodologyRecord;
  priorities: Priorities;
};

export function runStage3Insights(facts: PortfolioFacts, input: Stage3Input = {}): Stage3Run {
  const stage1 = runAllInsights(facts).results;
  const stage2 = runStage2Insights(facts);
  const results = runTests(stage3Tests(input), facts);
  const all = [...stage1, ...stage2, ...results];
  const lt = lookThrough(facts);
  const liq = liquidityOf(facts, input.liquidity);
  const why = (m: ReadonlyArray<{ fact: string; reason: string }>): { missing: string[] } => ({ missing: m.map((x) => `${x.fact}: ${x.reason}`) });
  return {
    version: STAGE3_VERSION, scopeKey: facts.scopeKey, asOf: facts.asOf, results,
    lookThrough: 'data' in lt ? lt.data : why(lt.missing),
    liquidity: 'data' in liq ? { ...liq.data, reconcile: input.liquiditySection ? reconcileLiquidity(liq.data, input.liquiditySection) : null } : why(liq.missing),
    methodology: methodologyOf(facts, all, 'data' in liq ? liq.data : null, 'data' in lt ? lt.data : null),
    priorities: prioritiesOf(facts, all),
  };
}
