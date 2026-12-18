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
      such number is unaffected. When no candidate passes there is no match and
      the row shows dashes (CLAUDE.md rule 3).
   The same rule is in the new dashboard (app/src/engine/match/normalize.ts
   normalize, instrument.ts fuzzyScore). Measured both ways (CLAUDE.md rule 4);
   pinned by tools/regression/CR-0021-index-number-names.js.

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
  { label: 'the numbers of two or more digits a normalised name carries',
    from: '  function tokenSet(arr){ var o={}; for(var i=0;i<arr.length;i++) o[arr[i]]=1; return o; }\n',
    to: '  function tokenSet(arr){ var o={}; for(var i=0;i<arr.length;i++) o[arr[i]]=1; return o; }\n' +
        '  /* CR-0021: the numbers of two or more digits of a normalised name, sorted ("nifty 100 low volatility 30" -> "100 30") */\n' +
        '  function bigNumbers(toks){ var o=[]; for(var i=0;i<toks.length;i++){ if(/^[0-9]{2,}$/.test(toks[i])) o.push(toks[i]); } return o.sort().join(" "); }\n' },
  { label: 'fuzzy step: a holding name with numbers -> a candidate with the same numbers',
    from: '      if (!((sharedSig>=3 && distinct>=2) || (shared>=2 && shared===minLen && distinct>=1))) continue;\n',
    to: '      if (!((sharedSig>=3 && distinct>=2) || (shared>=2 && shared===minLen && distinct>=1))) continue;\n' +
        '      /* CR-0021: a holding name with numbers of two or more digits takes only a candidate with the same ones ("nifty\n' +
        '         500 momentum 50" is not "nifty 50"); a holding name without such a number is unaffected. Fuzzy step only. */\n' +
        '      if (ntNum && bigNumbers(ct)!==ntNum) continue;\n' },
  { label: 'fuzzy step: the holding\'s numbers, once',
    from: '    var best=null, bestShared=0, bestJac=0;\n    for (var i=0;i<candidates.length;i++){\n      var c = candidates[i];\n',
    to: '    var best=null, bestShared=0, bestJac=0, ntNum=bigNumbers(nt);   /* CR-0021 */\n    for (var i=0;i<candidates.length;i++){\n      var c = candidates[i];\n' },
]);
