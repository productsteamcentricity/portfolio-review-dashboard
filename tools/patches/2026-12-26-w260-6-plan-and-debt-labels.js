/* ============================================================================
   2026-12-26 - W-260 (CR-0036 items 10 and 12): what the Performance sheet
   and the debt averages say of themselves.

   - The Performance tab, slide and sheet name the plan shown; a row that
     stands for a holding of the Direct plan is marked "d" and says that the
     figures are the Regular plan's. The figures are as before.
   - The yield to maturity and the modified duration print with their basis:
     the debt funds and the debt part of the hybrid funds, as the issuers and
     the ratings. The figures are as before.
   The new dashboard: engine/returns/performance.ts, views/lookthrough.ts.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-6-plan-and-debt-labels.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("W-260 (CR-0036 items 10, 12): the plan shown, and the basis of the debt averages", [
  { label: "engine block: who:nHyb?\"debt funds and the debt part of hybrid funds\":\"debt funds\", /* CR-0036",
    from: [
      "      return { avgYTM: yD>0?yN/yD:null, avgModDur: mD>0?mN/mD:null, mfCount:n, hybridCount:nHyb,",
    ].join('\n'),
    to: [
      "      return { avgYTM: yD>0?yN/yD:null, avgModDur: mD>0?mN/mD:null, mfCount:n, hybridCount:nHyb,",
      "        who:nHyb?\"debt funds and the debt part of hybrid funds\":\"debt funds\",   /* CR-0036 (item 12): the basis, beside both averages */",
    ].join('\n') },
  { label: "engine block: avgYTM: _dmf.avgYTM, avgModDur: _dmf.avgModDur, mfCount: _dmf.mfCount, hybridCou",
    from: [
      "      avgYTM: _dmf.avgYTM, avgModDur: _dmf.avgModDur, mfCount: _dmf.mfCount, hybridCount: _dmf.hybridCount, basis: _dmf.basis",
    ].join('\n'),
    to: [
      "      avgYTM: _dmf.avgYTM, avgModDur: _dmf.avgModDur, mfCount: _dmf.mfCount, hybridCount: _dmf.hybridCount, avgWho: _dmf.who, basis: _dmf.basis",
    ].join('\n') },
  { label: "engine block: /* CR-0036 (item 10): the Regular list shows the Regular plan's figures for ever",
    from: [
      "          if (seen[h.perfKey]) return; seen[h.perfKey]=1;",
    ].join('\n'),
    to: [
      "          /* CR-0036 (item 10): the Regular list shows the Regular plan's figures for every fund; a row a Direct-plan holding stands in",
      "             says so */",
      "          var _hd=/ MF$/.test(bd.key)&&!ltDirect(h.perfKey)&&ltDirect(h.name);",
      "          if (seen[h.perfKey]){ if(_hd&&seen[h.perfKey]!==1) seen[h.perfKey].heldDirect=true; return; }",
    ].join('\n') },
  { label: "engine block: seen[h.perfKey]=brows[brows.length-1]; if(_hd) seen[h.perfKey].heldDirect=true;",
    from: [
      "            r:src.r||{}, mcap:src.mcap||{}, debt:src.debt||{}});",
    ].join('\n'),
    to: [
      "            r:src.r||{}, mcap:src.mcap||{}, debt:src.debt||{}});",
      "          seen[h.perfKey]=brows[brows.length-1]; if(_hd) seen[h.perfKey].heldDirect=true;",
    ].join('\n') },
  { label: "exporters: kpi(sd,0.12,1.10,3.18,_dn(da.avgModDur),\"Modified duration in years\"+(da.avgWho?",
    from: [
      "      kpi(sd,0.12,1.10,3.18,_dn(da.avgModDur),\"Avg Modified Duration (yrs)\");",
      "      kpi(sd,3.40,1.10,3.18,_dn(da.avgYTM)+(da.avgYTM==null?\"\":\"%\"),\"Avg YTM\");",
    ].join('\n'),
    to: [
      "      kpi(sd,0.12,1.10,3.18,_dn(da.avgModDur),\"Modified duration in years\"+(da.avgWho?\" (\"+da.avgWho+\")\":\"\"));",
      "      kpi(sd,3.40,1.10,3.18,_dn(da.avgYTM)+(da.avgYTM==null?\"\":\"%\"),\"Yield to maturity\"+(da.avgWho?\" (\"+da.avgWho+\")\":\"\"));",
    ].join('\n') },
  { label: "exporters: var _pDir=!!(model.performance&&model.performance.hasDirect&&model.performance.p",
    from: [
      "          }",
      "        }",
      "      }",
      "    })();",
      "",
    ].join('\n'),
    to: [
      "          }",
      "        }",
      "      }",
      "    })();",
      "",
      "    var _pDir=!!(model.performance&&model.performance.hasDirect&&model.performance.plan==='dir');   /* CR-0036: the slide names the plan */",
    ].join('\n') },
  { label: "exporters: var trows=[hrow], _hd=false;",
    from: [
      "        var trows=[hrow];",
    ].join('\n'),
    to: [
      "        var trows=[hrow], _hd=false;",
    ].join('\n') },
  { label: "exporters: if(r.heldDirect) _hd=true;",
    from: [
      "            var line=[cell(r.name,{fontSize:7.5})];",
    ].join('\n'),
    to: [
      "            if(r.heldDirect) _hd=true;",
      "            var line=[cell(r.name+(r.heldDirect?\" d\":\"\"),{fontSize:7.5})];",
    ].join('\n') },
  { label: "exporters: foot(s,\"*Performance as on \"+(_own?_own[1]:(_pDir&&model.performance.directAsOn)",
    from: [
      "        foot(s,\"*Performance as on \"+(_own?_own[1]:model.meta.dataDates.performance)+\". Benchmark (TRI) rows in honey. Annualised for \u22651Y. Missing data shown as \u2014.\");",
    ].join('\n'),
    to: [
      "        foot(s,\"*Performance as on \"+(_own?_own[1]:(_pDir&&model.performance.directAsOn)||model.meta.dataDates.performance)+(model.performance.hasDirect&&!_own&&!/^Direct Equity/.test(bk.key)?(\" \u00b7 \"+(_pDir?\"Direct\":\"Regular\")+\" Plan\"):\"\")+\". Benchmark (TRI) rows in honey. Annualised for \u22651Y. Missing data shown as \u2014.\"+(_hd?\" \"+window.HELD_DIRECT_NOTE:\"\"));",
    ].join('\n') },
  { label: "exporters: [\"Modified duration in years\"+(da.avgWho?\" (\"+da.avgWho+\")\":\"\"), da.avgModDur==n",
    from: [
      "        [\"Avg Modified Duration\", da.avgModDur==null?\"\u2014\":(Math.round(da.avgModDur*100)/100).toFixed(2)+\" yrs\"],",
      "        [\"Avg YTM\", da.avgYTM==null?\"\u2014\":(Math.round(da.avgYTM*100)/100).toFixed(2)+\"%\"]];",
    ].join('\n'),
    to: [
      "        [\"Modified duration in years\"+(da.avgWho?\" (\"+da.avgWho+\")\":\"\"), da.avgModDur==null?\"\u2014\":(Math.round(da.avgModDur*100)/100).toFixed(2)+\" yrs\"],",
      "        [\"Yield to maturity\"+(da.avgWho?\" (\"+da.avgWho+\")\":\"\"), da.avgYTM==null?\"\u2014\":(Math.round(da.avgYTM*100)/100).toFixed(2)+\"%\"]];",
    ].join('\n') },
  { label: "exporters: pf.push([\"*Performance as on \"+model.meta.dataDates.performance+(model.performan",
    from: [
      "    pf.push([\"*Performance as on \"+model.meta.dataDates.performance+\". Annualised for \u22651Y. Returns in %. Missing data shown as \u2014.\"]); pf.push([]);",
    ].join('\n'),
    to: [
      "    pf.push([\"*Performance as on \"+model.meta.dataDates.performance+(model.performance.hasDirect?(\" \u00b7 \"+(model.performance.plan==='dir'?\"Direct\":\"Regular\")+\" Plan\"):\"\")+\". Annualised for \u22651Y. Returns in %. Missing data shown as \u2014.\"]);",
      "    if(model.performance.buckets.some(function(bk){ return bk.rows.some(function(r){ return r.heldDirect; }); })) pf.push([window.HELD_DIRECT_NOTE]);",
      "    pf.push([]);",
    ].join('\n') },
  { label: "exporters: var line=[r.name+(r.heldDirect?\" d\":\"\"),isoToDMY(r.inception||\"\u2014\"),num(r.aum)?\"\u2014",
    from: [
      "        else {",
      "          var line=[r.name,isoToDMY(r.inception||\"\u2014\"),num(r.aum)?\"\u2014\":Math.round(r.aum)];",
    ].join('\n'),
    to: [
      "        else {",
      "          var line=[r.name+(r.heldDirect?\" d\":\"\"),isoToDMY(r.inception||\"\u2014\"),num(r.aum)?\"\u2014\":Math.round(r.aum)];",
    ].join('\n') },
  { label: "parsers: /* CR-0036 (item 10): the note of a Performance row a Direct-plan holding stands",
    from: [
      "    return /\\bdirect\\b/i.test(name)?a[1]:a[0];",
      "  }",
    ].join('\n'),
    to: [
      "    return /\\bdirect\\b/i.test(name)?a[1]:a[0];",
      "  }",
      "  /* CR-0036 (item 10): the note of a Performance row a Direct-plan holding stands in, on the tab, the slide and the sheet */",
      "  window.HELD_DIRECT_NOTE=\"d Held in the Direct plan: the figures shown are the Regular plan's, as for every fund of this table.\";",
    ].join('\n') },
  { label: "page script: '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-",
    from: [
      "        '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-align:center;\"><div style=\"font-size:20px;font-weight:bold;color:#000;\">'+_dn(da.avgModDur)+'</div><div style=\"font-size:11px;color:#3a2810;\">Avg Modified Duration (yrs)</div></div>'+",
      "        '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-align:center;\"><div style=\"font-size:20px;font-weight:bold;color:#000;\">'+_dn(da.avgYTM)+(da.avgYTM==null?'':'%')+'</div><div style=\"font-size:11px;color:#3a2810;\">Avg YTM</div></div></div>';",
    ].join('\n'),
    to: [
      "        '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-align:center;\"><div style=\"font-size:20px;font-weight:bold;color:#000;\">'+_dn(da.avgModDur)+'</div><div style=\"font-size:11px;color:#3a2810;\">Modified duration in years'+(da.avgWho?' ('+da.avgWho+')':'')+'</div></div>'+",
      "        '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-align:center;\"><div style=\"font-size:20px;font-weight:bold;color:#000;\">'+_dn(da.avgYTM)+(da.avgYTM==null?'':'%')+'</div><div style=\"font-size:11px;color:#3a2810;\">Yield to maturity'+(da.avgWho?' ('+da.avgWho+')':'')+'</div></div></div>';",
    ].join('\n') },
  { label: "page script: var line='<tr><td>'+r.name+(r.heldDirect?' <sup>d</sup>':'')+'</td><td style=\"te",
    from: [
      "        var line='<tr><td>'+r.name+'</td><td style=\"text-align:center\">'+isoToDMY(r.inception||'\u2014')+'</td><td>'+(r.aum==null?'\u2014':Math.round(r.aum).toLocaleString('en-IN'))+'</td>';",
    ].join('\n'),
    to: [
      "        var line='<tr><td>'+r.name+(r.heldDirect?' <sup>d</sup>':'')+'</td><td style=\"text-align:center\">'+isoToDMY(r.inception||'\u2014')+'</td><td>'+(r.aum==null?'\u2014':Math.round(r.aum).toLocaleString('en-IN'))+'</td>';",
    ].join('\n') },
  { label: "page script: html+='<div class=\"card\"><h3>Performance Sheet \u2014 '+bk.key+(P.hasDirect?(' ('+(pl",
    from: [
      "      html+='<div class=\"card\"><h3>Performance Sheet \u2014 '+bk.key+(P.hasDirect?(' ('+(planDir?'Direct':'Regular')+' Plan)'):'')+'</h3><div class=\"sub\">*Performance as on '+asOn+(P.hasDirect?(' \u00b7 '+(planDir?'Direct':'Regular')+' Plan'):'')+'. Annualised for \u22651Y. Missing data shown as \u2014.</div>'+",
    ].join('\n'),
    to: [
      "      html+='<div class=\"card\"><h3>Performance Sheet \u2014 '+bk.key+(P.hasDirect?(' ('+(planDir?'Direct':'Regular')+' Plan)'):'')+'</h3><div class=\"sub\">*Performance as on '+asOn+(P.hasDirect?(' \u00b7 '+(planDir?'Direct':'Regular')+' Plan'):'')+'. Annualised for \u22651Y. Missing data shown as \u2014.'+(bk.rows.some(function(r){ return r.heldDirect; })?' '+window.HELD_DIRECT_NOTE:'')+'</div>'+",
    ].join('\n') },
  { label: "page script: '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-",
    from: [
      "        '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-align:center;\"><div style=\"font-size:20px;font-weight:bold;color:#000;\">'+dn(da.avgModDur)+'</div><div style=\"font-size:11px;color:#3a2810;\">Avg Modified Duration (yrs)</div></div>'+",
      "        '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-align:center;\"><div style=\"font-size:20px;font-weight:bold;color:#000;\">'+dn(da.avgYTM)+(da.avgYTM==null?'':'%')+'</div><div style=\"font-size:11px;color:#3a2810;\">Avg YTM</div></div></div>';",
    ].join('\n'),
    to: [
      "        '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-align:center;\"><div style=\"font-size:20px;font-weight:bold;color:#000;\">'+dn(da.avgModDur)+'</div><div style=\"font-size:11px;color:#3a2810;\">Modified duration in years'+(da.avgWho?' ('+da.avgWho+')':'')+'</div></div>'+",
      "        '<div style=\"flex:1;background:#DBC8B2;border-radius:5px;padding:10px 12px;text-align:center;\"><div style=\"font-size:20px;font-weight:bold;color:#000;\">'+dn(da.avgYTM)+(da.avgYTM==null?'':'%')+'</div><div style=\"font-size:11px;color:#3a2810;\">Yield to maturity'+(da.avgWho?' ('+da.avgWho+')':'')+'</div></div></div>';",
    ].join('\n') },
]);
