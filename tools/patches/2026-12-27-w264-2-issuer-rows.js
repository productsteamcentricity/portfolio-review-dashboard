/* ============================================================================
   2026-12-27 - W-264 (CR-0040, items 4 and 5): the issuer rows of the debt
   look-through hold issuers, and hold the bonds held directly.

   - A bond held directly has no look-through record. Its name gives its
     issuer, so it enters the issuer rows and the IPS single-issuer row at its
     market value, on that issuer's line. The issuer shares are then of the
     debt looked through and those bonds; the ratings, the sectors, the yield
     and the duration keep their base (none is on file for the bond).
   - Cash, repo, Treasury Bills, gold and silver, derivatives and fund units
     are no issuers. They leave the issuer rows and the single-issuer row, and
     stand beside them (allPct.notIssuers) with their share stated.
   The new dashboard: app/src/engine/lookthrough/issuer-lines.ts and debt.ts.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-27-w264-2-issuer-rows.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0040 (items 4 and 5): the issuer rows of the debt look-through", [
  { label: "engine: the two rules for issuer lines",
    from: "  function normCo(s){ s=String(s||\"\").toLowerCase().replace(/[^a-z0-9 ]/g,\" \").replace(/\\b(ltd|limited|the|inc|corp|co|of|india)\\b/g,\" \"); return s.replace(/\\s+/g,\" \").trim(); }",
    to: [
      "  function normCo(s){ s=String(s||\"\").toLowerCase().replace(/[^a-z0-9 ]/g,\" \").replace(/\\b(ltd|limited|the|inc|corp|co|of|india)\\b/g,\" \"); return s.replace(/\\s+/g,\" \").trim(); }",
      "  /* CR-0040 (items 4 and 5): the lines of a debt look-through's issuer list that are no issuer, and the issuer of a bond held",
      "     directly: the new dashboard's engine/lookthrough/issuer-lines.ts, the same two rules (tests/parity/debt-issuers.parity.test.ts",
      "     reads every issuer name of the reference data through both). notAnIssuer returns the rating map's label the line stands for. */",
      "  var MONEY_MARKET=[[\"treps\"],[\"tri\",\"party\",\"repo\"],[\"cblo\"],[\"ccil\"],[\"clearing\",\"corporation\",\"of\",\"india\"],[\"call\",\"money\"],[\"reverse\",\"repo\"],[\"repo\",\"instruments\"],[\"net\",\"receivables\"],[\"net\",\"payables\"],[\"net\",\"current\",\"asset\"],[\"net\",\"current\",\"assets\"],[\"cash\",\"and\",\"cash\",\"equivalent\"],[\"cash\",\"and\",\"cash\",\"equivalents\"]];",
      "  var NO_COMPANY=/treps|tri.?party\\s*repo|cblo|ccil|net\\s*(?:receivable|current)|reverse\\s*repo|liquid\\s*bees|overnight|^cash\\b|\\brepo\\b/i;",
      "  function notAnIssuer(label){",
      "    var s=String(label||\"\").trim();",
      "    if(s===\"\"||NO_COMPANY.test(s)||/^others?$/i.test(s)||normCo(s)===\"\") return \"Cash & Equivalent\";",
      "    var w=s.toLowerCase().replace(/&/g,\" and \").replace(/([a-z])(\\d)/g,\"$1 $2\").replace(/(\\d)([a-z])/g,\"$1 $2\").split(/[^a-z0-9]+/).filter(function(x){ return x!==\"\"; });",
      "    if(MONEY_MARKET.some(function(r){ for(var i=0;i+r.length<=w.length;i++){ if(r.every(function(x,j){ return w[i+j]===x; })) return true; } return false; })) return \"Cash & Equivalent\";",
      "    if(/treasury\\s*bill|\\bT-?bills?\\b/i.test(s)) return \"SOV\";",
      "    if(/\\b(gold|silver|bullion|commodit(?:y|ies)|precious\\s*metals?)\\b/.test(s.toLowerCase())) return /silver/i.test(s)?\"Silver\":\"Gold\";",
      "    if(/\\bderivat/i.test(s)) return \"Derivatives\";",
      "    if(/\\((?:g|idcw|growth)\\)|\\betfs?\\b|\\bbees\\b/i.test(s)) return \"Mutual Fund Units\";",
      "    return null;",
      "  }",
      "  /* the issuer of a paper from its name: the upload's own rule (parseIssuer) */",
      "  function paperIssuer(name){",
      "    var raw=String(name||\"\").trim(); if(!raw) return \"\";",
      "    if(/government of india|\\bgoi\\b|\\bg-?sec\\b|govt\\.? of india|gov(?:ernment)? stock/i.test(raw)) return \"Government of India\";",
      "    if(/treps|tri[- ]?party repo/i.test(raw)) return \"Tri-Party Repo (TREPS)\";",
      "    if(/clearing corp/i.test(raw)) return \"Clearing Corporation of India Ltd.\";",
      "    /* Matched before any stripping: the leading \"91\"/\"182\"/\"364\" of a treasury",
      "       bill, and a leading coupon on an SDL, both look like a coupon to the",
      "       leading strip and would be eaten, leaving \"Days Treasury Bill - ...\". */",
      "    if(/treasury\\s*bill|\\bT-?bills?\\b|\\bDTB\\b/i.test(raw)) return \"Treasury Bills\";",
      "    if(/net\\s*(?:current asset|receivable)/i.test(raw)) return \"Net Current Asset\";",
      "    var sdl=raw.match(/^\\s*(?:\\d+(?:\\.\\d+)?\\s*%?\\s*)?(.+?)\\s+[-\\u2013\\u2014]?\\s*SDL\\b/i);",
      "    if(sdl) return sdl[1].replace(/\\s+/g,\" \").trim()+\" SDL\";   // the state is the issuer, keep it",
      "    var t=raw;",
      "    t=t.replace(/^\\s*\\d+(?:\\.\\d+)?\\s*%?\\s+/,\"\");                          // leading coupon",
      "    /* Coupon, series and maturity arrive in any order, so loop until stable. */",
      "    for(var _i=0;_i<4;_i++){",
      "      var _b=t;",
      "      t=t.replace(/\\s*\\([^)]*\\)?\\s*$/,\"\");                                 // trailing (...) even if unclosed \u2014 FIRST, or it shields the coupon",
      "      t=t.replace(/\\s+\\d{1,2}[-\\/]?[A-Za-z]{3,4}[-\\/]?\\d{2,4}\\b\\.?/g,\"\");   // maturity, incl. misspelled months",
      "      t=t.replace(/\\s*[-\\u2013\\u2014]?\\s*\\bSR[-.\\s]?\\s?[A-Za-z0-9]+\\b/gi,\"\"); // series e.g. SR-XXV, SR.181",
      "      t=t.replace(/\\s*[-\\u2013\\u2014]?\\s*\\bTR[-\\s]?\\d+\\b/gi,\"\");            // tranche e.g. TR-1",
      "      t=t.replace(/\\s*\\bOP\\s+[IVX]+\\b/gi,\"\");                              // option e.g. OP I",
      "      t=t.replace(/\\s*[-\\u2013\\u2014]?\\s*\\d+(?:\\.\\d+)?\\s*%+/g,\"\");          // coupon anywhere, incl. a doubled \"%%\"",
      "      t=t.replace(/\\s*[-\\u2013\\u2014]\\s*\\d+\\s*D\\b/gi,\"\");                    // tenor e.g. -362D",
      "      t=t.replace(/\\s+(?:PERP|PERPETUAL|CALL|BD|TIER\\s*[\\dIV]+)\\b/gi,\"\");",
      "      t=t.trim();",
      "      if(t===_b) break;",
      "    }",
      "    /* Trailing spaces, dashes and commas only \u2014 never the full stop, which",
      "       belongs to \"Ltd.\" and whose removal would mint a second issuer. */",
      "    t=t.replace(/[\\s\\u2013\\u2014,\\-]+$/,\"\").replace(/\\(\\s*\\)/g,\"\").replace(/\\s{2,}/g,\" \").trim();",
      "    if(!t) return raw;",
      "    if(t===t.toUpperCase() && /[A-Z]/.test(t)){ t=t.toLowerCase().replace(/\\b([a-z])/g,function(m,c){return c.toUpperCase();}).replace(/\\bLtd\\b/i,\"Ltd\").replace(/\\bLimited\\b/i,\"Limited\"); }",
      "    return t;",
      "  }",
      "  var BOND_PAPER=/(?:^|[\\s\\-\\u2013\\u2014,]+)(?:(?:secured|unsecured|listed|unlisted|rated|redeemable|senior|subordinated|sub[\\s-]?debt|taxable|tax[\\s-]?free|zero[\\s-]?coupon|perpetual|perp|non[\\s-]?convertible|corporate|at-?1|tier[\\s-]?(?:\\d|i{1,2}))[\\s-]+)*(?:ncds?|bonds?|debentures?)\\b.*$/i;",
      "  function bondIssuer(name){",
      "    var p=paperIssuer(name), t=p.replace(BOND_PAPER,\"\").replace(/[\\s,\\-\\u2013\\u2014]+(?:19|20)\\d{2}\\s*$/,\"\").trim();",
      "    return t!==\"\"?t:String(name).trim();",
      "  }",
      "  function issuerKey(label){ return normCo(label)||String(label).trim().toLowerCase(); }",
    ].join('\n') },
  { label: "engine: the bonds held directly and the lines that are no issuer",
    from: "    function pctMap(obj,exp){ var o={}; Object.keys(obj).forEach(function(k){ o[k]=exp?obj[k]/exp*100:0; }); return o; }   /* CR-0019 */",
    to: [
      "    function pctMap(obj,exp){ var o={}; Object.keys(obj).forEach(function(k){ o[k]=exp?obj[k]/exp*100:0; }); return o; }   /* CR-0019 */",
      "    /* CR-0040 (item 4): a bond held directly has no look-through record, so its rating and sector are not known, but its name gives its",
      "       issuer: it joins that issuer's line at its market value. The issuer shares are of the debt looked through and these bonds. */",
      "    var _dirBonds={cr:0,count:0};",
      "    (function(){",
      "      var at={};",
      "      Object.keys(db_issuer).sort(function(a,b){ return (db_issuer[b]-db_issuer[a])||(a<b?-1:1); }).forEach(function(k){ var n=issuerKey(k); if(at[n]==null) at[n]=k; });",
      "      rows.forEach(function(h){",
      "        if(!(h.cmvCr>0)||h.heldShare||h.ltCommodity||h.__fedDb||!/bond|ncd|debenture/i.test(h.pcls||\"\")) return;",
      "        var is=bondIssuer(h.name), n=issuerKey(is); if(at[n]==null) at[n]=is;",
      "        addPct(db_issuer,at[n],h.cmvCr); _dirBonds.cr+=h.cmvCr; _dirBonds.count++;",
      "      });",
      "    })();",
      "    var _issExp=db_exp+_dirBonds.cr;",
      "    /* CR-0040 (item 5): what is no issuer stands beside the issuers and is not read against the single-issuer limit */",
      "    var _issuers={}, _notIssuers={}, _notIssCr=0;",
      "    Object.keys(db_issuer).forEach(function(k){ if(notAnIssuer(k)){ _notIssuers[k]=db_issuer[k]; _notIssCr+=db_issuer[k]; } else _issuers[k]=db_issuer[k]; });",
      "    var _dirNote=_dirBonds.count?\"The issuer shares include \"+_dirBonds.count+\" bond\"+(_dirBonds.count===1?\"\":\"s\")+\" held directly: each share is of the debt looked through and \"+(_dirBonds.count===1?\"that bond\":\"those bonds\")+\" together.\":\"\";",
      "    var _issNote=((_notIssCr/_issExp*100)>=0.005?\"Cash, repo, Treasury Bills and other lines that are not issuers: \"+(_notIssCr/_issExp*100).toFixed(2)+\"% of the debt, not in this list. \":\"\")+_dirNote;",
    ].join('\n') },
  { label: "engine: the issuer rows",
    from: [
      "      issuers: normArr(db_issuer,db_exp).slice(0,20),",
      "      allPct: { sectors: pctMap(db_sector,db_exp), issuers: pctMap(db_issuer,db_exp) },   /* CR-0019 */",
    ].join('\n'),
    to: [
      "      issuers: normArr(_issuers,_issExp).slice(0,20),",
      "      directBonds:_dirBonds, directNote:_dirNote, issuerNote:_issNote,   /* CR-0040 */",
      "      allPct: { sectors: pctMap(db_sector,db_exp), issuers: pctMap(_issuers,_issExp), notIssuers: pctMap(_notIssuers,_issExp) },   /* CR-0019, CR-0040 */",
    ].join('\n') },
  { label: "analytics tab: an issuer name from the base file is escaped",
    from: "      var iss=da.issuers.map(function(it){return '<tr><td>'+it.k+'</td><td>'+it.pct.toFixed(2)+'</td></tr>';}).join('');",
    to: "      var iss=da.issuers.map(function(it){return '<tr><td>'+fbxEsc(it.k)+'</td><td>'+it.pct.toFixed(2)+'</td></tr>';}).join('');" },
  { label: "analytics tab: the note under the issuers",
    from: [
      "<canvas id=\"dbRating\"></canvas></div></div>'+",
      "        '<div class=\"col\"><h4 style=\"margin:4px 0;\">Top 20 Issuers</h4><table class=\"cz\"><tr><th>Issuer</th><th>% Debt</th></tr>'+iss+'</table></div></div></div>';",
    ].join('\n'),
    to: [
      "<canvas id=\"dbRating\"></canvas></div></div>'+",
      "        '<div class=\"col\"><h4 style=\"margin:4px 0;\">Top 20 Issuers</h4><table class=\"cz\"><tr><th>Issuer</th><th>% Debt</th></tr>'+iss+'</table>'+(da.issuerNote?'<div class=\"sub\" style=\"margin-top:6px;\">'+fbxEsc(da.issuerNote)+'</div>':'')+'</div></div></div>';",
    ].join('\n') },
  { label: "post-rebalancing analytics: the note under the issuers",
    from: [
      "<canvas id=\"rbDbRating\"></canvas></div></div>'+",
      "        '<div class=\"col\"><h4 style=\"margin:4px 0;\">Top 20 Issuers</h4><table class=\"cz\"><tr><th>Issuer</th><th>% Debt</th></tr>'+iss+'</table></div></div></div>';",
    ].join('\n'),
    to: [
      "<canvas id=\"rbDbRating\"></canvas></div></div>'+",
      "        '<div class=\"col\"><h4 style=\"margin:4px 0;\">Top 20 Issuers</h4><table class=\"cz\"><tr><th>Issuer</th><th>% Debt</th></tr>'+iss+'</table>'+(da.issuerNote?'<div class=\"sub\" style=\"margin-top:6px;\">'+fbxEsc(da.issuerNote)+'</div>':'')+'</div></div></div>';",
    ].join('\n') },
  { label: "debt slide: the bonds held directly in its foot",
    from: "Issuers & ratings weighted by holding CMV. \"+_da0.basis);",
    to: "Issuers & ratings weighted by holding CMV. \"+_da0.basis+(_da0.directNote?\" \"+_da0.directNote:\"\"));" },
  { label: "debt sheet: the note under the issuers",
    from: "      da.issuers.forEach(function(s){ d.push([s.k,s.pct]); });",
    to: [
      "      da.issuers.forEach(function(s){ d.push([s.k,s.pct]); });",
      "      if(da.issuerNote) d.push([],[da.issuerNote]);   /* CR-0040 */",
    ].join('\n') },
]);
