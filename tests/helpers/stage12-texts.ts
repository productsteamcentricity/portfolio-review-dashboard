// The texts of stage 1 (page 1, page 2) and stage 2 (its four pages) on the two parity books at family scope, as JSON on
// stdout (W-227). Run on its own, in a process that never loads the stage-3 pages or their clauses, so that a test can
// compare these texts with the same texts built in a process that has loaded them: byte for byte (stage 3 changes no
// stage-1 or stage-2 text). Synthetic books only.

import { stage2FactsOf, storeOf } from './stage2-books.ts';
import { runAllInsights, runStage2Insights } from '../../app/src/insights/run-all.ts';
import { printedFindings, stage2Pages } from '../../app/src/insights/pages-stage2.ts';
import { page1TextOf, page2PageOf } from '../../app/src/insights/language/pages-text.ts';
import { newPage } from '../../app/src/insights/language/compose.ts';

export function stage12Texts(): string {
  const out: Record<string, unknown> = {};
  for (const id of ['family-a', 'sweep-1']) {
    const x = stage2FactsOf(storeOf(id));
    const run = runAllInsights(x.withS2);
    const s2 = runStage2Insights(x.withS2);
    const state = newPage();
    const p1 = page1TextOf(run, state, x.withS2);
    const p2 = page2PageOf(run, state);
    const pages = stage2Pages({ run, stage2: s2, facts: x.withS2, onPage1: printedFindings([p1, p2], run) }, state);
    out[id] = { p1, p2, pages };
  }
  return JSON.stringify(out);
}

if (process.argv[1] && /stage12-texts\.ts$/.test(process.argv[1].replace(/\\/g, '/'))) process.stdout.write(`<<<STAGE12>>>${stage12Texts()}<<<END>>>`);
