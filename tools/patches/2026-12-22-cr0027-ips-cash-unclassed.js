/* ============================================================================
   2026-12-22 — W-237 (CR-0027 round 3, both dashboards). Stacks on
   2026-12-21-cr0027-ips-market-value.js (round 1) and
   2026-12-21-cr0027-ips-unsplit-hybrid.js (round 2).

   The rules (UI script, window.getIPSData; the new dashboard's
   app/src/engine/ips.ts measures the same):
     - The cash row: the debt look-through's cash share is taken on the debt
       the Debt row counts. Each holding of the debt look-through weighs its
       own cash share (its rating mix's "Cash & Equivalents" group) by its
       debt exposure, except that a Hybrid holding weighs it by its capped
       debt sleeve (round 2's B: at most what its equity sleeve leaves of its
       value), so the cash of a fund never rests on more debt than the Debt
       row counts for it. With no sleeve capped this is the look-through's own
       cash share, as before.
     - A holding in no asset class the IPS rows read (not Equity, Debt,
       Hybrid, REITs/InvITs or Commodity: an AIF under "Others", a label that
       is no class name) is on no allocation row, and its market value is
       stated once, under the IPS table and on the IPS slide (its last page),
       after round 2's sentence, in the new dashboard's words
       (app/src/views/ips-vm.ts unclassedSentence):
         "Holdings with no asset class for the IPS rows: Rs X Cr (Y% of the
          portfolio), on no row."
       Nothing is printed when the amount is zero.
   Every other row reads as before. The Debt Analytics tab is not changed: the
   engine only records each holding's cash beside the sleeve it already
   records (debtAnalytics.cashCr, by holding, as sleeveCr).

   Where: engine script (the debt analytics' per-holding cash), UI script
   (getIPSData: the class loop, the cash row, the sentence, the returned
   object; renderIPS: the note under the table), exporters script (the "ips"
   slide: round 2's line on its last page now carries both sentences).

   Anchors are narrow, each exactly once. Re-running round 2's script on the
   result stops without writing (its slide line is rewritten here), as the
   patch library documents. Pinned by tools/regression/CR-0027-ips-market-value.js.

     node tools/patches/2026-12-22-cr0027-ips-cash-unclassed.js
   ========================================================================== */
'use strict';
const { applyPatch } = require('../patch-lib.js');

/* ---- engine: each holding's debt cash, crore, by its position in rows ---- */
const ENG_VARS_OLD = '    var eqSleeve=[], dbSleeve=[];   /* CR-0027: each holding\'s exposure, by its position in rows (crore) */\n';
const ENG_VARS_NEW = ENG_VARS_OLD +
  '    var dbCashCr=[];   /* CR-0027 round 3: each holding\'s debt cash (rating group "Cash & Equivalents"), by its position in rows (crore) */\n' +
  '    function dbCash(h,rating,exp){ var _sx=rows.indexOf(h); if(_sx<0||!(exp>0)) return; var _c=0; Object.keys(rating).forEach(function(rt){ if(ratingGroup(rt)==="Cash & Equivalents") _c+=rating[rt]/100*exp; }); dbCashCr[_sx]=(dbCashCr[_sx]||0)+_c; }\n';

const ENG_HY_OLD = '          Object.keys(d.rating).forEach(function(rt){ addPct(db_rating,rt,d.rating[rt]/100*w2*Cv); });\n';
const ENG_HY_NEW = ENG_HY_OLD + '          dbCash(h,d.rating,w2*Cv);   /* CR-0027 round 3 */\n';

const ENG_DB_OLD = '        Object.keys(dd.rating).forEach(function(rt){ addPct(db_rating,rt,dd.rating[rt]/100*Cv); });\n';
const ENG_DB_NEW = ENG_DB_OLD + '        dbCash(h,dd.rating,Cv);   /* CR-0027 round 3 */\n';

const ENG_OUT_OLD = '      sleeveCr: dbSleeve,   /* CR-0027: by holding, as in rows */\n';
const ENG_OUT_NEW = ENG_OUT_OLD + '      cashCr: dbCashCr,   /* CR-0027 round 3: by holding, as in rows */\n';

/* ---- UI: getIPSData ---- */
const CLS_VARS_OLD = '    var eqCMV=0, debtCMV=0, hybridCMV=0, reitCMV=0, commodityCMV=0;\n';
const CLS_VARS_NEW = '    var eqCMV=0, debtCMV=0, hybridCMV=0, reitCMV=0, commodityCMV=0, unclassedCMV=0;   /* CR-0027 round 3: unclassedCMV */\n';

const CLS_LOOP_OLD = '      else if(/commodity|commodit|gold/i.test(L)) commodityCMV+=v;\n';
const CLS_LOOP_NEW = CLS_LOOP_OLD + '      else unclassedCMV+=v;   /* CR-0027 round 3: no asset class the IPS rows read */\n';

