/* ============================================================================
   2026-12-22 — W-245 (CR-0027 round 4, both dashboards). Stacks on
   2026-12-21-cr0027-ips-market-value.js (round 1),
   2026-12-21-cr0027-ips-unsplit-hybrid.js (round 2) and
   2026-12-22-cr0027-ips-cash-unclassed.js (round 3).

   The owner's rulings of 22 Dec 2026 on arbitrage funds, for the IPS
   allocation rows only (UI script, window.getIPSData; the new dashboard's
   app/src/engine/ips.ts allocationBasisOf measures the same, and the CIO
   pages' adapter imports it):
     1. "Count as debt": an arbitrage fund's hedged equity counts on the
        Debt row, not on Equity.
     2. "Whole fund as debt": an arbitrage fund whose portfolio data states
        no hedged share counts on the Debt row for its whole value. This
        page's reference data states no fund's hedge (the vendor's short
        futures legs are read by the new dashboard only, KI-541), so every
        arbitrage fund counts whole on Debt here.
     3. "Arbitrage funds only": every other hybrid fund (equity savings,
        balanced advantage and the like) is not changed.
   An arbitrage fund is a holding whose category (the base file's category
   column, the field the look-through's routing already reads: "arbitrage
   treated as HYBRID for ANALYTICS") names arbitrage and that is no fund of
   funds (the look-through's own test, on name and category), in the
   Equity, Debt or Hybrid class. A Debt-class fund was on Debt already. Its
   value is taken out of its class, so no fund counts for more than its
   value, and the rows plus the two stated amounts still add up to 100%.
   The listed-equity row reads the equity the rule leaves (none here). The
   cash row is not changed: an arbitrage fund's equity counted on Debt is
   not cash, so the cash row keeps round 3's measures.
   The amount is stated once, under the IPS table and on the IPS slide (its
   last page), after the other two sentences, in the new dashboard's words
   (app/src/views/ips-vm.ts arbitrageSentence):
       "Arbitrage funds counted as debt for these rows: Rs X Cr (Y% of the
        portfolio)."
   Nothing is printed when there is none. The asset allocation, the
   look-through tabs and the holdings keep their own classification.

   Where: UI script (getIPSData: the hybrid loop, the two measures, the
   listed rows, the cash row, the sentence, the returned object; renderIPS:
   the sentence under the table), exporters script (the "ips" slide).

   Anchors are narrow, each exactly once. Re-running round 3's script on
   the result stops without writing (its slide line is rewritten here), as
   the patch library documents. Pinned by
   tools/regression/CR-0027-ips-market-value.js.

     node tools/patches/2026-12-22-cr0027-ips-round4-arbitrage.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const ARB = "/arbitrage/i.test(h.category||'')&&!/\\bfofs?\\b|fund of funds?/i.test((h.name||'')+' '+(h.category||''))";

const VARS_OLD = '    var hyEq=0, hyDebt=0, hyUnsplit=0;   /* CR-0027 round 2: hyUnsplit, crore */\n';
const VARS_NEW = VARS_OLD +
  '    /* CR-0027 round 4 (the owner\'s rulings of 22 Dec 2026): arbDebt, the arbitrage funds counted on Debt; arbOutEq and arbOutDebt,\n' +
  '       their Equity and Debt class values taken out; hyEq3 and hyDebt3, round 3\'s sleeves (every Hybrid holding), for the cash row */\n' +
  '    var arbDebt=0, arbOutEq=0, arbOutDebt=0, hyEq3=0, hyDebt3=0;\n';

const LOOP_OLD =
  '      var L=String(E.assetLabel?E.assetLabel(h.asset||\'Equity\'):(h.asset||\'Equity\')).toLowerCase();\n' +
  '      if((/equity/i.test(L)&&!/reit|invit/i.test(L))||/^debt/i.test(L)||!/hybrid/i.test(L)) return;   /* the Hybrid class, as the rows above */\n';
const LOOP_NEW =
  '      var L=String(E.assetLabel?E.assetLabel(h.asset||\'Equity\'):(h.asset||\'Equity\')).toLowerCase();\n' +
  '      /* CR-0027 round 4: an arbitrage fund (its category, no fund of funds) of the Equity, Debt or Hybrid class counts whole on Debt:\n' +
  '         this page\'s data states no fund\'s hedge (the new dashboard\'s engine/ips.ts isArbitrageFund and allocationBasisOf) */\n' +
  '      var _cE=/equity/i.test(L)&&!/reit|invit/i.test(L), _cD=/^debt/i.test(L), _arb=(' + ARB + ')&&(_cE||_cD||/hybrid/i.test(L));\n' +
  '      if(_arb){ arbDebt+=h.cmvCr||0; if(_cE) arbOutEq+=h.cmvCr||0; else if(_cD) arbOutDebt+=h.cmvCr||0; }\n' +
  LOOP_OLD.split('\n')[1] + '\n';

const SPLIT_OLD = '      if(!(_he>0)&&!(_hd>0)){ hyUnsplit+=h.cmvCr||0; return; }\n';
const SPLIT_NEW =
  '      if(_he>0||_hd>0){ hyEq3+=_he; hyDebt3+=Math.min(_hd, Math.max(0,(h.cmvCr||0)-_he)); }   /* round 3\'s measures, the cash row */\n' +
  '      if(_arb) return;   /* CR-0027 round 4: counted on Debt above */\n' +
  SPLIT_OLD;

