// covers: CIO-H2 E-39 insights stage 3 page texts
// W-232 (ticket point 5): a discussion point "to be confirmed first" on the amount of holdings with no fee on file is raised
// only when that amount is above zero. On the synthetic parity book family-a, at the adviser scope whose holdings all carry
// a fee, CIO-H2 is data limited for another reason and its point read "no fee is on file for Rs 0 of holdings" (measured
// before the fix: point 8 of 8). Known answers: at every scope of both parity books no point prints "Rs 0", and the points
// table holds one row per point raised; at that scope the point is gone from the list and the table, and the other seven stay.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { stage2FactsOf, storeOf } from '../../helpers/stage2-books.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { runStage3Insights } from '../../../app/src/insights/stage3/run.ts';
import { stage3Pages } from '../../../app/src/insights/pages-stage3.ts';
import { zeroAmountPoint } from '../../../app/src/insights/language/bank/stage3-points.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';

const ZERO = /\bRs 0\b(?![.,]\d)/;

for (const id of ['family-a', 'sweep-1'] as const) {
  describe(`${id}: no point raised on a zero amount`, () => {
    const store = storeOf(id);
    const scopes = store.get().lookthrough.result!.scopes.map((s) => s.basis.key);
    for (const key of scopes) {
      test(key.replace(/:.*/, ''), () => {
        store.dispatch({ type: 'scope-picked', key });
        const f = stage2FactsOf(store).withS2;
        const run = runStage3Insights(f, {});
        const results = [...runAllInsights(f).results, ...runStage2Insights(f), ...run.results];
        const pts = stage3Pages({ facts: f, stage3: run, results })[2]!;
        for (const p of pts.points ?? []) assert.doesNotMatch(p.text, ZERO, p.text);
        const byId = new Map(results.flatMap((r) => (r.kind === 'fired' ? r.findings : [])).flatMap((x: InsightFinding) => [x, ...(x.children ?? [])]).map((x) => [x.id, x]));
        const raised = run.priorities.points.filter((p) => !zeroAmountPoint(p, byId));
        assert.equal(pts.evidence.tables.find((t) => t.id === 'points.list')?.rows.filter((r) => r.kind !== 'line').length ?? 0, raised.length);
        assert.equal((pts.points ?? []).length + (pts.unworded ?? 0), raised.length);
        if (id === 'family-a' && key === 'advisor:ds_4a3708e3b3c5') {
          // CR-0036 (item 7): the plan held prices every fund of this scope, so CIO-H2 is not data limited and no zero point is raised
          assert.equal(run.priorities.points.length - raised.length, 0, 'no zero point');
          // CR-0040 (item 5): a gold ETF inside a multi-asset fund is no issuer, so no point reads it against the single-issuer limit
          assert.equal(pts.points!.length, 6);
          assert.ok(!pts.points!.some((p) => /Gold ETF/.test(p.text)));
          assert.ok(!pts.points!.some((p) => /no fee is on file/.test(p.text)));
        }
      });
    }
  });
}
