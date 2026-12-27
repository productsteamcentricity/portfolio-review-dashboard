/* ============================================================================
   W-268, CR-0044, part A (27 Dec 2026): the owner's ruling "Leave them out too".

   A fund of funds that holds index funds or ETFs is treated like an index fund: out of the category averages and medians that
   judge active funds, never a laggard, never put up for review for trailing a benchmark, read against its own index or against
   none. No vendor file says what a fund of funds holds, so the scheme's own name decides (holdsTrackers); every place that asks
   isIndexFund or isIndexHolding follows. The sentences that count the funds left out name such a fund as what it is.
   The new dashboard holds the same rule (app/src/engine/returns/own-index.ts isTrackerFundOfFunds).

   Each anchor occurs exactly once; a second run writes nothing.

     node tools/patches/2026-12-27-w268-1-funds-of-trackers.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const PERF_WORDS = 'An index fund or ETF is read against its own index, where its gap is its cost and tracking difference, not against the active funds of its category.';
const RISK_WORDS = 'An index fund or ETF is read against its own index, not against the active funds of its category.';

applyPatch('W-268 CR-0044 a fund of funds that holds index funds or ETFs is read like an index fund', [
  { label: 'engine block: holdsTrackers, and isIndexFund asks it',
    from: [
      '  function isIndexFund(cat,name,sheet){',
      "    var w=function(x){ return ' '+String(x||'').toLowerCase().replace(/([a-z])(\\d)/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').trim()+' '; }, c=w(cat), n=w(name);",
      '    var fof=/ (fofs?|fund of funds?) /, ix=/ (index|etfs?|exchange traded) /;',
      '    return !fof.test(c)',
    ].join('\n'),
    to: [
      "  function ixText(x){ return ' '+String(x||'').toLowerCase().replace(/([a-z])(\\d)/g,'$1 $2').replace(/[^a-z0-9]+/g,' ').trim()+' '; }",
      '  /* CR-0044 (the owner\'s ruling of 27 Dec 2026): a fund of funds that holds index funds or ETFs, by its own name: it says Passive,',
      '     Index, ETF, Exchange Traded or BeES, names an index a scheme can only track, or gold or silver (it holds the metal\'s ETF); or a',
      '     gold or silver fund without those words. Never one that says Active or Omni; on the metal alone, never a mining or world fund.',
      '     The category\'s words only say that it is a fund of funds. The new dashboard: own-index.ts isTrackerFundOfFunds. */',
      '  function holdsTrackers(cat,name){',
      '    var n=ixText(name), fof=/ (fofs?|fund of funds?) /;',
      '    if(/ (active|omni) /.test(n)) return false;',
      '    var metal=!/ (mining|world|global|overseas) /.test(n);',
      '    if(fof.test(n)||fof.test(ixText(cat))) return / (passive|index|etfs?|exchange traded|bees) /.test(n)||/ (nifty|sensex|bse|nasdaq|bharat 22|bharat bond|g sec|gsec) /.test(n)||(metal&&/ (gold|silver) /.test(n));',
      '    return metal&&/ (gold|silver)( savings)? fund /.test(n);',
      '  }',
      '  /* n funds left out, k of them such funds of funds, in one phrase; and the funds a sentence does not count */',
      '  function trackersNamed(n,k){ return n+" "+(!k?(n===1?"index fund or ETF":"index funds or ETFs"):k===n?(n===1?"fund of funds that holds index funds or ETFs":"funds of funds that hold index funds or ETFs"):"index funds, ETFs or funds of funds that hold them"); }',
      '  function otherThanTrackers(hs,REF){',
      '    var t=hs.filter(function(h){ return isIndexHolding(h,REF); }), k=t.filter(function(h){ return holdsTrackers(h.category,h.name); }).length;',
      '    return !t.length?"":" other than "+(!k?"index funds and ETFs":k===t.length?"funds of funds that hold index funds or ETFs":"index funds, ETFs and funds of funds that hold them");',
      '  }',
      '  function isIndexFund(cat,name,sheet){',
      '    var c=ixText(cat), n=ixText(name);',
      '    var fof=/ (fofs?|fund of funds?) /, ix=/ (index|etfs?|exchange traded) /;',
      '    return holdsTrackers(cat,name)||!fof.test(c)',
    ].join('\n') },
  { label: 'engine block: otherThanTrackers on ENGINE',
    from: 'activePeers:activePeers, ',
    to: 'activePeers:activePeers, otherThanTrackers:otherThanTrackers, holdsTrackers:holdsTrackers, ' },
  { label: 'parsers block: the MF Analysis sentence in the words of the fund\'s kind',
    from: "  function mfaNoRolling(status,d5){",
    to: [
      "  function mfaPassiveText(h){ return ENGINE.holdsTrackers(h.category,h.name)?MFA_PASSIVE.replace('an index fund or ETF','a fund of funds that holds index funds or ETFs'):MFA_PASSIVE; }",
      "  function mfaNoRolling(status,d5){",
    ].join('\n') },
  { label: 'parsers block: and on MFA_GATE',
    from: 'passiveText:MFA_PASSIVE,',
    to: 'passiveText:mfaPassiveText,' },
  { label: 'UI block: which the fund\'s assessment asks',
    from: "+window.MFA_GATE.passiveText+",
    to: "+window.MFA_GATE.passiveText(h)+" },
  { label: 'engine block: the SWOT count names the funds of funds left out',
    from: '(judged.length<rows.length?" other than index funds and ETFs":"")',
    to: 'otherThanTrackers(rows,REF)' },
  { label: 'engine block: the laggards count the funds of funds among the funds not ranked',
    from: 'var parked=0, notRanked=0, trackers=0, behind=[];',
    to: 'var parked=0, notRanked=0, trackers=0, holders=0, behind=[];' },
  { label: 'engine block: the count itself',
    from: '{ trackers++; return; }   /* D312 */',
    to: '{ trackers++; if(a.hs.some(function(h){ return holdsTrackers(h.category,h.name); })) holders++; return; }   /* D312, CR-0044 */' },
  { label: 'engine block: the note on the laggards',
    from: 'if(trackers) out.push(pl(trackers,"index fund or ETF is","index funds or ETFs are")+" not ranked',
    to: 'if(trackers) out.push(trackersNamed(trackers,holders)+(trackers===1?" is":" are")+" not ranked' },
  { label: 'engine block: the AI Analyst\'s Performance sentence in the words of the fund\'s kind',
    from: '      var px = "' + PERF_WORDS + '";',
    to: '      var px = aiaKindWords(h, "' + PERF_WORDS + '");' },
  { label: 'engine block: and its Risk-reward sentence',
    from: '"na", { cat: o.cat }, "' + RISK_WORDS + '");',
    to: '"na", { cat: o.cat }, aiaKindWords(h, "' + RISK_WORDS + '"));' },
  { label: 'engine block: aiaKindWords',
    from: '  function aiaSigPerf(h, REF, peers){',
    to: [
      '  /* CR-0044: a sentence on an index fund or ETF, in the words of a fund of funds that holds them */',
      '  function aiaKindWords(h, text){',
      '    return holdsTrackers(h.category, h.perfKey || h.name) ? text.replace("An index fund or ETF", "A fund of funds that holds index funds or ETFs").replace("an index fund or ETF", "a fund of funds that holds index funds or ETFs") : text;',
      '  }',
      '  function aiaSigPerf(h, REF, peers){',
    ].join('\n') },
  { label: 'exporters block: the count on the discussion points',
    from: '(judged.length<model.holdings.length?" other than index funds and ETFs":"")',
    to: 'ENGINE.otherThanTrackers(model.holdings,window.REFDATA||{})' },
]);
