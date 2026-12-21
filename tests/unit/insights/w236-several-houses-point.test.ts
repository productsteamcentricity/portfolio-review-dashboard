// covers: E-35 CIO-B4 insights stage 3 discussion points, a point on several fund houses above the cap
// W-236 (item 1): since pages 1 and 2 merged the fund houses above the cap into one finding (D264 a), the stage 3 discussion
// point reads that finding as what it is. On the parity book family-a (synthetic) two houses are above the 25.0% cap: the
// point gives their count and the money beyond the cap as the houses' together, then each house with its own share and its
// own amount beyond the cap (never one house's money beside the houses' excess together). Its table row is the houses'
// together, named as such, with one line a house under it that adds to the row. The amounts beyond the cap are the ones
// select.ts excessCrOf adds (b4HousesBeyond), house by house: no figure is new.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stage2FactsOf, storeOf } from '../../helpers/stage2-books.ts';
import { runAllInsights, runStage2Insights } from '../../../app/src/insights/run-all.ts';
import { runStage3Insights } from '../../../app/src/insights/stage3/run.ts';
import { stage3Pages, type Stage3Page } from '../../../app/src/insights/pages-stage3.ts';
import { b4HousesBeyond, excessCrOf } from '../../../app/src/insights/select.ts';
import { POINT_PHRASINGS, pointPhrasingProblems } from '../../../app/src/insights/language/bank/stage3-points.ts';
import type { InsightFinding } from '../../../app/src/insights/finding.ts';
import type { Cell } from '../../../app/src/insights/pages-stage2-tables.ts';

type Run = { pages: Stage3Page[]; b4: InsightFinding | undefined };
function runOf(scope: 'family' | 'client'): Run {
  const store = storeOf('family-a');
  if (scope === 'client') store.dispatch({ type: 'scope-picked', key: store.get().lookthrough.result!.scopes.find((x) => x.basis.key.startsWith('client:'))!.basis.key });
  const f = stage2FactsOf(store).withS2;
  const run = runStage3Insights(f, {});
  const results = [...runAllInsights(f).results, ...runStage2Insights(f), ...run.results];
  const b4 = results.flatMap((r) => (r.kind === 'fired' ? r.findings : [])).find((x) => x.testId === 'CIO-B4' && (x.figures as { kind?: string }).kind === 'house');
  return { pages: stage3Pages({ facts: f, stage3: run, results }), b4 };
}
const points = (r: Run): Stage3Page => r.pages.find((p) => p.id === 'points')!;
const t = (c: Cell | undefined): string => (c && 't' in c ? c.t : c && 'n' in c ? c.text : '');
const n = (c: Cell | undefined): number => (c && 'n' in c ? c.n : NaN);

test('family-a family scope: point 1 names each house with its own share and amount beyond the cap, the total as the houses\' together', () => {
  const r = runOf('family');
  const p = points(r).points!.find((x) => /houses/.test(x.text));
  assert.equal(p?.text, 'Is it intended that two houses each manage more than the 25.0% limit for one fund house of the mutual fund money, Rs 3.09 Cr beyond it for the houses together? Aditya Birla Sun Life manages 51.6% of the mutual fund money, Rs 1.71 Cr beyond the limit. 360 ONE manages 46.7% of the mutual fund money, Rs 1.39 Cr beyond the limit. The house amounts are rounded; the total of Rs 3.09 Cr is exact.'); // W-240: 1.71 + 1.39 printed is 3.10
  // never one house's money beside the houses' excess together (the reading this round removes)
  for (const x of points(r).points!) assert.doesNotMatch(x.text, /manages Rs 3\.31 Cr, 51\.6% of the mutual fund money, Rs 3\.09 Cr beyond/);
  assert.deepEqual(p!.names, ['Aditya Birla Sun Life', '360 ONE']);
});

test('family-a family and client scope: the row is the houses together, named so, with one line a house that adds to it', () => {
  for (const scope of ['family', 'client'] as const) {
    const r = runOf(scope);
    const rows = points(r).evidence.tables.find((x) => x.id === 'points.list')!.rows;
    const hs = b4HousesBeyond(r.b4!);
    assert.equal(hs.length, 2, scope);
    const row = rows.find((x) => x.kind !== 'line' && /, together$/.test(t(x.cells.subject)))!;
    assert.equal(t(row.cells.subject), `${hs[0]!.house} and ${hs[1]!.house}, together`, scope);
    const lines = rows.filter((x) => x.kind === 'line' && n(x.cells.n) === n(row.cells.n));
    assert.deepEqual(lines.map((x) => t(x.cells.subject)), hs.map((h) => h.house), scope);
    // the lines add to the row: the money of the houses, and their money beyond the cap
    for (const k of ['size', 'beyond']) assert.ok(Math.abs(lines.reduce((s, x) => s + n(x.cells[k]), 0) - n(row.cells[k])) < 1e-6, `${scope} ${k}`);
    // each house's amount beyond the cap is page 1's own figure, house by house (excessCrOf adds the same amounts)
    assert.ok(Math.abs(hs.reduce((s, h) => s + h.beyondCr, 0) - excessCrOf(r.b4!)) < 1e-12, scope);
    for (const [i, h] of hs.entries()) assert.ok(Math.abs(n(lines[i]!.cells.beyond) - ((h.pctOfMfBook - 25) / 100) * (r.b4!.figures as { mfBookCr: number }).mfBookCr) < 1e-6, `${scope} ${h.house}`);
  }
});

test('family-a client scope: the same question on the client\'s own figures', () => {
  const p = points(runOf('client')).points!.find((x) => /houses/.test(x.text));
  assert.equal(p?.text, 'Is it intended that two houses each manage more than the 25.0% limit for one fund house of the mutual fund money, Rs 1.65 Cr beyond it for the houses together? 360 ONE manages 61.2% of the mutual fund money, Rs 1.28 Cr beyond the limit. Aditya Birla Sun Life manages 35.7% of the mutual fund money, Rs 0.38 Cr beyond the limit. The house amounts are rounded; the total of Rs 1.65 Cr is exact.'); // W-240: 1.28 + 0.38 printed is 1.66
  // W-238 (F2): each house in the unit of the houses' total, Crore with two decimals
});

test('the new phrasings are in the stage 3 bank and pass its checks (no advice word, a client figure, the static lint)', () => {
  const ids = POINT_PHRASINGS.map((x) => x.id);
  assert.ok(ids.includes('p.b4n') && ids.includes('p.b4h'));
  assert.deepEqual(pointPhrasingProblems(), []);
  assert.match(POINT_PHRASINGS.find((x) => x.id === 'p.b4n')!.sentence, /^Is it intended that .*\?$/);
});
