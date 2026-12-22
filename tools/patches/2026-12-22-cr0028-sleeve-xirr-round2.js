/* ============================================================================
   2026-12-22 — CR-0028 round 2 (W-246; review V-217; on 2026-12-22-cr0028-sleeve-xirr.js).

   The sleeve rule of CR-0028, three corrections, the same on the new dashboard
   (app/src/engine/returns/sleeve-xirr.ts):
     - the 90% test in whole paisa of market value (integers), so a share of
       exactly 90.00% is shown and 89.9991% is not; the printed share always
       agrees with the verdict (shown: 90% to 99%; refused: 89% or less);
     - a holding counts as covered on a side only when its own flows on that
       side give a rate: a purchase with no Closing row leaves the pooled XIRR,
       an instrument whose benchmark flows give no rate leaves the pooled
       benchmark (OD-4, D14); each side has its own share and its own reason;
     - the dagger note names the benchmark side's share where it differs.

   Anchors are taken byte for byte from the page's blocks, each exactly once.
   Pinned by tools/regression/CR-0028-sleeve-xirr.js.

     node tools/patches/2026-12-22-cr0028-sleeve-xirr-round2.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('2026-12-22 CR-0028 round 2 (paisa share; a holding covered only when its own flows give a rate)', [
  { label: "engine: the sleeve rule, round 2 (paisa, a holding covered only when its own flows give a rate)",
    from: "    var SLEEVE_MIN=0.9;\n    function sleevePct(c){ return Math.floor(c*100+1e-9)+\"%\"; }\n    /* the share in percent beside a figure shown on part of the row's value (the dagger); null at 100% or with no figure */\n    function sleeveCov(s,v){ return (v!=null&&s.cov!=null&&s.cov<1)?s.cov*100:null; }\n    function sleeveXirr(hs){\n      if(hs.length===1){ var h1=hs[0];\n        return {one:true, f:h1.xirrFrac, b:h1.bmxirrFrac, cov:null, why:null, bwhy:null}; }\n      var tot=0, cov=0, neg=false, keys=[], seen={};\n      hs.forEach(function(h){ var v=h.cmvCr||0; if(v<0) neg=true; tot+=v;\n        var k=IRRO?irrKey(h):null; if(k&&gFi[k]){ cov+=v; if(!seen[k]){ seen[k]=1; keys.push(k); } } });\n      var na=function(c,w){ return {one:false, f:null, b:null, cov:c, why:w, bwhy:w}; };\n      if(neg||!(tot>0)) return na(null,\"a holding on the row has a market value below zero, or the row's market value is zero, so the share its transactions cover cannot be measured\");\n      if(!keys.length) return na(0,IRRO?\"none of its holdings has transactions in the IRR file\":\"no IRR file is loaded, so there are no transactions to pool\");\n      var c=cov/tot;\n      if(c<SLEEVE_MIN) return na(c,\"its holdings with transactions hold \"+sleevePct(c)+\" of its value, under 90%\");\n      var f=[], b=[]; keys.forEach(function(k){ gFi[k].forEach(function(x){ f.push(x); }); (gBi[k]||[]).forEach(function(x){ b.push(x); }); });\n      var fx=xirr(f), bx=b.length?xirr(b):null;\n      return {one:false, f:fx, b:bx, cov:c, why:fx==null?\"the pooled flows of its holdings give no rate of return\":null,\n        bwhy:bx==null?(b.length?\"the pooled benchmark flows of its holdings give no rate of return\":\"its holdings have no benchmark flows\"):null};\n    }\n",
    to: "    var SLEEVE_MIN=0.9;\n    /* round 2 (V-217): the printed share agrees with the verdict: a share shown reads 90% to 99% (100% only at the whole),\n       a share refused 89% or less */\n    function sleevePct(c,shown){ var p=Math.floor(c*100+1e-9);\n      if(shown===true) return (c>=1?100:Math.max(90,Math.min(99,p)))+\"%\";\n      if(shown===false) return Math.min(89,p)+\"%\";\n      return p+\"%\"; }\n    /* the share in percent beside a figure shown on part of the row's value (the dagger); null at 100% or with no figure */\n    function sleeveCov(c,v){ return (v!=null&&c!=null&&c<1)?c*100:null; }\n    /* round 2: market value in whole paisa (1 Crore = 10^9 paisa), so the 90% test is exact in integers (90.00% is shown,\n       89.9991% is not); exact for a row of up to 90,000 Crore */\n    function sleevePaisa(cr){ return Math.round(cr*1e9); }\n    function sleeveXirr(hs){\n      if(hs.length===1){ var h1=hs[0];\n        return {one:true, f:h1.xirrFrac, b:h1.bmxirrFrac, cov:null, bc:null, why:null, bwhy:null}; }\n      var tot=0, neg=false;\n      hs.forEach(function(h){ var v=h.cmvCr||0; if(v<0) neg=true; tot+=sleevePaisa(v); });\n      var na=function(c,w){ return {one:false, f:null, b:null, cov:c, bc:c, why:w, bwhy:w}; };\n      if(neg||!(tot>0)) return na(null,\"a holding on the row has a market value below zero, or the row's market value is zero, so the share its transactions cover cannot be measured\");\n      if(!IRRO) return na(0,\"no IRR file is loaded, so there are no transactions to pool\");\n      /* round 2 (V-217 item 3): a holding counts as covered on a side only when its own flows on that side give a rate; an\n         instrument whose benchmark flows give no rate leaves the pooled benchmark (OD-4, D14), one whose fund flows give\n         no rate (a purchase with no Closing row) the pooled XIRR; each side has its own share */\n      var side=function(src,what,none){\n        var covd=0, withF=0, noRate=0, keys=[], seen={};\n        hs.forEach(function(h){ var k=irrKey(h); if(!k||!gFi[k]||!src[k]||!src[k].length) return; withF++;\n          if(xirr(src[k])==null){ noRate++; return; }\n          covd+=sleevePaisa(h.cmvCr||0); if(!seen[k]){ seen[k]=1; keys.push(k); } });\n        var o=function(v,c,why){ return {v:v, c:c, why:why, keys:keys, covd:covd, withF:withF, noRate:noRate}; };\n        if(!withF) return o(null,0,none);\n        var c=covd/tot;\n        if(!keys.length) return o(null,c,\"the \"+what+\" of its holdings give no rate of return, each on its own\");\n        if(covd*10<tot*9) return o(null,c,\"its holdings with \"+what+\" hold \"+sleevePct(c,false)+\" of its value, under 90%\"+(noRate?\"; the \"+what+\" of \"+noRate+\" of its holdings give no rate of return, so they do not count\":\"\"));\n        var fl=[]; keys.forEach(function(k){ src[k].forEach(function(x){ fl.push(x); }); });\n        var r=xirr(fl); return o(r,c,r==null?(src===gFi?\"the pooled flows of its holdings give no rate of return\":\"the pooled benchmark flows of its holdings give no rate of return\"):null); };\n      var F=side(gFi,\"transactions\",\"none of its holdings has transactions in the IRR file\");\n      var B=side(gBi,\"benchmark flows\",\"its holdings have no benchmark flows\");\n      /* the same holdings on both sides (the usual case): the benchmark side's blank reads as the XIRR's, one note for both */\n      if(F.v==null&&B.v==null&&F.keys&&F.keys.length&&B.keys&&B.covd===F.covd&&B.withF===F.withF&&B.noRate===F.noRate&&/under 90%/.test(B.why||\"\")&&/under 90%/.test(F.why||\"\")) B.why=F.why;\n      return {one:false, f:F.v, b:B.v, cov:F.c, bc:B.c, why:F.why, bwhy:B.why};\n    }\n" },
  { label: "engine: each side its own share (_va)",
    from: "xcov:sleeveCov(_va,_va.f), bcov:sleeveCov(_va,_va.b)",
    to: "xcov:sleeveCov(_va.cov,_va.f), bcov:sleeveCov(_va.bc,_va.b)" },
  { label: "engine: each side its own share (_vp)",
    from: "xcov:sleeveCov(_vp,_vp.f), bcov:sleeveCov(_vp,_vp.b)",
    to: "xcov:sleeveCov(_vp.cov,_vp.f), bcov:sleeveCov(_vp.bc,_vp.b)" },
  { label: "engine: each side its own share (_vg)",
    from: "xcov:sleeveCov(_vg,_vg.f), bcov:sleeveCov(_vg,_vg.b)",
    to: "xcov:sleeveCov(_vg.cov,_vg.f), bcov:sleeveCov(_vg.bc,_vg.b)" },
  { label: "engine: the dagger note names each side's share",
    from: "        if(s.f!=null&&s.cov!=null&&s.cov*100<99.995) _sv.push(lab+\" on \"+sleevePct(s.cov)+\" of its value\");\n",
    to: "        /* round 2: the benchmark side named apart only when its share differs from the XIRR's */\n        var _xp=(s.f!=null&&s.cov!=null&&s.cov<1)?sleevePct(s.cov,true):null, _bp=(s.b!=null&&s.bc!=null&&s.bc<1)?sleevePct(s.bc,true):null;\n        if(_xp!=null) _sv.push(lab+\" on \"+_xp+\" of its value\"+((_bp!=null&&_bp!==_xp)?(\" (BMXIRR on \"+_bp+\")\"):\"\"));\n        else if(_bp!=null) _sv.push(lab+\" BMXIRR on \"+_bp+\" of its value\");\n" },
  { label: "engine: SWOT standout sleeve, the share as shown",
    from: "((_bestS.cov!=null&&_bestS.cov*100<99.995)?(\", on the \"+sleevePct(_bestS.cov)+\" of its value that has transactions\"):\"\")",
    to: "((_bestS.cov!=null&&_bestS.cov<1)?(\", on the \"+sleevePct(_bestS.cov,true)+\" of its value that has transactions\"):\"\")" },
  { label: "engine: SWOT caps-upside, the share as shown",
    from: "var _on=function(g){ return (g.cov!=null&&g.cov*100<99.995)?(\" on \"+sleevePct(g.cov)+\" of its value\"):\"\"; };",
    to: "var _on=function(g){ return (g.cov!=null&&g.cov<1)?(\" on \"+sleevePct(g.cov,true)+\" of its value\"):\"\"; };" },
]);