const NOTE_OLD = '    var effComm = commodityCMV;\n';
const NOTE_NEW = NOTE_OLD +
  '    /* CR-0027 round 3: a holding in no asset class the IPS rows read is on no row; its value is stated after the sentence above */\n' +
  '    var unclassedNote = (unclassedCMV!==0&&totalCMV>0) ? \'Holdings with no asset class for the IPS rows: Rs \'+unclassedCMV.toFixed(2)+\' Cr (\'+(unclassedCMV/totalCMV*100).toFixed(2)+\'% of the portfolio), on no row.\' : null;\n';

const CASH_OLD = '    var debtCashPct=rtMap[\'Cash & Equivalents\']||0;\n';
const CASH_NEW =
  '    /* CR-0027 round 3: the debt look-through\'s cash share on the debt the Debt row counts: each holding weighs its own cash\n' +
  '       share by its debt exposure, a Hybrid holding by its capped debt sleeve (as hyDebt above), so that a fund\'s cash never\n' +
  '       rests on more debt than the Debt row counts for it (the new dashboard\'s engine/ips.ts debtCashShare) */\n' +
  '    var debtCashPct=0;\n' +
  '    (function(){\n' +
  '      var _cc=(model.debtAnalytics&&model.debtAnalytics.cashCr)||[], _c=0, _w=0;\n' +
  '      (model.holdings||[]).forEach(function(h,i){\n' +
  '        var x=_dbSl[i]||0; if(!(x>0)) return;\n' +
  '        var L=String(E.assetLabel?E.assetLabel(h.asset||\'Equity\'):(h.asset||\'Equity\')).toLowerCase(), w=x;\n' +
  '        if(!((/equity/i.test(L)&&!/reit|invit/i.test(L))||/^debt/i.test(L))&&/hybrid/i.test(L)) w=Math.min(x, Math.max(0,(h.cmvCr||0)-(_eqSl[i]||0)));\n' +
  '        _c+=(_cc[i]||0)/x*w; _w+=w;\n' +
  '      });\n' +
  '      debtCashPct=_w>0?_c/_w:0;\n' +
  '    })();\n';

const RET_OLD = '      unsplitHybrid:{cr:hyUnsplit,share:totalCMV>0?hyUnsplit/totalCMV:0}, unsplitNote:unsplitNote,   /* CR-0027 round 2 */\n';
const RET_NEW = RET_OLD + '      unclassed:{cr:unclassedCMV,share:totalCMV>0?unclassedCMV/totalCMV:0}, unclassedNote:unclassedNote,   /* CR-0027 round 3 */\n';

/* ---- UI: renderIPS, the note under the table ---- */
const TAB_OLD = '      (_IPS.unsplitNote?\'<p class="ips-note ips-unsplit-note">\'+_IPS.unsplitNote+\'</p>\':\'\')+   /* CR-0027 round 2 (D268 A) */\n';
const TAB_NEW = TAB_OLD +
  '      (_IPS.unclassedNote?\'<p class="ips-note ips-unclassed-note">\'+_IPS.unclassedNote+\'</p>\':\'\')+   /* CR-0027 round 3 */\n';

/* ---- exporters: the "ips" slide, its last page ---- */
const SLIDE_OLD = '        if(pg===slideCount-1&&D.unsplitNote) foot(s,D.unsplitNote);   /* CR-0027 round 2 (D268 A): once, on the last page */\n';
const SLIDE_NEW = '        if(pg===slideCount-1&&(D.unsplitNote||D.unclassedNote)) foot(s,[D.unsplitNote,D.unclassedNote].filter(Boolean).join(\' \'));   /* CR-0027 rounds 2 and 3: once, on the last page */\n';

applyPatch('CR-0027 round 3: the IPS cash row on the counted debt; holdings in no IPS class stated', [
  { label: 'engine: the per-holding debt cash', from: ENG_VARS_OLD, to: ENG_VARS_NEW },
  { label: 'engine: a hybrid\'s debt cash', from: ENG_HY_OLD, to: ENG_HY_NEW },
  { label: 'engine: a debt fund\'s cash', from: ENG_DB_OLD, to: ENG_DB_NEW },
  { label: 'engine: debtAnalytics.cashCr', from: ENG_OUT_OLD, to: ENG_OUT_NEW },
  { label: 'getIPSData: the unclassed amount', from: CLS_VARS_OLD, to: CLS_VARS_NEW },
  { label: 'getIPSData: the class loop', from: CLS_LOOP_OLD, to: CLS_LOOP_NEW },
  { label: 'getIPSData: the sentence', from: NOTE_OLD, to: NOTE_NEW },
  { label: 'getIPSData: the cash row on the counted debt', from: CASH_OLD, to: CASH_NEW },
  { label: 'getIPSData: returns the amount and the sentence', from: RET_OLD, to: RET_NEW },
  { label: 'renderIPS: the sentence under the table', from: TAB_OLD, to: TAB_NEW },
  { label: 'ips slide: both sentences on its last page', from: SLIDE_OLD, to: SLIDE_NEW },
]);
