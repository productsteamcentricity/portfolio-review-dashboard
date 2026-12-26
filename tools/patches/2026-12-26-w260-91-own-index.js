/* ============================================================================
   2026-12-26 - W-260 (CR-0036 round 2, item 4): an index fund or ETF is read
   against its own index.

   Wherever a return is set against a benchmark (the SWOT lines, the
   rebalancing rationale, the MF Analysis sentences, the laggards, the CIO
   pages) an index fund or ETF is read against the total return series of its
   own index; where that is not on file there is no figure and no sentence.
   The one benchmark map also names "Value / Contra Fund" (Nifty 500).
   The new dashboard: app/src/engine/returns/own-index.ts and
   config/performance.json, the same rule.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-91-own-index.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0036: an index fund against its own index", [
  { label: "engine block: {label:'Value', re:/^value(\\s*fund)?s?$/i, bench:['Nifty 500 - TRI']},",
    from: [
      "    {label:'Value',                     re:/^value(\\s*fund)?s?$/i,                                         bench:['Nifty 500 - TRI']}",
    ].join('\n'),
    to: [
      "    {label:'Value',                     re:/^value(\\s*fund)?s?$/i,                                         bench:['Nifty 500 - TRI']},",
      "    {label:'Value / Contra',            re:/^value\\s*(\\/|&|and|or)?\\s*contra(\\s*fund)?s?$/i,               bench:['Nifty 500 - TRI']}   /* CR-0036: a base file's combined label */",
    ].join('\n') },
  { label: "engine block: /* CR-0036: an index fund or ETF is read against its OWN index wherever a return",
    from: [
      "    return o?o.name:g.bench[0];",
      "  }",
    ].join('\n'),
    to: [
      "    return o?o.name:g.bench[0];",
      "  }",
      "  /* CR-0036: an index fund or ETF is read against its OWN index wherever a return is set against a benchmark (the SWOT lines, the",
      "     rebalancing rationale, the MF Analysis sentences, the CIO pages, the laggards): the index of the returns table whose name the",
      "     scheme's name holds, word for word, the longest winning; a scheme whose name goes on with a factor word that index lacks",
      "     follows one the table does not hold. Only a total return series counts; where it is not on file there is no figure and no",
      "     sentence. The new dashboard: app/src/engine/returns/own-index.ts, the same rule. */",
      "  function ixWords(x){ return String(x||'').toLowerCase().replace(/&/g,' and ').replace(/([a-z])(\\d)/g,'$1 $2').replace(/(\\d)([a-z])/g,'$1 $2').split(/[^a-z0-9]+/).filter(Boolean); }",
      "  function ixRun(hay,run){ for(var i=0;run.length&&i+run.length<=hay.length;i++){ var j=0; while(j<run.length&&hay[i+j]===run[j]) j++; if(j===run.length) return i; } return -1; }",
      "  var _ixIn=null, _ixList=null, _ixFactor=null;",
      "  function isIndexFund(cat,name){",
      "    var w=function(x){ return ' '+String(x||'').toLowerCase().replace(/([a-z])(\\d)/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').trim()+' '; }, c=w(cat), n=w(name);",
      "    var fof=/ (fofs?|fund of funds?) /, ix=/ (index|etfs?|exchange traded) /;",
      "    return !fof.test(c)&&!fof.test(n)&&(ix.test(c)||ix.test(n)||/\\bbees\\b/i.test(String(name||'')));",
      "  }",
      "  function ownIndexOf(name,REF){",
      "    var BR=(REF&&REF.BENCH_RET)||{};",
      "    if(BR!==_ixIn){",
      "      _ixIn=BR; _ixFactor={};",
      "      _ixList=Object.keys(BR).filter(function(k){ return BR[k]&&typeof BR[k].name==='string'; }).sort().map(function(k){",
      "        return {key:k,name:BR[k].name,tri:/\\btri\\b|total return/i.test(BR[k].name),w:ixWords(BR[k].name).filter(function(x){ return x!=='tri'&&x!=='index'; })}; });",
      "      _ixList.forEach(function(a){ _ixList.forEach(function(b){ if(!b.w.length||b.w.length>=a.w.length) return; var at=ixRun(a.w,b.w); if(at<0) return;",
      "        a.w.slice(0,at).concat(a.w.slice(at+b.w.length)).forEach(function(x){ if(!/^\\d+$/.test(x)) _ixFactor[x]=1; }); }); });",
      "    }",
      "    var hay=ixWords(name), hits=_ixList.filter(function(x){ return ixRun(hay,x.w)>=0; });",
      "    if(!hits.length) return null;",
      "    var L=Math.max.apply(null,hits.map(function(x){ return x.w.length; })), top=hits.filter(function(x){ return x.w.length===L; }), run=top[0].w;",
      "    if(top.some(function(x){ return x.w.join(' ')!==run.join(' '); })) return null;",
      "    if(hay.slice(ixRun(hay,run)+L).some(function(x){ return _ixFactor[x]===1&&run.indexOf(x)<0; })) return null;",
      "    var t=top.filter(function(x){ return x.tri; })[0];",
      "    return t?{type:'bench',label:t.name,r:BR[t.key].r||{}}:null;",
      "  }",
      "  /* marks a Performance row of an index fund or ETF and gives it its own index's row (null: not on file) */",
      "  function markIndexFund(row,h,bucket,REF){",
      "    if(!/^(Equity|Hybrid|Debt) MF$/.test(bucket)||!isIndexFund(h.category,h.name)) return row;",
      "    row.indexFund=true; row.ownBench=bucket==='Equity MF'?ownIndexOf(h.name,REF):null;",
      "    return row;",
      "  }",
      "  /* the benchmarks a fund's MF Analysis sentences are set against: its category's, or for an index fund its own index where the",
      "     risk data holds it */",
      "  function fundRiskBenchmarks(h,cat,REF){",
      "    if(!isIndexFund(h.category,h.name)) return riskBenchmarks(cat);",
      "    var o=ownIndexOf(h.name,REF);",
      "    return Object.keys((REF&&REF.MF_BENCHMARKS)||{}).filter(function(k){ return o&&ixWords(k).join(' ')===ixWords(o.label).join(' '); });",
      "  }",
    ].join('\n') },
  { label: "engine block: brows.push(markIndexFund({type:\"fund\",name:h.name,unmatched:true,inception:\"\u2014\",a",
    from: [
      "            brows.push({type:\"fund\",name:h.name,unmatched:true,inception:\"\u2014\",aum:null,r:{},mcap:{}}); return;",
    ].join('\n'),
    to: [
      "            brows.push(markIndexFund({type:\"fund\",name:h.name,unmatched:true,inception:\"\u2014\",aum:null,r:{},mcap:{}},h,bd.key,REF)); return;",
    ].join('\n') },
  { label: "engine block: brows.push(markIndexFund({type:\"fund\",name:(h.perfSrc===\"PMS\"?h.perfKey:h.name)+",
    from: [
      "          brows.push({type:\"fund\",name:(h.perfSrc===\"PMS\"?h.perfKey:h.name)+perfNote(h.perfSrc,src,REF),otherDate:perfOtherDate(h.perfSrc,src,REF),key:h.perfKey,inception:src.inception,aum:src.aum,",
      "            r:src.r||{}, mcap:src.mcap||{}, debt:src.debt||{}});",
    ].join('\n'),
    to: [
      "          brows.push(markIndexFund({type:\"fund\",name:(h.perfSrc===\"PMS\"?h.perfKey:h.name)+perfNote(h.perfSrc,src,REF),otherDate:perfOtherDate(h.perfSrc,src,REF),key:h.perfKey,inception:src.inception,aum:src.aum,",
      "            r:src.r||{}, mcap:src.mcap||{}, debt:src.debt||{}},h,bd.key,REF));",
    ].join('\n') },
  { label: "engine block: brows.push(markIndexFund({type:\"fund\",name:h.name,key:h.perfKeyDirect,inception:",
    from: [
      "            brows.push({type:\"fund\",name:h.name,key:h.perfKeyDirect,inception:src.inception,aum:src.aum,r:src.r||{},mcap:src.mcap||{},debt:src.debt||{}});",
    ].join('\n'),
    to: [
      "            brows.push(markIndexFund({type:\"fund\",name:h.name,key:h.perfKeyDirect,inception:src.inception,aum:src.aum,r:src.r||{},mcap:src.mcap||{},debt:src.debt||{}},h,bd.key,REF));",
    ].join('\n') },
  { label: "engine block: var BR=(perfOwnDate(bk,REF)&&REF.PA_BENCH)||REF.BENCH_RET||{}, b=bn?BR[normBench",
    from: [
      "      if(!bn) return null;",
      "      var BR=(perfOwnDate(bk,REF)&&REF.PA_BENCH)||REF.BENCH_RET||{}, b=BR[normBench(bn)], ts=[\"3Y\",\"1Y\"];",
    ].join('\n'),
    to: [
      "      var BR=(perfOwnDate(bk,REF)&&REF.PA_BENCH)||REF.BENCH_RET||{}, b=bn?BR[normBench(bn)]:null, ts=[\"3Y\",\"1Y\"];",
      "      if(/^(Equity|Hybrid|Debt) MF$/.test(bk)&&isIndexFund(h.category,h.name)) b=bk===\"Equity MF\"?ownIndexOf(h.name,REF):null;",
    ].join('\n') },
  { label: "engine block: if (r.type===\"fund\"){",
    from: [
      "          if (r.type===\"fund\"){ if(!r.otherDate) buf.push(r); return; }   /* CR-0018 */",
    ].join('\n'),
    to: [
      "          if (r.type===\"fund\"){",
      "            if(r.otherDate) return;   /* CR-0018 */",
      "            if(!r.indexFund){ buf.push(r); return; }",
      "            /* CR-0036: an index fund against its own index, or no reading */",
      "            var iv=((r.ownBench||{}).r||{})[tenor], xv=(r.r||{})[tenor];",
      "            if(iv!=null&&!isNaN(iv)&&xv!=null&&!isNaN(xv)&&xv<iv) perfLaggards.push({name:r.name, fund:xv, bench:iv, dev:xv-iv, benchName:r.ownBench.label});",
      "            return;",
      "          }",
    ].join('\n') },
  { label: "engine block: matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveB",
    from: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, riskOnFile:riskOnFile, bucketDefs:BUCKET_DEFS,",
    ].join('\n'),
    to: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, riskOnFile:riskOnFile, fundRiskBenchmarks:fundRiskBenchmarks, ownIndexOf:ownIndexOf, isIndexFund:isIndexFund, bucketDefs:BUCKET_DEFS,",
    ].join('\n') },
  { label: "page script: html:buildRationale(h,uni,ENGINE.fundRiskBenchmarks(h,rrCat,REF))",
    from: [
      "          html:buildRationale(h,uni,bmKeys)",
    ].join('\n'),
    to: [
      "          html:buildRationale(h,uni,ENGINE.fundRiskBenchmarks(h,rrCat,REF))",
    ].join('\n') },
  { label: "page script: pend.forEach(function(fr){ if(fr.key && !idx[fr.key]) idx[fr.key]={row:fr,bench:",
    from: [
      "          pend.forEach(function(fr){ if(fr.key && !idx[fr.key]) idx[fr.key]={row:fr,bench:bench||null,cols:bk.cols||[],bucket:bk.key}; });",
    ].join('\n'),
    to: [
      "          pend.forEach(function(fr){ if(fr.key && !idx[fr.key]) idx[fr.key]={row:fr,bench:fr.indexFund?fr.ownBench:(bench||null),cols:bk.cols||[],bucket:bk.key}; });",
    ].join('\n') },
]);
