/* ============================================================================
   2026-12-26 - W-260 (CR-0036 item 8): one rule for every XIRR of several
   holdings.

   - A client sheet's Grand Total follows the rule its asset and product rows
     already follow (CR-0028): the XIRR of the pooled IRR-file transactions of
     its holdings, on at least 90% of its value, else NA with the reason. A
     market-value average of XIRRs is never printed as an XIRR.
   - The merged folios of one holding have an XIRR only when every folio
     states the same one; an IRR file gives the holding its own.
   - An AI Analyst position of several holdings has the XIRR of their pooled
     transactions, or the one rate they all state, else none.
   The new dashboard applies the same rules (engine/returns/sleeve-xirr.ts,
   ingest/merge-folios.ts, engine/ai-analyst/plan.ts).

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-3-xirr-of-several.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("W-260 (CR-0036 item 8): the XIRR of several holdings, the Grand Total included", [
  { label: "engine block: Sums all financial fields. CR-0036: the merged holding has an XIRR / BMXIRR only",
    from: [
      "       Sums all financial fields; computes CMV-weighted XIRR / BMXIRR across folios. */",
    ].join('\n'),
    to: [
      "       Sums all financial fields. CR-0036: the merged holding has an XIRR / BMXIRR only when every folio states the same one (a market-value",
      "       average of XIRRs is not an XIRR); an IRR file gives it its own from the pooled transactions (below). contribRate = the folios'",
      "       figures weighted by market value, for the holding's contribution (allocation x XIRR, summed folio by folio) only, never printed. */",
    ].join('\n') },
  { label: "engine block: h._mem=[{pd:h._pd, pds:h.purchaseDate, days:h.days, units:h.units, x:h.xirrFrac,",
    from: [
      "        // Initialise weighted-XIRR accumulators",
      "        h._xWt  = (h.xirrFrac!=null && h.cmvCr) ? h.xirrFrac*h.cmvCr : 0;",
      "        h._xCmv = (h.xirrFrac!=null && h.cmvCr) ? h.cmvCr : 0;",
      "        h._bWt  = (h.bmxirrFrac!=null && h.cmvCr) ? h.bmxirrFrac*h.cmvCr : 0;",
      "        h._bCmv = (h.bmxirrFrac!=null && h.cmvCr) ? h.cmvCr : 0;",
      "        h._mem=[{pd:h._pd, pds:h.purchaseDate, days:h.days, units:h.units}];   /* KI-140, KI-141: each folio's own figures */",
    ].join('\n'),
    to: [
      "        h._mem=[{pd:h._pd, pds:h.purchaseDate, days:h.days, units:h.units, x:h.xirrFrac, b:h.bmxirrFrac, c:h.cmvCr}];   /* KI-140, KI-141: each folio's own figures */",
    ].join('\n') },
  { label: "engine block: var m=_seen[k];",
    from: [
      "        var m=_seen[k];",
      "        // Accumulate weighted XIRR/BMXIRR BEFORE updating CMV",
      "        if(h.xirrFrac!=null && h.cmvCr){ m._xWt+=(h.xirrFrac*h.cmvCr); m._xCmv+=h.cmvCr; }",
      "        if(h.bmxirrFrac!=null && h.cmvCr){ m._bWt+=(h.bmxirrFrac*h.cmvCr); m._bCmv+=h.cmvCr; }",
    ].join('\n'),
    to: [
      "        var m=_seen[k];",
    ].join('\n') },
  { label: "engine block: m._mem.push({pd:h._pd, pds:h.purchaseDate, days:h.days, units:h.units, x:h.xirrF",
    from: [
      "        m._mem.push({pd:h._pd, pds:h.purchaseDate, days:h.days, units:h.units});   /* units, date and days: set below (KI-140, KI-141) */",
    ].join('\n'),
    to: [
      "        m._mem.push({pd:h._pd, pds:h.purchaseDate, days:h.days, units:h.units, x:h.xirrFrac, b:h.bmxirrFrac, c:h.cmvCr});   /* units, date and days: set below (KI-140, KI-141) */",
    ].join('\n') },
  { label: "engine block: /* CR-0036: one rate only when every folio states it, to a millionth of a percen",
    from: [
      "    // Finalise weighted XIRR and clean up accumulators",
    ].join('\n'),
    to: [
      "    /* CR-0036: one rate only when every folio states it, to a millionth of a percentage point */",
      "    var _folioRate=function(M,k){ var have=M.filter(function(x){ return x[k]!=null; }); if(!have.length) return {v:null,rate:null,gap:false};",
      "      var same=have.every(function(x){ return Math.abs(x[k]-have[0][k])<=1e-8; }), c=have.reduce(function(s,x){ return s+(x.c||0); },0);",
      "      var ok=same&&have.length===M.length;",
      "      return {v:ok?have[0][k]:null, rate:c>0?have.reduce(function(s,x){ return s+x[k]*(x.c||0); },0)/c:have[0][k], gap:!ok}; };",
    ].join('\n') },
  { label: "engine block: _merged.forEach(function(h){",
    from: [
      "    _merged.forEach(function(h){",
      "      h.xirrFrac    = h._xCmv>0 ? h._xWt/h._xCmv : (h._xCmv===0 && h.xirrFrac==null ? null : h.xirrFrac);",
      "      h.bmxirrFrac  = h._bCmv>0 ? h._bWt/h._bCmv : (h._bCmv===0 && h.bmxirrFrac==null ? null : h.bmxirrFrac);",
      "      delete h._xWt; delete h._xCmv; delete h._bWt; delete h._bCmv;",
    ].join('\n'),
    to: [
      "    _merged.forEach(function(h){",
    ].join('\n') },
  { label: "engine block: var _rx=_folioRate(M,'x'), _rb=_folioRate(M,'b');",
    from: [
      "      if(!M||M.length<2) return;",
    ].join('\n'),
    to: [
      "      if(!M||M.length<2) return;",
      "      var _rx=_folioRate(M,'x'), _rb=_folioRate(M,'b');",
      "      h.xirrFrac=_rx.v; h.bmxirrFrac=_rb.v; if(_rx.gap) h.contribRate=_rx.rate; if(_rx.gap||_rb.gap) h.folioGap=true;",
    ].join('\n') },
  { label: "engine block: /* ---- TRANSACTION-BASED IRR (overrides the base file's XIRR when an IRR file i",
    from: [
      "    /* ---- TRANSACTION-BASED IRR (overrides CMV-weighted XIRR when an IRR file is uploaded) ---- */",
    ].join('\n'),
    to: [
      "    /* ---- TRANSACTION-BASED IRR (overrides the base file's XIRR when an IRR file is uploaded) ---- */",
    ].join('\n') },
  { label: "engine block: rows.forEach(function(h){ var r=irrInstr(h); if(r){ h.xirrFrac=r.f; h.bmxirrFrac",
    from: [
      "      rows.forEach(function(h){ var r=irrInstr(h); if(r){ h.xirrFrac=r.f; h.bmxirrFrac=r.b; } });",
    ].join('\n'),
    to: [
      "      rows.forEach(function(h){ var r=irrInstr(h); if(r){ h.xirrFrac=r.f; h.bmxirrFrac=r.b; delete h.contribRate; delete h.folioGap; } });",
    ].join('\n') },
  { label: "engine block: (a client sheet's asset and product rows and its Grand Total, a SWOT sleeve, a l",
    from: [
      "       (a client sheet's asset and product rows, a SWOT sleeve; not its Grand Total: the owner's ruling of 23 Dec 2026) is the XIRR of the pooled IRR-file flows of",
    ].join('\n'),
    to: [
      "       (a client sheet's asset and product rows and its Grand Total, a SWOT sleeve, a line of the laggards; the Grand Total: the owner's",
      "       brief of 26 Dec 2026, CR-0036) is the XIRR of the pooled IRR-file flows of",
    ].join('\n') },
  { label: "engine block: var A=aM[a]||(aM[a]={inv:0,cmv:0,gl:0,ni:0,im:0,prods:{},hs:[]});",
    from: [
      "        var A=aM[a]||(aM[a]={inv:0,cmv:0,gl:0,ni:0,im:0,wx:0,wb:0,cx:0,cb:0,prods:{},hs:[]});",
    ].join('\n'),
    to: [
      "        var A=aM[a]||(aM[a]={inv:0,cmv:0,gl:0,ni:0,im:0,prods:{},hs:[]});",
    ].join('\n') },
  { label: "engine block: var P=A.prods[p]||(A.prods[p]={inv:0,cmv:0,gl:0,ni:0,im:0,items:[]});",
    from: [
      "        /* KI-006: a blank XIRR / BMXIRR is not 0%: average over the CMV that has a value */",
      "        if(h.xirrFrac!=null){ A.wx+=h.xirrFrac*h.cmvCr; A.cx+=h.cmvCr; }",
      "        if(h.bmxirrFrac!=null){ A.wb+=h.bmxirrFrac*h.cmvCr; A.cb+=h.cmvCr; }",
      "        var P=A.prods[p]||(A.prods[p]={inv:0,cmv:0,gl:0,ni:0,im:0,wx:0,wb:0,cx:0,cb:0,items:[]});",
      "        P.cmv+=h.cmvCr; if(h.invCr!=null){ P.inv+=h.invCr; P.gl+=(h.glCr||0); P.ni++; } else P.im++;",
      "        if(h.xirrFrac!=null){ P.wx+=h.xirrFrac*h.cmvCr; P.cx+=h.cmvCr; }",
      "        if(h.bmxirrFrac!=null){ P.wb+=h.bmxirrFrac*h.cmvCr; P.cb+=h.cmvCr; }",
    ].join('\n'),
    to: [
      "        var P=A.prods[p]||(A.prods[p]={inv:0,cmv:0,gl:0,ni:0,im:0,items:[]});",
      "        P.cmv+=h.cmvCr; if(h.invCr!=null){ P.inv+=h.invCr; P.gl+=(h.glCr||0); P.ni++; } else P.im++;",
    ].join('\n') },
  { label: "engine block: var outRows=[];",
    from: [
      "      var outRows=[]; var gx=0, gb=0, gcx=0, gcb=0, irrNone=0, irrNoRate=0, irrGBlank=false;",
    ].join('\n'),
    to: [
      "      var outRows=[];",
    ].join('\n') },
  { label: "engine block: if(!aM[a])return; var A=aM[a];",
    from: [
      "          if(!aM[a])return; var A=aM[a];",
      "          /* KI-048: the IRR instruments of this client's own holdings in the bucket (client + instrument join),",
      "             plus those placed here by label; null = the client has no IRR transactions (CMV-weighted base-file",
      "             path, as before) */",
    ].join('\n'),
    to: [
      "          if(!aM[a])return; var A=aM[a];",
    ].join('\n') },
  { label: "engine block: xcov:sleeveCov(_va.cov,_va.f), bcov:sleeveCov(_va.bc,_va.b), xwhy:_va.why, bwhy:",
    from: [
      "            xcov:sleeveCov(_va.cov,_va.f), bcov:sleeveCov(_va.bc,_va.b), xwhy:_va.why, bwhy:_va.bwhy});",
      "          gx+=A.wx; gb+=A.wb; gcx+=A.cx; gcb+=A.cb;",
    ].join('\n'),
    to: [
      "            xcov:sleeveCov(_va.cov,_va.f), bcov:sleeveCov(_va.bc,_va.b), xwhy:_va.why, bwhy:_va.bwhy});",
    ].join('\n') },
  { label: "engine block: /* CR-0036 (the owner's brief of 26 Dec 2026): the Grand Total by the same rule:",
    from: [
      "      /* CR-0028 round 3 (the owner's ruling of 23 Dec 2026, \"Keep the Grand Total as it is today\"): the client's figure over all",
      "         its transactions; with none, the holdings' figures averaged by market value */",
      "      var _vg=irrCli(cn);",
    ].join('\n'),
    to: [
      "      /* CR-0036 (the owner's brief of 26 Dec 2026): the Grand Total by the same rule: the pooled transactions of the client's holdings */",
      "      var _vg=sleeveXirr(C2.rows); _sNote(\"Grand Total\",_vg);",
    ].join('\n') },
  { label: "engine block: alloc:100, xirr:_vg.f!=null?_vg.f*100:null, bmxirr:_vg.b!=null?_vg.b*100:null,",
    from: [
      "        alloc:100, xirr:_vg?(_vg.f!=null?_vg.f*100:null):(gcx?gx/gcx*100:null), bmxirr:_vg?(_vg.b!=null?_vg.b*100:null):(gcb?gb/gcb*100:null),",
      "        xcov:_vg?null:(ctot?gcx/ctot*100:null), bcov:_vg?null:(ctot?gcb/ctot*100:null)});",
      "      if(_vg&&(_vg.f==null||_vg.b==null)) irrGBlank=true;",
    ].join('\n'),
    to: [
      "        alloc:100, xirr:_vg.f!=null?_vg.f*100:null, bmxirr:_vg.b!=null?_vg.b*100:null,",
      "        xcov:sleeveCov(_vg.cov,_vg.f), bcov:sleeveCov(_vg.bc,_vg.b), xwhy:_vg.why, bwhy:_vg.bwhy});",
    ].join('\n') },
  { label: "engine block: var _fg=C2.rows.filter(function(h){ return h.folioGap; }).length;",
    from: [
      "      /* round 3: with no IRR file, what the Grand Total is beside rows that need one; KI-006 (a blank, a footnote and a count):",
      "         how many holdings an averaged Grand Total leaves out */",
      "      if(!IRRO&&_cn.length) _cn.push(\"The Grand Total is the holdings' figures averaged by market value.\");",
      "      var _gr=outRows[outRows.length-1];",
      "      if((_gr.xcov!=null&&_gr.xcov<99.995)||(_gr.bcov!=null&&_gr.bcov<99.995)){",
      "        var _nx=C2.rows.filter(function(h){return h.xirrFrac==null;}).length, _nb=C2.rows.filter(function(h){return h.bmxirrFrac==null;}).length;",
      "        var _fx=function(v){ return (Math.round(v*100)/100).toFixed(2); };",
      "        _cn.push(\"\u2020 The Grand Total averages only holdings with a value: \"+_nx+\" without XIRR (\"+_fx(ctot?gcx/ctot*100:0)+\"% of CMV covered), \"+_nb+\" without BMXIRR (\"+_fx(ctot?gcb/ctot*100:0)+\"%).\");",
      "      }",
    ].join('\n'),
    to: [
      "      var _fg=C2.rows.filter(function(h){ return h.folioGap; }).length;",
      "      if(_fg) _cn.push(_fg+\" holding\"+(_fg>1?\"s have\":\" has\")+\" no XIRR or BMXIRR: \"+(_fg>1?\"their\":\"its\")+\" folios do not all state the same one, and there are no transactions to pool.\");",
    ].join('\n') },
  { label: "engine block: if(!irrCli(cn)){ var _jr=irrJoinOf(cn); irrNote=(_jr&&_jr.how===\"refused\")?(\"\u00a7 N",
    from: [
      "        if(!irrCli(cn)){ var _jr=irrJoinOf(cn); irrNote=(_jr&&_jr.how===\"refused\")?(\"\u00a7 Not joined to a client in the IRR file: \"+_jr.why+\". Each holding's XIRR/BMXIRR is the base file's; the Grand Total averages them by market value.\"):\"\u00a7 No transactions for this client in the IRR file: each holding's XIRR/BMXIRR is the base file's; the Grand Total averages them by market value.\"; }   /* KI-032, CR-0028 */",
    ].join('\n'),
    to: [
      "        if(!irrCli(cn)){ var _jr=irrJoinOf(cn); irrNote=(_jr&&_jr.how===\"refused\")?(\"\u00a7 Not joined to a client in the IRR file: \"+_jr.why+\". Each holding's XIRR/BMXIRR is the base file's.\"):\"\u00a7 No transactions for this client in the IRR file: each holding's XIRR/BMXIRR is the base file's.\"; }   /* KI-032, CR-0028 */",
    ].join('\n') },
  { label: "engine block: /* CR-0028: a row pools its holdings' flows only; an instrument no holding resol",
    from: [
      "          /* CR-0028: an asset or product row pools its holdings' flows only; an instrument no holding resolves to is in the Grand",
      "             Total (round 3) and is counted here */",
      "          if(_ext) _np.push(_pl(_ext,\"instrument\",\"instruments\")+\" not held or not matched to a holding \"+(_ext>1?\"count\":\"counts\")+\" in the Grand Total and in no asset or product row (\"+unit.m(_x.pIn+_x.uIn)+\" invested, \"+unit.m(_x.pOut+_x.uOut)+\" redeemed or closing value)\");",
      "          if(_x.benchOnly) _np.push(_x.benchOnly+\" benchmark series with no fund transactions \"+(_x.benchOnly>1?\"count\":\"counts\")+\" only in the Grand Total BMXIRR\");",
      "          if(irrGBlank) _np.push(\"Grand Total XIRR or BMXIRR blank: no rate from the client's transactions or benchmark series\");",
    ].join('\n'),
    to: [
      "          /* CR-0028: a row pools its holdings' flows only; an instrument no holding resolves to is in no row and is counted here",
      "             (the Fund IRR sheet keeps it, since inception) */",
      "          if(_ext) _np.push(_pl(_ext,\"instrument\",\"instruments\")+\" not held or not matched to a holding \"+(_ext>1?\"are\":\"is\")+\" in no row (\"+unit.m(_x.pIn+_x.uIn)+\" invested, \"+unit.m(_x.pOut+_x.uOut)+\" redeemed or closing value)\");",
      "          if(_x.benchOnly) _np.push(_x.benchOnly+\" benchmark series with no fund transactions \"+(_x.benchOnly>1?\"are\":\"is\")+\" in no row\");",
    ].join('\n') },
  { label: "engine block: if(_nn) _np.push(_pl(_nn,\"holding\",\"holdings\")+\" whose XIRR or BMXIRR cannot be ",
    from: [
      "          if(_nn) _np.push(_pl(_nn,\"holding\",\"holdings\")+\" whose XIRR or BMXIRR cannot be computed from \"+(_nn>1?\"their\":\"its\")+\" transactions or benchmark series, left blank\");",
      "          /* round 3: said wherever the Grand Total can differ from the rows above it */",
      "          if(_np.length||_cn.length) _np.unshift(\"the Grand Total is over all of the client's transactions\");",
    ].join('\n'),
    to: [
      "          if(_nn) _np.push(_pl(_nn,\"holding\",\"holdings\")+\" whose XIRR or BMXIRR cannot be computed from \"+(_nn>1?\"their\":\"its\")+\" transactions or benchmark series, left blank\");",
    ].join('\n') },
  { label: "engine block: /* CR-0036: the AI Analyst's positions of several holdings: the XIRR of their po",
    from: [
      "      SW.threats.push(\"On a Fund IRR basis, \"+contribLag.drags.length+\" holding\"+(contribLag.drags.length>1?\"s are\":\" is\")+\" making a negative weighted contribution to portfolio IRR (e.g. \"+irrTop.join(\", \")+\"); these positions are dragging overall returns and warrant review.\");",
      "    }",
      "",
    ].join('\n'),
    to: [
      "      SW.threats.push(\"On a Fund IRR basis, \"+contribLag.drags.length+\" holding\"+(contribLag.drags.length>1?\"s are\":\" is\")+\" making a negative weighted contribution to portfolio IRR (e.g. \"+irrTop.join(\", \")+\"); these positions are dragging overall returns and warrant review.\");",
      "    }",
      "",
      "    /* CR-0036: the AI Analyst's positions of several holdings: the XIRR of their pooled transactions, by position */",
      "    var pooledXirr={}; (function(){ if(!IRRO) return; var g={}; rows.forEach(function(h){ var k=h.perfKey||h.name; (g[k]||(g[k]=[])).push(h); });",
      "      Object.keys(g).forEach(function(k){ if(g[k].length>1){ var s=sleeveXirr(g[k]); pooledXirr[k]={f:s.f,b:s.b}; } }); })();",
    ].join('\n') },
  { label: "engine block: holdings:rows, pooledXirr:pooledXirr, unmatched:unmatched,",
    from: [
      "      holdings:rows, unmatched:unmatched,",
    ].join('\n'),
    to: [
      "      holdings:rows, pooledXirr:pooledXirr, unmatched:unmatched,",
    ].join('\n') },
  { label: "engine block: _clients: {}, _plans: {}, _x: [], _b: [] };",
    from: [
      "                         _clients: {}, _plans: {}, _xw: 0, _xd: 0, _bw: 0, _bd: 0 };",
    ].join('\n'),
    to: [
      "                         _clients: {}, _plans: {}, _x: [], _b: [] };",
    ].join('\n') },
  { label: "engine block: g._x.push(h.xirrFrac); g._b.push(h.bmxirrFrac);",
    from: [
      "      /* CMV-weighted: an approximation, labelled as one wherever shown */",
      "      if (h.xirrFrac != null){ g._xw += h.xirrFrac * (h.cmvCr || 0); g._xd += (h.cmvCr || 0); }",
      "      if (h.bmxirrFrac != null){ g._bw += h.bmxirrFrac * (h.cmvCr || 0); g._bd += (h.cmvCr || 0); }",
    ].join('\n'),
    to: [
      "      g._x.push(h.xirrFrac); g._b.push(h.bmxirrFrac);",
    ].join('\n') },
  { label: "engine block: /* CR-0036: a position of several holdings has the XIRR of their pooled transact",
    from: [
      "      if ((h.cmvCr || 0) > (g.h.cmvCr || 0)) g.h = h;",
      "    });",
    ].join('\n'),
    to: [
      "      if ((h.cmvCr || 0) > (g.h.cmvCr || 0)) g.h = h;",
      "    });",
      "    /* CR-0036: a position of several holdings has the XIRR of their pooled transactions, or the one rate they all state, else none;",
      "       never an average */",
      "    var PX = model.pooledXirr || {};",
      "    function oneRate(xs){ return (xs[0] != null && xs.every(function(x){ return x != null && Math.abs(x - xs[0]) <= 1e-8; })) ? xs[0] : null; }",
    ].join('\n') },
  { label: "engine block: var h = g.h, px = g.members.length > 1 ? PX[g.key] : null;",
    from: [
      "      var h = g.h;",
    ].join('\n'),
    to: [
      "      var h = g.h, px = g.members.length > 1 ? PX[g.key] : null;",
    ].join('\n') },
  { label: "engine block: g.xirrFrac = (px && px.f != null) ? px.f : oneRate(g._x);",
    from: [
      "      g.xirrFrac = g._xd > 0 ? g._xw / g._xd : null;",
      "      g.bmxirrFrac = g._bd > 0 ? g._bw / g._bd : null;",
    ].join('\n'),
    to: [
      "      g.xirrFrac = (px && px.f != null) ? px.f : oneRate(g._x);",
      "      g.bmxirrFrac = (px && px.b != null) ? px.b : oneRate(g._b);",
    ].join('\n') },
  { label: "engine block: delete g._clients; delete g._plans; delete g._x; delete g._b;",
    from: [
      "      delete g._clients; delete g._plans; delete g._xw; delete g._xd; delete g._bw; delete g._bd;",
    ].join('\n'),
    to: [
      "      delete g._clients; delete g._plans; delete g._x; delete g._b;",
    ].join('\n') },
  { label: "exporters: function pc(v,mark,na){ var t=num(v)?(na||\"\u2014\"):(Math.round(v*100)/100).toFixed(2",
    from: [
      "        function pc(v,mark){ var t=num(v)?\"\u2014\":(Math.round(v*100)/100).toFixed(2)+\"%\"+(mark||\"\"); return cell(t,{align:\"right\",fill:{color:fill},color:(!num(v)&&v<0)?C.red:fg,bold:bold}); }",
    ].join('\n'),
    to: [
      "        function pc(v,mark,na){ var t=num(v)?(na||\"\u2014\"):(Math.round(v*100)/100).toFixed(2)+\"%\"+(mark||\"\"); return cell(t,{align:\"right\",fill:{color:fill},color:(!num(v)&&v<0)?C.red:fg,bold:bold}); }",
    ].join('\n') },
  { label: "exporters: if(c.key===\"xirr\") return pc(r.xirr,(r.level!==\"item\"&&r.xcov!=null&&r.xcov<99.9",
    from: [
      "          if(c.key===\"xirr\") return pc(r.xirr,(r.level!==\"item\"&&r.xcov!=null&&r.xcov<99.995)?\"\\u2020\":\"\");   /* KI-006 */",
      "          if(c.key===\"bmxirr\") return pc(r.bmxirr,(r.level!==\"item\"&&r.bcov!=null&&r.bcov<99.995)?\"\\u2020\":\"\");   /* KI-006 */",
    ].join('\n'),
    to: [
      "          if(c.key===\"xirr\") return pc(r.xirr,(r.level!==\"item\"&&r.xcov!=null&&r.xcov<99.995)?\"\\u2020\":\"\",r.level!==\"item\"?\"NA\":\"\");   /* KI-006 */",
      "          if(c.key===\"bmxirr\") return pc(r.bmxirr,(r.level!==\"item\"&&r.bcov!=null&&r.bcov<99.995)?\"\\u2020\":\"\",r.level!==\"item\"?\"NA\":\"\");   /* KI-006 */",
    ].join('\n') },
  { label: "exporters: var _hc=\"*Allocation re-based to \"+cl.name+\"'s portfolio (CMV \"+model.unit.m(cl.",
    from: [
      "      var _hc=\"*Allocation re-based to \"+cl.name+\"'s portfolio (CMV \"+model.unit.m(cl.totalCMV)+\"). \"+(model.irrActive?(\"XIRR/BMXIRR transaction-based (as on \"+model.irrAsOn+\"); an asset or product row of several holdings is the XIRR of their pooled transactions.\"):\"XIRR/BMXIRR: each holding's is the base file's; an asset or product row of several holdings needs the IRR file's transactions; the Grand Total is CMV-weighted.\")+\" Portfolio as on \"+model.meta.asOnDate+\".\";",
    ].join('\n'),
    to: [
      "      var _hc=\"*Allocation re-based to \"+cl.name+\"'s portfolio (CMV \"+model.unit.m(cl.totalCMV)+\"). \"+(model.irrActive?(\"XIRR/BMXIRR transaction-based (as on \"+model.irrAsOn+\"); a row of several holdings, the Grand Total included, is the XIRR of their pooled transactions, NA below 90% cover.\"):\"XIRR/BMXIRR: each holding's is the base file's; a row of several holdings, the Grand Total included, needs the IRR file's transactions and is NA without them.\")+\" Portfolio as on \"+model.meta.asOnDate+\".\";",
    ].join('\n') },
  { label: "exporters: cl.rows.forEach(function(r){ ch.push([(r.level===\"item\"?\" \":\"\")+r.label,r.dist||",
    from: [
      "      cl.rows.forEach(function(r){ ch.push([(r.level===\"item\"?\"   \":\"\")+r.label,r.dist||\"\",(r.level===\"item\"?(r.pdate||\"\"):\"\"),r.inv==null?\"\u2014\":model.unit.v(r.inv),model.unit.v(r.cmv),r.gl==null?\"\u2014\":model.unit.v(r.gl),r.alloc,r.xirr,r.bmxirr]); });",
    ].join('\n'),
    to: [
      "      cl.rows.forEach(function(r){ ch.push([(r.level===\"item\"?\"   \":\"\")+r.label,r.dist||\"\",(r.level===\"item\"?(r.pdate||\"\"):\"\"),r.inv==null?\"\u2014\":model.unit.v(r.inv),model.unit.v(r.cmv),r.gl==null?\"\u2014\":model.unit.v(r.gl),r.alloc,(r.xirr==null&&r.level!==\"item\")?\"NA\":r.xirr,(r.bmxirr==null&&r.level!==\"item\")?\"NA\":r.bmxirr]); });",
    ].join('\n') },
  { label: "page script: if(c.key==='xirr') return '<td>'+((r.level!=='item'&&r.xirr==null)?'NA':pe(r.xir",
    from: [
      "          if(c.key==='xirr') return '<td>'+pe(r.xirr)+((r.level!=='item'&&r.xirr!=null&&r.xcov!=null&&r.xcov<99.995)?'\\u2020':'')+'</td>';   /* KI-006 */",
      "          if(c.key==='bmxirr') return '<td>'+pe(r.bmxirr)+((r.level!=='item'&&r.bmxirr!=null&&r.bcov!=null&&r.bcov<99.995)?'\\u2020':'')+'</td>';   /* KI-006 */",
    ].join('\n'),
    to: [
      "          if(c.key==='xirr') return '<td>'+((r.level!=='item'&&r.xirr==null)?'NA':pe(r.xirr))+((r.level!=='item'&&r.xirr!=null&&r.xcov!=null&&r.xcov<99.995)?'\\u2020':'')+'</td>';   /* KI-006 */",
      "          if(c.key==='bmxirr') return '<td>'+((r.level!=='item'&&r.bmxirr==null)?'NA':pe(r.bmxirr))+((r.level!=='item'&&r.bmxirr!=null&&r.bcov!=null&&r.bcov<99.995)?'\\u2020':'')+'</td>';   /* KI-006 */",
    ].join('\n') },
  { label: "page script: html+='<div class=\"card\"><h3>Portfolio Holdings \u2014 '+cl.name+'</h3><div class=\"su",
    from: [
      "      html+='<div class=\"card\"><h3>Portfolio Holdings \u2014 '+cl.name+'</h3><div class=\"sub\">Allocation re-based to this client (CMV '+model.unit.m(cl.totalCMV)+'). '+(model.irrActive?('XIRR/BMXIRR transaction-based (as on '+model.irrAsOn+'); an asset or product row of several holdings is the XIRR of their pooled transactions.'):'XIRR/BMXIRR: each holding\\'s is the base file\\'s; an asset or product row of several holdings needs the IRR file\\'s transactions; the Grand Total is CMV-weighted.')+(cl.covNote?' '+cl.covNote:'')+(cl.invNote?' '+cl.invNote:'')+(cl.irrNote?' '+cl.irrNote:'')+'</div>'+   /* KI-006, KI-007, KI-048: engine text, numbers only */",
    ].join('\n'),
    to: [
      "      html+='<div class=\"card\"><h3>Portfolio Holdings \u2014 '+cl.name+'</h3><div class=\"sub\">Allocation re-based to this client (CMV '+model.unit.m(cl.totalCMV)+'). '+(model.irrActive?('XIRR/BMXIRR transaction-based (as on '+model.irrAsOn+'); a row of several holdings, the Grand Total included, is the XIRR of their pooled transactions, NA below 90% cover.'):'XIRR/BMXIRR: each holding\\'s is the base file\\'s; a row of several holdings, the Grand Total included, needs the IRR file\\'s transactions and is NA without them.')+(cl.covNote?' '+cl.covNote:'')+(cl.invNote?' '+cl.invNote:'')+(cl.irrNote?' '+cl.irrNote:'')+'</div>'+   /* KI-006, KI-007, KI-048: engine text, numbers only */",
    ].join('\n') },
]);
