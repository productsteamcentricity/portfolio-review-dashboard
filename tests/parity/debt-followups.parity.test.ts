// covers: KI-578 KI-587 E-46 U-32
// CR-0046, the parts that both dashboards show, each held equal:
//   KI-578  a REIT stands among the issuers of the debt page, read against the limit, as the issuer rows and the IPS row count it;
//   the AI Analyst's "Expected effect" on a fund house takes off the amount cut, over the mutual fund book.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { debtEvidence } from '../../app/src/insights/pages-stage2-tables.ts';
import type { AiaResult } from '../../app/src/engine/ai-analyst/types.ts';
import { bothSides } from '../helpers/generated-debt-books.ts';
import { liveAia, liveRanksPack, packPort } from '../helpers/ai-analyst.ts';
import { secondInput } from '../fixtures/deck-data-book-2.ts';
import { bookById } from './both-books.ts';
import { createStore } from '../../app/src/ui/store.ts';
import { nodeWiring } from '../helpers/node-wiring.ts';
import { memoryPrefs } from '../helpers/sample-review.ts';
import { acknowledgeAllCatalogue } from '../helpers/catalogue-ack.ts';

type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any -- the live page is untyped JavaScript
test('KI-578: a REIT stands among the issuers with the limit\'s verdict, its total the issuer base; cash and gold stand apart', async () => {
  const b = { id: 'a REIT above the limit', issuer: { 'Embassy Office Parks REIT': 20, 'Zeta Roads InvIT': 6, 'Sigma Bank Ltd.': 10, 'Government of India': 50, 'Tri-Party Repo (TREPS)': 10, 'Omega Gold ETF': 4 }, rating: { AAA: 100 }, bond: false };
  for (const s of await bothSides(b)) {
    const tables = debtEvidence(s.facts).tables, t = tables.find((x) => x.id === 'debt.issuers')!, others = tables.find((x) => x.id === 'debt.nonIssuers')!;
    assert.deepEqual(t.rows.map((r) => [(r.cells.issuer as Any).t, (r.cells.status as Any)?.t]), [['Government of India', 'above'], ['Embassy Office Parks REIT', 'above'], ['Sigma Bank Ltd.', 'within'], ['Zeta Roads InvIT', 'within'], ['All issuers', undefined]], s.side);
    assert.ok(Math.abs((t.rows.at(-1)!.cells.share as Any).n + (others.rows.at(-1)!.cells.share as Any).n - 100) < 1e-6, `${s.side}: the two tables add up to the issuer list`);
    assert.deepEqual(others.rows.map((r) => (r.cells.line as Any).t), ['Tri-Party Repo (TREPS)', 'Omega Gold ETF', 'All lines that are not issuers'], s.side);
    assert.ok(others.columns.every((c) => !/REIT|InvIT/.test(c.base)), s.side);
    const row = (s.facts.detail!.ips as Any).v.rows.find((r: Any) => r.key === 'snIssuer');
    assert.ok(Math.abs(row.actual - (t.rows[0]!.cells.share as Any).n) < 1e-6, `${s.side}: the IPS row reads the same first line`);
  }
});

describe('the AI Analyst\'s expected effect on a fund house: the amount cut, over the mutual fund book', () => {
  const effect = (P: AiaResult, name: string): string | null => /AMC concentration ([\d.]+)% → ([\d.]+)%/.exec(P.recs.find((r) => r.name === name)?.rationale.find((x) => x.kind === 'improvement')?.text ?? '')?.slice(1).join(' to ') ?? null;
  /** What brings a partial cut to its target weight, unrounded (the page keeps a release at 0.01 Cr); an exit is the whole holding. */
  const cutOf = (r: Any, model: Any): number => { const x = r.action === 'Partial Rebalance' ? r.cmv - (r.targetWt / 100) * model.totalCMV : r.cmv; assert.ok(Math.abs(x - r.release) < 0.0101, `${r.name}: ${x}, release ${r.release}`); return x; };
  let partial = 0, exits = 0, same = 0;
  for (const id of ['two-irr', 'two-base', 'family-a', 'family-b', 'sweep-1', 'sweep-7', 'sweep-12']) {
    test(`${id}: the page's sentence is the house's share less the release, and the new dashboard's is the same`, async () => {
      const b = id.startsWith('two-') ? secondInput(id.slice(4) as never) : bookById(id as never);
      const { P: L, model } = liveAia(b.base, b.asOn.text) as { P: AiaResult; model: Any };
      const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [], screener: packPort(liveRanksPack()) });
      await store.screenerRefresh();
      store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base }); store.dispatch({ type: 'accept' }); store.dispatch({ type: 'as-on', day: b.asOn.day });
      acknowledgeAllCatalogue(store, { earlierCards: false });
      const N = store.get().aiAnalyst as AiaResult;
      assert.ok(L.ok && N && N.ok, id);
      for (const r of L.recs as Any[]) {
        const e = effect(L, r.name);
        if (e === null) continue;
        const [before, after] = e.split(' to ').map(Number) as [number, number];
        const want = Math.max(0, before - (cutOf(r, model) / model.amc.mfTotal) * 100);
        assert.ok(Math.abs(after - want) <= (0.0051 / model.amc.mfTotal) * 100 + 0.0101, // a line's value reads at 0.01 Cr
           `${r.name}: ${e}, by hand ${want}`);
        if (r.action === 'Partial Rebalance') { partial++; assert.ok(after > before - (r.cmv / model.amc.mfTotal) * 100 + 0.01, `${r.name}: a part of the holding stays`); } else exits++;
        const m = effect(N, r.name);
        const n = (N.recs as Any[]).find((x) => x.name === r.name);
        if (n && n.action === r.action && n.targetWt === r.targetWt) { same++; assert.equal(m, e, `${r.name}: the same words on both`); }
      }
    });
  }
  test('partial cuts are among the lines read', () => { assert.ok(partial > 0 && same > 0, `${partial} partial cuts, ${exits} exits, ${same} compared with the new dashboard`); });
});
