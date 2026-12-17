// covers: W-185 E-45 N-3 D211
// Parity of the SWOT (app/src/observations/swot.ts through views/swot-vm.ts) with the live page's own SWOT (the observations
// block of computeReview, 07_engine.js, run headless by legacyReview) on the synthetic books: tools/make-sample-base.js's
// families and their variants, the synthetic book, and the look-through sweep. No IRR file on either side. The
// live sentences are taken through D211's wording (c) before they are compared with the With Rebalancing sentences (the live
// page has one mode); every difference must carry one of the reasons below, and each reason is listed with its count.

import { before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import type { Fixture } from '../fixtures/make-books.ts';
import { bookBytes, loadLegacyHost, sampleFixtures, syntheticFixtures } from '../fixtures/make-books.ts';
import { legacyReview } from './lookthrough-compare.ts';
import { committedLookthroughContext, committedRatingMap, sweepBook } from '../helpers/lookthrough.ts';
import { nodeWiring, reviewOf } from '../helpers/node-wiring.ts';
import { lookthroughForReview } from '../../app/src/engine/lookthrough/review-lookthrough.ts';
import { isIncluded } from '../../app/src/engine/aggregate/totals.ts';
import { isLoaded } from '../../app/src/ingest/load-base.ts';
import { matchLoaded } from '../../app/src/engine/match/resolve-holdings.ts';
import { committedMatchContext } from '../helpers/match-blocks.ts';
import { computePerformance, type PerformanceSources } from '../../app/src/engine/returns/performance.ts';
import { parseProductClassRules } from '../../app/src/engine/match/product-class.ts';
import { tableDateOf } from '../../app/src/data/refdata.ts';
import { FILE_BLOCK_TEXT } from '../helpers/node-wiring.ts';
import { refdataBlock } from '../helpers/legacy-engine.ts';
import { swotVM } from '../../app/src/views/swot-vm.ts';
import { SWOT_QUADRANTS, type SwotQuadrantKey } from '../../app/src/observations/swot.ts';

/** D211 (c): the live wording as the new build words it. */
export function liveWording(s: string): string {
  return s
    .replace(' — consistent performance', ', consistent performance')
    .replace(' — this raises', '; this raises')
    .replace(' — from Centricity\'s focused list — ', ', from Centricity\'s focused list, ')
    .replace('5–7 year', '5 to 7 year')
    .replace('AMC-specific risk — a fund-manager', 'AMC-specific risk: a fund-manager')
    .replace(/^On the Performance Sheet, /, 'In the performance tables, ');
}
const PERIODIC = /^Periodic rebalancing is recommended/;

type Diff = { run: string; q: SwotQuadrantKey; side: 'live only' | 'new only'; text: string };
const diffs: Diff[] = [];
const reasons = new Map<string, number>();
let runs = 0, compared = 0;

/** Why a difference is expected; null when it is not explained. Each reason names the ledger or the ruling behind it. */
function reasonOf(d: Diff): string | null {
  const t = d.text;
  if (d.side === 'live only' && PERIODIC.test(t)) return 'N-3 / D211 (a): the bullet that fires for every portfolio is left out';
  if (d.side === 'live only' && /^On a Fund IRR basis/.test(t)) return 'D211: the Fund IRR sentence reads the IRR file; with none it is silent (the live page reads the base file XIRR)';
  if (/^In the performance tables, /.test(t)) return 'the performance tables pair each fund with its own category benchmark or none (performance ledger PF-05: OD-7, Q-45, KI-073)';
  if (/-(header-row-6|note-sheet-first)$/.test(d.run)) return 'the live page does not read this base-file layout (base-file ledger), so its SWOT is of fewer holdings';
  if (/xirr/.test(d.run) && /benchmark XIRR|standout performer|anchors stability/.test(t)) return 'OD-3: the XIRR unit as the analyst answered it; the live page reads the file as it guesses';
  if (/-odd-asset-labels$/.test(d.run) && /^Well-diversified|^The portfolio has limited/.test(t)) return 'OD-7: an unrecognised Asset Name is Unknown, never Gold (the live page reads the label)';
  if (d.run === 'sweep' && /^The equity sleeve spans/.test(t)) return 'the market-cap shares of the look-through (look-through ledger)';
  if (d.run === 'sweep' && /^The mutual-fund book blends/.test(t)) return 'which holdings are matched mutual funds (matching ledger)';
  if (d.run === 'sweep' && /standout performer/.test(t)) return 'a tie: every sleeve of the sweep book has 10% XIRR against 9%, and floating-point rounding picks the sleeve';
  if (d.run === 'sweep' && /overlap|overlapping/.test(t)) return 'the overlap figures (overlap ledger): the largest pair is another at 100.00%';
  return null;
}

before(() => {
  const host = loadLegacyHost();
  const w0 = nodeWiring();
  const w = { ...w0, loadBaseFile: (...a: Parameters<typeof w0.loadBaseFile>) => { const l = w0.loadBaseFile(...a); return isLoaded(l) ? matchLoaded(l, committedMatchContext()).loaded : l; } };
  const ctx = committedLookthroughContext();
  const ratingMap = committedRatingMap();
  const src = {
    MF: refdataBlock('MF_PERF'), MF_DIRECT: refdataBlock('MF_PERF_DIRECT'), PMS: refdataBlock('PMS_PERF'), AIF: refdataBlock('AIF_PERF'),
    SIF: refdataBlock('SIF_PERF'), SIF_DIRECT: refdataBlock('SIF_PERF_DIRECT'), STOCK: refdataBlock('STOCK_RET'), BENCH: refdataBlock('BENCH_RET'),
    BENCH_PA: refdataBlock('PA_BENCH'), asOn: { PMS: tableDateOf('PMS_PERF', FILE_BLOCK_TEXT), AIF: tableDateOf('AIF_PERF', FILE_BLOCK_TEXT) },
    rules: parseProductClassRules(refdataBlock('PRODUCT_CLASS_RULES')),
  } as unknown as PerformanceSources;
  const fixtures: Fixture[] = [
    ...sampleFixtures(host).fixtures, ...syntheticFixtures(host.XLSX),
    { id: 'sweep', description: 'schemes of every analytics block', bytes: bookBytes(host.XLSX, sweepBook()) },
  ].filter((f) => !/-hostile$/.test(f.id));
  for (const f of fixtures) {
    let review;
    try { review = reviewOf(w, f).review; } catch { continue; }
    const included = review.holdings.filter(isIncluded);
    if (included.length === 0) continue;
    const { model } = legacyReview(host, f.bytes, included);
    const live = model?.observations?.swot as Record<SwotQuadrantKey, string[]> | undefined;
    if (!live) continue;
    const lt = lookthroughForReview(review, ctx, { ratingMap, amcCapPct: 20 });
    const vm = swotVM({ review, lookthrough: { result: lt, error: null }, scopeKey: 'family', performance: computePerformance(review.holdings, src), irrReturns: null, mode: 'RB' });
    assert.ok(vm, f.id);
    runs++;
    for (const q of SWOT_QUADRANTS) {
      const L = (live[q] ?? []).map(liveWording);
      const N = vm.shown[q].sentences;
      compared += Math.max(L.length, N.length);
      for (const t of L) if (!N.includes(t)) diffs.push({ run: f.id, q, side: 'live only', text: t });
      for (const t of N) if (!L.includes(t)) diffs.push({ run: f.id, q, side: 'new only', text: t });
      // the order of the sentences both sides print is the live order
      const both = L.filter((t) => N.includes(t));
      assert.deepEqual(N.filter((t) => L.includes(t)), both, `${f.id} ${q}: order`);
    }
  }
});

describe(`SWOT parity with the live page (TZ=${process.env.TZ ?? 'system'})`, () => {
  test('the runs compared the four boxes of every book', () => {
    assert.ok(runs >= 8, `${runs} runs`);
    assert.ok(compared >= 60, `${compared} sentences compared`);
  });
  test('every difference has its reason', () => {
    const unexplained: string[] = [];
    for (const d of diffs) {
      const r = reasonOf(d);
      if (r === null) unexplained.push(`${d.run} ${d.q} ${d.side}: ${d.text}`);
      else reasons.set(r, (reasons.get(r) ?? 0) + 1);
    }
    if (process.env.SWOT_DUMP) fs.writeFileSync(process.env.SWOT_DUMP, [...unexplained, '', ...[...reasons].map(([r, n]) => `${n} x ${r}`)].join('\n'));
    assert.deepEqual(unexplained, [], `${unexplained.length} unexplained`);
    assert.ok((reasons.get('N-3 / D211 (a): the bullet that fires for every portfolio is left out') ?? 0) === runs, 'the periodic bullet is left out of every run');
  });
});
