// covers: E-30 E-31 KI-024 KI-073 OD-7 Q-45 M3
// The benchmark of every SEBI mutual-fund category name (S1 of the financial review of 27 Nov 2026), through the real
// table (app/src/config/performance.json) and engine (computePerformance), with the committed BENCH_RET. There is no
// owner-signed category-to-benchmark table for every category, so the expected answers are the live page's own rules
// (07_engine.js PERF_GROUPS and benchmarkFor) with the owner's recorded decisions on top:
//   - OD-7: no benchmark named for balanced advantage, dynamic asset allocation, multi-asset and equity savings;
//     arbitrage against Nifty 50 Arbitrage;
//   - Q-45: each Diversified category with its own benchmark row.
// The debt names also cover the spellings the whole-word patterns had lost (Floater, Ultrashort, Gsec, Banking PSU).

import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Holding } from '../../../app/src/model/holding.ts';
import { benchKey, computePerformance } from '../../../app/src/engine/returns/performance.ts';
import { FILE_BLOCK_TEXT } from '../../helpers/node-wiring.ts';
import { performanceSourcesFrom } from '../../../app/src/data/performance-sources.ts';

const SRC = performanceSourcesFrom({ blocks: {}, dates: {} }, FILE_BLOCK_TEXT);
const N100 = 'Nifty 100 - TRI', N500 = 'Nifty 500 - TRI', LM250 = 'Nifty LargeMidcap 250 - TRI', MC150 = 'Nifty Midcap 150 - TRI';
const SC250 = 'Nifty Smallcap 250 - TRI', MULTI = 'Nifty 500 Multicap 50:25:25 - TRI', N50 = 'Nifty 50 - TRI';
const LIQ = 'CRISIL Liquid Debt Index', STB = 'CRISIL Short Term Bond Index', COMP = 'CRISIL Composite Bond Index', GILT = 'CRISIL 10 Year Gilt Index';
const CONS = 'CRISIL Hybrid 85+15 - Conservative Index', AGGR = 'CRISIL Hybrid 35+65 - Aggressive Index', ARB = 'Nifty 50 Arbitrage';

/** [asset class, category, expected benchmark names (empty: none named)] */
const TABLE: Array<[Holding['assetClass'], string, string[]]> = [
  // equity (SEBI equity categories and index funds)
  ['Equity', 'Large Cap Fund', [N100]], ['Equity', 'Large & Mid Cap Fund', [LM250]], ['Equity', 'Mid Cap Fund', [MC150]],
  ['Equity', 'Small Cap Fund', [SC250]], ['Equity', 'Multi Cap Fund', [MULTI]], ['Equity', 'Flexi Cap Fund', [N500]],
  ['Equity', 'Focused Fund', [N500]], ['Equity', 'ELSS', [N500]], ['Equity', 'Dividend Yield Fund', [N500]],
  ['Equity', 'Value Fund', [N500]], ['Equity', 'Contra Fund', [N500]], ['Equity', 'Sectoral/Thematic', [N500]],
  ['Equity', 'Index Funds', [N50]],
  // OD-7: no benchmark named (not an unrecognised label)
  ['Equity', 'Global Fund', []], ['Equity', 'Fund of Funds', []], ['Commodity', 'Gold', []], ['Commodity', 'Silver', []], ['Commodity', 'Gold ETF', []],
  // hybrid (the 7 SEBI hybrid categories)
  ['Hybrid', 'Conservative Hybrid Fund', [CONS]], ['Hybrid', 'Balanced Hybrid Fund', [AGGR]], ['Hybrid', 'Aggressive Hybrid Fund', [AGGR]],
  ['Hybrid', 'Dynamic Asset Allocation or Balanced Advantage', []], ['Hybrid', 'Multi Asset Allocation', []],
  ['Hybrid', 'Arbitrage Fund', [ARB]], ['Hybrid', 'Equity Savings', []],
  // debt (the 16 SEBI debt categories)
  ['Debt', 'Overnight Fund', [LIQ]], ['Debt', 'Liquid Fund', [LIQ]], ['Debt', 'Ultra Short Duration Fund', [LIQ]],
  ['Debt', 'Low Duration Fund', [STB]], ['Debt', 'Money Market Fund', [LIQ]], ['Debt', 'Short Duration Fund', [STB]],
  ['Debt', 'Medium Duration Fund', [COMP]], ['Debt', 'Medium to Long Duration Fund', [COMP]], ['Debt', 'Long Duration Fund', [COMP]],
  ['Debt', 'Dynamic Bond', [COMP]], ['Debt', 'Corporate Bond Fund', [STB]], ['Debt', 'Credit Risk Fund', [STB]],
  ['Debt', 'Banking and PSU Fund', [STB]], ['Debt', 'Gilt Fund', [GILT]], ['Debt', 'Gilt Fund with 10 year constant duration', [GILT]],
  ['Debt', 'Floater Fund', [STB]],
  // the spellings the review named (the legacy answers kept)
  ['Debt', 'Ultrashort', [LIQ]], ['Debt', 'Gsec', [GILT]], ['Debt', 'Banking PSU', [STB]], ['Debt', 'Floating Rate', [STB]],
];

