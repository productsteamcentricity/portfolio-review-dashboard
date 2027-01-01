/* ============================================================================
   2026-12-31 - W-324 (CR-0086), the current page.

   The owner, 31 Dec 2026: "only use asterisk symbol for notes *. Don't use complicated symbols for note making"; "compute xirrs for each
   instrument, entity, category, asset class seperately and if not then use the base file and do a weighted average using sumproduct".

   1. The one mark that points to a note is "*", once, straight after the figure or the name, on every screen, slide and sheet. Gone: the
      dagger, the double dagger, the section sign, (w), (c), (a), d, "**" and "***". Each note opens with "* " and says in words which rows
      it is about; a sentence no mark points to (a caption, a reason for an NA) opens with none. The words are the new dashboard's (W-323).
   2. "XIRR by category" under each client's holdings, on the screen and on that client's sheet: the rule of the other total rows
      (totalXirr, CR-0085) over the holdings of each category of the base file.

   No figure moves. Anchored, each exactly once; a second run writes nothing.

     node tools/patches/2026-12-31-w324-one-asterisk.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');
const R = String.raw;
const DAG = '\u2020', DDAG = '\u2021', SEC = '\u00a7';   /* the marks that go */
const cut = (label, from, to) => ({ label, from, to });
/* a caption no mark points to: it loses its opening "*" */
const caption = (label, from) => ({ label: 'caption: ' + label, from, to: from.replace('*', '') });

