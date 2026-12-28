// covers: KI-578 KI-587 KI-588 KI-589 E-46 U-32
// CR-0046, the parts that both dashboards show, each held equal:
//   KI-578  a REIT stands among the issuers of the debt page, read against the limit, as the issuer rows and the IPS row count it;
//   the AI Analyst's "Expected effect" on a fund house takes off the amount cut, over the mutual fund book;
//   KI-588  and on the holding's weight states the weight the plan leaves: the head's target, or nothing after an exit;
//   KI-589  the reason beside a cut names the limit the plan applied: the target weight of the composite score, or the 10% cap.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { debtEvidence } from '../../app/src/insights/pages-stage2-tables.ts';
import type { AiaResult } from '../../app/src/engine/ai-analyst/types.ts';
import { bothSides } from '../helpers/generated-debt-books.ts';
import { liveAia, liveHost, liveRanksPack, packPort } from '../helpers/ai-analyst.ts';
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

describe('the AI Analyst\'s expected effect on a fund house and on the holding\'s weight: the plan\'s own amount', () => {
  const effect = (P: AiaResult, name: string): string | null => /AMC concentration ([\d.]+)% → ([\d.]+)%/.exec(P.recs.find((r) => r.name === name)?.rationale.find((x) => x.kind === 'improvement')?.text ?? '')?.slice(1).join(' to ') ?? null;
  const weight = (P: AiaResult, name: string): string | null => /weight ([\d.]+)% → ([\d.]+)%/.exec(P.recs.find((r) => r.name === name)?.rationale.find((x) => x.kind === 'improvement')?.text ?? '')?.slice(1).join(' to ') ?? null;
  /** The clause of the reason on the holding's weight, in the rationale and in the signal behind it (the same words). */
  const reason = (P: AiaResult, name: string): string | null => {
    const r = (P.recs as Any[]).find((x) => x.name === name), text = r?.signals.find((s: Any) => s.id === 'impact')?.text ?? '';
    const given = r?.rationale.find((x: Any) => x.id === 'impact');
    if (given) assert.equal(given.text, text, name);
    return /(?:brings the holding from|removes a holding of) [^;]*?(?=;|\.$)/.exec(text)?.[0] ?? null;
  };
  const reasons = { score: 0, cap: 0, exit: 0 };
  const reasonOf = (P: AiaResult, r: Any): void => {
    const said = reason(P, r.name);
    if (r.action === 'Retain') return;
    assert.equal(said !== null, r.wt > 10, `${r.name}: ${said}`); // to its two decimals: no holding of these books stands between 10.00 and 10.005
    if (said === null) return;
    const w = r.wt.toFixed(2);
    if (r.action === 'Exit') { reasons.exit++; assert.equal(said, `removes a holding of ${w}%, above the 10% cap`); } else if (r.targetWt < 10) {
      reasons.score++;
      assert.ok(r.composite !== null && r.targetWt === (r.composite >= 50 ? 6 : 3) && r.composite < 70, `${r.name}: composite ${r.composite}, target ${r.targetWt}`);
      assert.equal(said, `brings the holding from ${w}% to the ${r.targetWt}% target weight set by its composite score`);
    } else { reasons.cap++; assert.equal(said, `brings the holding from ${w}% back to the 10% cap`); }
  };
  const targets = new Set<number>(); let sameWeight = 0, weightExits = 0;
  /** What brings a partial cut to its target weight, unrounded (the page keeps a release at 0.01 Cr); an exit is the whole holding. */
  const cutOf = (r: Any, model: Any): number => { const x = r.action === 'Partial Rebalance' ? r.cmv - (r.targetWt / 100) * model.totalCMV : r.cmv; assert.ok(Math.abs(x - r.release) < 0.0101, `${r.name}: ${x}, release ${r.release}`); return x; };
  let partial = 0, exits = 0, same = 0;
  /** sweep-7 with one holding five times as large: an exit of a holding above the 10% cap, which no book has. */
  const largerExit = (): Any => {
    const b = bookById('sweep-7'), X = liveHost().XLSX as Any, wb = X.read(Buffer.from(b.base), { type: 'buffer', cellDates: true });
    const name = wb.Sheets['Base File'] ? 'Base File' : wb.SheetNames[0], rows: Any[][] = X.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true });
    const at = rows.findIndex((r) => r.includes('Instrument Name')), cols = rows[at]!.map((c: Any, i: number) => (/^(Units|Invested|Market|Total Gain)/.test(String(c)) ? i : -1));
    const out = rows.map((r, i) => (i > at && r.includes('Parag Parikh Large Cap Fund-Reg(G)') ? r.map((c: Any, j: number) => (typeof c === 'number' && cols.includes(j) ? c * 5 : c)) : r));
    const nb = X.utils.book_new(); X.utils.book_append_sheet(nb, X.utils.aoa_to_sheet(out, { cellDates: true }), name);
    return { ...b, base: new Uint8Array(X.write(nb, { type: 'buffer', bookType: 'xlsx' })) };
  };
  for (const id of ['two-irr', 'two-base', 'family-a', 'family-b', 'sweep-1', 'sweep-7', 'sweep-12', 'real-names', 'sweep-7, a larger exit']) {
    test(`${id}: the page's sentence is the house's share less the release, and the new dashboard's is the same`, async () => {
      const b = id.endsWith('exit') ? largerExit() : id.startsWith('two-') ? secondInput(id.slice(4) as never) : bookById(id as never);
      const { P: L, model } = liveAia(b.base, b.asOn.text) as { P: AiaResult; model: Any };
      const store = createStore({ wiring: nodeWiring(), prefs: memoryPrefs().prefs, logos: [], screener: packPort(liveRanksPack()) });
      await store.screenerRefresh();
      store.dispatch({ type: 'file-picked', fileName: `${id}.xlsx`, bytes: b.base }); store.dispatch({ type: 'accept' }); store.dispatch({ type: 'as-on', day: b.asOn.day });
      acknowledgeAllCatalogue(store, { earlierCards: false });
      const N = store.get().aiAnalyst as AiaResult;
      assert.ok(L.ok && N && N.ok, id);
      for (const P of [L, N]) for (const r of P.recs as Any[]) reasonOf(P, r);
      for (const r of L.recs as Any[]) {
        const w = weight(L, r.name);
        if (w !== null) {
          const left = r.action === 'Exit' ? 0 : r.targetWt;
          assert.equal(Number(w.split(' to ')[1]), left, `${r.name}: ${w}, the plan leaves ${left}%`);
          assert.ok(Math.abs((r.cmv - r.release) / model.totalCMV * 100 - left) <= 0.0101 / model.totalCMV * 100 + 0.0051, `${r.name}: the amounts leave ${left}%`);
          if (r.action === 'Exit') weightExits++; else targets.add(left);
          const n = (N.recs as Any[]).find((x) => x.name === r.name);
          if (n && n.action === r.action && n.targetWt === r.targetWt) { sameWeight++; assert.equal(weight(N, r.name), w, `${r.name}: the same weights on both`); }
        }
        const e = effect(L, r.name);
        if (e === null) continue;
        const [before, after] = e.split(' to ').map(Number) as [number, number];
        const want = Math.max(0, before - (cutOf(r, model) / model.amc.mfTotal) * 100);
        assert.ok(Math.abs(after - want) <= (0.0051 / model.amc.mfTotal) * 100 + 0.0101, // a line's value reads at 0.01 Cr
           `${r.name}: ${e}, by hand ${want}`);
        if (r.action === 'Partial Rebalance') { partial++; assert.ok(after > before - (r.cmv / model.amc.mfTotal) * 100 + 0.01, `${r.name}: a part of the holding stays`); } else exits++;
        const m = effect(N, r.name);
        const n = (N.recs as Any[]).find((x) => x.name === r.name);
        if (n && n.action === r.action && n.targetWt === r.targetWt) {
          same++;
          if (r.action !== 'Exit') assert.equal(m, e, `${r.name}: the same words on both`);
          else assert.ok(Math.abs(Number(m!.split(' to ')[1]) - after) < 0.0101, `${r.name}: page ${e}, new dashboard ${m}`); // the page keeps an exit's amount at 0.01 Cr
        }
      }
    });
  }
  test('partial cuts are among the lines read', () => { assert.ok(partial > 0 && same > 0, `${partial} partial cuts, ${exits} exits, ${same} compared with the new dashboard`); });
  test('reasons that name the composite score\'s target, the cap and an exit are among them', () => { assert.ok(reasons.score > 0 && reasons.cap > 0 && reasons.exit > 0, JSON.stringify(reasons)); });
  test('weights after a cut under the 10% cap and after an exit are among them', () => { assert.ok([...targets].some((t) => t < 10) && weightExits > 0 && sameWeight > 0, `targets ${[...targets].join(', ')}, ${weightExits} exits, ${sameWeight} compared`); });
});
