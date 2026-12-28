/* ============================================================================
   2026-12-28 - W-270 (CR-0046, KI-589): the AI Analyst's reason beside a cut names the limit the plan applied.

   The reason of the "Post-rebalance impact" signal named the 10% cap for every holding above it. The plan trims a holding to the
   target weight of its composite score (AIA_TARGET_BANDS: 10%, 6% or 3%) or, for an index fund or ETF, to the cap. The reason now
   names the target weight where the composite score set one below the cap, says of an exit that the holding is removed, and keeps
   the cap where the cap is the limit. The rule is noted where the plan applies it (scoreTarget), never read back from the figure.
   The words equal the new dashboard's (app/src/engine/ai-analyst/plan.ts, weightReason). Only this clause changes: the plan does
   not read it.

   Anchored, exactly once; a second run writes nothing.

     node tools/patches/2026-12-28-w270-4-reason-target.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('W-270 (CR-0046, KI-589): the reason beside a cut names the limit applied', [
  { label: 'the clause, by the plan\'s own rule',
    from: '  function aiaSigImpact(h, model, wt, ovSig, amcPct){\n',
    to: '  /* KI-589: the limit the plan applied, in words. Without a plan item (the signal is written first) or where the cap is the\n' +
      '     limit: the cap. scoreTarget: the target weight below the cap that the composite score set. */\n' +
      '  function aiaWeightReason(wt, it){\n' +
      '    var from = aiaR2(wt).toFixed(2) + "%";\n' +
      '    if (it && it.action === "Exit") return "removes a holding of " + from + ", above the " + AIA_WT_MAX + "% cap";\n' +
      '    if (it && it.action === "Partial Rebalance" && it.scoreTarget != null)\n' +
      '      return "brings the holding from " + from + " to the " + it.scoreTarget + "% target weight set by its composite score";\n' +
      '    return "brings the holding from " + from + " back to the " + AIA_WT_MAX + "% cap";\n' +
      '  }\n' +
      '  function aiaSigImpact(h, model, wt, ovSig, amcPct){\n' },
  { label: 'the signal writes it',
    from: '      gains.push("brings the holding from " + aiaR2(wt).toFixed(2) + "% back to the " + AIA_WT_MAX + "% cap"); }\n',
    to: '      gains.push(aiaWeightReason(wt)); }\n' },
  { label: 'a partial cut notes its rule',
    from: '        if (rel > 0.004){ it.action = "Partial Rebalance"; it.release = rel; it.targetWt = Math.min(wt, target); }\n',
    to: '        if (rel > 0.004){ it.action = "Partial Rebalance"; it.release = rel; it.targetWt = Math.min(wt, target);\n' +
      '          if (target < AIA_WT_MAX) it.scoreTarget = target; }   /* only the composite score sets a target below the cap */\n' },
  { label: 'an exit reduced to a partial notes its rule',
    from: '        if (rel > 0.004){ s.action = "Partial Rebalance"; s.release = rel; s.targetWt = Math.min(s.wt, target); }\n',
    to: '        if (rel > 0.004){ s.action = "Partial Rebalance"; s.release = rel; s.targetWt = Math.min(s.wt, target);\n' +
      '          if (target < AIA_WT_MAX) s.scoreTarget = target; }\n' },
  { label: 'the finished plan words it',
    from: '      it.rationale = aiaRationale(it, total, (model.amc && model.amc.mfTotal) || 0);\n',
    to: '      it.signals.forEach(function(s){ if (s.id === "impact") s.text = s.text.replace(aiaWeightReason(it.wt), aiaWeightReason(it.wt, it)); });   /* KI-589 */\n' +
      '      it.rationale = aiaRationale(it, total, (model.amc && model.amc.mfTotal) || 0);\n' },
]);
