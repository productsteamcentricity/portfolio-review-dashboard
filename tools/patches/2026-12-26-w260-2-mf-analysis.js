/* ============================================================================
   2026-12-26 - W-260 (CR-0036 items 3, 4 and 5): the MF Analysis tab and
   slides.

   - Peer set: a Value fund is compared with the Value funds of the risk
     data, a Contra fund with the Contra funds; a combined "Value / Contra"
     label takes the set the fund's own risk record names.
   - Benchmarks: the Performance table's map is the one map (PERF_GROUPS,
     read through ENGINE.riskBenchmarks): Large & Mid Cap against Nifty
     LargeMidcap 250 TRI, Multi Cap against Nifty 500 Multicap 50:25:25 TRI.
     A ratio the risk data does not hold for a benchmark prints NA.
   - The note under the figures says which way is better for each column; a
     figure that prints the same as the average is not coloured, not counted
     and is said to be the same; the reason a fund has no 3-year rolling
     return is its own.
   The new dashboard applies the same rules (app/src/engine/mf-analysis.ts,
   app/src/views/mfa-vm.ts).

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-2-mf-analysis.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("W-260 (CR-0036 items 3, 4, 5): peer sets, one benchmark map and the colours of the MF Analysis", [
  { label: "engine block: bench:['Nifty LargeMidcap 250 - TRI','Nifty 500 Multicap 50:25:25 - TRI','Nifty ",
    from: [
      "     bench:['Nifty LargeMidcap 250 - TRI','Nifty 500 Multicap 50:25:25 - TRI','Nifty 500 - TRI']},",
    ].join('\n'),
    to: [
      "     bench:['Nifty LargeMidcap 250 - TRI','Nifty 500 Multicap 50:25:25 - TRI','Nifty 500 - TRI'],",
      "     own:[{re:/^large/i,name:'Nifty LargeMidcap 250 - TRI'},{re:/^multi/i,name:'Nifty 500 Multicap 50:25:25 - TRI'},{re:/./,name:'Nifty 500 - TRI'}]},   /* CR-0036: each category's own */",
    ].join('\n') },
  { label: "engine block: /* CR-0036: the one benchmark map: a category's own benchmark is the Performance",
    from: [
      "    return e?{name:e.name||nm, r:e.r||{}}:null;",
      "  }",
    ].join('\n'),
    to: [
      "    return e?{name:e.name||nm, r:e.r||{}}:null;",
      "  }",
      "  /* CR-0036: the one benchmark map: a category's own benchmark is the Performance table's (PERF_GROUPS), on the MF Analysis tab and",
      "     slides and in the laggards too. null = the table names none. */",
      "  function groupBench(cat){",
      "    var c=String(cat||'').trim(), g=null;",
      "    PERF_GROUPS.forEach(function(x){ if(!g&&x.re.test(c)) g=x; });",
      "    if(!g) return null;",
      "    var o=(g.own||[]).filter(function(x){ return x.re.test(c); })[0];",
      "    return o?o.name:g.bench[0];",
      "  }",
      "  /* the benchmark rows of an MF Analysis category: its own, and the indices the table also lists for reference */",
      "  function riskBenchmarks(cat){",
      "    var b=groupBench(cat), out=b?[b]:[];",
      "    return cat==='Large Cap'?['Nifty 50 - TRI'].concat(out):cat==='Index'?out.concat(['Nifty 100 - TRI','Nifty 500 - TRI']):out;",
      "  }",
    ].join('\n') },
  { label: "engine block: matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveB",
    from: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, bucketDefs:BUCKET_DEFS,",
    ].join('\n'),
    to: [
      "    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench, benchmarkFor:benchmarkFor, riskBenchmarks:riskBenchmarks, bucketDefs:BUCKET_DEFS,",
    ].join('\n') },
  { label: "exporters: var _CAT_ALIAS={'large cap fund':'Large Cap','large cap':'Large Cap','large cap ",
    from: [
      "      var _CAT_ALIAS={'large cap fund':'Large Cap','large cap':'Large Cap','large cap funds':'Large Cap','mid cap fund':'Mid Cap','mid cap':'Mid Cap','mid cap funds':'Mid Cap','small cap fund':'Small Cap','small cap':'Small Cap','small cap funds':'Small Cap','large & mid cap fund':'Large & Mid Cap','large and mid cap fund':'Large & Mid Cap','large & mid cap funds':'Large & Mid Cap','large & mid cap':'Large & Mid Cap','flexi cap fund':'Flexi Cap','flexi cap funds':'Flexi Cap','flexi cap':'Flexi Cap','multi cap fund':'Multi Cap','multi cap funds':'Multi Cap','multi cap':'Multi Cap','focused fund':'Focused','focused funds':'Focused','focused':'Focused','elss':'ELSS','tax saver':'ELSS','value / contra fund':'Contra','value/contra fund':'Contra','contra fund':'Contra','contra':'Contra','value fund':'Contra','value funds':'Contra','value/contra':'Contra','value':'Contra','contra funds':'Contra','dividend yield fund':'Dividend Yield','dividend yield funds':'Dividend Yield','dividend yield':'Dividend Yield','sectoral / thematic':'Thematic/Sectoral','sectoral/thematic':'Thematic/Sectoral','thematic':'Thematic/Sectoral','sectoral':'Thematic/Sectoral','sectoral / thematic funds':'Thematic/Sectoral','index fund / etf':'Index','index fund/etf':'Index','index fund':'Index','etf':'Index','index':'Index','index funds':'Index'};",
    ].join('\n'),
    to: [
      "      var _CAT_ALIAS={'large cap fund':'Large Cap','large cap':'Large Cap','large cap funds':'Large Cap','mid cap fund':'Mid Cap','mid cap':'Mid Cap','mid cap funds':'Mid Cap','small cap fund':'Small Cap','small cap':'Small Cap','small cap funds':'Small Cap','large & mid cap fund':'Large & Mid Cap','large and mid cap fund':'Large & Mid Cap','large & mid cap funds':'Large & Mid Cap','large & mid cap':'Large & Mid Cap','flexi cap fund':'Flexi Cap','flexi cap funds':'Flexi Cap','flexi cap':'Flexi Cap','multi cap fund':'Multi Cap','multi cap funds':'Multi Cap','multi cap':'Multi Cap','focused fund':'Focused','focused funds':'Focused','focused':'Focused','elss':'ELSS','tax saver':'ELSS','contra fund':'Contra','contra':'Contra','contra funds':'Contra','value fund':'Value','value funds':'Value','value':'Value','dividend yield fund':'Dividend Yield','dividend yield funds':'Dividend Yield','dividend yield':'Dividend Yield','sectoral / thematic':'Thematic/Sectoral','sectoral/thematic':'Thematic/Sectoral','thematic':'Thematic/Sectoral','sectoral':'Thematic/Sectoral','sectoral / thematic funds':'Thematic/Sectoral','index fund / etf':'Index','index fund/etf':'Index','index fund':'Index','etf':'Index','index':'Index','index funds':'Index'};",
    ].join('\n') },
  { label: "exporters: return null;",
    from: [
      "        return null;",
      "      }",
      "      var _CAT_BMS={'Large Cap':['Nifty 50 - TRI','Nifty 100 - TRI'],'Large & Mid Cap':['Nifty 500 - TRI'],'Flexi Cap':['Nifty 500 - TRI'],'Multi Cap':['Nifty 500 - TRI'],'Focused':['Nifty 500 - TRI'],'Contra':['Nifty 500 - TRI'],'Value':['Nifty 500 - TRI'],'Dividend Yield':['Nifty 500 - TRI'],'ELSS':['Nifty 500 - TRI'],'Thematic/Sectoral':['Nifty 500 - TRI'],'Mid Cap':['Nifty Midcap 150 - TRI'],'Small Cap':['Nifty Smallcap 250 - TRI'],'Index':['Nifty 50 - TRI','Nifty 100 - TRI','Nifty 500 - TRI']};",
    ].join('\n'),
    to: [
      "        return null;",
      "      }",
    ].join('\n') },
  { label: "exporters: var dispCat=window.MFA_GATE.peerCategory((h.category&&h.category.trim())?h.categ",
    from: [
      "        var dispCat=(h.category&&h.category.trim())?h.category.trim():(rd.cat||'Other');",
    ].join('\n'),
    to: [
      "        var dispCat=window.MFA_GATE.peerCategory((h.category&&h.category.trim())?h.category.trim():(rd.cat||'Other'),rd.cat);",
    ].join('\n') },
  { label: "exporters: var _CORD=['Large Cap Fund','Large Cap','Large & Mid Cap Fund','Large & Mid Cap'",
    from: [
      "      var _CORD=['Large Cap Fund','Large Cap','Large & Mid Cap Fund','Large & Mid Cap','Mid Cap Fund','Mid Cap','Small Cap Fund','Small Cap','Flexi Cap Fund','Flexi Cap','Multi Cap Fund','Multi Cap','Focused Fund','Focused','ELSS','Value / Contra Fund','Value Fund','Contra','Dividend Yield Fund','Dividend Yield','Sectoral / Thematic','Thematic/Sectoral','Index Fund / ETF','Index','Other'];",
    ].join('\n'),
    to: [
      "      var _CORD=['Large Cap Fund','Large Cap','Large & Mid Cap Fund','Large & Mid Cap','Mid Cap Fund','Mid Cap','Small Cap Fund','Small Cap','Flexi Cap Fund','Flexi Cap','Multi Cap Fund','Multi Cap','Focused Fund','Focused','ELSS','Value / Contra Fund','Value Fund','Contra Fund','Contra','Dividend Yield Fund','Dividend Yield','Sectoral / Thematic','Thematic/Sectoral','Index Fund / ETF','Index','Other'];",
    ].join('\n') },
  { label: "exporters: function _colGood(v,u,hiGood,isP){",
    from: [
      "      function _colGood(v,u,hiGood){",
      "        if(!_isN(v)||!_isN(u)) return C.black;",
    ].join('\n'),
    to: [
      "      function _colGood(v,u,hiGood,isP){",
      "        if(!_isN(v)||!_isN(u)||window.MFA_GATE.same(v,u,isP)) return C.black;   /* CR-0036: a figure that prints as the average does is not coloured */",
    ].join('\n') },
  { label: "exporters: var bmKeys=ENGINE.riskBenchmarks(rrCat);",
    from: [
      "        var bmKeys=_CAT_BMS[rrCat]||[];",
    ].join('\n'),
    to: [
      "        var bmKeys=ENGINE.riskBenchmarks(rrCat);",
    ].join('\n') },
  { label: "exporters: var _bmNA=false;",
    from: [
      "             the fund rows; the rest stay blank (see the dashboard table). */",
    ].join('\n'),
    to: [
      "             the fund rows; the rest stay blank (see the dashboard table). */",
      "          var _bmNA=false;",
    ].join('\n') },
  { label: "exporters: /* CR-0036: a ratio the risk data does not hold for this benchmark prints NA, ne",
    from: [
      "            function _bn(v,dp){return _isN(v)?cell(Number(v).toFixed(dp),{align:'center',fill:{color:'F0F0F0'},color:'444444',fontSize:8}):_bd();}",
    ].join('\n'),
    to: [
      "            /* CR-0036: a ratio the risk data does not hold for this benchmark prints NA, never another index's */",
      "            function _na(){_bmNA=true;return cell('NA',{align:'center',fill:{color:'F0F0F0'},color:'888888',fontSize:8});}",
      "            function _bn(v,dp){return _isN(v)?cell(Number(v).toFixed(dp),{align:'center',fill:{color:'F0F0F0'},color:'444444',fontSize:8}):_na();}",
    ].join('\n') },
  { label: "exporters: (_isN(bm.r3y)?cell(_pv(bm.r3y),{align:'center',fill:{color:'F0F0F0'},color:'4444",
    from: [
      "              (_isN(bm.r3y)?cell(_pv(bm.r3y),{align:'center',fill:{color:'F0F0F0'},color:'444444',fontSize:8}):_bd())",
    ].join('\n'),
    to: [
      "              (_isN(bm.r3y)?cell(_pv(bm.r3y),{align:'center',fill:{color:'F0F0F0'},color:'444444',fontSize:8}):_na())",
    ].join('\n') },
  { label: "exporters: var col=_isN(u)?(_colGood(v,u,hiGood,isP)):'333333';",
    from: [
      "              var col=_isN(u)?(_colGood(v,u,hiGood)):'333333';",
    ].join('\n'),
    to: [
      "              var col=_isN(u)?(_colGood(v,u,hiGood,isP)):'333333';",
    ].join('\n') },
  { label: "exporters: /* what the colours mean, metric by metric */",
    from: [
      "          /* green/red legend */",
      "          sc.addText([",
      "            {text:'\u25a0 ',options:{color:C.green,fontSize:8}},{text:'Above universe avg  ',options:{color:'444444',fontSize:8}},",
      "            {text:'\u25a0 ',options:{color:C.red,fontSize:8}},{text:'Below universe avg  ',options:{color:'444444',fontSize:8}},",
      "            {text:'(applies to metric cells only)',options:{color:'999999',fontSize:7.5,italic:true}}",
      "          ],{x:0.18,y:footY-0.02,w:10,h:0.2,fontFace:F,valign:'middle'});",
    ].join('\n'),
    to: [
      "          /* what the colours mean, metric by metric */",
      "          sc.addText(window.MFA_GATE.legend+(_bmNA?' '+window.MFA_GATE.noBmNote:''),{x:0.18,y:footY-0.02,w:12.97,h:0.2,fontFace:F,fontSize:7.5,color:'444444',valign:'middle'});   /* CR-0036 */",
    ].join('\n') },
  { label: "parsers: /* CR-0036: rules the MF Analysis tab and slides share (the new dashboard's app/",
    from: [
      "  try{ window.MFA_GATE={status:mfaAgeStatus,mask:mfaMask,metrics:MFA_METRICS,minusYears:ddMinusYears,riskMatcher:mfaRiskMatcher,fundWords:mfaFundWords}; }catch(e){}",
    ].join('\n'),
    to: [
      "  /* CR-0036: rules the MF Analysis tab and slides share (the new dashboard's app/src/engine/mf-analysis.ts and views/mfa-vm.ts):",
      "     - two figures that print alike are the same, so neither is better (a rolling return prints in percent);",
      "     - Value and Contra are two peer sets; a combined label takes the set the fund's own risk record names;",
      "     - what the colours mean; what a benchmark the risk data lacks prints; why a fund has no 3-year rolling return. */",
      "  function mfaSame(v,u,pct){ var k=pct?100:1; return (Number(v)*k).toFixed(2)===(Number(u)*k).toFixed(2); }",
      "  function mfaPeerCategory(label,recordCat){",
      "    if(!/^\\s*value\\s*(?:\\/|&|and|or)?\\s*contra(?:\\s+funds?)?\\s*$/i.test(String(label||''))) return label;",
      "    return recordCat==='Value'?'Value Fund':recordCat==='Contra'?'Contra Fund':label;",
      "  }",
      "  var MFA_LEGEND='Green: better than the universe average. Red: worse. For Beta, SD and Down Capture lower is better; for the other coloured columns higher is better. A figure that prints the same as the average is not coloured.';",
      "  var MFA_NO_BM_NOTE='NA: the risk data holds no such figure for this benchmark.';",
      "  function mfaNoRolling(status,d5){",
      "    if(status==='young') return d5?': it was launched after '+d5:': it was launched less than 5 years ago';",
      "    return status==='ok'?': the risk data does not carry one, although the fund is more than 5 years old':': its launch date could not be resolved';",
      "  }",
      "  try{ window.MFA_GATE={same:mfaSame,peerCategory:mfaPeerCategory,legend:MFA_LEGEND,noBmNote:MFA_NO_BM_NOTE,noRolling:mfaNoRolling,status:mfaAgeStatus,mask:mfaMask,metrics:MFA_METRICS,minusYears:ddMinusYears,riskMatcher:mfaRiskMatcher,fundWords:mfaFundWords}; }catch(e){}",
    ].join('\n') },
  { label: "page script: 'contra fund':'Contra','contra':'Contra','contra funds':'Contra',",
    from: [
      "      'value / contra fund':'Contra','value/contra fund':'Contra','contra fund':'Contra',",
      "      'contra':'Contra','value fund':'Contra','value funds':'Contra',",
      "      'value/contra':'Contra','value':'Contra','contra funds':'Contra',",
    ].join('\n'),
    to: [
      "      'contra fund':'Contra','contra':'Contra','contra funds':'Contra',",
      "      'value fund':'Value','value funds':'Value','value':'Value',",
    ].join('\n') },
  { label: "page script: /* CR-0036: the one map, ENGINE.riskBenchmarks (the Performance table's) */",
    from: [
      "    var CAT_BMS={",
      "      'Large Cap':['Nifty 50 - TRI','Nifty 100 - TRI'],",
      "      'Large & Mid Cap':['Nifty 500 - TRI'],",
      "      'Flexi Cap':['Nifty 500 - TRI'],",
      "      'Multi Cap':['Nifty 500 - TRI'],",
      "      'Focused':['Nifty 500 - TRI'],",
      "      'Contra':['Nifty 500 - TRI'],",
      "      'Value':['Nifty 500 - TRI'],",
      "      'Dividend Yield':['Nifty 500 - TRI'],",
      "      'ELSS':['Nifty 500 - TRI'],",
      "      'Thematic/Sectoral':['Nifty 500 - TRI'],",
      "      'Mid Cap':['Nifty Midcap 150 - TRI'],",
      "      'Small Cap':['Nifty Smallcap 250 - TRI'],",
      "      'Index':['Nifty 50 - TRI','Nifty 100 - TRI','Nifty 500 - TRI'],",
      "    };",
    ].join('\n'),
    to: [
      "    /* CR-0036: the one map, ENGINE.riskBenchmarks (the Performance table's) */",
    ].join('\n') },
  { label: "page script: var _mfaYoung=0,_mfaUnres=0,_mfaNoRoll=0;",
    from: [
      "    var _mfaYoung=0,_mfaUnres=0;",
    ].join('\n'),
    to: [
      "    var _mfaYoung=0,_mfaUnres=0,_mfaNoRoll=0;",
    ].join('\n') },
  { label: "page script: var dispCat=window.MFA_GATE.peerCategory((h.category&&h.category.trim())?h.categ",
    from: [
      "      var rd=riskOf(h)||{};",
      "      var dispCat=(h.category&&h.category.trim())?h.category.trim():(rd.cat||'Other');",
    ].join('\n'),
    to: [
      "      var rd=riskOf(h)||{};",
      "      var dispCat=window.MFA_GATE.peerCategory((h.category&&h.category.trim())?h.category.trim():(rd.cat||'Other'),rd.cat);",
    ].join('\n') },
  { label: "page script: 'Value / Contra Fund','Value Fund','Contra Fund','Contra','Dividend Yield Fund',",
    from: [
      "      'Value / Contra Fund','Value Fund','Contra','Dividend Yield Fund','Dividend Yield',",
    ].join('\n'),
    to: [
      "      'Value / Contra Fund','Value Fund','Contra Fund','Contra','Dividend Yield Fund','Dividend Yield',",
    ].join('\n') },
  { label: "page script: /* CR-0036: a figure that prints the same as its average is neither better nor w",
    from: [
      "      var paras=[];",
    ].join('\n'),
    to: [
      "      var paras=[];",
      "      /* CR-0036: a figure that prints the same as its average is neither better nor worse */",
      "      var _same=window.MFA_GATE.same;",
      "      function _lvl(lead,v,u,p){ return lead+'<b>'+(p?pct(v):fv(v))+'</b>, the same as the '+rrCat+' universe average.'; }",
    ].join('\n') },
  { label: "page script: if(isN(rd.sd)&&isN(uni.sd)&&_same(rd.sd,uni.sd)) riskLines.push(_lvl('<b>'+nm+'<",
    from: [
      "      if(isN(rd.sd)&&isN(uni.sd)){",
    ].join('\n'),
    to: [
      "      if(isN(rd.sd)&&isN(uni.sd)&&_same(rd.sd,uni.sd)) riskLines.push(_lvl('<b>'+nm+'</b> has an annualised standard deviation of ',rd.sd,uni.sd));",
      "      else if(isN(rd.sd)&&isN(uni.sd)){",
    ].join('\n') },
  { label: "page script: if(isN(rd.beta)&&isN(uni.beta)&&_same(rd.beta,uni.beta)) riskLines.push(_lvl('Th",
    from: [
      "      if(isN(rd.beta)&&isN(uni.beta)){",
    ].join('\n'),
    to: [
      "      if(isN(rd.beta)&&isN(uni.beta)&&_same(rd.beta,uni.beta)) riskLines.push(_lvl('The beta of the fund is ',rd.beta,uni.beta));",
      "      else if(isN(rd.beta)&&isN(uni.beta)){",
    ].join('\n') },
  { label: "page script: if(isN(rd.dc)&&isN(uni.dc)&&_same(rd.dc,uni.dc)) riskLines.push(_lvl('The down c",
    from: [
      "      if(isN(rd.dc)&&isN(uni.dc)){",
    ].join('\n'),
    to: [
      "      if(isN(rd.dc)&&isN(uni.dc)&&_same(rd.dc,uni.dc)) riskLines.push(_lvl('The down capture ratio is ',rd.dc,uni.dc));",
      "      else if(isN(rd.dc)&&isN(uni.dc)){",
    ].join('\n') },
  { label: "page script: if(isN(rd.sharpe)&&isN(uni.sharpe)&&_same(rd.sharpe,uni.sharpe)) raLines.push(_l",
    from: [
      "      if(isN(rd.sharpe)&&isN(uni.sharpe)){",
    ].join('\n'),
    to: [
      "      if(isN(rd.sharpe)&&isN(uni.sharpe)&&_same(rd.sharpe,uni.sharpe)) raLines.push(_lvl('The Sharpe ratio is ',rd.sharpe,uni.sharpe));",
      "      else if(isN(rd.sharpe)&&isN(uni.sharpe)){",
    ].join('\n') },
  { label: "page script: if(isN(rd.sortino)&&isN(uni.sortino)&&_same(rd.sortino,uni.sortino)) raLines.pus",
    from: [
      "      if(isN(rd.sortino)&&isN(uni.sortino)){",
    ].join('\n'),
    to: [
      "      if(isN(rd.sortino)&&isN(uni.sortino)&&_same(rd.sortino,uni.sortino)) raLines.push(_lvl('Its Sortino ratio is ',rd.sortino,uni.sortino));",
      "      else if(isN(rd.sortino)&&isN(uni.sortino)){",
    ].join('\n') },
  { label: "page script: if(isN(rd.ir)&&isN(uni.ir)&&_same(rd.ir,uni.ir)) raLines.push(_lvl('The informat",
    from: [
      "      if(isN(rd.ir)&&isN(uni.ir)){",
    ].join('\n'),
    to: [
      "      if(isN(rd.ir)&&isN(uni.ir)&&_same(rd.ir,uni.ir)) raLines.push(_lvl('The information ratio is ',rd.ir,uni.ir));",
      "      else if(isN(rd.ir)&&isN(uni.ir)){",
    ].join('\n') },
  { label: "page script: if(isN(uni.r3y)&&_same(rd.r3y,uni.r3y,true)) rollLines.push(_lvl('The fund\\'s 3-",
    from: [
      "        if(isN(uni.r3y)){",
    ].join('\n'),
    to: [
      "        if(isN(uni.r3y)&&_same(rd.r3y,uni.r3y,true)) rollLines.push(_lvl('The fund\\'s 3-year average rolling return is ',rd.r3y,uni.r3y,true));",
      "        else if(isN(uni.r3y)){",
    ].join('\n') },
  { label: "page script: if(_same(rd.r3y,bm.r3y,true)){ rollLines.push('Against the <b>'+bmKey+'</b> benc",
    from: [
      "          if(!isN(bm.r3y)) return;",
    ].join('\n'),
    to: [
      "          if(!isN(bm.r3y)) return;",
      "          if(_same(rd.r3y,bm.r3y,true)){ rollLines.push('Against the <b>'+bmKey+'</b> benchmark ('+pct(bm.r3y)+'), the fund\\'s rolling return is the same.'); return; }",
    ].join('\n') },
  { label: "page script: rollLines.push('3-year rolling return data is not available for this fund'+windo",
    from: [
      "        rollLines.push('3-year rolling return data is not available for this fund'+(_d5?(', likely because it was launched after '+_d5):'')+'.');",
    ].join('\n'),
    to: [
      "        rollLines.push('3-year rolling return data is not available for this fund'+window.MFA_GATE.noRolling(h._mfaAge,_d5)+'.');",
    ].join('\n') },
  { label: "page script: [rd.r3y, uni.r3y, true, true],",
    from: [
      "        [rd.r3y,    uni.r3y,   true],",
    ].join('\n'),
    to: [
      "        [rd.r3y,    uni.r3y,   true, true],",
    ].join('\n') },
  { label: "page script: if(isN(sc[0])&&isN(sc[1])&&!_same(sc[0],sc[1],sc[3])){",
    from: [
      "        if(isN(sc[0])&&isN(sc[1])){",
    ].join('\n'),
    to: [
      "        if(isN(sc[0])&&isN(sc[1])&&!_same(sc[0],sc[1],sc[3])){",
    ].join('\n') },
  { label: "page script: +'within the '+rrCat+' category ('+greenCount+' metrics better than the universe",
    from: [
      "        +'within the '+rrCat+' category ('+greenCount+' metrics above universe avg, '+redCount+' below). '",
    ].join('\n'),
    to: [
      "        +'within the '+rrCat+' category ('+greenCount+' metrics better than the universe average, '+redCount+' worse). '",
    ].join('\n') },
  { label: "page script: equityMFs.forEach(function(h){ if(h._mfaAge==='ok'&&isN(h._rd.sharpe)&&!isN(h._r",
    from: [
      "    if(_mfaYoung||_mfaUnres){",
    ].join('\n'),
    to: [
      "    equityMFs.forEach(function(h){ if(h._mfaAge==='ok'&&isN(h._rd.sharpe)&&!isN(h._rd.r3y)) _mfaNoRoll++; });   /* CR-0036 */",
      "    var _bmNA=cats.some(function(c){ return ENGINE.riskBenchmarks(catMap[c][0]._rrCat).some(function(k){ var b=BM[k]||{}; return !(isN(b.sd)&&isN(b.sortino)&&isN(b.sharpe)&&isN(b.r3y)); }); });",
      "    html_out+='<div style=\"font-family:Cambria;font-size:11px;color:#444;margin:2px 0 6px;\">'+window.MFA_GATE.legend+(_bmNA?' '+window.MFA_GATE.noBmNote:'')+'</div>';",
      "    if(_mfaYoung||_mfaUnres||_mfaNoRoll){",
    ].join('\n') },
  { label: "page script: if(_mfaNoRoll) _fn.push('<b>'+_mfaNoRoll+'</b> fund'+(_mfaNoRoll===1?'':'s')+' m",
    from: [
      "      if(_mfaUnres) _fn.push('<b>'+_mfaUnres+'</b> fund'+(_mfaUnres===1?'':'s')+' whose age could not be resolved \u2014 shown blank rather than assumed eligible');",
    ].join('\n'),
    to: [
      "      if(_mfaUnres) _fn.push('<b>'+_mfaUnres+'</b> fund'+(_mfaUnres===1?'':'s')+' whose age could not be resolved \u2014 shown blank rather than assumed eligible');",
      "      if(_mfaNoRoll) _fn.push('<b>'+_mfaNoRoll+'</b> fund'+(_mfaNoRoll===1?'':'s')+' more than 5 years old without a 3-year rolling return in the risk data');",
    ].join('\n') },
  { label: "page script: var bmKeys=ENGINE.riskBenchmarks(rrCat);",
    from: [
      "      var bmKeys=CAT_BMS[rrCat]||[];",
    ].join('\n'),
    to: [
      "      var bmKeys=ENGINE.riskBenchmarks(rrCat);",
    ].join('\n') },
  { label: "page script: /* CR-0036: a ratio the risk data does not hold for this benchmark prints NA, ne",
    from: [
      "        function _bv(v,dp){ return isN(v)?'<td class=\"n\">'+Number(v).toFixed(dp)+'</td>':_d; }",
    ].join('\n'),
    to: [
      "        /* CR-0036: a ratio the risk data does not hold for this benchmark prints NA, never another index's */",
      "        var _na='<td class=\"n\" style=\"color:#888;\" title=\"'+window.MFA_GATE.noBmNote+'\">NA</td>';",
      "        function _bv(v,dp){ return isN(v)?'<td class=\"n\">'+Number(v).toFixed(dp)+'</td>':_na; }",
    ].join('\n') },
  { label: "page script: +(isN(bm.r3y)?'<td class=\"n\">'+pv(bm.r3y)+'</td>':_na)",
    from: [
      "          +(isN(bm.r3y)?'<td class=\"n\">'+pv(bm.r3y)+'</td>':_d)",
    ].join('\n'),
    to: [
      "          +(isN(bm.r3y)?'<td class=\"n\">'+pv(bm.r3y)+'</td>':_na)",
    ].join('\n') },
  { label: "page script: if(!isN(u)||window.MFA_GATE.same(v,u,pct_)) return fmtd; /* CR-0036: printed ali",
    from: [
      "          if(!isN(u)) return fmtd;",
    ].join('\n'),
    to: [
      "          if(!isN(u)||window.MFA_GATE.same(v,u,pct_)) return fmtd;   /* CR-0036: printed alike, not coloured */",
    ].join('\n') },
  { label: "page script: var _dc=window.MFA_GATE.peerCategory((hh.category&&hh.category.trim())?hh.catego",
    from: [
      "        var _dc=(hh.category&&hh.category.trim())?hh.category.trim():(_r.cat||'Other');",
    ].join('\n'),
    to: [
      "        var _dc=window.MFA_GATE.peerCategory((hh.category&&hh.category.trim())?hh.category.trim():(_r.cat||'Other'),_r.cat);",
    ].join('\n') },
]);
