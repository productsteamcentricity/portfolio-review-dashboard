/* ============================================================================
   W-260, CR-0036, merge round (26 Dec 2026): D312 and D313, the Moderator's decisions, for the owner to overturn.

   D312: an index fund or ETF gets no "warrants review" or laggard verdict, and is in no count of holdings or funds behind their
   benchmark, for trailing an index: that gap is its cost and tracking difference by construction. The SWOT's two sentences, the
   Performance line of the slides, the laggards table and the AI Analyst's Performance signal leave it out and say so; the tables
   still print every gap.
   D313: the AI Analyst's 3Y and 5Y return medians are of active funds only, as its risk medians are; the benchmark rows of the return tables are no funds.
   The new dashboard holds the same rules (engine/returns/index-holding.ts, engine/ai-analyst/plan.ts).

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-98-index-fund-verdicts.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("W-260 CR-0036 index-fund verdicts and active return medians (D312, D313)", [
  { label: "engine block: /* D312 (CR-0036, the Moderator's decision of 26 Dec 2026, for the owner to over",
    from: [
      "    Object.keys(t).forEach(function(k){ if(!isIndexFund(null,k,(P[k]||{}).sheet)) out[k]=t[k]; });",
      "    return out;",
      "  }",
    ].join('\n'),
    to: [
      "    Object.keys(t).forEach(function(k){ if(!isIndexFund(null,k,(P[k]||{}).sheet)) out[k]=t[k]; });",
      "    return out;",
      "  }",
      "  /* D312 (CR-0036, the Moderator's decision of 26 Dec 2026, for the owner to overturn; the new dashboard's engine/returns/index-holding.ts):",
      "     a holding that is an index fund or an ETF gets no laggard verdict, review or count for trailing a benchmark: its gap to its own",
      "     total return index is its cost and tracking difference by construction. The gap stays in the tables that print it. */",
      "  function isIndexHolding(h,REF){ return !h.directEquity&&(h.pcls||\"MF\")===\"MF\"&&isIndexFund(h.category,h.name,sheetOf(h,REF)); }",
    ].join('\n') },
  { label: "engine block: var judged = rows.filter(function(h){ return !isIndexHolding(h,REF); }); /* D312",
    from: [
      "    var under = rows.filter(function(h){ return h.xirrFrac!=null && h.bmxirrFrac!=null && h.xirrFrac<h.bmxirrFrac; });",
    ].join('\n'),
    to: [
      "    var judged = rows.filter(function(h){ return !isIndexHolding(h,REF); });   /* D312 */",
      "    var under = judged.filter(function(h){ return h.xirrFrac!=null && h.bmxirrFrac!=null && h.xirrFrac<h.bmxirrFrac; });",
    ].join('\n') },
  { label: "engine block: SW.weaknesses.push(under.length+\" of \"+judged.length+\" holdings\"+(judged.length<",
    from: [
      "      SW.weaknesses.push(under.length+\" of \"+rows.length+\" holdings are trailing their benchmark XIRR (e.g. \"+names.join(\", \")+\"); these warrant review for possible replacement.\");",
    ].join('\n'),
    to: [
      "      SW.weaknesses.push(under.length+\" of \"+judged.length+\" holdings\"+(judged.length<rows.length?\" other than index funds and ETFs\":\"\")+\" are trailing their benchmark XIRR (e.g. \"+names.join(\", \")+\"); these warrant review for possible replacement.\");",
    ].join('\n') },
  { label: "engine block: var parked=0, notRanked=0, trackers=0, behind=[];",
    from: [
      "      var parked=0, notRanked=0, behind=[];",
    ].join('\n'),
    to: [
      "      var parked=0, notRanked=0, trackers=0, behind=[];",
    ].join('\n') },
  { label: "engine block: if(a.hs.some(function(h){ return isIndexHolding(h,REF); })){ trackers++; return;",
    from: [
      "        if(a.hs.some(function(h){ return /\\b(liquid|overnight)\\b/i.test((h.category||\"\")+\" \"+(h.name||\"\")); })){ parked++; return; }",
    ].join('\n'),
    to: [
      "        if(a.hs.some(function(h){ return /\\b(liquid|overnight)\\b/i.test((h.category||\"\")+\" \"+(h.name||\"\")); })){ parked++; return; }",
      "        if(a.hs.some(function(h){ return isIndexHolding(h,REF); })){ trackers++; return; }   /* D312 */",
    ].join('\n') },
  { label: "engine block: if(trackers) out.push(pl(trackers,\"index fund or ETF is\",\"index funds or ETFs ar",
    from: [
      "      if(parked) out.push(pl(parked,\"liquid or overnight fund is\",\"liquid or overnight funds are\")+\" not ranked\");",
    ].join('\n'),
    to: [
      "      if(parked) out.push(pl(parked,\"liquid or overnight fund is\",\"liquid or overnight funds are\")+\" not ranked\");",
      "      if(trackers) out.push(pl(trackers,\"index fund or ETF is\",\"index funds or ETFs are\")+\" not ranked, as the gap to \"+(trackers===1?\"its\":\"their\")+\" own index is cost and tracking difference\");",
    ].join('\n') },
  { label: "engine block: return { contributors: contributors, laggards: laggards, drags: drags, parked: p",
    from: [
      "      return { contributors: contributors, laggards: laggards, drags: drags, parked: parked, notRanked: notRanked, lagNote: note,",
    ].join('\n'),
    to: [
      "      return { contributors: contributors, laggards: laggards, drags: drags, parked: parked, trackers: trackers, notRanked: notRanked, lagNote: note,",
    ].join('\n') },
  { label: "engine block: var perfLaggards=[], leftOut=false; /* D312: leftOut: an index fund with both fi",
    from: [
      "      var perfLaggards=[];",
    ].join('\n'),
    to: [
      "      var perfLaggards=[], leftOut=false;   /* D312: leftOut: an index fund with both figures is not counted, so the count is of active funds */",
    ].join('\n') },
  { label: "engine block: if(r.indexFund){ if(iv!=null&&!isNaN(iv)&&xv!=null&&!isNaN(xv)) leftOut=true; re",
    from: [
      "            var iv=((r.ownBench||{}).r||{})[tenor], xv=(r.r||{})[tenor];",
    ].join('\n'),
    to: [
      "            var iv=((r.ownBench||{}).r||{})[tenor], xv=(r.r||{})[tenor];",
      "            if(r.indexFund){ if(iv!=null&&!isNaN(iv)&&xv!=null&&!isNaN(xv)) leftOut=true; return; }",
    ].join('\n') },
  { label: "engine block: SW.threats.push(\"On the Performance Sheet, \"+perfLaggards.length+(leftOut?\" acti",
    from: [
      "        SW.threats.push(\"On the Performance Sheet, \"+perfLaggards.length+\" fund\"+(perfLaggards.length>1?\"s are\":\" is\")+\" behind \"+(perfLaggards.length>1?\"their\":\"its\")+\" category benchmark on \"+label+\" returns (e.g. \"+perfTop.join(\", \")+\"); continued relative weakness here is a further drag on the portfolio.\");",
    ].join('\n'),
    to: [
      "        SW.threats.push(\"On the Performance Sheet, \"+perfLaggards.length+(leftOut?\" active\":\"\")+\" fund\"+(perfLaggards.length>1?\"s are\":\" is\")+\" behind \"+(perfLaggards.length>1?\"their\":\"its\")+\" category benchmark on \"+label+\" returns (e.g. \"+perfTop.join(\", \")+\"); continued relative weakness here is a further drag on the portfolio.\");",
    ].join('\n') },
  { label: "engine block: var o = MP[k], s = o && o.sheet; if (!s || !o.r || isIndexFund(null, k, s)) retu",
    from: [
      "      var o = MP[k], s = o && o.sheet; if (!s || !o.r) return;",
    ].join('\n'),
    to: [
      "      var o = MP[k], s = o && o.sheet; if (!s || !o.r || o.bm === true || isIndexFund(null, k, s)) return;   /* D313: active funds only, as for risk; a benchmark row is not a fund */",
    ].join('\n') },
  { label: "engine block: var pk = (mp.sheet && !isIndexFund(null, key, mp.sheet) && peers && peers.perf[m",
    from: [
      "      var pk = (mp.sheet && peers && peers.perf[mp.sheet]) || null;",
    ].join('\n'),
    to: [
      "      var pk = (mp.sheet && !isIndexFund(null, key, mp.sheet) && peers && peers.perf[mp.sheet]) || null;",
    ].join('\n') },
  { label: "engine block: if (h.pcls === \"MF\" && isIndexFund(h.category, h.perfKey || h.name, sheetOf(h, R",
    from: [
      "    var x = aiaNum(h.xirrFrac), b = aiaNum(h.bmxirrFrac);",
    ].join('\n'),
    to: [
      "    var x = aiaNum(h.xirrFrac), b = aiaNum(h.bmxirrFrac);",
      "    if (h.pcls === \"MF\" && isIndexFund(h.category, h.perfKey || h.name, sheetOf(h, REF))){   /* D312, D313: no gap to a benchmark and no median of active funds is a verdict on it */",
      "      var px = \"An index fund or ETF is read against its own index, where its gap is its cost and tracking difference, not against the active funds of its category.\";",
      "      if (x == null || b == null) return aiaSig(\"perf\", \"Performance\", \"na\", ev, px);",
      "      ev.xirr = aiaR2(x * 100); ev.bmxirr = aiaR2(b * 100); ev.gap = aiaR2((x - b) * 100);",
      "      return aiaSig(\"perf\", \"Performance\", \"na\", ev, \"Realised XIRR \" + ev.xirr.toFixed(2) + \"% against \" + ev.bmxirr.toFixed(2) + \"% for the benchmark on file, a gap of \" + (x >= b ? \"+\" : \"\") + ev.gap.toFixed(2) + \"pp. \" + px);",
      "    }",
    ].join('\n') },
  { label: "engine block: matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveB",
    from: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, riskOnFile:riskOnFile, activePeers:activePeers, fundRiskBenchmarks:fundRiskBenchmarks, ownIndexOf:ownIndexOf, isIndexFund:isIndexFund, bucketDefs:BUCKET_DEFS,",
    ].join('\n'),
    to: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, riskOnFile:riskOnFile, activePeers:activePeers, fundRiskBenchmarks:fundRiskBenchmarks, ownIndexOf:ownIndexOf, isIndexFund:isIndexFund, isIndexHolding:isIndexHolding, bucketDefs:BUCKET_DEFS,",
    ].join('\n') },
  { label: "exporters: var judged=model.holdings.filter(function(h){ return !ENGINE.isIndexHolding(h,wi",
    from: [
      "      var under=model.holdings.filter(function(h){return h.xirrFrac!=null&&h.bmxirrFrac!=null&&h.xirrFrac<h.bmxirrFrac;}).length;",
      "      o.perf=under+\" of \"+model.holdings.length+\" holdings are trailing their benchmark XIRR \u2014 review the laggards for replacement with stronger category alternatives.\";",
    ].join('\n'),
    to: [
      "      var judged=model.holdings.filter(function(h){ return !ENGINE.isIndexHolding(h,window.REFDATA||{}); });   /* D312 */",
      "      var under=judged.filter(function(h){return h.xirrFrac!=null&&h.bmxirrFrac!=null&&h.xirrFrac<h.bmxirrFrac;}).length;",
      "      o.perf=under+\" of \"+judged.length+\" holdings\"+(judged.length<model.holdings.length?\" other than index funds and ETFs\":\"\")+\" are trailing their benchmark XIRR \u2014 review the laggards for replacement with stronger category alternatives.\";",
    ].join('\n') },
]);