applyPatch('W-324 (CR-0086): one symbol for notes, the asterisk; XIRR by category', [
  /* ---- the engine: the notes ---- */
  cut('engine: the note of the figures computed from the base file\'s rows, by name',
    R`  function rowsNote(marks,on){ return [marks.c?"c: XIRR (annualised) computed from the base file's purchase rows, to "+on+".":"",
    marks.a?"a: absolute return (held under one year), and its benchmark the same way, computed from the base file's purchase rows, to "+on+".":""].filter(Boolean).join(" "); }`,
    R`  /* CR-0086: rows: every row of the table, {name, mark, total}; one note for each kind, naming its rows; a long list is "the marked ..." where the
     other kind's rows are named */
  function rowsNote(rows,on,what){
    var items=rows.filter(function(r){ return !r.total; }), n=function(l,x){ return l.filter(function(r){ return r.name===x; }).length; };
    var of=function(k){ var mine=items.filter(function(r){ return r.mark===k; }), o=[]; mine.forEach(function(r){ if(o.indexOf(r.name)<0) o.push(r.name); });
      return o.map(function(x){ var i=n(mine,x), j=n(items,x); return i<j?x+" ("+i+" of "+j+" rows)":x; }).join(", "); };
    var c=of("c"), a=of("a"), two=!!(c&&a), long=(two?"the other marked ":"the marked ")+what;
    if(c.length>60&&c.length>=a.length) c=long; else if(a.length>60) a=long;
    var tail=function(k){ var t=rows.filter(function(r){ return r.total&&r.mark===k; }).map(function(r){ return r.name; }); return t.length?"; the total "+(t.length>1?"rows ":"row ")+t.join(", "):""; };
    return [c?"* XIRR (annualised) computed from the base file's purchase rows, to "+on+": "+c+tail("c")+".":"",
      a?"* Absolute return (held under one year), and its benchmark the same way, computed from the base file's purchase rows, to "+on+": "+a+tail("a")+".":""].filter(Boolean); }`),
  cut('engine: the notes of rows of several holdings, one builder',
    R`      return s;
    }

    /* CR-0036 (item 8): a total of the Fund IRR sheet`,
    R`      return s;
    }
    /* CR-0086: the notes of rows of several holdings. L: {lab: the row's name, s: its totalXirr}; what: the averaged rows in words, where all are; on: the client is in
       the report, where some rows are averages and others are not, so the note names them. The rows shown on part of their value, with the share (CR-0028); the averages, why each is one, and the share it stands on where that
       is not the whole (CR-0085); the rows with no figure, with the reason. */
    function totalNotes(L,what,on){
      var who=[], sv=[], n=0, aS=[], W={}, WO=[], N={}, NO=[], X={}, XO=[], B={}, BO=[], out=[];
      var add=function(o,O,k,lab){ if(!o[k]){ o[k]=[]; O.push(k); } o[k].push(lab); };
      var pct=function(c){ return c<0.01?"under 1%":Math.min(99,Math.floor(c*100+1e-9))+"%"; };
      L.forEach(function(l){ var lab=l.lab, s=l.s; if(s.one) return;
        /* round 2: the benchmark side named apart only when its share differs from the XIRR's */
        var xp=(s.f!=null&&!s.xavg&&s.cov!=null&&s.cov<1)?sleevePct(s.cov,true):null, bp=(s.b!=null&&!s.bavg&&s.bc!=null&&s.bc<1)?sleevePct(s.bc,true):null;
        if(xp!=null) sv.push(lab+(s.bavg?" XIRR":"")+" on "+xp+" of its value"+((bp!=null&&bp!==xp)?(" (BMXIRR on "+bp+")"):""));
        else if(bp!=null) sv.push(lab+" BMXIRR on "+bp+" of its value");
        if(s.xavg||s.bavg){ n++; var w1=lab+((s.xavg||s.f==null)&&(s.bavg||s.b==null)?"":s.xavg?" (XIRR only)":" (BMXIRR only)"); who.push(w1); var ax=(s.xavg&&s.cov<1)?pct(s.cov):null, ab=(s.bavg&&s.bc<1)?pct(s.bc):null;
          if(ax!=null) aS.push(lab+" on "+ax+((s.bavg&&ab!==ax)?" (BMXIRR on "+(ab||"100%")+")":"")); else if(ab!=null) aS.push(lab+" BMXIRR on "+ab);
          if(s.awhy) add(W,WO,s.awhy,w1); }
        if(s.f==null&&s.b!=null) add(X,XO,s.why,lab); else if(s.f==null) add(N,NO,s.why,lab); else if(s.b==null) add(B,BO,s.bwhy,lab); });
      if(sv.length) out.push("* XIRR and BMXIRR of the holdings with transactions only: "+sv.join("; ")+".");
      if(n) out.push("* "+(on?who.join(", "):what)+": "+(on?"averages weighted by market value, from the XIRR of each holding: its transactions' where the report has them, else the base file's XIRR; a holding whose transactions give none is left out; BMXIRR the same way."+
        (WO.length?" Not calculated from transactions for "+WO.map(function(w){ return W[w].join(", ")+": "+w; }).join("; ")+".":""):"XIRR and BMXIRR are averages of the base file's figures, weighted by market value."));
      if(aS.length) out.push("* An average counts only what has a figure: "+aS.join("; ")+" of its value.");
      NO.forEach(function(w){ out.push("XIRR/BMXIRR not available for "+N[w].join(", ")+": "+w+"."); });
      XO.forEach(function(w){ out.push("XIRR not available for "+X[w].join(", ")+": "+w+"."); });
      BO.forEach(function(w){ out.push("BMXIRR not available for "+B[w].join(", ")+": "+w+"."); });
      return out;
    }

    /* CR-0036 (item 8): a total of the Fund IRR sheet`),
  cut('engine: a client\'s total rows, collected for their notes',
    R`      /* CR-0028: rows shown on part of their value, and rows not available by reason, for the client's note */
      var _sv=[], _sn={}, _snO=[], _sb={}, _sbO=[];
      var _aS=[], _aW={}, _aWO=[], _aN=0, _sx={}, _sxO=[];   /* CR-0085: averages on part of their value; why a row is one; how many; no XIRR but a BMXIRR */
      var _aPct=function(c){ return c<0.01?"under 1%":Math.min(99,Math.floor(c*100+1e-9))+"%"; };
      var _sNote=function(lab,s){ if(s.one) return;
        /* round 2: the benchmark side named apart only when its share differs from the XIRR's */
        var _xp=(s.f!=null&&!s.xavg&&s.cov!=null&&s.cov<1)?sleevePct(s.cov,true):null, _bp=(s.b!=null&&!s.bavg&&s.bc!=null&&s.bc<1)?sleevePct(s.bc,true):null;
        if(_xp!=null) _sv.push(lab+(s.bavg?" XIRR":"")+" on "+_xp+" of its value"+((_bp!=null&&_bp!==_xp)?(" (BMXIRR on "+_bp+")"):""));
        else if(_bp!=null) _sv.push(lab+" BMXIRR on "+_bp+" of its value");
        if(s.xavg||s.bavg){ _aN++; var _ax=(s.xavg&&s.cov<1)?_aPct(s.cov):null, _ab=(s.bavg&&s.bc<1)?_aPct(s.bc):null;
          if(_ax!=null) _aS.push(lab+" on "+_ax+((s.bavg&&_ab!==_ax)?" (BMXIRR on "+(_ab||"100%")+")":"")); else if(_ab!=null) _aS.push(lab+" BMXIRR on "+_ab);
          if(s.awhy){ if(!_aW[s.awhy]){ _aW[s.awhy]=[]; _aWO.push(s.awhy); } _aW[s.awhy].push(lab+(s.xavg?"":" (BMXIRR only)")); } }
        if(s.f==null&&s.b!=null){ if(!_sx[s.why]){ _sx[s.why]=[]; _sxO.push(s.why); } _sx[s.why].push(lab); }
        else if(s.f==null){ if(!_sn[s.why]){ _sn[s.why]=[]; _snO.push(s.why); } _sn[s.why].push(lab); }
        else if(s.b==null){ if(!_sb[s.bwhy]){ _sb[s.bwhy]=[]; _sbO.push(s.bwhy); } _sb[s.bwhy].push(lab); } };`,
    R`      var _sL=[], _sNote=function(lab,s){ _sL.push({lab:lab,s:s}); };   /* CR-0028, CR-0085: the total rows, for the client's notes (totalNotes) */
      /* CR-0086: the same rule for each category of the base file, by asset class, then by value: a table of its own, no row of this one */
      var _cats=[], _cL=[], _byCat=function(a,hs){ var g=Object.create(null), o=[];
        hs.forEach(function(h){ var k=ws(h.category)||"Category not given"; if(!g[k]){ g[k]={k:k,cmv:0,hs:[]}; o.push(g[k]); } g[k].cmv+=h.cmvCr; g[k].hs.push(h); });
        o.sort(function(x,y){ return y.cmv-x.cmv; }).forEach(function(c){ var s=totalXirr(c.hs), lab=a+" / "+c.k; _cL.push({lab:lab,s:s});
          _cats.push({asset:a,category:c.k,path:lab,cmv:c.cmv, xirr:s.f!=null?s.f*100:null, bmxirr:s.b!=null?s.b*100:null, xcov:sleeveCov(s.cov,s.f), bcov:sleeveCov(s.bc,s.b),
            xavg:!!s.xavg, bavg:!!s.bavg, mark:c.hs.length===1?rowsMark(c.hs[0].rowsXirr):""}); }); };`),
  cut('engine: each asset class, by category', R`var _va=totalXirr(A.hs); _sNote(a,_va);`, R`var _va=totalXirr(A.hs); _sNote(a,_va); _byCat(a,A.hs);`),
  cut('engine: the notes of a client\'s table',
    R`      if(_sv.length) _cn.push("${DAG} XIRR/BMXIRR of the holdings with transactions only: "+_sv.join("; ")+".");
      /* CR-0085: what (w) means, the part of the value an average stands on and, for a client with transactions, why it is one */
      if(_aN){ var _on=!!irrCli(cn);
        _cn.push("w: weighted by market value, from "+(_on?"the XIRR of each holding: its transactions' where the report has them, else the base file's XIRR; a holding whose transactions give none is left out":"the base file's XIRR")+"; BMXIRR the same way."+(_on&&_aWO.length?" Not calculated from transactions for "+_aWO.map(function(w){ return _aW[w].join(", ")+": "+w; }).join("; ")+".":""));
        if(_aS.length) _cn.push("${DAG} w averages only what has a figure: "+_aS.join("; ")+" of its value."); }
      _snO.forEach(function(w){ _cn.push("XIRR/BMXIRR not available for "+_sn[w].join(", ")+": "+w+"."); });
      _sxO.forEach(function(w){ _cn.push("XIRR not available for "+_sx[w].join(", ")+": "+w+"."); });
      _sbO.forEach(function(w){ _cn.push("BMXIRR not available for "+_sb[w].join(", ")+": "+w+"."); });`,
    R`      var _on=!!irrCli(cn); _cn=totalNotes(_sL,"Total rows",_on);`),
  cut('engine: the marks of a client\'s rows', R`      var _lv={grand:0,asset:1,product:2,item:3}, _mk={};
      outRows.forEach(function(r,i){ if(r.level==="item"){ if(r.mark) _mk[r.mark]=1; return; }`,
    R`      var _lv={grand:0,asset:1,product:2,item:3};
      outRows.forEach(function(r,i){ if(r.level==="item") return;`),
  cut('engine: the notes on figures computed from the rows, and where a mark stands',
    R`      if(_mk.a||_mk.c) _cn.push(rowsNote(_mk,_rowsOnText));
      if(_cn.length) covNote=_cn.join(" ");`,
    R`      /* CR-0086: xnote, bnote, inote: the XIRR, the BMXIRR, the invested value (with the gain and the absolute return) has a note, so a mark */
      var _part=function(v,c){ return v!=null&&c!=null&&c<99.995; }, _marks=function(r){ r.xnote=!!(r.mark||r.xavg||_part(r.xirr,r.xcov)); r.bnote=!!(r.bavg||_part(r.bmxirr,r.bcov)); };
      var _as=null; outRows.forEach(function(r){ _marks(r); r.inote=r.level!=="item"&&r.inv!=null&&!!r.invMissing; }); _cats.forEach(_marks);
      var _rn=rowsNote(outRows.map(function(r){ if(r.level==="asset") _as=r.label; return {name:r.level==="product"?_as+" / "+r.label:r.label, mark:r.mark, total:r.level!=="item"}; }),_rowsOnText,"holdings"); _cn=_cn.concat(_rn);
      if(_cn.length) covNote=_cn.join(" ");
      var _ctn=totalNotes(_cL,"Categories of several holdings",_on).concat(rowsNote(_cats.map(function(c){ return {name:c.path,mark:c.mark}; }),_rowsOnText,"categories"));`),
  cut('engine: the note on a missing invested value, a client\'s', R`"${DDAG} Invested value, gain/loss and absolute return count`, R`"* Invested value, gain/loss and absolute return count`),
  cut('engine: a client not joined', R`"${SEC} Not joined to a client in the IRR file`, R`"Not joined to a client in the IRR file`),
  cut('engine: a client without transactions', R`"${SEC} No transactions for this client`, R`"No transactions for this client`),
  cut('engine: what the transactions include', R`irrNote="${SEC} Transaction-based`, R`irrNote="Transaction-based`),
  cut('engine: a client\'s categories and notes', R`rows:outRows, covNote:covNote, invMissing:C2.im,`, R`rows:outRows, byCategory:{rows:_cats,notes:_ctn}, covNote:covNote, notes:_cn.concat(invNote||[],irrNote||[]), invMissing:C2.im,`),
  cut('engine: the note on a missing invested value, the book\'s', R`("${DDAG} Invested value and gain/loss total`, R`("* Invested value and gain/loss total`),
  cut('engine: the contributors and laggards',
    R`      var _mk={}; contributors.concat(laggards).forEach(function(x){ if(x.mark) _mk[x.mark]=1; });   /* CR-0056 */
      if(_mk.a||_mk.c) note+=" "+rowsNote(_mk,_rowsOnText);`,
    R`      var _rn=rowsNote(contributors.concat(laggards.filter(function(x){ return !contributors.some(function(y){ return y.name===x.name; }); })),_rowsOnText,"figures"); if(_rn.length) note+=" "+_rn.join(" ");   /* CR-0056 */`),

  /* ---- the slides ---- */
  cut('slide: Asset Allocation, invested value', R`"Invested Value"+(model.invMissing?"${DDAG}":"")`, R`"Invested Value"+(model.invMissing?"*":"")`),
  cut('slide: Asset Allocation, gain', R`"Total Gain / Loss"+(model.invMissing?"${DDAG}":"")`, R`"Total Gain / Loss"+(model.invMissing?"*":"")`),
  cut('slide: Asset Allocation, a row', R`cell(model.unit.t(r.inv)+((r.invMissing&&r.inv!=null)?"${DDAG}":"")`, R`cell(model.unit.t(r.inv)+((r.invMissing&&r.inv!=null)?"*":"")`),
  cut('slide: holdings, invested value', R`return mc(r.inv,(r.level!=="item"&&r.invMissing)?"${DDAG}":"");`, R`return mc(r.inv,r.inote?"*":"");`),
  cut('slide: holdings, gain', R`return mc(r.gl,(r.level!=="item"&&r.invMissing)?"${DDAG}":"");`, R`return mc(r.gl,r.inote?"*":"");`),
  cut('slide: holdings, XIRR', R`return pc(r.xirr,(r.mark?" ("+r.mark+")":r.xavg?" (w)":"")+((r.level!=="item"&&r.xcov!=null&&r.xcov<99.995)?"\u2020":""),`, R`return pc(r.xirr,r.xnote?"*":"",`),
  cut('slide: holdings, BMXIRR', R`return pc(r.bmxirr,(r.bavg?" (w)":"")+((r.level!=="item"&&r.bcov!=null&&r.bcov<99.995)?"\u2020":""),`, R`return pc(r.bmxirr,r.bnote?"*":"",`),
  cut('slide: holdings, absolute return', R`(r.gl/r.inv*100):null,(r.level!=="item"&&r.invMissing)?"${DDAG}":"");`, R`(r.gl/r.inv*100):null,r.inote?"*":"");`),
  cut('slide: holdings, the room for the notes', R`the ${DAG}, ${DDAG} and ${SEC} notes can run`, R`the notes can run`),
  cut('slide: holdings, the caption',
    R`var _hc="*Allocation re-based to "+cl.name+"'s portfolio (CMV "+model.unit.m(cl.totalCMV)+"). "+(model.irrActive?("XIRR/BMXIRR transaction-based (as on "+model.irrAsOn+"); a row of several holdings, the Grand Total included, is the XIRR of their pooled transactions, an average (w) below 90% cover."):"XIRR/BMXIRR: each holding's is the base file's; a row of several holdings, the Grand Total included, is their average weighted by market value (w).")`,
    R`var _hc="Allocation re-based to "+cl.name+"'s portfolio (CMV "+model.unit.m(cl.totalCMV)+"). "+(model.irrActive?("XIRR/BMXIRR transaction-based (as on "+model.irrAsOn+"); a row of several holdings, the Grand Total included, is the XIRR of their pooled transactions, an average weighted by market value below 90% cover."):"XIRR/BMXIRR: each holding's is the base file's; a row of several holdings, the Grand Total included, is their average weighted by market value.")`),
  cut('slide: contributors and laggards', R`x.fundText:pctC(x.fund)+(x.mark?' ('+x.mark+')':'')`, R`x.fundText:pctC(x.fund)+(x.mark?'*':'')`),
  cut('slide: Current vs Sample', R`{text:'Unallocated ${DAG}',                         options`, R`{text:'Unallocated*',                          options`),
  cut('slide: tax harvesting, the notes',
    R`foot(s2,'* Sec 198 long-term gains (listed shares, equity-oriented funds, REIT and InvIT units, STT paid) are taxed at 12.5% only above \u20B91.25 lakh a year: one limit per person, after losses are set off. Other long-term gains are taxed at 12.5% on the whole gain.   '+
          '** Tax implication excludes cess & surcharge'+(gfN?'   *** Lots bought before 1 Feb 2018 are measured on actual cost; the 31 Jan 2018 grandfathered cost is not applied, so long-term gains and tax on those lots may be overstated.':''));`,
    R`foot(s2,'Tax implication excludes cess & surcharge.'+(gfN?' Lots bought before 1 Feb 2018 are measured on actual cost; the 31 Jan 2018 grandfathered cost is not applied, so long-term gains and tax on those lots may be overstated.':'')+
          '   * Sec 198 long-term gains (listed shares, equity-oriented funds, REIT and InvIT units, STT paid) are taxed at 12.5% only above \u20B91.25 lakh a year: one limit per person, after losses are set off. Other long-term gains are taxed at 12.5% on the whole gain.');`),
  cut('slide: performance, a scheme', R`var line=[cell(r.name+(window.planMark(r)?" "+window.planMark(r):""),{fontSize:7.5})];`, R`var line=[cell(r.name+window.planMark(r),{fontSize:7.5})];`),

  /* ---- the workbook ---- */
  cut('sheet: Asset Allocation, a row', R`aa.push([(r.level==="product"?"   ":"")+r.label,r.inv==null?`, R`aa.push([(r.level==="product"?"   ":"")+r.label+(r.invMissing&&r.inv!=null?"*":""),r.inv==null?`),
  cut('sheet: a client\'s row', R`+r.label+(r.mark?" ("+r.mark+")":"")+(!(r.xavg||r.bavg)?"":(r.xavg||r.xirr==null)&&(r.bavg||r.bmxirr==null)?" (w)":r.xavg?" (XIRR: w)":" (BMXIRR: w)"),r.dist||"",`,
    R`+r.label+(r.xnote||r.bnote||r.inote?"*":""),r.dist||"",`),
  cut('sheet: a client\'s categories',
    R`      aoa(cl.name,ch,{cols:[{wch:46},{wch:22},{wch:16},{wch:18},{wch:24},{wch:20},{wch:14},{wch:12},{wch:12}],fmt:{3:FMT_CR,4:FMT_CR,5:FMT_CR,6:'0.00"%"',7:'0.00"%"',8:'0.00"%"'}});`,
    R`      /* CR-0086: XIRR by category, a table of its own under the notes */
      ch.push([]); ch.push(["XIRR by category"]); ch.push(["Asset class","Category","Market Value ("+model.unit.lab+")","XIRR (%)","BMXIRR (%)"]);
      var c0=ch.length; cl.byCategory.rows.forEach(function(c){ ch.push([c.asset,c.category+(c.xnote||c.bnote?"*":""),model.unit.v(c.cmv),c.xirr==null?"NA":c.xirr,c.bmxirr==null?"NA":c.bmxirr]); });
      var c1=ch.length; cl.byCategory.notes.forEach(function(t){ ch.push([t]); });
      var cs=aoa(cl.name,ch,{cols:[{wch:46},{wch:22},{wch:16},{wch:18},{wch:24},{wch:20},{wch:14},{wch:12},{wch:12}],fmt:{3:FMT_CR,4:FMT_CR,5:FMT_CR,6:'0.00"%"',7:'0.00"%"',8:'0.00"%"'}});
      for(var ci=c0;ci<c1;ci++) [FMT_CR,'0.00"%"','0.00"%"'].forEach(function(z,k){ var x=cs[XLSX.utils.encode_cell({r:ci,c:k+2})]; if(x&&typeof x.v==='number') x.z=z; });`),
  cut('sheet: performance, the notes', R`var t=window.planNotes(bk.rows); if(t) pf.push([bk.key+":"+t]); });`, R`var t=window.planNotes(bk.rows); if(t) pf.push([t.replace(" * ",function(){ return "* "+bk.key+": "; })]); });`),
  cut('sheet: performance, a scheme', R`var line=[r.name+(window.planMark(r)?" "+window.planMark(r):""),isoToDMY(`, R`var line=[r.name+window.planMark(r),isoToDMY(`),

  /* ---- the screens ---- */
  cut('performance: the note of a scheme\'s plan',
    R`    var n=rows.filter(function(r){ return r.directOnly; }).length, d=rows.some(function(r){ return r.heldDirect; });
    var mixed=(all||rows).some(function(r){ return r.directOnly; });
    return (n?" \u2020 "+n+(n===1?" scheme has":" schemes have")+" only a Direct plan: the figures are that plan's.":"")+
      (d?" d Held in the Direct plan: the figures shown are the Regular plan's"+(mixed?".":", as for every fund of this table."):"");
  };
  window.planMark=function(r){ return r.directOnly?"\u2020":(r.heldDirect?"d":""); };`,
    R`    /* CR-0086: one mark, so a table with both kinds has one note, which names the funds of the shorter list (their number, when it is long) */
    var names=function(f){ var o=[]; rows.forEach(function(r){ if(f(r)&&o.indexOf(r.name)<0) o.push(r.name); }); return o; };
    var only=names(function(r){ return r.directOnly; }), held=names(function(r){ return r.heldDirect&&!r.directOnly; }), n=only.length, d=held.length;
    var who=function(l,what){ var t=l.join(", "); return t.length>200?l.length+" schemes "+what:t+" ("+what+")"; };
    if(n&&d) return n<=d?" * Direct plans: the figures shown are the Regular plan's; for "+who(only,"with only a Direct plan")+" that plan's."
      :" * Direct plans: the figures shown are that plan's (the only plan of these schemes); for "+who(held,"with a Regular plan")+" the Regular plan's.";
    if(n) return " * Only a Direct plan ("+n+(n===1?" scheme":" schemes")+"): the figures are that plan's.";
    var mixed=(all||rows).some(function(r){ return r.directOnly; });
    return d?" * Held in the Direct plan: the figures shown are the Regular plan's"+(mixed?".":", as for every fund of this table."):"";
  };
  window.planMark=function(r){ return r.directOnly||r.heldDirect?"*":""; };`),
  cut('screen: performance, a scheme', R`r.name+(window.planMark(r)?' <sup>'+window.planMark(r)+'</sup>':'')+`, R`r.name+window.planMark(r)+`),
  cut('screen: Asset Allocation, a row', R`m.unit.t(r.inv)+((r.invMissing&&r.inv!=null)?'${DDAG}':'')`, R`m.unit.t(r.inv)+((r.invMissing&&r.inv!=null)?'*':'')`),
  cut('screen: Asset Allocation, invested', R`Invested'+(m.invMissing?'${DDAG}':'')`, R`Invested'+(m.invMissing?'*':'')`),
  cut('screen: Asset Allocation, gain', R`Total Gain/Loss'+(m.invMissing?'${DDAG}':'')`, R`Total Gain/Loss'+(m.invMissing?'*':'')`),
  cut('screen: holdings, invested value', R`model.unit.t(r.inv)+((r.level!=='item'&&r.inv!=null&&r.invMissing)?'${DDAG}':'')`, R`model.unit.t(r.inv)+(r.inote?'*':'')`),
  cut('screen: holdings, gain', R`model.unit.t(r.gl)+((r.level!=='item'&&r.gl!=null&&r.invMissing)?'${DDAG}':'')`, R`model.unit.t(r.gl)+(r.inote&&r.gl!=null?'*':'')`),
  cut('screen: holdings, XIRR', R`pe(r.xirr))+(r.mark?' ('+r.mark+')':'')+(r.xavg?' (w)':'')+((r.level!=='item'&&r.xirr!=null&&r.xcov!=null&&r.xcov<99.995)?'\u2020':'')+`, R`pe(r.xirr))+(r.xnote?'*':'')+`),
  cut('screen: holdings, BMXIRR', R`pe(r.bmxirr))+(r.bavg?' (w)':'')+((r.level!=='item'&&r.bmxirr!=null&&r.bcov!=null&&r.bcov<99.995)?'\u2020':'')+`, R`pe(r.bmxirr))+(r.bnote?'*':'')+`),
  cut('screen: holdings, absolute return', R`pe(a)+((r.level!=='item'&&a!=null&&r.invMissing)?'${DDAG}':'')`, R`pe(a)+(r.inote&&a!=null?'*':'')`),
  cut('screen: holdings, the table by category', R`    model.clients.forEach(function(cl){
      var rows=cl.rows.map(function(r){
        var cls=r.level==='asset'`,
    R`    /* CR-0086: the notes stand under their table, one to a line */
    var esc=function(x){ return String(x).replace(/&/g,'&amp;').replace(/</g,'&lt;'); };
    var noteLines=function(l){ return l.length?'<div class="sub" style="margin-top:8px;">'+l.map(esc).join('<br>')+'</div>':''; };
    var byCat=function(t){ var td=function(x,l){ return '<td'+(l?' style="text-align:left;"':'')+'>'+x+'</td>'; };
      return '<h4 style="margin:16px 0 6px;">XIRR by category</h4><table class="cz bycat"><tr><th>Asset class</th><th style="text-align:left;">Category</th><th>Market Value ('+model.unit.lab+')</th><th>XIRR %</th><th>BMXIRR %</th></tr>'+
        t.rows.map(function(c){ return '<tr>'+td(esc(c.asset),1)+td(esc(c.category),1)+td(model.unit.t(c.cmv))+td((c.xirr==null?'NA':pe(c.xirr))+(c.xnote?'*':''))+td((c.bmxirr==null?'NA':pe(c.bmxirr))+(c.bnote?'*':''))+'</tr>'; }).join('')+'</table>'+noteLines(t.notes); };
    model.clients.forEach(function(cl){
      var rows=cl.rows.map(function(r){
        var cls=r.level==='asset'`),
  cut('screen: holdings, the caption', R`is the XIRR of their pooled transactions, an average (w) below 90% cover.'):'XIRR/BMXIRR: each holding\'s is the base file\'s; a row of several holdings, the Grand Total included, is their average weighted by market value (w).')+(cl.covNote?' '+cl.covNote:'')+(cl.invNote?' '+cl.invNote:'')+(cl.irrNote?' '+cl.irrNote:'')+'</div>'+   /* KI-006, KI-007, KI-048: engine text, numbers only */`,
    R`is the XIRR of their pooled transactions, an average weighted by market value below 90% cover.'):'XIRR/BMXIRR: each holding\'s is the base file\'s; a row of several holdings, the Grand Total included, is their average weighted by market value.')+'</div>'+`),
  cut('screen: holdings, the notes and the table by category under the table', R`cols.map(function(c){return '<th>'+colLab(c)+'</th>';}).join('')+'</tr>'+rows+'</table></div>';
    });`, R`cols.map(function(c){return '<th>'+colLab(c)+'</th>';}).join('')+'</tr>'+rows+'</table>'+noteLines(cl.notes)+byCat(cl.byCategory)+'</div>';   /* KI-006, KI-007, KI-048 */
    });`),
  cut('screen: contributors and laggards', R`x.fundText:pc(x.fund)+(x.mark?' ('+x.mark+')':'')`, R`x.fundText:pc(x.fund)+(x.mark?'*':'')`),
  cut('screen: tax harvesting, the notes',
    R`          '* Long-term gains under Sec 198 (listed equity shares, equity-oriented funds, REIT and InvIT units, where Securities Transaction Tax is paid) are taxed at 12.5% only above &#8377;1.25 lakh a year: one limit per person, applied after losses are set off. Other long-term gains are taxed at 12.5% on the whole gain.<br>'+
          '** Tax implication excludes cess &amp; surcharge'+
          (_gf.length?'<br>*** Lots bought`,
    R`          '* Long-term gains under Sec 198 (listed equity shares, equity-oriented funds, REIT and InvIT units, where Securities Transaction Tax is paid) are taxed at 12.5% only above &#8377;1.25 lakh a year: one limit per person, applied after losses are set off. Other long-term gains are taxed at 12.5% on the whole gain.<br>'+
          'Tax implication excludes cess &amp; surcharge.'+
          (_gf.length?'<br>Lots bought`),
  cut('screen: Current vs Sample, the note', R`_cvsUn.note='${DAG} Unallocated: '`, R`_cvsUn.note='* Unallocated: '`),
  cut('screen: Current vs Sample, the row', R`'<td>Unallocated ${DAG}</td>'`, R`'<td>Unallocated*</td>'`),

  /* ---- the captions ---- */
  caption('Asset Allocation slide', R`foot(s,"*Portfolio as on "+model.meta.asOnDate+"."+(model.invNote`),
  caption('allocation table slide', R`foot(s,"*Portfolio as on "+model.meta.asOnDate+". Current Market Value in`),
  caption('allocation chart slide', R`foot(s2,"*Portfolio as on "`),
  caption('equity analytics slide', R`"*Analytics as on "+model.meta.dataDates.analytics+". Equity sleeve`),
  caption('debt analytics slide', R`"*Analytics as on "+model.meta.dataDates.analytics+". Issuers`),
  caption('contributors slide', R`'*Contributors ranked by contribution`),
  caption('MF analysis slide', R`foot(ss,'*Equity Mutual Funds only.`),
  caption('AI Analyst slide', R`foot(s,"*A draft for the adviser`),
  caption('AI Analyst reasons', R`foot(sr,"*Each sentence is composed`),
  caption('AI Analyst, not assessed', R`foot(sn,"*Listed rather than omitted.`),
  caption('taxation slide', R`_footFit(s,'*Holding periods measured`),
  caption('taxation by product slide', R`foot(st,'*Product is the base file`),
  caption('performance slide', R`foot(s,"*Performance as on "`),
  caption('proposed funds slide', R`var CAP="*Performance as on "`),
  caption('proposed funds with no data', R`foot(su,"*These funds carry`),
  caption('performance sheet', R`pf.push(["*Performance as on "`),
  caption('Asset Allocation screen', R`<div class="sub">*Portfolio as on '+m.meta.asOnDate`),
  caption('equity analytics screen', R`<div class="sub">*Analytics as on '+model.meta.dataDates.analytics+'. Equity sleeve`),
  caption('debt analytics screen', R`<div class="sub">*Analytics as on '+model.meta.dataDates.analytics+'. Debt sleeve`),
  caption('proposed funds screen', R`var subTxt='*Performance as on '`),
  caption('performance screen', R`<div class="sub">*Performance as on '`),
  caption('post-rebalancing equity screen', R`Post-Rebalancing Analytics — Equity</h3><button type="button" class="rbdl" data-k="postan" style="font-family:Cambria;font-size:12px;padding:5px 12px;border:1px solid #BD9568;border-radius:4px;cursor:pointer;background:#fff;color:#5C3E17;">&#8681; Download slide (PPTX)</button></div><div class="sub">*The`),
  caption('post-rebalancing debt screen', R`Post-Rebalancing Analytics — Debt</h3><div class="sub">*The`),
]);
