// covers: AC-20 E-23
// CR-0064 (D475): a plan that sells every holding and keeps the money as cash. Nothing stays invested, so no share of it exists: the deck, the
// workbook and the screen are built, and none of them states one. Beside it, a plan that leaves one fund. Invented books and plans.

import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { deckOfBook, sellAll, type BookDeck } from '../helpers/deck-books-run.ts';
import { equityBook, hybridBook } from '../helpers/argument-books.ts';
import { readXlsx } from '../helpers/xlsx-read.ts';
import { loadTsx, render } from '../helpers/render-tsx.ts';
import { h } from 'preact';
import { afterPlanScreenVM } from '../../app/src/views/rebalancing-after-screen.ts';
import { planOutcomeOf } from '../../app/src/commentary/plan-outcome.ts';
import { classAfter } from '../../app/src/commentary/plan.ts';
import { deckInputsOf } from '../../app/src/ui/store.ts';

const KEPT = 'Kotak Multi Asset Allocation Fund-Reg(G)';
const words = (d: BookDeck): string => d.inv.slides.flatMap((s) => s.shapes.map((q) => q.text)).join('\n');
const FAULT = /\bNaN\b|\bInfinity\b|\bundefined\b/;
/** Every way a sentence states what a share is after a plan. */
const SHARE_AFTER = /After it, (?:by asset class, )?equity is|of what stays invested|(?:Lowers|Raises) [^.\n]* to \d/;

describe('a plan that sells every holding, or all but one', () => {
  for (const [name, book, stays] of [['funds with hybrids, all sold', hybridBook, null], ['equity funds, all sold', equityBook, null], ['one fund left', hybridBook, KEPT]] as const) {
    test(name, async () => {
      const d = await deckOfBook(book(), { channel: 'release', profile: 1, rebalance: sellAll(stays) });
      const inp = deckInputsOf(d.store.get(), 'compute')!, after = inp.scenario!.after!, t = after.outcome.totals;
      assert.equal(t.portfolioAfter === 0, stays === null);
      const o = planOutcomeOf(after, inp.review.holdings, inp.lookthrough!.holdings, null)!;
      for (const v of [o.movedPct, o.equityPct.after, o.debtPct.after]) assert.ok(Number.isFinite(v));
      assert.equal(o.shift.none === true, stays === null);
      if (stays === null) { assert.equal(o.equityKnown, false); assert.equal(o.above, null); assert.equal(classAfter(o.shift, null, 'debt', 40), null); }
      const all = words(d);
      assert.doesNotMatch(all, FAULT);
      if (stays === null) assert.doesNotMatch(all, SHARE_AFTER);
      await d.store.exportWorkbook();
      assert.ok(d.wiring.last.xlsx, 'the workbook is built');
      assert.doesNotMatch(readXlsx(d.wiring.last.xlsx!.bytes).sheets.flatMap((s) => [...s.cells.values()].map((c) => String(c.v))).join('\n'), /\bNaN\b|\bInfinity\b/);
      const { RebalancingAfter } = await loadTsx('app/src/ui/components/rebalancing-after.tsx') as { RebalancingAfter: never };
      assert.doesNotMatch(render(h(RebalancingAfter, { vm: afterPlanScreenVM(after, d.store.get().review, { thresholdPct: 0, selected: null }) } as never)).text, FAULT);
    });
  }
});
