/* ============================================================================
   2026-12-27 - W-264 (CR-0040, item 6): a company's ordinary and partly paid
   shares are one stock.

   The sources write the partly paid shares as a line of their own ("partly
   paid", with "rights issue" or not, or an exchange symbol in brackets that
   ends in PP). In a fund's list, in the counts, in the top holdings and in the
   overlap they join the company's ordinary line. A share held directly keeps
   its own price, returns and name on the holdings pages. The new dashboard:
   app/src/engine/lookthrough/company.ts, the same rule.

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-27-w264-4-partly-paid.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch("CR-0040 (item 6): one company, one stock", [
  { label: "engine: the company of a partly paid line",
    from: [
      "  function isDirectEquity(h){",
      "",
    ].join('\n'),
    to: [
      "  /* CR-0040 (item 6): the company a partly paid share belongs to, null for any other line; and a fund's list with those lines",
      "     joined to the company's ordinary line. The market cap is the ordinary line's: a partly paid line's own is not the",
      "     company's (the new dashboard's engine/lookthrough/company.ts) */",
      "  function partlyPaidOf(label){",
      "    var s=String(label||\"\").trim();",
      "    var m=/[\\s\\-\\u2013\\u2014(.]*(?:\\brights\\s+issue\\s+)?\\bpartly[\\s-]*paid.*$/i.exec(s)||/[\\s\\-\\u2013\\u2014]*\\([A-Z0-9&]{3,}PP\\)[\\s.]*$/.exec(s);",
      "    if(!m) return null;",
      "    var c=s.slice(0,m.index).trim(); if(normCo(c)===\"\") return null;",
      "    return /\\b(?:ltd|co|corp|inc)$/i.test(c)?c+\".\":c;",
      "  }",
      "  function oneStock(list){",
      "    var out=[], partly=[];",
      "    list.forEach(function(st){ var c=partlyPaidOf(st[0]); if(!c){ out.push(st); return; } var x=st.slice(); x[0]=c; x.partly=true; partly.push(x); });",
      "    partly.forEach(function(x){",
      "      for(var i=0;i<out.length;i++) if(normCo(out[i][0])===normCo(x[0])){ var o=out[i].slice(); o[1]=(+o[1]||0)+(+x[1]||0); out[i]=o; return; }",
      "      out.push(x);",
      "    });",
      "    return out;",
      "  }",
      "  function isDirectEquity(h){",
      "",
    ].join('\n') },
  { label: "engine: a partly paid share held directly",
    from: "addPct(eq_stock,h.name,Cv); eq_stock_mcap[h.name]=dmc; eq_exp+=Cv; addUniq(h.name,\"direct\");",
    to: "var _dsn=partlyPaidOf(h.name)||h.name; addPct(eq_stock,_dsn,Cv); if(_dsn===h.name) eq_stock_mcap[_dsn]=dmc; eq_exp+=Cv; addUniq(_dsn,\"direct\");" },
  { label: "engine: an equity fund's list",
    from: "        a.stocks.forEach(function(st){ addPct(eq_stock,st[0],st[1]/100*Cv); eq_stock_mcap[st[0]]=st[2];",
    to: "        oneStock(a.stocks).forEach(function(st){ addPct(eq_stock,st[0],st[1]/100*Cv); if(!st.partly) eq_stock_mcap[st[0]]=st[2];" },
  { label: "engine: a hybrid fund's list",
    from: "          e.stocks.forEach(function(st){ addPct(eq_stock,st[0],st[1]/100*Cv); eq_stock_mcap[st[0]]=st[2];",
    to: "          oneStock(e.stocks).forEach(function(st){ addPct(eq_stock,st[0],st[1]/100*Cv); if(!st.partly) eq_stock_mcap[st[0]]=st[2];" },
  { label: "engine: the rules of CR-0040, read by the tests",
    from: "parseBaseRows:parseBaseRows, assetLabel:assetLabel, computeReview:computeReview,",
    to: "parseBaseRows:parseBaseRows, assetLabel:assetLabel, computeReview:computeReview, debtRules:{ratingGroups:RATING_GROUPS,ratingGroup:ratingGroup,notAnIssuer:notAnIssuer,bondIssuer:bondIssuer,partlyPaidOf:partlyPaidOf,metalOf:metalOf,cashLine:cashLine,nameForMetal:nameForMetal,isSovereignGold:isSovereignGold}," },
  { label: "engine: the overlap weights",
    from: "      stocks.forEach(function(s){ var nm=normCo(s[0]);",
    to: "      oneStock(stocks).forEach(function(s){ var nm=normCo(s[0]);" },
]);
