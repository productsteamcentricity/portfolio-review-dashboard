/* ============================================================================
   2026-12-30 - W-310 (CR-0080): each holding shows the XIRR of its own transactions when a cash flow (IRR) report is loaded.

   1. The join. A holding was matched to an instrument of the cash flow file by matchInstrument, whose normaliser drops the plan and
      option words, so the Growth and the IDCW option of a scheme were one instrument and the first in the file answered for both. Now
      irrNameJoin decides it for all the holdings of a client together: an equal name first (spacing and case aside); a name so taken
      is closed to other holdings; otherwise only an instrument whose stated plan and option agree and whose distinctive words are the
      same; a tie joins nothing. A holding that joins nothing keeps its base-file figure. It is the rule of the new dashboard's
      matcherJoin (app/src/engine/returns/scope.ts, W-143). matchInstrument, the normaliser and every other caller are untouched.
   2. The distributor. Where the file's flows of an instrument carry two or more distributors, each row takes the flows of its own,
      when every row of the instrument names exactly one distributor with a Closing row and no two rows the same one; otherwise the rows
      share the instrument's flows, as before. Both sides (XIRR, BMXIRR) over the same distributors. A total pools the flows of its
      rows, each once; flows of a distributor that no row carries are in no row and are counted in the note. The Fund IRR page's line of
      a fund, and the "client-level XIRR" of a drafted rationale, stay the fund's own figure over all its distributors.
   3. The check. After a cash flow report is loaded, the status line on the screen names the holdings whose XIRR from the transactions
      is more than one point outside what the base file states for their rows. Never on a slide or in the workbook.
   4. A review drawn again after the cash flow file is changed or removed starts from the base file's figures; a holding on one row
      kept the removed file's.
   The tax lots (computeTaxation) match by the exact name already and do not move.

   Anchored, each exactly once; a second run writes nothing.

     node tools/patches/2026-12-30-w310-1-irr-join.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');
const R = String.raw;
const SEP = '"' + '\\' + 'u0001' + '"';   /* the separator as the page's source writes it */

