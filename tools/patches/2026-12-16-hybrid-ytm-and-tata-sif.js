/* ============================================================================
   2026-12-16 — CR-0017: hybrid funds in the average YTM and duration; Tata's SIFs found by house name.

   1. The average YTM and the average modified duration (debt analytics) also
      take the mutual fund hybrids, each at its debt share: the same exposure with
      which it feeds the ratings and issuers of that block. A figure the MF Monitor
      does not give stays out. So that the whole block covers the same funds, a
      hybrid scheme the base file tags Debt is read as a hybrid in the look-through
      (as arbitrage is); the asset allocation keeps the base file's tag. A retirement
      or children's fund reads its own hybrid record when the plan words
      agree, whatever its tag: four of them could take another debt or equity fund's data.
   2. The vendor lists Tata Mutual Fund's SIFs under their brand only ("Titanium
      Hybrid Long-Short Fund"). A SIF holding that names the house ("Tata ...")
      and matched nothing is tried once more with the brand in place of the house,
      and is kept only when the strategy words of the two names are the same.
   Pinned by tools/regression/CR-0017-hybrid-ytm-tata-sif.js.

     node tools/patches/2026-12-16-hybrid-ytm-and-tata-sif.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const NOTE_OLD = '. Avg Modified Duration & Avg YTM are CMV-weighted across pure debt mutual funds only ("+(_da0.mfCount||0)+" fund"+((_da0.mfCount||0)===1?"":"s")+"), per the MF Monitor."';
const NOTE_OLD_UI = '. Avg Modified Duration &amp; Avg YTM are CMV-weighted across pure debt mutual funds only (\'+(da.mfCount||0)+\' fund\'+((da.mfCount||0)===1?\'\':\'s\')+\'), per the MF Monitor.</div>\'';

applyPatch('CR-0017 hybrid YTM and Tata SIF names', [
  {
    label: 'matcher: a Tata SIF by its brand',
    from: '    /* PMS names are free-form, so they use the brand-anchored matcher the\n',
    to: '    /* CR-0017: the vendor lists Tata Mutual Fund\'s SIFs under the brand only ("Titanium ..."). Tried only when the\n' +
        '       name as written matched nothing, and kept only when both names state the same strategy. */\n' +
        '    var SIF_STRATEGY={equity:1,hybrid:1,debt:1,active:1,asset:1,allocator:1,sector:1,rotation:1,ex:1,top:1,"100":1};\n' +
        '    function sifStrategy(s){ return normalize(s).filter(function(t){ return SIF_STRATEGY[t]; }).sort().join(" "); }\n' +
        '    function matchSIF(name){\n' +
        '      var k=matchInstrument(name,"",sifKeys,cacheSIF); if (k || !/\\btata\\b/i.test(name)) return k;\n' +
        '      k=matchInstrument(String(name).replace(/\\btitanium\\b/ig," ").replace(/\\btata\\b/i,"Titanium"),"",sifKeys,cacheSIF);\n' +
        '      return (k && sifStrategy(k)===sifStrategy(name)) ? k : null;\n' +
        '    }\n' +
        '    /* CR-0017: the words that tell one plan of a retirement or children\'s fund from another */\n' +
        '    var SOLUTION=/retire|child|bhavishya/i;\n' +
        '    function planWords(s){\n' +
        '      var t=" "+String(s).toLowerCase().replace(/savings plan/g,"savingsplan").replace(/[^a-z0-9]+/g," ")+" ", o={};\n' +
        '      t.replace(/ (\\d0)s /g," $1 ").replace(/ cons /g," conservative ").replace(/ mod /g," moderate ").replace(/ prog /g," progressive ").split(" ").forEach(function(w){\n' +
        '        if (/^(equity|debt|hybrid|pure|aggressive|conservative|moderate|progressive|dynamic|income|wealth|investment|savingsplan|plus|\\d0)$/.test(w)) o[w]=1; });\n' +
        '      return Object.keys(o).sort().join(" ");\n' +
        '    }\n' +
        '    /* PMS names are free-form, so they use the brand-anchored matcher the\n',
  },
  {
    label: 'SIF route uses it',
    from: 'else if (isSIF){ h.perfKey=matchInstrument(h.name,"",sifKeys,cacheSIF); if(h.perfKey)h.perfSrc="SIF"; }',
    to: 'else if (isSIF){ h.perfKey=matchSIF(h.name); if(h.perfKey)h.perfSrc="SIF"; }',
  },
  {
    label: 'routing: hybrids tagged Debt, and retirement and children\'s funds, are read from the hybrid data',
    from: '      if (h.commodity){\n        // commodity funds are EXCLUDED',
    to: '      /* CR-0017: look-through only, the asset allocation keeps the base tag. A retirement or children\'s fund takes\n' +
        '         its own hybrid record whatever its tag, when the plan words of the two names agree; a hybrid tagged Debt is read\n' +
        '         as a hybrid. Funds of funds stay as they are. */\n' +
        '      var _own=null;\n' +
        '      if (_cls==="MF" && !h.commodity && !/\\bfofs?\\b|fund of funds?/i.test((h.name||"")+" "+(h.category||""))){\n' +
        '        var _pk=matchInstrument(h.name,h.amc,mfKeys,cacheMF), _sol=SOLUTION.test(h.name||"");\n' +
        '        if (_pk && HY[_pk] && _sol && SOLUTION.test(_pk) && planWords(h.name)===planWords(_pk)) _own=_pk;\n' +
        '        if (_own || (aLower==="debt" && _pk && !_sol && MFP[_pk].type==="hybrid" && matchInClass(h,_cls,_hyC,cacheHY))) h.anAsset=aLower="hybrid";\n' +
        '      }\n' +
        '      if (h.commodity){\n        // commodity funds are EXCLUDED',
  },
  {
    label: 'routing: a solution fund\'s own record first',
    from: '        h.hyKey = matchInClass(h,_cls,_hyC,cacheHY);\n',
    to: '        h.hyKey = _own || matchInClass(h,_cls,_hyC,cacheHY);\n',
  },
  {
    label: 'debt share of a hybrid, one place',
    from: '    function addPct(obj,k,v){ obj[k]=(obj[k]||0)+v; }\n    rows.forEach(function(h){\n      var Cv=h.cmvCr;\n',
    to: '    function addPct(obj,k,v){ obj[k]=(obj[k]||0)+v; }\n' +
        '    /* CR-0017: the debt share (%) of a hybrid scheme, for the debt block and for the average YTM */\n' +
        '    function hyDebtPct(hy){\n' +
        '      var d=hy.db, _ew=(hy.eq&&hy.eq.weight!=null)?hy.eq.weight:null;\n' +
        '      return (d.weight!=null && _ew!=null && (d.weight+_ew)<=105) ? d.weight\n' +
        '           : (_ew!=null ? Math.max(0,100-_ew) : (d.weight!=null?d.weight:100));\n' +
        '    }\n' +
        '    rows.forEach(function(h){\n      var Cv=h.cmvCr;\n',
  },
  {
    label: 'the debt block reads it',
    from: '          var _ew=(hy.eq&&hy.eq.weight!=null)?hy.eq.weight:null;\n' +
          '          var _dw=(d.weight!=null && _ew!=null && (d.weight+_ew)<=105) ? d.weight\n' +
          '                 : (_ew!=null ? Math.max(0,100-_ew) : (d.weight!=null?d.weight:100));\n' +
          '          var w2=_dw/100;\n',
    to: '          var w2=hyDebtPct(hy)/100;\n',
  },
  {
    label: 'excluded list: a plan that holds no equity is not missing from the equity analysis',
    from: '      else if (a==="hybrid") sl=["eq","db"];\n',
    to: '      else if (a==="hybrid") sl=(h.hyKey && HY[h.hyKey] && !HY[h.hyKey].eq) ? ["db"] : ["eq","db"];\n',
  },
  {
    label: 'averages: counter of hybrids',
    from: '      var yN=0,yD=0,mN=0,mD=0,n=0;\n',
    to: '      var yN=0,yD=0,mN=0,mD=0,n=0,nHyb=0;\n',
  },
  {
    label: 'averages: hybrid funds at their debt share',
    from: '      return { avgYTM: yD>0?yN/yD:null, avgModDur: mD>0?mN/mD:null, mfCount:n };\n',
    to: '      /* CR-0017: mutual fund hybrids, each at its debt share: the exposure it has in this block */\n' +
        '      rows.forEach(function(h){\n' +
        '        if (!h.hyKey||!HY[h.hyKey].db||h.perfSrc!=="MF"||!h.perfKey) return;\n' +
        '        if (/\\bfofs?\\b|fund of funds?/i.test((h.name||"")+" "+(h.category||""))) return;\n' +
        '        var rec=MFP[h.perfKey], b=(rec&&rec.debt)||{}, y=b.YTM, md=b.ModDur, used=false, w=(h.cmvCr||0)*hyDebtPct(HY[h.hyKey])/100;\n' +
        '        if (!(w>0)) return;\n' +
        '        if (y!=null&&!isNaN(y)){ yN+=y*w; yD+=w; used=true; }\n' +
        '        if (md!=null&&!isNaN(md)){ mN+=md*w; mD+=w; used=true; }\n' +
        '        if (used) nHyb++;\n' +
        '      });\n' +
        '      return { avgYTM: yD>0?yN/yD:null, avgModDur: mD>0?mN/mD:null, mfCount:n, hybridCount:nHyb,\n' +
        '        basis:"Avg Modified Duration & Avg YTM are weighted by debt exposure across "+n+" pure debt"+(nHyb?" and "+nHyb+" hybrid":"")+" fund"+(n+nHyb===1?"":"s")+(nHyb?" (hybrids at their debt share)":"")+", where the MF Monitor gives the figure." };\n',
  },
  {
    label: 'debt analytics carries the basis',
    from: 'avgYTM: _dmf.avgYTM, avgModDur: _dmf.avgModDur, mfCount: _dmf.mfCount\n',
    to: 'avgYTM: _dmf.avgYTM, avgModDur: _dmf.avgModDur, mfCount: _dmf.mfCount, hybridCount: _dmf.hybridCount, basis: _dmf.basis\n',
  },
  {
    label: 'averages: a fund read as a hybrid is not counted in full',
    from: '        if (h.directEquity||h.commodity) return;\n        if (String(h.asset||"").toLowerCase()!=="debt") return;\n',
    to: '        if (h.directEquity||h.commodity||h.hyKey) return;\n        if (String(h.asset||"").toLowerCase()!=="debt") return;\n',
  },
  {
    label: 'post-rebalancing card: the same note',
    from: 'Debt sleeve weighted by rebalanced CMV; block sums to 100.00%.</div>',
    to: 'Debt sleeve weighted by rebalanced CMV; block sums to 100.00%. \'+rbEsc2(da.basis)+\'</div>',
  },
  { label: 'deck note', from: NOTE_OLD, to: '. "+_da0.basis' },
  { label: 'screen note', from: NOTE_OLD_UI, to: '. \'+da.basis.replace(/&/g,\'&amp;\')+\'</div>\'' },
  {
    label: 'workbook heading',
    from: '["Metric (pure debt mutual funds only)","Value"]',
    to: '["Metric ("+da.basis.replace(/\\.$/,"")+")","Value"]',
  },
]);
