/* ============================================================================
   2026-12-26 - W-260 (CR-0036 item 6): the laggards of the Fund IRR tab and
   slide are the five lines furthest behind their benchmark: XIRR less
   benchmark XIRR, or, where a line has no such pair, its 3Y (else 1Y) return
   less its category benchmark's on the Performance table. Never by smallest
   contribution; liquid and overnight funds are not ranked. The contributors
   keep their rule. The new dashboard: engine/returns/contributions.ts.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-4-laggards.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("W-260 (CR-0036 item 6): laggards by return against benchmark", [
  { label: "engine block: /* CR-0036: the benchmark a holding's 3Y or 1Y return is set against in the lagg",
    from: [
      "    return (e&&/debt/i.test(e.category||\"\")&&!/debt/i.test(c))?(\"Debt \"+h.perfSrc):c;",
      "  }",
    ].join('\n'),
    to: [
      "    return (e&&/debt/i.test(e.category||\"\")&&!/debt/i.test(c))?(\"Debt \"+h.perfSrc):c;",
      "  }",
      "  /* CR-0036: the benchmark a holding's 3Y or 1Y return is set against in the laggards: its Performance category's own, the new",
      "     dashboard's table (app/src/config/performance.json); null where that table names none (a global fund, a fund of funds, a",
      "     commodity, equity savings, balanced advantage and multi asset funds) */",
      "  var HYB_BENCH=[[/ arbitrage /,'Nifty 50 Arbitrage'],[/ (conservative|debt oriented) |hybrid 85/,'CRISIL Hybrid 85+15 - Conservative Index'],[/ equity savings /,null],",
      "    [/ (balanced advantage|dynamic asset) /,null],[/ multi asset /,null],[/ hybrid | (aggressive|equity oriented) /,'CRISIL Hybrid 35+65 - Aggressive Index']];",
      "  var ALT_BENCH=[[/ (debt|bond|bonds) /,'debt'],[/ (fixed income|credit|lending) /,null],[/ (global|international|overseas) /,null],[/large.*mid|mid.*large/,'Nifty LargeMidcap 250 - TRI'],",
      "    [/large/,'Nifty 100 - TRI'],[/mid/,'Nifty Midcap 150 - TRI'],[/small/,'Nifty Smallcap 250 - TRI'],[/flexi/,'Nifty 500 - TRI'],[/multi.*cap/,'Nifty 500 Multicap 50:25:25 - TRI'],",
      "    [/value|contra/,'BSE 500 - TRI'],[/dividend/,'Nifty Dividend Opportunities 50 - TRI'],[/index fund|etf/,'Nifty 50 - TRI'],[/./,'Nifty 500 - TRI']];",
      "  function ownBench(cat,bucket,name,allEquity,allDebt){",
      "    var w=' '+String(cat||'').toLowerCase().replace(/&/g,' and ').split(/[^a-z0-9]+/).filter(Boolean).join(' ')+' ';",
      "    var first=function(list){ for(var i=0;i<list.length;i++) if(list[i][0].test(w)) return list[i][1]; return null; };",
      "    if(bucket==='Equity MF'){ var b=groupBench(cat); return b==='Nifty 50 - TRI'&&/next\\s*50|nifty\\s*junior/i.test(String(name||''))?'Nifty Next 50 - TRI':b; }",
      "    if(bucket==='Hybrid MF') return first(HYB_BENCH);",
      "    if(bucket==='Debt MF') return benchmarkFor(cat,bucket,{});",
      "    if(bucket==='PMS'||bucket==='AIF'){ var a=first(ALT_BENCH); return a==='debt'?(allDebt?'CRISIL Composite Bond Index':null):(allEquity?a:null); }",
      "    return null;",
      "  }",
    ].join('\n') },
  { label: "engine block: /* ---- Top-5 Contributors by contribution, laggards by return against benchmark",
    from: [
      "    /* ---- Top-5 Contributors / Laggards by sum-weighted contribution (portfolio-wide) ----",
      "       Contribution = % allocation x Fund XIRR (each holding's share of the portfolio IRR). Contributors",
      "       = highest contribution; laggards = lowest (negative where a holding is loss-making). 'drags'",
      "       (holdings with a negative contribution) feeds the Threats narrative below. */",
    ].join('\n'),
    to: [
      "    /* ---- Top-5 Contributors by contribution, laggards by return against benchmark (portfolio-wide) ----",
      "       Contribution = % allocation x Fund XIRR (each holding's share of the portfolio IRR). 'drags' (holdings with a negative",
      "       contribution) feeds the Threats narrative below.",
      "       CR-0036 (item 6, the owner's brief of 26 Dec 2026; the new dashboard's engine/returns/contributions.ts): the laggards are",
      "       the five lines furthest behind their benchmark, by XIRR less benchmark XIRR, or where a line lacks either by its 3Y, else",
      "       1Y, return less its category benchmark's on the Performance table (Regular plan); never by contribution. Liquid and",
      "       overnight funds are not ranked. A line's XIRR: its one holding's, or the pooled one of several, or the one rate they all",
      "       state; never an average. */",
      "    function lagExcess(h){",
      "      if(!h.perfKey) return null;",
      "      var bk=bucketOf(h), src=bk===\"PMS\"?PMSP[h.perfKey]:(bk===\"AIF\"?AIFP[h.perfKey]:(/ MF$/.test(bk)?MFP[h.perfKey]:null));",
      "      if(!src||perfOtherDate(bk,src,REF)) return null;   /* CR-0018 */",
      "      var cat=perfCat(h,REF), grp=(perfByBucket[bk]||[]).filter(function(x){ return perfCat(x,REF)===cat; });",
      "      var book=REF[bk+\"_PERF\"]||{};",
      "      var bn=ownBench(cat,bk,h.name,grp.every(function(x){ return x.asset===\"Equity\"; }),grp.every(function(x){ return x.asset===\"Debt\"||/debt/i.test((book[x.perfKey]||{}).category||\"\"); }));",
      "      if(!bn) return null;",
      "      var BR=(perfOwnDate(bk,REF)&&REF.PA_BENCH)||REF.BENCH_RET||{}, b=BR[normBench(bn)], ts=[\"3Y\",\"1Y\"];",
      "      if(!b) return null;",
      "      for(var i=0;i<2;i++){ var x=(src.r||{})[ts[i]], y=(b.r||{})[ts[i]]; if(typeof x===\"number\"&&isFinite(x)&&typeof y===\"number\"&&isFinite(y)) return {gap:x-y,basis:ts[i]}; }",
      "      return null;",
      "    }",
    ].join('\n') },
  { label: "engine block: var byName={}, all={}, allO=[];",
    from: [
      "      var byName={};",
    ].join('\n'),
    to: [
      "      var byName={}, all={}, allO=[];",
    ].join('\n') },
  { label: "engine block: if(!(h.cmvCr>0)) return;",
    from: [
      "        if(h.xirrFrac==null || !(h.cmvCr>0)) return;",
      "        var k=h.name||'\u2014';",
    ].join('\n'),
    to: [
      "        if(!(h.cmvCr>0)) return;",
      "        var k=h.name||'\u2014';",
      "        if(!all[k]){ all[k]={name:k,cmv:0,hs:[]}; allO.push(all[k]); }",
      "        all[k].cmv+=h.cmvCr; all[k].hs.push(h);",
      "        var rate=h.xirrFrac!=null?h.xirrFrac:h.contribRate;",
      "        if(rate==null) return;",
    ].join('\n') },
  { label: "engine block: g.cmv+=h.cmvCr; g.wx+=rate*h.cmvCr;",
    from: [
      "        g.cmv+=h.cmvCr; g.wx+=h.xirrFrac*h.cmvCr;",
    ].join('\n'),
    to: [
      "        g.cmv+=h.cmvCr; g.wx+=rate*h.cmvCr;",
      "      });",
      "      allO.forEach(function(a){",
      "        var one=function(f){ var v0=a.hs[0][f]; return v0!=null&&a.hs.every(function(h){ return h[f]!=null&&Math.abs(h[f]-v0)<=1e-8; })?v0:null; };",
      "        a.f=one(\"xirrFrac\"); a.b=one(\"bmxirrFrac\");",
      "        if(a.hs.length>1&&IRRO){ var s=sleeveXirr(a.hs); if(s.f!=null) a.f=s.f; if(s.b!=null) a.b=s.b; }",
    ].join('\n') },
  { label: "engine block: /* contribution to portfolio IRR = % allocation x Fund XIRR (in %-points) */",
    from: [
      "        /* sum-weighted contribution to portfolio IRR = % allocation x Fund XIRR (in %-points) */",
      "        return {name:g.name, cmv:g.cmv, alloc:alloc, fund:f*100, contrib:alloc*f};",
    ].join('\n'),
    to: [
      "        /* contribution to portfolio IRR = % allocation x Fund XIRR (in %-points) */",
      "        return {name:g.name, cmv:g.cmv, alloc:alloc, fund:all[k].f!=null?all[k].f*100:null, contrib:alloc*f};",
    ].join('\n') },
  { label: "engine block: var parked=0, notRanked=0, behind=[];",
    from: [
      "      var cset={}; contributors.forEach(function(x){cset[x.name]=1;});",
      "      var laggards=arr.slice().filter(function(x){return !cset[x.name];})",
      "                     .sort(function(a,b){ return (a.contrib-b.contrib) || (a.alloc-b.alloc) || (a.cmv-b.cmv); })",
      "                     .slice(0,5);",
    ].join('\n'),
    to: [
      "      var parked=0, notRanked=0, behind=[];",
      "      if(totalCMV>0) allO.forEach(function(a){",
      "        if(a.hs.some(function(h){ return /\\b(liquid|overnight)\\b/i.test((h.category||\"\")+\" \"+(h.name||\"\")); })){ parked++; return; }",
      "        var x=(a.f!=null&&a.b!=null)?{gap:a.f*100-a.b*100,basis:\"xirr\"}:null;",
      "        if(!x) a.hs.forEach(function(h){ if(!x) x=lagExcess(h); });",
      "        if(!x){ notRanked++; return; }",
      "        if(!(Number(x.gap.toFixed(2))<0)) return;",
      "        behind.push({name:a.name,cmv:a.cmv,alloc:a.cmv/totalCMV*100,fund:a.f!=null?a.f*100:null,gap:x.gap,basis:x.basis});",
      "      });",
      "      var laggards=behind.sort(function(a,b){ return (a.gap-b.gap) || (b.cmv-a.cmv); }).slice(0,5);",
    ].join('\n') },
  { label: "engine block: var pl=function(n,one,many){ return n+\" \"+(n===1?one:many); }, out=[];",
    from: [
      "      return { contributors: contributors, laggards: laggards, drags: drags };",
    ].join('\n'),
    to: [
      "      var pl=function(n,one,many){ return n+\" \"+(n===1?one:many); }, out=[];",
      "      if(parked) out.push(pl(parked,\"liquid or overnight fund is\",\"liquid or overnight funds are\")+\" not ranked\");",
      "      if(notRanked) out.push(pl(notRanked,\"line has\",\"lines have\")+\" no return against a benchmark\");",
      "      var note=\"Laggards: \"+(laggards.length?(\"ranked by XIRR less benchmark XIRR\"+(laggards.some(function(x){ return x.basis!==\"xirr\"; })?\", or by 3Y (else 1Y) return less the category benchmark where marked\":\"\")+\", furthest behind first\"):\"no line is behind its benchmark\")+(out.length?(\"; \"+out.join(\"; \")):\"\")+\".\";",
      "      return { contributors: contributors, laggards: laggards, drags: drags, parked: parked, notRanked: notRanked, lagNote: note,",
      "        lagEmpty: notRanked>0?\"No ranked line is behind its benchmark.\":\"No line is behind its benchmark.\" };",
    ].join('\n') },
  { label: "engine block: var irrTop = contribLag.drags.slice(0,3).map(function(x){ return x.name+\" (\"+(x.",
    from: [
      "      var irrTop = contribLag.drags.slice(0,3).map(function(x){ return x.name+\" (\"+pct2(x.fund)+\" IRR, \"+pct2(x.contrib)+\" contribution)\"; });",
    ].join('\n'),
    to: [
      "      var irrTop = contribLag.drags.slice(0,3).map(function(x){ return x.name+\" (\"+(x.fund==null?\"\":pct2(x.fund)+\" IRR, \")+pct2(x.contrib)+\" contribution)\"; });",
    ].join('\n') },
  { label: "exporters: /* CR-0036: a laggard's last column is its return against its benchmark, as in t",
    from: [
      "      function buildTbl(list, titleTxt, titleFill, titleColor, emptyTxt){",
    ].join('\n'),
    to: [
      "      /* CR-0036: a laggard's last column is its return against its benchmark, as in the engine's lagNote */",
      "      function gapC(x){ return x.gap.toFixed(2)+' pp'+(x.basis==='xirr'?'':' ('+x.basis+')'); }",
      "      function buildTbl(list, titleTxt, titleFill, titleColor, emptyTxt, lag){",
    ].join('\n') },
  { label: "exporters: var hdr=[hc('Instrument','left'),hc('Market Value ('+U.lab+')','center'),hc('% A",
    from: [
      "        var hdr=[hc('Instrument','left'),hc('Market Value ('+U.lab+')','center'),hc('% Allocation','center'),hc('Fund XIRR (%)','center'),hc('Contribution (%)','center')];",
    ].join('\n'),
    to: [
      "        var hdr=[hc('Instrument','left'),hc('Market Value ('+U.lab+')','center'),hc('% Allocation','center'),hc('Fund XIRR (%)','center'),hc(lag?'XIRR less Benchmark':'Contribution (%)','center')];",
    ].join('\n') },
  { label: "exporters: var cc=(lag||(x.contrib!=null&&x.contrib<0))?C.red:'1E5631';",
    from: [
      "            var cc=(x.contrib!=null&&x.contrib<0)?C.red:'1E5631';",
    ].join('\n'),
    to: [
      "            var cc=(lag||(x.contrib!=null&&x.contrib<0))?C.red:'1E5631';",
    ].join('\n') },
  { label: "exporters: cell(lag?gapC(x):pctC(x.contrib),{align:'center',fontSize:9.5,bold:true,color:cc",
    from: [
      "              cell(pctC(x.contrib),{align:'center',fontSize:9.5,bold:true,color:cc}) ]);",
    ].join('\n'),
    to: [
      "              cell(lag?gapC(x):pctC(x.contrib),{align:'center',fontSize:9.5,bold:true,color:cc}) ]);",
    ].join('\n') },
  { label: "exporters: sx.addTable(buildTbl(cl.laggards,'TOP 5 LAGGARDS (Against Benchmark)','931621','",
    from: [
      "      sx.addTable(buildTbl(cl.laggards,'TOP 5 LAGGARDS (By Weighted Contribution)','931621','FFFFFF','No laggards to show.'),",
    ].join('\n'),
    to: [
      "      sx.addTable(buildTbl(cl.laggards,'TOP 5 LAGGARDS (Against Benchmark)','931621','FFFFFF',cl.lagEmpty||'No laggards to show.',true),",
    ].join('\n') },
  { label: "exporters: foot(sx,'*Contributors ranked by contribution (% Allocation \u00d7 Fund XIRR). '+(cl.",
    from: [
      "      foot(sx,'*Holdings ranked by sum-weighted contribution (Contribution = % Allocation \u00d7 Fund XIRR). '+(model.irrActive?('Transaction-based XIRR as on '+(model.irrAsOn||'\u2014')+'.'):'XIRR from the base file.')+' Portfolio as on '+model.meta.asOnDate+'.');",
    ].join('\n'),
    to: [
      "      foot(sx,'*Contributors ranked by contribution (% Allocation \u00d7 Fund XIRR). '+(cl.lagNote?cl.lagNote+' ':'')+(model.irrActive?('Transaction-based XIRR as on '+(model.irrAsOn||'\u2014')+'.'):'XIRR from the base file.')+' Portfolio as on '+model.meta.asOnDate+'.');",
    ].join('\n') },
  { label: "page script: /* CR-0036: a laggard's last column is its return against its benchmark */",
    from: [
      "    function tbl(title, list, titleBg, titleFg, emptyTxt){",
    ].join('\n'),
    to: [
      "    /* CR-0036: a laggard's last column is its return against its benchmark */",
      "    function gapT(x){ return x.gap.toFixed(2)+' pp'+(x.basis==='xirr'?'':' ('+x.basis+')'); }",
      "    function tbl(title, list, titleBg, titleFg, emptyTxt, lag){",
    ].join('\n') },
  { label: "page script: '<tr>'+th('Instrument','left')+th('Market Value ('+U.lab+')','center')+th('% All",
    from: [
      "        '<tr>'+th('Instrument','left')+th('Market Value ('+U.lab+')','center')+th('% Allocation','center')+th('Fund XIRR (%)','center')+th('Contribution (%)','center')+'</tr>';",
    ].join('\n'),
    to: [
      "        '<tr>'+th('Instrument','left')+th('Market Value ('+U.lab+')','center')+th('% Allocation','center')+th('Fund XIRR (%)','center')+th(lag?'XIRR less Benchmark':'Contribution (%)','center')+'</tr>';",
    ].join('\n') },
  { label: "page script: var cc=(lag||(x.contrib!=null&&x.contrib<0))?'#931621':'#1E5631';",
    from: [
      "        var cc=(x.contrib!=null&&x.contrib<0)?'#931621':'#1E5631';",
    ].join('\n'),
    to: [
      "        var cc=(lag||(x.contrib!=null&&x.contrib<0))?'#931621':'#1E5631';",
    ].join('\n') },
  { label: "page script: '<td style=\"'+BD+'text-align:center;padding:7px 9px;font-weight:700;color:'+cc+'",
    from: [
      "          '<td style=\"'+BD+'text-align:center;padding:7px 9px;font-weight:700;color:'+cc+'\">'+pc(x.contrib)+'</td></tr>';",
    ].join('\n'),
    to: [
      "          '<td style=\"'+BD+'text-align:center;padding:7px 9px;font-weight:700;color:'+cc+'\">'+(lag?gapT(x):pc(x.contrib))+'</td></tr>';",
    ].join('\n') },
  { label: "page script: '<div class=\"sub\">Contributors: portfolio holdings ranked by contribution to por",
    from: [
      "      '<div class=\"sub\">Portfolio holdings ranked by sum-weighted contribution to portfolio IRR (Contribution = % Allocation &times; Fund XIRR). Top contributors add the most to portfolio return; laggards contribute the least (negative where the holding is loss-making). '+note+' Portfolio as on '+model.meta.asOnDate+'.</div>'+",
    ].join('\n'),
    to: [
      "      '<div class=\"sub\">Contributors: portfolio holdings ranked by contribution to portfolio IRR (Contribution = % Allocation &times; Fund XIRR). '+(cl.lagNote||'')+' '+note+' Portfolio as on '+model.meta.asOnDate+'.</div>'+",
    ].join('\n') },
  { label: "page script: tbl('TOP 5 LAGGARDS (Against Benchmark)', cl.laggards, '#931621', '#FFFFFF', cl.",
    from: [
      "      tbl('TOP 5 LAGGARDS (By Weighted Contribution)', cl.laggards, '#931621', '#FFFFFF', 'No laggards to show.')+",
    ].join('\n'),
    to: [
      "      tbl('TOP 5 LAGGARDS (Against Benchmark)', cl.laggards, '#931621', '#FFFFFF', cl.lagEmpty||'No laggards to show.', true)+",
    ].join('\n') },
]);
