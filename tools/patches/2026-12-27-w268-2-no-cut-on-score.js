/* ============================================================================
   W-268, CR-0044, part B (27 Dec 2026): the owner's ruling "No, never on score alone".

   In the AI Analyst's plan an index fund, an ETF or a fund of funds that holds them is never reduced or exited because a score
   built for active funds falls under its line. (1) The Centricity score gives such a fund no verdict: the rank on file is stated,
   and it takes no part in the composite, the faults or the overlap comparison. (2) The composite of its other signals sizes no
   cut: only the 10% weight cap, a rule for every holding, still trims it, and to the cap itself. (3) D336: that cap holds for such a
   fund with fewer than three signals too, where the plan forms no view: it is trimmed to the cap, with no composite, and says why.
   The new dashboard holds the same rule (app/src/engine/ai-analyst/plan.ts).

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-27-w268-2-no-cut-on-score.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('W-268 CR-0044 an index fund or ETF is never cut on a score alone', [
  { label: 'engine block: aiaIsTracker, beside the fault signals',
    from: '  var AIA_FAULT_SIGNALS = ["score", "perf", "risk", "overlap", "mgr"];',
    to: [
      '  var AIA_FAULT_SIGNALS = ["score", "perf", "risk", "overlap", "mgr"];',
      '',
      '  /* CR-0044: an index fund, an ETF or a fund of funds that holds them (isIndexFund, the one rule), by the category and scheme */',
      '  function aiaIsTracker(h, REF){ return h.pcls === "MF" && isIndexFund(h.category, h.perfKey || h.name, sheetOf(h, REF)); }',
    ].join('\n') },
  { label: 'engine block: the Fund Score gives a tracker no verdict',
    from: [
      '      "No Centricity score for this scheme this cycle.");',
      '    if (r.rank == null || r.of == null){',
    ].join('\n'),
    to: [
      '      "No Centricity score for this scheme this cycle.");',
      '    if (aiaIsTracker(h, REF)){   /* CR-0044: the score is built for active funds; the rank on file is stated */',
      '      var onFile = r.rank != null && r.of != null, ev = { status: r.status, cat: r.cat };',
      '      if (onFile){ ev.rank = r.rank; ev.of = r.of; ev.score = r.score; }',
      '      return aiaSig("score", "Fund Score", "na", ev, (onFile ? ("Ranked " + r.rank + " of " + r.of + " in " + r.cat) : (r.status || "Not ranked this cycle")) +',
      '        ". " + aiaKindWords(h, "The Centricity score is built for active funds, so it gives no verdict on an index fund or ETF."));',
      '    }',
      '    if (r.rank == null || r.of == null){',
    ].join('\n') },
  { label: 'engine block: only the weight cap sizes a cut of a tracker',
    from: [
      '      var comp = it.composite, wt = it.wt;',
      '      var target = aiaTargetWeight(comp);',
    ].join('\n'),
    to: [
      '      var comp = it.composite, wt = it.wt;',
      '      /* CR-0044 (the owner\'s ruling of 27 Dec 2026): a tracker is never cut on a score; the weight cap of every holding stays */',
      '      var target = aiaIsTracker(it.h, REF) ? AIA_WT_MAX : aiaTargetWeight(comp);',
    ].join('\n') },
  { label: 'engine block: a tracker with under three signals is still trimmed to the cap',
    from: '      if (it.composite == null || it.assessed < 3){',
    to: [
      '      if (it.composite == null || it.assessed < 3){',
      '        /* CR-0044 (D336): the 10% cap holds for a tracker without a view of it */',
      '        if (aiaIsTracker(it.h, REF) && aiaR2(it.h.cmvCr - AIA_WT_MAX / 100 * total) > 0){ it.capOnly = true; it.composite = null; assessable.push(it); return; }',
    ].join('\n') },
  { label: 'engine block: which is never an exit',
    from: '      var canExit = (it.faults.length >= 2 &&',
    to: '      var canExit = (!it.capOnly && it.faults.length >= 2 &&' },
  { label: 'engine block: nor counted as assessed',
    from: '      assessed: assessable.length, notAssessed: out.notAssessed.length,',
    to: '      assessed: assessable.filter(function(it){ return !it.capOnly; }).length, notAssessed: out.notAssessed.length,' },
  { label: 'engine block: and says why it is trimmed',
    from: '    if (it.degraded) out.push({ kind: "constraint", text: it.degraded });',
    to: [
      '    if (it.capOnly) out.push({ kind: "constraint", text: aiaKindWords(it.h, "Only " + it.assessed + " of " + it.ofSignals + " signals have data, too few to form a view. The " + AIA_WT_MAX + "% weight cap applies to an index fund or ETF all the same, so the holding is trimmed to the cap.") });',
      '    if (it.degraded) out.push({ kind: "constraint", text: it.degraded });',
    ].join('\n') },
]);
