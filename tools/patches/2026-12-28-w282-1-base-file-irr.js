/* ============================================================================
   2026-12-28 - W-282 (CR-0056): every XIRR and BMXIRR the base file gives is shown when no IRR file is loaded.

   1. The base-file template has one row per purchase and no folio column. Rows of one client, instrument, product and
      distributor are one holding, and since CR-0036 a holding whose rows state different XIRRs has none of its own (an average
      of XIRRs is not an XIRR), so its cell was blank. The holding stays one holding everywhere it is counted; where the XIRR is
      printed (the client's holdings table, its slide and its sheet, and the workbook's Base File sheet) it is now listed row by
      row, each with the file's own figures. The rows add up to the holding.
      First, though (the Moderator's D384), its one XIRR is computed from the rows themselves, which are its cash flows: the
      invested value of each row on its purchase date, the sum of the rows' market values on the portfolio date, on the page's
      own solver (xirr). Only when every row's own XIRR, computed the same way, is the file's to ROWS_XIRR_TOL; else row by row.
      The benchmark XIRR: the same flows, each row's end value its invested value grown at the row's own BMXIRR.
      The date: the file's Valuation Date column, else the date the file's own rows imply (rowsImpliedDay), else the portfolio date.
   2. The Fund IRR page and slide give a line of several holdings (one scheme of two clients) its XIRR by the same method, else
      print the file's own figures, not a dash.
   3. The statements on benchmark XIRRs (SWOT, the deck's sentence) read those rows: value ahead of the benchmark is counted row by
      row; a holding trails its benchmark only when every one of its rows does (the AI Analyst's test, CR-0036).
   4. An XIRR or BMXIRR typed as a percentage (12.5% in Excel is 0.125 with a percent format) is read as 12.5%, not 0.125%.
   Nothing is averaged or estimated. Asset, product and Grand Total rows are as before (NA without an IRR file). With an IRR file, its transactions give a holding its XIRR, as before.

   Anchored, exactly once; a second run writes nothing.

     node tools/patches/2026-12-28-w282-1-base-file-irr.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const MEM = '{pd:h._pd, pds:h.purchaseDate, days:h.days, units:h.units, x:h.xirrFrac, b:h.bmxirrFrac, c:h.cmvCr}';
const MEM2 = '{pd:h._pd, pds:h.purchaseDate, days:h.days, units:h.units, x:h.xirrFrac, b:h.bmxirrFrac, c:h.cmvCr, inv:h.invCr, gl:h.glCr, invR:h.invR, mvR:h.mvR, glR:h.glR, folio:h.folio}';

applyPatch('W-282 (CR-0056): every XIRR the base file gives', [
  /* ---- engine: the reader ---- */
  { label: 'engine: read percent-formatted XIRR cells',
    from: '  function parseBaseRows(aoa){\n',
    to: '  /* CR-0056 (KI-005 in part): the base file\'s sheet as rows of cells. An XIRR or BMXIRR cell with a percent format holds a fraction\n' +
      '     (12.5% is stored as 0.125), so it is given to parseBaseRows as the percent number it shows; a plain number is left as it is.\n' +
      '     The workbook must be read with cellNF, which keeps each cell\'s format. The new reader\'s rule (app/src/ingest/workbook.ts isPercentFormat). */\n' +
      '  function baseAoa(X,sh){\n' +
      '    var aoa=X.utils.sheet_to_json(sh,{header:1,raw:true}); if(!sh||!sh["!ref"]) return aoa;\n' +
      '    var s0=X.utils.decode_range(sh["!ref"]).s, hi=-1;\n' +
      '    for(var i=0;i<Math.min(aoa.length,5)&&hi<0;i++){ var j=(aoa[i]||[]).map(function(x){ return String(x||"").toLowerCase(); }).join("|"); if(j.indexOf("instrument")>=0&&j.indexOf("client")>=0) hi=i; }\n' +
      '    if(hi<0) hi=0;\n' +
      '    var pct=function(f){ return typeof f==="string" && f.replace(/"[^"]*"/g,"").replace(/\\\\./g,"").replace(/\\[[^\\]]*\\]/g,"").replace(/_./g,"").replace(/\\*./g,"").indexOf("%")>=0; };\n' +
      '    (aoa[hi]||[]).forEach(function(h,c){ if(ws(h).toLowerCase().indexOf("xirr")<0) return;\n' +
      '      for(var r=hi+1;r<aoa.length;r++){ var cell=sh[X.utils.encode_cell({r:s0.r+r,c:s0.c+c})];\n' +
      '        if(aoa[r]&&cell&&cell.t==="n"&&typeof aoa[r][c]==="number"&&pct(cell.z)) aoa[r][c]=Number((aoa[r][c]*100).toPrecision(15)); } });\n' +
      '    return aoa;\n' +
      '  }\n' +
      '  function parseBaseRows(aoa){\n' },
  { label: 'engine: the first row of a holding keeps its own figures', from: 'h._mem=[' + MEM + '];', to: 'h._mem=[' + MEM2 + '];' },
  { label: 'engine: every further row keeps its own figures', from: 'm._mem.push(' + MEM + ');', to: 'm._mem.push(' + MEM2 + ');' },
  { label: 'engine: the rows of a holding with no one XIRR',
    from: 'h.folioRates=M.map(function(x){ return {x:x.x,b:x.b}; }); }',
    to: 'h.folioRates=M.map(function(x){ return {x:x.x,b:x.b}; }); h.folioBase={x:_rx.v,b:_rb.v,rate:_rx.gap?_rx.rate:null};\n' +
      '        h.folioLines=M.map(function(x){ return {xirrFrac:x.x,bmxirrFrac:x.b,cmvCr:x.c,invCr:x.inv,glCr:x.gl,invR:x.invR,mvR:x.mvR,glR:x.glR,units:x.units,days:x.days,purchaseDate:x.pds,pd:x.pd,folio:x.folio}; }); }   /* CR-0056: the file\'s rows, listed one by one where the XIRR is printed */' },
  /* ---- engine: the client's holdings table ---- */
  /* ---- engine: the one XIRR of several rows ---- */
  { label: 'engine: the XIRR of a holding\'s rows',
    from: '  function computeIRRtree(parsed){\n',
    to: '  /* CR-0056 (D384): the one XIRR and BMXIRR of base-file rows that state different ones, computed from the rows, never averaged; the new\n' +
      '     dashboard\'s app/src/engine/returns/rows-xirr.ts is the same rule. Flows: each row\'s invested value on its purchase date, the sum of\n' +
      '     their market values on the date "on". The guard: every row has its date, amounts and XIRR, and its XIRR computed the same way is the\n' +
      '     file\'s to ROWS_XIRR_TOL percentage points (0.005 is the file\'s two-decimal rounding; the rest about one day\'s difference of date on a\n' +
      '     holding of a year). A row held under 365 days may state its absolute return instead, but only where the date is the file\'s own ("file":\n' +
      '     its column, or implied by its rows), as that test holds no date. A row that is several purchases, or had a redemption or a payout,\n' +
      '     fails. Benchmark, when every row states one: the same flows, a row\'s end value its invested value grown at its own BMXIRR over days/365,\n' +
      '     or by it once where the row\'s return is absolute; a row that fits both follows "short", what the file\'s rows under a year state, and\n' +
      '     without that the benchmark is blank. A holding wholly under a year (its oldest row) follows "short" too: its absolute return (kind\n' +
      '     "absolute": the sum of market value over the sum invested, less 1; its benchmark the same way) or its XIRR; with neither settled, null.\n' +
      '     A side all rows agree on keeps that figure. null: no such answer, the rows are listed one by one. */\n' +
      '  var ROWS_XIRR_TOL=0.05;\n' +
      '  function rowsDay(l){ if(l.pd!=null) return l.pd; var d=taxDayNum(taxCellDay(l.purchaseDate)); return d==null?null:Math.round(d/86400000); }\n' +
      '  function rowsFit(pd,inv,mv,x,end){   /* does the figure x fit the row\'s XIRR (year), its absolute return under a year (whole)? */\n' +
      '    var at=function(d,a){ return {d:new Date(d*86400000),a:a}; }, near=function(r){ return r!=null&&Math.abs(r-x)*100<=ROWS_XIRR_TOL+1e-9; };\n' +
      '    return {year:near(xirr([at(pd,-inv),at(end,mv)])), whole:end-pd<365&&near(mv/inv-1)};\n' +
      '  }\n' +
      '  function rowsShort(L,end){   /* what the rows under a year state: "absolute", "annual", or null (none does clearly, or both do) */\n' +
      '    var a=0,y=0; L.forEach(function(l){ if(l.pd==null||l.x==null||!(l.invR>0)||!(l.mvR>0)||!(l.pd<end)||end-l.pd>=365) return;\n' +
      '      var f=rowsFit(l.pd,l.invR,l.mvR,l.x,end); if(f.whole&&!f.year) a++; if(f.year&&!f.whole) y++; });\n' +
      '    return a&&!y?"absolute":(y&&!a?"annual":null);\n' +
      '  }\n' +
      '  function rowsXirr(L,on,file,short){\n' +
      '    var side=function(k){ var h=L.filter(function(l){ return l[k]!=null; }), all=h.length===L.length; return {none:!h.length, all:all, same:all&&h.every(function(l){ return Math.abs(l[k]-h[0][k])<=1e-8; }), v:h.length?h[0][k]:null}; };\n' +
      '    var X=side("xirrFrac"), B=side("bmxirrFrac"); if(X.none) return null;\n' +
      '    var end=(on instanceof Date)&&!isNaN(on)?Math.round(on.getTime()/86400000):null, R=[], ok=end!=null, clear=false;\n' +
      '    if(ok) L.forEach(function(l){ var d=rowsDay(l); if(d==null||!(d<end)||!(l.invR>0)||!(l.mvR>0)||l.xirrFrac==null){ ok=false; return; }\n' +
      '      var f=rowsFit(d,l.invR,l.mvR,l.xirrFrac,end); if(!f.year&&!(file&&f.whole)) ok=false;\n' +
      '      if(end-d<365&&f.year&&!f.whole) clear=true;\n' +
      '      R.push({d:d, l:l, how:f.year&&f.whole?null:(f.year?"annual":"absolute")}); });\n' +
      '    if(!file) short=clear?"annual":null;\n' +
      '    var young=ok&&R.every(function(r){ return end-r.d<365; }); if(!X.same&&young&&!short) return null;\n' +
      '    var whole=young&&short==="absolute";\n' +
      '    var pool=function(val){ var t=0,p=0; R.forEach(function(r){ t+=val(r); p+=r.l.invR; });\n' +
      '      return whole?t/p-1:xirr(R.map(function(r){ return {d:new Date(r.d*86400000),a:-r.l.invR}; }).concat([{d:new Date(end*86400000),a:t}])); };\n' +
      '    var x=X.same?X.v:(ok?pool(function(r){ return r.l.mvR; }):null); if(x==null) return null;\n' +
      '    var b=null; if(B.same) b=B.v; else if(B.all){ if(!ok||!L.every(function(l){ return l.bmxirrFrac>-1; })) return null;\n' +
      '      if(R.every(function(r){ return r.how||short; })){ b=pool(function(r){ return r.l.invR*Math.pow(1+r.l.bmxirrFrac,(r.how||short)==="absolute"?1:(end-r.d)/365); }); if(b==null) return null; } }\n' +
      '    return {f:x,b:b,kind:X.same?null:(whole?"absolute":"annual")};\n' +
      '  }\n' +
      '  function rowsMark(k){ return k==="absolute"?"a":(k?"c":""); }   /* the mark beside such a figure, and what it means */\n' +
      '  function rowsNote(marks,on){ return [marks.c?"c: XIRR (annualised) computed from the base file\'s purchase rows, to "+on+".":"",\n' +
      '    marks.a?"a: absolute return (held under one year), and its benchmark the same way, computed from the base file\'s purchase rows, to "+on+".":""].filter(Boolean).join(" "); }\n' +
      '  /* CR-0056 (D384): the day a base file without a Valuation Date column was valued to, read from its own rows (L: pd, invR, mvR, x), for\n' +
      '     the XIRR above only and before any row is checked against it; app/src/engine/returns/rows-xirr.ts impliedDay is the same rule. A plain\n' +
      '     purchase gives its days as 365 x ln(market value / invested) / ln(1 + XIRR). Not asked: a row whose figure is its absolute return (it always\n' +
      '     gives 365 days), and one whose two-decimal XIRR leaves the days open by more than ROWS_DATE_LOOSE (a tiny return, a very old\n' +
      '     purchase). The day is their median, when ROWS_DATE_SHARE of at least ROWS_DATE_MIN rows are within ROWS_DATE_SPREAD days of it, or all of\n' +
      '     at least ROWS_DATE_FEW; "several" when enough are asked and they do not agree; null when too few are asked. */\n' +
      '  var ROWS_DATE_SPREAD=3, ROWS_DATE_LOOSE=1, ROWS_DATE_MIN=5, ROWS_DATE_SHARE=0.8, ROWS_DATE_FEW=3;\n' +
      '  function rowsImpliedDay(L){\n' +
      '    var o=[]; L.forEach(function(l){ if(l.pd==null||!(l.invR>0)||!(l.mvR>0)||l.x==null||!(l.x>-1)||l.x===0) return;\n' +
      '      if(Math.abs(l.mvR/l.invR-1-l.x)*100<=ROWS_XIRR_TOL+1e-9) return;\n' +
      '      var g=Math.log(l.mvR/l.invR), k=Math.log(1+l.x), n=365*g/k; if(!(n>0)||365*Math.abs(g)*0.00005/(k*k*(1+l.x))>ROWS_DATE_LOOSE) return;\n' +
      '      o.push(l.pd+n); });\n' +
      '    if(o.length<ROWS_DATE_FEW) return null;\n' +
      '    o.sort(function(a,b){ return a-b; }); var h=o.length>>1, mid=o.length%2?o[h]:(o[h-1]+o[h])/2;\n' +
      '    var near=o.filter(function(d){ return Math.abs(d-mid)<=ROWS_DATE_SPREAD; }).length;\n' +
      '    return near>=(o.length<ROWS_DATE_MIN?1:ROWS_DATE_SHARE)*o.length-1e-9?Math.round(mid):"several";\n' +
      '  }\n' +
      '  function computeIRRtree(parsed){\n' },
  { label: 'engine: the reader keeps the date the rows imply',
    from: '    rows.notices = _n;\n',
    to: '    if(_short) rows.forEach(function(h){ h.rowsShort=_short; });\n' +
      '    if(_implied!=null){ rows.forEach(function(h){ h.rowsImplied=_implied; });   /* CR-0056 */\n' +
      '      if(rows.some(function(h){ return h.folioLines; })) _n.push({warn:false, text:_implied==="several"?"The rows imply more than one valuation date: the one XIRR of a holding of several rows is computed to the portfolio date, where the rows bear it out."\n' +
      '        :"The rows imply a valuation date of "+taxFmtDay(new Date(_implied*86400000))+": the one XIRR of a holding of several rows is computed to it."}); }\n' +
      '    rows.notices = _n;\n' },
  { label: 'engine: the reader asks the rows as written, before they are merged',
    from: '    var _seen={}, _merged=[];\n',
    to: '    var _seen={}, _merged=[];\n' +
      '    /* CR-0056: the date of the file, and what its rows under a year state at it */\n' +
      '    var _asRow=rows.map(function(h){ return {pd:h._pd,invR:h.invR,mvR:h.mvR,x:h.xirrFrac}; }), _fileOn=null;\n' +
      '    rows.forEach(function(h){ var d=taxDayNum(h.valuationDate); if(d!=null&&(_fileOn==null||d/86400000>_fileOn)) _fileOn=d/86400000; });\n' +
      '    var _implied=_fileOn!=null?null:rowsImpliedDay(_asRow); if(typeof _implied==="number") _fileOn=_implied;\n' +
      '    var _short=_fileOn!=null?rowsShort(_asRow,_fileOn):null;\n' },
  { label: 'engine: the figures of the file come back first',
    from: '    var irrJoinOf=function(){return null;}, irrJoinCounts=null;   /* KI-032: how each base client joined the IRR file */\n',
    to: '    var irrJoinOf=function(){return null;}, irrJoinCounts=null;   /* KI-032: how each base client joined the IRR file */\n' +
      '    /* CR-0056: a review drawn again (another date, an IRR file set or removed) starts from the file\'s rows */\n' +
      '    rows.forEach(function(h){ if(!h.folioLines) return; h.xirrFrac=h.folioBase.x; h.bmxirrFrac=h.folioBase.b; h.folioGap=true; delete h.rowsXirr; if(h.folioBase.rate!=null) h.contribRate=h.folioBase.rate; });\n' },
  { label: 'engine: one XIRR from the rows, where no IRR file gives it',
    from: '    /* CR-0028 (the owner\'s rulings of 22 Dec 2026, "Compute a true XIRR"',
    to: '    /* CR-0056: a holding no transactions reach takes the XIRR of its own base-file rows (rowsXirr), to the file\'s Valuation Date, else the date its rows imply, else the portfolio date */\n' +
      '    var _rowsRef=taxRefDate(rows,null,opts.asOnDate), _rowsOn=_rowsRef.date, _rowsOnText=_rowsOn?taxFmtDay(_rowsOn):"";\n' +
      '    var _im=null, _rowsFile=_rowsRef.source==="base", _rowsShort=null;\n' +
      '    rows.forEach(function(h){ if(_im==null&&h.rowsImplied!=null&&!_rowsFile) _im=h.rowsImplied; if(h.rowsShort) _rowsShort=h.rowsShort; });\n' +
      '    if(_im==="several") _rowsOnText=(_rowsOnText||"the portfolio date")+" (the base file\'s rows imply more than one valuation date)";\n' +
      '    else if(_im!=null){ _rowsFile=true; if(_im!==taxDayNum(_rowsOn)/86400000){ _rowsOn=new Date(_im*86400000); _rowsOnText=taxFmtDay(_rowsOn)+", the valuation date implied by the base file"; } }\n' +
      '    rows.forEach(function(h){ if(!h.folioGap||!h.folioLines) return; var r=rowsXirr(h.folioLines,_rowsOn,_rowsFile,_rowsShort); if(!r) return;\n' +
      '      h.xirrFrac=r.f; h.bmxirrFrac=r.b; h.rowsXirr=r.kind; delete h.folioGap; delete h.contribRate; });\n' +
      '    /* CR-0028 (the owner\'s rulings of 22 Dec 2026, "Compute a true XIRR"' },
  { label: 'engine: a client\'s table lists the rows of such a holding',
    from: '            P.items.sort(function(x,y){return y.cmvCr-x.cmvCr;}).forEach(function(h){\n',
    to: '            P.items.sort(function(x,y){return y.cmvCr-x.cmvCr;}).forEach(function(h){\n' +
      '              /* CR-0056: no one XIRR and no transactions to pool: the file\'s rows, each with its own figures; they add up to the holding */\n' +
      '              if(h.folioGap&&h.folioLines){ h.folioLines.forEach(function(l,i){\n' +
      '                outRows.push({level:"item",label:h.name,dist:h.distributor||"—",pdate:l.purchaseDate||"—",inv:l.invCr,cmv:l.cmvCr,gl:l.glCr,alloc:l.cmvCr/ctot*100,\n' +
      '                  xirr:l.xirrFrac!=null?l.xirrFrac*100:null, bmxirr:l.bmxirrFrac!=null?l.bmxirrFrac*100:null, part:i+1, parts:h.folioLines.length}); }); return; }\n' },
  { label: 'engine: the mark on a computed figure',
    from: '                bmxirr:(h.bmxirrFrac!=null?h.bmxirrFrac*100:null)});\n',
    to: '                bmxirr:(h.bmxirrFrac!=null?h.bmxirrFrac*100:null), mark:rowsMark(h.rowsXirr)});   /* CR-0056 */\n' },
  { label: 'engine: the note on such a holding',
    from: 'if(_fg) _cn.push(_fg+" holding"+(_fg>1?"s have":" has")+" no XIRR or BMXIRR: "+(_fg>1?"their":"its")+" folios do not all state the same one, and there are no transactions to pool.");',
    to: 'if(_fg) _cn.push(_fg+" holding"+(_fg>1?"s are":" is")+" listed row by row as in the base file, each row with its own XIRR and BMXIRR: "+(_fg>1?"their":"its")+" rows state different ones, and one figure cannot be computed from their purchase dates and values to "+(_rowsOnText||"the portfolio date")+".");\n' +
      '      /* a row of one holding is that holding\'s own figure, mark and all */\n' +
      '      var _lv={grand:0,asset:1,product:2,item:3}, _mk={};\n' +
      '      outRows.forEach(function(r,i){ if(r.level==="item"){ if(r.mark) _mk[r.mark]=1; return; } if(r.level==="grand"){ if(C2.rows.length===1) r.mark=rowsMark(C2.rows[0].rowsXirr); return; }\n' +
      '        for(var k=i+1,n=0,m=""; k<outRows.length&&_lv[outRows[k].level]>_lv[r.level]; k++) if(outRows[k].level==="item"){ n++; m=outRows[k].mark; } if(n===1) r.mark=m; });\n' +
      '      if(_mk.a||_mk.c) _cn.push(rowsNote(_mk,_rowsOnText));' },
  /* ---- engine: statements on benchmark XIRRs ---- */
  { label: 'engine: value ahead of the benchmark, row by row',
    from: '    var matchedH = rows.filter(function(h){ return h.xirrFrac!=null && h.bmxirrFrac!=null; });\n' +
      '    var matchedCMV = matchedH.reduce(function(s,h){return s+h.cmvCr;},0);\n' +
      '    var overCMV = matchedH.filter(function(h){return h.xirrFrac>=h.bmxirrFrac;}).reduce(function(s,h){return s+h.cmvCr;},0);\n',
    to: '    /* CR-0056: a holding listed row by row counts when every row has both figures, each row\'s value on its own side */\n' +
      '    var bmRows=function(h){ var L=(h.folioGap&&h.folioLines)||[h]; return L.every(function(l){ return l.xirrFrac!=null && l.bmxirrFrac!=null; })?L:null; };\n' +
      '    var matchedH = rows.filter(bmRows);\n' +
      '    var matchedCMV = matchedH.reduce(function(s,h){return s+h.cmvCr;},0);\n' +
      '    var overCMV = matchedH.reduce(function(s,h){ return bmRows(h).reduce(function(t,l){ return l.xirrFrac>=l.bmxirrFrac?t+l.cmvCr:t; },s); },0);\n' },
  { label: 'engine: a holding trails when every row does',
    from: '    var under = judged.filter(function(h){ return h.xirrFrac!=null && h.bmxirrFrac!=null && h.xirrFrac<h.bmxirrFrac; });\n' +
      '    if (under.length){\n' +
      '      under.sort(function(a,b){return (a.xirrFrac-a.bmxirrFrac)-(b.xirrFrac-b.bmxirrFrac);});\n',
    to: '    /* CR-0056: a holding listed row by row trails only when every row does; it is ordered by the smallest of its shortfalls */\n' +
      '    var shortOf=function(h){ return Math.max.apply(null,bmRows(h).map(function(l){ return l.xirrFrac-l.bmxirrFrac; })); };\n' +
      '    var under = judged.filter(function(h){ return bmRows(h) && shortOf(h)<0; });\n' +
      '    if (under.length){\n' +
      '      under.sort(function(a,b){return shortOf(a)-shortOf(b);});\n' },
  /* ---- engine: the Fund IRR lines ---- */
  { label: 'engine: the XIRRs of a line whose holdings state different ones',
    from: '        if(a.hs.length>1&&IRRO){ var s=sleeveXirr(a.hs); if(s.f!=null) a.f=s.f; if(s.b!=null) a.b=s.b; }\n',
    to: '        if(a.hs.length>1&&IRRO){ var s=sleeveXirr(a.hs); if(s.f!=null) a.f=s.f; if(s.b!=null) a.b=s.b; }\n' +
      '        /* CR-0056: no IRR file: several holdings with different XIRRs take the one of all their rows; else the file\'s own figures as\n' +
      '           printed (up to three, else the lowest and the highest) */\n' +
      '        if(a.hs.length>1&&!IRRO&&(a.f==null||a.b==null)){ var _all=[]; a.hs.forEach(function(h){ _all=_all.concat(h.folioLines||[h]); });\n' +
      '          var _r=rowsXirr(_all,_rowsOn,_rowsFile,_rowsShort); if(_r){ if(a.f==null) a.mark=rowsMark(_r.kind); a.f=_r.f; a.b=_r.b; } }\n' +
      '        if(a.hs.length===1) a.mark=rowsMark(a.hs[0].rowsXirr);\n' +
      '        if(a.f==null&&!IRRO){ var all1=[]; a.hs.forEach(function(h){ ((h.folioGap&&h.folioLines)||[h]).forEach(function(l){ all1.push(l.xirrFrac); }); });\n' +
      '          var got=all1.filter(function(v){ return v!=null; }), tx=[]; got.forEach(function(v){ var t=(v*100).toFixed(2)+"%"; if(tx.indexOf(t)<0) tx.push(t); });\n' +
      '          var many=tx.length>3; if(many) tx=[(Math.min.apply(null,got)*100).toFixed(2)+"%",(Math.max.apply(null,got)*100).toFixed(2)+"%"];\n' +
      '          if(got.length) a.t=tx.join(many?" to ":" / ")+(got.length<all1.length?" ("+got.length+" of "+all1.length+" rows)":""); }\n' },
  { label: 'engine: the contributors carry them',
    from: 'fund:all[k].f!=null?all[k].f*100:null, contrib:alloc*f};',
    to: 'fund:all[k].f!=null?all[k].f*100:null, fundText:all[k].t||null, mark:all[k].mark||"", contrib:alloc*f};' },
  { label: 'engine: the laggards carry them',
    from: 'fund:a.f!=null?a.f*100:null,gap:x.gap,basis:x.basis});',
    to: 'fund:a.f!=null?a.f*100:null,fundText:a.t||null,mark:a.mark||"",gap:x.gap,basis:x.basis});' },
  { label: 'engine: the Fund IRR note says where such an XIRR comes from',
    from: '      return { contributors: contributors, laggards: laggards, drags: drags, parked: parked,',
    to: '      var _mk={}; contributors.concat(laggards).forEach(function(x){ if(x.mark) _mk[x.mark]=1; });   /* CR-0056 */\n' +
      '      if(_mk.a||_mk.c) note+=" "+rowsNote(_mk,_rowsOnText);\n' +
      '      return { contributors: contributors, laggards: laggards, drags: drags, parked: parked,' },
  { label: 'engine: the reader is public', from: '    parseBaseRows:parseBaseRows, assetLabel:assetLabel,', to: '    parseBaseRows:parseBaseRows, baseAoa:baseAoa, rowsXirr:rowsXirr, rowsXirrTol:ROWS_XIRR_TOL, rowsImpliedDay:rowsImpliedDay, rowsShort:rowsShort, assetLabel:assetLabel,' },
  /* ---- exporters ---- */
  { label: 'deck: the sentence on holdings behind their benchmark',
    from: 'var under=judged.filter(function(h){return h.xirrFrac!=null&&h.bmxirrFrac!=null&&h.xirrFrac<h.bmxirrFrac;}).length;',
    to: 'var under=judged.filter(function(h){ return ((h.folioGap&&h.folioLines)||[h]).every(function(l){ return l.xirrFrac!=null&&l.bmxirrFrac!=null&&l.xirrFrac<l.bmxirrFrac; }); }).length;   /* CR-0056 */' },
  { label: 'deck: the Fund IRR slide',
    from: "              cell(pctC(x.fund),{align:'center',fontSize:9.5,color:C.black}),\n",
    to: "              cell(x.fund==null&&x.fundText?x.fundText:pctC(x.fund)+(x.mark?' ('+x.mark+')':''),{align:'center',fontSize:9.5,color:C.black}),   /* CR-0056 */\n" },
  { label: 'deck: the mark on a computed XIRR',
    from: 'if(c.key==="xirr") return pc(r.xirr,(r.level!=="item"&&r.xcov!=null&&r.xcov<99.995)?"\\u2020":"",',
    to: 'if(c.key==="xirr") return pc(r.xirr,r.mark?" ("+r.mark+")":(r.level!=="item"&&r.xcov!=null&&r.xcov<99.995)?"\\u2020":"",' },
  { label: 'workbook: the mark beside the fund',
    from: 'cl.rows.forEach(function(r){ ch.push([(r.level==="item"?"   ":"")+r.label,',
    to: 'cl.rows.forEach(function(r){ ch.push([(r.level==="item"?"   ":"")+r.label+(r.mark?" ("+r.mark+")":""),' },
  { label: 'workbook: the Base File sheet',
    from: '      bf.push([h.client,h.name,h.category,h.asset,h.folio,ENGINE.amcDisplay(h.amc),h.product,h.distributor,h.units,h.invR,h.mvR,h.glR,model.unit.v(h.invCr),model.unit.v(h.cmvCr),model.unit.v(h.glCr),\n' +
      '        (h.allocFrac!=null?h.allocFrac*100:null),(h.xirrFrac!=null?h.xirrFrac*100:null),(h.bmxirrFrac!=null?h.bmxirrFrac*100:null),h.days]);\n',
    to: '      /* CR-0056: a holding whose rows state different XIRRs is written row by row, as in the file */\n' +
      '      ((h.folioGap&&h.folioLines)||[h]).forEach(function(l){\n' +
      '      var al=l===h?h.allocFrac:null;\n' +
      '      bf.push([h.client,h.name,h.category,h.asset,l.folio,ENGINE.amcDisplay(h.amc),h.product,h.distributor,l.units,l.invR,l.mvR,l.glR,model.unit.v(l.invCr),model.unit.v(l.cmvCr),model.unit.v(l.glCr),\n' +
      '        (al!=null?al*100:null),(l.xirrFrac!=null?l.xirrFrac*100:null),(l.bmxirrFrac!=null?l.bmxirrFrac*100:null),l.days]);\n' +
      '      });\n' },
  /* ---- screen ---- */
  { label: 'screen: the upload keeps each cell\'s format',
    from: "        var wb=XLSX.read(new Uint8Array(ev.target.result),{type:'array',cellDates:true});\n        var sh=wb.Sheets['Base File']||wb.Sheets[wb.SheetNames[0]];\n        var aoa=XLSX.utils.sheet_to_json(sh,{header:1,raw:true});\n",
    to: "        var wb=XLSX.read(new Uint8Array(ev.target.result),{type:'array',cellDates:true,cellNF:true});\n        var sh=wb.Sheets['Base File']||wb.Sheets[wb.SheetNames[0]];\n        var aoa=E.baseAoa(XLSX,sh);   /* CR-0056: an XIRR typed as 12.5% is 12.5 */\n" },
  { label: 'screen: the mark on a computed XIRR',
    from: "if(c.key==='xirr') return '<td>'+((r.level!=='item'&&r.xirr==null)?'NA':pe(r.xirr))+",
    to: "if(c.key==='xirr') return '<td>'+((r.level!=='item'&&r.xirr==null)?'NA':pe(r.xirr))+(r.mark?' ('+r.mark+')':'')+" },
  { label: 'screen: the Fund IRR page',
    from: "padding:7px 9px\">'+pc(x.fund)+'</td>'+\n",
    to: "padding:7px 9px\">'+(x.fund==null&&x.fundText?x.fundText:pc(x.fund)+(x.mark?' ('+x.mark+')':''))+'</td>'+   /* CR-0056 */\n" },
  { label: 'screen: a rebalancing reason quotes one XIRR for a client, never one row\'s',
    from: "          if(r.level!=='item') return;\n",
    to: "          if(r.level!=='item'||r.part>1) return;\n          if(r.part){ (idx[r.label]||(idx[r.label]=[])).push({client:c.name,xirr:null,bmxirr:null}); return; }   /* CR-0056: listed row by row, so it has no one XIRR */\n" },
]);
