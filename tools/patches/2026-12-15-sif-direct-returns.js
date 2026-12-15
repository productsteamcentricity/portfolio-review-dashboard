/* ============================================================================
   2026-12-15 — CR-0016: SIF Direct-plan returns in the Direct view.

   The Direct view of the Performance tab takes each SIF's own Direct plan from
   REFDATA.SIF_PERF_DIRECT, by exact scheme name; a SIF with no Direct plan in
   the data is an empty row. The proposed-funds table follows the same rule. An
   uploaded SIF Monitor clears the block and its reset restores it. Without the
   block the page behaves as before.

   The data is spliced after this patch (buildtools/build_sif.js --plan direct,
   then splice_refresh.js --data-only).
   Pinned by tools/regression/CR-0016-sif-direct.js.

     node tools/patches/2026-12-15-sif-direct-returns.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('CR-0016 SIF Direct-plan returns', [
  {
    label: 'computeReview: the SIF bucket in the Direct list',
    from: '        performance.directList = performance.regularList.map(function(bk){ return directByKey[bk.key]||bk; });\n' +
          '      }\n' +
          '    }\n',
    to: '        performance.directList = performance.regularList.map(function(bk){ return directByKey[bk.key]||bk; });\n' +
        '      }\n' +
        '    }\n' +
        '    /* CR-0016: the SIF bucket in the Direct list. A scheme takes its own Direct plan by exact name only; one with no\n' +
        '       Direct plan in the data gets an empty row, never its Regular figures. Without the block (an uploaded SIF Monitor\n' +
        '       clears it) the bucket stays as the Regular list has it. */\n' +
        '    var SIFD=REF.SIF_PERF_DIRECT||{};\n' +
        '    if (Object.keys(SIFD).length){\n' +
        '      performance.directList = performance.directList.map(function(bk){\n' +
        '        if (!/^SIF( |$)/.test(bk.key)) return bk;\n' +
        '        var found=false;\n' +
        '        var drows=bk.rows.map(function(r){\n' +
        '          if (r.type!=="fund" || !r.key) return r;\n' +
        '          var dk=String(r.key).replace(/-Reg\\(G\\)$/,"(G)-Direct Plan"), src=dk!==r.key?SIFD[dk]:null;\n' +
        '          if (!src) return {type:"fund",name:r.name,key:r.key,inception:"—",aum:null,r:{},mcap:{}};\n' +
        '          found=true;\n' +
        '          return {type:"fund",name:r.name,key:dk,inception:src.inception,aum:src.aum,r:src.r||{},mcap:src.mcap||{},debt:src.debt||{}};\n' +
        '        });\n' +
        '        var sdd=(REF.DATA_DATES||{}).sifDirect;\n' +
        '        if (!performance.hasDirect){\n' +
        '          if (!found) return bk;   /* no Direct view for this book */\n' +
        '          performance.hasDirect=true; if (sdd) performance.directAsOn=sdd;   /* a book of SIFs only: the SIF file\'s date */\n' +
        '        }\n' +
        '        return {key:sdd?("SIF (as on "+sdd+")"):"SIF", cols:bk.cols, mcap:bk.mcap, debt:bk.debt, rows:drows, direct:true};\n' +
        '      });\n' +
        '    }\n',
  },
  {
    label: 'upload: an uploaded SIF Monitor clears the built-in Direct plans',
    from: '            activeRef.SIF_PERF=ps.SIF_PERF;\n',
    to: '            activeRef.SIF_PERF=ps.SIF_PERF;\n' +
        '            activeRef.SIF_PERF_DIRECT={};   /* CR-0016: the built-in Direct plans may be of another date than the uploaded file */\n',
  },
  {
    label: 'reset: the built-in Direct plans come back',
    from: '      activeRef.SIF_PERF=dc(REF.SIF_PERF); if(activeRef.DATA_DATES) activeRef.DATA_DATES.sif=(REF.DATA_DATES||{}).sif||\'\'; clearInput(\'up-sif\');\n',
    to: '      activeRef.SIF_PERF=dc(REF.SIF_PERF); activeRef.SIF_PERF_DIRECT=dc(REF.SIF_PERF_DIRECT||{}); if(activeRef.DATA_DATES) activeRef.DATA_DATES.sif=(REF.DATA_DATES||{}).sif||\'\'; clearInput(\'up-sif\');\n',
  },
  {
    label: 'proposed funds: the Direct block',
    from: '    var IDX=ppBuildIdx(), EX=ppExtrasSet(), byBucket={}, unmatched=[];\n',
    to: '    var IDX=ppBuildIdx(), EX=ppExtrasSet(), byBucket={}, unmatched=[];\n' +
        '    var SIFD=activeRef.SIF_PERF_DIRECT||{}, sifDir=Object.keys(SIFD).length>0;   /* CR-0016 */\n',
  },
  {
    label: 'proposed funds: a SIF takes its own Direct plan',
    from: '      var bkk=ppBucketFor(hit,it.name), cat=ppCatFor(hit), rec=hit.rec||{};\n',
    to: '      var bkk=ppBucketFor(hit,it.name), cat=ppCatFor(hit), rec=hit.rec||{};\n' +
        '      /* CR-0016: in the Direct view a SIF takes its own Direct plan by exact name; none in the data: an empty row */\n' +
        '      if(hit.src===\'SIF\' && planDir && sifDir){\n' +
        '        var sdk=String(hit.key).replace(/-Reg\\(G\\)$/,\'(G)-Direct Plan\');\n' +
        '        rec=(sdk!==hit.key && SIFD[sdk])||{};\n' +
        '        hit={src:\'SIF\', key:rec.r?sdk:(hit.key+\' (no Direct plan in the data)\'), rec:rec, exact:hit.exact};\n' +
        '      }\n',
  },
  {
    label: 'proposed funds: the date of the block shown',
    from: '      var bkey=(bd.key===\'SIF\' && (activeRef.DATA_DATES||{}).sif) ? (\'SIF (as on \'+activeRef.DATA_DATES.sif+\')\') : bd.key;\n',
    to: '      var sifOn=(activeRef.DATA_DATES||{})[(planDir&&sifDir)?\'sifDirect\':\'sif\'];\n' +
        '      var bkey=(bd.key===\'SIF\' && sifOn) ? (\'SIF (as on \'+sifOn+\')\') : bd.key;\n',
  },
]);
