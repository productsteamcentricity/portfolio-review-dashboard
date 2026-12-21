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
      the same families ("S&P BSE" is BSE; the Sensex is a BSE index); and an
      ETF record (ETF or BeES in its name, not an ETF fund of funds) is taken
      only by a holding whose name says ETF, BeES or Exchange Traded, while
      such a holding, unless it names a fund of funds, takes only an ETF record
      ("Axis Gold -Reg(G)" reads the Gold fund, never the Gold ETF).
   3. normalize(): one spelling for words written several ways: "Exchange
      Traded Fund(s)" and "ETFs" read as "ETF", "FoFs" as "FoF", "EqualWeight"
      as "Equal Weight", "LargeMidcap" as "Large Midcap" (which "Large & Midcap",
      "Large and Mid Cap" already read as); in a fund of funds "ETFs" and
      "Exchange Traded Funds" stay plural (a fund of ETFs is not an ETF); one
      space between words, so "Multi - Cap" reads as "Multi-Cap". The MF Analysis record matcher of
      CR-0019 (parsers block) takes the same spellings.
   4. The Direct plan list (engine, directOwnKey): a holding reads a Direct record
      of its own scheme only: a pinned alias or the Direct key of its exact
      normalised name; else, when its Regular record was read by the exact name
      or a pin and its name does not state Direct, the Direct twin of that record
      (the same normalised name); else its own name (without a former name in
      brackets) through the guarded matcher over the Direct table, the Regular
      record (with none, the Regular table's ETFs) competing; the own-name result
      wins, and the twin is used when it gives nothing and passes the same guards
      against the name. A key marked "(Adjusted)" is its scheme's too, after the
      plain key. A mutual fund with no Regular row is looked up the same way. In
      the fuzzy step, a retirement, pension or children's fund takes only a
      record of the same kind and plan words, and a PF sub-plan only a PF
      record. A holding with no Direct record
      of its own shows a single-plan record (an ETF, or a key with no plan
      marker) in the Direct list only if its own name states no plan (Reg,
      Regular, Direct) or reads as an ETF's (singlePlanFor). Any other holding
      without a Direct record of its own stays out of the Direct list, as before.
      The proposed-funds block (Direct view) and the Cost tab's fallback to an
      uploaded Direct monitor follow the same rule.
   5. ALIASES: names of the owner's renamed-scheme list
      (data/owner/fund-aliases.json lines 1 to 9, 12, 14 to 16, 18 and 21) are
      pinned to their schemes, as the new dashboard reads them (line 17 is not:
      its key is also another fund's).
   The same rules are in the new dashboard (app/src/engine/match/normalize.ts
   normalize, instrument.ts fuzzyScore, name-lists.ts (lines 18 and 21; the new
   dashboard reads the other lines from the list itself), rekey.ts singlePlanKey
   and singlePlanFor,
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
        '    /* CR-0021: one space between words, so a compound written with spaced hyphens ("Multi - Cap") reads as written\n' +
        '       without them ("Multi-Cap", "Multi Cap") */\n' +
        '    s = s.replace(/ +/g," ");\n' +
        '    s = " "+s+" ";\n' },
  { label: 'the numbers, the index families and the own-scheme Direct key of a name',
    from: '  function tokenSet(arr){ var o={}; for(var i=0;i<arr.length;i++) o[arr[i]]=1; return o; }\n',
    to: '  function tokenSet(arr){ var o={}; for(var i=0;i<arr.length;i++) o[arr[i]]=1; return o; }\n' +
        '  /* CR-0021: the numbers of two or more digits of a normalised name, sorted ("nifty 100 low volatility 30" -> "100 30");\n' +
        '     a folio number ("folio 12345", "folio no 12345 67") is the investor\'s, not the fund\'s, and does not count */\n' +
        '  function bigNumbers(toks){ var o=[], fol=false; for(var i=0;i<toks.length;i++){ var w=toks[i];\n' +
        '    if(w==="folio"){ fol=true; continue; } if(fol && (w==="no" || /^[0-9]+$/.test(w))) continue; fol=false;\n' +
        '    if(/^[0-9]{2,}$/.test(w)) o.push(w); } return o.sort().join(" "); }\n' +
        '  /* CR-0021: the plan and option words of a holding\'s name (Reg, Regular, Direct, Growth, (G), IDCW, Dividend, Bonus,\n' +
        '     Plan, Option), and whether one of them is absent from a record\'s name: "Dividend" in "BSE 500 Dividend Leaders 50"\n' +
        '     and "Growth" in "Nifty Growth Sectors 15" are words of the index, not an option */\n' +
        '  function holdingPlanWords(name){ return String(name||"").toLowerCase().match(/\\b(reg|regular|direct|dir|growth|gr|idcw|dividend|div|bonus|payout|reinvestment|plan|option)\\b|\\(\\s*g\\s*\\)/g) || []; }\n' +
        '  function planWordAbsent(words, cand){ if(!words.length) return false; var c=String(cand||"").toLowerCase(), cw=" "+c.replace(/[^a-z0-9]+/g," ")+" ";\n' +
        '    for(var i=0;i<words.length;i++){ var w=words[i]; if(w.charAt(0)==="(" ? !/\\(\\s*g\\s*\\)/.test(c) : cw.indexOf(" "+w+" ")<0) return true; } return false; }\n' +
        '  /* CR-0021: the name is an ETF\'s (ETF or BeES; "Exchange Traded Fund" already reads "etf"), not an ETF fund of funds */\n' +
        '  function etfForm(toks){ var e=false, f=false; for(var i=0;i<toks.length;i++){ if(toks[i]==="etf"||toks[i]==="bees") e=true; if(toks[i]==="fof") f=true; } return e&&!f; }\n' +
        '  /* CR-0021: a retirement, pension or children\'s fund (the words the tables use), and the words that tell one plan of\n' +
        '     such a scheme from another (as CR-0017\'s look-through reads them; the income option\'s long name is no plan word) */\n' +
        '  var SOLUTION_WORD=/retire|child|bhavishya|pension|young citizen/i;\n' +
        '  function solutionPlanWords(s){\n' +
        '    var t=" "+String(s).toLowerCase().replace(/(payout of |reinvestment of )?income distribution cum capital withdrawal( option)?/g," ").replace(/savings plan/g,"savingsplan").replace(/[^a-z0-9]+/g," ")+" ", o={};\n' +
        '    t.replace(/ (\\d0)s /g," $1 ").replace(/ cons /g," conservative ").replace(/ mod /g," moderate ").replace(/ prog /g," progressive ").split(" ").forEach(function(w){\n' +
        '      if (/^(equity|debt|hybrid|pure|aggressive|conservative|moderate|progressive|dynamic|income|wealth|investment|savingsplan|plus|\\d0)$/.test(w)) o[w]=1; });\n' +
        '    return Object.keys(o).sort().join(" ");\n' +
        '  }\n' +
        '  function solutionKind(s){ return /retire|pension/i.test(s) ? "retirement" : SOLUTION_WORD.test(s) ? "children" : ""; }\n' +
        '  function sameSolution(name, cand){ return solutionKind(cand)===solutionKind(name) && solutionPlanWords(name)===solutionPlanWords(cand); }\n' +
        '  /* CR-0021: a provident-fund sub-plan ("PF", "Provident Fund") is its own plan with its own NAV history */\n' +
        '  var PF_WORD=/\\bpf\\b|provident/i;\n' +
        '  /* CR-0021: a normalised name without its form words (ETF, BeES, Fund, Index, FoF), as one sorted key */\n' +
        '  var FORM_WORD={etf:1,etfs:1,bees:1,fund:1,funds:1,index:1,fof:1};\n' +
        '  function formFreeKey(toks){ var o=[]; for(var i=0;i<toks.length;i++){ if(FORM_WORD[toks[i]]!==1) o.push(toks[i]); } return o.sort().join(" "); }\n' +
        '  /* CR-0021: the index families a normalised name names, sorted ("s p" before "bse" is the retired prefix of BSE;\n' +
        '     the Sensex is a BSE index) */\n' +
        '  var INDEX_FAMILY={nifty:1,sensex:1,bse:1,nasdaq:1,msci:1,nyse:1,ftse:1,crisil:1,ibx:1,sp:1};\n' +
        '  function indexFamilies(toks){ var o={}, i, w; for(i=0;i<toks.length;i++){ w=toks[i]; if(INDEX_FAMILY[w]===1) o[w]=1; if(w==="sensex") o.bse=1;\n' +
        '    if(w==="s"&&toks[i+1]==="p"&&toks[i+2]!=="bse") o.sp=1; if(w==="hang"&&toks[i+1]==="seng") o.hangseng=1; if(w==="dow"&&toks[i+1]==="jones") o.dowjones=1; }\n' +
        '    return Object.keys(o).sort().join(" "); }\n' +
        '  /* CR-0021: the Direct key of a holding\'s own scheme in a Direct table: a pinned alias, else the key of the\n' +
        '     holding\'s exact normalised name, else (rule C order, below) its own name through the guarded matcher or the\n' +
        '     twin of its Regular record (the key with the same normalised name). A key marked "(Adjusted)" is its scheme\'s\n' +
        '     too, after the plain key (as the new dashboard\'s directTwin); none: null. */\n' +
        '  function directOwnKey(name, regKey, dirKeys, cache, regKeys){\n' +
        '    var ak=normalize(name).join(" "), rk=regKey?normalize(regKey).join(" "):null, exact=null, twin=null, adjE=null, adjT=null, i, k, t, adj;\n' +
        '    cache=cache||DIRECT_FUZZY_CACHE;   /* the Direct keys\' names without "(Adjusted)", for the matcher below too */\n' +
        '    if (Object.prototype.hasOwnProperty.call(ALIASES,ak)){ if(ALIASES[ak]==="") return null; if(dirKeys.indexOf(ALIASES[ak])>=0) return ALIASES[ak]; }\n' +
        '    for (i=0;i<dirKeys.length;i++){\n' +
        '      k=dirKeys[i]; adj=/[(]adjusted[)]/i.test(k); t=cache?cache[k]:null;\n' +
        '      if(!t){ t=normalize(adj?k.replace(/[(]adjusted[)]/gi," "):k); if(cache) cache[k]=t; } t=t.join(" ");\n' +
        '      if (t===ak){ if(!adj && exact===null) exact=k; if(adj && adjE===null) adjE=k; }\n' +
        '      if (rk!==null && t===rk){ if(!adj && twin===null) twin=k; if(adj && adjT===null) adjT=k; }\n' +
        '    }\n' +
        '    if (exact||adjE) return exact||adjE;\n' +
        '    /* CR-0021 (rule C order): a holding whose name states Direct, or whose Regular record is none or came from the\n' +
        '       fuzzy step, is first looked up in the Direct table by its own name (the full matcher, every guard); the twin of\n' +
        '       its Regular record only if that finds nothing, and only if the Regular record came by the exact name or a pin,\n' +
        '       or the twin passes the same guards against the holding\'s own name. */\n' +
        '    var tw=twin||adjT, regSure=!!regKey && (rk===ak || ALIASES[ak]===regKey);\n' +
        '    var nm=String(name||"").replace(/[(]\\s*(?:formerly known as|formerly|erstwhile|earlier known as)[^)]*[)]?/gi," ");   /* its own name, not a former one */\n' +
        '    if (regSure && !/\\b(direct|dir)\\b/i.test(String(name||""))) return tw;\n' +
        '    /* the Regular record competes first (with none, the Regular table\'s ETFs), so a name that is its own (an ETF, or a scheme the Direct table lacks) is never read as another Direct key */\n' +
        '    var rival=regKey?[regKey]:etfKeysOf(regKeys), own=matchInstrument(nm,"",rival.concat(dirKeys),cache);\n' +
        '    if (own && rival.indexOf(own)<0) return own;\n' +
        '    if (!tw) return null;\n' +
        '    /* the Regular record (fuzzy) won by its own name, but the Direct table holds another plan of that name: the own name wins */\n' +
        '    if (own===regKey && !regSure){ var own2=matchInstrument(nm,"",dirKeys,cache); if (own2 && own2!==tw) return own2; }\n' +
        '    return (regSure || matchInstrument(nm,"",[tw],cache)===tw) ? tw : null;\n' +
        '  }\n' +
        '  var DIRECT_FUZZY_CACHE={}, ETF_KEYS_OF={keys:null, list:[]};\n' +
        '  function etfKeysOf(keys){ if(!keys) return []; if(ETF_KEYS_OF.keys!==keys){ ETF_KEYS_OF.keys=keys; ETF_KEYS_OF.list=keys.filter(function(k){ return etfForm(normalize(k)); }); } return ETF_KEYS_OF.list; }\n' +
        '  /* CR-0021: a single-plan instrument: an ETF (not a fund of funds), or a key with no plan marker */\n' +
        '  function singlePlanKey(k){\n' +
        '    var s=String(k||"");\n' +
        '    if (/-reg\\b|\\bregular\\b|\\bdirect\\b/i.test(s)) return false;\n' +
        '    var t=" "+normalize(s).join(" ")+" ";\n' +
        '    if (/ etf /.test(t) && !/ fof /.test(t)) return true;\n' +
        '    return s.indexOf("(")<0;\n' +
        '  }\n' +
        '  /* CR-0021: a holding shows a single-plan record in the Direct list only if its own name states no plan (Reg,\n' +
        '     Regular, Direct) or reads as an ETF\'s, and the record (its Regular match, which passed every guard) is single-plan */\n' +
        '  function singlePlanFor(name, k){\n' +
        '    if (!k || !singlePlanKey(k)) return false;\n' +
        '    return !/\\b(reg|regular|direct|dir)\\b/i.test(String(name||"")) || etfForm(normalize(name));\n' +
        '  }\n' +
        '  try{ window.DIRECT_OWN={key:directOwnKey, singlePlan:singlePlanKey, singlePlanFor:singlePlanFor}; }catch(e){}   /* for the proposed-funds block (UI) */\n' },
  { label: 'fuzzy step: a holding name with numbers -> a candidate with the same numbers',
    from: '      if (!((sharedSig>=3 && distinct>=2) || (shared>=2 && shared===minLen && distinct>=1))) continue;\n',
    to: '      if (!((sharedSig>=3 && distinct>=2) || (shared>=2 && shared===minLen && distinct>=1))) continue;\n' +
        '      /* CR-0021: a holding name with numbers of two or more digits takes only a candidate with the same ones ("nifty\n' +
        '         500 momentum 50" is not "nifty 50"); a holding name without such a number is unaffected. Fuzzy step only. */\n' +
        '      if (ntNum && bigNumbers(ct)!==ntNum) continue;\n' +
        '      /* CR-0021: a holding name that names an index family (Nifty, Sensex, BSE, Nasdaq, MSCI, NYSE, S&P, Hang Seng,\n' +
        '         FTSE, Dow Jones, CRISIL, IBX) takes only a candidate that names the same families. Fuzzy step only. */\n' +
        '      if (ntFam && indexFamilies(ct)!==ntFam) continue;\n' +
        '      /* CR-0021: a holding of a retirement, pension or children\'s fund takes only a record of the same kind and plan\n' +
        '         ("Hybrid Equity Plan" is not "Hybrid Debt Plan", and never the house\'s Equity Savings Fund). Fuzzy step only. */\n' +
        '      if (ntSol && !sameSolution(name, c)) continue;\n' +
        '      if (ntPf && !PF_WORD.test(c)) continue;   /* CR-0021: a PF sub-plan takes only a PF record */\n' +
        '      /* CR-0021: the form: an ETF record (ETF or BeES in its name, not an ETF fund of funds) is refused to a holding\n' +
        '         whose own name shows it is not an ETF (it names a fund of funds, or, without saying ETF, states a plan or an\n' +
        '         option the record\'s name does not carry); a holding that says ETF, BeES or Exchange Traded, unless it names a\n' +
        '         fund of funds, takes only an ETF record. A bare name ("DSP BSE Sensex") may take an ETF record. Fuzzy step only. */\n' +
        '      if (etfForm(ct) ? (ntFof || (!ntSaysEtf && planWordAbsent(ntPlan, c))) : ntEtf){\n' +
        '        var rj=shared/Object.keys(uni).length; if (shared>refS || (shared===refS && rj>refJ)){ refS=shared; refJ=rj; refCt=ct; }\n' +
        '        continue;\n' +
        '      }\n' },
  { label: 'fuzzy step: the holding\'s numbers, once',
    from: '    var best=null, bestShared=0, bestJac=0;\n    for (var i=0;i<candidates.length;i++){\n      var c = candidates[i];\n',
    to: '    var best=null, bestShared=0, bestJac=0, ntNum=bigNumbers(nt), ntFam=indexFamilies(nt), ntEtf=etfForm(nt), ntSaysEtf=nt.indexOf("etf")>=0||nt.indexOf("bees")>=0, ntFof=nt.indexOf("fof")>=0, ntPlan=holdingPlanWords(name), ntSol=SOLUTION_WORD.test(String(name||"")), ntPf=PF_WORD.test(String(name||"")), refS=0, refJ=0, refCt=null, bestCt=null;   /* CR-0021 */\n    for (var i=0;i<candidates.length;i++){\n      var c = candidates[i];\n' },

  { label: 'matchInstrument: a record refused for its form leaves only the same scheme in another form behind it',
    from: '      if (shared>bestShared || (shared===bestShared && jac>bestJac)){ best=c; bestShared=shared; bestJac=jac; }\n    }\n    return best;\n  }\n\n  /* ---------- PMS-specific',
    to: '      if (shared>bestShared || (shared===bestShared && jac>bestJac)){ best=c; bestShared=shared; bestJac=jac; bestCt=ct; }\n    }\n' +
        '    /* CR-0021: when a record refused for its form scored better than the best record left, that record\n' +
        '       stands only if it names the same thing in another form (the same words, bar ETF, BeES, Fund, Index and FoF:\n' +
        '       "Axis Gold Fund" for "Axis Gold ETF"); otherwise it is another scheme ("DSP BSE Sensex Next 30 Index Fund"\n' +
        '       for "DSP BSE Sensex ETF", "Edelweiss Silver ETF" for "Edelweiss Gold and Silver ETF FoF"): no match. */\n' +
        '    if (best && refCt && (refS>bestShared || (refS===bestShared && refJ>bestJac)) && formFreeKey(refCt)!==formFreeKey(bestCt)) return null;\n' +
        '    return best;\n  }\n\n  /* ---------- PMS-specific' },

  { label: 'fuzzy step: the word ETF is no evidence of the same scheme, as "fund" is not',
    from: '      for (var k=0;k<nt.length;k++){ uni[nt[k]]=1; if(ctset[nt[k]]){ shared++; if(nt[k].length>=2) sharedSig++; if(nt[k]!==amcTok && nt[k]!=="fund") distinct++; } }\n',
    to: '      for (var k=0;k<nt.length;k++){ uni[nt[k]]=1; if(ctset[nt[k]]){ shared++; if(nt[k].length>=2) sharedSig++; if(nt[k]!==amcTok && nt[k]!=="fund" && nt[k]!=="etf") distinct++; } }   /* CR-0021: "etf" as "fund" */\n' },

  { label: 'Direct list: a mutual fund without a Regular row is looked up in the Direct table by its own name',
    from: '        if (h.perfSrc!=="MF" && !(h.perfSrc==null && h.pcls==="MF" && isExactOnly(h.name))) return;\n',
    to: '        if (h.perfSrc!=="MF" && !(h.perfSrc==null && h.pcls==="MF")) return;   /* CR-0021: any mutual fund without a Regular row (directOwnKey: by its own name) */\n' },

  /* ---- 3. one spelling for words written several ways ---- */
  { label: 'normalize: Exchange Traded Fund(s), EqualWeight, LargeMidcap',
    from: '                ["government securities","gsec"],["g sec","gsec"]];\n',
    to: '                ["government securities","gsec"],["g sec","gsec"],\n' +
        '                /* CR-0021: one spelling for words written several ways; "Exchange Traded Funds" stays plural, as "ETFs"\n' +
        '                   does: no ETF is named in the plural, and a fund of ETFs is not an ETF */\n' +
        '                ["exchange traded funds","etfs"],["exchange traded fund","etf"],["equalweight","equal weight"],["largemidcap","large midcap"]];\n' },
  { label: 'SYN: FoFs',
    from: 'gsec:"gsec",gilt:"gsec"};\n',
    to: 'gsec:"gsec",gilt:"gsec",\n    fofs:"fof"};   /* CR-0021 */\n' },
  { label: 'MF Analysis record matcher: the same spellings',
    from: "['g sec','gsec'],['exchange traded funds','etf'],['exchange traded fund','etf'],['cum capital withdrawal','cum']];\n",
    to: "['g sec','gsec'],['exchange traded funds','etfs'],['exchange traded fund','etf'],['equalweight','equal weight'],['largemidcap','large midcap'],\n" +
        "    ['exchange traded funds','etf'],['exchange traded fund','etf'],['cum capital withdrawal','cum']];   /* CR-0021: the engine's compounds, in its order */\n" },
  { label: 'MF Analysis record matcher: FoFs',
    from: "sectors:'sector',midsmallcap:'midsmall'};\n",
    to: "sectors:'sector',midsmallcap:'midsmall',fofs:'fof'};   /* CR-0021 */\n" },

  /* ---- 5. the owner's renamed-scheme list: two names pinned ---- */
  { label: 'ALIASES: lines 18 and 21 of data/owner/fund-aliases.json',
    from: '    "aditya birla sl retirement fund 40s": "Aditya Birla SL Retirement Fund-40-Reg(G)",\n',
    to: '    "aditya birla sl retirement fund 40s": "Aditya Birla SL Retirement Fund-40-Reg(G)",\n' +
        '    // CR-0021: former names and AMFI\'s spellings of renamed schemes, from the owner\'s renamed-scheme list\n' +
        '    // (data/owner/fund-aliases.json lines 1 to 9, 12, 14 to 16, 18 and 21, approved 25 and 28 Nov 2026), where the page\n' +
        '    // read another scheme or none. Not pinned: line 17 (its key is also ICICI Pru Savings Fund\'s, a different fund; the\n' +
        '    // new dashboard tells them apart by a second key), lines 11 and 13 (no answer by name, none wrong), lines 19, 20,\n' +
        '    // 22 and 23 (already read their scheme). The Direct plan follows by the Regular record\'s twin\n' +
        '    "icici pru bluechip fund": "ICICI Pru Large Cap Fund(G)",\n' +
        '    "sbi long term equity fund": "SBI ELSS Tax Saver Fund-Reg(G)",\n' +
        '    "axis long term equity fund": "Axis ELSS-Tax Saver Fund-Reg(G)",\n' +
        '    "icici pru long term equity fund tax sav": "ICICI Pru ELSS-Tax Saver Fund(G)",\n' +
        '    "hdfc equity fund": "HDFC Flexi Cap Fund(G)",\n' +
        '    "uti equity fund": "UTI Flexi Cap Fund-Reg(G)",\n' +
        '    "kotak emerging equity fund": "Kotak Mid Cap Fund-Reg(G)",\n' +
        '    "aditya birla sl frontline equity fund": "Aditya Birla SL Large Cap Fund-Reg(G)",\n' +
        '    "aditya birla sl equity fund": "Aditya Birla SL Flexi Cap Fund-Reg(G)",\n' +
        '    "kotak standard multicap fund": "Kotak Flexi Cap Fund(G)",\n' +
        '    "franklin india equity fund": "Franklin India Flexi Cap Fund(G)",\n' +
        '    "icici pru equity debt fund": "ICICI Pru Aggressive Hybrid Fund(G)",\n' +
        '    "canara rob equity hybrid fund": "Canara Rob Aggressive Hybrid Fund-Reg(G)",\n' +

        '    "uti focused fund 30 stocks": "UTI Focused Fund-Reg(G)",\n' +
        '    "navi nifty smallcap 250 momentum quality index fund": "Navi Nifty Smallcap250 Momentum Quality 100 Index Fund-Reg(G)",\n' },

  /* ---- 4. the Direct plan of the holding's own scheme ---- */
  { label: 'Direct list: the Direct record of the holding\'s own scheme, or a single-plan record',
    from: '        var dk=matchInstrument(h.name,"",mfdKeys,cacheMFD);   // name-only match\n        if (!dk) return; h.perfKeyDirect=dk;\n',
    to: '        /* CR-0021: a Direct record of the holding\'s own scheme only (directOwnKey); a single-plan instrument with none\n' +
        '           shows its own record, as the Regular list does; any other holding without one stays out of the Direct list */\n' +
        '        var dk=directOwnKey(h.name,h.perfSrc==="MF"?h.perfKey:null,mfdKeys,cacheMFD,mfKeys);\n' +
        '        if (!dk && h.perfSrc==="MF" && singlePlanFor(h.name,h.perfKey)) dk=h.perfKey;\n' +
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
        "      try{ k=window.DIRECT_OWN.key(n,rk,IDX.mf.keys,IDX.mf.cache,IDX.reg.keys); }catch(e6){ k=null; }\n" +
        "      if(k) return {src:'MF', key:k, rec:IDX.mfSrc[k]};\n" +
        "      if(rk && window.DIRECT_OWN.singlePlanFor(n,rk)) return {src:'MF', key:rk, rec:IDX.regSrc[rk]};\n" +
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
