/* ============================================================================
   W-260, CR-0036, fix round 4 (27 Dec 2026): D317, the Moderator's decision, for the owner to overturn.

   The AI Analyst softens a very high overlap from red to amber for the stronger fund of the pair. When either fund has no verdict
   from Fund Score, Performance and Risk-reward (an index fund or ETF), there is no comparison, and the missing evidence must not
   decide a sale: the overlap is reported, and is red only for a fund whose own quality score is under 50. A pair of two judged
   funds is read as before. The new dashboard holds the same rule (app/src/engine/ai-analyst/plan.ts).

   The anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-99a-overlap-with-unjudged.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("W-260 CR-0036 an overlap with a holding that no quality signal judges (D317)", [
  { label: "engine block: aiaSigOverlap",
    from: [
      "    if (vd === \"red\" && ev.weaker === \"other\") vd = \"amber\";",
    ].join('\n'),
    to: [
      "    if (vd === \"red\" && ev.weaker === \"other\") vd = \"amber\";",
      "    /* D317 (CR-0036): either fund without a verdict of Fund Score, Performance and Risk-reward leaves no comparison;",
      "       the overlap is then red only for a fund whose own quality score is under 50 */",
      "    if (vd === \"red\" && (mineC == null || theirs == null) && !(mineC != null && mineC < 50)) vd = \"amber\";",
    ].join('\n') },
]);