applyPatch('W-310 (CR-0080): each holding shows the XIRR of its own transactions', [
  /* ---- the rule: one named function, and what it reads ---- */
  { label: 'engine: the join of a holding to its instrument',
    from: '  function computeIRRtree(parsed){\n',
    to: R`  /* CR-0080: which instrument of the cash flow file each holding of one client is. The same rule as the new dashboard's matcherJoin
     (app/src/engine/returns/scope.ts, W-143); tests/parity/irr-join.parity.test.ts runs both over generated names. matchInstrument alone
     cannot decide it: its normaliser drops the plan and option words, so the Growth and the IDCW option of a scheme read as one.
     irrNameJoin(hs,names): hs = the client's holdings {name, amc}, names = its instrument names; gives each holding's instrument as
     irrLabel writes it, or null.
       1. An equal name joins (spacing and case aside), every holding of that name.
       2. A name taken in 1 is closed to the others, except to the same fund spelt another way (equal stated features, same words).
       3. Any other holding joins the one open instrument whose stated features agree with its own (plan and payout where both state one;
          option, numbers, Fund of Funds and ISIN), whose distinctive words are the same and that matchInstrument takes. A tie joins nothing.
          A name stating no plan is never read as Direct, nor as Regular where a name of the client's scheme states Direct.
       4. An instrument that holdings of two different names reach in 3 joins neither.
     A holding that joins nothing keeps its base-file figure: never another fund's. */
  function irrLabel(s){ return String(s==null?"":s).replace(/\s+/g," ").trim().toLowerCase(); }
  function irrStated(name){   /* what a name states, read without its ISIN and folio number */
    var n=String(name==null?"":name), isin=/\bIN[EF][A-Z0-9]{4}[0-9]{2}[A-Z0-9]{2}[0-9]\b/gi;
    var c=n.replace(isin," ").replace(/\bfolio(?:\s*no\.?)?\s*[:#]?\s*\d{5,}(?:\/\d+)?\b/gi," ")
      .replace(/\b(idcw|div)\s*-\s*p\b/gi,"$1 payout").replace(/\b(idcw|div)\s*-\s*r\b/gi,"$1 reinvestment");
    var w=" "+ltWords(c)+" ", has=function(x){ return w.indexOf(" "+x+" ")>=0; };
    var d=has("direct")||has("dir"), r=has("regular")||has("reg"), p=has("payout"), v=/ reinvest(ment)? /.test(w);
    return {clean:c, isins:(n.match(isin)||[]).map(function(x){ return x.toUpperCase(); }).sort().join(" "), plan:d===r?null:(d?"direct":"regular"), both:d&&r,
      payout:p===v?null:(p?"payout":"reinvest"), option:ltOption(c), numbers:(c.match(/\d+(?:\.\d+)?/g)||[]).join(" "), fof:/ fund of funds? | fof /.test(w)};
  }
  function irrNameJoin(hs,names){
    var sm=Object.create(null), wm=Object.create(null), cache=Object.create(null), st=function(n){ return sm[n]||(sm[n]=irrStated(n)); };
    var agree=function(a,b){ return !(a.isins&&b.isins&&a.isins!==b.isins)&&!(a.plan&&b.plan&&a.plan!==b.plan)&&!(a.payout&&b.payout&&a.payout!==b.payout)&&
      a.option===b.option&&a.numbers===b.numbers&&a.fof===b.fof; };
    /* the distinctive words: not the long IDCW phrase, the house (the holding's AMC), nor fund, mutual, dir, gr */
    var words=function(n,amc){ var k=n+"\n"+amc; if(wm[k]!=null) return wm[k]; var no=Object.create(null);
      normalize(amc).concat(["fund","mutual","dir","gr"]).forEach(function(t){ no[t]=1; });
      return (wm[k]=normalize(st(n).clean.replace(/income\s+distribution\s+cum\s+capital\s+withdrawal/gi," ")).filter(function(t){ if(no[t]) return false; no[t]=1; return true; }).sort().join(" ")); };
    names=names.filter(function(n){ return irrLabel(n)!==""; });
    var inFile=Object.create(null), by=Object.create(null), rest=[], picks=Object.create(null);
    names.forEach(function(n){ inFile[irrLabel(n)]=1; });
    var out=hs.map(function(h,i){ var l=irrLabel(h.name); if(!inFile[l]){ rest.push(i); return null; } (by[l]||(by[l]=[])).push(h.name); return l; });
    rest.forEach(function(i){ var h=hs[i], amc=String(h.amc||""), me=st(h.name), mine=words(h.name,amc);
      var open=function(n){ var b=by[irrLabel(n)]; return !b||(!me.both&&b.some(function(o){ var s=st(o); return !s.both&&agree(s,me)&&s.plan===me.plan&&s.payout===me.payout&&words(o,amc)===mine; })); };
      var cands=names.filter(function(n){ return open(n)&&agree(me,st(n)); });
      var kept=me.both?[]:cands.filter(function(c){ return !st(c).both&&words(c,amc)===mine&&matchInstrument(h.name,amc,[c],cache)===c; });
      if(!kept.length) return;
      var l=irrLabel(kept[0]), key=normalize(kept[0]).join(" "), theirs=st(kept[0]).plan, plan=me.plan||theirs;
      if(kept.some(function(c){ return irrLabel(c)!==l; })||cands.some(function(c){ return irrLabel(c)!==l&&(normalize(c).join(" ")===key||words(c,amc)===mine); })) return;
      if((me.plan===null)!==(theirs===null)&&(plan==="direct"||names.concat(hs.map(function(x){ return x.name; })).some(function(n){ var q=st(n).plan; return q!==null&&q!==plan&&words(n,amc)===mine; }))) return;
      var p=picks[l]||(picks[l]={n:Object.create(null),i:[]}); p.n[irrLabel(h.name)]=1; p.i.push(i); });
    Object.keys(picks).forEach(function(l){ var p=picks[l]; if(Object.keys(p.n).length===1) p.i.forEach(function(i){ out[i]=l; }); });
    return out;
  }
  /* CR-0080: a distributor as the two files write it, without the "(ARN-...)", case, spaces and full stops */
  function irrDist(s){ return String(s==null?"":s).replace(/\(\s*ARN[^)]*\)/gi,"").toUpperCase().replace(/[\s.]+/g,""); }
  /* CR-0080: the check of the transactions' XIRR against the base file's: points, days between the two files' dates, names on the line */
  var IRR_CHECK_POINTS=1, IRR_CHECK_DAYS=31, IRR_CHECK_NAMES=5;
  function computeIRRtree(parsed){
` },

  /* ---- computeReview: from the base file's own figures ---- */
  { label: 'engine: the fund\'s figure over all its distributors, before a file is loaded',
    from: 'irrInstr=function(){return null;}, irrPlace=function(){return null;};   /* irrPlace: KI-048 */',
    to: 'irrInstr=function(){return null;}, irrPlace=function(){return null;}, irrWhole=function(){return null;};   /* irrPlace: KI-048; irrWhole: CR-0080 */' },
  { label: 'engine: a review drawn again starts from the base file\'s figures',
    from: R`    /* CR-0056: a review drawn again (another date, an IRR file set or removed) starts from the file's rows */
    rows.forEach(function(h){ if(!h.folioLines) return; h.xirrFrac=h.folioBase.x;`,
    to: R`    /* CR-0056: a review drawn again (another date, an IRR file set or removed) starts from the file's rows; CR-0080: a holding on one row too
       (fileXirr, its base-file figures, kept at its first review), or it would keep the XIRR of a file since removed or changed */
    rows.forEach(function(h){ if(!h.folioLines){ if(h.fileXirr){ h.xirrFrac=h.fileXirr.x; h.bmxirrFrac=h.fileXirr.b; } else h.fileXirr={x:h.xirrFrac,b:h.bmxirrFrac}; return; } h.xirrFrac=h.folioBase.x;` },

  /* ---- computeReview: the flows by instrument, the join, the distributor ---- */
  { label: 'engine: a flow remembers whether it is a Closing row',
    from: '(g[k]||(g[k]=[])).push({d:x.d,a:x.a}); }); return g; };\n      var mapx=',
    to: '(g[k]||(g[k]=[])).push({d:x.d,a:x.a,c:/closing/i.test(x.rtype||"")}); }); return g; };\n      var mapx=' },
  { label: 'engine: the flows by client and instrument',
    from: R`      var gFi=grp(_F,function(t){return nc(t.client)+"||"+t.instrument;}), gBi=grp(_B,function(t){return nc(t.client)+"||"+t.instrument;});`,
    to: R`      var _ik=function(t){ return nc(t.client)+"||"+irrLabel(t.instrument); };   /* CR-0080: one instrument is one name, spacing and case aside */
      var gFi=grp(_F,_ik), gBi=grp(_B,_ik);` },
  { label: 'engine: the instrument names of a client',
    from: 'var cliList=Object.keys(cliKeys), instrCache={};',
    to: 'var cliList=Object.keys(cliKeys);' },
  { label: 'engine: each holding\'s instrument and distributor',
    from: '      var keyMemo={};\n      var irrKey=function(h){ var mk=String(h.client)+' + SEP + '+h.name+' + SEP + '+(h.amc||""); if(mk in keyMemo) return keyMemo[mk];\n' + R`        var rc=resolveClient(h.client), mi=null;
        if(rc){ var names=instrCache[rc]||(instrCache[rc]=Object.keys(cliInstr[rc])); mi=matchInstrument(h.name,h.amc,names); }
        return (keyMemo[mk]=mi?rc+"||"+mi:null); };
`,
    to: R`      /* CR-0080: irrIns = a holding's instrument, decided for all the holdings of a client together (irrNameJoin); null: it joins none and
         keeps its base-file figure. */
      var _hk=function(h){ return [h.client,h.name,h.amc||"",h.distributor||""].join("\n"); }, _insOf=Object.create(null), _held=Object.create(null), _byCli=Object.create(null);
      rows.forEach(function(h){ var rc=resolveClient(h.client); if(rc) (_byCli[rc]||(_byCli[rc]=[])).push(h); });
      Object.keys(_byCli).forEach(function(rc){ var hs=_byCli[rc]; irrNameJoin(hs,Object.keys(cliInstr[rc])).forEach(function(l,i){ if(l==null) return;
        var k=rc+"||"+l; _insOf[_hk(hs[i])]=k; (_held[k]||(_held[k]=[])).push(hs[i]); }); });
      var irrIns=function(h){ return _insOf[_hk(h)]||null; };
      /* CR-0080: one fund through several distributors. Where the file's flows of an instrument carry two or more (_split), each row takes the
         flows of its own, when every row of the instrument names exactly one distributor that has a Closing row there, no two rows the same
         one, and no flow of the instrument on either side is without a distributor; both sides over the same distributor. Otherwise the rows
         share the instrument's flows. */
      var _split=Object.create(null), _byDist=function(T){ var o=Object.create(null); T.forEach(function(t){ var k=_ik(t); if(!_held[k]) return; var e=o[k]||(o[k]=Object.create(null)), d=irrDist(t.dist);
        (e[d]||(e[d]=[])).push({d:t.d,a:t.a,c:/closing/i.test(t.rtype||"")}); }); return o; }, _fD=_byDist(_F), _bD=_byDist(_B);
      Object.keys(_held).forEach(function(k){ var f=_fD[k]||{}, b=_bD[k]||{}, ds=Object.keys(f), seen=Object.create(null); if(ds.length<2||f[""]||b[""]) return;
        if(!_held[k].every(function(h){ var d=irrDist(h.distributor); if(!d||seen[d]||!f[d]||!f[d].some(function(x){ return x.c; })) return false; return (seen[d]=true); })) return;
        _split[k]=ds; ds.forEach(function(d){ var dk=k+"\n"+d; gFi[dk]=f[d]; if(b[d]) gBi[dk]=b[d]; ciV[dk]={f:xirr(f[d]),b:b[d]?xirr(b[d]):null}; }); });
      /* irrKey = the flows a holding's XIRR is computed from: its instrument's, or its own distributor's of them. irrWhole = {f,b} over every
         distributor of the fund where the rows take their own (a line of the Fund IRR page), else null. */
      var irrKey=function(h){ var k=irrIns(h); return k&&_split[k]?k+"\n"+irrDist(h.distributor):k; };
      irrWhole=function(h){ var k=irrIns(h); return k&&_split[k]?ciV[k]:null; };
` },
  { label: 'engine: the labels of an instrument',
    from: '_F.forEach(function(t){ var k=nc(t.client)+"||"+t.instrument, L=labs[k]',
    to: '_F.forEach(function(t){ var k=_ik(t), L=labs[k]' },
  { label: 'engine: what is in no row (1)',
    from: R`        hs.forEach(function(h){ var k=irrKey(h); if(k) reached[k]=1; });
        var o={a:{},p:{},placed:0,aOnly:0,unplaced:0,pIn:0,pOut:0,uIn:0,uOut:0,benchOnly:0};
        Object.keys(cliInstr[rc]).forEach(function(ins){ var k=rc+"||"+ins; if(reached[k]) return;`,
    to: R`        var own={}, insL={}; hs.forEach(function(h){ var k=irrIns(h); if(k){ reached[k]=1; own[irrKey(h)]=1; } });
        var o={a:{},p:{},placed:0,aOnly:0,unplaced:0,pIn:0,pOut:0,uIn:0,uOut:0,benchOnly:0,dN:0,dIn:0,dOut:0};
        /* CR-0080: the flows of a held fund with a distributor that no row carries */
        Object.keys(reached).forEach(function(k){ (_split[k]||[]).forEach(function(d){ var dk=k+"\n"+d; if(own[dk]) return; o.dN++; gFi[dk].forEach(function(x){ if(x.a<0) o.dIn-=x.a/1e7; else o.dOut+=x.a/1e7; }); }); });
        Object.keys(cliInstr[rc]).forEach(function(ins){ insL[irrLabel(ins)]=1; });
        Object.keys(insL).forEach(function(ins){ var k=rc+"||"+ins; if(reached[k]) return;` },

  /* ---- the check, for the status line on the screen ---- */
  { label: 'engine: the check against the base file\'s XIRRs',
    from: '      h.xirrFrac=r.f; h.bmxirrFrac=r.b; h.rowsXirr=r.kind; delete h.folioGap; delete h.contribRate; });\n',
    to: R`      h.xirrFrac=r.f; h.bmxirrFrac=r.b; h.rowsXirr=r.kind; delete h.folioGap; delete h.contribRate; });
    /* CR-0080: with a cash flow report loaded, the holdings whose XIRR from the transactions is more than IRR_CHECK_POINTS outside what the base file
       states for their rows (lowest to highest), the widest first: for the status line on the screen only, never a slide or the workbook. A row
       under a year that states its absolute return is compared by the XIRR of its own date and values. Two files of different dates must not
       raise it: more than IRR_CHECK_DAYS apart, one sentence says so instead; within them, a difference that is gone when the transactions
       are valued as the base file values them, on its date, is not named. */
    var irrCheck=null;
    if(IRRO) (function(){
      var DAY=86400000, dn=function(d){ var n=taxDayNum(d); return n==null?null:n/DAY; }, on=dn(_rowsOn), to=dn(REF.IRR.date), apart=on!=null&&to!=null?Math.abs(to-on):0;
      var lim=IRR_CHECK_POINTS/100+1e-9, pc=function(v){ return (v*100).toFixed(2)+"%"; }, seen=Object.create(null), out=[];
      if(apart>IRR_CHECK_DAYS){ irrCheck={n:0,text:"The XIRRs of the cash flow report (to "+irrAsOn+") are not checked against the base file's ("+(_rowsFile?"to ":"portfolio date ")+taxFmtDay(_rowsOn)+"): the two dates are more than "+IRR_CHECK_DAYS+" days apart."}; return; }
      rows.forEach(function(h){ seen[h.name]=(seen[h.name]||0)+1; });
      rows.forEach(function(h){ var r=irrInstr(h), lo=null, hi=null, ann=false; if(!r||r.f==null) return;
        (h.folioLines||[{xirrFrac:h.fileXirr.x,invR:h.invR,mvR:h.mvR,purchaseDate:h.purchaseDate}]).forEach(function(l){ var x=l.xirrFrac, d=rowsDay(l), f, y; if(x==null) return;
          if(on!=null&&d!=null&&d<on&&on-d<365&&l.invR>0&&l.mvR>0){ f=rowsFit(d,l.invR,l.mvR,x,on); y=f.whole&&!f.year?xirr([{d:new Date(d*DAY),a:-l.invR},{d:new Date(on*DAY),a:l.mvR}]):null; if(y!=null){ x=y; ann=true; } }
          if(lo==null||x<lo) lo=x; if(hi==null||x>hi) hi=x; });
        if(lo==null) return; var gap=Math.max(lo-r.f,r.f-hi); if(!(gap>lim)) return;
        if(apart>0){ var k=irrKey(h), fl=gFi[k], typed=fl.some(function(x){ return x.c; }), mv=0; rows.forEach(function(q){ if(irrKey(q)===k) mv+=q.mvR||(q.cmvCr||0)*1e7; });
          var v=xirr(fl.filter(function(x){ return !(typed?x.c:(x.a>0&&dn(x.d)===to))&&dn(x.d)<=on; }).concat([{d:new Date(on*DAY),a:mv}])); if(v!=null&&v>=lo-lim&&v<=hi+lim) return; }
        out.push({gap:gap,t:h.name+(seen[h.name]>1?" ("+[h.client,h.distributor].filter(Boolean).join(", ")+")":"")+" "+pc(r.f)+" against "+pc(lo)+(pc(hi)!==pc(lo)?" to "+pc(hi):"")+(ann?" annualised":"")}); });
      if(!out.length) return; out.sort(function(a,b){ return b.gap-a.gap; });
      irrCheck={n:out.length,text:"Check: the XIRR of "+out.length+" holding"+(out.length>1?"s":"")+" differs from the base file's by more than "+IRR_CHECK_POINTS+" point: "+
        out.slice(0,IRR_CHECK_NAMES).map(function(x){ return x.t; }).join("; ")+(out.length>IRR_CHECK_NAMES?"; and "+(out.length-IRR_CHECK_NAMES)+" more":"")+"."};
    })();
` },

  /* ---- the totals ---- */
  { label: 'engine: the pooled XIRR of several rows',
    from: '    function sleeveXirr(hs,evenOne){\n',
    to: '    function sleeveXirr(hs,evenOne,whole){   /* CR-0080: each row\'s own flows once; whole: every distributor\'s of each fund (a line of the Fund IRR page) */\n' },
  { label: 'engine: the flows a row brings to a total',
    from: 'hs.forEach(function(h){ var k=irrKey(h); if(!k||!gFi[k]||!src[k]||!src[k].length) return; withF++;',
    to: 'hs.forEach(function(h){ var k=whole?irrIns(h):irrKey(h); if(!k||!gFi[k]||!src[k]||!src[k].length) return; withF++;' },
  { label: 'engine: the Fund IRR sheet\'s totals, the instruments of a node',
    from: 'at[nc(t.client)+"||"+t.instrument]={a:t.asset||', to: 'at[_ik(t)]={a:t.asset||' },
  { label: 'engine: the Fund IRR sheet\'s totals, a holding\'s instrument',
    from: 'var k=irrKey(h), o=k&&gFi[k]&&gFi[k].length?at[k]:null;', to: 'var k=irrIns(h), o=k&&gFi[k]&&gFi[k].length?at[k]:null;' },

  /* ---- the client's holdings table and its note ---- */
  { label: 'engine: a row knows its fund\'s figure over all its distributors',
    from: 'bmxirr:(h.bmxirrFrac!=null?h.bmxirrFrac*100:null), mark:rowsMark(h.rowsXirr)});   /* CR-0056 */\n',
    to: 'bmxirr:(h.bmxirrFrac!=null?h.bmxirrFrac*100:null), mark:rowsMark(h.rowsXirr)});   /* CR-0056 */\n' +
      '              var _wh=irrWhole(h); if(_wh) outRows[outRows.length-1].whole=_wh;   /* CR-0080 */\n' },
  { label: 'engine: what is in no row (2)',
    from: '          if(_x.benchOnly) _np.push(',
    to: '          if(_x.dN) _np.push("the transactions of "+(_x.dN>1?_x.dN+" distributors":"1 distributor")+" of a held fund that no row carries are in no row ("+unit.m(_x.dIn)+" invested, "+unit.m(_x.dOut)+" redeemed or closing value)");   /* CR-0080 */\n' +
      '          if(_x.benchOnly) _np.push(' },

  /* ---- the Fund IRR page ---- */
  { label: 'engine: a line of the Fund IRR page, its contribution',
    from: 'var rate=h.xirrFrac!=null?h.xirrFrac:h.contribRate;\n',
    to: 'var _wr=irrWhole(h), rate=_wr&&_wr.f!=null?_wr.f:(h.xirrFrac!=null?h.xirrFrac:h.contribRate);   /* CR-0080 */\n' },
  { label: 'engine: a line of the Fund IRR page, its XIRR',
    from: 'if(a.hs.length>1&&IRRO){ var s=sleeveXirr(a.hs); if(s.f!=null) a.f=s.f; if(s.b!=null) a.b=s.b; }\n',
    to: 'if(a.hs.length>1&&IRRO){ var s=sleeveXirr(a.hs,false,true); if(s.f!=null) a.f=s.f; if(s.b!=null) a.b=s.b; }\n' +
      '        var _w1=a.hs.length===1?irrWhole(a.hs[0]):null; if(_w1&&_w1.f!=null){ a.f=_w1.f; a.b=_w1.b; }   /* CR-0080: the fund\'s own figure, over all its distributors */\n' },

  /* ---- what the review gives, and its exports ---- */
  { label: 'engine: the check on the review', from: 'irr:irrTree, irrActive:!!IRRO, irrAsOn:irrAsOn, irrJoin:irrJoinCounts,', to: 'irr:irrTree, irrActive:!!IRRO, irrAsOn:irrAsOn, irrJoin:irrJoinCounts, irrCheck:irrCheck,' },
  { label: 'engine: the join is public (tests)', from: 'rowsShort:rowsShort, assetLabel:assetLabel,', to: 'rowsShort:rowsShort, irrNameJoin:irrNameJoin, irrDist:irrDist, assetLabel:assetLabel,' },

  /* ---- the reader of the cash flow file ---- */
  { label: 'parser: the distributor column, its names',
    from: '    var A_CAT=["CATEGORY","CATEGORY NAME","SCHEME CATEGORY"];\n',
    to: '    var A_CAT=["CATEGORY","CATEGORY NAME","SCHEME CATEGORY"];\n    var A_DIST=["DISTRIBUTOR","DISTRIBUTOR NAME","DISTRIBUTOR_NAME"];   /* CR-0080: one fund through two distributors, each row its own flows */\n' },
  { label: 'parser: the distributor column, where it is', from: 'rt:col(H,A_RTYPE),cat:col(H,A_CAT)};', to: 'rt:col(H,A_RTYPE),cat:col(H,A_CAT),dist:col(H,A_DIST)};' },
  { label: 'parser: the distributor of a flow',
    from: R`          category:ci.cat!=null?String(r[ci.cat]||"").replace(/\s+/g," ").trim():""}); }`,
    to: R`          category:ci.cat!=null?String(r[ci.cat]||"").replace(/\s+/g," ").trim():"",
          dist:ci.dist!=null?String(r[ci.dist]||"").replace(/\s+/g," ").trim():""}); }` },

  /* ---- the screen ---- */
  { label: 'UI: the check on the status line',
    from: '  function loadModel(){\n    if(!currentRows) return;\n',
    to: R`  /* CR-0080: the check of the cash flow report's XIRRs against the base file's (model.irrCheck): this line only, never a slide or the workbook */
  function irrCheckLine(){ var c=model&&model.irrCheck; return c?'<br><span style="color:'+(c.n?'#931621':'#5C3E17')+'">'+String(c.text).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</span>':''; }
  function loadModel(){
    if(!currentRows) return;
` },
  { label: 'UI: the status line of a loaded review',
    from: "' All holdings matched to reference data.')+baseNotes(currentRows),unm>0||baseNotesWarn(currentRows));",
    to: "' All holdings matched to reference data.')+baseNotes(currentRows)+irrCheckLine(),unm>0||baseNotesWarn(currentRows)||!!(model.irrCheck&&model.irrCheck.n));" },
  { label: 'UI: the client-level XIRR of a drafted rationale',
    from: '          (idx[r.label]||(idx[r.label]=[])).push({client:c.name,xirr:r.xirr,bmxirr:r.bmxirr});\n',
    to: R`          if(r.whole){ var at=idx[r.label]||(idx[r.label]=[]), p2=function(v){ return v!=null?v*100:null; };   /* CR-0080: a fund through several distributors: its own figure, once a client */
            if(!at.some(function(x){ return x.client===c.name; })) at.push({client:c.name,xirr:p2(r.whole.f),bmxirr:p2(r.whole.b)}); return; }
          (idx[r.label]||(idx[r.label]=[])).push({client:c.name,xirr:r.xirr,bmxirr:r.bmxirr});
` },
]);
