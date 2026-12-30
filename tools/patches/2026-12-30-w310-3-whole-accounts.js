/* ============================================================================
   2026-12-30 - W-310 (CR-0080, D535): a change of distributor is no sale.

   One fund held through several distributors: each row took the flows of its own distributor wherever each row's distributor had a
   Closing row. Units that moved from one distributor to another have their purchase under the first and their value under the second,
   so such a row had no XIRR, or one since the move, or an absurd one. Now one function, irrOwnFlows, says for a fund whether its rows
   take their own flows or share the fund's: every distributor must be a whole account in units, no units that left one may have come to
   another within a week, and no row may end up farther from what the base file states than the fund's own figure. Otherwise the rows
   share the fund's figure, as before CR-0080.

   With it: the day the base file is valued on is read before the cash flow file (nothing between the two places reads it), and the
   status line's check uses the same two readers (irrFileXirr, irrAtBase); its answers are unchanged.

   Anchored, each exactly once; a second run writes nothing. After 2026-12-30-w310-1-irr-join.js.

     node tools/patches/2026-12-30-w310-3-whole-accounts.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');
const R = String.raw;

const DAY_LINES = R`    var _rowsRef=taxRefDate(rows,null,opts.asOnDate), _rowsOn=_rowsRef.date, _rowsOnText=_rowsOn?taxFmtDay(_rowsOn):"";
    var _im=null, _rowsFile=_rowsRef.source==="base", _rowsShort=null;
    rows.forEach(function(h){ if(_im==null&&h.rowsImplied!=null&&!_rowsFile) _im=h.rowsImplied; if(h.rowsShort) _rowsShort=h.rowsShort; });
    if(_im==="several") _rowsOnText=(_rowsOnText||"the portfolio date")+" (the base file's rows imply more than one valuation date)";
    else if(_im!=null){ _rowsFile=true; if(_im!==taxDayNum(_rowsOn)/86400000){ _rowsOn=new Date(_im*86400000); _rowsOnText=taxFmtDay(_rowsOn)+", the valuation date implied by the base file"; } }
`;

applyPatch('W-310 (CR-0080): the rows of a fund take their own distributor\'s flows only where each is a whole account', [
  { label: 'engine: own flows or the fund\'s, one rule',
    from: '  /* CR-0080: the check of the transactions\' XIRR against the base file\'s: points, days between the two files\' dates, names on the line */\n',
    to: R`  /* CR-0080: the rows of a fund that one client holds through several distributors: true = each takes the flows of its own distributor, false = they
     share the fund's. A change of distributor is no sale, and a report writes it in many ways or not at all, so all of this must hold:
       0. every flow names a distributor, and every row one that has a Closing row, no two rows the same;
       1. every distributor, held or sold out, is a whole account: the units bought less the units sold are the units of its Closing rows, within
          IRR_UNITS of the larger of those bought and held. A payout is known by its type and moves no units; any other row without a price: shared;
       2. no units that left one distributor came to another within IRR_MOVE_DAYS, in one row or in several (a sale and an equal purchase
          elsewhere in one week share too);
       3. where the base file states an XIRR for a row, the row's own is no farther from it than the fund's.
     f: the flows by distributor, {d, a, c: a Closing row, px: price, ty: transaction type}; held: the rows; stated(h): what the base file states for a row,
     {lo,hi}, or null; rate(flows,rows): the XIRR of flows, valued as those rows. */
  var IRR_UNITS=0.015, IRR_MOVE_DAYS=7, IRR_PAYOUT=/^\s*(dividend|idcw)\b(?!.*re-?\s?invest)/i;
  function irrOwnFlows(f,held,stated,rate){
    var ds=Object.keys(f), taken=Object.create(null), all=[], left=[], came=[], WEEK=IRR_MOVE_DAYS*86400000, same=function(a,b,of){ return Math.abs(a-b)<=IRR_UNITS*of+1e-9; };
    if(ds.length<2||f[""]||!held.every(function(h){ var d=irrDist(h.distributor), ok=d&&!taken[d]&&f[d]&&f[d].some(function(t){ return t.c; }); taken[d]=1; return ok; })) return false;
    if(!ds.every(function(d){ var n={in:0,out:0,held:0}, L={in:[],out:[]};
      if(!f[d].every(function(t){ all.push(t); if(!t.c&&IRR_PAYOUT.test(t.ty||"")) return true; if(!(t.px>0)) return false;
        var u=Math.abs(t.a)/t.px, w=t.c?"held":(t.a<0?"in":"out"); n[w]+=u; if(u&&!t.c) L[w].push({d:+t.d,u:u}); return true; })) return false;
      [L.out,L.in].forEach(function(r,k){ r.sort(function(x,y){ return x.d-y.d||y.u-x.u; });   /* the units of every run of rows within a week, one row alone included; on one day the larger first */
        r.forEach(function(x,i){ for(var u=0,j=i;j<r.length&&r[j].d-x.d<=WEEK;j++){ u+=r[j].u; (k?came:left).push({at:d,from:x.d,to:r[j].d,u:u}); } }); });
      return same(n.in-n.out,n.held,Math.max(n.in,n.held)); })) return false;
    if(left.some(function(o){ return came.some(function(i){ return o.at!==i.at&&Math.max(o.to,i.to)-Math.min(o.from,i.from)<=WEEK&&same(o.u,i.u,Math.max(o.u,i.u)); }); })) return false;
    var far=function(h,v){ var s=stated(h); return !s?0:(v==null?Infinity:Math.max(s.lo-v,v-s.hi,0)); }, fund=rate(all,held);
    return held.every(function(h){ var own=far(h,rate(f[irrDist(h.distributor)],[h])); return own<Infinity&&own<=far(h,fund)+1e-4; });
  }
  /* CR-0080: what the base file states as the XIRR of a holding's rows, from the lowest to the highest; a row under a year that states its absolute return:
     the XIRR of its own date and values (ann); on: the day the base file is valued on. null: it states none */
  function irrDay(d){ var n=taxDayNum(d); return n==null?null:n/86400000; }
  function irrFileXirr(h,on){ var o=null, at=function(d,a){ return {d:new Date(d*86400000),a:a}; };
    (h.folioLines||[{xirrFrac:h.fileXirr.x,invR:h.invR,mvR:h.mvR,purchaseDate:h.purchaseDate}]).forEach(function(l){ var x=l.xirrFrac, d=rowsDay(l), f, y; if(x==null) return; o=o||{lo:Infinity,hi:-Infinity,ann:false};
      if(on!=null&&d!=null&&d<on&&on-d<365&&l.invR>0&&l.mvR>0){ f=rowsFit(d,l.invR,l.mvR,x,on); y=f.whole&&!f.year?xirr([at(d,-l.invR),at(on,l.mvR)]):null; if(y!=null){ x=y; o.ann=true; } }
      o.lo=Math.min(o.lo,x); o.hi=Math.max(o.hi,x); });
    return o; }
  /* CR-0080: the XIRR of flows of the report valued as the base file values its rows: the transactions to the day "on" and the rows' value then; to: the report's own closing day */
  function irrAtBase(fl,hs,on,to){ var typed=fl.some(function(x){ return x.c; }), mv=hs.reduce(function(s,h){ return s+(h.mvR||(h.cmvCr||0)*1e7); },0);
    return xirr(fl.filter(function(x){ return !(typed?x.c:(x.a>0&&irrDay(x.d)===to))&&irrDay(x.d)<=on; }).concat([{d:new Date(on*86400000),a:mv}])); }
  /* CR-0080: the check of the transactions' XIRR against the base file's: points, days between the two files' dates, names on the line */
` },

  { label: 'engine: the base file\'s day, read before the cash flow file',
    from: '    /* ---- TRANSACTION-BASED IRR (overrides the base file\'s XIRR when an IRR file is uploaded) ---- */\n',
    to: '    /* CR-0056: the day the base file is valued on: its Valuation Date, else the date its rows imply, else the portfolio date */\n' + DAY_LINES +
      '    /* ---- TRANSACTION-BASED IRR (overrides the base file\'s XIRR when an IRR file is uploaded) ---- */\n' },
  { label: 'engine: the base file\'s day, where it was read',
    from: '    /* CR-0056: a holding no transactions reach takes the XIRR of its own base-file rows (rowsXirr), to the file\'s Valuation Date, else the date its rows imply, else the portfolio date */\n' + DAY_LINES,
    to: '    /* CR-0056: a holding no transactions reach takes the XIRR of its own base-file rows (rowsXirr), to the day the base file is valued on */\n' },

  { label: 'engine: which funds take the flows of their own distributors',
    from: R`      /* CR-0080: one fund through several distributors. Where the file's flows of an instrument carry two or more (_split), each row takes the
         flows of its own, when every row of the instrument names exactly one distributor that has a Closing row there, no two rows the same
         one, and no flow of the instrument on either side is without a distributor; both sides over the same distributor. Otherwise the rows
         share the instrument's flows. */
`,
    to: R`      /* CR-0080: one fund through several distributors (_split): each row takes the flows of its own, both sides over the same distributor, where
         irrOwnFlows says so on the fund's side and no benchmark flow is without a distributor; otherwise the rows share the instrument's flows. */
` },
  { label: 'engine: a flow by distributor carries its price and type',
    from: '(e[d]||(e[d]=[])).push({d:t.d,a:t.a,c:/closing/i.test(t.rtype||"")}); }); return o; }, _fD=_byDist(_F), _bD=_byDist(_B);\n',
    to: '(e[d]||(e[d]=[])).push({d:t.d,a:t.a,c:/closing/i.test(t.rtype||""),px:t.price,ty:t.ttype}); }); return o; }, _fD=_byDist(_F), _bD=_byDist(_B), _on=irrDay(_rowsOn), _to=irrDay(REF.IRR.date);\n' },
  { label: 'engine: the decision for each fund',
    from: R`      Object.keys(_held).forEach(function(k){ var f=_fD[k]||{}, b=_bD[k]||{}, ds=Object.keys(f), seen=Object.create(null); if(ds.length<2||f[""]||b[""]) return;
        if(!_held[k].every(function(h){ var d=irrDist(h.distributor); if(!d||seen[d]||!f[d]||!f[d].some(function(x){ return x.c; })) return false; return (seen[d]=true); })) return;
        _split[k]=ds; ds.forEach(`,
    to: R`      Object.keys(_held).forEach(function(k){ var f=_fD[k]||{}, b=_bD[k]||{}, ds=Object.keys(f);
        if(b[""]||!irrOwnFlows(f,_held[k],function(h){ return irrFileXirr(h,_on); },function(fl,hs){ return _on==null||_to==null||_on===_to?xirr(fl):irrAtBase(fl,hs,_on,_to); })) return;
        _split[k]=ds; ds.forEach(` },

  /* ---- the status line's check, with the same two readers ---- */
  { label: 'engine: the check, its days',
    from: '      var DAY=86400000, dn=function(d){ var n=taxDayNum(d); return n==null?null:n/DAY; }, on=dn(_rowsOn), to=dn(REF.IRR.date), apart=',
    to: '      var on=irrDay(_rowsOn), to=irrDay(REF.IRR.date), apart=' },
  { label: 'engine: the check, a holding against its rows',
    from: R`      rows.forEach(function(h){ var r=irrInstr(h), lo=null, hi=null, ann=false; if(!r||r.f==null) return;
        (h.folioLines||[{xirrFrac:h.fileXirr.x,invR:h.invR,mvR:h.mvR,purchaseDate:h.purchaseDate}]).forEach(function(l){ var x=l.xirrFrac, d=rowsDay(l), f, y; if(x==null) return;
          if(on!=null&&d!=null&&d<on&&on-d<365&&l.invR>0&&l.mvR>0){ f=rowsFit(d,l.invR,l.mvR,x,on); y=f.whole&&!f.year?xirr([{d:new Date(d*DAY),a:-l.invR},{d:new Date(on*DAY),a:l.mvR}]):null; if(y!=null){ x=y; ann=true; } }
          if(lo==null||x<lo) lo=x; if(hi==null||x>hi) hi=x; });
        if(lo==null) return; var gap=Math.max(lo-r.f,r.f-hi); if(!(gap>lim)) return;
        if(apart>0){ var k=irrKey(h), fl=gFi[k], typed=fl.some(function(x){ return x.c; }), mv=0; rows.forEach(function(q){ if(irrKey(q)===k) mv+=q.mvR||(q.cmvCr||0)*1e7; });
          var v=xirr(fl.filter(function(x){ return !(typed?x.c:(x.a>0&&dn(x.d)===to))&&dn(x.d)<=on; }).concat([{d:new Date(on*DAY),a:mv}])); if(v!=null&&v>=lo-lim&&v<=hi+lim) return; }
        out.push(`,
    to: R`      rows.forEach(function(h){ var r=irrInstr(h), s=irrFileXirr(h,on); if(!r||r.f==null||!s) return;
        var gap=Math.max(s.lo-r.f,r.f-s.hi); if(!(gap>lim)) return;
        if(apart>0){ var k=irrKey(h), v=irrAtBase(gFi[k],rows.filter(function(q){ return irrKey(q)===k; }),on,to); if(v!=null&&v>=s.lo-lim&&v<=s.hi+lim) return; }
        out.push(` },
  { label: 'engine: the check, its words',
    from: '" "+pc(r.f)+" against "+pc(lo)+(pc(hi)!==pc(lo)?" to "+pc(hi):"")+(ann?" annualised":"")}); });',
    to: '" "+pc(r.f)+" against "+pc(s.lo)+(pc(s.hi)!==pc(s.lo)?" to "+pc(s.hi):"")+(s.ann?" annualised":"")}); });' },
  { label: 'engine: the rule is public (tests)', from: 'irrNameJoin:irrNameJoin, irrDist:irrDist, assetLabel:assetLabel,', to: 'irrNameJoin:irrNameJoin, irrDist:irrDist, irrOwnFlows:irrOwnFlows, assetLabel:assetLabel,' },
]);
