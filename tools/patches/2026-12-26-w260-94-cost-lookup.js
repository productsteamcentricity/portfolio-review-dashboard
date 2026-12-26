/* ============================================================================
   2026-12-26 - W-260 (CR-0036 round 2, items 7 and 8): one lookup of an
   expense ratio, and a cost that is not on file is NA everywhere.

   - A fund the Expense Ratio file lists under its own name is priced from
     that row, or from the row of the same scheme and plan under another
     option; never from another plan or another scheme. A mutual fund the
     data does not know is priced from its own row or shows NA.
   - When no holding has a ratio the stored portfolio cost is null, so the
     IPS row shows NA as the cost slide does.
   - The Fund IRR sheet says why a total is NA (patch 93).
   The new dashboard: app/src/engine/cost.ts erLookup, the same rule.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-94-cost-lookup.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0036: one expense ratio lookup", [
  { label: "exporters: ir.push([lvN[r.level], (r.level>0?Array(r.level+1).join(\" \"):\"\")+r.label, r.benc",
    from: [
      "        ir.push([lvN[r.level], (r.level>0?Array(r.level+1).join(\"    \"):\"\")+r.label, r.benchName||\"\", f==null?\"\\u2014\":f, b==null?\"\\u2014\":b, df==null?\"\\u2014\":df]);",
      "      });",
    ].join('\n'),
    to: [
      "        ir.push([lvN[r.level], (r.level>0?Array(r.level+1).join(\"    \"):\"\")+r.label, r.benchName||\"\", f==null?(r.under?\"NA\":\"\\u2014\"):f, b==null?(r.under?\"NA\":\"\\u2014\"):b, df==null?(r.under?\"NA\":\"\\u2014\"):df]);",
      "      });",
      "      if(model.irr.some(function(r){ return r.under; })) ir.push([],[\"NA: the holdings with transactions hold under 90% of the row's value.\"]);   /* CR-0036 item 8 */",
    ].join('\n') },
  { label: "page script: /* CR-0036 round 2: the one lookup. A holding whose own name is a row of the fil",
    from: [
      "    var _ertByRaw=function(nm){ return _ertLookup(_ertNorm(nm).replace(/\\s*[-\u2013\\s]+(regular|direct)\\s*(plan\\s*)?(growth|dividend|idcw\\S*)?\\s*$/i,'').trim()+'-Reg(G)'); };",
    ].join('\n'),
    to: [
      "    var _ertByRaw=function(nm){ return _ertLookup(_ertNorm(nm).replace(/\\s*[-\u2013\\s]+(regular|direct)\\s*(plan\\s*)?(growth|dividend|idcw\\S*)?\\s*$/i,'').trim()+'-Reg(G)'); };",
      "    /* CR-0036 round 2: the one lookup. A holding whose own name is a row of the file is priced from that row, and where that row lacks",
      "       the plan's ratio, from the row of the same scheme and plan under another option or spelling; never from another plan (\"-Ret\",",
      "       \"-Inst\", an unclaimed-amounts plan) or another scheme its name resembles. Only a name the file does not list takes the row",
      "       of the scheme it is matched to. */",
      "    var _samePlan=function(k){ return _ertNorm(String(k)).toLowerCase()",
      "      .replace(/\\s*\\((?:g|growth|b|bonus|d|div(?:idend)?|payout|(?:[a-z]{1,2}-)?idcw[^)]*|md|qd|hd|ad|dd|wd|fn)\\)\\s*$/,'')",
      "      .replace(/[\\s-]+(?:reg|regular)(?:\\s+plan)?$/,'').replace(/[^a-z0-9]+/g,' ').trim(); };",
      "    var _ertPlans=function(){ if(window.__ERT_PLANS&&window.__ERT_PLANS.src===_ERT) return window.__ERT_PLANS.idx;",
      "      var idx={}; Object.keys(_ERT).forEach(function(k){ var id='='+_samePlan(k), o=idx[id]||(idx[id]={r:null,d:null}); g=/\\(g\\)\\s*$/i.test(k), e=_ERT[k]; if(e.r!=null&&(g||o.r==null)) o.r=e.r; if(e.d!=null&&(g||o.d==null)) o.d=e.d; });",
      "      window.__ERT_PLANS={src:_ERT,idx:idx}; return idx; };",
      "    var _ertRowFor=function(nm,key){ var own=function(k){ return Object.prototype.hasOwnProperty.call(_ERT,k)?_ERT[k]:null; }, m=own(nm)||own(_ertNorm(nm));",
      "      if(!m) return key?_ertLookup(key):_ertByRaw(nm);",
      "      var al=_ertPlans()['='+_samePlan(nm)]||{}; return {r:m.r!=null?m.r:al.r, d:m.d!=null?m.d:al.d}; };",
    ].join('\n') },
  { label: "page script: /* a mutual fund the data does not know has no fee-free rule: its own row of the",
    from: [
      "      if(sc.perfSrc==='MF'||sc.perfSrc==='SIF'){",
      "        var row=sc.perfKey?_ertLookup(sc.perfKey):_ertByRaw(String(sc.name||''));",
    ].join('\n'),
    to: [
      "      /* a mutual fund the data does not know has no fee-free rule: its own row of the file, or NA */",
      "      if(sc.perfSrc==='MF'||sc.perfSrc==='SIF'||(!sc.perfSrc&&sc.mf)){",
      "        var row=_ertRowFor(String(sc.name||''),sc.perfKey);",
    ].join('\n') },
  { label: "page script: if(!sm[k]) sm[k]={name:k,cmv:0,cat:h.category||'',perfKey:h.perfKey||null,perfSr",
    from: [
      "      if(!sm[k]) sm[k]={name:k,cmv:0,cat:h.category||'',perfKey:h.perfKey||null,perfSrc:h.perfSrc||null,directEq:!!(h.directEquity||h.heldShare)};",
    ].join('\n'),
    to: [
      "      if(!sm[k]) sm[k]={name:k,cmv:0,cat:h.category||'',perfKey:h.perfKey||null,perfSrc:h.perfSrc||null,directEq:!!(h.directEquity||h.heldShare),mf:!!h.mfBook};",
    ].join('\n') },
  { label: "page script: /* null, never 0, when no scheme has a ratio: the IPS Portfolio Cost row and the",
    from: [
      "    var fullWtd = selDist ? costBook(_allHoldings, fullCMV).wtdSum : wtdSum;",
    ].join('\n'),
    to: [
      "    /* null, never 0, when no scheme has a ratio: the IPS Portfolio Cost row and the CIO pages then print no cost */",
      "    var _full = selDist ? costBook(_allHoldings, fullCMV) : _view, fullWtd = _full.covCMV>0 ? _full.wtdSum : null;",
    ].join('\n') },
]);
