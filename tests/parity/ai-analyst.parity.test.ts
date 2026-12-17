// covers: E-46 E-47 E-48 U-32
// W-178: the AI Analyst against the live page's OWN aiaCompute (tools/engine-host.js, run from this script file) on the two
// sample families of tools/make-sample-base.js, both reading the same ranks (the live page's embedded FUND_RANKS served as an
// MF Screener data pack the analyst loaded, in memory: D-026). Every signal of every holding is compared word for word, with
// the plan's order, actions, composites, destinations and the summary. The differences are the accepted corrections only:
//   OD-19 amounts are kept in full (the live page rounds each to 0.01 Cr and floors each take): an amount is within 0.01 Cr
//         per destination, and a sentence that differs differs only in its numbers;
//   OD-1  the largest-AMC figure after the plan and the impact signal's AMC move are on the mutual-fund book (hand-worked in
//         tests/unit/ai-analyst/plan.test.ts);
//   the pack's own count of schemes in the caveat (the join by AMFI code drops the Direct-plan names, D-026).

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AiaResult } from '../../app/src/engine/ai-analyst/types.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { fixtureById, nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';
import { liveAia, liveRanksPack, packPort } from '../helpers/ai-analyst.ts';

async function both(id: string): Promise<{ N: AiaResult; L: AiaResult }> {
  const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [], screener: packPort(liveRanksPack()) });
  await store.screenerRefresh();
  const f = fixtureById(id);
  store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: f.bytes });
  for (const [k, v] of Object.entries(f.answers ?? {})) store.dispatch({ type: 'answer', field: k as 'xirr', choice: v as never });
  store.dispatch({ type: 'accept' });
  store.dispatch({ type: 'as-on', day: 20726 });
  acknowledgeAllCatalogue(store);
  const N = store.get().aiAnalyst!;
  assert.ok(N && N.ok && N.packLoaded, `${id}: the draft ran with the pack`);
  return { N, L: liveAia(f.bytes).P as AiaResult };
}

const masked = (t: string): string => t.replace(/-?\d+(\.\d+)?/g, '#');

for (const id of ['family-a', 'family-b']) {
  describe(`W-178 parity: ${id} against the live aiaCompute`, () => {
    let pair: Promise<{ N: AiaResult; L: AiaResult }> | null = null;
    const get = () => (pair ??= both(id));

    test('the same holdings in the same order, each with the same eight signals word for word, composite, action and conviction', async () => {
      const { N, L } = await get();
      assert.deepEqual(N.recs.map((r) => r.name), L.recs.map((r) => r.name));
      N.recs.forEach((r, i) => {
        const l = L.recs[i]!;
        assert.deepEqual(r.signals.map((s) => [s.id, s.verdict, s.weight, s.text]), l.signals.map((s) => [s.id, s.verdict, s.weight, s.text]), r.name);
        assert.deepEqual([r.composite, r.assessed, r.of, r.conviction, r.action, r.client, r.amc, r.merged, r.plans], [l.composite, l.assessed, l.of, l.conviction, l.action, l.client, l.amc, l.merged, l.plans], r.name);
        assert.ok(Math.abs(r.release - l.release) <= 0.005 + 1e-9, `${r.name}: release ${r.release} against ${l.release} (OD-19: the live page rounds to 0.01 Cr)`);
        assert.ok(Math.abs(r.cmv - l.cmv) <= 0.005 + 1e-9, r.name);
        assert.deepEqual(r.destinations.map((d) => [d.kind, d.name, d.why]), l.destinations.map((d) => [d.kind, d.name, d.why]), r.name);
        r.destinations.forEach((d, k) => assert.ok(Math.abs(d.amount - l.destinations[k]!.amount) <= 0.01 + 1e-9, `${r.name} -> ${d.name}: ${d.amount} against ${l.destinations[k]!.amount}`));
      });
      assert.deepEqual(N.notAssessed.map((x) => [x.name, x.reason]), L.notAssessed.map((x) => [x.name, x.reason]));
    });

    test('the rationale clause by clause: the same sentences, any difference in their numbers only (OD-19, OD-1)', async () => {
      const { N, L } = await get();
      N.recs.forEach((r, i) => {
        const l = L.recs[i]!;
        assert.deepEqual(r.rationale.map((x) => x.kind), l.rationale.map((x) => x.kind), r.name);
        r.rationale.forEach((x, k) => {
          const y = l.rationale[k]!;
          if (x.text === y.text) return;
          assert.ok(['recommendation', 'destination', 'improvement', 'constraint'].includes(x.kind), `${r.name}: ${x.kind} differs`);
          assert.equal(masked(x.text), masked(y.text), r.name);
        });
      });
    });

    test('the summary: every count, overlap and the largest house before as the live page; amounts within the rounding', async () => {
      const { N, L } = await get();
      const n = N.summary!, l = L.summary!;
      for (const k of ['holdings', 'baseRows', 'merged', 'assessed', 'notAssessed', 'sources', 'destinations', 'exits', 'overlapBefore', 'overlapAfter', 'amcBefore', 'amcBeforeWho', 'fundsBefore', 'fundsAfter'] as const) {
        assert.equal(n[k], l[k], k);
      }
      for (const k of ['released', 'deployed', 'unfunded'] as const) assert.ok(Math.abs(n[k] - l[k]) <= 0.01 * Math.max(1, n.sources) + 1e-9, `${k}: ${n[k]} against ${l[k]}`);
      assert.deepEqual([N.weights, N.amcCap, N.band], [L.weights, L.amcCap, L.band]);
      assert.deepEqual(N.caveats.map(masked), L.caveats.map(masked));
    });
  });
}
