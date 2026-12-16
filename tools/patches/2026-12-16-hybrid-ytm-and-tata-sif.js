/* ============================================================================
   2026-12-16 — CR-0017: hybrid funds in the average YTM; Tata's SIFs found by house name.

   1. Average YTM (debt analytics) also takes the mutual fund hybrids, each at
      its debt share: the same exposure with which it feeds the ratings and
      issuers of that block. A fund with no known debt share or no YTM stays out.
      The average modified duration still covers pure debt funds only.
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
        '    /* PMS names are free-form, so they use the brand-anchored matcher the\n',
  },
  {
    label: 'SIF route uses it',
    from: 'else if (isSIF){ h.perfKey=matchInstrument(h.name,"",sifKeys,cacheSIF); if(h.perfKey)h.perfSrc="SIF"; }',
    to: 'else if (isSIF){ h.perfKey=matchSIF(h.name); if(h.perfKey)h.perfSrc="SIF"; }',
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
    label: 'average YTM: counters',
    from: '      var yN=0,yD=0,mN=0,mD=0,n=0;\n',
    to: '      var yN=0,yD=0,mN=0,mD=0,n=0,yDebt=0,yHyb=0;\n',
  },
  {
    label: 'average YTM: pure debt funds counted',
    from: '        if(y!=null&&!isNaN(y)){ yN+=y*cv; yD+=cv; used=true; }\n',
    to: '        if(y!=null&&!isNaN(y)){ yN+=y*cv; yD+=cv; used=true; yDebt++; }\n',
  },
  {
    label: 'average YTM: hybrid funds at their debt share',
    from: '      return { avgYTM: yD>0?yN/yD:null, avgModDur: mD>0?mN/mD:null, mfCount:n };\n',
    to: '      /* CR-0017: mutual fund hybrids, YTM only, each at its debt share (the exposure it has in this block). A hybrid the\n' +
        '         base file tags Debt is looked up in the hybrid data too. Funds of funds and commodity funds stay out. */\n' +
        '      rows.forEach(function(h){\n' +
        '        if (h.directEquity||h.commodity||h.pcls!=="MF"||h.perfSrc!=="MF"||!h.perfKey) return;\n' +
        '        var nm=(h.category||"")+" "+(h.name||"");\n' +
        '        if (/\\bfofs?\\b|fund of funds?/i.test(nm)) return;\n' +
        '        var tagDebt=String(h.asset||"").toLowerCase()==="debt", hk=h.hyKey;\n' +
        '        if (tagDebt && !reNotPureDebt.test(nm)) return;   /* counted above, in full */\n' +
        '        if (!hk && tagDebt && !h.dbKey) hk=matchInClass(h,"MF",hyBy.MF||[],cacheHY);\n' +
        '        if (!hk || !HY[hk] || !HY[hk].db) return;\n' +
        '        var rec=MFP[h.perfKey], y=rec&&rec.debt?rec.debt.YTM:null, w=(h.cmvCr||0)*hyDebtPct(HY[hk])/100;\n' +
        '        if (y==null||isNaN(y)||!(w>0)) return;\n' +
        '        yN+=y*w; yD+=w; yHyb++;\n' +
        '      });\n' +
        '      function ct(k,w){ return k+" "+w+" fund"+(k===1?"":"s"); }\n' +
        '      return { avgYTM: yD>0?yN/yD:null, avgModDur: mD>0?mN/mD:null, mfCount:n, ytmHybrids:yHyb,\n' +
        '        basis:"Avg YTM is weighted by debt exposure across "+ct(yDebt,"pure debt")+" and "+ct(yHyb,"hybrid")+" (a hybrid counts at its debt share); Avg Modified Duration is CMV-weighted across pure debt mutual funds only ("+ct(n,"").replace("  "," ")+"), per the MF Monitor." };\n',
  },
  {
    label: 'debt analytics carries the basis',
    from: 'avgYTM: _dmf.avgYTM, avgModDur: _dmf.avgModDur, mfCount: _dmf.mfCount\n',
    to: 'avgYTM: _dmf.avgYTM, avgModDur: _dmf.avgModDur, mfCount: _dmf.mfCount, ytmHybrids: _dmf.ytmHybrids, basis: _dmf.basis\n',
  },
  {
    label: 'observation sentence: the duration names its funds when hybrids are in the YTM',
    from: '_dqCP.push("a modified duration of "+debtAnalytics.avgModDur.toFixed(2)+" years");',
    to: '_dqCP.push("a modified duration of "+debtAnalytics.avgModDur.toFixed(2)+" years"+(debtAnalytics.ytmHybrids?" on its pure debt funds":""));',
  },
  { label: 'deck note', from: NOTE_OLD, to: '. "+_da0.basis' },
  { label: 'screen note', from: NOTE_OLD_UI, to: '. \'+da.basis+\'</div>\'' },
  {
    label: 'workbook heading',
    from: '["Metric (pure debt mutual funds only)","Value"]',
    to: '["Metric ("+da.basis.replace(/\\.$/,"")+")","Value"]',
  },
]);
