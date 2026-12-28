/* ============================================================================
   2026-12-28 - W-270 (CR-0046): the AI Analyst's "Expected effect" on the fund house, by the amount the plan cuts.

   The sentence gives the fund house's share before and after the action. The after figure is now the share less the plan's own
   amount, as a percentage of the mutual fund book, the base every fund house share has. A partial cut takes off what brings the
   holding to the target weight the sentence's head states (the release itself is kept rounded to 0.01 Cr), an exit the whole
   holding: to the digit the figure of the new dashboard
   (app/src/engine/ai-analyst/plan.ts rationale; tests/parity/debt-followups.parity.test.ts holds the two equal). Only this
   clause changes: no action, amount, destination or portfolio figure reads it.

   Anchored, each exactly once; a second run writes nothing.

     node tools/patches/2026-12-28-w270-1-expected-effect.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('W-270 (CR-0046): the expected effect on a fund house, by the amount cut', [
  { label: 'plan: the rationale is given the mutual fund book',
    from: '      it.rationale = aiaRationale(it, total);\n',
    to: '      it.rationale = aiaRationale(it, total, (model.amc && model.amc.mfTotal) || 0);\n' },
  { label: 'rationale: takes the mutual fund book',
    from: '  function aiaRationale(it, total){\n',
    to: '  function aiaRationale(it, total, mfBook){\n' },
  { label: 'rationale: the fund house after the amount cut',
    from: '      if (e.amcBefore != null && e.amcAfter != null && it.action !== "Retain" && aboveHouseCap(e.amcBefore))\n' +
      '        gains.push("AMC concentration " + e.amcBefore.toFixed(2) + "% → " + e.amcAfter.toFixed(2) + "%");\n',
    to: '      /* CR-0046: less the amount the plan cuts, over the mutual fund book (the base of a house\'s share) */\n' +
      '      var cut = it.action === "Partial Rebalance" && it.targetWt != null ? it.h.cmvCr - it.targetWt / 100 * total : it.release;\n' +
      '      if (e.amcBefore != null && it.action !== "Retain" && aboveHouseCap(e.amcBefore))\n' +
      '        gains.push("AMC concentration " + e.amcBefore.toFixed(2) + "% → " +\n' +
      '          aiaR2(Math.max(0, e.amcBefore - (it.h.mfBook && mfBook > 0 ? cut / mfBook * 100 : 0))).toFixed(2) + "%");\n' },
]);
