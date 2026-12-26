/* ============================================================================
   2026-12-26 - W-260 (CR-0036 round 2, item 8): the 90% rule on the totals of
   the Fund IRR sheet.

   A total of the sheet (portfolio, client, asset, product) whose holdings
   have transactions for under 90% of their market value shows no XIRR, as the
   rows of the client sheet; each side has its own share. The rows of the
   instruments are as before, and so is a total of redeemed schemes only.
   The new dashboard: app/src/engine/returns/scope.ts, the same rule.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-93-irr-totals.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0036: the 90% rule on the Fund IRR totals", [
  { label: "engine block: function sleeveXirr(hs,evenOne){",
    from: [
      "    function sleeveXirr(hs){",
      "      if(hs.length===1){ var h1=hs[0];",
    ].join('\n'),
    to: [
      "    function sleeveXirr(hs,evenOne){",
      "      if(hs.length===1&&!evenOne){ var h1=hs[0];",
    ].join('\n') },
  { label: "engine block: /* CR-0036 (item 8): a total of the Fund IRR sheet (portfolio, client, asset, pr",
    from: [
      "      return {one:false, f:F.v, b:B.v, cov:F.c, bc:B.c, why:F.why, bwhy:B.why};",
      "    }",
      "",
    ].join('\n'),
    to: [
      "      return {one:false, f:F.v, b:B.v, cov:F.c, bc:B.c, why:F.why, bwhy:B.why};",
      "    }",
      "",
      "    /* CR-0036 (item 8): a total of the Fund IRR sheet (portfolio, client, asset, product) whose holdings have transactions for under",
      "       90% of their market value has no XIRR, as the client sheet's rows. Its holdings: those its instruments resolve to, and those",
      "       with no transactions that the base file files under the same label; a node that stands for no present holding keeps its",
      "       figure. The new dashboard: engine/returns/scope.ts. */",
      "    if(irrTree&&IRRO) (function(){",
      "      var nl=function(x){ return String(x==null?\"\":x).replace(/\\s+/g,\" \").trim().toLowerCase(); };",
      "      var at={}; REF.IRR.fund.forEach(function(t){ at[nc(t.client)+\"||\"+t.instrument]={a:t.asset||\"\\u2014\",p:t.product||\"\\u2014\"}; });",
      "      var cl=null, as=null, hs=[];",
      "      irrTree.forEach(function(n){",
      "        if(n.level===4) return;",
      "        if(n.level===1){ cl=n.label; hs=rows.filter(function(h){ return resolveClient(h.client)===nc(cl); }); } if(n.level===2) as=n.label;",
      "        var ms=n.level===0?rows:hs;",
      "        if(n.level>1) ms=hs.filter(function(h){",
      "          var k=irrKey(h), o=k&&gFi[k]&&gFi[k].length?at[k]:null;",
      "          if(o) return o.a===as&&(n.level===2||o.p===n.label);",
      "          return nl(h.asset)===nl(as)&&(n.level===2||nl(h.product)===nl(n.label)); });",
      "        if(!ms.length) return;",
      "        var s=sleeveXirr(ms,true);",
      "        if(s.f==null&&(s.cov==null||s.cov<SLEEVE_MIN)){ if(n.fund!=null) n.under=1; n.fund=null; }",
      "        if(s.b==null&&(s.bc==null||s.bc<SLEEVE_MIN)){ if(n.bench!=null) n.under=1; n.bench=null; }",
      "      });",
      "    })();",
      "",
    ].join('\n') },
]);
