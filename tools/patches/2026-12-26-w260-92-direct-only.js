/* ============================================================================
   2026-12-26 - W-260 (CR-0036 round 2, item 10): the scheme the data holds
   only as a Direct plan says so.

   The Performance tab, slide and sheet mark a scheme whose Regular list row
   carries a Direct plan's figures, because the data holds no other plan of
   it, in the new dashboard's words; the note on a Direct-plan holding then
   does not say "as for every fund of this table". The figures are as before.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-26-w260-92-direct-only.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0036: the Direct-only mark", [
  { label: "engine block: var _mf=/ MF$/.test(bd.key), _hd=_mf&&!ltDirect(h.perfKey)&&ltDirect(h.name);",
    from: [
      "          var _hd=/ MF$/.test(bd.key)&&!ltDirect(h.perfKey)&&ltDirect(h.name);",
    ].join('\n'),
    to: [
      "          var _mf=/ MF$/.test(bd.key), _hd=_mf&&!ltDirect(h.perfKey)&&ltDirect(h.name);",
    ].join('\n') },
  { label: "engine block: if(_mf&&ltDirect(h.perfKey)) seen[h.perfKey].directOnly=true; /* the data holds ",
    from: [
      "          seen[h.perfKey]=brows[brows.length-1]; if(_hd) seen[h.perfKey].heldDirect=true;",
    ].join('\n'),
    to: [
      "          seen[h.perfKey]=brows[brows.length-1]; if(_hd) seen[h.perfKey].heldDirect=true;",
      "          if(_mf&&ltDirect(h.perfKey)) seen[h.perfKey].directOnly=true;   /* the data holds only a Direct plan of the scheme */",
    ].join('\n') },
  { label: "exporters: var trows=[hrow], _shown=[];",
    from: [
      "        var trows=[hrow], _hd=false;",
    ].join('\n'),
    to: [
      "        var trows=[hrow], _shown=[];",
    ].join('\n') },
  { label: "exporters: _shown.push(r);",
    from: [
      "            if(r.heldDirect) _hd=true;",
      "            var line=[cell(r.name+(r.heldDirect?\" d\":\"\"),{fontSize:7.5})];",
    ].join('\n'),
    to: [
      "            _shown.push(r);",
      "            var line=[cell(r.name+(window.planMark(r)?\" \"+window.planMark(r):\"\"),{fontSize:7.5})];",
    ].join('\n') },
  { label: "exporters: foot(s,\"*Performance as on \"+(_own?_own[1]:(_pDir&&model.performance.directAsOn)",
    from: [
      "        foot(s,\"*Performance as on \"+(_own?_own[1]:(_pDir&&model.performance.directAsOn)||model.meta.dataDates.performance)+(model.performance.hasDirect&&!_own&&!/^Direct Equity/.test(bk.key)?(\" \u00b7 \"+(_pDir?\"Direct\":\"Regular\")+\" Plan\"):\"\")+\". Benchmark (TRI) rows in honey. Annualised for \u22651Y. Missing data shown as \u2014.\"+(_hd?\" \"+window.HELD_DIRECT_NOTE:\"\"));",
    ].join('\n'),
    to: [
      "        foot(s,\"*Performance as on \"+(_own?_own[1]:(_pDir&&model.performance.directAsOn)||model.meta.dataDates.performance)+(model.performance.hasDirect&&!_own&&!/^Direct Equity/.test(bk.key)?(\" \u00b7 \"+(_pDir?\"Direct\":\"Regular\")+\" Plan\"):\"\")+\". Benchmark (TRI) rows in honey. Annualised for \u22651Y. Missing data shown as \u2014.\"+window.planNotes(_shown,bk.rows));",
    ].join('\n') },
  { label: "exporters: model.performance.buckets.forEach(function(bk){ var t=window.planNotes(bk.rows);",
    from: [
      "    if(model.performance.buckets.some(function(bk){ return bk.rows.some(function(r){ return r.heldDirect; }); })) pf.push([window.HELD_DIRECT_NOTE]);",
    ].join('\n'),
    to: [
      "    model.performance.buckets.forEach(function(bk){ var t=window.planNotes(bk.rows); if(t) pf.push([bk.key+\":\"+t]); });",
    ].join('\n') },
  { label: "exporters: var line=[r.name+(window.planMark(r)?\" \"+window.planMark(r):\"\"),isoToDMY(r.incep",
    from: [
      "          var line=[r.name+(r.heldDirect?\" d\":\"\"),isoToDMY(r.inception||\"\u2014\"),num(r.aum)?\"\u2014\":Math.round(r.aum)];",
    ].join('\n'),
    to: [
      "          var line=[r.name+(window.planMark(r)?\" \"+window.planMark(r):\"\"),isoToDMY(r.inception||\"\u2014\"),num(r.aum)?\"\u2014\":Math.round(r.aum)];",
    ].join('\n') },
  { label: "parsers: window.planNotes=function(rows,all){",
    from: [
      "  window.HELD_DIRECT_NOTE=\"d Held in the Direct plan: the figures shown are the Regular plan's, as for every fund of this table.\";",
    ].join('\n'),
    to: [
      "  window.planNotes=function(rows,all){",
      "    var n=rows.filter(function(r){ return r.directOnly; }).length, d=rows.some(function(r){ return r.heldDirect; });",
      "    var mixed=(all||rows).some(function(r){ return r.directOnly; });",
      "    return (n?\" \\u2020 \"+n+(n===1?\" scheme has\":\" schemes have\")+\" only a Direct plan: the figures are that plan's.\":\"\")+",
      "      (d?\" d Held in the Direct plan: the figures shown are the Regular plan's\"+(mixed?\".\":\", as for every fund of this table.\"):\"\");",
      "  };",
      "  window.planMark=function(r){ return r.directOnly?\"\\u2020\":(r.heldDirect?\"d\":\"\"); };",
    ].join('\n') },
  { label: "page script: var line='<tr><td>'+r.name+(window.planMark(r)?' <sup>'+window.planMark(r)+'</su",
    from: [
      "        var line='<tr><td>'+r.name+(r.heldDirect?' <sup>d</sup>':'')+'</td><td style=\"text-align:center\">'+isoToDMY(r.inception||'\u2014')+'</td><td>'+(r.aum==null?'\u2014':Math.round(r.aum).toLocaleString('en-IN'))+'</td>';",
    ].join('\n'),
    to: [
      "        var line='<tr><td>'+r.name+(window.planMark(r)?' <sup>'+window.planMark(r)+'</sup>':'')+'</td><td style=\"text-align:center\">'+isoToDMY(r.inception||'\u2014')+'</td><td>'+(r.aum==null?'\u2014':Math.round(r.aum).toLocaleString('en-IN'))+'</td>';",
    ].join('\n') },
  { label: "page script: html+='<div class=\"card\"><h3>Performance Sheet \u2014 '+bk.key+(P.hasDirect?(' ('+(pl",
    from: [
      "      html+='<div class=\"card\"><h3>Performance Sheet \u2014 '+bk.key+(P.hasDirect?(' ('+(planDir?'Direct':'Regular')+' Plan)'):'')+'</h3><div class=\"sub\">*Performance as on '+asOn+(P.hasDirect?(' \u00b7 '+(planDir?'Direct':'Regular')+' Plan'):'')+'. Annualised for \u22651Y. Missing data shown as \u2014.'+(bk.rows.some(function(r){ return r.heldDirect; })?' '+window.HELD_DIRECT_NOTE:'')+'</div>'+",
    ].join('\n'),
    to: [
      "      html+='<div class=\"card\"><h3>Performance Sheet \u2014 '+bk.key+(P.hasDirect?(' ('+(planDir?'Direct':'Regular')+' Plan)'):'')+'</h3><div class=\"sub\">*Performance as on '+asOn+(P.hasDirect?(' \u00b7 '+(planDir?'Direct':'Regular')+' Plan'):'')+'. Annualised for \u22651Y. Missing data shown as \u2014.'+window.planNotes(bk.rows)+'</div>'+",
    ].join('\n') },
]);
