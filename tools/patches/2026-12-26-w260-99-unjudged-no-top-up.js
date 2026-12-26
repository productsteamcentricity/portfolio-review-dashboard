/* ============================================================================
   W-260, CR-0036, fix round 3 (27 Dec 2026): D316, the Moderator's decision, for the owner to overturn.

   A holding with a verdict from none of the three signals Fund Score, Performance and Risk-reward is no top-up destination in the
   AI Analyst's plan. Its composite then rests on overlap, manager, weight, tax and impact alone, which say nothing of whether the
   fund is good. The action on the holding itself does not change; its rationale says that it is not scored against active peers.
   The new dashboard holds the same rule (app/src/engine/ai-analyst/plan.ts).

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-99-unjudged-no-top-up.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("W-260 CR-0036 no top-up into a holding that no quality signal judges (D316)", [
  { label: "engine block: aiaUnjudged, beside the composite",
    from: [
      "     single most load-bearing rule in the engine. */",
      "  function aiaComposite(signals){",
    ].join('\n'),
    to: [
      "     single most load-bearing rule in the engine. */",
      "  /* D316 (CR-0036): no verdict from Fund Score, Performance or Risk-reward. Such a holding is no top-up destination. */",
      "  function aiaUnjudged(signals){ return signals.every(function(s){ return [\"score\", \"perf\", \"risk\"].indexOf(s.id) < 0 || s.verdict === \"na\"; }); }",
      "  function aiaComposite(signals){",
    ].join('\n') },
  { label: "engine block: pool A leaves an unjudged holding out",
    from: [
      "      return it.action === \"Retain\" && it.composite != null && it.composite >= 70 && it.wt < AIA_WT_MAX;",
    ].join('\n'),
    to: [
      "      return it.action === \"Retain\" && it.composite != null && it.composite >= 70 && it.wt < AIA_WT_MAX && !aiaUnjudged(it.signals);   /* D316 */",
    ].join('\n') },
  { label: "engine block: the rationale of an unjudged holding says so",
    from: [
      "                 text: \"No signal argues for action on this holding.\" });",
    ].join('\n'),
    to: [
      "                 text: \"No signal argues for action on this holding.\" });",
      "    if (aiaUnjudged(it.signals))   /* D316 */",
      "      out.push({ kind: \"constraint\", text: \"It is not scored against active peers: none of Fund Score, Performance and Risk-reward gives it a verdict, so released money does not go to it.\" });",
    ].join('\n') },
]);
