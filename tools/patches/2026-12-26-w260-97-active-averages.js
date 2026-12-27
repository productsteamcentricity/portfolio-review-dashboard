/* ============================================================================
   2026-12-26 - W-260 (CR-0036 round 2, KI-569): category averages of the
   active funds.

   The owner's ruling of 26 Dec 2026: index funds and ETFs are left out of the
   category averages that judge active funds. One function builds the averages
   of the MF Analysis tab, its slides and the sentences that quote them, the
   AI Analyst's risk medians read the same records, and the label gives the
   number of funds averaged. An index fund or ETF that is held is read against
   its own index and is not coloured against the active funds.
   The new dashboard: app/src/engine/risk-on-file.ts activePeers and
   app/src/engine/returns/own-index.ts isIndexFund, the same rule.

   Also: a holding named as its Direct plan in the Expense Ratio file is priced
   from that row, whose one column is the Direct plan's ratio.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-97-active-averages.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0036: category averages of the active funds", [
  { label: "engine block: /* sheet: the returns table's sheet of the scheme; \"Index\" names an index fund w",
    from: [
      "  function isIndexFund(cat,name){",
    ].join('\n'),
    to: [
      "  /* sheet: the returns table's sheet of the scheme; \"Index\" names an index fund whatever its name says. The one rule of the owner's",
      "     ruling of 26 Dec 2026 (KI-569): index funds and ETFs are left out of the averages of active funds and never judged against them */",
      "  function isIndexFund(cat,name,sheet){",
    ].join('\n') },
  { label: "engine block: return !fof.test(c)&&!fof.test(n)&&(sheet==='Index'||ix.test(c)||ix.test(n)||/\\b",
    from: [
      "    return !fof.test(c)&&!fof.test(n)&&(ix.test(c)||ix.test(n)||/\\bbees\\b/i.test(String(name||'')));",
    ].join('\n'),
    to: [
      "    return !fof.test(c)&&!fof.test(n)&&(sheet==='Index'||ix.test(c)||ix.test(n)||/\\bbees\\b/i.test(String(name||'')));",
    ].join('\n') },
  { label: "engine block: if(isIndexFund(h.category,h.name,sheetOf(h,REF))){ row.indexFund=true; row.ownBe",
    from: [
      "    if(isIndexFund(h.category,h.name)){ row.indexFund=true; row.ownBench=bucket==='Equity MF'?ownIndexOf(h.name,REF):null; return row; }",
    ].join('\n'),
    to: [
      "    if(isIndexFund(h.category,h.name,sheetOf(h,REF))){ row.indexFund=true; row.ownBench=bucket==='Equity MF'?ownIndexOf(h.name,REF):null; return row; }",
    ].join('\n') },
  { label: "engine block: if(!isIndexFund(h.category,h.name,sheetOf(h,REF))) return riskBenchmarks(cat);",
    from: [
      "    if(!isIndexFund(h.category,h.name)) return riskBenchmarks(cat);",
    ].join('\n'),
    to: [
      "    if(!isIndexFund(h.category,h.name,sheetOf(h,REF))) return riskBenchmarks(cat);",
    ].join('\n') },
  { label: "engine block: /* CR-0036 (KI-569): the records every category average and median is made of: o",
    from: [
      "    _riskIn=table; _riskOut=out;",
      "    return out;",
      "  }",
    ].join('\n'),
    to: [
      "    _riskIn=table; _riskOut=out;",
      "    return out;",
      "  }",
      "  /* CR-0036 (KI-569): the records every category average and median is made of: on file, and of an active fund */",
      "  function activePeers(REF){",
      "    var t=riskOnFile(REF.MF_RISK), P=REF.MF_PERF||{}, out={};",
      "    Object.keys(t).forEach(function(k){ if(!isIndexFund(null,k,(P[k]||{}).sheet)) out[k]=t[k]; });",
      "    return out;",
      "  }",
      "  function sheetOf(h,REF){ return (((REF&&REF.MF_PERF)||{})[h.perfKey]||{}).sheet; }",
    ].join('\n') },
  { label: "engine block: if(/^(Equity|Hybrid|Debt) MF$/.test(bk)&&isIndexFund(h.category,h.name,sheetOf(h",
    from: [
      "      if(/^(Equity|Hybrid|Debt) MF$/.test(bk)&&isIndexFund(h.category,h.name)) b=bk===\"Equity MF\"?ownIndexOf(h.name,REF):null;",
    ].join('\n'),
    to: [
      "      if(/^(Equity|Hybrid|Debt) MF$/.test(bk)&&isIndexFund(h.category,h.name,sheetOf(h,REF))) b=bk===\"Equity MF\"?ownIndexOf(h.name,REF):null;",
    ].join('\n') },
  { label: "engine block: var MR = activePeers(REF), MP = REF.MF_PERF || {}; /* CR-0036: active funds only",
    from: [
      "    var MR = riskOnFile(REF.MF_RISK), MP = REF.MF_PERF || {};",
    ].join('\n'),
    to: [
      "    var MR = activePeers(REF), MP = REF.MF_PERF || {};   /* CR-0036: active funds only */",
    ].join('\n') },
  { label: "engine block: var pr = (!isIndexFund(null, key, mp && mp.sheet) && mr.cat && peers && peers.ri",
    from: [
      "      var pr = (mr.cat && peers && peers.risk[mr.cat]) || null;",
    ].join('\n'),
    to: [
      "      var pr = (!isIndexFund(null, key, mp && mp.sheet) && mr.cat && peers && peers.risk[mr.cat]) || null;",
    ].join('\n') },
  { label: "engine block: if (isIndexFund(h.category, h.perfKey, sheetOf(h, REF))) /* CR-0036 (KI-569) */",
    from: [
      "    if (!o) return aiaSig(\"risk\", \"Risk-reward\", \"na\", {}, \"No risk ratios published for this scheme.\");",
    ].join('\n'),
    to: [
      "    if (!o) return aiaSig(\"risk\", \"Risk-reward\", \"na\", {}, \"No risk ratios published for this scheme.\");",
      "    if (isIndexFund(h.category, h.perfKey, sheetOf(h, REF)))   /* CR-0036 (KI-569) */",
      "      return aiaSig(\"risk\", \"Risk-reward\", \"na\", { cat: o.cat }, \"An index fund or ETF is read against its own index, not against the active funds of its category.\");",
    ].join('\n') },
  { label: "engine block: matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveB",
    from: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, riskOnFile:riskOnFile, fundRiskBenchmarks:fundRiskBenchmarks, ownIndexOf:ownIndexOf, isIndexFund:isIndexFund, bucketDefs:BUCKET_DEFS,",
    ].join('\n'),
    to: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, riskOnFile:riskOnFile, activePeers:activePeers, fundRiskBenchmarks:fundRiskBenchmarks, ownIndexOf:ownIndexOf, isIndexFund:isIndexFund, bucketDefs:BUCKET_DEFS,",
    ].join('\n') },
  { label: "exporters: /* CR-0036: the averages of the active funds, as the screen's */",
    from: [
      "      /* universe avg from MFR */",
      "      var _uniG={};",
      "      _mfrKeys.forEach(function(k){var c=(MFR[k].cat||'').trim()||'Other';if(!_uniG[c])_uniG[c]=[];_uniG[c].push(MFR[k]);});",
      "      var _UNI_M=['beta','sd','alpha','sortino','sharpe','dc','r3y'];",
      "      var _uniD={};",
      "      Object.keys(_uniG).forEach(function(c){",
      "        var fds=_uniG[c];_uniD[c]={_count:fds.length};",
      "        /* Number(null) is 0 and passes !isNaN, so a missing figure used to enter",
      "           the mean as a real 0.00%. Guard before Number(), and record how many",
      "           funds actually contributed to each metric \u2014 _count is the category",
      "           size, which is a different and much larger number. */",
      "        _UNI_M.forEach(function(m){var vals=fds.map(function(f){return f[m];}).filter(function(v){return v!=null&&v!==''&&!isNaN(Number(v));}).map(Number);_uniD[c][m]=vals.length?vals.reduce(function(a,b){return a+b;},0)/vals.length:null;_uniD[c][m+'_n']=vals.length;});",
      "      });",
    ].join('\n'),
    to: [
      "      /* CR-0036: the averages of the active funds, as the screen's */",
      "      var _uniD=window.MFA_GATE.universe(REF);",
    ].join('\n') },
  { label: "exporters: var uni=_uniD[rrCat]||{};",
    from: [
      "        var uni=_uniD[rrCat]||{};",
      "        var uCnt=uni._count||0;",
    ].join('\n'),
    to: [
      "        var uni=_uniD[rrCat]||{};",
    ].join('\n') },
  { label: "exporters: sc.addText((rrCat!==dispCat?'RR Category: '+rrCat+' \u00b7 ':'')+'Averaged: '+window.",
    from: [
      "          sc.addText((rrCat!==dispCat?'RR Category: '+rrCat+' \u00b7 ':'')+(uCnt?uCnt+' funds in universe \u00b7 ':'')+'Benchmarks: '+(bmKeys.length?bmKeys.join(', '):'\u2014'),",
    ].join('\n'),
    to: [
      "          sc.addText((rrCat!==dispCat?'RR Category: '+rrCat+' \u00b7 ':'')+'Averaged: '+window.MFA_GATE.averaged(uni,rrCat)+' \u00b7 '+'Benchmarks: '+(bmKeys.length?bmKeys.join(', '):'\u2014'),",
    ].join('\n') },
  { label: "exporters: cell('Universe Avg ('+window.MFA_GATE.averaged(uni,rrCat)+')',{fill:{color:'DBC8",
    from: [
      "            cell('Universe Avg ('+uCnt+' '+rrCat+' funds)',{fill:{color:'DBC8B2'},color:'3a2810',bold:true,fontSize:8}),",
    ].join('\n'),
    to: [
      "            cell('Universe Avg ('+window.MFA_GATE.averaged(uni,rrCat)+')',{fill:{color:'DBC8B2'},color:'3a2810',bold:true,fontSize:8}),",
    ].join('\n') },
  { label: "exporters: var rd=e.rd, h=e.h, peers=window.MFA_GATE.passive(h,REF)?{}:uni; /* CR-0036: an ",
    from: [
      "            var rd=e.rd, h=e.h;",
    ].join('\n'),
    to: [
      "            var rd=e.rd, h=e.h, peers=window.MFA_GATE.passive(h,REF)?{}:uni;   /* CR-0036: an index fund or ETF is judged against no active fund */",
    ].join('\n') },
  { label: "exporters: var v=rd[m],u=peers[m];",
    from: [
      "              var v=rd[m],u=uni[m];",
    ].join('\n'),
    to: [
      "              var v=rd[m],u=peers[m];",
    ].join('\n') },
  { label: "parsers: var MFA_LEGEND='Green: better than the average of the category\\'s active funds. ",
    from: [
      "  var MFA_LEGEND='Green: better than the universe average. Red: worse. For Beta, SD and Down Capture lower is better; for the other coloured columns higher is better. A figure that prints the same as the average is not coloured.';",
    ].join('\n'),
    to: [
      "  var MFA_LEGEND='Green: better than the average of the category\\'s active funds. Red: worse. For Beta, SD and Down Capture lower is better. Not coloured: a figure that prints the same as the average, and an index fund or ETF, which is read against its own index.';",
      "  /* CR-0036 (KI-569): the averages of the active funds, one computation for the tab, the slides and the sentences that quote them;",
      "     _n is the number of funds behind each. A category with no active fund has none. */",
      "  function mfaUniverse(REF){",
      "    var all=ENGINE.riskOnFile(REF.MF_RISK), t=ENGINE.activePeers(REF), g={}, out={};",
      "    var cat=function(r){ return (r.cat||'').trim()||'Other'; };",
      "    Object.keys(all).forEach(function(k){ g[cat(all[k])]=[]; });",
      "    Object.keys(t).forEach(function(k){ g[cat(t[k])].push(t[k]); });",
      "    Object.keys(g).forEach(function(c){",
      "      var u=out[c]={_count:g[c].length};",
      "      MFA_AVG.forEach(function(m){",
      "        /* Number(null) is 0: a missing figure is dropped before Number() */",
      "        var v=g[c].map(function(f){ return f[m[0]]; }).filter(function(x){ return x!=null&&x!==''&&!isNaN(Number(x)); }).map(Number);",
      "        u[m[0]]=v.length?v.reduce(function(a,b){ return a+b; },0)/v.length:null; u[m[0]+'_n']=v.length;",
      "      });",
      "    });",
      "    return out;",
      "  }",
      "  var MFA_AVG=[['beta','Beta'],['sd','SD (Ann.)'],['alpha','Alpha'],['sortino','Sortino'],['sharpe','Sharpe'],['corr','Corr.'],['ir','Info Ratio'],['dc','Down Cap.'],['r3y','3Y Rolling']];",
      "  /* the number of funds averaged, and each metric that fewer report */",
      "  function mfaAveraged(u,cat){",
      "    var hi=Math.max.apply(null,MFA_AVG.map(function(m){ return (u||{})[m[0]+'_n']||0; }));",
      "    if(!hi) return 'no active '+cat+' fund';",
      "    return [hi+' active '+cat+' fund'+(hi===1?'':'s')].concat(MFA_AVG.filter(function(m){ return (u[m[0]+'_n']||0)<hi; }).map(function(m){ return m[1]+': '+(u[m[0]+'_n']||0); })).join('; ');",
      "  }",
      "  function mfaPassive(h,REF){ return ENGINE.isIndexFund(h.category,h.name,(((REF||{}).MF_PERF||{})[h.perfKey]||{}).sheet); }",
      "  var MFA_PASSIVE=' is an index fund or ETF: it is read against its own index, not against the average of the active funds.';",
    ].join('\n') },
  { label: "parsers: try{ window.MFA_GATE={universe:mfaUniverse,averaged:mfaAveraged,passive:mfaPassi",
    from: [
      "  try{ window.MFA_GATE={same:mfaSame,peerCategory:mfaPeerCategory,legend:MFA_LEGEND,noBmNote:MFA_NO_BM_NOTE,noRolling:mfaNoRolling,status:mfaAgeStatus,mask:mfaMask,metrics:MFA_METRICS,minusYears:ddMinusYears,riskMatcher:mfaRiskMatcher,fundWords:mfaFundWords}; }catch(e){}",
    ].join('\n'),
    to: [
      "  try{ window.MFA_GATE={universe:mfaUniverse,averaged:mfaAveraged,passive:mfaPassive,passiveText:MFA_PASSIVE,same:mfaSame,peerCategory:mfaPeerCategory,legend:MFA_LEGEND,noBmNote:MFA_NO_BM_NOTE,noRolling:mfaNoRolling,status:mfaAgeStatus,mask:mfaMask,metrics:MFA_METRICS,minusYears:ddMinusYears,riskMatcher:mfaRiskMatcher,fundWords:mfaFundWords}; }catch(e){}",
    ].join('\n') },
  { label: "page script: /* CR-0036: the averages of the active funds, shared with the slides */",
    from: [
      "    /* \u2500\u2500 live universe avg from MFR \u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500\u2500 */",
      "    var uniGroups={};",
      "    _mfrKeys.forEach(function(k){",
      "      var c=(MFR[k].cat||'').trim()||'Other';",
      "      if(!uniGroups[c])uniGroups[c]=[];",
      "      uniGroups[c].push(MFR[k]);",
      "    });",
      "    var UNI_M=['beta','sd','alpha','sortino','sharpe','corr','ir','dc','r3y'];",
      "    var uniData={};",
      "    Object.keys(uniGroups).forEach(function(c){",
      "      var fds=uniGroups[c];",
      "      uniData[c]={_count:fds.length};",
      "      /* Number(null) is 0 and passes !isNaN, so a missing figure used to enter",
      "         the mean as a real 0.00%. Guard before Number(), and record how many",
      "         funds actually contributed to each metric \u2014 _count is the category",
      "         size, which is a different and much larger number. */",
      "      UNI_M.forEach(function(m){",
      "        var vals=fds.map(function(f){return f[m];})",
      "                    .filter(function(v){return v!=null&&v!==''&&!isNaN(Number(v));})",
      "                    .map(Number);",
      "        uniData[c][m]=vals.length?vals.reduce(function(a,b){return a+b;},0)/vals.length:null;",
      "        uniData[c][m+'_n']=vals.length;",
      "      });",
      "    });",
    ].join('\n'),
    to: [
      "    /* CR-0036: the averages of the active funds, shared with the slides */",
      "    var uniData=window.MFA_GATE.universe(REF);",
    ].join('\n') },
  { label: "page script: if(window.MFA_GATE.passive(h,REF)) paras[paras.length-1]='<p><u><b>Overall Asses",
    from: [
      "        +'This analysis is based on '+_ddP+' risk ratios and 3-year rolling returns computed from NAV data'+(_ddP5?(' ('+_ddP5+' \\u2013 '+_ddP+')'):'')+'.'",
      "        +'</p>');",
      "",
    ].join('\n'),
    to: [
      "        +'This analysis is based on '+_ddP+' risk ratios and 3-year rolling returns computed from NAV data'+(_ddP5?(' ('+_ddP5+' \\u2013 '+_ddP+')'):'')+'.'",
      "        +'</p>');",
      "",
      "      if(window.MFA_GATE.passive(h,REF)) paras[paras.length-1]='<p><u><b>Overall Assessment</b></u><br><b>'+nm+'</b>'+window.MFA_GATE.passiveText+'</p>';   /* CR-0036 (KI-569) */",
      "",
    ].join('\n') },
  { label: "page script: if(!isN(v)||n===0) return '<td class=\"n\" title=\"no active fund in this category ",
    from: [
      "        if(!isN(v)||n===0) return '<td class=\"n\" title=\"no fund in this category reports '+m+'\">\u2014</td>';",
      "        var tip=(n==null?'':n+' of '+uCnt+' funds contributed');",
    ].join('\n'),
    to: [
      "        if(!isN(v)||n===0) return '<td class=\"n\" title=\"no active fund in this category reports '+m+'\">\u2014</td>';",
      "        var tip=(n==null?'':n+' of '+uCnt+' active funds contributed');",
    ].join('\n') },
  { label: "page script: +'<td class=\"tl\">Universe Avg <span style=\"font-weight:normal;font-size:10px;\">(",
    from: [
      "        +'<td class=\"tl\">Universe Avg <span style=\"font-weight:normal;font-size:10px;\">('+uCnt+' '+rrCat+' funds)</span></td>'",
    ].join('\n'),
    to: [
      "        +'<td class=\"tl\">Universe Avg <span style=\"font-weight:normal;font-size:10px;\">('+window.MFA_GATE.averaged(uni,rrCat)+')</span></td>'",
    ].join('\n') },
  { label: "page script: var rd=h._rd||{}, peers=window.MFA_GATE.passive(h,REF)?{}:uni; /* CR-0036: an in",
    from: [
      "        var rd=h._rd||{};",
    ].join('\n'),
    to: [
      "        var rd=h._rd||{}, peers=window.MFA_GATE.passive(h,REF)?{}:uni;   /* CR-0036: an index fund or ETF is judged against no active fund */",
    ].join('\n') },
  { label: "page script: html:buildRationale(h,peers,ENGINE.fundRiskBenchmarks(h,rrCat,REF))",
    from: [
      "          html:buildRationale(h,uni,ENGINE.fundRiskBenchmarks(h,rrCat,REF))",
    ].join('\n'),
    to: [
      "          html:buildRationale(h,peers,ENGINE.fundRiskBenchmarks(h,rrCat,REF))",
    ].join('\n') },
  { label: "page script: var fmtd=pct_?pv(v):fv(v),u=peers[m];",
    from: [
      "          var fmtd=pct_?pv(v):fv(v),u=uni[m];",
    ].join('\n'),
    to: [
      "          var fmtd=pct_?pv(v):fv(v),u=peers[m];",
    ].join('\n') },
  { label: "page script: _mfaBy[hh.name]={rd:_r,dispCat:_dc,rrCat:_rc,uni:window.MFA_GATE.passive(hh,REF)",
    from: [
      "        _mfaBy[hh.name]={rd:_r,dispCat:_dc,rrCat:_rc,uni:getUni(_rc),cmvCr:(hh.cmvCr||0),wt:null};",
    ].join('\n'),
    to: [
      "        _mfaBy[hh.name]={rd:_r,dispCat:_dc,rrCat:_rc,uni:window.MFA_GATE.passive(hh,REF)?{}:getUni(_rc),cmvCr:(hh.cmvCr||0),wt:null};",
    ].join('\n') },
  { label: "page script: var al=_ertPlans()['='+_samePlan(nm)]||{}, dk=key&&ENGINE.heldDirect(key), v=m.r",
    from: [
      "      var al=_ertPlans()['='+_samePlan(nm)]||{}; return {r:m.r!=null?m.r:al.r, d:m.d!=null?m.d:al.d}; };",
    ].join('\n'),
    to: [
      "      var al=_ertPlans()['='+_samePlan(nm)]||{}, dk=key&&ENGINE.heldDirect(key), v=m.r!=null?m.r:(al.r!=null?al.r:null);",
      "      /* a Direct plan's own row gives that plan's ratio (in the file's one column); the Regular ratio is on the matched scheme's row */",
      "      if(ENGINE.heldDirect(nm)) return {r:dk?v:(key?(_ertLookup(key)||{}).r:null), d:v!=null?v:m.d};",
      "      return {r:m.r!=null?m.r:al.r, d:m.d!=null?m.d:al.d}; };",
    ].join('\n') },
]);
