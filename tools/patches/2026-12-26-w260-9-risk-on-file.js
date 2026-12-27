/* ============================================================================
   2026-12-26 - W-260 (CR-0036 round 2): risk records that cannot be the
   fund's are read as not on file.

   Against its category's median, a record with a standard deviation of more
   than 2.9 times it and an alpha more than 40 points below it is in no peer
   average or median, and the fund's own ratios show no figure; a 3Y rolling
   return more than 18 points below its category's median is not on file. The
   new dashboard: app/src/engine/risk-on-file.ts, the same rule.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-9-risk-on-file.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0036: risk records that are not on file", [
  { label: "engine block: /* CR-0036: a risk record that cannot be the fund's is read as not on file: agai",
    from: [
      "    return o?o.name:g.bench[0];",
      "  }",
    ].join('\n'),
    to: [
      "    return o?o.name:g.bench[0];",
      "  }",
      "  /* CR-0036: a risk record that cannot be the fund's is read as not on file: against its category's median, a standard deviation of",
      "     more than 2.9 times it with an alpha more than 40 points below it (a unit split the NAV series does not adjust for); a rolling",
      "     return alone, when it is more than 18 points below. The new dashboard's app/src/engine/risk-on-file.ts is the same rule and",
      "     says how each cut was found. The table is read, never changed. */",
      "  var RISK_RULE={sdTimes:2.9,alphaBelow:40,r3yBelow:0.18}, _riskIn=null, _riskOut=null;",
      "  function riskOnFile(table){",
      "    if(!table||table===_riskOut) return table||{};",
      "    if(table===_riskIn) return _riskOut;",
      "    var nm=function(x){ return x==null||x===''||isNaN(Number(x))?null:Number(x); }, cat=function(r){ return (r.cat||'').trim()||'Other'; };",
      "    var med=function(xs){ if(!xs.length) return null; xs.sort(function(a,b){ return a-b; }); var h=xs.length>>1; return xs.length%2?xs[h]:(xs[h-1]+xs[h])/2; };",
      "    var by={}, out={}, FS=['sd','alpha','r3y'];",
      "    Object.keys(table).forEach(function(k){ var r=table[k], b=by[cat(r)]||(by[cat(r)]={sd:[],alpha:[],r3y:[]}); FS.forEach(function(f){ var v=nm(r[f]); if(v!=null) b[f].push(v); }); });",
      "    Object.keys(by).forEach(function(c){ FS.forEach(function(f){ by[c][f]=med(by[c][f]); }); });",
      "    Object.keys(table).forEach(function(k){",
      "      var r=table[k], m=by[cat(r)], sd=nm(r.sd), al=nm(r.alpha), roll=nm(r.r3y);",
      "      if(sd!=null&&al!=null&&m.sd!=null&&m.alpha!=null&&sd>RISK_RULE.sdTimes*m.sd&&al<m.alpha-RISK_RULE.alphaBelow) return;",
      "      if(roll!=null&&m.r3y!=null&&roll<m.r3y-RISK_RULE.r3yBelow){ var c={}; Object.keys(r).forEach(function(f){ c[f]=r[f]; }); c.r3y=null; r=c; }",
      "      out[k]=r;",
      "    });",
      "    _riskIn=table; _riskOut=out;",
      "    return out;",
      "  }",
    ].join('\n') },
  { label: "engine block: var MR = riskOnFile(REF.MF_RISK), MP = REF.MF_PERF || {};",
    from: [
      "    var MR = REF.MF_RISK || {}, MP = REF.MF_PERF || {};",
    ].join('\n'),
    to: [
      "    var MR = riskOnFile(REF.MF_RISK), MP = REF.MF_PERF || {};",
    ].join('\n') },
  { label: "engine block: mr = riskOnFile(REF.MF_RISK)[key];",
    from: [
      "        mr = (REF.MF_RISK || {})[key];",
    ].join('\n'),
    to: [
      "        mr = riskOnFile(REF.MF_RISK)[key];",
    ].join('\n') },
  { label: "engine block: var o = riskOnFile(REF.MF_RISK)[h.perfKey];",
    from: [
      "    var o = (REF.MF_RISK || {})[h.perfKey];",
    ].join('\n'),
    to: [
      "    var o = riskOnFile(REF.MF_RISK)[h.perfKey];",
    ].join('\n') },
  { label: "engine block: matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveB",
    from: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, bucketDefs:BUCKET_DEFS,",
    ].join('\n'),
    to: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, riskOnFile:riskOnFile, bucketDefs:BUCKET_DEFS,",
    ].join('\n') },
  { label: "exporters: var MFR=ENGINE.riskOnFile(REF.MF_RISK);",
    from: [
      "      var MFR=REF.MF_RISK||{};",
    ].join('\n'),
    to: [
      "      var MFR=ENGINE.riskOnFile(REF.MF_RISK);",
    ].join('\n') },
  { label: "page script: var REF=window.REFDATA, MFR=ENGINE.riskOnFile(REF.MF_RISK), BM=REF.MF_BENCHMARKS",
    from: [
      "    var REF=window.REFDATA, MFR=REF.MF_RISK||{}, BM=REF.MF_BENCHMARKS||{};",
    ].join('\n'),
    to: [
      "    var REF=window.REFDATA, MFR=ENGINE.riskOnFile(REF.MF_RISK), BM=REF.MF_BENCHMARKS||{};",
    ].join('\n') },
]);
