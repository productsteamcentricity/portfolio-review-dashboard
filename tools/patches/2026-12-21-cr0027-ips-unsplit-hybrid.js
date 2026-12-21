/* ============================================================================
   2026-12-21 — W-234 (CR-0027 round 2, the Moderator's ruling D268, both
   dashboards): the IPS allocation rows place a holding only by its own split on file.
   Stacks on 2026-12-21-cr0027-ips-market-value.js (round 1).

   The rule (UI script, window.getIPSData):
     - A: a Hybrid holding with no equity and debt split on file (the
       look-through gave it neither an equity nor a debt sleeve) is on no
       allocation row: REITs/InvITs is the REIT/InvIT class's market value and
       Commodities the Commodity class's. Its market value is stated once, under
       the IPS table and on the IPS slide (its last page), in the words of the
       new dashboard (app/src/views/ips-vm.ts unsplitSentence):
         "Hybrid funds with no equity and debt split on file: Rs X Cr (Y% of
          the portfolio), on no row."
       Nothing is printed when the amount is zero.
     - B: a Hybrid holding's debt sleeve is at most what its equity sleeve
       leaves of its market value, so that a holding never counts for more
       than its value (as app/src/engine/ips.ts: min(the vendor's debt weight,
       100 minus the equity weight)).
   Every other row reads as before. The Debt Analytics tab, its rating and
   issuer shares and the debt averages are not changed (only the IPS reads
   the capped sleeve).

   Where: UI script, getIPSData (the sleeve loop, the REIT and commodity
   measure, the returned object) and renderIPS (the note under the table);
   exporters script, the "ips" slide (the note on its last page).

   Anchors are narrow, each exactly once. Pinned by
   tools/regression/CR-0027-ips-market-value.js.

     node tools/patches/2026-12-21-cr0027-ips-unsplit-hybrid.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

const VARS_OLD = '    var hyEq=0, hyDebt=0;\n';
const VARS_NEW = '    var hyEq=0, hyDebt=0, hyUnsplit=0;   /* CR-0027 round 2: hyUnsplit, crore */\n';

const LOOP_OLD = '      hyEq+=_eqSl[i]||0; hyDebt+=_dbSl[i]||0;\n';
const LOOP_NEW =
  '      /* CR-0027 round 2 (D268): A, a Hybrid holding with neither sleeve has no split on file and is on no row; B, its debt\n' +
  '         sleeve is at most what its equity sleeve leaves of its value */\n' +
  '      var _he=_eqSl[i]||0, _hd=_dbSl[i]||0;\n' +
  '      if(!(_he>0)&&!(_hd>0)){ hyUnsplit+=h.cmvCr||0; return; }\n' +
  '      hyEq+=_he; hyDebt+=Math.min(_hd, Math.max(0,(h.cmvCr||0)-_he));\n';

const REM_OLD =
  '    /* the hybrid remainder (a Hybrid holding with no split on file): REITs and commodities share it */\n' +
  '    var hybridRem = Math.max(0, hybridCMV - hyEq - hyDebt);\n' +
  '    var nonEqDebt = totalCMV - eqExp - debtExp;\n' +
  '    var effReit = reitCMV + (nonEqDebt>0&&totalCMV>0?hybridRem*(reitCMV/(reitCMV+commodityCMV||1)):0);\n' +
  '    var effComm = commodityCMV + (nonEqDebt>0&&totalCMV>0?hybridRem*(commodityCMV/(reitCMV+commodityCMV||1)):0);\n';
const REM_NEW =
  '    /* CR-0027 round 2 (D268 A): REITs/InvITs and Commodities are their classes\' market values; a Hybrid holding with no\n' +
  '       split on file is on no row, and its value is stated under the table and on the slide (the new dashboard\'s words) */\n' +
  '    var effReit = reitCMV;\n' +
  '    var effComm = commodityCMV;\n' +
  '    var unsplitNote = (hyUnsplit>0&&totalCMV>0) ? \'Hybrid funds with no equity and debt split on file: Rs \'+hyUnsplit.toFixed(2)+\' Cr (\'+(hyUnsplit/totalCMV*100).toFixed(2)+\'% of the portfolio), on no row.\' : null;\n';

const RET_OLD = '      classCMV:{equity:eqCMV,debt:debtCMV,hybrid:hybridCMV,reit:reitCMV,commodity:commodityCMV}};   /* KI-146 */\n';
const RET_NEW = '      unsplitHybrid:{cr:hyUnsplit,share:totalCMV>0?hyUnsplit/totalCMV:0}, unsplitNote:unsplitNote,   /* CR-0027 round 2 */\n' + RET_OLD;

const TAB_OLD = '      \'<div id="ips-tbl-wrap">\'+buildTable(storedProf)+\'</div>\'+\n';
const TAB_NEW = TAB_OLD +
  '      (_IPS.unsplitNote?\'<p class="ips-note ips-unsplit-note">\'+_IPS.unsplitNote+\'</p>\':\'\')+   /* CR-0027 round 2 (D268 A) */\n';

const SLIDE_OLD = "        s.addTable(tblRows,{x:startX,y:HDR_Y,w:colW.reduce(function(a,b){return a+b;},0),colW:colW,rowH:ROW_H,fontFace:F,border:{type:'solid',pt:0.3,color:'D9D9D9'}});\n";
const SLIDE_NEW = SLIDE_OLD +
  '        if(pg===slideCount-1&&D.unsplitNote) foot(s,D.unsplitNote);   /* CR-0027 round 2 (D268 A): once, on the last page */\n';

applyPatch('CR-0027 round 2: the IPS rows place no unsplit hybrid; the hybrid debt sleeve capped', [
  { label: 'getIPSData: the unsplit amount', from: VARS_OLD, to: VARS_NEW },
  { label: 'getIPSData: the sleeves (A and B)', from: LOOP_OLD, to: LOOP_NEW },
  { label: 'getIPSData: REITs and Commodities on their classes, the sentence', from: REM_OLD, to: REM_NEW },
  { label: 'getIPSData: returns the amount and the sentence', from: RET_OLD, to: RET_NEW },
  { label: 'renderIPS: the sentence under the table', from: TAB_OLD, to: TAB_NEW },
  { label: 'ips slide: the sentence on its last page', from: SLIDE_OLD, to: SLIDE_NEW },
]);
