/* ============================================================================
   2026-12-31 - W-316 (CR-0085): the asset, product and Grand Total rows of a client's holdings show the base file's XIRR and BMXIRR
   averaged by market value where the transactions give no figure.

   The owner, 31 Dec 2026: "if no cashflow statement is shared, then do a sumproduct average of Xirr and Bmxirr mentioned in the base file
   and if cashflow statement is shared then calculate". It is the page's own rule before CR-0028 (the parent of 19390b9e: wx/cx and wb/cb of
   an asset and a product, gx/gcx and gb/gcb of the Grand Total), back for these rows only. The pooled transactions come first, unchanged.
   An average is marked (w); a share of the value under the whole has the dagger, as it had then (KI-006).

   Unchanged: each holding's row, the Fund IRR page, the AI Analyst and every sentence that ranks asset classes by XIRR: they read sleeveXirr.

   Anchored, each exactly once; a second run writes nothing.

     node tools/patches/2026-12-31-w316-weighted-base-xirr.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');
const R = String.raw;

applyPatch('W-316 (CR-0085): the totals of a client\'s holdings, the base file\'s XIRR averaged by market value', [
  { label: 'engine: a total row, the transactions first, else the average',
    from: '    /* CR-0036 (item 8): a total of the Fund IRR sheet (portfolio, client, asset, product) whose holdings have transactions for under\n',
    to: R`    /* CR-0085 (the owner, 31 Dec 2026: "do a sumproduct average of Xirr and Bmxirr mentioned in the base file"): an asset, product or Grand
       Total row of a client's holdings: the transactions' figure (sleeveXirr); where they give none, sum(XIRR x market value) / sum(market
       value) over what has an XIRR, the BMXIRR the same way over what has one, each side its own share: the page's rule before CR-0028. A
       holding the transactions reach counts with the XIRR they give it, any other with each of its rows in the base file. A market value of
       zero or less has no weight. xavg, bavg: the side is an average; awhy: why it is not the transactions'. Read by the client's table,
       slide and sheet only: the Fund IRR page, the AI Analyst and a sentence that ranks asset classes read sleeveXirr. */
    function totalXirr(hs){
      var s=sleeveXirr(hs); if(s.f!=null&&s.b!=null) return s;
      var L=[], tot=0; hs.forEach(function(h){ (!irrInstr(h)&&h.folioLines||[h]).forEach(function(l){ L.push(l); tot+=Math.abs(sleevePaisa(l.cmvCr||0)); }); });
      var avg=function(k){ var w=0,c=0; L.forEach(function(l){ var v=sleevePaisa(l.cmvCr||0); if(l[k]!=null&&v>0){ w+=l[k]*v; c+=v; } }); return c?{v:w/c,c:c/tot}:null; };
      var x=s.f==null?avg("xirrFrac"):null, b=s.b==null?avg("bmxirrFrac"):null, was=s.one;
      if(x){ s.f=x.v; s.cov=x.c; s.xavg=true; s.awhy=s.why; s.why=null; s.one=false; }
      if(b){ s.b=b.v; s.bc=b.c; s.bavg=true; if(!x) s.awhy=s.bwhy; s.bwhy=null; s.one=false; }
      if(was&&s.one) return s;
      var none=function(w,what){ var t="no holding on it has "+what; return IRRO&&w?w+", and "+t:t+(IRRO?"":" in the base file"); };
      if(s.f==null&&s.b==null) s.why=s.bwhy=none(s.why,"an XIRR or a BMXIRR"); else if(s.f==null) s.why=none(s.why,"an XIRR"); else if(s.b==null) s.bwhy=none(s.bwhy,"a BMXIRR");
      return s;
    }

    /* CR-0036 (item 8): a total of the Fund IRR sheet (portfolio, client, asset, product) whose holdings have transactions for under
` },

  { label: 'engine: the notes of a total row',
    from: R`      var _sNote=function(lab,s){ if(s.one) return;
        /* round 2: the benchmark side named apart only when its share differs from the XIRR's */
        var _xp=(s.f!=null&&s.cov!=null&&s.cov<1)?sleevePct(s.cov,true):null, _bp=(s.b!=null&&s.bc!=null&&s.bc<1)?sleevePct(s.bc,true):null;
        if(_xp!=null) _sv.push(lab+" on "+_xp+" of its value"+((_bp!=null&&_bp!==_xp)?(" (BMXIRR on "+_bp+")"):""));
        else if(_bp!=null) _sv.push(lab+" BMXIRR on "+_bp+" of its value");
        if(s.f==null){ if(!_sn[s.why]){ _sn[s.why]=[]; _snO.push(s.why); } _sn[s.why].push(lab); }
