/* ============================================================================
   2026-12-28 - W-270 (CR-0046, KI-588): the AI Analyst's "Expected effect" on a holding's weight, by the plan's own amount.

   The sentence gives the holding's weight before and after the action. The after figure is now the weight the plan leaves: for
   a partial cut the target weight the sentence's head states (10%, 6% or 3%), for an exit, which redeems the whole holding,
   nothing. It is the figure of the new dashboard (app/src/engine/ai-analyst/plan.ts, rationale;
   tests/parity/debt-followups.parity.test.ts holds the two equal). Only this clause changes: no action, amount, destination
   or fund of the plan reads it.

   Anchored, exactly once; a second run writes nothing.

     node tools/patches/2026-12-28-w270-3-weight-after.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('W-270 (CR-0046, KI-588): the weight after a cut, by the plan\'s amount', [
  { label: 'rationale: the weight the plan leaves',
    from: '        gains.push("weight " + e.weightBefore.toFixed(2) + "% → " + Number(e.weightAfter).toFixed(2) + "%");\n',
    to: '        /* KI-588: the head\'s target after a partial cut, nothing after an exit (it redeems the whole holding) */\n' +
      '        gains.push("weight " + e.weightBefore.toFixed(2) + "% → " + \n' +
      '          aiaR2(it.action === "Partial Rebalance" && it.targetWt != null ? it.targetWt : 0).toFixed(2) + "%");\n' },
]);
