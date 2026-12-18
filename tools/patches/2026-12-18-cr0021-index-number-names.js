/* ============================================================================
   2026-12-18 — CR-0021: a fund name reads the same whether an index number is
   written apart or joined.

   1. normalize() (engine block): a word made of letters followed directly by
      digits is read as two words: "Nifty100" = "Nifty 100", "Midcap150" =
      "Midcap 150", "BSE500" = "BSE 500", "Momentum50" = "Momentum 50",
      "SDL2027" = "SDL 2027". Digits followed by letters stay as they are
      ("30s", "3P", "10Y"). Both spellings of one fund are then one normalised
      name, so the exact-name step finds the fund's own record, on every lookup
      built on matchInstrument (performance, Direct plan, look-through, risk,
      proposed funds, the renamed-scheme list of the MF Analysis matcher).
   2. matchInstrument(), fuzzy step only (never the alias or the exact name): a
      holding whose name carries numbers of two or more digits matches only a
      candidate that carries the same set of such numbers ("Nifty 500 Momentum
      50" never takes "Nifty 50"; "Nifty 100 Low Volatility 30" never takes
      "Nifty Alpha Low Volatility 30"; "Smallcap 250 Momentum Quality" never
      takes a "Nifty Bank" name that carries no number). A holding name with no
      such number is unaffected; a folio number ("Folio 12345") is the
      investor's and does not count. When no candidate passes there is no match and
      the row shows dashes (CLAUDE.md rule 3). In the same step, a holding name
      that names an index family (Nifty, Sensex, BSE, Nasdaq, MSCI, NYSE, S&P,
      Hang Seng, FTSE, Dow Jones, CRISIL, IBX) takes only a candidate that names
      the same families ("S&P BSE" is BSE; the Sensex is a BSE index).
   3. normalize(): one spelling for words written several ways: "Exchange
      Traded Fund(s)" and "ETFs" read as "ETF", "FoFs" as "FoF", "EqualWeight"
      as "Equal Weight", "LargeMidcap" as "Large Midcap" (which "Large & Midcap",
      "Large and Mid Cap" already read as). The MF Analysis record matcher of
      CR-0019 (parsers block) takes the same spellings.
   4. The Direct plan list (engine, directOwnKey): a holding reads a Direct record
      of its own scheme only: the Direct key of its exact normalised name, else
      the Direct twin of its Regular record (the same normalised name), else a
      pinned alias (a key marked "(Adjusted)" is its scheme's too, after the
      plain key); never another fuzzy candidate. A single-plan instrument (an
      ETF, or a key with no plan marker) with no Direct record shows its own
      record in the Direct list, as the Regular list does. Any other holding
      without a Direct record of its own stays out of the Direct list, as before.
      The proposed-funds block (Direct view) and the Cost tab's fallback to an
      uploaded Direct monitor follow the same rule.
   5. ALIASES: two names of the owner's renamed-scheme list
      (data/owner/fund-aliases.json lines 18 and 21, approved 28 Nov 2026) are
      pinned to their schemes, as the new dashboard reads them.
   The same rules are in the new dashboard (app/src/engine/match/normalize.ts
   normalize, instrument.ts fuzzyScore, name-lists.ts, rekey.ts singlePlanKey,
   returns/performance.ts).
   Measured both ways (CLAUDE.md rule 4); pinned by
   tools/regression/CR-0021-index-number-names.js.

     node tools/patches/2026-12-18-cr0021-index-number-names.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

applyPatch('CR-0021: a fund name reads the same whether an index number is written apart or joined', [
  { label: 'normalize: letters followed directly by digits are two words',
    from: '    s = s.replace(/[^a-z0-9 ]/g," ");\n    s = " "+s+" ";\n',
    to: '    s = s.replace(/[^a-z0-9 ]/g," ");\n' +
        '    /* CR-0021: a word of letters followed directly by digits is two words ("nifty100" = "nifty 100", "bse500" =\n' +
        '       "bse 500"), so a fund name reads the same whether its index number is written apart or joined. Digits\n' +
        '       followed by letters stay as they are ("30s", "3p", "10y"). */\n' +
        '    s = s.replace(/\\b([a-z]+)([0-9]+)\\b/g,"$1 $2");\n' +
        '    s = " "+s+" ";\n' },
  { label: 'the numbers, the index families and the own-scheme Direct key of a name',
    from: '  function tokenSet(arr){ var o={}; for(var i=0;i<arr.length;i++) o[arr[i]]=1; return o; }\n',
    to: '  function tokenSet(arr){ var o={}; for(var i=0;i<arr.length;i++) o[arr[i]]=1; return o; }\n' +
        '  /* CR-0021: the numbers of two or more digits of a normalised name, sorted ("nifty 100 low volatility 30" -> "100 30");\n' +
        '     a folio number ("folio 12345", "folio no 12345 67") is the investor\'s, not the fund\'s, and does not count */\n' +
        '  function bigNumbers(toks){ var o=[], fol=false; for(var i=0;i<toks.length;i++){ var w=toks[i];\n' +
        '    if(w==="folio"){ fol=true; continue; } if(fol && (w==="no" || /^[0-9]+$/.test(w))) continue; fol=false;\n' +
        '    if(/^[0-9]{2,}$/.test(w)) o.push(w); } return o.sort().join(" "); }\n' +
        '  /* CR-0021: the index families a normalised name names, sorted ("s p" before "bse" is the retired prefix of BSE;\n' +
        '     the Sensex is a BSE index) */\n' +
        '  var INDEX_FAMILY={nifty:1,sensex:1,bse:1,nasdaq:1,msci:1,nyse:1,ftse:1,crisil:1,ibx:1,sp:1};\n' +
        '  function indexFamilies(toks){ var o={}, i, w; for(i=0;i<toks.length;i++){ w=toks[i]; if(INDEX_FAMILY[w]===1) o[w]=1; if(w==="sensex") o.bse=1;\n' +
        '    if(w==="s"&&toks[i+1]==="p"&&toks[i+2]!=="bse") o.sp=1; if(w==="hang"&&toks[i+1]==="seng") o.hangseng=1; if(w==="dow"&&toks[i+1]==="jones") o.dowjones=1; }\n' +
        '    return Object.keys(o).sort().join(" "); }\n' +
        '  /* CR-0021: the Direct key of a holding\'s own scheme in a Direct table: a pinned alias, else the key of the\n' +
        '     holding\'s exact normalised name, else the twin of its Regular record (the key with the same normalised name).\n' +
        '     A key marked "(Adjusted)" is its scheme\'s too, after the plain key (as the new dashboard\'s directTwin). Never a\n' +
        '     fuzzy candidate; none: null. */\n' +
        '  function directOwnKey(name, regKey, dirKeys, cache){\n' +
        '    var ak=normalize(name).join(" "), rk=regKey?normalize(regKey).join(" "):null, exact=null, twin=null, adjE=null, adjT=null, i, k, t, adj;\n' +
        '    if (Object.prototype.hasOwnProperty.call(ALIASES,ak)){ if(ALIASES[ak]==="") return null; if(dirKeys.indexOf(ALIASES[ak])>=0) return ALIASES[ak]; }\n' +
        '    for (i=0;i<dirKeys.length;i++){\n' +
        '      k=dirKeys[i]; adj=/[(]adjusted[)]/i.test(k); t=cache?cache[k]:null;\n' +
        '      if(!t){ t=normalize(adj?k.replace(/[(]adjusted[)]/gi," "):k); if(cache) cache[k]=t; } t=t.join(" ");\n' +
        '      if (t===ak){ if(!adj && exact===null) exact=k; if(adj && adjE===null) adjE=k; }\n' +
        '      if (rk!==null && t===rk){ if(!adj && twin===null) twin=k; if(adj && adjT===null) adjT=k; }\n' +
        '    }\n' +
        '    return exact||adjE||twin||adjT;\n' +
        '  }\n' +
        '  /* CR-0021: a single-plan instrument: an ETF (not a fund of funds), or a key with no plan marker */\n' +
        '  function singlePlanKey(k){\n' +
        '    var s=String(k||"");\n' +
        '    if (/-reg\\b|\\bregular\\b|\\bdirect\\b/i.test(s)) return false;\n' +
        '    var t=" "+normalize(s).join(" ")+" ";\n' +
        '    if (/ etf /.test(t) && !/ fof /.test(t)) return true;\n' +
        '    return s.indexOf("(")<0;\n' +
        '  }\n' +
        '  try{ window.DIRECT_OWN={key:directOwnKey, singlePlan:singlePlanKey}; }catch(e){}   /* for the proposed-funds block (UI) */\n' },
  { label: 'fuzzy step: a holding name with numbers -> a candidate with the same numbers',
    from: '      if (!((sharedSig>=3 && distinct>=2) || (shared>=2 && shared===minLen && distinct>=1))) continue;\n',
    to: '      if (!((sharedSig>=3 && distinct>=2) || (shared>=2 && shared===minLen && distinct>=1))) continue;\n' +
        '      /* CR-0021: a holding name with numbers of two or more digits takes only a candidate with the same ones ("nifty\n' +
        '         500 momentum 50" is not "nifty 50"); a holding name without such a number is unaffected. Fuzzy step only. */\n' +
        '      if (ntNum && bigNumbers(ct)!==ntNum) continue;\n' +
        '      /* CR-0021: a holding name that names an index family (Nifty, Sensex, BSE, Nasdaq, MSCI, NYSE, S&P, Hang Seng,\n' +
        '         FTSE, Dow Jones, CRISIL, IBX) takes only a candidate that names the same families. Fuzzy step only. */\n' +
        '      if (ntFam && indexFamilies(ct)!==ntFam) continue;\n' },
  { label: 'fuzzy step: the holding\'s numbers, once',
    from: '    var best=null, bestShared=0, bestJac=0;\n    for (var i=0;i<candidates.length;i++){\n      var c = candidates[i];\n',
    to: '    var best=null, bestShared=0, bestJac=0, ntNum=bigNumbers(nt), ntFam=indexFamilies(nt);   /* CR-0021 */\n    for (var i=0;i<candidates.length;i++){\n      var c = candidates[i];\n' },

  /* ---- 3. one spelling for words written several ways ---- */
  { label: 'normalize: Exchange Traded Fund(s), EqualWeight, LargeMidcap',
    from: '                ["government securities","gsec"],["g sec","gsec"]];\n',
    to: '                ["government securities","gsec"],["g sec","gsec"],\n' +
        '                /* CR-0021: one spelling for words written several ways */\n' +
        '                ["exchange traded funds","etf"],["exchange traded fund","etf"],["equalweight","equal weight"],["largemidcap","large midcap"]];\n' },
  { label: 'SYN: ETFs, FoFs',
    from: 'gsec:"gsec",gilt:"gsec"};\n',
    to: 'gsec:"gsec",gilt:"gsec",\n    etfs:"etf",fofs:"fof"};   /* CR-0021 */\n' },
  { label: 'MF Analysis record matcher: the same spellings',
    from: "['g sec','gsec'],['exchange traded funds','etf'],['exchange traded fund','etf'],['cum capital withdrawal','cum']];\n",
    to: "['g sec','gsec'],['exchange traded funds','etf'],['exchange traded fund','etf'],['equalweight','equal weight'],['largemidcap','large midcap'],\n" +
        "    ['exchange traded funds','etf'],['exchange traded fund','etf'],['cum capital withdrawal','cum']];   /* CR-0021: the engine's compounds, in its order */\n" },
  { label: 'MF Analysis record matcher: ETFs, FoFs',
    from: "sectors:'sector',midsmallcap:'midsmall'};\n",
    to: "sectors:'sector',midsmallcap:'midsmall',etfs:'etf',fofs:'fof'};   /* CR-0021 */\n" },

  /* ---- 5. the owner's renamed-scheme list: two names pinned ---- */
  { label: 'ALIASES: lines 18 and 21 of data/owner/fund-aliases.json',
    from: '    "aditya birla sl retirement fund 40s": "Aditya Birla SL Retirement Fund-40-Reg(G)",\n',
    to: '    "aditya birla sl retirement fund 40s": "Aditya Birla SL Retirement Fund-40-Reg(G)",\n' +
        '    // CR-0021: AMFI\'s spellings of two schemes, from the owner\'s renamed-scheme list (data/owner/fund-aliases.json\n' +
        '    // lines 18 and 21, approved 28 Nov 2026); the Direct plan follows by the Regular record\'s twin\n' +
        '    "uti focused fund 30 stocks": "UTI Focused Fund-Reg(G)",\n' +
        '    "navi nifty smallcap 250 momentum quality index fund": "Navi Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)",\n' },

  /* ---- 4. the Direct plan of the holding's own scheme ---- */
  { label: 'Direct list: the Direct record of the holding\'s own scheme, or a single-plan record',
    from: '        var dk=matchInstrument(h.name,"",mfdKeys,cacheMFD);   // name-only match\n        if (!dk) return; h.perfKeyDirect=dk;\n',
    to: '        /* CR-0021: a Direct record of the holding\'s own scheme only (directOwnKey); a single-plan instrument with none\n' +
        '           shows its own record, as the Regular list does; any other holding without one stays out of the Direct list */\n' +
        '        var dk=directOwnKey(h.name,h.perfSrc==="MF"?h.perfKey:null,mfdKeys,cacheMFD);\n' +
        '        if (!dk && h.perfSrc==="MF" && h.perfKey && singlePlanKey(h.perfKey)) dk=h.perfKey;\n' +
        '        if (!dk) return; h.perfKeyDirect=dk;\n' },
  { label: 'Direct list: a single-plan record is read from the Regular table',
    from: '            var src=MFD[h.perfKeyDirect];\n',
    to: '            var src=MFD[h.perfKeyDirect]||MFP[h.perfKeyDirect];   /* CR-0021: a single-plan record */\n' },
  { label: 'proposed funds: the Regular table beside the Direct one',
    from: "      mfSrc:mfSrc,                     mf:ppKeySet(mfSrc,true),\n",
    to: "      mfSrc:mfSrc,                     mf:ppKeySet(mfSrc,true),\n" +
        "      regSrc:(activeRef.MF_PERF||{}),  reg:dir?ppKeySet(activeRef.MF_PERF,true):null,   /* CR-0021 */\n" },
  { label: 'proposed funds, Direct view: the Direct record of the fund\'s own scheme',
    from: "    try{ k=E.matchInstrument(n,'',IDX.mf.keys,IDX.mf.cache); }catch(e){ k=null; }\n" +
          "    if(k && ppGuard(n,k)) return {src:'MF', key:k, rec:IDX.mfSrc[k]};\n",
    to: "    if(IDX.dir && IDX.reg){\n" +
        "      /* CR-0021: in the Direct view a fund reads a Direct record of its own scheme only (the engine's directOwnKey,\n" +
        "         by the Regular record it matches), or, a single-plan instrument, its own record */\n" +
        "      var rk=null; try{ rk=E.matchInstrument(n,'',IDX.reg.keys,IDX.reg.cache); }catch(e5){ rk=null; }\n" +
        "      if(rk && !ppGuard(n,rk)) rk=null;\n" +
        "      try{ k=window.DIRECT_OWN.key(n,rk,IDX.mf.keys,IDX.mf.cache); }catch(e6){ k=null; }\n" +
        "      if(k) return {src:'MF', key:k, rec:IDX.mfSrc[k]};\n" +
        "      if(rk && window.DIRECT_OWN.singlePlan(rk)) return {src:'MF', key:rk, rec:IDX.regSrc[rk]};\n" +
        "    } else {\n" +
        "    try{ k=E.matchInstrument(n,'',IDX.mf.keys,IDX.mf.cache); }catch(e){ k=null; }\n" +
        "    if(k && ppGuard(n,k)) return {src:'MF', key:k, rec:IDX.mfSrc[k]};\n" +
        "    }\n" },
  { label: 'Cost tab: an uploaded Direct monitor\'s ratio of the same scheme only (by its twin key)',
    from: "            if(dkKeys[di].indexOf(dpref)===0&&PERF_DIR[dkKeys[di]].er!=null) return PERF_DIR[dkKeys[di]].er;\n",
    to: "            if(dkKeys[di].indexOf(dpref)===0&&PERF_DIR[dkKeys[di]].er!=null&&E.normalize(dkKeys[di]).join(' ')===E.normalize(dk).join(' ')) return PERF_DIR[dkKeys[di]].er;   /* CR-0021: same scheme */\n" },
  { label: 'Cost tab: an uploaded Direct monitor\'s ratio by name, same scheme only',
    from: "              if(PERF_DIR[dkK2[dj]].er!=null && dkK2[dj].toLowerCase().indexOf(_rnD)===0) return PERF_DIR[dkK2[dj]].er;\n",
    to: "              if(PERF_DIR[dkK2[dj]].er!=null && dkK2[dj].toLowerCase().indexOf(_rnD)===0 && E.normalize(dkK2[dj]).join(' ')===E.normalize(rawName).join(' ')) return PERF_DIR[dkK2[dj]].er;   /* CR-0021: same scheme */\n" },
]);
