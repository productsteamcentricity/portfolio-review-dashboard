// The representative books' before-and-after (tests/parity/cio-before-after.ts), once a book per process, for the tests of
// tests/unit/insights/representative/. Synthetic books only.

import { REP_CASES, type RepCase } from '../fixtures/cio-representative-books.ts';
import { beforeAfter, type CaseOutput } from '../parity/cio-before-after.ts';
import type { InsightFinding } from '../../app/src/insights/finding.ts';
import type { InsightRun } from '../../app/src/insights/index.ts';

export type RepRun = { c: RepCase; out: CaseOutput; run: InsightRun };
const RUNS = new Map<string, RepRun>();

export function repRun(id: string): RepRun {
  let r = RUNS.get(id);
  if (!r) {
    const c = REP_CASES.map((mk) => mk()).find((x) => x.id === id);
    if (!c) throw new Error(`no case ${id}`);
    const { run, ...out } = beforeAfter(c);
    if (!run) throw new Error(`${id}: the CIO engine did not run: ${out.after.why}`);
    r = { c, out, run };
    RUNS.set(id, r);
  }
  return r;
}

/** Every finding of a run, merged ones and their children alike. */
export const everyFinding = (run: InsightRun): InsightFinding[] =>
  [...run.selection.ranked, ...run.selection.supporting, ...run.selection.toConfirm].flatMap((f) => [f, ...(f.children ?? [])]);
export const findingsOf = (run: InsightRun, testId: string): InsightFinding[] => everyFinding(run).filter((f) => f.testId === testId);
/** The test ids page 1 prints, "Needs attention" first, then "What is right". */
export const page1Attention = (run: InsightRun): string[] => run.page1!.attention.map((a) => a.testId);
export const page1Positives = (run: InsightRun): string[] => run.page1!.positives.map((a) => a.testId);
/** The live page's observation sentences (current portfolio and SWOT) and its deck's four sentences, one string. */
export const liveText = (o: CaseOutput): string =>
  [...Object.values(o.before.live.currentPortfolio).flat(), ...Object.values(o.before.live.swot).flat(), ...Object.values(o.before.live.deck).filter((s): s is string => s !== null)].join('\n');
export const near = (a: number, b: number, by = 0.005): boolean => Math.abs(a - b) <= by;