`,
    to: R`      var _aS=[], _aW={}, _aWO=[], _aN=0, _sx={}, _sxO=[];   /* CR-0085: averages on part of their value; why a row is one; how many; no XIRR but a BMXIRR */
      var _aPct=function(c){ return c<0.01?"under 1%":Math.min(99,Math.floor(c*100+1e-9))+"%"; };
      var _sNote=function(lab,s){ if(s.one) return;
        /* round 2: the benchmark side named apart only when its share differs from the XIRR's */
        var _xp=(s.f!=null&&!s.xavg&&s.cov!=null&&s.cov<1)?sleevePct(s.cov,true):null, _bp=(s.b!=null&&!s.bavg&&s.bc!=null&&s.bc<1)?sleevePct(s.bc,true):null;
        if(_xp!=null) _sv.push(lab+" on "+_xp+" of its value"+((_bp!=null&&_bp!==_xp)?(" (BMXIRR on "+_bp+")"):""));
        else if(_bp!=null) _sv.push(lab+" BMXIRR on "+_bp+" of its value");
        if(s.xavg||s.bavg){ _aN++; var _ax=(s.xavg&&s.cov<1)?_aPct(s.cov):null, _ab=(s.bavg&&s.bc<1)?_aPct(s.bc):null;
          if(_ax!=null) _aS.push(lab+" on "+_ax+((s.bavg&&_ab!==_ax)?" (BMXIRR on "+(_ab||"100%")+")":"")); else if(_ab!=null) _aS.push(lab+" BMXIRR on "+_ab);
          if(s.awhy){ if(!_aW[s.awhy]){ _aW[s.awhy]=[]; _aWO.push(s.awhy); } _aW[s.awhy].push(lab+(s.xavg?"":" (BMXIRR only)")); } }
        if(s.f==null&&s.b!=null){ if(!_sx[s.why]){ _sx[s.why]=[]; _sxO.push(s.why); } _sx[s.why].push(lab); }
        else if(s.f==null){ if(!_sn[s.why]){ _sn[s.why]=[]; _snO.push(s.why); } _sn[s.why].push(lab); }
` },
  { label: 'engine: an asset row', from: 'var _va=sleeveXirr(A.hs); _sNote(a,_va);   /* CR-0028 */', to: 'var _va=totalXirr(A.hs); _sNote(a,_va);   /* CR-0028, CR-0085 */' },
  { label: 'engine: an asset row, its marks', from: 'xwhy:_va.why, bwhy:_va.bwhy});', to: 'xwhy:_va.why, bwhy:_va.bwhy, xavg:!!_va.xavg, bavg:!!_va.bavg});' },
  { label: 'engine: a product row', from: 'var _vp=sleeveXirr(P.items); _sNote(a+" / "+p,_vp);   /* CR-0028 */', to: 'var _vp=totalXirr(P.items); _sNote(a+" / "+p,_vp);   /* CR-0028, CR-0085 */' },
  { label: 'engine: a product row, its marks', from: 'xwhy:_vp.why, bwhy:_vp.bwhy});', to: 'xwhy:_vp.why, bwhy:_vp.bwhy, xavg:!!_vp.xavg, bavg:!!_vp.bavg});' },
  { label: 'engine: the Grand Total', from: 'var _vg=sleeveXirr(C2.rows); _sNote("Grand Total",_vg);', to: 'var _vg=totalXirr(C2.rows); _sNote("Grand Total",_vg);   /* CR-0085 */' },
  { label: 'engine: the Grand Total, its marks', from: 'xwhy:_vg.why, bwhy:_vg.bwhy});', to: 'xwhy:_vg.why, bwhy:_vg.bwhy, xavg:!!_vg.xavg, bavg:!!_vg.bavg});' },
  { label: 'engine: the client\'s note',
    from: R`      _snO.forEach(function(w){ _cn.push("XIRR/BMXIRR not available for "+_sn[w].join(", ")+": "+w+"."); });
`,
    to: R`      /* CR-0085: what (w) means, the part of the value an average stands on and, for a client with transactions, why it is one */
      if(_aN){ var _on=!!irrCli(cn);
        _cn.push("w: weighted by market value, from "+(_on?"the XIRR of each holding: its transactions' where they give one, else the base file's XIRR":"the base file's XIRR")+"; BMXIRR the same way."+(_on&&_aWO.length?" Not calculated from transactions for "+_aWO.map(function(w){ return _aW[w].join(", ")+": "+w; }).join("; ")+".":""));
        if(_aS.length) _cn.push("† w averages only what has a figure: "+_aS.join("; ")+" of its value."); }
      _snO.forEach(function(w){ _cn.push("XIRR/BMXIRR not available for "+_sn[w].join(", ")+": "+w+"."); });
      _sxO.forEach(function(w){ _cn.push("XIRR not available for "+_sx[w].join(", ")+": "+w+"."); });
` },
  { label: 'engine: the sleeve rule says where averages stand',
    from: 'instrument no holding resolves to are in no row (the Fund IRR sheet keeps them, since inception). Never a\n       CMV-weighted average of the holdings\' figures. */\n    var SLEEVE_MIN=0.9;',
    to: 'instrument no holding resolves to are in no row (the Fund IRR sheet keeps them, since inception). Never a\n       CMV-weighted average of the holdings\' figures: that is totalXirr\'s, for a client\'s total rows only (CR-0085). */\n    var SLEEVE_MIN=0.9;' },

  { label: 'slide: the XIRR of a row, its marks', from: 'return pc(r.xirr,r.mark?" ("+r.mark+")":(r.level!=="item"&&r.xcov!=null&&r.xcov<99.995)?"\\u2020":"",', to: 'return pc(r.xirr,(r.mark?" ("+r.mark+")":r.xavg?" (w)":"")+((r.level!=="item"&&r.xcov!=null&&r.xcov<99.995)?"\\u2020":""),' },
  { label: 'slide: the BMXIRR of a row, its marks', from: 'return pc(r.bmxirr,(r.level!=="item"&&r.bcov!=null&&r.bcov<99.995)?"\\u2020":"",', to: 'return pc(r.bmxirr,(r.bavg?" (w)":"")+((r.level!=="item"&&r.bcov!=null&&r.bcov<99.995)?"\\u2020":""),' },
  { label: 'slide: the caption, with a cash flow report',
    from: '"); a row of several holdings, the Grand Total included, is the XIRR of their pooled transactions, NA below 90% cover."):"XIRR/BMXIRR: each',
    to: '"); a row of several holdings, the Grand Total included, is the XIRR of their pooled transactions, an average (w) below 90% cover."):"XIRR/BMXIRR: each' },
  { label: 'slide: the caption, base file alone',
    from: 'the Grand Total included, needs the IRR file\'s transactions and is NA without them.")+" Portfolio as on "',
    to: 'the Grand Total included, is their average weighted by market value (w).")+" Portfolio as on "' },
  { label: 'workbook: the marks beside a row\'s name',
    from: '(r.level==="item"?"   ":"")+r.label+(r.mark?" ("+r.mark+")":""),r.dist||""',
    to: '(r.level==="item"?"   ":"")+r.label+(r.mark?" ("+r.mark+")":"")+(!(r.xavg||r.bavg)?"":(r.xavg||r.xirr==null)&&(r.bavg||r.bmxirr==null)?" (w)":r.xavg?" (XIRR: w)":" (BMXIRR: w)"),r.dist||""' },
  { label: 'screen: the XIRR of a row, its marks', from: R`+(r.mark?' ('+r.mark+')':'')+((r.level!=='item'&&r.xirr!=null&&r.xcov!=null`, to: R`+(r.mark?' ('+r.mark+')':'')+(r.xavg?' (w)':'')+((r.level!=='item'&&r.xirr!=null&&r.xcov!=null` },
  { label: 'screen: the BMXIRR of a row, its marks', from: R`'NA':pe(r.bmxirr))+((r.level!=='item'&&r.bmxirr!=null&&r.bcov!=null`, to: R`'NA':pe(r.bmxirr))+(r.bavg?' (w)':'')+((r.level!=='item'&&r.bmxirr!=null&&r.bcov!=null` },
  { label: 'screen: the caption, with a cash flow report',
    from: "'); a row of several holdings, the Grand Total included, is the XIRR of their pooled transactions, NA below 90% cover.'):'XIRR/BMXIRR: each",
    to: "'); a row of several holdings, the Grand Total included, is the XIRR of their pooled transactions, an average (w) below 90% cover.'):'XIRR/BMXIRR: each" },
  { label: 'screen: the caption, base file alone',
    from: "the Grand Total included, needs the IRR file\\'s transactions and is NA without them.')+(cl.covNote",
    to: "the Grand Total included, is their average weighted by market value (w).')+(cl.covNote" },
]);
