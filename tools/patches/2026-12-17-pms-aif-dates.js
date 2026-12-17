/* ============================================================================
   2026-12-17 — CR-0018: the PMS and AIF tables state their own dates.

   The PMS and AIF figures are month-end figures from other files than the
   mutual fund monitor, so each table takes its own date (DATA_DATES.pms and
   .aif), as the SIF table does. A row of another date says so next to its
   name (the entry's asOn), and so does a row with a condition on its figures
   (the entry's note, e.g. returns before fees). The benchmark rows of the two
   tables come from PA_BENCH, the same benchmarks at the tables' date. A debt
   PMS or AIF picked as a proposed fund is a debt asset.

   An uploaded PMS/AIF performance file clears the built-in date (and with it
   the built-in benchmark rows); its reset restores them. Without the dates the
   page behaves as before.

   The data is spliced after this patch (buildtools/build_pms_aif.js, then
   splice_refresh.js --data-only).
   Pinned by tools/regression/CR-0018-pms-aif-dates.js.

     node tools/patches/2026-12-17-pms-aif-dates.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('CR-0018 PMS and AIF dates', [
  {
    label: 'engine: the benchmark rows of the PMS and AIF tables, the table label and the row note',
    from: '  function resolveBench(cat,bucket,REF){\n' +
          '    var BR=REF.BENCH_RET||{}, B=REF.BENCHMARKS||{}, cands=[];\n',
    to: '  /* CR-0018: the PMS and AIF tables have dates of their own. perfDated gives a table its label with its date; perfNote\n' +
        '     gives a row of another date, or one with a condition on its figures, the words shown after its name. */\n' +
        '  function perfOwnDate(bucket,REF){ var D=(REF&&REF.DATA_DATES)||{}; return bucket==="PMS"?(D.pms||""):(bucket==="AIF"?(D.aif||""):""); }\n' +
        '  function perfDated(bucket,REF){ var d=perfOwnDate(bucket,REF); return d?(bucket+" (as on "+d+")"):bucket; }\n' +
        '  function perfNote(bucket,rec,REF){\n' +
        '    if((bucket!=="PMS"&&bucket!=="AIF")||!rec) return "";\n' +
        '    var p=[];\n' +
        '    if(rec.asOn&&rec.asOn!==perfOwnDate(bucket,REF)) p.push("as on "+rec.asOn);\n' +
        '    if(rec.note) p.push(rec.note);\n' +
        '    return p.length?(" ("+p.join("; ")+")"):"";\n' +
        '  }\n' +
        '  function resolveBench(cat,bucket,REF){\n' +
        '    var BR=(perfOwnDate(bucket,REF)&&REF.PA_BENCH)||REF.BENCH_RET||{}, B=REF.BENCHMARKS||{}, cands=[];\n',
  },
  {
    label: 'engine: exports',
    from: '    matchPMS:matchPMS, resolveBench:resolveBench,',
    to: '    matchPMS:matchPMS, perfDated:perfDated, perfNote:perfNote, resolveBench:resolveBench,',
  },
  {
    label: 'computeReview: the row note',
    from: '          brows.push({type:"fund",name:(h.perfSrc==="PMS"?h.perfKey:h.name),key:h.perfKey,inception:src.inception,aum:src.aum,\n',
    to: '          brows.push({type:"fund",name:(h.perfSrc==="PMS"?h.perfKey:h.name)+perfNote(h.perfSrc,src,REF),key:h.perfKey,inception:src.inception,aum:src.aum,\n',
  },
  {
    label: 'computeReview: the table label',
    from: '      var bkey = (bd.key==="SIF" && (REF.DATA_DATES||{}).sif) ? ("SIF (as on "+REF.DATA_DATES.sif+")") : bd.key;\n',
    to: '      var bkey = (bd.key==="SIF" && (REF.DATA_DATES||{}).sif) ? ("SIF (as on "+REF.DATA_DATES.sif+")") : perfDated(bd.key,REF);\n',
  },
  {
    label: 'proposed funds: the row note',
    from: "      B.cats[cat].push({type:'fund', name:it.name, key:hit.key,",
    to: "      B.cats[cat].push({type:'fund', name:it.name+E.perfNote(hit.src,rec,activeRef), key:hit.key,",
  },
  {
    label: 'proposed funds: the table label',
    from: "      var bkey=(bd.key==='SIF' && sifOn) ? ('SIF (as on '+sifOn+')') : bd.key;\n",
    to: "      var bkey=(bd.key==='SIF' && sifOn) ? ('SIF (as on '+sifOn+')') : E.perfDated(bd.key,activeRef);\n",
  },
  {
    label: 'proposed funds: a debt PMS or AIF is a debt asset',
    from: "      if(pm) return {asset:'Equity', product:'PMS', category:(pm.category||'')};\n" +
          "      var af=look(activeRef&&activeRef.AIF_PERF);\n" +
          "      if(af) return {asset:'Equity', product:'AIF', category:(af.category||'')};\n",
    to: "      if(pm) return {asset:/debt/i.test(pm.category||'')?'Debt':'Equity', product:'PMS', category:(pm.category||'')};\n" +
        "      var af=look(activeRef&&activeRef.AIF_PERF);\n" +
        "      if(af) return {asset:/debt/i.test(af.category||'')?'Debt':'Equity', product:'AIF', category:(af.category||'')};\n",
  },
  {
    label: 'Performance tab: the caption of a table with its own date',
    from: "    _visPerfBuckets.forEach(function(bk){\n      var cols=bk.cols.slice(); var head=",
    to: "    var _asOnAll=asOn;\n" +
        "    _visPerfBuckets.forEach(function(bk){\n" +
        "      var _own=/\\(as on ([^)]+)\\)$/.exec(bk.key), asOn=_own?_own[1]:_asOnAll;   /* CR-0018 */\n" +
        "      var cols=bk.cols.slice(); var head=",
  },
  {
    label: 'deck: the caption of a table with its own date',
    from: '        foot(s,"*Performance as on "+model.meta.dataDates.performance+". Benchmark (TRI) rows in honey.',
    to: '        var _own=/\\(as on ([^)]+)\\)$/.exec(bk.key);   /* CR-0018 */\n' +
        '        foot(s,"*Performance as on "+(_own?_own[1]:model.meta.dataDates.performance)+". Benchmark (TRI) rows in honey.',
  },
  {
    label: 'upload: an uploaded PMS/AIF performance file clears the built-in date',
    from: "if(pp.PMS_PERF)activeRef.PMS_PERF=pp.PMS_PERF; if(pp.AIF_PERF)activeRef.AIF_PERF=pp.AIF_PERF;\n",
    to: "if(pp.PMS_PERF){ activeRef.PMS_PERF=pp.PMS_PERF; activeRef.DATA_DATES.pms=''; } if(pp.AIF_PERF){ activeRef.AIF_PERF=pp.AIF_PERF; activeRef.DATA_DATES.aif=''; }   /* CR-0018: the file states no date */\n",
  },
  {
    label: 'reset: the built-in dates come back',
    from: "      activeRef.PMS_PERF=dc(REF.PMS_PERF); activeRef.AIF_PERF=dc(REF.AIF_PERF);\n",
    to: "      activeRef.PMS_PERF=dc(REF.PMS_PERF); activeRef.AIF_PERF=dc(REF.AIF_PERF);\n" +
        "      if(activeRef.DATA_DATES){ activeRef.DATA_DATES.pms=(REF.DATA_DATES||{}).pms||''; activeRef.DATA_DATES.aif=(REF.DATA_DATES||{}).aif||''; }   /* CR-0018 */\n",
  },
]);