const EXP_OLD = '    var eqExp=eqCMV+hyEq;\n    var debtExp=debtCMV+hyDebt;\n';
const EXP_NEW =
  '    var eqExp=eqCMV-arbOutEq+hyEq;   /* CR-0027 round 4: the arbitrage funds out of their class, */\n' +
  '    var debtExp=debtCMV-arbOutDebt+hyDebt+arbDebt;   /* and on Debt, whole */\n' +
  '    var eqExp3=eqCMV+hyEq3, debtExp3=debtCMV+hyDebt3;   /* round 3\'s measures: the cash row */\n';

const NOTE_OLD = '    var unsplitNote = (hyUnsplit>0&&totalCMV>0) ? \'Hybrid funds with no equity and debt split on file: Rs \'+hyUnsplit.toFixed(2)+\' Cr (\'+(hyUnsplit/totalCMV*100).toFixed(2)+\'% of the portfolio), on no row.\' : null;\n';
const NOTE_NEW = NOTE_OLD +
  '    /* CR-0027 round 4: the arbitrage funds counted on Debt, stated after the two sentences above */\n' +
  '    var arbitrageNote = (arbDebt!==0&&totalCMV>0) ? \'Arbitrage funds counted as debt for these rows: Rs \'+arbDebt.toFixed(2)+\' Cr (\'+(arbDebt/totalCMV*100).toFixed(2)+\'% of the portfolio).\' : null;\n';

const LISTED_OLD = '      if(!/equity/i.test(h.asset||\'\')||/reit|invit/i.test(h.asset||\'\')) return;\n';
const LISTED_NEW = LISTED_OLD + '      if(' + ARB + ') return;   /* CR-0027 round 4: an arbitrage fund is on Debt */\n';

const SLICE_OLD = '    var hybridEqSlice=Math.max(0,eqExp-eqCMV);\n';
const SLICE_NEW = '    var hybridEqSlice=Math.max(0,eqExp-(eqCMV-arbOutEq));   /* CR-0027 round 4: the class less its arbitrage funds */\n';

const CASH_OLD = '    var cashEq=totalCMV>0 ? (eqOthersPct*(eqExp||0)+debtCashPct*(debtExp||0))/totalCMV : null;\n';
const CASH_NEW = '    var cashEq=totalCMV>0 ? (eqOthersPct*(eqExp3||0)+debtCashPct*(debtExp3||0))/totalCMV : null;   /* CR-0027 round 4: round 3\'s measures; an arbitrage fund\'s equity counted on Debt is not cash */\n';

const RET_OLD = '      unclassed:{cr:unclassedCMV,share:totalCMV>0?unclassedCMV/totalCMV:0}, unclassedNote:unclassedNote,   /* CR-0027 round 3 */\n';
const RET_NEW = RET_OLD + '      arbitrage:{cr:arbDebt,share:totalCMV>0?arbDebt/totalCMV:0}, arbitrageNote:arbitrageNote,   /* CR-0027 round 4 */\n';

const TAB_OLD = '      (_IPS.unclassedNote?\'<p class="ips-note ips-unclassed-note">\'+_IPS.unclassedNote+\'</p>\':\'\')+   /* CR-0027 round 3 */\n';
const TAB_NEW = TAB_OLD +
  '      (_IPS.arbitrageNote?\'<p class="ips-note ips-arbitrage-note">\'+_IPS.arbitrageNote+\'</p>\':\'\')+   /* CR-0027 round 4 */\n';

const SLIDE_OLD = '        if(pg===slideCount-1&&(D.unsplitNote||D.unclassedNote)) foot(s,[D.unsplitNote,D.unclassedNote].filter(Boolean).join(\' \'));   /* CR-0027 rounds 2 and 3: once, on the last page */\n';
const SLIDE_NEW = '        if(pg===slideCount-1&&(D.unsplitNote||D.unclassedNote||D.arbitrageNote)) foot(s,[D.unsplitNote,D.unclassedNote,D.arbitrageNote].filter(Boolean).join(\' \'));   /* CR-0027 rounds 2 to 4: once, on the last page */\n';

applyPatch('CR-0027 round 4: arbitrage funds counted as debt on the IPS rows, the amount stated', [
  { label: 'getIPSData: the arbitrage amounts', from: VARS_OLD, to: VARS_NEW },
  { label: 'getIPSData: an arbitrage fund on Debt', from: LOOP_OLD, to: LOOP_NEW },
  { label: 'getIPSData: no hybrid sleeve for an arbitrage fund', from: SPLIT_OLD, to: SPLIT_NEW },
  { label: 'getIPSData: the two measures', from: EXP_OLD, to: EXP_NEW },
  { label: 'getIPSData: the sentence', from: NOTE_OLD, to: NOTE_NEW },
  { label: 'getIPSData: no arbitrage fund in the listed rows', from: LISTED_OLD, to: LISTED_NEW },
  { label: 'getIPSData: the hybrid equity slice', from: SLICE_OLD, to: SLICE_NEW },
  { label: 'getIPSData: the cash row on round 3\'s measures', from: CASH_OLD, to: CASH_NEW },
  { label: 'getIPSData: returns the amount and the sentence', from: RET_OLD, to: RET_NEW },
  { label: 'renderIPS: the sentence under the table', from: TAB_OLD, to: TAB_NEW },
  { label: 'ips slide: the three sentences on its last page', from: SLIDE_OLD, to: SLIDE_NEW },
]);
