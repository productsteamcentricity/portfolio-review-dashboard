/* ============================================================================
   2026-12-26 - W-260 (CR-0036 round 2, item 4): each mutual fund against its
   own category's benchmark.

   A group of the Performance table can hold several categories and several
   benchmark rows. The SWOT lines on trailing returns and the rebalancing
   rationale set each fund against its own category's line of the one
   benchmark map; a category the map gives no line (multi asset, balanced
   advantage, global) has no reading. The table's rows are as before.
   The new dashboard: app/src/engine/returns/performance.ts, the same rule.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-96-category-bench.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0036: each fund against its own category's benchmark", [
  { label: "engine block: /* gives a Performance row the one benchmark its fund is read against: an index ",
    from: [
      "  /* marks a Performance row of an index fund or ETF and gives it its own index's row (null: not on file) */",
    ].join('\n'),
    to: [
      "  /* gives a Performance row the one benchmark its fund is read against: an index fund or ETF its own index, any other fund its own",
      "     category's line of the benchmark map (null: none, or not on file), never another category's row of the same group */",
    ].join('\n') },
  { label: "engine block: if(!/^(Equity|Hybrid|Debt) MF$/.test(bucket)) return row;",
    from: [
      "    if(!/^(Equity|Hybrid|Debt) MF$/.test(bucket)||!isIndexFund(h.category,h.name)) return row;",
      "    row.indexFund=true; row.ownBench=bucket==='Equity MF'?ownIndexOf(h.name,REF):null;",
    ].join('\n'),
    to: [
      "    if(!/^(Equity|Hybrid|Debt) MF$/.test(bucket)) return row;",
      "    row.byMap=true;",
      "    if(isIndexFund(h.category,h.name)){ row.indexFund=true; row.ownBench=bucket==='Equity MF'?ownIndexOf(h.name,REF):null; return row; }",
      "    var bn=ownBench(perfCat(h,REF),bucket,h.name), b=bn?((REF&&REF.BENCH_RET)||{})[normBench(bn)]:null;",
      "    row.ownBench=b?{type:'bench',label:b.name||bn,r:b.r||{}}:null;",
    ].join('\n') },
  { label: "engine block: if(!r.byMap){ buf.push(r); return; }",
    from: [
      "            if(!r.indexFund){ buf.push(r); return; }",
      "            /* CR-0036: an index fund against its own index, or no reading */",
    ].join('\n'),
    to: [
      "            if(!r.byMap){ buf.push(r); return; }",
      "            /* CR-0036: a mutual fund against its own benchmark (its index, or its category's line of the map), or no reading */",
    ].join('\n') },
  { label: "page script: pend.forEach(function(fr){ if(fr.key && !idx[fr.key]) idx[fr.key]={row:fr,bench:",
    from: [
      "          pend.forEach(function(fr){ if(fr.key && !idx[fr.key]) idx[fr.key]={row:fr,bench:fr.indexFund?fr.ownBench:(bench||null),cols:bk.cols||[],bucket:bk.key}; });",
    ].join('\n'),
    to: [
      "          pend.forEach(function(fr){ if(fr.key && !idx[fr.key]) idx[fr.key]={row:fr,bench:fr.byMap?fr.ownBench:(bench||null),cols:bk.cols||[],bucket:bk.key}; });",
    ].join('\n') },
]);