test('every SEBI category, run on its own, gets exactly the benchmark the table names (legacy rules with OD-7 and Q-45)', () => {
  /* one holding per run (S-B of the delta review, 27 Nov 2026): a category never shares a group with another, so a
     changed benchmark for any one of them is seen; equality, not inclusion */
  const bad: string[] = [];
  for (const [asset, category, want] of TABLE) {
    const holding = {
      id: 'h1', instrumentName: `Synthetic ${category} Fund`, product: 'Mutual Funds', assetClass: asset, categoryLabel: category,
      inclusion: { status: 'included' }, cmv: { kind: 'value', v: 1, unit: 'cr', prov: { sources: [], method: 't' } }, instrument: null,
    } as unknown as Holding;
    const g = computePerformance([holding], SRC).regular[0]!.groups[0]!;
    const got = [...g.benchmarks.map((b) => b.name), ...g.missingBenchmarks].map(benchKey).sort();
    const own = want.map(benchKey).sort();
    const ok = JSON.stringify(got) === JSON.stringify(own) && (own.length > 0 || g.noBenchmarkReason === 'not-named');
    if (!ok) bad.push(`${category}: want ${JSON.stringify(want)} got ${JSON.stringify(got)} (${g.label}; ${g.noBenchmarkReason})`);
  }
  assert.deepEqual(bad, []);
});

test('a debt PMS or AIF stands against the CRISIL composite index of the tables\' own date, as on the live page (CR-0018); other categories keep theirs', () => {
  for (const [product, category, want, assetClass] of [['AIF', 'AIF (CAT III) - Debt', [COMP], 'Debt'], ['AIF', 'AIF (CAT III) - Debt Long-Short', [COMP], 'Debt'], ['PMS', 'Debt PMS', [COMP], 'Debt'],
    // the file's class decides, never the label: an equity holding under a debt label has no debt index; a debt one under an equity label no equity index
    ['AIF', 'Debt AIF', [], 'Equity'], ['AIF', 'Listed AIF', [], 'Debt'],
    ['AIF', 'Listed AIF', [N500], 'Equity'], ['PMS', 'Large Cap', [N100], 'Equity'], ['PMS', 'Fixed Income', [], 'Debt']] as const) {
    const holding = {
      id: 'h1', instrumentName: `Synthetic ${category}`, product, assetClass, categoryLabel: category,
      inclusion: { status: 'included' }, cmv: { kind: 'value', v: 1, unit: 'cr', prov: { sources: [], method: 't' } }, instrument: null,
    } as unknown as Holding;
    const g = computePerformance([holding], SRC).regular[0]!.groups[0]!;
    assert.deepEqual(g.benchmarks.map((b) => benchKey(b.name)), want.map(benchKey), `${product} ${category}`);
    if (want[0] === COMP) assert.equal(g.benchmarks[0]!.r['1M']!.kind === 'value' && (g.benchmarks[0]!.r['1M'] as { v: number }).v, (SRC.BENCH_PA as Record<string, { r: Record<string, number> }>).crisilcompositebondindex!.r['1M']);
  }
});
